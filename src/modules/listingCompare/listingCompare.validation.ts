import { z } from "zod";
import { listingTypes, transactionTypes } from "../listing/listing.validation";

const compareListingItemSchema = z.object({
  listingId: z.string().uuid("Invalid listing id"),
  variantId: z.string().uuid("Invalid configuration id"),
});

export const compareListingsSchema = z.object({
  listings: z
    .array(compareListingItemSchema)
    .min(1, "At least one listing is required")
    .max(5, "Maximum 5 listings allowed"),
});

export const suggestListingsQuerySchema = z
  .object({
    city: z.string().trim().max(100).optional(),
    listingType: z.enum(listingTypes).optional(),
    transactionType: z.enum(transactionTypes).optional(),
    bedrooms: z.coerce.number().int().min(0).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    { message: "minPrice must be less than or equal to maxPrice" }
  );

export type CompareListingsInput = z.infer<typeof compareListingsSchema>;
export type SuggestListingsQueryInput = z.infer<
  typeof suggestListingsQuerySchema
>;
