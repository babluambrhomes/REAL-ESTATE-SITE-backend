export type FormFieldType =
  | "text"
  | "textarea"
  | "number"
  | "boolean"
  | "select"
  | "date"
  | "array"
  | "json"
  | "images";

export interface FormField {
  key: string;
  label: string;
  type: FormFieldType;
  required?: boolean;
  options?: readonly string[];
}

export interface ListingFormDefinition {
  listingType: string;
  transactionType: string;
  detailKey: string;
  transactionKey: string;
  fields: FormField[];
}

export const ACTIVE_LISTING_TYPES = [
  "APARTMENT",
  "HOUSE",
  "VILLA",
  "BUILDER_FLOOR",
  "PENTHOUSE",
  "STUDIO",
  "PLOT",
  "AGRICULTURAL_LAND",
  "FARM_HOUSE",
  "PG_ROOM",
  "CO_LIVING",
  "COMMERCIAL_SHOP",
  "COMMERCIAL_OFFICE",
  "COMMERCIAL_BUILDING",
  "SHOWROOM",
  "WAREHOUSE",
] as const;

export const TRANSACTION_TYPES = ["SALE", "RENT", "LEASE"] as const;

export const LISTING_FORM_OPTIONS = {
  listingType: ACTIVE_LISTING_TYPES,
  transactionType: TRANSACTION_TYPES,
  constructionStatus: ["READY_TO_MOVE", "UNDER_CONSTRUCTION", "NEW_LAUNCH"],
  furnishingStatus: ["FURNISHED", "SEMI_FURNISHED", "UNFURNISHED"],
  ownershipType: ["FREEHOLD", "LEASEHOLD", "CO_OPERATIVE", "POWER_OF_ATTORNEY"],
  listedBy: ["OWNER", "AGENT", "BUILDER"],
  facingDirection: ["NORTH", "SOUTH", "EAST", "WEST", "NORTH_EAST", "NORTH_WEST", "SOUTH_EAST", "SOUTH_WEST"],
  parkingType: ["OPEN", "COVERED", "BASEMENT", "STREET", "NONE"],
  areaUnit: ["sqft", "sqmt", "sqyd", "hectare", "acre"],
  genderPreference: ["MALE", "FEMALE", "ANY"],
} as const;

const f = (
  key: string,
  label: string,
  type: FormFieldType,
  required = false,
  options?: readonly string[]
): FormField => (options ? { key, label, type, required, options } : { key, label, type, required });

export const COMMON_LISTING_FIELDS: readonly FormField[] = [
  f("title", "Title", "text", true),
  f("description", "Description", "textarea"),
  f("listingType", "Listing Type", "select", true, ACTIVE_LISTING_TYPES),
  f("images", "Listing Images", "images"),
  f("floorPlans", "Floor Plans", "images"),
  f("tour360", "360 Tour", "images"),
  f("addressLine", "Address Line", "text"),
  f("city", "City", "text"),
  f("state", "State", "text"),
  f("country", "Country", "text"),
  f("pincode", "Pincode", "text"),
  f("latitude", "Latitude", "number"),
  f("longitude", "Longitude", "number"),
  f("googleMapLink", "Google Map Link", "text"),
  f("ownershipType", "Ownership Type", "select", false, LISTING_FORM_OPTIONS.ownershipType),
  f("listedBy", "Listed By", "select", false, LISTING_FORM_OPTIONS.listedBy),
  f("ageOfListing", "Age Of Listing (Years)", "number"),
  f("amenities", "Amenities", "array"),
  f("nearbyPlaces", "Nearby Places", "array"),
  f("societyInfo", "Society Info", "json"),
  f("priceJustification", "Price Justification", "textarea"),
  f("otherAdvantages", "Other Advantages", "array"),
  f("locationAdvantage", "Location Advantage", "textarea"),
  f("brochure", "Brochure Link", "text"),
  f("marketOutlook", "Market Outlook", "textarea"),
  f("reraNumber", "RERA Number", "text"),
  f("registrationNumber", "Registration Number", "text"),
  f("taxAssessment", "Tax Assessment", "text"),
  f("encumbrance", "Encumbrance", "text"),
  f("contactName", "Contact Name", "text"),
  f("contactPhone", "Contact Phone", "text"),
  f("contactEmail", "Contact Email", "text"),
  f("metaTitle", "Meta Title", "text"),
  f("metaDescription", "Meta Description", "textarea"),
  f("metaKeywords", "Meta Keywords", "text"),
];

