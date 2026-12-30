import prisma from "../../config/prisma";
import redisConnection from "../../config/redis";
import { buildCacheKey } from "../../helpers/cache.helper";
import { AutocompleteLocationQueryInput } from "./location.validation";

const PROVIDER = "GEOAPIFY";
const CACHE_TTL_SECONDS = 600;
const LIMIT = 5;

type LocationResult = {
  id: string;
  provider: string;
  providerPlaceId: string;
  formattedAddress: string;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
};

const toResult = (row: {
  id: string;
  provider: string;
  providerPlaceId: string;
  formattedAddress: string;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  pincode: string | null;
  latitude: any;
  longitude: any;
}): LocationResult => ({
  id: row.id,
  provider: row.provider,
  providerPlaceId: row.providerPlaceId,
  formattedAddress: row.formattedAddress,
  addressLine: row.addressLine,
  city: row.city,
  state: row.state,
  country: row.country,
  pincode: row.pincode,
  latitude: row.latitude == null ? null : Number(row.latitude),
  longitude: row.longitude == null ? null : Number(row.longitude),
});

const normalizeQuery = (q: string) => q.trim().replace(/\s+/g, " ").toLowerCase();

const getCacheKey = (q: string) =>
  buildCacheKey("loc:auto:v1", { q: normalizeQuery(q), limit: LIMIT });

const readCache = async (key: string): Promise<LocationResult[] | null> => {
  try {
    const cached = await redisConnection.get(key);
    if (!cached) return null;
    return JSON.parse(cached) as LocationResult[];
  } catch {
    return null;
  }
};

const writeCache = async (key: string, value: LocationResult[]) => {
  try {
    await redisConnection.setex(key, CACHE_TTL_SECONDS, JSON.stringify(value));
  } catch {}
};

const searchDb = async (q: string): Promise<LocationResult[]> => {
  const rows = await prisma.locationCache.findMany({
    where: {
      provider: PROVIDER,
      OR: [
        { formattedAddress: { contains: q, mode: "insensitive" } },
        { addressLine: { contains: q, mode: "insensitive" } },
        { city: { contains: q, mode: "insensitive" } },
        { state: { contains: q, mode: "insensitive" } },
        { pincode: { contains: q, mode: "insensitive" } },
      ],
    },
    orderBy: [{ hitCount: "desc" }, { updatedAt: "desc" }],
    take: LIMIT,
  });
  return rows.map(toResult);
};

const touchHits = async (ids: string[]) => {
  if (ids.length === 0) return;
  try {
    await prisma.locationCache.updateMany({
      where: { id: { in: ids } },
      data: { hitCount: { increment: 1 }, lastHitAt: new Date() },
    });
  } catch {}
};

type GeoapifyFeature = {
  properties?: {
    place_id?: string;
    formatted?: string;
    address_line1?: string;
    address_line2?: string;
    city?: string;
    town?: string;
    village?: string;
    hamlet?: string;
    state?: string;
    country?: string;
    postcode?: string;
    lat?: number;
    lon?: number;
  };
};

const mapGeoapifyFeature = (feature: GeoapifyFeature) => {
  const p = feature.properties || {};
  const providerPlaceId = p.place_id ? String(p.place_id) : null;
  const formattedAddress = p.formatted || [p.address_line1, p.address_line2].filter(Boolean).join(", ");
  if (!providerPlaceId || !formattedAddress) return null;
  const city = p.city || p.town || p.village || p.hamlet || null;
  return {
    provider: PROVIDER,
    providerPlaceId,
    formattedAddress,
    addressLine: p.address_line1 || null,
    city,
    state: p.state || null,
    country: p.country || null,
    pincode: p.postcode ? String(p.postcode) : null,
    latitude: typeof p.lat === "number" ? p.lat : null,
    longitude: typeof p.lon === "number" ? p.lon : null,
    resultJson: p as object,
  };
};

const fetchGeoapify = async (q: string) => {
  const apiKey = process.env.GEOAPIFY_API_KEY;
  if (!apiKey) return [];

  const url = new URL("https://api.geoapify.com/v1/geocode/autocomplete");
  url.searchParams.set("filter", "countrycode:in");
  url.searchParams.set("lang", "en");
  url.searchParams.set("text", q);
  url.searchParams.set("limit", String(LIMIT));
  url.searchParams.set("apiKey", apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });

    

    
    if (!res.ok) return [];

    // console.log("Geoapify API response status:",  res.status, res.statusText, res);
    const data = (await res.json()) as { features?: GeoapifyFeature[] };

    // console.log("Geoapify API data:",  data);
    const features = Array.isArray(data.features) ? data.features : [];
    return features.map(mapGeoapifyFeature).filter((x): x is NonNullable<typeof x> => Boolean(x));
  } catch {
    // console.error("Error fetching Geoapify results:");
    return [];
  } finally {
    clearTimeout(timeout);
  }
};

const upsertGeoapifyResults = async (items: Awaited<ReturnType<typeof fetchGeoapify>>) => {
  const results: LocationResult[] = [];
  for (const item of items) {
    const row = await prisma.locationCache.upsert({
      where: {
        provider_providerPlaceId: {
          provider: item.provider,
          providerPlaceId: item.providerPlaceId,
        },
      },
      update: {
        formattedAddress: item.formattedAddress,
        addressLine: item.addressLine,
        city: item.city,
        state: item.state,
        country: item.country,
        pincode: item.pincode,
        latitude: item.latitude,
        longitude: item.longitude,
        resultJson: item.resultJson,
      },
      create: {
        provider: item.provider,
        providerPlaceId: item.providerPlaceId,
        formattedAddress: item.formattedAddress,
        addressLine: item.addressLine,
        city: item.city,
        state: item.state,
        country: item.country,
        pincode: item.pincode,
        latitude: item.latitude,
        longitude: item.longitude,
        resultJson: item.resultJson,
      },
    });
    results.push(toResult(row));
  }
  return results;
};

const autocompleteLocations = async (
  query: AutocompleteLocationQueryInput
): Promise<LocationResult[]> => {
  const q = query.q.trim();
  const cacheKey = getCacheKey(q);

  const cached = await readCache(cacheKey);
  if (cached) return cached;

  const dbResults = await searchDb(q);
  if (dbResults.length > 0) {
    void touchHits(dbResults.map((r) => r.id));
    await writeCache(cacheKey, dbResults);
    return dbResults;
  }

  const geoItems = await fetchGeoapify(q);
  if (geoItems.length === 0) {
    await writeCache(cacheKey, []);
    return [];
  }

  const saved = await upsertGeoapifyResults(geoItems);
  await writeCache(cacheKey, saved);
  return saved;
};

const getFrequentLocations = async (): Promise<LocationResult[]> => {
  const cacheKey = buildCacheKey("loc:suggest:v1", { limit: 10 });

  const cached = await readCache(cacheKey);
  if (cached) return cached;

  const rows = await prisma.locationCache.findMany({
    where: { provider: PROVIDER, hitCount: { gt: 0 } },
    orderBy: [{ hitCount: "desc" }, { lastHitAt: "desc" }, { updatedAt: "desc" }],
    take: 10,
  });

  const items = rows.map(toResult);
  await writeCache(cacheKey, items);
  return items;
};

export { autocompleteLocations, getFrequentLocations };
