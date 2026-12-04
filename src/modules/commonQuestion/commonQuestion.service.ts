import prisma from "../../config/prisma";
import { NOT_DELETED, getPlatformId } from "../../helpers";
import {
  CommonQuestionType,
  OrganizationStatus,
  SellerStatus,
  SellerType,
} from "../../generated/prisma/enums";
import { ApiError } from "../../utils";
import { getPaginationParams, buildPagination } from "../../helpers";
import type { Prisma } from "../../generated/prisma/client";
import {
  CreateBuyerSellerQuestionInput,
  CreateSellerPlatformQuestionInput,
  UpdateCommonQuestionInput,
  AnswerCommonQuestionInput,
  UpdateCommonQuestionStatusInput,
  ListCommonQuestionsQueryInput,
  commonQuestionStatuses,
} from "./commonQuestion.validation";

// Detail select dono flows ke liye ek hi — buyer ko seller ka naam/logo,
// seller ko buyer ka contact, aur seller→platform me platform info dikhta hai.
const BUYER_SELLER_TYPES = [
  CommonQuestionType.BUYER_INDIVIDUAL,
  CommonQuestionType.BUYER_ORGANIZATION,
];

const commonQuestionDetailSelect = {
  id: true,
  type: true,
  userId: true,
  sellerId: true,
  organizationId: true,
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
  organization: {
    select: { id: true, name: true },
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

type CommonQuestionRow = Prisma.CommonQuestionGetPayload<{
  select: typeof commonQuestionDetailSelect;
}>;

const personName = (
  person:
    | { firstName: string | null; lastName: string | null }
    | null
    | undefined
): string | null =>
  [person?.firstName, person?.lastName].filter(Boolean).join(" ") || null;

// Buyer/seller/platform/property ko clean shape me deta hai (jaisa SiteVisit karta hai)
const mapCommonQuestion = (row: CommonQuestionRow) => {
  const s = row.seller;
  const org = row.organization;

  const seller = s
    ? {
        id: s.id,
        slug: s.slug,
        referenceCode: s.referenceCode,
        sellerType: s.sellerType,
        name:
          s.sellerType === SellerType.ORGANIZATION
            ? (s.organization?.name ?? org?.name ?? null)
            : personName(s.user?.person),
        image:
          s.sellerType === SellerType.ORGANIZATION
            ? s.logoUrl
            : (s.user?.person?.avatarUrl ?? s.logoUrl),
      }
    : org
      ? {
          id: org.id,
          slug: null,
          referenceCode: null,
          sellerType: SellerType.ORGANIZATION,
          name: org.name,
          image: null,
        }
      : null;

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
    organization: org,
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
  // INDIVIDUAL profile ya ORGANIZATION — organizationId diya ho to uski
  // shared public SellerProfile resolve karte hain.
  let sellerId = data.sellerId;

  if (!sellerId && data.organizationId) {
    const organization = await prisma.organization.findFirst({
      where: { id: data.organizationId, status: OrganizationStatus.ACTIVE },
      select: { sellerProfile: { select: { id: true } } },
    });

    if (!organization?.sellerProfile) {
      throw new ApiError(404, "Organization seller profile not found");
    }

    sellerId = organization.sellerProfile.id;
  }

  if (!sellerId) {
    throw new ApiError(400, "sellerId or organizationId is required");
  }

  const seller = await prisma.sellerProfile.findFirst({
    where: { id: sellerId, sellerStatus: SellerStatus.ACTIVE },
    select: { id: true, userId: true, organizationId: true, sellerType: true },
  });

  if (!seller) {
    throw new ApiError(404, "Seller not found");
  }

  if (data.organizationId && seller.organizationId !== data.organizationId) {
    throw new ApiError(400, "Organization does not match this seller");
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

  const question = await prisma.commonQuestion.create({
    data: {
      type: seller.organizationId
        ? CommonQuestionType.BUYER_ORGANIZATION
        : CommonQuestionType.BUYER_INDIVIDUAL,
      userId,
      sellerId: seller.id,
      organizationId: seller.organizationId ?? null,
      propertyId: data.propertyId,
      question: data.question,
    },
    select: commonQuestionDetailSelect,
  });

  return mapCommonQuestion(question);
};

// Buyer ke apne saare sawaal (dashboard) — reply ke saath
const listMyQuestions = async (
  userId: string,
  query: ListCommonQuestionsQueryInput
) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const where: Prisma.CommonQuestionWhereInput = {
    userId,
    type: { in: BUYER_SELLER_TYPES },
    ...(query.status ? { status: query.status } : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.commonQuestion.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: commonQuestionDetailSelect,
    }),
    prisma.commonQuestion.count({ where }),
  ]);

  return {
    data: questions.map(mapCommonQuestion),
    ...buildPagination(total, page, limit),
  };
};