export const COMMON_CONFIGURATION_FIELDS: readonly FormField[] = [
  f("variantName", "Configuration Name", "text", true),
  f("variantCode", "Configuration Code", "text"),
  f("transactionTypes", "Transaction Types", "array", false, TRANSACTION_TYPES),
  f("displayOrder", "Display Order", "number"),
];

const RESIDENTIAL: readonly FormField[] = [
  f("totalArea", "Total Area", "number"),
  f("totalAreaUnit", "Total Area Unit", "select", false, LISTING_FORM_OPTIONS.areaUnit),
  f("availabilityStatus", "Availability Status", "select", false, LISTING_FORM_OPTIONS.constructionStatus),
  f("possessionDate", "Possession Date", "date"),
  f("inventoryCount", "Inventory Count", "number"),
  f("bedrooms", "Bedrooms", "number"),
  f("bathrooms", "Bathrooms", "number"),
  f("balconies", "Balconies", "number"),
  f("carpetArea", "Carpet Area", "number"),
  f("carpetAreaUnit", "Carpet Area Unit", "select", false, LISTING_FORM_OPTIONS.areaUnit),
  f("superBuiltUpArea", "Super Built-Up Area", "number"),
  f("superBuiltUpAreaUnit", "Super Built-Up Area Unit", "select", false, LISTING_FORM_OPTIONS.areaUnit),
  f("floorNumber", "Floor Number", "number"),
  f("totalFloors", "Total Floors", "number"),
  f("furnishingStatus", "Furnishing Status", "select", false, LISTING_FORM_OPTIONS.furnishingStatus),
  f("furnishingItems", "Furnishing Items", "json"),
];

