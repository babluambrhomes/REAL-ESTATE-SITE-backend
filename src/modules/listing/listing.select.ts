import { Prisma } from "../../generated/prisma/client";
import { ListingStatus } from "../../generated/prisma/enums";
import {
  sellerIdentitySelect,
  resolveSellerIdentity,
  SellerIdentity,
  readyVideoRelationSelect,
  withVideoUrls,
} from "../../helpers";

export const PUBLIC_LISTING_STATUSES: ListingStatus[] = [
  ListingStatus.PUBLISHED,
  ListingStatus.UNDER_OFFER,
];

export const configurationSelect = {
  id: true,
  variantName: true,
  variantCode: true,
  transactionTypes: true,
  displayOrder: true,
  villaDetails: true,
  houseDetails: true,
  apartmentDetails: true,
  builderFloorDetails: true,
  penthouseDetails: true,
  studioDetails: true,
  pgRoomDetails: true,
  coLivingDetails: true,
  plotDetails: true,
  agriculturalLandDetails: true,
  farmHouseDetails: true,
  commercialDetails: true,
  saleDetails: true,
  rentDetails: true,
  leaseDetails: true,
} satisfies Prisma.ListingConfigurationSelect;

export const listingCardSelect: Prisma.ListingSelect = {
  id: true,
  listingCode: true,
  title: true,
  slug: true,
  description: true,
  listingType: true,
  listingStatus: true,
  verificationStatus: true,
  city: true,
  state: true,
  pincode: true,
  images: true,
  floorPlans: true,
  tour360: true,
  isFeatured: true,
  viewsCount: true,
  likesCount: true,
  averageRating: true,
  ratingCount: true,
  createdAt: true,
  user: { select: { id: true, sellerProfile: { select: sellerIdentitySelect } } },
  organization: {
    select: { id: true, name: true, sellerProfile: { select: sellerIdentitySelect } },
  },
  configurations: {
    orderBy: { displayOrder: "asc" },
    select: configurationSelect,
  },
};

export const listingDetailSelect: Prisma.ListingSelect = {
  ...listingCardSelect,
  addressLine: true,
  country: true,
  latitude: true,
  longitude: true,
  googleMapLink: true,
  ownershipType: true,
  listedBy: true,
  ageOfListing: true,
  amenities: true,
  nearbyPlaces: true,
  societyInfo: true,
  priceJustification: true,
  otherAdvantages: true,
  locationAdvantage: true,
  brochure: true,
  marketOutlook: true,
  videoUploads: readyVideoRelationSelect,
  reraNumber: true,
  registrationNumber: true,
  taxAssessment: true,
  encumbrance: true,
  contactName: true,
  contactPhone: true,
  contactEmail: true,
  metaTitle: true,
  metaDescription: true,
  metaKeywords: true,
  verifiedAt: true,
  verifiedBy: true,
  userId: true,
  organizationId: true,
  updatedAt: true,
  faqs: {
    where: { isActive: true },
    orderBy: { displayOrder: "asc" },
    select: { id: true, question: true, answer: true, displayOrder: true },
  },
};

export const asImageList = (
  value: unknown
): { url: string; isFeatured?: boolean }[] => {
  if (!Array.isArray(value)) return [];
  return value as { url: string; isFeatured?: boolean }[];
};

const configurationPrice = (config: any): number | null => {
  const prices = [
    config.saleDetails?.price,
    config.rentDetails?.monthlyRent,
    config.leaseDetails?.leaseAmount,
  ]
    .filter((v) => v !== null && v !== undefined)
    .map((v) => Number(v));
  return prices.length ? Math.min(...prices) : null;
};

export const toCard = (listing: any) => {
  const images = asImageList(listing.images);
  const featuredImage =
    images.find((i) => i.isFeatured)?.url ?? images[0]?.url ?? null;
  const configPrices = (listing.configurations ?? [])
    .map(configurationPrice)
    .filter((p: number | null) => p !== null);
  const minPrice = configPrices.length ? Math.min(...configPrices) : null;

  const seller: SellerIdentity | null = resolveSellerIdentity(listing);
  const organization = listing.organization
    ? { id: listing.organization.id, name: listing.organization.name }
    : null;

  const {
    images: _imgs,
    configurations: _configurations,
    user: _user,
    organization: _org,
    ...rest
  } = listing;

  return withVideoUrls({
    ...rest,
    organization,
    seller,
    minPrice,
    featuredImage,
    imagesCount: images.length,
    configurations: listing.configurations,
  });
};
