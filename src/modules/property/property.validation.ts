import { z } from "zod";
import {
  ConstructionStatus,
  FurnishingStatus,
  ListingStatus,
  ListedBy,
  OwnershipType,
  PriceUnit,
  PropertyStatus,
  PropertyType,
  TransactionType,
  VerificationStatus,
} from "../../generated/prisma/enums";

const enumValues = <T extends Record<string, string>>(
  source: T
): [T[keyof T], ...T[keyof T][]] =>
  Object.values(source) as [T[keyof T], ...T[keyof T][]];

export const transactionTypes = enumValues(TransactionType);
export const propertyTypes = enumValues(PropertyType);

/**
 * Every status a seller or admin may set.
 *
 * This is the full list, including DRAFT and WITHDRAWN, because the endpoints
 * using it are the ones that legitimately set those. It is deliberately
 * wider than PUBLIC_PROPERTY_STATUSES — public read filters are narrowed to
 * that allowlist separately, in property/search/suggestions.
 */
export const propertyStatuses = enumValues(PropertyStatus);

export const ownershipTypes = enumValues(OwnershipType);

export const listedBys = enumValues(ListedBy);

export const furnishingStatuses = enumValues(FurnishingStatus);

export const availabilityStatuses = enumValues(ConstructionStatus);

export const priceUnits = enumValues(PriceUnit);

const decimalString = (label: string) =>
  z
    .union([
      z.string().regex(/^\d+(\.\d+)?$/, `${label} must be a valid number`),
      z.number().finite(),
    ])
    .refine((v) => Number(v) >= 0, `${label} must be a non-negative number`);

const discountPercentSchema = decimalString("Discount percent").refine(
  (v) => Number(v) <= 100,
  "Discount percent must be between 0 and 100"
);

const areaUnits: ["sqft", "sqmt", "sqyd", "hectare", "acre"] = [
  "sqft",
  "sqmt",
  "sqyd",
  "hectare",
  "acre",
];

const areaUnitSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.enum(areaUnits)
);

const latSchema = z
  .union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/)])
  .refine((v) => Number(v) >= -90 && Number(v) <= 90, "Latitude must be between -90 and 90");

const lngSchema = z
  .union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/)])
  .refine((v) => Number(v) >= -180 && Number(v) <= 180, "Longitude must be between -180 and 180");

const imageObject = z.object({
  url: z.string().trim().min(1, "Image url is required"),
  isFeatured: z.boolean().optional(),
});

const floorPlanObject = z.object({
  url: z.string().trim().min(1, "Floor plan url is required").max(2000),
  title: z.string().trim().max(300).optional(),
});

export const createVariantSchema = z.object({
  variantName: z.string().trim().min(1, "Variant name is required").max(100),
  bedrooms: z.number().int().min(0).optional(),
  bathrooms: z.number().int().min(0).optional(),
  balconies: z.number().int().min(0).optional(),
  price: decimalString("Price"),
  priceUnit: z.enum(priceUnits).optional(),
  totalPrice: decimalString("Total price").optional(),
  mrpPrice: decimalString("MRP price").optional(),
  pricePerSqft: decimalString("Price per sqft").optional(),
  discountPercent: discountPercentSchema.optional(),
  maintenanceCharges: decimalString("Maintenance charges").optional(),
  bookingAmount: decimalString("Booking amount").optional(),
  otherCharges: decimalString("Other charges").optional(),
  totalArea: decimalString("Total area"),
  totalAreaUnit: areaUnitSchema,
  carpetArea: decimalString("Carpet area").optional(),
  carpetAreaUnit: z.string().optional(),
  superBuiltUpArea: decimalString("Super built-up area").optional(),
  superBuiltUpAreaUnit: z.string().optional(),
  plotArea: decimalString("Plot area").optional(),
  plotAreaUnit: z.string().optional(),
  floorNumber: z.number().int().min(0).optional(),
  totalFloors: z.number().int().min(0).optional(),
  availabilityStatus: z.enum(availabilityStatuses).optional(),
  possessionDate: z.coerce.date().optional(),
  isAvailable: z.boolean().optional(),
  inventoryCount: z.number().int().min(0).optional(),
  furnishingStatus: z.enum(furnishingStatuses).optional(),
  furnishingItems: z.array(z.record(z.string(), z.any())).optional(),
  images: z.array(imageObject).optional(),
  floorPlans: z.array(floorPlanObject).optional(),
  brochure: z.string().trim().optional(),
  marketOutlook: z.string().trim().max(5000).optional(),
  seoKeywords: z.string().trim().max(500).optional(),
  displayOrder: z.number().int().min(0).optional(),
});