export const DETAIL_FORM_FIELDS: Record<string, readonly FormField[]> = {
  apartmentDetails: [
    ...RESIDENTIAL,
    f("towerName", "Tower Name", "text"),
    f("societyName", "Society Name", "text"),
    f("isGatedCommunity", "Is Gated Community", "boolean"),
    f("totalTowers", "Total Towers", "number"),
    f("projectName", "Project Name", "text"),
    f("builderName", "Builder Name", "text"),
  ],
  houseDetails: [
    ...RESIDENTIAL,
    f("houseStructure", "House Structure", "text"),
    f("hasTerrace", "Has Terrace", "boolean"),
    f("hasGarden", "Has Garden", "boolean"),
    f("constructionYear", "Construction Year", "number"),
    f("parkingType", "Parking Type", "select", false, LISTING_FORM_OPTIONS.parkingType),
    f("parkingCount", "Parking Count", "number"),
  ],
  villaDetails: [
    ...RESIDENTIAL,
    f("hasSwimmingPool", "Has Swimming Pool", "boolean"),
    f("hasGarden", "Has Garden", "boolean"),
    f("hasTerrace", "Has Terrace", "boolean"),
    f("hasServantRoom", "Has Servant Room", "boolean"),
    f("parkingType", "Parking Type", "select", false, LISTING_FORM_OPTIONS.parkingType),
    f("parkingCount", "Parking Count", "number"),
    f("constructionYear", "Construction Year", "number"),
  ],
  builderFloorDetails: [
    ...RESIDENTIAL,
    f("parkingType", "Parking Type", "select", false, LISTING_FORM_OPTIONS.parkingType),
    f("parkingCount", "Parking Count", "number"),
    f("facing", "Facing", "select", false, LISTING_FORM_OPTIONS.facingDirection),
    f("liftAvailable", "Lift Available", "boolean"),
    f("propertyOnFloor", "Property On Floor", "number"),
    f("builderName", "Builder Name", "text"),
  ],
  penthouseDetails: [
    ...RESIDENTIAL,
    f("terraceArea", "Terrace Area", "number"),
    f("terraceAreaUnit", "Terrace Area Unit", "select", false, LISTING_FORM_OPTIONS.areaUnit),
    f("hasPrivateTerrace", "Has Private Terrace", "boolean"),
    f("hasSwimmingPool", "Has Swimming Pool", "boolean"),
    f("hasServantRoom", "Has Servant Room", "boolean"),
    f("hasPrivateLift", "Has Private Lift", "boolean"),
    f("parkingType", "Parking Type", "select", false, LISTING_FORM_OPTIONS.parkingType),
    f("parkingCount", "Parking Count", "number"),
    f("viewType", "View Type", "text"),
  ],
  studioDetails: [
    ...RESIDENTIAL,
    f("layoutType", "Layout Type", "text"),
    f("parkingType", "Parking Type", "select", false, LISTING_FORM_OPTIONS.parkingType),
    f("suitableFor", "Suitable For", "text"),
  ],
  plotDetails: [
    f("plotArea", "Plot Area", "number", true),
    f("plotAreaUnit", "Plot Area Unit", "select", true, LISTING_FORM_OPTIONS.areaUnit),
    f("availabilityStatus", "Availability Status", "select", false, LISTING_FORM_OPTIONS.constructionStatus),
    f("possessionDate", "Possession Date", "date"),
    f("inventoryCount", "Inventory Count", "number"),
    f("plotLength", "Plot Length", "number"),
    f("plotWidth", "Plot Width", "number"),
    f("dimensionUnit", "Dimension Unit", "text"),
    f("facing", "Facing", "select", false, LISTING_FORM_OPTIONS.facingDirection),
    f("roadWidth", "Road Width", "number"),
    f("roadWidthUnit", "Road Width Unit", "text"),
    f("isCornerPlot", "Is Corner Plot", "boolean"),
    f("approvedBy", "Approved By", "text"),
    f("landUse", "Land Use", "text"),
  ],
  agriculturalLandDetails: [
    f("plotArea", "Plot Area", "number", true),
    f("plotAreaUnit", "Plot Area Unit", "select", true, LISTING_FORM_OPTIONS.areaUnit),
    f("availabilityStatus", "Availability Status", "select", false, LISTING_FORM_OPTIONS.constructionStatus),
    f("possessionDate", "Possession Date", "date"),
    f("inventoryCount", "Inventory Count", "number"),
    f("plotLength", "Plot Length", "number"),
    f("plotWidth", "Plot Width", "number"),
    f("dimensionUnit", "Dimension Unit", "text"),
    f("facing", "Facing", "select", false, LISTING_FORM_OPTIONS.facingDirection),
    f("roadWidth", "Road Width", "number"),
    f("roadWidthUnit", "Road Width Unit", "text"),
    f("isCornerPlot", "Is Corner Plot", "boolean"),
    f("boundaryWall", "Boundary Wall", "boolean"),
    f("landUse", "Land Use", "text"),
    f("soilType", "Soil Type", "text"),
    f("irrigationSource", "Irrigation Source", "text"),
    f("waterSource", "Water Source", "text"),
    f("currentCrop", "Current Crop", "text"),
    f("approvedBy", "Approved By", "text"),
  ],
  farmHouseDetails: [
    f("plotArea", "Plot Area", "number"),
    f("plotAreaUnit", "Plot Area Unit", "select", false, LISTING_FORM_OPTIONS.areaUnit),
    f("builtUpArea", "Built-Up Area", "number"),
    f("builtUpAreaUnit", "Built-Up Area Unit", "select", false, LISTING_FORM_OPTIONS.areaUnit),
    f("availabilityStatus", "Availability Status", "select", false, LISTING_FORM_OPTIONS.constructionStatus),
    f("possessionDate", "Possession Date", "date"),
    f("inventoryCount", "Inventory Count", "number"),
    f("bedrooms", "Bedrooms", "number"),
    f("bathrooms", "Bathrooms", "number"),
    f("totalFloors", "Total Floors", "number"),
    f("furnishingStatus", "Furnishing Status", "select", false, LISTING_FORM_OPTIONS.furnishingStatus),
    f("furnishingItems", "Furnishing Items", "json"),
    f("constructionYear", "Construction Year", "number"),
    f("hasGarden", "Has Garden", "boolean"),
    f("hasSwimmingPool", "Has Swimming Pool", "boolean"),
    f("hasServantRoom", "Has Servant Room", "boolean"),
    f("parkingType", "Parking Type", "select", false, LISTING_FORM_OPTIONS.parkingType),
    f("parkingCount", "Parking Count", "number"),
    f("roadWidth", "Road Width", "number"),
    f("roadWidthUnit", "Road Width Unit", "text"),
    f("facing", "Facing", "select", false, LISTING_FORM_OPTIONS.facingDirection),
    f("boundaryWall", "Boundary Wall", "boolean"),
    f("landUse", "Land Use", "text"),
  ],
  pgRoomDetails: [
    f("inventoryCount", "Inventory Count", "number"),
    f("bedrooms", "Bedrooms", "number"),
    f("bathrooms", "Bathrooms", "number"),
    f("floorNumber", "Floor Number", "number"),
    f("furnishingStatus", "Furnishing Status", "select", false, LISTING_FORM_OPTIONS.furnishingStatus),
    f("furnishingItems", "Furnishing Items", "json"),
    f("roomType", "Room Type", "text"),
    f("totalBeds", "Total Beds", "number"),
    f("availableBeds", "Available Beds", "number"),
    f("genderPreference", "Gender Preference", "select", false, LISTING_FORM_OPTIONS.genderPreference),
    f("foodIncluded", "Food Included", "boolean"),
    f("mealsIncluded", "Meals Included", "text"),
    f("houseRules", "House Rules", "textarea"),
    f("gateClosingTime", "Gate Closing Time", "text"),
    f("occupancyType", "Occupancy Type", "text"),
    f("attachedBathroom", "Attached Bathroom", "boolean"),
    f("acAvailable", "AC Available", "boolean"),
    f("wifiIncluded", "WiFi Included", "boolean"),
    f("laundryIncluded", "Laundry Included", "boolean"),
    f("parkingAvailable", "Parking Available", "boolean"),
    f("noticePeriodDays", "Notice Period (Days)", "number"),
  ],
  coLivingDetails: [
    f("inventoryCount", "Inventory Count", "number"),
    f("bedrooms", "Bedrooms", "number"),
    f("bathrooms", "Bathrooms", "number"),
    f("floorNumber", "Floor Number", "number"),
    f("furnishingStatus", "Furnishing Status", "select", false, LISTING_FORM_OPTIONS.furnishingStatus),
    f("furnishingItems", "Furnishing Items", "json"),
    f("communityRules", "Community Rules", "textarea"),
    f("housekeepingIncluded", "Housekeeping Included", "boolean"),
    f("foodIncluded", "Food Included", "boolean"),
    f("mealsIncluded", "Meals Included", "text"),
    f("minimumStayMonths", "Minimum Stay (Months)", "number"),
    f("occupancyType", "Occupancy Type", "text"),
    f("attachedBathroom", "Attached Bathroom", "boolean"),
  ],
  commercialDetails: [
    f("builtUpArea", "Built-Up Area", "number"),
    f("builtUpAreaUnit", "Built-Up Area Unit", "select", false, LISTING_FORM_OPTIONS.areaUnit),
    f("carpetArea", "Carpet Area", "number"),
    f("carpetAreaUnit", "Carpet Area Unit", "select", false, LISTING_FORM_OPTIONS.areaUnit),
    f("floorNumber", "Floor Number", "number"),
    f("totalFloors", "Total Floors", "number"),
    f("furnishingStatus", "Furnishing Status", "select", false, LISTING_FORM_OPTIONS.furnishingStatus),
    f("furnishingItems", "Furnishing Items", "json"),
    f("commercialType", "Commercial Type", "text"),
    f("frontage", "Frontage", "number"),
    f("frontageUnit", "Frontage Unit", "text"),
    f("powerLoad", "Power Load", "number"),
    f("powerLoadUnit", "Power Load Unit", "text"),
    f("washrooms", "Washrooms", "number"),
    f("hasPantry", "Has Pantry", "boolean"),
    f("hasReceptionArea", "Has Reception Area", "boolean"),
    f("suitableFor", "Suitable For", "textarea"),
  ],
};

