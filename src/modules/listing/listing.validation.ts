import { z } from "zod";
import {
  ConstructionStatus,
  FacingDirection,
  FurnishingStatus,
  ListingStatus,
  ListingType,
  ListedBy,
  OwnershipType,
  ParkingType,
  PriceUnit,
  TransactionType,
  VerificationStatus,
} from "../../generated/prisma/enums";
import { getListingFormDefinition } from "./LISTING_FORM_CATALOG";

const enumValues = <T extends Record<string, string>>(
  source: T
): [T[keyof T], ...T[keyof T][]] =>
  Object.values(source) as [T[keyof T], ...T[keyof T][]];

export const transactionTypes = enumValues(TransactionType);
export const listingTypes = enumValues(ListingType);
export const listingStatuses = enumValues(ListingStatus);
export const ownershipTypes = enumValues(OwnershipType);
export const listedBys = enumValues(ListedBy);
export const furnishingStatuses = enumValues(FurnishingStatus);
export const availabilityStatuses = enumValues(ConstructionStatus);
export const priceUnits = enumValues(PriceUnit);
export const verificationStatuses = enumValues(VerificationStatus);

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

export const createSaleDetailsSchema = z.object({
  price: decimalString("Price"),
  mrpPrice: decimalString("MRP price").optional(),
  pricePerSqft: decimalString("Price per sqft").optional(),
  discountPercent: discountPercentSchema.optional(),
  isNegotiable: z.boolean().optional(),
  bookingAmount: decimalString("Booking amount").optional(),
  maintenanceCharges: decimalString("Maintenance charges").optional(),
  otherCharges: decimalString("Other charges").optional(),
});

export const createRentDetailsSchema = z.object({
  monthlyRent: decimalString("Monthly rent"),
  rentPerSqft: decimalString("Rent per sqft").optional(),
  securityDeposit: decimalString("Security deposit").optional(),
  maintenanceCharges: decimalString("Maintenance charges").optional(),
  maintenanceIncluded: z.boolean().optional(),
  lockInPeriodMonths: z.number().int().min(0).optional(),
  noticePeriodDays: z.number().int().min(0).optional(),
  availableFrom: z.coerce.date().optional(),
  isNegotiable: z.boolean().optional(),
  bookingAmount: decimalString("Booking amount").optional(),
});

export const createLeaseDetailsSchema = z.object({
  leaseAmount: decimalString("Lease amount"),
  leaseDurationMonths: z.number().int().min(1).optional(),
  securityDeposit: decimalString("Security deposit").optional(),
  maintenanceCharges: decimalString("Maintenance charges").optional(),
  lockInPeriodMonths: z.number().int().min(0).optional(),
  noticePeriodDays: z.number().int().min(0).optional(),
  leaseStartDate: z.coerce.date().optional(),
  renewalAllowed: z.boolean().optional(),
  renewalTerms: z.string().trim().max(5000).optional(),
  isNegotiable: z.boolean().optional(),
});

