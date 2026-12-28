import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import { ownedListingWhere, ownedListingRelation } from "../../helpers";
import { SellerContext } from "../../types";
import {
  CreateFaqInput,
  UpdateFaqInput,
  ReorderFaqsInput,
} from "./listingFaq.validation";

const faqSelect = {
  id: true,
  listingId: true,
  question: true,
  answer: true,
  displayOrder: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

const ensureOwnListing = async (ctx: SellerContext, listingId: string) => {
  const listing = await prisma.listing.findFirst({
    where: { ...ownedListingWhere(ctx), id: listingId },
    select: { id: true, title: true, slug: true },
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  return listing;
};

const findOwnFaq = async (ctx: SellerContext, id: string) => {
  const faq = await prisma.listingFaq.findFirst({
    where: { id, listing: ownedListingRelation(ctx) },
    select: faqSelect,
  });

  if (!faq) {
    throw new ApiError(404, "FAQ not found");
  }

  return faq;
};

const nextDisplayOrder = async (listingId: string) => {
  const last = await prisma.listingFaq.findFirst({
    where: { listingId },
    orderBy: { displayOrder: "desc" },
    select: { displayOrder: true },
  });

  return (last?.displayOrder ?? 0) + 1;
};

const createFaq = async (ctx: SellerContext, data: CreateFaqInput) => {
  const listing = await ensureOwnListing(ctx, data.listingId);

  const displayOrder =
    data.displayOrder ?? (await nextDisplayOrder(listing.id));

  return prisma.listingFaq.create({
    data: {
      listingId: listing.id,
      question: data.question,
      answer: data.answer,
      displayOrder,
      isActive: data.isActive ?? true,
    },
    select: faqSelect,
  });
};

const listFaqs = async (ctx: SellerContext, listingId: string) => {
  const listing = await ensureOwnListing(ctx, listingId);

  const faqs = await prisma.listingFaq.findMany({
    where: { listingId: listing.id },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
    select: faqSelect,
  });

  return { listing, data: faqs, total: faqs.length };
};

const getFaq = async (ctx: SellerContext, id: string) => {
  return findOwnFaq(ctx, id);
};

const updateFaq = async (ctx: SellerContext, id: string, data: UpdateFaqInput) => {
  const faq = await findOwnFaq(ctx, id);

  return prisma.listingFaq.update({
    where: { id: faq.id },
    data,
    select: faqSelect,
  });
};

const deleteFaq = async (ctx: SellerContext, id: string) => {
  const faq = await findOwnFaq(ctx, id);

  await prisma.listingFaq.delete({ where: { id: faq.id } });

  return { message: "FAQ deleted" };
};

const reorderFaqs = async (ctx: SellerContext, data: ReorderFaqsInput) => {
  const listing = await ensureOwnListing(ctx, data.listingId);

  const ids = data.faqs.map((f) => f.id);
  const count = await prisma.listingFaq.count({
    where: { id: { in: ids }, listingId: listing.id },
  });

  if (count !== new Set(ids).size) {
    throw new ApiError(400, "Some FAQs do not belong to this listing");
  }

  await prisma.$transaction(
    data.faqs.map((f) =>
      prisma.listingFaq.update({
        where: { id: f.id },
        data: { displayOrder: f.displayOrder },
      })
    )
  );

  const faqs = await prisma.listingFaq.findMany({
    where: { listingId: listing.id },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
    select: faqSelect,
  });

  return { message: "FAQ order updated", data: faqs, total: faqs.length };
};

export {
  createFaq,
  listFaqs,
  getFaq,
  updateFaq,
  deleteFaq,
  reorderFaqs,
};
