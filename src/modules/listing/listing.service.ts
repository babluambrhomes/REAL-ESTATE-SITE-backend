import {
  listingCardSelect,
  listingDetailSelect,
  configurationSelect,
  toCard,
  asImageList,
  PUBLIC_LISTING_STATUSES,
} from "./listing.select";
import path from "path";
import slugify from "slugify";
import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import {
  getPaginationParams,
  buildPagination,
  generateTimestampSuffix,
  isUniqueViolation,
  withUniqueRetry,
  ownedListingWhere,
  ownedListingRelation,
  assertRequestedOrgMatchesContext,
  withVideoUrls,
  deleteVideosForEntity,
  uploadLocalFile,
  deleteStoredFile,
} from "../../helpers";
import { processImage } from "../../workers/image/imageWorker.pool";
import {
  ListingStatus,
  ListingType,
  TransactionType,
  VerificationStatus,
  VideoEntityType,
} from "../../generated/prisma/enums";
import { Prisma } from "../../generated/prisma/client";
import { SellerContext } from "../../types";
import {
  CreateListingInput,
  UpdateListingInput,
  CreateConfigurationInput,
  UpdateConfigurationInput,
  ListQueryInput,
} from "./listing.validation";
import { assertCanCreateListing } from "../monetization/entitlement.service";
import type { OwnerContext } from "../monetization/monetization.helper";

type DetailKey =
  | "villaDetails"
  | "houseDetails"
  | "flatDetails"
  | "apartmentDetails"
  | "pgDetails"
  | "coLivingDetails"
  | "plotDetails"
  | "commercialDetails";

const DETAIL_KEY_BY_LISTING_TYPE: Partial<Record<ListingType, DetailKey>> = {
  [ListingType.VILLA]: "villaDetails",
  [ListingType.HOUSE]: "houseDetails",
  [ListingType.APARTMENT]: "apartmentDetails",
  [ListingType.PLOT]: "plotDetails",
  [ListingType.COMMERCIAL_SHOP]: "commercialDetails",
  [ListingType.COMMERCIAL_OFFICE]: "commercialDetails",
  [ListingType.COMMERCIAL_BUILDING]: "commercialDetails",
  [ListingType.SHOWROOM]: "commercialDetails",
  [ListingType.WAREHOUSE]: "commercialDetails",
};

const RESIDENTIAL_DETAIL_FIELDS = [
  "bedrooms",
  "bathrooms",
  "balconies",
  "totalArea",
  "totalAreaUnit",
  "carpetArea",
  "carpetAreaUnit",
  "superBuiltUpArea",
  "superBuiltUpAreaUnit",
  "floorNumber",
  "totalFloors",
  "availabilityStatus",
  "possessionDate",
  "inventoryCount",
  "furnishingStatus",
  "furnishingItems",
] as const;

const DETAIL_FIELDS: Record<DetailKey, readonly (keyof CreateConfigurationInput)[]> = {
  villaDetails: [
    ...RESIDENTIAL_DETAIL_FIELDS,
    "hasSwimmingPool",
    "hasGarden",
    "hasTerrace",
    "hasServantRoom",
    "parkingType",
    "parkingCount",
    "constructionYear",
  ],
  houseDetails: [
    ...RESIDENTIAL_DETAIL_FIELDS,
    "houseStructure",
    "hasTerrace",
    "hasGarden",
    "constructionYear",
    "parkingType",
    "parkingCount",
  ],
  flatDetails: [
    ...RESIDENTIAL_DETAIL_FIELDS,
    "towerName",
    "unitNumber",
    "isPenthouse",
    "societyName",
    "societyAmenities",
  ],
  apartmentDetails: [
    ...RESIDENTIAL_DETAIL_FIELDS,
    "towerName",
    "societyName",
    "isGatedCommunity",
    "totalTowers",
    "projectName",
    "builderName",
  ],
  pgDetails: [
    "bedrooms",
    "bathrooms",
    "floorNumber",
    "inventoryCount",
    "furnishingStatus",
    "furnishingItems",
    "genderPreference",
    "foodIncluded",
    "mealsIncluded",
    "houseRules",
    "gateClosingTime",
    "occupancyType",
    "attachedBathroom",
  ],
  coLivingDetails: [
    "bedrooms",
    "bathrooms",
    "floorNumber",
    "inventoryCount",
    "furnishingStatus",
    "furnishingItems",
    "communityRules",
    "housekeepingIncluded",
    "foodIncluded",
    "mealsIncluded",
    "minimumStayMonths",
    "occupancyType",
    "attachedBathroom",
  ],
  plotDetails: [
    "plotArea",
    "plotAreaUnit",
    "availabilityStatus",
    "possessionDate",
    "inventoryCount",
    "plotLength",
    "plotWidth",
    "dimensionUnit",
    "facing",
    "roadWidth",
    "roadWidthUnit",
    "isCornerPlot",
    "approvedBy",
    "landUse",
  ],
  commercialDetails: [
    "builtUpArea",
    "builtUpAreaUnit",
    "carpetArea",
    "carpetAreaUnit",
    "floorNumber",
    "totalFloors",
    "furnishingStatus",
    "furnishingItems",
    "commercialType",
    "frontage",
    "frontageUnit",
    "powerLoad",
    "powerLoadUnit",
    "washrooms",
    "hasPantry",
    "hasReceptionArea",
    "suitableFor",
  ],
};