// Ek sawal — buyer ko usi ka sawal (ownership-checked)
const getMyQuestion = async (userId: string, id: string) => {
  const question = await prisma.commonQuestion.findFirst({
    where: { id, userId, type: { in: BUYER_SELLER_TYPES } },
    select: commonQuestionDetailSelect,
  });

  if (!question) {
    throw new ApiError(404, "Question not found");
  }

  return mapCommonQuestion(question);
};

// Buyer apna sawal edit karta hai — sirf tab tak jab PENDING ho
const updateMyQuestion = async (
  userId: string,
  id: string,
  data: UpdateCommonQuestionInput
) => {
  const existing = await prisma.commonQuestion.findFirst({
    where: { id, userId, type: { in: BUYER_SELLER_TYPES } },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending questions can be edited");
  }

  const updated = await prisma.commonQuestion.update({
    where: { id },
    data: { question: data.question },
    select: commonQuestionDetailSelect,
  });

  return mapCommonQuestion(updated);
};

// Buyer apna sawal delete karta hai — sirf PENDING me
const deleteMyQuestion = async (userId: string, id: string) => {
  const existing = await prisma.commonQuestion.findFirst({
    where: { id, userId, type: { in: BUYER_SELLER_TYPES } },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending questions can be deleted");
  }

  await prisma.commonQuestion.delete({ where: { id } });

  return { message: "Question deleted" };
};

// --- Seller side: buyer → seller inbox ---

// Seller ko aaye sawaal (inbox) — status/property filter + pagination
const listSellerQuestions = async (
  sellerId: string,
  query: ListCommonQuestionsQueryInput
) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const where: Prisma.CommonQuestionWhereInput = {
    sellerId,
    type: { in: BUYER_SELLER_TYPES },
    ...(query.status ? { status: query.status } : {}),
    ...(query.propertyId ? { propertyId: query.propertyId } : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.commonQuestion.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: commonQuestionDetailSelect,
    }),
    prisma.commonQuestion.count({ where }),
  ]);

  return {
    data: questions.map(mapCommonQuestion),
    ...buildPagination(total, page, limit),
  };
};

// Seller ke sawaal ka status-wise breakdown
const getSellerStats = async (sellerId: string) => {
  const grouped = await prisma.commonQuestion.groupBy({
    by: ["status"],
    where: { sellerId, type: { in: BUYER_SELLER_TYPES } },
    _count: { _all: true },
  });

  const countByStatus = grouped.reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = row._count._all;
    return acc;
  }, {});

  const byStatus = commonQuestionStatuses.map((status) => ({
    status,
    count: countByStatus[status] ?? 0,
  }));

  const total = byStatus.reduce((sum, s) => sum + s.count, 0);

  return { total, unanswered: countByStatus.PENDING ?? 0, byStatus };
};

