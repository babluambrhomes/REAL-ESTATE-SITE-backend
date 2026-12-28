import { z } from "zod";
import { PUBLIC_LISTING_STATUSES } from "../listing/listing.select";
import {
  availabilityStatuses,
  furnishingStatuses,
  listedBys,
  ownershipTypes,
  listingTypes,
  listingStatuses,
  transactionTypes,
  verificationStatuses,
} from "../listing/listing.validation";

export const publicListingStatuses = PUBLIC_LISTING_STATUSES as unknown as readonly [
  string,
  ...string[],
];

export const sortOptions = [
  "relevance",
  "distance",
  "newest",
  "price_asc",
  "price_desc",
  "popular",
] as const;

const boundsRegex = /^-?\d+\.?\d*,-?\d+\.?\d*,-?\d+\.?\d*,-?\d+\.?\d*$/;

export const searchQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional(),

  // Text search
  q: z.string().trim().max(200).optional(),

  // Location
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.1).max(100).optional(),

  // Map viewport bounding box: "lat1,lng1,lat2,lng2"
  bounds: z
    .string()
    .regex(boundsRegex, "Bounds format: lat1,lng1,lat2,lng2")
    .optional(),

  // Listing filters
  transactionType: z.enum(transactionTypes).optional(),
  listingType: z.enum(listingTypes).optional(),
  listingStatus: z.enum(publicListingStatuses).optional(),

  // Price
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),

  // Rooms
  bedrooms: z.coerce.number().int().min(0).optional(),
  bathrooms: z.coerce.number().int().min(0).optional(),

  // BHK shortcut
  bhk: z.enum(["1", "2", "3", "4", "5", "6", "7", "8"]).optional(),

  // Location text
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),

  // Listing features
  furnishingStatus: z.enum(furnishingStatuses).optional(),
  availabilityStatus: z.enum(availabilityStatuses).optional(),
  ownershipType: z.enum(ownershipTypes).optional(),
  listedBy: z.enum(listedBys).optional(),

  // Flags
  isFeatured: z.enum(["true", "false"]).optional(),
  // Was `isVerified` boolean. Now the VerificationStatus enum, so buyers
  // can filter for PENDING/REJECTED too and staff can review queues.
  verificationStatus: z.enum(verificationStatuses).optional(),

  // Seller
  sellerSlug: z.string().trim().max(100).optional(),

  // Sort
  sort: z.enum(sortOptions).optional(),
});

export type SearchQueryInput = z.infer<typeof searchQuerySchema>;

// ============================================================
// Filter Suggestions (location + trending based)
// ============================================================
export const suggestionsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  city: z.string().trim().max(100).optional(),
  radiusKm: z.coerce.number().min(1).max(200).optional(),
  transactionType: z.enum(transactionTypes).optional(),
});

export type SuggestionsQueryInput = z.infer<typeof suggestionsQuerySchema>;