const generateListingCode = (): string => `LST-${generateTimestampSuffix()}`;
const generateConfigurationCode = (): string => `CFG-${generateTimestampSuffix()}`;

const generateUniqueSlug = (title: string): string => {
  const base = slugify(title, { lower: true, strict: true }) || "listing";
  return `${base}-${Date.now()}${Math.floor(100 + Math.random() * 900)}`;
};

const ownerFromSellerContext = (ctx: SellerContext): OwnerContext =>
  ctx.organizationId
    ? { kind: "ORGANIZATION", sellerProfileId: null, organizationId: ctx.organizationId }
    : { kind: "INDIVIDUAL", sellerProfileId: ctx.sellerId, organizationId: null };

const pickDetailFields = (
  key: DetailKey,
  cfg: CreateConfigurationInput | UpdateConfigurationInput
) => {
  const out: Record<string, unknown> = {};
  for (const field of DETAIL_FIELDS[key]) {
    if (cfg[field] !== undefined) out[field] = cfg[field];
  }
  return out;
};

const deriveTransactionTypes = (cfg: CreateConfigurationInput): TransactionType[] => {
  if (cfg.transactionTypes?.length) return cfg.transactionTypes;
  const types: TransactionType[] = [];
  if (cfg.saleDetails) types.push(TransactionType.SALE);
  if (cfg.rentDetails) types.push(TransactionType.RENT);
  if (cfg.leaseDetails) types.push(TransactionType.LEASE);
  return types;
};

const applyDetailCreate = (
  base: Prisma.ListingConfigurationUncheckedCreateInput,
  key: DetailKey,
  listingId: string,
  cfg: CreateConfigurationInput
) => {
  const data = pickDetailFields(key, cfg);
  switch (key) {
    case "villaDetails":
      base.villaDetails = {
        create: { listingId, ...data } as Prisma.ListingVillaDetailsUncheckedCreateInput,
      };
      break;
    case "houseDetails":
      base.houseDetails = {
        create: { listingId, ...data } as Prisma.ListingHouseDetailsUncheckedCreateInput,
      };
      break;
    case "flatDetails":
      base.flatDetails = {
        create: { listingId, ...data } as Prisma.ListingFlatDetailsUncheckedCreateInput,
      };
      break;
    case "apartmentDetails":
      base.apartmentDetails = {
        create: { listingId, ...data } as Prisma.ListingApartmentDetailsUncheckedCreateInput,
      };
      break;
    case "pgDetails":
      base.pgDetails = {
        create: { listingId, ...data } as Prisma.ListingPGDetailsUncheckedCreateInput,
      };
      break;
    case "coLivingDetails":
      base.coLivingDetails = {
        create: { listingId, ...data } as Prisma.ListingCoLivingDetailsUncheckedCreateInput,
      };
      break;
    case "plotDetails":
      base.plotDetails = {
        create: { listingId, ...data } as Prisma.ListingPlotDetailsUncheckedCreateInput,
      };
      break;
    case "commercialDetails":
      base.commercialDetails = {
        create: { listingId, ...data } as Prisma.ListingCommercialDetailsUncheckedCreateInput,
      };
      break;
  }
};

