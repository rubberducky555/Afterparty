// Server-only Amazon Location Places v2 lookup for "Safe spots nearby".
// Returns ONLY places returned by the API — never invents places or hours.
import "server-only";
import { GeoPlacesClient, SearchNearbyCommand } from "@aws-sdk/client-geo-places";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import {
  SAFE_SPOT_CATEGORIES,
  SAFE_SPOTS_LIMIT_PER_CATEGORY,
  safeSpotsCacheKey,
  selectTopSafeSpots,
  type SafeSpotCategory,
} from "./safeSpots";
import { positiveIntEnv } from "./shares.server";

const DEFAULT_GEO_REGION = "ap-southeast-2";
const DEFAULT_RADIUS_M = 5000;
const DEFAULT_CACHE_TTL_SEC = 300;
const DEFAULT_TIMEOUT_MS = 4500;
const MAX_CACHE_ENTRIES = 200;

type CacheEntry = {
  expiresAt: number;
  fetchedAt: string;
  categories: SafeSpotCategory[];
};

let geoClient: GeoPlacesClient | undefined;
const cache = new Map<string, CacheEntry>();

function getGeoClient(): GeoPlacesClient {
  if (!geoClient) {
    const region = process.env.AWS_GEO_REGION?.trim() || DEFAULT_GEO_REGION;
    // Match backend.server.ts: explicitly use the Node provider chain for Amplify SSR execution roles.
    geoClient = new GeoPlacesClient({ region, credentials: fromNodeProviderChain() });
  }
  return geoClient;
}

export function safeSpotsRadiusM(): number {
  return positiveIntEnv("SAFE_SPOTS_RADIUS_M", DEFAULT_RADIUS_M);
}

function cacheTtlMs(): number {
  return positiveIntEnv("SAFE_SPOTS_CACHE_TTL_SEC", DEFAULT_CACHE_TTL_SEC) * 1000;
}

function requestTimeoutMs(): number {
  return positiveIntEnv("SAFE_SPOTS_TIMEOUT_MS", DEFAULT_TIMEOUT_MS);
}

function pruneCache(nowMs: number): void {
  for (const [k, v] of cache) {
    if (v.expiresAt <= nowMs) cache.delete(k);
  }
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export class SafeSpotsApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

function toFriendlyGeoError(err: unknown): SafeSpotsApiError {
  const e = err as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
  const name = e?.name ?? "UnknownError";
  if (name === "CredentialsProviderError") {
    return new SafeSpotsApiError(
      503,
      "geo_credentials_missing",
      "Nearby places search isn't configured with AWS credentials in this environment yet (check Amplify environment permissions for Amazon Location).",
    );
  }
  if (name === "AccessDeniedException" || e?.$metadata?.httpStatusCode === 403) {
    return new SafeSpotsApiError(
      503,
      "geo_access_denied",
      "Nearby places search isn't enabled for this environment yet (Amazon Location access denied).",
    );
  }
  if (name === "TimeoutError" || name === "AbortError") {
    return new SafeSpotsApiError(
      504,
      "geo_timeout",
      "Nearby places search timed out. Please try again.",
    );
  }
  if (name === "ThrottlingException" || e?.$metadata?.httpStatusCode === 429) {
    return new SafeSpotsApiError(
      503,
      "geo_throttled",
      "Nearby places service is busy right now. Please try again shortly.",
    );
  }
  return new SafeSpotsApiError(
    502,
    "geo_error",
    `Couldn't load nearby safe spots from Amazon Location (${name}).`,
  );
}

/**
 * Fetch top 2 nearest metro stations, pharmacies, and police stations from Amazon Location Places v2.
 * Uses a brief in-memory TTL cache keyed by rounded coordinates (~110 m) and radius.
 */
export async function fetchNearbySafeSpots(
  lat: number,
  lng: number,
  radiusM = safeSpotsRadiusM(),
): Promise<{ categories: SafeSpotCategory[]; cached: boolean; fetchedAt: string }> {
  const nowMs = Date.now();
  const key = safeSpotsCacheKey(lat, lng, radiusM);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > nowMs) {
    return { categories: hit.categories, cached: true, fetchedAt: hit.fetchedAt };
  }

  const client = getGeoClient();
  const timeoutMs = requestTimeoutMs();
  const directionsBaseUrl = process.env.SAFE_SPOTS_DIRECTIONS_URL?.trim() || undefined;
  const origin = { lat, lng };

  try {
    const categories = await Promise.all(
      SAFE_SPOT_CATEGORIES.map(async (spec): Promise<SafeSpotCategory> => {
        const out = await client.send(
          new SearchNearbyCommand({
            QueryPosition: [lng, lat], // [lng, lat] per Geo Places v2
            QueryRadius: radiusM,
            MaxResults: SAFE_SPOTS_LIMIT_PER_CATEGORY,
            Filter: {
              IncludeCountries: ["IND"],
              IncludeCategories: [...spec.awsCategories],
            },
            Language: "en",
            IntendedUse: "SingleUse",
          }),
          { abortSignal: AbortSignal.timeout(timeoutMs) },
        );
        return {
          id: spec.id,
          label: spec.label,
          places: selectTopSafeSpots(out.ResultItems ?? [], origin, SAFE_SPOTS_LIMIT_PER_CATEGORY, directionsBaseUrl),
        };
      }),
    );

    const fetchedAt = new Date().toISOString();
    pruneCache(nowMs);
    cache.set(key, {
      expiresAt: nowMs + cacheTtlMs(),
      fetchedAt,
      categories,
    });
    return { categories, cached: false, fetchedAt };
  } catch (err) {
    const e = err as { name?: string; message?: string };
    // Never log user coordinates; log only error name/message for debugging.
    console.warn("Amazon Location SearchNearby failed:", e?.name ?? "Error", e?.message ?? "");
    throw toFriendlyGeoError(err);
  }
}