export const TRANSACTION_FORM_FIELDS: Record<string, readonly FormField[]> = {
  saleDetails: [
    f("price", "Sale Price", "number", true),
    f("mrpPrice", "MRP Price", "number"),
    f("pricePerSqft", "Price Per Sqft", "number"),
    f("discountPercent", "Discount Percent", "number"),
    f("isNegotiable", "Is Negotiable", "boolean"),
    f("bookingAmount", "Booking Amount", "number"),
    f("maintenanceCharges", "Maintenance Charges", "number"),
    f("otherCharges", "Other Charges", "number"),
  ],
  rentDetails: [
    f("monthlyRent", "Monthly Rent", "number", true),
    f("rentPerSqft", "Rent Per Sqft", "number"),
    f("securityDeposit", "Security Deposit", "number"),
    f("maintenanceCharges", "Maintenance Charges", "number"),
    f("maintenanceIncluded", "Maintenance Included", "boolean"),
    f("lockInPeriodMonths", "Lock-In Period (Months)", "number"),
    f("noticePeriodDays", "Notice Period (Days)", "number"),
    f("availableFrom", "Available From", "date"),
    f("isNegotiable", "Is Negotiable", "boolean"),
    f("bookingAmount", "Booking Amount", "number"),
  ],
  leaseDetails: [
    f("leaseAmount", "Lease Amount", "number", true),
    f("leaseDurationMonths", "Lease Duration (Months)", "number"),
    f("securityDeposit", "Security Deposit", "number"),
    f("maintenanceCharges", "Maintenance Charges", "number"),
    f("lockInPeriodMonths", "Lock-In Period (Months)", "number"),
    f("noticePeriodDays", "Notice Period (Days)", "number"),
    f("leaseStartDate", "Lease Start Date", "date"),
    f("renewalAllowed", "Renewal Allowed", "boolean"),
    f("renewalTerms", "Renewal Terms", "textarea"),
    f("isNegotiable", "Is Negotiable", "boolean"),
  ],
};