const buildConfigurationCreate = (
  listingId: string,
  listingType: ListingType,
  cfg: CreateConfigurationInput
): Prisma.ListingConfigurationUncheckedCreateInput => {
  const transactionTypes = deriveTransactionTypes(cfg);

  if (transactionTypes.length === 0) {
    throw new ApiError(400, "At least one of saleDetails, rentDetails or leaseDetails is required");
  }

  if (listingType === ListingType.PLOT && (cfg.plotArea === undefined || !cfg.plotAreaUnit)) {
    throw new ApiError(400, "plotArea and plotAreaUnit are required for plot listings");
  }

  const base: Prisma.ListingConfigurationUncheckedCreateInput = {
    listingId,
    variantName: cfg.variantName,
    variantCode: cfg.variantCode || generateConfigurationCode(),
    transactionTypes,
    displayOrder: cfg.displayOrder ?? 0,
  };

  const detailKey = DETAIL_KEY_BY_LISTING_TYPE[listingType];
  if (detailKey) applyDetailCreate(base, detailKey, listingId, cfg);

  if (cfg.saleDetails) {
    base.saleDetails = {
      create: {
        listingId,
        transactionType: TransactionType.SALE,
        listingStatus: ListingStatus.DRAFT,
        ...cfg.saleDetails,
      },
    };
  }
  if (cfg.rentDetails) {
    base.rentDetails = {
      create: {
        listingId,
        transactionType: TransactionType.RENT,
        listingStatus: ListingStatus.DRAFT,
        ...cfg.rentDetails,
      },
    };
  }
  if (cfg.leaseDetails) {
    base.leaseDetails = {
      create: {
        listingId,
        transactionType: TransactionType.LEASE,
        listingStatus: ListingStatus.DRAFT,
        ...cfg.leaseDetails,
      },
    };
  }

  return base;
};

const listingFieldsFromInput = (data: CreateListingInput | UpdateListingInput) => {
  const out: Record<string, unknown> = {};
  const keys = [
    "title",
    "description",
    "listingType",
    "addressLine",
    "city",
    "state",
    "country",
    "pincode",
    "latitude",
    "longitude",
    "googleMapLink",
    "ownershipType",
    "listedBy",
    "ageOfListing",
    "amenities",
    "nearbyPlaces",
    "societyInfo",
    "priceJustification",
    "otherAdvantages",
    "locationAdvantage",
    "brochure",
    "marketOutlook",
    "images",
    "floorPlans",
    "tour360",
    "reraNumber",
    "registrationNumber",
    "taxAssessment",
    "encumbrance",
    "contactName",
    "contactPhone",
    "contactEmail",
    "metaTitle",
    "metaDescription",
    "metaKeywords",
  ] as const;

  for (const key of keys) {
    if (data[key] !== undefined) out[key] = data[key];
  }
  return out;
};

