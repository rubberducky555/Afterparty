// GET /api/groups/[id]/safe-spots → top 2 nearby metro stations, pharmacies, and police stations.
// Server-only Amazon Location Places v2 search, cached briefly and rate-limited per user.
// Never invents places or opening hours; surfaces API errors clearly.
import { createHash } from "node:crypto";
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, getGroup, HttpError, requireMember, requireUser } from "@/lib/groups.server";
import { getProfile } from "@/lib/profiles.server";
import { resolveSafeSpotOrigin, type SafeSpotsResponse } from "@/lib/safeSpots";
import { fetchNearbySafeSpots, SafeSpotsApiError, safeSpotsRadiusM } from "@/lib/safeSpots.server";
import { positiveIntEnv } from "@/lib/shares.server";

const DEFAULT_RATE_LIMIT_MAX = 20;
const DEFAULT_RATE_LIMIT_WINDOW_SEC = 60;

async function checkSafeSpotsRateLimit(
  db: ReturnType<typeof serverBackend>,
  userId: string,
): Promise<boolean> {
  const maxHits = positiveIntEnv("SAFE_SPOTS_RATE_LIMIT_MAX", DEFAULT_RATE_LIMIT_MAX);
  const windowSec = positiveIntEnv("SAFE_SPOTS_RATE_LIMIT_WINDOW_SEC", DEFAULT_RATE_LIMIT_WINDOW_SEC);
  const bucket = `safe-spots:${createHash("sha256").update(userId).digest("hex").slice(0, 32)}`;
  const { data, error } = await db.rpc("check_rate_limit", {
    p_bucket: bucket,
    p_max_hits: maxHits,
    p_window_sec: windowSec,
  });
  if (error) {
    console.error(`safe-spots rate_limits rpc failed: ${error.message}`);
    return true;
  }
  return data !== false;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const db = serverBackend();
    const member = await requireMember(db, id, user.id);

    const allowed = await checkSafeSpotsRateLimit(db, user.id);
    if (!allowed) {
      throw new HttpError(429, "rate_limited", "Too many nearby searches. Wait a minute and try again.");
    }

    const [group, profile] = await Promise.all([
      getGroup(db, id),
      getProfile(db, user.id),
    ]);

    const origin = resolveSafeSpotOrigin({
      consentLocation: Boolean(profile?.consent_location),
      lastLat: member.last_lat,
      lastLng: member.last_lng,
      lastLocationAt: member.last_location_at,
      venueLat: group.venue_lat,
      venueLng: group.venue_lng,
      venueLabel: group.venue_label,
      homeLat: profile?.home_lat,
      homeLng: profile?.home_lng,
      homeLabel: profile?.home_label,
    });

    if (!origin) {
      throw new HttpError(
        400,
        "no_location",
        "No location available yet. Share your location or set a venue or home address in your profile.",
      );
    }

    const radiusM = safeSpotsRadiusM();
    const { categories, cached, fetchedAt } = await fetchNearbySafeSpots(origin.lat, origin.lng, radiusM);

    return Response.json(
      {
        originSource: origin.source,
        originLabel: origin.label,
        radiusM,
        categories,
        cached,
        fetchedAt,
      } satisfies SafeSpotsResponse,
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    if (e instanceof SafeSpotsApiError) {
      return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    }
    return errorResponse(e);
  }
}