export const updateVariantSchema = createVariantSchema.partial();

export const createPropertySchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(300),
  description: z.string().trim().max(10000).optional(),
  transactionType: z.enum(transactionTypes),
  propertyType: z.enum(propertyTypes),
  propertyStatus: z.enum(propertyStatuses).optional(),
  organizationId: z.string().uuid("Invalid organization").optional(),

  addressLine: z.string().trim().max(500).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  country: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),
  latitude: latSchema.optional(),
  longitude: lngSchema.optional(),
  googleMapLink: z.string().trim().max(2000).optional(),

  ownershipType: z.enum(ownershipTypes).optional(),
  listedBy: z.enum(listedBys).optional(),
  ageOfProperty: z.number().int().min(0).max(200).optional(),

  amenities: z.array(z.string()).optional(),
  nearbyPlaces: z.array(z.string()).optional(),
  societyInfo: z.record(z.string(), z.any()).optional(),

  priceJustification: z.string().trim().max(5000).optional(),
  otherAdvantages: z.array(z.string().trim().min(1)).optional(),
  locationAdvantage: z.string().trim().max(5000).optional(),

  reraNumber: z.string().trim().max(100).optional(),
  registrationNumber: z.string().trim().max(100).optional(),
  taxAssessment: z.string().trim().max(100).optional(),
  encumbrance: z.string().trim().max(1000).optional(),

  contactName: z.string().trim().max(200).optional(),
  contactPhone: z.string().trim().max(20).optional(),
  contactEmail: z.string().email("Enter a valid email").trim().toLowerCase().optional(),

  metaTitle: z.string().trim().max(200).optional(),
  metaDescription: z.string().trim().max(500).optional(),
  metaKeywords: z.string().trim().max(500).optional(),

  variants: z
    .array(createVariantSchema)
    .min(1, "At least one variant (BHK config) is required"),
});

export const updatePropertySchema = createPropertySchema.partial();

export const listingStatuses = enumValues(ListingStatus);

// Derived from the Prisma VerificationStatus enum. There is deliberately no
// IN_REVIEW: staff either have looked at it or have not.
export const verificationStatuses = enumValues(VerificationStatus);

export const updatePropertyStatusSchema = z.object({
  propertyStatus: z.enum(propertyStatuses),
});

export const verifyPropertySchema = z.object({
  verificationStatus: z.enum(verificationStatuses),
});

export const setListingStatusSchema = z.object({
  listingStatus: z.enum(listingStatuses),
});

export const setImagesSchema = z.object({
  images: z.array(imageObject).max(30, "Maximum 30 images allowed"),
});

export const removeImageSchema = z.object({
  url: z.string().trim().min(1, "Image url is required"),
});

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).optional(),
  q: z.string().trim().max(200).optional(),
  transactionType: z.enum(transactionTypes).optional(),
  propertyType: z.enum(propertyTypes).optional(),
  propertyStatus: z.enum(propertyStatuses).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  bedrooms: z.coerce.number().int().min(0).optional(),
  furnishingStatus: z.enum(furnishingStatuses).optional(),
  availabilityStatus: z.enum(availabilityStatuses).optional(),
  isFeatured: z.enum(["true", "false"]).optional(),
  sellerSlug: z.string().trim().max(100).optional(),
  sort: z
    .enum(["newest", "price_asc", "price_desc", "popular"])
    .optional(),
});

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type UpdatePropertyInput = z.infer<typeof updatePropertySchema>;
export type CreateVariantInput = z.infer<typeof createVariantSchema>;
export type UpdateVariantInput = z.infer<typeof updateVariantSchema>;
export type ListQueryInput = z.infer<typeof listQuerySchema>;
