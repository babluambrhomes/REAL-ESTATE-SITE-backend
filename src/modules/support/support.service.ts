import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import {
  getPaginationParams,
  buildPagination,
  generateRandomId,
  getPlatformId,
  withUniqueRetry,
} from "../../helpers";
import { SupportTicketStatus } from "../../generated/prisma/enums";
import type { Prisma } from "../../generated/prisma/client";
import {
  supportTicketStatuses,
  supportPriorities,
  CreateSupportTicketInput,
  CreateTicketAsSupportInput,
  ListSupportTicketsQueryInput,
  UpdateSupportTicketStatusInput,
  AssignSupportTicketInput,
  ReplySupportTicketInput,
  FeedbackSupportTicketInput,
} from "./support.validation";

interface SupportRequesterContext {
  userId: string;
  sellerId: string | null;
  organizationId: string | null;
}

const resolveContact = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      phone: true,
      person: { select: { firstName: true, lastName: true } },
    },
  });

  if (!user) throw new ApiError(404, "User not found");

  const name =
    [user.person?.firstName, user.person?.lastName].filter(Boolean).join(" ") ||
    user.email ||
    "User";

  return { name, email: user.email, phone: user.phone };
};

const createTicket = async (data: CreateSupportTicketInput, context: SupportRequesterContext) => {
  const [contact, platformId] = await Promise.all([
    resolveContact(context.userId),
    getPlatformId(),
  ]);

  return withUniqueRetry(() =>
    prisma.supportTicket.create({
      data: {
        ticketNo: `TKT${generateRandomId()}`,
        platformId,
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        subject: data.subject,
        message: data.message,
        category: data.category,
        priority: data.priority,
        channel: data.channel,
        status: SupportTicketStatus.OPEN,
        userId: context.userId,
        sellerId: context.sellerId,
        organizationId: context.organizationId,
      },
    })
  );
};

const createTicketAsSupport = async (data: CreateTicketAsSupportInput) => {
  let name = data.name ?? "";
  let email = data.email ?? null;
  let phone = data.phone ?? null;

  if (data.userId) {
    const contact = await resolveContact(data.userId);
    name = contact.name;
    email = contact.email;
    phone = contact.phone;
  }

  const [organization, seller, assignedUser, platformId] = await Promise.all([
    data.organizationId
      ? prisma.organization.findUnique({
        where: { id: data.organizationId },
        select: { id: true },
      })
      : Promise.resolve(null),
    data.sellerId
      ? prisma.sellerProfile.findUnique({ where: { id: data.sellerId }, select: { id: true } })
      : Promise.resolve(null),
    data.assignedToUserId
      ? prisma.user.findUnique({ where: { id: data.assignedToUserId }, select: { id: true } })
      : Promise.resolve(null),
    getPlatformId(),
  ]);

  if (data.organizationId && !organization) throw new ApiError(404, "Organization not found");
  if (data.sellerId && !seller) throw new ApiError(404, "Seller not found");
  if (data.assignedToUserId && !assignedUser) throw new ApiError(404, "Assigned user not found");

  return withUniqueRetry(() =>
    prisma.supportTicket.create({
      data: {
        ticketNo: `TKT${generateRandomId()}`,
        platformId,
        name,
        email,
        phone,
        subject: data.subject,
        message: data.message,
        category: data.category,
        priority: data.priority,
        channel: data.channel,
        status: SupportTicketStatus.OPEN,
        userId: data.userId,
        organizationId: data.organizationId,
        sellerId: data.sellerId,
        assignedToUserId: data.assignedToUserId,
        assignedAt: data.assignedToUserId ? new Date() : null,
      },
    })
  );
};

const buildWhere = (query: ListSupportTicketsQueryInput): Prisma.SupportTicketWhereInput => ({
  ...(query.status ? { status: query.status } : {}),
  ...(query.priority ? { priority: query.priority } : {}),
  ...(query.channel ? { channel: query.channel } : {}),
  ...(query.category ? { category: query.category } : {}),
  ...(query.assignedToUserId ? { assignedToUserId: query.assignedToUserId } : {}),
  ...(query.organizationId ? { organizationId: query.organizationId } : {}),
  ...(query.sellerId ? { sellerId: query.sellerId } : {}),
});