// Ek aaya hua sawal — seller ownership-checked
const getSellerQuestion = async (sellerId: string, id: string) => {
  const question = await prisma.commonQuestion.findFirst({
    where: { id, sellerId, type: { in: BUYER_SELLER_TYPES } },
    select: commonQuestionDetailSelect,
  });

  if (!question) {
    throw new ApiError(404, "Question not found");
  }

  return mapCommonQuestion(question);
};

// Seller jawab deta hai — status auto ANSWERED + answeredAt set
const answerSellerQuestion = async (
  userId: string,
  sellerId: string,
  id: string,
  data: AnswerCommonQuestionInput
) => {
  const existing = await prisma.commonQuestion.findFirst({
    where: { id, sellerId, type: { in: BUYER_SELLER_TYPES } },
    select: { id: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  const updated = await prisma.commonQuestion.update({
    where: { id },
    data: {
      answer: data.answer,
      status: "ANSWERED",
      answeredByUserId: userId,
      answeredAt: new Date(),
    },
    select: commonQuestionDetailSelect,
  });

  return mapCommonQuestion(updated);
};

// Seller status badalta hai (close/reopen/etc.)
const updateSellerQuestionStatus = async (
  sellerId: string,
  id: string,
  data: UpdateCommonQuestionStatusInput
) => {
  const existing = await prisma.commonQuestion.findFirst({
    where: { id, sellerId, type: { in: BUYER_SELLER_TYPES } },
    select: { id: true, answer: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (data.status === "ANSWERED" && !existing.answer) {
    throw new ApiError(400, "Question must have an answer before marking as answered");
  }

  const updated = await prisma.commonQuestion.update({
    where: { id },
    data: {
      status: data.status,
      answeredAt: data.status === "ANSWERED" ? new Date() : null,
    },
    select: commonQuestionDetailSelect,
  });

  return mapCommonQuestion(updated);
};

// Seller apna aaya sawal delete karta hai
const deleteSellerQuestion = async (sellerId: string, id: string) => {
  const existing = await prisma.commonQuestion.findFirst({
    where: { id, sellerId, type: { in: BUYER_SELLER_TYPES } },
    select: { id: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  await prisma.commonQuestion.delete({ where: { id } });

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
    select: { id: true, organizationId: true },
  });

  if (!seller) {
    throw new ApiError(404, "Seller not found");
  }

  const platformId = await getPlatformId();

  const question = await prisma.commonQuestion.create({
    data: {
      type: CommonQuestionType.SELLER_PLATFORM,
      sellerId: seller.id,
      organizationId: seller.organizationId ?? null,
      platformId,
      question: data.question,
    },
    select: commonQuestionDetailSelect,
  });

  return mapCommonQuestion(question);
};

// Seller ke platform ko bheje hue sawaal
const listSellerPlatformQuestions = async (
  sellerId: string,
  query: ListCommonQuestionsQueryInput
) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const where: Prisma.CommonQuestionWhereInput = {
    sellerId,
    type: CommonQuestionType.SELLER_PLATFORM,
    ...(query.status ? { status: query.status } : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.commonQuestion.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: commonQuestionDetailSelect,
    }),
    prisma.commonQuestion.count({ where }),
  ]);

  return {
    data: questions.map(mapCommonQuestion),
    ...buildPagination(total, page, limit),
  };
};

const getSellerPlatformQuestion = async (sellerId: string, id: string) => {
  const question = await prisma.commonQuestion.findFirst({
    where: { id, sellerId, type: CommonQuestionType.SELLER_PLATFORM },
    select: commonQuestionDetailSelect,
  });

  if (!question) {
    throw new ApiError(404, "Question not found");
  }

  return mapCommonQuestion(question);
};

const updateSellerPlatformQuestion = async (
  sellerId: string,
  id: string,
  data: UpdateCommonQuestionInput
) => {
  const existing = await prisma.commonQuestion.findFirst({
    where: { id, sellerId, type: CommonQuestionType.SELLER_PLATFORM },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending questions can be edited");
  }

  const updated = await prisma.commonQuestion.update({
    where: { id },
    data: { question: data.question },
    select: commonQuestionDetailSelect,
  });

  return mapCommonQuestion(updated);
};

const deleteSellerPlatformQuestion = async (sellerId: string, id: string) => {
  const existing = await prisma.commonQuestion.findFirst({
    where: { id, sellerId, type: CommonQuestionType.SELLER_PLATFORM },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Question not found");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending questions can be deleted");
  }

  await prisma.commonQuestion.delete({ where: { id } });

  return { message: "Question deleted" };
};

// --- Platform side: seller → platform inbox ---

const getPlatformQuestionOrThrow = async (id: string) => {
  const platformId = await getPlatformId();
  const question = await prisma.commonQuestion.findFirst({
    where: { id, platformId, type: CommonQuestionType.SELLER_PLATFORM },
    select: { id: true, answer: true },
  });

  if (!question) {
    throw new ApiError(404, "Question not found");
  }

  return question;
};

const listPlatformQuestions = async (query: ListCommonQuestionsQueryInput) => {
  const { skip, take, page, limit } = getPaginationParams(query);
  const platformId = await getPlatformId();

  const where: Prisma.CommonQuestionWhereInput = {
    platformId,
    type: CommonQuestionType.SELLER_PLATFORM,
    ...(query.status ? { status: query.status } : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.commonQuestion.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: commonQuestionDetailSelect,
    }),
    prisma.commonQuestion.count({ where }),
  ]);

  return {
    data: questions.map(mapCommonQuestion),
    ...buildPagination(total, page, limit),
  };
};

const getPlatformStats = async () => {
  const platformId = await getPlatformId();

  const grouped = await prisma.commonQuestion.groupBy({
    by: ["status"],
    where: { platformId, type: CommonQuestionType.SELLER_PLATFORM },
    _count: { _all: true },
  });

  const countByStatus = grouped.reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = row._count._all;
    return acc;
  }, {});

  const byStatus = commonQuestionStatuses.map((status) => ({
    status,
    count: countByStatus[status] ?? 0,
  }));

  const total = byStatus.reduce((sum, s) => sum + s.count, 0);

  return { total, unanswered: countByStatus.PENDING ?? 0, byStatus };
};

const getPlatformQuestion = async (id: string) => {
  await getPlatformQuestionOrThrow(id);

  const question = await prisma.commonQuestion.findFirst({
    where: { id },
    select: commonQuestionDetailSelect,
  });

  return mapCommonQuestion(question!);
};

// Platform staff jawab deta hai — status auto ANSWERED + answeredAt set
const answerPlatformQuestion = async (
  userId: string,
  id: string,
  data: AnswerCommonQuestionInput
) => {
  await getPlatformQuestionOrThrow(id);

  const updated = await prisma.commonQuestion.update({
    where: { id },
    data: {
      answer: data.answer,
      status: "ANSWERED",
      answeredByUserId: userId,
      answeredAt: new Date(),
    },
    select: commonQuestionDetailSelect,
  });

  return mapCommonQuestion(updated);
};

const updatePlatformQuestionStatus = async (
  id: string,
  data: UpdateCommonQuestionStatusInput
) => {
  const existing = await getPlatformQuestionOrThrow(id);

  if (data.status === "ANSWERED" && !existing.answer) {
    throw new ApiError(400, "Question must have an answer before marking as answered");
  }

  const updated = await prisma.commonQuestion.update({
    where: { id },
    data: {
      status: data.status,
      answeredAt: data.status === "ANSWERED" ? new Date() : null,
    },
    select: commonQuestionDetailSelect,
  });

  return mapCommonQuestion(updated);
};

const deletePlatformQuestion = async (id: string) => {
  await getPlatformQuestionOrThrow(id);

  await prisma.commonQuestion.delete({ where: { id } });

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
