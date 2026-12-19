// Shared location TTL, staleness, formatting, and coordinate validation helpers (browser + server safe).

const DEFAULT_TTL_MIN = 60;
const DEFAULT_STALE_MIN = 5;

function positiveNumberEnv(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** How long a stored last location remains valid before being treated as expired (minutes). */
export function locationTtlMin(): number {
  return positiveNumberEnv(process.env.NEXT_PUBLIC_LOCATION_TTL_MIN, DEFAULT_TTL_MIN);
}

/** After how many minutes a location is highlighted as stale. */
export function locationStaleMin(): number {
  return positiveNumberEnv(process.env.NEXT_PUBLIC_LOCATION_STALE_MIN, DEFAULT_STALE_MIN);
}

/** Validate finite lat/lng bounds. Returns null if missing or invalid. */
export function parseCoords(body: unknown): { lat: number; lng: number } | null {
  if (!body || typeof body !== "object") return null;
  const { lat, lng } = body as { lat?: unknown; lng?: unknown };
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/** True when `iso` timestamp is invalid or older than the location TTL. */
export function isLocationExpired(iso: string, nowMs = Date.now()): boolean {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return true;
  return nowMs - ts > locationTtlMin() * 60_000;
}

/** True when `iso` timestamp is older than the stale threshold. */
export function isLocationStale(iso: string, nowMs = Date.now()): boolean {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return true;
  return nowMs - ts > locationStaleMin() * 60_000;
}

/** Human-readable relative age: "last seen just now", "last seen 3 min ago", "last seen 1 hr ago". */
export function formatLastSeen(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "last seen unknown";
  const mins = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (mins < 1) return "last seen just now";
  if (mins < 60) return `last seen ${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `last seen ${hrs} hr ${rem} min ago` : `last seen ${hrs} hr ago`;
}
