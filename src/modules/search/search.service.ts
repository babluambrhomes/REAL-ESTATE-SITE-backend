import { Prisma } from "../../generated/prisma/client";
import prisma from "../../config/prisma";
import { getPaginationParams, buildPagination, buildCacheKey, withCache, getCacheVersion } from "../../helpers";
import { SearchQueryInput } from "./search.validation";
import { PUBLIC_LISTING_STATUSES } from "../listing/listing.select";
import { trackTrendingSearch } from "./suggestions.service";
import type { SearchResponse, SearchMeta } from "./search.types";

const sanitizeSearchQuery = (q: string): string =>
  q.replace(/[!|&():*"'[\]\\]/g, " ").replace(/\s+/g, " ").trim();

const escapeLikeWildcard = (input: string): string =>
  input.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");

interface BoundingBox {
  southWestLat: number;
  southWestLng: number;
  northEastLat: number;
  northEastLng: number;
}

const parseBounds = (bounds: string): BoundingBox | null => {
  const parts = bounds.split(",").map(Number);
  if (parts.length !== 4 || parts.some(isNaN)) return null;
  const [lat1, lng1, lat2, lng2] = parts;
  return {
    southWestLat: Math.min(lat1, lat2),
    southWestLng: Math.min(lng1, lng2),
    northEastLat: Math.max(lat1, lat2),
    northEastLng: Math.max(lng1, lng2),
  };
};

const searchListings = async (query: SearchQueryInput): Promise<SearchResponse> => {
  const { page = 1 } = query;

  if (query.q && query.q.trim().length > 0) {
    trackTrendingSearch(sanitizeSearchQuery(query.q));
  }

  const cacheVersion = await getCacheVersion();
  const cacheKey = buildCacheKey("search:listing:v1", { ...query, v: cacheVersion });
  const ttl = page === 1 ? 60 : 30;

  return withCache(cacheKey, () => executeSearch(query), { ttl });
};

const executeSearch = async (query: SearchQueryInput): Promise<SearchResponse> => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const hasLocation = query.lat !== undefined && query.lng !== undefined;
  const hasText = Boolean(query.q && query.q.trim().length > 0);
  const hasBounds = Boolean(query.bounds);
  const radiusMeters = query.radiusKm ? query.radiusKm * 1000 : 5000;

  const sanitizedQ = hasText ? sanitizeSearchQuery(query.q!.trim()) : "";
  const safeHasText = sanitizedQ.length > 0;

  const conditions: Prisma.Sql[] = [
    Prisma.sql`sr."listing_status" IN (${Prisma.join(
      PUBLIC_LISTING_STATUSES.map((s) => Prisma.sql`'${s}'`)
    )})`,
    Prisma.sql`sr."verification_status" = 'VERIFIED'`,
  ];

  if (safeHasText) {
    conditions.push(
      Prisma.sql`sr."search_vector" @@ websearch_to_tsquery('english', ${sanitizedQ})`
    );
  }
  if (hasLocation && !hasBounds) {
    conditions.push(
      Prisma.sql`ST_DWithin(sr."geog", ST_SetSRID(ST_MakePoint(${query.lng!}, ${query.lat!}), 4326)::geography, ${radiusMeters})`
    );
  }
  if (hasBounds) {
    const box = parseBounds(query.bounds!);
    if (box) {
      conditions.push(
        Prisma.sql`ST_Intersects(
          sr."geog"::geometry,
          ST_MakeEnvelope(${box.southWestLng}, ${box.southWestLat}, ${box.northEastLng}, ${box.northEastLat}, 4326)
        )`
      );
    }
  }

  if (query.transactionType) {
    conditions.push(Prisma.sql`sr."transaction_type" = ${query.transactionType}`);
  }
  if (query.listingType) {
    conditions.push(Prisma.sql`sr."listing_type" = ${query.listingType}`);
  }
  if (query.listingStatus && PUBLIC_LISTING_STATUSES.includes(query.listingStatus as never)) {
    conditions.push(Prisma.sql`sr."listing_status" = ${query.listingStatus}`);
  }
  if (query.city) {
    conditions.push(Prisma.sql`LOWER(sr."city") = LOWER(${query.city})`);
  }
  if (query.state) {
    conditions.push(Prisma.sql`LOWER(sr."state") = LOWER(${query.state})`);
  }
  if (query.pincode) {
    const escaped = escapeLikeWildcard(query.pincode);
    conditions.push(Prisma.sql`sr."pincode" ILIKE ${"%" + escaped + "%"}`);
  }
  if (query.minPrice !== undefined) {
    conditions.push(Prisma.sql`sr."price" >= ${query.minPrice}`);
  }
  if (query.maxPrice !== undefined) {
    conditions.push(Prisma.sql`sr."price" <= ${query.maxPrice}`);
  }
  const bhkValue = query.bhk !== undefined ? Number(query.bhk) : query.bedrooms;
  if (bhkValue !== undefined && !isNaN(bhkValue) && Number.isInteger(bhkValue)) {
    conditions.push(Prisma.sql`sr."bedrooms" = ${bhkValue}`);
  }
  if (query.bathrooms !== undefined) {
    conditions.push(Prisma.sql`sr."bathrooms" = ${query.bathrooms}`);
  }
  if (query.furnishingStatus) {
    conditions.push(Prisma.sql`sr."furnishing_status" = ${query.furnishingStatus}`);
  }
  if (query.availabilityStatus) {
    conditions.push(Prisma.sql`sr."construction_status" = ${query.availabilityStatus}`);
  }
  if (query.ownershipType) {
    conditions.push(Prisma.sql`sr."ownership_type" = ${query.ownershipType}`);
  }
  if (query.listedBy) {
    conditions.push(Prisma.sql`sr."listed_by" = ${query.listedBy}`);
  }
  if (query.isFeatured !== undefined) {
    conditions.push(Prisma.sql`sr."is_featured" = ${query.isFeatured === "true"}`);
  }
  if (query.verificationStatus) {
    conditions.push(Prisma.sql`sr."verification_status" = ${query.verificationStatus}`);
  }
  if (query.sellerSlug) {
    conditions.push(
      Prisma.sql`EXISTS (
        SELECT 1 FROM "seller_profiles" sp
        LEFT JOIN "organizations" o ON o."id" = sp."organization_id"
        WHERE sp."slug" = ${query.sellerSlug}
          AND (sp."user_id" = sr."user_id" OR o."id" = sr."organization_id")
      )`
    );
  }

  const sort = query.sort || (safeHasText ? "relevance" : hasLocation ? "distance" : "newest");
  const needRankPreLimit = safeHasText && sort === "relevance";
  const needDistancePreLimit = hasLocation && (sort === "distance" || (sort === "relevance" && safeHasText));

  const rankExpr: Prisma.Sql = needRankPreLimit
    ? Prisma.sql`ts_rank(sr."search_vector", websearch_to_tsquery('english', ${sanitizedQ}), 1)::float8`
    : Prisma.sql`NULL::float8`;

  const distanceExpr: Prisma.Sql = needDistancePreLimit
    ? Prisma.sql`ST_Distance(sr."geog", ST_SetSRID(ST_MakePoint(${query.lng!}, ${query.lat!}), 4326)::geography)::float8`
    : Prisma.sql`NULL::float8`;

  let orderBy: Prisma.Sql;
  switch (sort) {
    case "relevance":
      orderBy = safeHasText
        ? Prisma.sql`"textRank" DESC NULLS LAST, "distanceMeters" ASC NULLS LAST, p."created_at" DESC`
        : Prisma.sql`p."created_at" DESC`;
      break;
    case "distance":
      orderBy = hasLocation
        ? Prisma.sql`"distanceMeters" ASC NULLS LAST, p."created_at" DESC`
        : Prisma.sql`p."created_at" DESC`;
      break;
    case "price_asc":
      orderBy = Prisma.sql`sr."price" ASC NULLS LAST, p."created_at" DESC`;
      break;
    case "price_desc":
      orderBy = Prisma.sql`sr."price" DESC NULLS LAST, p."created_at" DESC`;
      break;
    case "popular":
      orderBy = Prisma.sql`p."views_count" DESC, p."likes_count" DESC`;
      break;
    default:
      orderBy = Prisma.sql`p."created_at" DESC`;
  }

  const whereClause = Prisma.join(conditions, " AND ");
  const snippetExpr: Prisma.Sql = safeHasText
    ? Prisma.sql`ts_headline('english', coalesce(left(p."description", 2000), ''), websearch_to_tsquery('english', ${sanitizedQ}), 'StartSel=<mark>, StopSel=</mark>, MaxWords=35, MinWords=10') AS "snippet"`
    : Prisma.sql`NULL::text AS "snippet"`;

  const rows = await prisma.$queryRaw<Record<string, unknown>[]>`
    WITH scoped AS (
      SELECT
        sr.*,
        ${rankExpr} AS "textRank",
        ${distanceExpr} AS "distanceMeters",
        ROW_NUMBER() OVER (
          PARTITION BY sr."listing_id"
          ORDER BY sr."price" ASC NULLS LAST, sr."configuration_id" ASC
        ) AS "rn"
      FROM "listing_search_rows" sr
      WHERE ${whereClause}
    ),
    counted AS (
      SELECT COUNT(DISTINCT "listing_id")::int AS "total" FROM scoped
    ),
    picked AS (
      SELECT * FROM scoped WHERE "rn" = 1
    )
    SELECT
      s."listing_id" AS "id",
      s."listing_code" AS "listingCode",
      p."title",
      p."slug",
      p."description",
      p."address_line" AS "addressLine",
      p."latitude",
      p."longitude",
      p."images",
      p."is_featured" AS "isFeatured",
      p."views_count" AS "viewsCount",
      p."likes_count" AS "likesCount",
      p."average_rating" AS "averageRating",
      p."rating_count" AS "ratingCount",
      p."created_at" AS "createdAt",
      s."listing_type" AS "listingType",
      s."listing_status" AS "listingStatus",
      s."verification_status" AS "verificationStatus",
      s."transaction_type" AS "transactionType",
      s."city",
      s."state",
      s."pincode",
      s."configuration_id" AS "configurationId",
      s."price",
      s."bedrooms",
      s."bathrooms",
      s."furnishing_status" AS "furnishingStatus",
      s."construction_status" AS "availabilityStatus",
      s."textRank",
      s."distanceMeters",
      c."total",
      ${snippetExpr},
      sp."id" AS "sellerId",
      sp."slug" AS "sellerSlug",
      sp."reference_code" AS "sellerReferenceCode",
      sp."headline" AS "sellerHeadline",
      sp."logo_url" AS "sellerLogoUrl",
      sp."seller_type" AS "sellerType"
    FROM picked s
    CROSS JOIN counted c
    INNER JOIN "listings" p ON p."id" = s."listing_id"
    LEFT JOIN LATERAL (
      SELECT
        sp."id",
        sp."slug",
        sp."reference_code",
        sp."headline",
        sp."logo_url",
        sp."seller_type"
      FROM "seller_profiles" sp
      WHERE sp."organization_id" = p."organization_id"
         OR (p."organization_id" IS NULL AND sp."user_id" = p."user_id")
      LIMIT 1
    ) sp ON true
    ORDER BY ${orderBy}
    LIMIT ${take} OFFSET ${skip}
  `;

  const total = rows.length ? Number(rows[0].total ?? 0) : 0;

  const formattedData = rows.map((row) => {
    const imgs: Array<{ url?: string; isFeatured?: boolean }> = Array.isArray(row.images)
      ? (row.images as Array<{ url?: string; isFeatured?: boolean }>)
      : [];

    return {
      id: row.id,
      listingCode: row.listingCode,
      title: row.title,
      slug: row.slug,
      description: row.description,
      listingType: row.listingType,
      listingStatus: row.listingStatus,
      verificationStatus: row.verificationStatus,
      city: row.city,
      state: row.state,
      pincode: row.pincode,
      addressLine: row.addressLine,
      latitude: row.latitude,
      longitude: row.longitude,
      featuredImage: imgs.find((i) => i.isFeatured)?.url ?? imgs[0]?.url ?? null,
      isFeatured: row.isFeatured,
      viewsCount: row.viewsCount,
      likesCount: row.likesCount,
      averageRating: row.averageRating,
      ratingCount: row.ratingCount,
      createdAt: row.createdAt,
      imagesCount: imgs.length,
      distanceKm: row.distanceMeters != null
        ? Math.round((Number(row.distanceMeters) / 1000) * 100) / 100
        : null,
      textRank: row.textRank,
      snippet: row.snippet,
      seller: row.sellerId
        ? {
            id: row.sellerId,
            slug: row.sellerSlug,
            referenceCode: row.sellerReferenceCode,
            headline: row.sellerHeadline,
            logoUrl: row.sellerLogoUrl,
            sellerType: row.sellerType,
          }
        : null,
      configuration: {
        id: row.configurationId,
        transactionType: row.transactionType,
        price: row.price,
        bedrooms: row.bedrooms,
        bathrooms: row.bathrooms,
        furnishingStatus: row.furnishingStatus,
        availabilityStatus: row.availabilityStatus,
      },
    };
  });

  const searchMeta: SearchMeta = {
    hasLocation,
    searchRadiusKm: hasLocation ? query.radiusKm || 5 : null,
    centerLat: hasLocation ? query.lat! : null,
    centerLng: hasLocation ? query.lng! : null,
  };

  return {
    data: formattedData,
    ...buildPagination(total, page, limit),
    searchMeta,
  };
};

export { searchListings };
