import prisma from "../../config/prisma";
import { NOT_DELETED, getPlatformId } from "../../helpers";
import { SellerStatus, SellerType } from "../../generated/prisma/enums";
import { ApiError } from "../../utils";
import { getPaginationParams, buildPagination } from "../../helpers";
import type { Prisma } from "../../generated/prisma/client";
import {
  CreateBuyerSellerQuestionInput,
  CreateSellerPlatformQuestionInput,
  UpdateCentralQuestionInput,
  AnswerCentralQuestionInput,
  UpdateCentralQuestionStatusInput,
  ListCentralQuestionsQueryInput,
  centralQuestionStatuses,
} from "./centralQuestion.validation";

// Detail select dono flows ke liye ek hi — buyer ko seller ka naam/logo,
// seller ko buyer ka contact, aur seller→platform me platform info dikhta hai.
const centralQuestionDetailSelect = {
  id: true,
  type: true,
  userId: true,
  sellerId: true,
  platformId: true,
  propertyId: true,
  question: true,
  answer: true,
  status: true,
  answeredByUserId: true,
  answeredAt: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      email: true,
      phone: true,
      person: {
        select: { firstName: true, lastName: true, avatarUrl: true },
      },
    },
  },
  seller: {
    select: {
      id: true,
      slug: true,
      referenceCode: true,
      sellerType: true,
      logoUrl: true,
      organization: { select: { id: true, name: true } },
      user: {
        select: {
          person: {
            select: { firstName: true, lastName: true, avatarUrl: true },
          },
        },
      },
    },
  },
  platform: {
    select: { id: true, name: true },
  },
  property: {
    select: { id: true, title: true, slug: true, propertyCode: true, city: true },
  },
  answeredByUser: {
    select: {
      id: true,
      email: true,
      person: {
        select: { firstName: true, lastName: true, avatarUrl: true },
      },
    },
  },
} as const;

type CentralQuestionRow = Prisma.CentralQuestionGetPayload<{
  select: typeof centralQuestionDetailSelect;
}>;

const personName = (
  person:
    | { firstName: string | null; lastName: string | null }
    | null
    | undefined
): string | null =>
  [person?.firstName, person?.lastName].filter(Boolean).join(" ") || null;

// Buyer/seller/platform/property ko clean shape me deta hai (jaisa SiteVisit karta hai)
const mapCentralQuestion = (row: CentralQuestionRow) => {
  const s = row.seller;

  const seller = {
    id: s.id,
    slug: s.slug,
    referenceCode: s.referenceCode,
    sellerType: s.sellerType,
    name:
      s.sellerType === SellerType.ORGANIZATION
        ? (s.organization?.name ?? null)
        : personName(s.user?.person),
    image:
      s.sellerType === SellerType.ORGANIZATION
        ? s.logoUrl
        : (s.user?.person?.avatarUrl ?? s.logoUrl),
  };

  const buyer = row.user
    ? {
        id: row.user.id,
        name: personName(row.user.person) || "Buyer",
        email: row.user.email,
        phone: row.user.phone,
        avatarUrl: row.user.person?.avatarUrl ?? null,
      }
    : null;

  const property = row.property
    ? {
        id: row.property.id,
        title: row.property.title,
        slug: row.property.slug,
        propertyCode: row.property.propertyCode,
        city: row.property.city,
      }
    : null;

  const platform = row.platform
    ? { id: row.platform.id, name: row.platform.name }
    : null;

  const answeredBy = row.answeredByUser
    ? {
        id: row.answeredByUser.id,
        name: personName(row.answeredByUser.person),
        email: row.answeredByUser.email,
      }
    : null;

  return {
    ...row,
    seller,
    user: buyer,
    property,
    platform,
    answeredBy,
  };
};

// --- Buyer side (buyer → seller) ---

