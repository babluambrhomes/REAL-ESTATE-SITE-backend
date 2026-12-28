import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import { getPaginationParams, buildPagination } from "../../helpers";
import { listingCardSelect, toCard } from "../listing/listing.select";
import { ListingStatus, VerificationStatus } from "../../generated/prisma/enums";
import { WishlistQueryInput } from "./listingWishlist.validation";

const toggleWishlist = async (userId: string, listingId: string) => {
  const listing = await prisma.listing.findFirst({
    where: {
      id: listingId,
      listingStatus: ListingStatus.PUBLISHED,
      verificationStatus: VerificationStatus.VERIFIED,
    },
    select: { id: true },
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  const existing = await prisma.listingLike.findUnique({
    where: {
      userId_listingId: { userId, listingId },
    },
    select: { id: true },
  });

  if (existing) {
    const [, updatedListing] = await prisma.$transaction([
      prisma.listingLike.delete({
        where: { id: existing.id },
      }),
      prisma.listing.update({
        where: { id: listingId },
        data: { likesCount: { decrement: 1 } },
        select: { likesCount: true },
      }),
    ]);

    return {
      saved: false,
      likesCount: updatedListing.likesCount,
    };
  }

  const [, updatedListing] = await prisma.$transaction([
    prisma.listingLike.create({
      data: { userId, listingId },
    }),
    prisma.listing.update({
      where: { id: listingId },
      data: { likesCount: { increment: 1 } },
      select: { likesCount: true },
    }),
  ]);

  return {
    saved: true,
    likesCount: updatedListing.likesCount,
  };
};

const getMyWishlist = async (userId: string, query: WishlistQueryInput) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const [likes, total] = await Promise.all([
    prisma.listingLike.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: {
        createdAt: true,
        listing: {
          select: listingCardSelect,
        },
      },
    }),
    prisma.listingLike.count({ where: { userId } }),
  ]);

  const data = likes.map((like) => ({
    savedAt: like.createdAt,
    ...toCard(like.listing),
  }));

  return {
    data,
    ...buildPagination(total, page, limit),
  };
};

export { toggleWishlist, getMyWishlist };