const listMyTickets = async (userId: string, query: ListSupportTicketsQueryInput) => {
  const { skip, take, page, limit } = getPaginationParams(query);
  const where: Prisma.SupportTicketWhereInput = { userId, ...buildWhere(query) };

  const [tickets, total] = await Promise.all([
    prisma.supportTicket.findMany({ where, skip, take, orderBy: { createdAt: "desc" } }),
    prisma.supportTicket.count({ where }),
  ]);

  return { data: tickets, ...buildPagination(total, page, limit) };
};

const getMyTicket = async (userId: string, id: string) => {
  const ticket = await prisma.supportTicket.findFirst({ where: { id, userId } });
  if (!ticket) throw new ApiError(404, "Support ticket not found");
  return ticket;
};

const submitFeedback = async (
  userId: string,
  id: string,
  data: FeedbackSupportTicketInput
) => {
  const ticket = await prisma.supportTicket.findFirst({
    where: { id, userId },
    select: { id: true, status: true },
  });

  if (!ticket) throw new ApiError(404, "Support ticket not found");
  if (
    ticket.status !== SupportTicketStatus.RESOLVED &&
    ticket.status !== SupportTicketStatus.CLOSED
  ) {
    throw new ApiError(400, "Feedback can only be submitted for resolved or closed tickets");
  }

  return prisma.supportTicket.update({
    where: { id },
    data: {
      rating: data.rating,
      feedbackComment: data.feedbackComment,
      ratedAt: new Date(),
    },
  });
};

const listPlatformTickets = async (query: ListSupportTicketsQueryInput) => {
  const { skip, take, page, limit } = getPaginationParams(query);
  const platformId = await getPlatformId();
  const where = { ...buildWhere(query), platformId };

  const [tickets, total] = await Promise.all([
    prisma.supportTicket.findMany({ where, skip, take, orderBy: { createdAt: "desc" } }),
    prisma.supportTicket.count({ where }),
  ]);

  return { data: tickets, ...buildPagination(total, page, limit) };
};

const getPlatformStats = async () => {
  const platformId = await getPlatformId();
  const [byStatus, byPriority] = await Promise.all([
    prisma.supportTicket.groupBy({
      by: ["status"],
      where: { platformId },
      _count: { _all: true },
    }),
    prisma.supportTicket.groupBy({
      by: ["priority"],
      where: { platformId },
      _count: { _all: true },
    }),
  ]);

  const statusCounts = Object.fromEntries(byStatus.map((row) => [row.status, row._count._all]));
  const priorityCounts = Object.fromEntries(
    byPriority.map((row) => [row.priority, row._count._all])
  );

  const statuses = supportTicketStatuses.map((status) => ({
    status,
    count: statusCounts[status] ?? 0,
  }));
  const priorities = supportPriorities.map((priority) => ({
    priority,
    count: priorityCounts[priority] ?? 0,
  }));

  return {
    total: statuses.reduce((sum, item) => sum + item.count, 0),
    byStatus: statuses,
    byPriority: priorities,
  };
};

const getTicketById = async (id: string) => {
  const platformId = await getPlatformId();
  const ticket = await prisma.supportTicket.findFirst({ where: { id, platformId } });
  if (!ticket) throw new ApiError(404, "Support ticket not found");
  return ticket;
};

const updateStatus = async (id: string, data: UpdateSupportTicketStatusInput) => {
  await getTicketById(id);

  const resolvedAt =
    data.status === SupportTicketStatus.RESOLVED || data.status === SupportTicketStatus.CLOSED
      ? new Date()
      : null;

  return prisma.supportTicket.update({
    where: { id },
    data: { status: data.status, resolvedAt },
  });
};

const assignTicket = async (id: string, data: AssignSupportTicketInput) => {
  await getTicketById(id);

  if (data.assignedToUserId) {
    const assignedUser = await prisma.user.findUnique({
      where: { id: data.assignedToUserId },
      select: { id: true },
    });
    if (!assignedUser) throw new ApiError(404, "Assigned user not found");
  }

  return prisma.supportTicket.update({
    where: { id },
    data: {
      assignedToUserId: data.assignedToUserId,
      assignedAt: data.assignedToUserId ? new Date() : null,
    },
  });
};

const replyTicket = async (id: string, data: ReplySupportTicketInput) => {
  await getTicketById(id);

  return prisma.supportTicket.update({
    where: { id },
    data: { backendReply: data.backendReply, repliedAt: new Date() },
  });
};

export {
  createTicket,
  createTicketAsSupport,
  listMyTickets,
  getMyTicket,
  submitFeedback,
  listPlatformTickets,
  getPlatformStats,
  getTicketById,
  updateStatus,
  assignTicket,
  replyTicket,
};
