// Pure helpers for "Safe spots nearby" (origin selection, cache keys, distance/hours mapping, directions links).
// Browser, server, and Node `--test` safe: no DB, AWS, or `server-only` imports.
import { isLocationExpired } from "./location";
import { haversineKm } from "./plan";
import type { LatLng } from "./types";

export type SafeSpotCategoryId = "metro" | "pharmacy" | "police";
export type SafeSpotOriginSource = "location" | "venue" | "home";

export type SafeSpotOrigin = {
  source: SafeSpotOriginSource;
  label: string;
  lat: number;
  lng: number;
};

export type SafeSpot = {
  id: string;
  name: string;
  address?: string;
  distanceM: number;
  distanceLabel: string;
  hours: string | null;
  openNow: boolean | null;
  directionsUrl: string;
};

export type SafeSpotCategory = {
  id: SafeSpotCategoryId;
  label: string;
  places: SafeSpot[];
};

export type SafeSpotsResponse = {
  originSource: SafeSpotOriginSource;
  originLabel: string;
  radiusM: number;
  categories: SafeSpotCategory[];
  cached: boolean;
  fetchedAt: string;
};

export type SafeSpotCategorySpec = {
  id: SafeSpotCategoryId;
  label: string;
  awsCategories: string[];
};

/** Official Amazon Location Places v2 `IncludeCategories` IDs (top 2 fetched per category). */
export const SAFE_SPOT_CATEGORIES: readonly SafeSpotCategorySpec[] = [
  { id: "metro", label: "Metro station", awsCategories: ["underground_train-subway"] },
  { id: "pharmacy", label: "Pharmacy", awsCategories: ["pharmacy", "drugstore_or_pharmacy"] },
  { id: "police", label: "Police station", awsCategories: ["police_station"] },
] as const;

export const SAFE_SPOTS_LIMIT_PER_CATEGORY = 2;

const DEFAULT_DIRECTIONS_URL = "https://www.google.com/maps/dir/";