export const DETAIL_KEY_BY_LISTING_TYPE: Record<string, string> = {
  APARTMENT: "apartmentDetails",
  HOUSE: "houseDetails",
  VILLA: "villaDetails",
  BUILDER_FLOOR: "builderFloorDetails",
  PENTHOUSE: "penthouseDetails",
  STUDIO: "studioDetails",
  PLOT: "plotDetails",
  AGRICULTURAL_LAND: "agriculturalLandDetails",
  FARM_HOUSE: "farmHouseDetails",
  PG_ROOM: "pgRoomDetails",
  CO_LIVING: "coLivingDetails",
  COMMERCIAL_SHOP: "commercialDetails",
  COMMERCIAL_OFFICE: "commercialDetails",
  COMMERCIAL_BUILDING: "commercialDetails",
  SHOWROOM: "commercialDetails",
  WAREHOUSE: "commercialDetails",
};

export const TRANSACTION_KEY_BY_TYPE: Record<string, string> = {
  SALE: "saleDetails",
  RENT: "rentDetails",
  LEASE: "leaseDetails",
};

export const LISTING_TYPE_ALIASES: Record<string, string> = {};

const buildForm = (listingType: string, transactionType: string): ListingFormDefinition => {
  const detailKey = DETAIL_KEY_BY_LISTING_TYPE[listingType];
  const transactionKey = TRANSACTION_KEY_BY_TYPE[transactionType];
  return {
    listingType,
    transactionType,
    detailKey,
    transactionKey,
    fields: [
      ...COMMON_LISTING_FIELDS,
      ...COMMON_CONFIGURATION_FIELDS,
      ...(DETAIL_FORM_FIELDS[detailKey] ?? []),
      ...(TRANSACTION_FORM_FIELDS[transactionKey] ?? []),
    ],
  };
};

export const LISTING_FORM_CATALOG: Record<string, ListingFormDefinition> = Object.fromEntries(
  ACTIVE_LISTING_TYPES.flatMap((listingType) =>
    TRANSACTION_TYPES.map((transactionType) => [
      `${listingType}:${transactionType}`,
      buildForm(listingType, transactionType),
    ])
  )
);

export const normalizeListingType = (value: string): string => {
  const upper = value.trim().toUpperCase();
  return LISTING_TYPE_ALIASES[upper] ?? upper;
};

export const getListingFormDefinition = (
  listingType: string,
  transactionType: string
): ListingFormDefinition | undefined =>
  LISTING_FORM_CATALOG[
    `${normalizeListingType(listingType)}:${transactionType.trim().toUpperCase()}`
  ];
