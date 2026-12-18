import type { Prisma } from "../../generated/prisma/client";
import { FollowUpStatus } from "../../generated/prisma/enums";
import prisma from "../../config/prisma";
import redisConnection from "../../config/redis";
import { ApiError } from "../../utils";

const REMINDER_TIME_ZONE = "Asia/Kolkata";
const REMINDER_OFFSET = "+05:30";

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: REMINDER_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const followUpReminderSelect = {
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
  leadInquiry: {
    select: {
      ownerScope: true,
      platformId: true,
      sellerId: true,
      organizationId: true,
      assignedToMemberId: true,
      name: true,
      phone: true,
      email: true,
      propertyId: true,
    },
  },
} as const;

type ReminderRow = Prisma.FollowUpGetPayload<{ select: typeof followUpReminderSelect }>;

interface FollowUpReminderPayload {
  id: string;
  leadInquiryId: string;
  ownerScope: string;
  platformId: string | null;
  sellerId: string | null;
  organizationId: string | null;
  assignedToMemberId: string | null;
  leadName: string;
  leadPhone: string;
  leadEmail: string | null;
  propertyId: string | null;
  type: string;
  status: string;
  followUpDate: string;
  followUpTime: string;
  reminderTime: string;
  message: string | null;
  outcome: string | null;
  completedAt: string | null;
}

const getDateKey = (date: Date): string => {
  const parts = dateFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

const getDayBounds = (dateKey: string) => ({
  start: new Date(`${dateKey}T00:00:00${REMINDER_OFFSET}`),
  end: new Date(`${dateKey}T23:59:59.999${REMINDER_OFFSET}`),
});

const dateFromIstDay = (dateKey: string): Date => getDayBounds(dateKey).start;

const reminderSetKey = (dateKey: string) => `followup:reminders:${dateKey}`;

const reminderDataKey = (dateKey: string) => `followup:reminders:${dateKey}:data`;

const getTtl = (dateKey: string): number => {
  const expiresAt = getDayBounds(dateKey).end.getTime() + 24 * 60 * 60 * 1000;
  return Math.max(60, Math.floor((expiresAt - Date.now()) / 1000));
};

const buildPayload = (row: ReminderRow): FollowUpReminderPayload => ({
  id: row.id,
  leadInquiryId: row.leadInquiryId,
  ownerScope: row.leadInquiry.ownerScope,
  platformId: row.leadInquiry.platformId,
  sellerId: row.leadInquiry.sellerId,
  organizationId: row.leadInquiry.organizationId,
  assignedToMemberId: row.leadInquiry.assignedToMemberId,
  leadName: row.leadInquiry.name,
  leadPhone: row.leadInquiry.phone,
  leadEmail: row.leadInquiry.email,
  propertyId: row.leadInquiry.propertyId,
  type: row.type,
  status: row.status,
  followUpDate: row.followUpDate.toISOString(),
  followUpTime: row.followUpTime.toISOString(),
  reminderTime: row.reminderTime.toISOString(),
  message: row.message,
  outcome: row.outcome,
  completedAt: row.completedAt ? row.completedAt.toISOString() : null,
});

const removeFollowUpReminder = async (
  id: string,
  reminderTime?: Date | null
): Promise<void> => {
  const dateKey = getDateKey(reminderTime instanceof Date ? reminderTime : new Date());
  try {
    await redisConnection
      .multi()
      .zrem(reminderSetKey(dateKey), id)
      .hdel(reminderDataKey(dateKey), id)
      .exec();
  } catch (error) {
    console.error("Failed to remove follow-up reminder from Redis:", error);
  }
};

const syncFollowUpReminder = async (row: ReminderRow): Promise<void> => {
  const dateKey = getDateKey(row.reminderTime);
  const isToday = dateKey === getDateKey(new Date());

  if (row.status !== FollowUpStatus.PENDING || !isToday) {
    await removeFollowUpReminder(row.id, row.reminderTime);
    return;
  }

  const payload = JSON.stringify(buildPayload(row));
  const ttl = getTtl(dateKey);

  try {
    await redisConnection
      .multi()
      .zadd(reminderSetKey(dateKey), row.reminderTime.getTime(), row.id)
      .hset(reminderDataKey(dateKey), row.id, payload)
      .expire(reminderSetKey(dateKey), ttl)
      .expire(reminderDataKey(dateKey), ttl)
      .exec();
  } catch (error) {
    console.error("Failed to save follow-up reminder to Redis:", error);
  }
};

const syncTodayReminders = async () => {
  const dateKey = getDateKey(new Date());
  const { start, end } = getDayBounds(dateKey);

  const rows = await prisma.followUp.findMany({
    where: {
      status: FollowUpStatus.PENDING,
      reminderTime: { gte: start, lt: end },
    },
    select: followUpReminderSelect,
    orderBy: { reminderTime: "asc" },
  });

  const setKey = reminderSetKey(dateKey);
  const dataKey = reminderDataKey(dateKey);
  const ttl = getTtl(dateKey);

  try {
    await redisConnection.del(setKey, dataKey);

    if (rows.length === 0) {
      return { dateKey, count: 0 };
    }

    const pipeline = redisConnection.multi();
    for (const row of rows) {
      pipeline.zadd(setKey, row.reminderTime.getTime(), row.id);
      pipeline.hset(dataKey, row.id, JSON.stringify(buildPayload(row)));
    }
    pipeline.expire(setKey, ttl);
    pipeline.expire(dataKey, ttl);
    await pipeline.exec();

    return { dateKey, count: rows.length };
  } catch (error) {
    console.error("Failed to sync today's follow-up reminders:", error);
    return { dateKey, count: rows.length, error: true };
  }
};

const getTodayReminderPayloads = async (): Promise<FollowUpReminderPayload[]> => {
  const dateKey = getDateKey(new Date());

  try {
    const ids = await redisConnection.zrange(reminderSetKey(dateKey), 0, -1);
    if (ids.length === 0) return [];

    const raw = await redisConnection.hmget(reminderDataKey(dateKey), ...ids);
    return raw
      .filter((value): value is string => Boolean(value))
      .map((value) => JSON.parse(value) as FollowUpReminderPayload);
  } catch (error) {
    console.error("Failed to read follow-up reminders from Redis:", error);
    throw new ApiError(503, "Follow-up reminders are temporarily unavailable");
  }
};

const removeRemindersForLead = async (leadInquiryId: string): Promise<void> => {
  const rows = await prisma.followUp.findMany({
    where: { leadInquiryId },
    select: { id: true, reminderTime: true },
  });

  await Promise.all(
    rows.map((row) => removeFollowUpReminder(row.id, row.reminderTime))
  );
};

const refreshRemindersForLead = async (leadInquiryId: string): Promise<void> => {
  const rows = await prisma.followUp.findMany({
    where: { leadInquiryId, status: FollowUpStatus.PENDING },
    select: followUpReminderSelect,
  });

  await Promise.all(rows.map((row) => syncFollowUpReminder(row)));
};

export {
  followUpReminderSelect,
  getDateKey,
  dateFromIstDay,
  syncFollowUpReminder,
  removeFollowUpReminder,
  syncTodayReminders,
  getTodayReminderPayloads,
  removeRemindersForLead,
  refreshRemindersForLead,
};
export type { FollowUpReminderPayload, ReminderRow };
