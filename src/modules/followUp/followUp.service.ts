import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import { buildPagination, getPaginationParams } from "../../helpers";
import { FollowUpStatus, FollowUpType, LeadOwnerScope } from "../../generated/prisma/enums";
import type { Prisma } from "../../generated/prisma/client";
import type { SellerContext } from "../../types";
import {
  dateFromIstDay,
  getDateKey,
  getTodayReminderPayloads,
  removeFollowUpReminder,
  syncFollowUpReminder,
} from "./followUp.reminder";
import type {
  CancelFollowUpInput,
  CompleteFollowUpInput,
  CreateFollowUpInput,
  ListFollowUpsQueryInput,
  UpdateFollowUpInput,
} from "./followUp.validation";

const followUpDetailSelect = {
  id: true,
  leadInquiryId: true,
  type: true,
  status: true,
  followUpDate: true,
  followUpTime: true,
  reminderTime: true,
  message: true,
  outcome: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  leadInquiry: {
    select: {
      id: true,
      type: true,
      status: true,
      ownerScope: true,
      platformId: true,
      sellerId: true,
      organizationId: true,
      assignedToMemberId: true,
      name: true,
      email: true,
      phone: true,
      propertyId: true,
      startTime: true,
    },
  },
} as const;

type FollowUpRow = Prisma.FollowUpGetPayload<{ select: typeof followUpDetailSelect }>;

const managedLeadScope = (ctx: SellerContext): Prisma.LeadInquiryWhereInput => ({
  ownerScope: { not: LeadOwnerScope.PLATFORM },
  ...(ctx.organizationId
    ? { organizationId: ctx.organizationId }
    : { sellerId: ctx.sellerId, organizationId: null }),
});

const assertLeadAccess = async (ctx: SellerContext, leadInquiryId: string) => {
  const lead = await prisma.leadInquiry.findFirst({
    where: { id: leadInquiryId, ...managedLeadScope(ctx) },
    select: { id: true },
  });

  if (!lead) {
    throw new ApiError(404, "Lead inquiry not found");
  }

  return lead;
};

const asDate = (value: Date | string): Date =>
  value instanceof Date ? value : new Date(value);

const findScoped = async (ctx: SellerContext, id: string) => {
  const row = await prisma.followUp.findFirst({
    where: { id, leadInquiry: managedLeadScope(ctx) },
    select: followUpDetailSelect,
  });

  if (!row) {
    throw new ApiError(404, "Follow-up not found");
  }

  return row;
};

const createFollowUp = async (ctx: SellerContext, data: CreateFollowUpInput) => {
  await assertLeadAccess(ctx, data.leadInquiryId);

  const followUpDate = data.followUpDate ?? dateFromIstDay(getDateKey(data.followUpTime));

  const row = await prisma.followUp.create({
    data: {
      leadInquiryId: data.leadInquiryId,
      type: data.type ?? FollowUpType.CALL,
      status: FollowUpStatus.PENDING,
      followUpDate,
      followUpTime: data.followUpTime,
      reminderTime: data.reminderTime,
      message: data.message ?? null,
    },
    select: followUpDetailSelect,
  });

  await syncFollowUpReminder(row as Parameters<typeof syncFollowUpReminder>[0]);

  return row;
};