const ensureOwnListing = async (ctx: SellerContext, listingId: string) => {
  const listing = await prisma.listing.findFirst({
    where: { ...ownedListingWhere(ctx), id: listingId },
    select: {
      id: true,
      title: true,
      userId: true,
      organizationId: true,
      listingStatus: true,
      listingType: true,
    },
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  return listing;
};

const findOwnListingWithImages = async (ctx: SellerContext, listingId: string) => {
  const listing = await prisma.listing.findFirst({
    where: { ...ownedListingWhere(ctx), id: listingId },
    select: { id: true, images: true },
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  return listing;
};

const ensureOwnConfiguration = async (
  ctx: SellerContext,
  listingId: string,
  configurationId: string,
  select?: Prisma.ListingConfigurationSelect
) => {
  const config = await prisma.listingConfiguration.findFirst({
    where: {
      id: configurationId,
      listingId,
      listing: ownedListingRelation(ctx),
    },
    select: select ?? { id: true, transactionTypes: true },
  });

  if (!config) {
    throw new ApiError(404, "Configuration not found");
  }

  return config;
};

const processListingImages = async (files: Express.Multer.File[]) => {
  const urls: string[] = [];

  for (const file of files) {
    const parsed = path.parse(file.path);
    const result = await processImage({
      inputPath: file.path,
      outputDir: parsed.dir,
      originalName: path.parse(file.originalname).name,
      deleteOriginal: true,
      outputs: [
        {
          suffix: "listing",
          width: 800,
          height: 600,
          fit: "cover",
          format: "webp",
          quality: 85,
        },
      ],
    });

    if (!result.ok) {
      throw new ApiError(500, result.error || "Image processing failed");
    }

    const uploaded = await uploadLocalFile(
      result.outputs[0],
      "listings/images",
      "image/webp"
    );
    if (!uploaded.url) {
      throw new ApiError(500, "Public image URL is missing");
    }

    urls.push(uploaded.url);
  }

  return urls;
};

const createListing = async (ctx: SellerContext, data: CreateListingInput) => {
  assertRequestedOrgMatchesContext(ctx, data.organizationId);
  await assertCanCreateListing(ownerFromSellerContext(ctx));

  const { configurations, organizationId: _requestedOrg, ...listingData } = data;

  return withUniqueRetry(() =>
    prisma.$transaction(async (tx) => {
      const listing = await tx.listing.create({
        data: {
          ...(listingFieldsFromInput(listingData) as Prisma.ListingUncheckedCreateInput),
          listingCode: generateListingCode(),
          slug: generateUniqueSlug(data.title),
          userId: ctx.userId,
          organizationId: ctx.organizationId,
          listingStatus: ListingStatus.DRAFT,
          verificationStatus: VerificationStatus.PENDING,
          amenities: data.amenities ?? [],
          nearbyPlaces: data.nearbyPlaces ?? [],
          societyInfo: data.societyInfo ?? {},
          otherAdvantages: data.otherAdvantages ?? [],
        },
        select: { id: true },
      });

      for (const cfg of configurations) {
        await tx.listingConfiguration.create({
          data: buildConfigurationCreate(listing.id, data.listingType, cfg),
        });
      }

      return withVideoUrls(
        (await tx.listing.findUnique({
          where: { id: listing.id },
          select: listingDetailSelect,
        }))!
      );
    })
  );
};

const buildPublicWhere = (query: ListQueryInput): Prisma.ListingWhereInput => {
  const priceFilter: Record<string, unknown> = {};
  if (query.minPrice !== undefined) priceFilter.gte = query.minPrice;
  if (query.maxPrice !== undefined) priceFilter.lte = query.maxPrice;

  const configurationFilter: Prisma.ListingConfigurationWhereInput = {};
  if (query.transactionType) {
    configurationFilter.transactionTypes = { has: query.transactionType };
  }

  const orConditions: Prisma.ListingConfigurationWhereInput[] = [];
  if (Object.keys(priceFilter).length > 0) {
    orConditions.push(
      { saleDetails: { price: priceFilter } },
      { rentDetails: { monthlyRent: priceFilter } },
      { leaseDetails: { leaseAmount: priceFilter } }
    );
  }
  if (query.bedrooms !== undefined) {
    const b = query.bedrooms;
    orConditions.push(
      { villaDetails: { bedrooms: b } },
      { houseDetails: { bedrooms: b } },
      { flatDetails: { bedrooms: b } },
      { apartmentDetails: { bedrooms: b } },
      { pgDetails: { bedrooms: b } },
      { coLivingDetails: { bedrooms: b } }
    );
  }
  if (query.furnishingStatus) {
    const f = query.furnishingStatus;
    orConditions.push(
      { villaDetails: { furnishingStatus: f } },
      { houseDetails: { furnishingStatus: f } },
      { flatDetails: { furnishingStatus: f } },
      { apartmentDetails: { furnishingStatus: f } },
      { pgDetails: { furnishingStatus: f } },
      { coLivingDetails: { furnishingStatus: f } },
      { commercialDetails: { furnishingStatus: f } }
    );
  }
  if (query.availabilityStatus) {
    const a = query.availabilityStatus;
    orConditions.push(
      { villaDetails: { availabilityStatus: a } },
      { houseDetails: { availabilityStatus: a } },
      { flatDetails: { availabilityStatus: a } },
      { apartmentDetails: { availabilityStatus: a } },
      { plotDetails: { availabilityStatus: a } }
    );
  }

  if (orConditions.length > 0) {
    configurationFilter.OR = orConditions;
  }

  const where: Prisma.ListingWhereInput = {
    listingStatus: { in: PUBLIC_LISTING_STATUSES },
    verificationStatus: VerificationStatus.VERIFIED,
  };

  if (query.transactionType || orConditions.length > 0) {
    where.configurations = { some: configurationFilter };
  }
  if (query.listingType) where.listingType = query.listingType;
  if (query.listingStatus && PUBLIC_LISTING_STATUSES.includes(query.listingStatus)) {
    where.listingStatus = query.listingStatus;
  }
  if (query.city) where.city = { equals: query.city, mode: "insensitive" };
  if (query.state) where.state = { equals: query.state, mode: "insensitive" };
  if (query.pincode) where.pincode = { contains: query.pincode };
  if (query.isFeatured) where.isFeatured = query.isFeatured === "true";
  if (query.q) where.title = { contains: query.q, mode: "insensitive" };
  if (query.sellerSlug) {
    where.OR = [
      { user: { sellerProfile: { slug: query.sellerSlug } } },
      { organization: { sellerProfile: { slug: query.sellerSlug } } },
    ];
  }

  return where;
};

const listPublicListings = async (query: ListQueryInput) => {
  const { skip, take, page, limit } = getPaginationParams(query);
  const where = buildPublicWhere(query);

  if (query.sort === "price_asc" || query.sort === "price_desc") {
    const direction = query.sort === "price_asc" ? "ASC" : "DESC";
    const statuses = PUBLIC_LISTING_STATUSES.map((s) => `'${s}'`).join(", ");
    const clauses: string[] = [
      `sr."listing_status" IN (${statuses})`,
      `sr."verification_status" = 'VERIFIED'`,
    ];
    const params: unknown[] = [];

    const add = (sql: (n: number) => string, value: unknown) => {
      if (value !== undefined && value !== null) {
        params.push(value);
        clauses.push(sql(params.length));
      }
    };

    add((n) => `${"sr"}."transaction_type" = $${n}`, query.transactionType);
    add((n) => `sr."listing_type" = $${n}`, query.listingType);
    add(
      (n) => `sr."listing_status" = $${n}`,
      query.listingStatus && PUBLIC_LISTING_STATUSES.includes(query.listingStatus)
        ? query.listingStatus
        : null
    );
    add((n) => `LOWER(sr."city") = LOWER($${n})`, query.city);
    add((n) => `LOWER(sr."state") = LOWER($${n})`, query.state);
    add((n) => `sr."pincode" LIKE '%' || $${n} || '%'`, query.pincode);
    add((n) => `sr."is_featured" = $${n}`, query.isFeatured === undefined ? null : query.isFeatured === "true");
    add((n) => `sr."title" ILIKE '%' || $${n} || '%'`, query.q);
    add(
      (n) =>
        `EXISTS (SELECT 1 FROM "seller_profiles" sp
          LEFT JOIN "organizations" o ON o."id" = sp."organization_id"
          WHERE sp."slug" = $${n}
            AND (sp."user_id" = sr."user_id" OR o."id" = sr."organization_id"))`,
      query.sellerSlug
    );
    add((n) => `sr."price" >= $${n}`, query.minPrice);
    add((n) => `sr."price" <= $${n}`, query.maxPrice);
    add((n) => `sr."bedrooms" = $${n}`, query.bedrooms);
    add((n) => `sr."furnishing_status" = $${n}`, query.furnishingStatus);
    add((n) => `sr."construction_status" = $${n}`, query.availabilityStatus);

    const takeIndex = params.length + 1;
    const skipIndex = params.length + 2;
    params.push(take, skip);

    const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
      `
      SELECT sr."listing_id" AS id
      FROM "listing_search_rows" sr
      WHERE ${clauses.join(" AND ")}
      GROUP BY sr."listing_id"
      ORDER BY MIN(sr."price") ${direction} NULLS LAST, MAX(sr."created_at") DESC
      LIMIT $${takeIndex} OFFSET $${skipIndex};
      `,
      ...params
    );

    const orderedIds = rows.map((r) => r.id);
    const [matched, total] = await Promise.all([
      orderedIds.length > 0
        ? prisma.listing.findMany({
            where: { ...where, id: { in: orderedIds } },
            select: listingCardSelect,
          })
        : Promise.resolve([]),
      prisma.listing.count({ where }),
    ]);

    const byId = new Map(matched.map((l) => [l.id, l]));
    const sortedListings = orderedIds
      .map((id) => byId.get(id))
      .filter((l): l is (typeof matched)[number] => Boolean(l));

    return {
      data: sortedListings.map(toCard),
      ...buildPagination(total, page, limit),
    };
  }

  const orderBy: Prisma.ListingOrderByWithRelationInput[] =
    query.sort === "popular"
      ? [{ viewsCount: "desc" }, { createdAt: "desc" }]
      : [{ createdAt: "desc" }];

  const [listings, total] = await Promise.all([
    prisma.listing.findMany({ where, skip, take, orderBy, select: listingCardSelect }),
    prisma.listing.count({ where }),
  ]);

  return {
    data: listings.map(toCard),
    ...buildPagination(total, page, limit),
  };
};

const getPublicListing = async (slug: string, viewerId?: string) => {
  const listing = await prisma.listing.findFirst({
    where: {
      slug,
      listingStatus: { in: PUBLIC_LISTING_STATUSES },
      verificationStatus: VerificationStatus.VERIFIED,
    },
    select: listingDetailSelect,
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  await prisma.listing
    .update({
      where: { id: listing.id },
      data: { viewsCount: { increment: 1 } },
    })
    .catch(() => {});

  let isLiked = false;
  if (viewerId) {
    const like = await prisma.listingLike.findUnique({
      where: {
        userId_listingId: { userId: viewerId, listingId: listing.id },
      },
      select: { id: true },
    });
    isLiked = Boolean(like);
  }

  return {
    ...withVideoUrls(listing),
    viewsCount: listing.viewsCount + 1,
    isLiked,
  };
};

const getMyListings = async (
  ctx: SellerContext,
  query: {
    page?: number;
    limit?: number;
    listingStatus?: string;
    includeDeleted?: string;
  }
) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const where: Prisma.ListingWhereInput =
    query.includeDeleted === "true"
      ? ctx.organizationId
        ? { organizationId: ctx.organizationId }
        : { userId: ctx.userId, organizationId: null }
      : ownedListingWhere(ctx);

  if (query.listingStatus) where.listingStatus = query.listingStatus as ListingStatus;

  const [listings, total] = await Promise.all([
    prisma.listing.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: listingCardSelect,
    }),
    prisma.listing.count({ where }),
  ]);

  return {
    data: listings.map(toCard),
    ...buildPagination(total, page, limit),
  };
};

const getMyListing = async (ctx: SellerContext, listingId: string) => {
  const listing = await prisma.listing.findFirst({
    where: { ...ownedListingWhere(ctx), id: listingId },
    select: listingDetailSelect,
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  return withVideoUrls(listing);
};

const updateListing = async (
  ctx: SellerContext,
  listingId: string,
  data: UpdateListingInput
) => {
  const listing = await ensureOwnListing(ctx, listingId);
  assertRequestedOrgMatchesContext(ctx, data.organizationId);

  const { configurations: _configurations, organizationId: _requestedOrg, ...rest } = data;
  const updatePayload = listingFieldsFromInput(rest) as Prisma.ListingUpdateInput;

  if (updatePayload.title && updatePayload.title !== listing.title) {
    updatePayload.slug = generateUniqueSlug(String(updatePayload.title));
  }

  try {
    return withVideoUrls(
      await prisma.listing.update({
        where: { id: listing.id },
        data: updatePayload,
        select: listingDetailSelect,
      })
    );
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new ApiError(409, "Slug is already in use");
    }
    throw err;
  }
};

const softDeleteListing = async (ctx: SellerContext, listingId: string) => {
  const listing = await ensureOwnListing(ctx, listingId);

  const deleted = await prisma.$transaction(async (tx) => {
    const updated = await tx.listing.update({
      where: { id: listing.id },
      data: { listingStatus: ListingStatus.DELETED },
      select: { id: true, listingStatus: true },
    });
    await tx.saleTransactionDetails.updateMany({
      where: { listingId: listing.id },
      data: { listingStatus: ListingStatus.DELETED },
    });
    await tx.rentTransactionDetails.updateMany({
      where: { listingId: listing.id },
      data: { listingStatus: ListingStatus.DELETED },
    });
    await tx.leaseTransactionDetails.updateMany({
      where: { listingId: listing.id },
      data: { listingStatus: ListingStatus.DELETED },
    });
    return updated;
  });

  await deleteVideosForEntity(VideoEntityType.LISTING, listing.id);

  return deleted;
};

const addImages = async (
  ctx: SellerContext,
  listingId: string,
  files: Express.Multer.File[]
) => {
  const listing = await findOwnListingWithImages(ctx, listingId);
  const urls = await processListingImages(files);

  const current = asImageList(listing.images);
  const isFirst = current.length === 0;
  const additions = urls.map((url, idx) => ({
    url,
    isFeatured: isFirst && idx === 0,
  }));

  return withVideoUrls(
    await prisma.listing.update({
      where: { id: listing.id },
      data: { images: [...current, ...additions] },
      select: listingDetailSelect,
    })
  );
};

const setImageOrder = async (
  ctx: SellerContext,
  listingId: string,
  images: { url: string; isFeatured?: boolean }[]
) => {
  const listing = await ensureOwnListing(ctx, listingId);

  return withVideoUrls(
    await prisma.listing.update({
      where: { id: listing.id },
      data: { images },
      select: listingDetailSelect,
    })
  );
};

const removeImage = async (ctx: SellerContext, listingId: string, url: string) => {
  const listing = await findOwnListingWithImages(ctx, listingId);
  const current = asImageList(listing.images);
  const updated = current.filter((img) => img.url !== url);

  if (current.length !== updated.length) {
    await deleteStoredFile(url);
  }

  return withVideoUrls(
    await prisma.listing.update({
      where: { id: listing.id },
      data: { images: updated },
      select: listingDetailSelect,
    })
  );
};

const addConfiguration = async (
  ctx: SellerContext,
  listingId: string,
  data: CreateConfigurationInput
) => {
  const listing = await ensureOwnListing(ctx, listingId);

  try {
    return await prisma.listingConfiguration.create({
      data: buildConfigurationCreate(listing.id, listing.listingType, data),
      select: configurationSelect,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new ApiError(409, "A configuration with this name or code already exists");
    }
    throw err;
  }
};

const updateConfiguration = async (
  ctx: SellerContext,
  listingId: string,
  configurationId: string,
  data: UpdateConfigurationInput
) => {
  const listing = await ensureOwnListing(ctx, listingId);
  const config = await ensureOwnConfiguration(ctx, listingId, configurationId);
  const detailKey = DETAIL_KEY_BY_LISTING_TYPE[listing.listingType];

  return prisma.$transaction(async (tx) => {
    await tx.listingConfiguration.update({
      where: { id: config.id },
      data: {
        variantName: data.variantName,
        variantCode: data.variantCode,
        displayOrder: data.displayOrder,
        transactionTypes: data.transactionTypes,
      },
    });

    const detailData = detailKey ? pickDetailFields(detailKey, data) : {};
    if (detailKey && Object.keys(detailData).length > 0) {
      switch (detailKey) {
        case "villaDetails":
          await tx.listingVillaDetails.upsert({
            where: { configurationId: config.id },
            create: { configurationId: config.id, listingId, ...detailData } as Prisma.ListingVillaDetailsUncheckedCreateInput,
            update: detailData as Prisma.ListingVillaDetailsUncheckedUpdateInput,
          });
          break;
        case "houseDetails":
          await tx.listingHouseDetails.upsert({
            where: { configurationId: config.id },
            create: { configurationId: config.id, listingId, ...detailData } as Prisma.ListingHouseDetailsUncheckedCreateInput,
            update: detailData as Prisma.ListingHouseDetailsUncheckedUpdateInput,
          });
          break;
        case "flatDetails":
          await tx.listingFlatDetails.upsert({
            where: { configurationId: config.id },
            create: { configurationId: config.id, listingId, ...detailData } as Prisma.ListingFlatDetailsUncheckedCreateInput,
            update: detailData as Prisma.ListingFlatDetailsUncheckedUpdateInput,
          });
          break;
        case "apartmentDetails":
          await tx.listingApartmentDetails.upsert({
            where: { configurationId: config.id },
            create: { configurationId: config.id, listingId, ...detailData } as Prisma.ListingApartmentDetailsUncheckedCreateInput,
            update: detailData as Prisma.ListingApartmentDetailsUncheckedUpdateInput,
          });
          break;
        case "pgDetails":
          await tx.listingPGDetails.upsert({
            where: { configurationId: config.id },
            create: { configurationId: config.id, listingId, ...detailData } as Prisma.ListingPGDetailsUncheckedCreateInput,
            update: detailData as Prisma.ListingPGDetailsUncheckedUpdateInput,
          });
          break;
        case "coLivingDetails":
          await tx.listingCoLivingDetails.upsert({
            where: { configurationId: config.id },
            create: { configurationId: config.id, listingId, ...detailData } as Prisma.ListingCoLivingDetailsUncheckedCreateInput,
            update: detailData as Prisma.ListingCoLivingDetailsUncheckedUpdateInput,
          });
          break;
        case "plotDetails":
          await tx.listingPlotDetails.upsert({
            where: { configurationId: config.id },
            create: { configurationId: config.id, listingId, ...detailData } as Prisma.ListingPlotDetailsUncheckedCreateInput,
            update: detailData as Prisma.ListingPlotDetailsUncheckedUpdateInput,
          });
          break;
        case "commercialDetails":
          await tx.listingCommercialDetails.upsert({
            where: { configurationId: config.id },
            create: { configurationId: config.id, listingId, ...detailData } as Prisma.ListingCommercialDetailsUncheckedCreateInput,
            update: detailData as Prisma.ListingCommercialDetailsUncheckedUpdateInput,
          });
          break;
      }
    }

    if (data.saleDetails) {
      await tx.saleTransactionDetails.upsert({
        where: { configurationId: config.id },
        create: { configurationId: config.id, listingId, transactionType: TransactionType.SALE, listingStatus: ListingStatus.DRAFT, ...data.saleDetails },
        update: data.saleDetails,
      });
    }
    if (data.rentDetails) {
      await tx.rentTransactionDetails.upsert({
        where: { configurationId: config.id },
        create: { configurationId: config.id, listingId, transactionType: TransactionType.RENT, listingStatus: ListingStatus.DRAFT, ...data.rentDetails },
        update: data.rentDetails,
      });
    }
    if (data.leaseDetails) {
      await tx.leaseTransactionDetails.upsert({
        where: { configurationId: config.id },
        create: { configurationId: config.id, listingId, transactionType: TransactionType.LEASE, listingStatus: ListingStatus.DRAFT, ...data.leaseDetails },
        update: data.leaseDetails,
      });
    }

    return tx.listingConfiguration.findUniqueOrThrow({
      where: { id: config.id },
      select: configurationSelect,
    });
  });
};

const deleteConfiguration = async (
  ctx: SellerContext,
  listingId: string,
  configurationId: string
) => {
  const config = await ensureOwnConfiguration(ctx, listingId, configurationId);
  await prisma.listingConfiguration.delete({ where: { id: config.id } });
  return { message: "Configuration deleted" };
};

const adminListListings = async (
  query: {
    page?: number;
    limit?: number;
    listingStatus?: string;
    verificationStatus?: string;
    organizationId?: string;
    userId?: string;
  }
) => {
  const { skip, take, page, limit } = getPaginationParams(query);
  const where: Prisma.ListingWhereInput = {};
  if (query.listingStatus) where.listingStatus = query.listingStatus as ListingStatus;
  if (query.verificationStatus) where.verificationStatus = query.verificationStatus as VerificationStatus;
  if (query.organizationId) where.organizationId = query.organizationId;
  if (query.userId) where.userId = query.userId;

  const [listings, total] = await Promise.all([
    prisma.listing.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: listingCardSelect,
    }),
    prisma.listing.count({ where }),
  ]);

  return {
    data: listings.map(toCard),
    ...buildPagination(total, page, limit),
  };
};

const verifyListing = async (
  adminId: string,
  listingId: string,
  verificationStatus: VerificationStatus
) => {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true },
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  const isVerified = verificationStatus === VerificationStatus.VERIFIED;
  const status =
    verificationStatus === VerificationStatus.REJECTED
      ? ListingStatus.REJECTED
      : verificationStatus === VerificationStatus.PENDING
      ? ListingStatus.PAUSED
      : undefined;

  return withVideoUrls(
    await prisma.listing.update({
      where: { id: listingId },
      data: {
        verificationStatus,
        ...(status ? { listingStatus: status } : {}),
        verifiedBy: isVerified ? adminId : null,
        verifiedAt: isVerified ? new Date() : null,
      },
      select: listingDetailSelect,
    })
  );
};

const setListingStatus = async (
  _adminId: string,
  listingId: string,
  status: ListingStatus
) => {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, verificationStatus: true },
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  if (
    status === ListingStatus.PUBLISHED &&
    listing.verificationStatus !== VerificationStatus.VERIFIED
  ) {
    throw new ApiError(409, "Only verified listings can be published");
  }

  return withVideoUrls(
    await prisma.listing.update({
      where: { id: listingId },
      data: { listingStatus: status },
      select: listingDetailSelect,
    })
  );
};

export {
  PUBLIC_LISTING_STATUSES,
  createListing,
  listPublicListings,
  getPublicListing,
  getMyListings,
  getMyListing,
  updateListing,
  softDeleteListing,
  addImages,
  setImageOrder,
  removeImage,
  addConfiguration,
  updateConfiguration,
  deleteConfiguration,
  adminListListings,
  verifyListing,
  setListingStatus,
};
