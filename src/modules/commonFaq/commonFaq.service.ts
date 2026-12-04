import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import {
  getPaginationParams,
  buildPagination,
  isRecordNotFound,
  getPlatformId,
} from "../../helpers";
import { CommonFaqOwnerType } from "../../generated/prisma/enums";
import type { Prisma } from "../../generated/prisma/client";
import {
  CreateFaqInput,
  UpdateFaqInput,
  ListFaqsQueryInput,
} from "./commonFaq.validation";

const faqSelect = {
  id: true,
  ownerType: true,
  sellerId: true,
  platformId: true,
  question: true,
  answer: true,
  displayOrder: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

const publicFaqSelect = {
  id: true,
  question: true,
  answer: true,
  displayOrder: true,
} as const;

// --- Seller FAQs ---

const listSellerFaqs = async (sellerId: string, page: number, limit: number) => {
  const { skip, take, page: p, limit: l } = getPaginationParams({ page, limit });

  const where: Prisma.CommonFaqWhereInput = {
    sellerId,
    ownerType: CommonFaqOwnerType.SELLER,
  };

  const [faqs, total] = await Promise.all([
    prisma.commonFaq.findMany({
      where,
      skip,
      take,
      orderBy: { displayOrder: "asc" },
      select: faqSelect,
    }),
    prisma.commonFaq.count({ where }),
  ]);

  return {
    data: faqs,
    ...buildPagination(total, p, l),
  };
};

const getSellerFaq = async (sellerId: string, id: string) => {
  const faq = await prisma.commonFaq.findFirst({
    where: { id, sellerId, ownerType: CommonFaqOwnerType.SELLER },
    select: faqSelect,
  });

  if (!faq) {
    throw new ApiError(404, "FAQ not found");
  }

  return faq;
};

const createSellerFaq = async (sellerId: string, data: CreateFaqInput) => {
  return prisma.commonFaq.create({
    data: {
      ownerType: CommonFaqOwnerType.SELLER,
      sellerId,
      ...data,
    },
    select: faqSelect,
  });
};

const updateSellerFaq = async (
  sellerId: string,
  id: string,
  data: UpdateFaqInput
) => {
  const faq = await prisma.commonFaq.findFirst({
    where: { id, sellerId, ownerType: CommonFaqOwnerType.SELLER },
    select: { id: true },
  });

  if (!faq) {
    throw new ApiError(404, "FAQ not found");
  }

  try {
    return await prisma.commonFaq.update({
      where: { id },
      data,
      select: faqSelect,
    });
  } catch (err) {
    if (isRecordNotFound(err)) {
      throw new ApiError(404, "FAQ not found");
    }
    throw err;
  }
};

const deleteSellerFaq = async (sellerId: string, id: string) => {
  const faq = await prisma.commonFaq.findFirst({
    where: { id, sellerId, ownerType: CommonFaqOwnerType.SELLER },
    select: { id: true },
  });

  if (!faq) {
    throw new ApiError(404, "FAQ not found");
  }

  await prisma.commonFaq.delete({ where: { id } });

  return { message: "FAQ deleted" };
};

// --- Platform FAQs (manage) ---

const listPlatformFaqs = async (query: ListFaqsQueryInput) => {
  const { skip, take, page, limit } = getPaginationParams(query);
  const platformId = await getPlatformId();

  const where: Prisma.CommonFaqWhereInput = {
    platformId,
    ownerType: CommonFaqOwnerType.PLATFORM,
    ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
  };

  const [faqs, total] = await Promise.all([
    prisma.commonFaq.findMany({
      where,
      skip,
      take,
      orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
      select: faqSelect,
    }),
    prisma.commonFaq.count({ where }),
  ]);

  return {
    data: faqs,
    ...buildPagination(total, page, limit),
  };
};

const getPlatformFaq = async (id: string) => {
  const platformId = await getPlatformId();
  const faq = await prisma.commonFaq.findFirst({
    where: { id, platformId, ownerType: CommonFaqOwnerType.PLATFORM },
    select: faqSelect,
  });

  if (!faq) {
    throw new ApiError(404, "FAQ not found");
  }

  return faq;
};

const createPlatformFaq = async (data: CreateFaqInput) => {
  const platformId = await getPlatformId();

  return prisma.commonFaq.create({
    data: {
      ownerType: CommonFaqOwnerType.PLATFORM,
      platformId,
      ...data,
    },
    select: faqSelect,
  });
};

const updatePlatformFaq = async (id: string, data: UpdateFaqInput) => {
  await getPlatformFaq(id);

  try {
    return await prisma.commonFaq.update({
      where: { id },
      data,
      select: faqSelect,
    });
  } catch (err) {
    if (isRecordNotFound(err)) {
      throw new ApiError(404, "FAQ not found");
    }
    throw err;
  }
};

const deletePlatformFaq = async (id: string) => {
  await getPlatformFaq(id);

  await prisma.commonFaq.delete({ where: { id } });

  return { message: "FAQ deleted" };
};

// --- Public platform FAQs ---

const listPublicPlatformFaqs = async () => {
  const platformId = await getPlatformId();

  return prisma.commonFaq.findMany({
    where: {
      platformId,
      ownerType: CommonFaqOwnerType.PLATFORM,
      isActive: true,
    },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
    select: publicFaqSelect,
  });
};

export {
  listSellerFaqs,
  getSellerFaq,
  createSellerFaq,
  updateSellerFaq,
  deleteSellerFaq,
  listPlatformFaqs,
  getPlatformFaq,
  createPlatformFaq,
  updatePlatformFaq,
  deletePlatformFaq,
  listPublicPlatformFaqs,
};
