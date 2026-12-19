// GET /api/share/[token] — public, read-only, rate-limited emergency share status.
// Returns ONLY name, current status, deadline, and last known location with timestamp (if consented).
// Never returns phone numbers or other member/group details.
import { serverBackend } from "@/lib/backend.server";
import { isLocationExpired } from "@/lib/location";
import { getProfile } from "@/lib/profiles.server";
import { checkShareRateLimit, hashShareToken, isValidShareToken } from "@/lib/shares.server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

function unavailableResponse() {
  return Response.json(
    { error: { code: "share_unavailable", message: "This share link has expired or been revoked." } },
    { status: 410, headers: NO_STORE_HEADERS },
  );
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const db = serverBackend();
    const allowed = await checkShareRateLimit(db, req);
    if (!allowed) {
      return Response.json(
        { error: { code: "rate_limited", message: "Too many requests. Please wait a moment and try again." } },
        { status: 429, headers: NO_STORE_HEADERS },
      );
    }

    const { token } = await params;
    if (!isValidShareToken(token)) return unavailableResponse();

    const tokenHash = hashShareToken(token);
    const { data: share, error: shareErr } = await db
      .from("shares")
      .select("group_id, user_id, expires_at, active, kind")
      .eq("token", tokenHash)
      .maybeSingle();
    if (shareErr) {
      console.error(`shares lookup failed: ${shareErr.message}`);
      return Response.json(
        { error: { code: "server_error", message: "Something went wrong." } },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }
    if (
      !share ||
      share.active !== true ||
      (share.kind && share.kind !== "emergency") ||
      !share.expires_at ||
      Date.parse(share.expires_at) <= Date.now()
    ) {
      return unavailableResponse();
    }

    const { data: member, error: memberErr } = await db
      .from("members")
      .select("name, status, deadline, last_lat, last_lng, last_location_at")
      .eq("group_id", share.group_id)
      .eq("user_id", share.user_id)
      .maybeSingle();
    if (memberErr) {
      console.error(`share member lookup failed: ${memberErr.message}`);
      return Response.json(
        { error: { code: "server_error", message: "Something went wrong." } },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }
    if (!member) return unavailableResponse();

    // Respect location-sharing consent AND location TTL strictly.
    const profile = await getProfile(db, share.user_id);
    const canShareLocation = Boolean(profile?.consent_location);
    const locAt = member.last_location_at as string | null;
    const lastLocation =
      canShareLocation && member.last_lat != null && member.last_lng != null && locAt && !isLocationExpired(locAt)
        ? { lat: member.last_lat as number, lng: member.last_lng as number, at: locAt }
        : null;

    return Response.json(
      {
        name: (member.name as string | null) || "Friend",
        status: member.status as string,
        deadline: (member.deadline as string | null) ?? null,
        lastLocation,
        updatedAt: new Date().toISOString(),
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (e) {
    console.error(e);
    return Response.json(
      { error: { code: "server_error", message: "Something went wrong." } },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