// Buyer seller ko sawal bhejta hai (login compulsory, rate-limited)
const createBuyerQuestion = async (
  userId: string,
  data: CreateBuyerSellerQuestionInput
) => {
  const seller = await prisma.sellerProfile.findFirst({
    where: { id: data.sellerId, sellerStatus: SellerStatus.ACTIVE },
    select: { id: true, userId: true, organizationId: true, sellerType: true },
  });

  if (!seller) {
    throw new ApiError(404, "Seller not found");
  }

  // Property bheji hai to verify — wo usi selling entity ki honi chahiye.
  // Property ab SellerProfile se linked nahi hai, ownership user + org se
  // decide hoti hai, isliye yahi se resolve karna padta hai.
  if (data.propertyId) {
    const property = await prisma.property.findFirst({
      where: { id: data.propertyId, ...NOT_DELETED },
      select: { id: true, userId: true, organizationId: true },
    });

    if (!property) {
      throw new ApiError(404, "Property not found");
    }

    const matches =
      seller.sellerType === "ORGANIZATION"
        ? property.organizationId === seller.organizationId
        : property.userId === seller.userId && property.organizationId === null;

    if (!matches) {
      throw new ApiError(400, "Property does not belong to this seller");
    }
  }

  const question = await prisma.centralQuestion.create({
    data: {
      type: "BUYER_SELLER",
      userId,
      sellerId: data.sellerId,
      propertyId: data.propertyId,
      question: data.question,
    },
    select: centralQuestionDetailSelect,
  });

  return mapCentralQuestion(question);
};

// Buyer ke apne saare sawaal (dashboard) — reply ke saath
const listMyQuestions = async (
  userId: string,
  query: ListCentralQuestionsQueryInput
) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const where: Prisma.CentralQuestionWhereInput = {
    userId,
    type: "BUYER_SELLER",
    ...(query.status ? { status: query.status } : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.centralQuestion.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: centralQuestionDetailSelect,
    }),
    prisma.centralQuestion.count({ where }),
  ]);

  return {
    data: questions.map(mapCentralQuestion),
    ...buildPagination(total, page, limit),
  };
};

// Ek sawal — buyer ko usi ka sawal (ownership-checked)
const getMyQuestion = async (userId: string, id: string) => {
  const question = await prisma.centralQuestion.findFirst({
    where: { id, userId, type: "BUYER_SELLER" },
    select: centralQuestionDetailSelect,
  });

  if (!question) {
    throw new ApiError(404, "Question not found");
  }

  return mapCentralQuestion(question);
};

// Buyer apna sawal edit karta hai — sirf tab tak jab PENDING ho
const updateMyQuestion = async (
  userId: string,
  id: string,
  data: UpdateCentralQuestionInput
) => {
  const existing = await prisma.centralQuestion.findFirst({
    where: { id, userId, type: "BUYER_SELLER" },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending questions can be edited");
  }

  const updated = await prisma.centralQuestion.update({
    where: { id },
    data: { question: data.question },
    select: centralQuestionDetailSelect,
  });

  return mapCentralQuestion(updated);
};

// Buyer apna sawal delete karta hai — sirf PENDING me
const deleteMyQuestion = async (userId: string, id: string) => {
  const existing = await prisma.centralQuestion.findFirst({
    where: { id, userId, type: "BUYER_SELLER" },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending questions can be deleted");
  }

  await prisma.centralQuestion.delete({ where: { id } });

  return { message: "Question deleted" };
};

// --- Seller side: buyer → seller inbox ---

// Seller ko aaye sawaal (inbox) — status/property filter + pagination
const listSellerQuestions = async (
  sellerId: string,
  query: ListCentralQuestionsQueryInput
) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const where: Prisma.CentralQuestionWhereInput = {
    sellerId,
    type: "BUYER_SELLER",
    ...(query.status ? { status: query.status } : {}),
    ...(query.propertyId ? { propertyId: query.propertyId } : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.centralQuestion.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: centralQuestionDetailSelect,
    }),
    prisma.centralQuestion.count({ where }),
  ]);

  return {
    data: questions.map(mapCentralQuestion),
    ...buildPagination(total, page, limit),
  };
};

// Seller ke sawaal ka status-wise breakdown
const getSellerStats = async (sellerId: string) => {
  const grouped = await prisma.centralQuestion.groupBy({
    by: ["status"],
    where: { sellerId, type: "BUYER_SELLER" },
    _count: { _all: true },
  });

  const countByStatus = grouped.reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = row._count._all;
    return acc;
  }, {});

  const byStatus = centralQuestionStatuses.map((status) => ({
    status,
    count: countByStatus[status] ?? 0,
  }));

  const total = byStatus.reduce((sum, s) => sum + s.count, 0);

  return { total, unanswered: countByStatus.PENDING ?? 0, byStatus };
};