const listFollowUps = async (
  ctx: SellerContext,
  query: ListFollowUpsQueryInput
) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const reminderTime: Prisma.DateTimeFilter = {};
  if (query.from) reminderTime.gte = query.from;
  if (query.to) reminderTime.lte = query.to;
  if (query.upcoming) reminderTime.gte = new Date();

  const where: Prisma.FollowUpWhereInput = {
    leadInquiry: managedLeadScope(ctx),
    ...(query.leadInquiryId ? { leadInquiryId: query.leadInquiryId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(Object.keys(reminderTime).length ? { reminderTime } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.followUp.findMany({
      where,
      skip,
      take,
      orderBy: { reminderTime: "asc" },
      select: followUpDetailSelect,
    }),
    prisma.followUp.count({ where }),
  ]);

  return {
    data: rows,
    ...buildPagination(total, page, limit),
  };
};

const getFollowUp = async (ctx: SellerContext, id: string) => findScoped(ctx, id);

const listTodayReminders = async (ctx: SellerContext) => {
  const reminders = await getTodayReminderPayloads();

  return reminders.filter((reminder) => {
    if (reminder.ownerScope === LeadOwnerScope.PLATFORM) return false;
    if (reminder.status !== FollowUpStatus.PENDING) return false;
    if (ctx.organizationId) return reminder.organizationId === ctx.organizationId;
    return (
      reminder.sellerId === ctx.sellerId &&
      (reminder.organizationId === null || reminder.organizationId === undefined)
    );
  });
};

const updateFollowUp = async (
  ctx: SellerContext,
  id: string,
  data: UpdateFollowUpInput
) => {
  const existing = await findScoped(ctx, id);

  const nextFollowUpTime = asDate(data.followUpTime ?? existing.followUpTime);
  const nextReminderTime = asDate(data.reminderTime ?? existing.reminderTime);

  if (nextReminderTime.getTime() > nextFollowUpTime.getTime()) {
    throw new ApiError(400, "reminderTime must be before or equal to followUpTime");
  }

  const nextFollowUpDate =
    data.followUpDate ??
    (data.followUpTime ? dateFromIstDay(getDateKey(asDate(nextFollowUpTime))) : existing.followUpDate);

  const row = await prisma.followUp.update({
    where: { id },
    data: {
      ...(data.type !== undefined ? { type: data.type } : {}),
      followUpDate: nextFollowUpDate,
      followUpTime: nextFollowUpTime,
      reminderTime: nextReminderTime,
      ...(data.message !== undefined ? { message: data.message } : {}),
      ...(data.outcome !== undefined ? { outcome: data.outcome } : {}),
    },
    select: followUpDetailSelect,
  });

  if (existing.reminderTime.getTime() !== nextReminderTime.getTime()) {
    await removeFollowUpReminder(id, existing.reminderTime);
  }

  await syncFollowUpReminder(row as Parameters<typeof syncFollowUpReminder>[0]);

  return row;
};

const completeFollowUp = async (
  ctx: SellerContext,
  id: string,
  data: CompleteFollowUpInput
) => {
  await findScoped(ctx, id);

  const row = await prisma.followUp.update({
    where: { id },
    data: {
      status: FollowUpStatus.DONE,
      completedAt: new Date(),
      ...(data.outcome !== undefined ? { outcome: data.outcome } : {}),
    },
    select: followUpDetailSelect,
  });

  await syncFollowUpReminder(row as Parameters<typeof syncFollowUpReminder>[0]);

  return row;
};

const cancelFollowUp = async (ctx: SellerContext, id: string, data: CancelFollowUpInput) => {
  await findScoped(ctx, id);

  const row = await prisma.followUp.update({
    where: { id },
    data: {
      status: FollowUpStatus.CANCELLED,
      completedAt: null,
      ...(data.outcome !== undefined ? { outcome: data.outcome } : {}),
    },
    select: followUpDetailSelect,
  });

  await syncFollowUpReminder(row as Parameters<typeof syncFollowUpReminder>[0]);

  return row;
};

const deleteFollowUp = async (ctx: SellerContext, id: string) => {
  const existing = await findScoped(ctx, id);

  await removeFollowUpReminder(id, existing.reminderTime);
  await prisma.followUp.delete({ where: { id } });

  return { message: "Follow-up deleted" };
};

export {
  createFollowUp,
  listFollowUps,
  getFollowUp,
  listTodayReminders,
  updateFollowUp,
  completeFollowUp,
  cancelFollowUp,
  deleteFollowUp,
};
export type { FollowUpRow };
