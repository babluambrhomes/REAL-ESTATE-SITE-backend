import prisma from "../../config/prisma";
import { VerificationStatus } from "../../generated/prisma/enums";
import type { Prisma } from "../../generated/prisma/client";
import {
  PUBLIC_LISTING_STATUSES,
  listingCardSelect,
  toCard,
} from "../listing/listing.select";
import type {
  CompareListingsInput,
  SuggestListingsQueryInput,
} from "./listingCompare.validation";

type ConfigCard = {
  id: string;
  saleDetails?: { price: unknown } | null;
  rentDetails?: { monthlyRent: unknown } | null;
  leaseDetails?: { leaseAmount: unknown } | null;
  villaDetails?: { bedrooms: number | null } | null;
  houseDetails?: { bedrooms: number | null } | null;
  flatDetails?: { bedrooms: number | null } | null;
  apartmentDetails?: { bedrooms: number | null } | null;
  pgDetails?: { bedrooms: number | null } | null;
  coLivingDetails?: { bedrooms: number | null } | null;
};

const configPrice = (config: ConfigCard): number | null => {
  const prices = [
    config.saleDetails?.price,
    config.rentDetails?.monthlyRent,
    config.leaseDetails?.leaseAmount,
  ]
    .filter((v) => v !== null && v !== undefined)
    .map((v) => Number(v));
  return prices.length ? Math.min(...prices) : null;
};

const configBedrooms = (config: ConfigCard): number | null =>
  config.villaDetails?.bedrooms ??
  config.houseDetails?.bedrooms ??
  config.flatDetails?.bedrooms ??
  config.apartmentDetails?.bedrooms ??
  config.pgDetails?.bedrooms ??
  config.coLivingDetails?.bedrooms ??
  null;

export const compareListings = async (input: CompareListingsInput) => {
  const listingIds = [
    ...new Set(input.listings.map((item) => item.listingId)),
  ];

  const listings = await prisma.listing.findMany({
    where: {
      id: { in: listingIds },
      listingStatus: { in: PUBLIC_LISTING_STATUSES },
      verificationStatus: VerificationStatus.VERIFIED,
    },
    select: listingCardSelect,
  });

  const byId = new Map(listings.map((listing) => [listing.id, listing]));

  const results = [];
  for (const { listingId, variantId } of input.listings) {
    const listing = byId.get(listingId);
    if (!listing) continue;

    const hasConfig = listing.configurations.some((c) => c.id === variantId);
    if (!hasConfig) continue;

    results.push({ ...toCard(listing), selectedConfigurationId: variantId });
  }

  return results;
};

const pickConfigurationId = (
  listing: { configurations?: ConfigCard[] | null },
  query: SuggestListingsQueryInput
): string | null => {
  const configs = listing.configurations ?? [];
  if (configs.length === 0) return null;

  const targetPrice = query.maxPrice ?? query.minPrice;

  return configs
    .map((config, index) => {
      const price = configPrice(config);
      const priceScore =
        targetPrice === undefined || price === null
          ? index
          : Math.abs(price - targetPrice) / Math.max(targetPrice, 1);
      const bedroomScore =
        query.bedrooms !== undefined && configBedrooms(config) !== query.bedrooms
          ? 1000
          : 0;

      return {
        id: config.id,
        score: priceScore + bedroomScore + index * 0.0001,
      };
    })
    .sort((a, b) => a.score - b.score)[0].id;
};

export const suggestListingPairs = async (
  query: SuggestListingsQueryInput
) => {
  const where: Prisma.ListingWhereInput = {
    listingStatus: { in: PUBLIC_LISTING_STATUSES },
    verificationStatus: VerificationStatus.VERIFIED,
  };

  if (query.city) where.city = { equals: query.city, mode: "insensitive" };
  if (query.listingType) where.listingType = query.listingType;

  const configurationFilter: Prisma.ListingConfigurationWhereInput = {};
  if (query.transactionType) {
    configurationFilter.transactionTypes = { has: query.transactionType };
  }
  if (Object.keys(configurationFilter).length > 0) {
    where.configurations = { some: configurationFilter };
  }

  const listings = await prisma.listing.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 10,
    select: listingCardSelect,
  });

  const cards = listings.map((listing) => ({
    ...toCard(listing),
    selectedConfigurationId: pickConfigurationId(listing, query),
  }));

  const pairs: { source: (typeof cards)[number]; suggestion: (typeof cards)[number] }[] = [];
  for (let index = 0; index + 1 < cards.length && pairs.length < 5; index += 2) {
    pairs.push({ source: cards[index], suggestion: cards[index + 1] });
  }

  return pairs;
};