// Ek aaya hua sawal — seller ownership-checked
const getSellerQuestion = async (sellerId: string, id: string) => {
  const question = await prisma.centralQuestion.findFirst({
    where: { id, sellerId, type: "BUYER_SELLER" },
    select: centralQuestionDetailSelect,
  });

  if (!question) {
    throw new ApiError(404, "Question not found");
  }

  return mapCentralQuestion(question);
};

// Seller jawab deta hai — status auto ANSWERED + answeredAt set
const answerSellerQuestion = async (
  userId: string,
  sellerId: string,
  id: string,
  data: AnswerCentralQuestionInput
) => {
  const existing = await prisma.centralQuestion.findFirst({
    where: { id, sellerId, type: "BUYER_SELLER" },
    select: { id: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  const updated = await prisma.centralQuestion.update({
    where: { id },
    data: {
      answer: data.answer,
      status: "ANSWERED",
      answeredByUserId: userId,
      answeredAt: new Date(),
    },
    select: centralQuestionDetailSelect,
  });

  return mapCentralQuestion(updated);
};

// Seller status badalta hai (close/reopen/etc.)
const updateSellerQuestionStatus = async (
  sellerId: string,
  id: string,
  data: UpdateCentralQuestionStatusInput
) => {
  const existing = await prisma.centralQuestion.findFirst({
    where: { id, sellerId, type: "BUYER_SELLER" },
    select: { id: true, answer: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (data.status === "ANSWERED" && !existing.answer) {
    throw new ApiError(400, "Question must have an answer before marking as answered");
  }

  const updated = await prisma.centralQuestion.update({
    where: { id },
    data: {
      status: data.status,
      answeredAt: data.status === "ANSWERED" ? new Date() : null,
    },
    select: centralQuestionDetailSelect,
  });

  return mapCentralQuestion(updated);
};

// Seller apna aaya sawal delete karta hai
const deleteSellerQuestion = async (sellerId: string, id: string) => {
  const existing = await prisma.centralQuestion.findFirst({
    where: { id, sellerId, type: "BUYER_SELLER" },
    select: { id: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  await prisma.centralQuestion.delete({ where: { id } });

  return { message: "Question deleted" };
};

// --- Seller side: seller → platform ---

// Seller platform ko sawal bhejta hai (platform hi answer karega)
const createSellerPlatformQuestion = async (
  sellerId: string,
  data: CreateSellerPlatformQuestionInput
) => {
  const seller = await prisma.sellerProfile.findFirst({
    where: { id: sellerId, sellerStatus: SellerStatus.ACTIVE },
    select: { id: true },
  });

  if (!seller) {
    throw new ApiError(404, "Seller not found");
  }

  const platformId = await getPlatformId();

  const question = await prisma.centralQuestion.create({
    data: {
      type: "SELLER_PLATFORM",
      sellerId,
      platformId,
      question: data.question,
    },
    select: centralQuestionDetailSelect,
  });

  return mapCentralQuestion(question);
};

// Seller ke platform ko bheje hue sawaal
const listSellerPlatformQuestions = async (
  sellerId: string,
  query: ListCentralQuestionsQueryInput
) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const where: Prisma.CentralQuestionWhereInput = {
    sellerId,
    type: "SELLER_PLATFORM",
    ...(query.status ? { status: query.status } : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.centralQuestion.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: centralQuestionDetailSelect,
    }),
    prisma.centralQuestion.count({ where }),
  ]);

  return {
    data: questions.map(mapCentralQuestion),
    ...buildPagination(total, page, limit),
  };
};

const getSellerPlatformQuestion = async (sellerId: string, id: string) => {
  const question = await prisma.centralQuestion.findFirst({
    where: { id, sellerId, type: "SELLER_PLATFORM" },
    select: centralQuestionDetailSelect,
  });

  if (!question) {
    throw new ApiError(404, "Question not found");
  }

  return mapCentralQuestion(question);
};

const updateSellerPlatformQuestion = async (
  sellerId: string,
  id: string,
  data: UpdateCentralQuestionInput
) => {
  const existing = await prisma.centralQuestion.findFirst({
    where: { id, sellerId, type: "SELLER_PLATFORM" },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending questions can be edited");
  }

  const updated = await prisma.centralQuestion.update({
    where: { id },
    data: { question: data.question },
    select: centralQuestionDetailSelect,
  });

  return mapCentralQuestion(updated);
};

const deleteSellerPlatformQuestion = async (sellerId: string, id: string) => {
  const existing = await prisma.centralQuestion.findFirst({
    where: { id, sellerId, type: "SELLER_PLATFORM" },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending questions can be deleted");
  }

  await prisma.centralQuestion.delete({ where: { id } });

  return { message: "Question deleted" };
};

// --- Platform side: seller → platform inbox ---

const getPlatformQuestionOrThrow = async (id: string) => {
  const platformId = await getPlatformId();
  const question = await prisma.centralQuestion.findFirst({
    where: { id, platformId, type: "SELLER_PLATFORM" },
    select: { id: true, answer: true },
  });

  if (!question) {
    throw new ApiError(404, "Question not found");
  }

  return question;
};

const listPlatformQuestions = async (query: ListCentralQuestionsQueryInput) => {
  const { skip, take, page, limit } = getPaginationParams(query);
  const platformId = await getPlatformId();

  const where: Prisma.CentralQuestionWhereInput = {
    platformId,
    type: "SELLER_PLATFORM",
    ...(query.status ? { status: query.status } : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.centralQuestion.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: centralQuestionDetailSelect,
    }),
    prisma.centralQuestion.count({ where }),
  ]);

  return {
    data: questions.map(mapCentralQuestion),
    ...buildPagination(total, page, limit),
  };
};

const getPlatformStats = async () => {
  const platformId = await getPlatformId();

  const grouped = await prisma.centralQuestion.groupBy({
    by: ["status"],
    where: { platformId, type: "SELLER_PLATFORM" },
    _count: { _all: true },
  });

  const countByStatus = grouped.reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = row._count._all;
    return acc;
  }, {});

  const byStatus = centralQuestionStatuses.map((status) => ({
    status,
    count: countByStatus[status] ?? 0,
  }));

  const total = byStatus.reduce((sum, s) => sum + s.count, 0);

  return { total, unanswered: countByStatus.PENDING ?? 0, byStatus };
};

const getPlatformQuestion = async (id: string) => {
  await getPlatformQuestionOrThrow(id);

  const question = await prisma.centralQuestion.findFirst({
    where: { id },
    select: centralQuestionDetailSelect,
  });

  return mapCentralQuestion(question!);
};

// Platform staff jawab deta hai — status auto ANSWERED + answeredAt set
const answerPlatformQuestion = async (
  userId: string,
  id: string,
  data: AnswerCentralQuestionInput
) => {
  await getPlatformQuestionOrThrow(id);

  const updated = await prisma.centralQuestion.update({
    where: { id },
    data: {
      answer: data.answer,
      status: "ANSWERED",
      answeredByUserId: userId,
      answeredAt: new Date(),
    },
    select: centralQuestionDetailSelect,
  });

  return mapCentralQuestion(updated);
};

const updatePlatformQuestionStatus = async (
  id: string,
  data: UpdateCentralQuestionStatusInput
) => {
  const existing = await getPlatformQuestionOrThrow(id);

  if (data.status === "ANSWERED" && !existing.answer) {
    throw new ApiError(400, "Question must have an answer before marking as answered");
  }

  const updated = await prisma.centralQuestion.update({
    where: { id },
    data: {
      status: data.status,
      answeredAt: data.status === "ANSWERED" ? new Date() : null,
    },
    select: centralQuestionDetailSelect,
  });

  return mapCentralQuestion(updated);
};

const deletePlatformQuestion = async (id: string) => {
  await getPlatformQuestionOrThrow(id);

  await prisma.centralQuestion.delete({ where: { id } });

  return { message: "Question deleted" };
};

export {
  createBuyerQuestion,
  listMyQuestions,
  getMyQuestion,
  updateMyQuestion,
  deleteMyQuestion,
  listSellerQuestions,
  getSellerStats,
  getSellerQuestion,
  answerSellerQuestion,
  updateSellerQuestionStatus,
  deleteSellerQuestion,
  createSellerPlatformQuestion,
  listSellerPlatformQuestions,
  getSellerPlatformQuestion,
  updateSellerPlatformQuestion,
  deleteSellerPlatformQuestion,
  listPlatformQuestions,
  getPlatformStats,
  getPlatformQuestion,
  answerPlatformQuestion,
  updatePlatformQuestionStatus,
  deletePlatformQuestion,
};
