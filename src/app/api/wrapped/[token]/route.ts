// GET /api/wrapped/[token] — public, read-only, rate-limited Night Wrapped recap.
// Strictly uses kind='wrapped' hashed expiring tokens in `public.shares`.
import { serverBackend } from "@/lib/backend.server";
import { checkShareRateLimit, hashShareToken, isValidShareToken } from "@/lib/shares.server";
import { loadGroupWrapped } from "@/lib/wrapped.server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

function unavailableResponse() {
  return Response.json(
    { error: { code: "share_unavailable", message: "This Night Wrapped link has expired or been revoked." } },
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
      .select("group_id, expires_at, active, kind")
      .eq("token", tokenHash)
      .maybeSingle();
    if (shareErr) {
      console.error(`wrapped share lookup failed: ${shareErr.message}`);
      return Response.json(
        { error: { code: "server_error", message: "Something went wrong." } },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }
    if (
      !share ||
      share.active !== true ||
      share.kind !== "wrapped" ||
      !share.expires_at ||
      Date.parse(share.expires_at) <= Date.now()
    ) {
      return unavailableResponse();
    }

    const { wrapped } = await loadGroupWrapped(db, share.group_id as string);
    return Response.json(
      {
        wrapped,
        expiresAt: share.expires_at as string,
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