export const createConfigurationSchema = z.object({
  variantName: z.string().trim().min(1, "Variant name is required").max(100),
  variantCode: z.string().trim().max(100).optional(),
  transactionTypes: z.array(z.enum(transactionTypes)).min(1).optional(),
  displayOrder: z.number().int().min(0).optional(),

  bedrooms: z.number().int().min(0).optional(),
  bathrooms: z.number().int().min(0).optional(),
  balconies: z.number().int().min(0).optional(),
  totalArea: decimalString("Total area").optional(),
  totalAreaUnit: areaUnitSchema.optional(),
  plotArea: decimalString("Plot area").optional(),
  plotAreaUnit: z.string().optional(),
  carpetArea: decimalString("Carpet area").optional(),
  carpetAreaUnit: z.string().optional(),
  superBuiltUpArea: decimalString("Super built-up area").optional(),
  superBuiltUpAreaUnit: z.string().optional(),
  builtUpArea: decimalString("Built-up area").optional(),
  builtUpAreaUnit: z.string().optional(),
  floorNumber: z.number().int().min(0).optional(),
  totalFloors: z.number().int().min(0).optional(),
  availabilityStatus: z.enum(availabilityStatuses).optional(),
  possessionDate: z.coerce.date().optional(),
  inventoryCount: z.number().int().min(0).optional(),
  furnishingStatus: z.enum(furnishingStatuses).optional(),
  furnishingItems: z.array(z.record(z.string(), z.any())).optional(),

  towerName: z.string().trim().max(200).optional(),
  unitNumber: z.string().trim().max(100).optional(),
  isPenthouse: z.boolean().optional(),
  societyName: z.string().trim().max(200).optional(),
  societyAmenities: z.array(z.string()).optional(),
  isGatedCommunity: z.boolean().optional(),
  totalTowers: z.number().int().min(0).optional(),
  projectName: z.string().trim().max(200).optional(),
  builderName: z.string().trim().max(200).optional(),
  liftAvailable: z.boolean().optional(),
  propertyOnFloor: z.number().int().min(0).optional(),
  terraceArea: decimalString("Terrace area").optional(),
  terraceAreaUnit: z.string().trim().max(30).optional(),
  hasPrivateTerrace: z.boolean().optional(),
  hasPrivateLift: z.boolean().optional(),
  viewType: z.string().trim().max(100).optional(),
  layoutType: z.string().trim().max(100).optional(),

  houseStructure: z.string().trim().max(200).optional(),
  hasTerrace: z.boolean().optional(),
  hasGarden: z.boolean().optional(),
  constructionYear: z.number().int().min(0).max(2100).optional(),
  parkingType: z.enum(enumValues(ParkingType)).optional(),
  parkingCount: z.number().int().min(0).optional(),
  hasSwimmingPool: z.boolean().optional(),
  hasServantRoom: z.boolean().optional(),

  plotLength: decimalString("Plot length").optional(),
  plotWidth: decimalString("Plot width").optional(),
  dimensionUnit: z.string().trim().max(30).optional(),
  facing: z.enum(enumValues(FacingDirection)).optional(),
  roadWidth: decimalString("Road width").optional(),
  roadWidthUnit: z.string().trim().max(30).optional(),
  isCornerPlot: z.boolean().optional(),
  boundaryWall: z.boolean().optional(),
  approvedBy: z.string().trim().max(200).optional(),
  landUse: z.string().trim().max(200).optional(),
  soilType: z.string().trim().max(100).optional(),
  irrigationSource: z.string().trim().max(200).optional(),
  waterSource: z.string().trim().max(200).optional(),
  currentCrop: z.string().trim().max(200).optional(),

  commercialType: z.string().trim().max(200).optional(),
  frontage: decimalString("Frontage").optional(),
  frontageUnit: z.string().trim().max(30).optional(),
  powerLoad: decimalString("Power load").optional(),
  powerLoadUnit: z.string().trim().max(30).optional(),
  washrooms: z.number().int().min(0).optional(),
  hasPantry: z.boolean().optional(),
  hasReceptionArea: z.boolean().optional(),
  suitableFor: z.string().trim().max(2000).optional(),

  genderPreference: z.string().trim().max(50).optional(),
  foodIncluded: z.boolean().optional(),
  mealsIncluded: z.string().trim().max(200).optional(),
  houseRules: z.string().trim().max(5000).optional(),
  gateClosingTime: z.string().trim().max(50).optional(),
  occupancyType: z.string().trim().max(100).optional(),
  attachedBathroom: z.boolean().optional(),
  roomType: z.string().trim().max(100).optional(),
  totalBeds: z.number().int().min(0).optional(),
  availableBeds: z.number().int().min(0).optional(),
  acAvailable: z.boolean().optional(),
  wifiIncluded: z.boolean().optional(),
  laundryIncluded: z.boolean().optional(),
  parkingAvailable: z.boolean().optional(),
  noticePeriodDays: z.number().int().min(0).optional(),
  communityRules: z.string().trim().max(5000).optional(),
  housekeepingIncluded: z.boolean().optional(),
  minimumStayMonths: z.number().int().min(0).optional(),

  saleDetails: createSaleDetailsSchema.optional(),
  rentDetails: createRentDetailsSchema.optional(),
  leaseDetails: createLeaseDetailsSchema.optional(),
});

export const updateConfigurationSchema = createConfigurationSchema.partial();

export const createListingSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(300),
  description: z.string().trim().max(10000).optional(),
  listingType: z.enum(listingTypes),
  listingStatus: z.enum(listingStatuses).optional(),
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
  ageOfListing: z.number().int().min(0).max(200).optional(),

  amenities: z.array(z.string()).optional(),
  nearbyPlaces: z.array(z.string()).optional(),
  societyInfo: z.record(z.string(), z.any()).optional(),

  priceJustification: z.string().trim().max(5000).optional(),
  otherAdvantages: z.array(z.string().trim().min(1)).optional(),
  locationAdvantage: z.string().trim().max(5000).optional(),
  brochure: z.string().trim().max(2000).optional(),
  marketOutlook: z.string().trim().max(5000).optional(),
  images: z.array(imageObject).max(30).optional(),
  floorPlans: z.array(floorPlanObject).optional(),
  tour360: z.array(imageObject).optional(),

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

  configurations: z
    .array(createConfigurationSchema)
    .min(1, "At least one configuration is required"),
});

export const updateListingSchema = createListingSchema.partial();

export const updateListingStatusSchema = z.object({
  listingStatus: z.enum([
    ListingStatus.DRAFT,
    ListingStatus.PUBLISHED,
    ListingStatus.PAUSED,
  ]),
});

export const verifyListingSchema = z.object({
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
  listingType: z.enum(listingTypes).optional(),
  listingStatus: z.enum(listingStatuses).optional(),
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

export const listingFormQuerySchema = z
  .object({
    listingType: z.string().trim().min(1).optional(),
    propertyType: z.string().trim().min(1).optional(),
    transactionType: z.string().trim().min(1, "transactionType is required"),
  })
  .superRefine((data, ctx) => {
    const rawType = data.listingType;
    if (!rawType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["listingType"],
        message: "listingType is required",
      });
      return;
    }
    if (!getListingFormDefinition(rawType, data.transactionType)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["listingType"],
        message: `Unsupported listingType (${rawType}) or transactionType (${data.transactionType})`,
      });
    }
  });

export type ListingFormQueryInput = z.infer<typeof listingFormQuerySchema>;
export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type CreateConfigurationInput = z.infer<typeof createConfigurationSchema>;
export type UpdateConfigurationInput = z.infer<typeof updateConfigurationSchema>;
export type ListQueryInput = z.infer<typeof listQuerySchema>;