function isValidLatLng(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Choose the search center in strict priority order:
 * 1. Member's last shared location (only if `consentLocation` is ON and timestamp is not expired)
 * 2. Group venue
 * 3. Member's saved home
 */
export function resolveSafeSpotOrigin(
  input: {
    consentLocation: boolean;
    lastLat?: number | null;
    lastLng?: number | null;
    lastLocationAt?: string | null;
    venueLat?: number | null;
    venueLng?: number | null;
    venueLabel?: string | null;
    homeLat?: number | null;
    homeLng?: number | null;
    homeLabel?: string | null;
  },
  nowMs = Date.now(),
): SafeSpotOrigin | null {
  if (
    input.consentLocation &&
    isValidLatLng(input.lastLat, input.lastLng) &&
    input.lastLocationAt &&
    !isLocationExpired(input.lastLocationAt, nowMs)
  ) {
    return {
      source: "location",
      label: "Near your last shared location",
      lat: input.lastLat!,
      lng: input.lastLng!,
    };
  }

  if (isValidLatLng(input.venueLat, input.venueLng)) {
    const venueName = input.venueLabel?.trim();
    const reason = input.consentLocation ? "no live location shared" : "location sharing is off";
    return {
      source: "venue",
      label: venueName ? `Near ${venueName} (${reason})` : `Near the group venue (${reason})`,
      lat: input.venueLat!,
      lng: input.venueLng!,
    };
  }

  if (isValidLatLng(input.homeLat, input.homeLng)) {
    const reason = input.consentLocation ? "no live location or venue" : "location sharing is off";
    return {
      source: "home",
      label: `Near your saved home (${reason})`,
      lat: input.homeLat!,
      lng: input.homeLng!,
    };
  }

  return null;
}

/** Round coordinates to 3 decimal places (~110 m) for short-TTL caching so moving location refreshes results. */
export function safeSpotsCacheKey(lat: number, lng: number, radiusM: number): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)}:${radiusM}`;
}

/** Format meters cleanly for display: `450 m` or `1.4 km`. */
export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return "distance unknown";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

type RawOpeningHours = {
  Display?: string[];
  OpenNow?: boolean;
};

/** Extract opening hours strictly from the API response. Returns `hours: null` if missing (never invents). */
export function extractOpeningHours(openingHours?: RawOpeningHours[]): { hours: string | null; openNow: boolean | null } {
  if (!Array.isArray(openingHours) || openingHours.length === 0) {
    return { hours: null, openNow: null };
  }
  const displayLines = openingHours
    .flatMap((oh) => (Array.isArray(oh.Display) ? oh.Display : []))
    .map((line) => line.trim())
    .filter(Boolean);
  const uniqueLines = Array.from(new Set(displayLines));
  const openNowEntry = openingHours.find((oh) => typeof oh.OpenNow === "boolean");
  return {
    hours: uniqueLines.length > 0 ? uniqueLines.join(" · ") : null,
    openNow: openNowEntry ? Boolean(openNowEntry.OpenNow) : null,
  };
}

/** Build a walking-directions URL without requiring any API key. */
export function buildWalkingDirectionsUrl(origin: LatLng, dest: LatLng, baseUrl?: string): string {
  const originParam = `${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}`;
  const destParam = `${dest.lat.toFixed(6)},${dest.lng.toFixed(6)}`;
  const trimmed = baseUrl?.trim();
  if (trimmed && (trimmed.includes("{origin}") || trimmed.includes("{destination}"))) {
    return trimmed
      .replaceAll("{origin}", encodeURIComponent(originParam))
      .replaceAll("{destination}", encodeURIComponent(destParam));
  }
  const url = new URL(trimmed || DEFAULT_DIRECTIONS_URL);
  url.searchParams.set("api", "1");
  url.searchParams.set("origin", originParam);
  url.searchParams.set("destination", destParam);
  url.searchParams.set("travelmode", "walking");
  return url.toString();
}

export type RawNearbyItem = {
  PlaceId?: string;
  Title?: string;
  Address?: { Label?: string };
  Position?: number[]; // [lng, lat]
  Distance?: number;
  OpeningHours?: RawOpeningHours[];
};

/** Map an Amazon Location `SearchNearbyResultItem` to a `SafeSpot`, skipping items without name or coords. */
export function mapNearbyItem(
  item: RawNearbyItem,
  origin: LatLng,
  directionsBaseUrl?: string,
): SafeSpot | null {
  if (!item.Position || item.Position.length < 2) return null;
  const [lng, lat] = item.Position;
  if (!isValidLatLng(lat, lng)) return null;

  const name = (item.Title ?? "").trim() || (item.Address?.Label ?? "").trim();
  if (!name) return null;

  const rawAddress = (item.Address?.Label ?? "").trim();
  const address = rawAddress && rawAddress !== name ? rawAddress : undefined;
  const distanceM =
    typeof item.Distance === "number" && Number.isFinite(item.Distance) && item.Distance >= 0
      ? Math.round(item.Distance)
      : Math.round(haversineKm(origin, { lat, lng }) * 1000);
  const { hours, openNow } = extractOpeningHours(item.OpeningHours);

  return {
    id: item.PlaceId?.trim() || `${lat.toFixed(5)},${lng.toFixed(5)}:${name}`,
    name,
    ...(address ? { address } : {}),
    distanceM,
    distanceLabel: formatDistance(distanceM),
    hours,
    openNow,
    directionsUrl: buildWalkingDirectionsUrl(origin, { lat, lng }, directionsBaseUrl),
  };
}

/** Deduplicate, sort nearest-first, and cap at `limit` items per category. */
export function selectTopSafeSpots(
  items: RawNearbyItem[],
  origin: LatLng,
  limit = SAFE_SPOTS_LIMIT_PER_CATEGORY,
  directionsBaseUrl?: string,
): SafeSpot[] {
  const seen = new Set<string>();
  const mapped: SafeSpot[] = [];
  for (const item of items) {
    const spot = mapNearbyItem(item, origin, directionsBaseUrl);
    if (!spot || seen.has(spot.id)) continue;
    seen.add(spot.id);
    mapped.push(spot);
  }
  mapped.sort((a, b) => a.distanceM - b.distanceM);
  return mapped.slice(0, limit);
}
