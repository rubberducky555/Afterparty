// POST /api/voice/emergency/[token]?reason=sos|silent|escalation&sms=1|0
// Twilio webhook returning <Say> TwiML (Hindi then Indian English). No blocked trial verbs.
// Verifies X-Twilio-Signature AND checks the hashed share token is still active and unexpired.
// After the signature check it always answers 200: Twilio plays "application error" for a 5xx.
import { serverBackend } from "@/lib/backend.server";
import { getProfile } from "@/lib/profiles.server";
import { appUrl, hashShareToken, isValidShareToken } from "@/lib/shares.server";
import { formatTimeIst } from "@/lib/time";
import { verifyTwilioSignature } from "@/lib/twilio";
import { buildAllClearTwiml, buildEmergencyCallTwiml, buildSilentSosTwiml, escapeXml } from "@/lib/voiceMessages";

const XML_HEADERS = {
  "Content-Type": "text/xml; charset=utf-8",
  "Cache-Control": "no-store, max-age=0",
};

function formToRecord(form: FormData): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (typeof v === "string") params[k] = v;
  }
  return params;
}

/** 200, not 410: Twilio plays "application error" instead of our message for any non-2xx. */
function inactiveTwiml(name: string | null = null) {
  return new Response(buildAllClearTwiml(name), { status: 200, headers: XML_HEADERS });
}

/** When we can't read the details: the same kind of alert without them. A silent SOS stays silent. */
function genericTwiml(req: Request) {
  const query = new URL(req.url).searchParams;
  const reason = query.get("reason");
  const xml =
    reason === "silent"
      ? buildSilentSosTwiml("")
      : buildEmergencyCallTwiml({
          name: "",
          reason: reason === "sos" ? "sos" : "escalation",
          lastKnownPlace: null,
          smsLinkSent: query.get("sms") === "1",
        });
  return new Response(xml, { status: 200, headers: XML_HEADERS });
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const reqUrl = new URL(req.url);
    const publicUrl = appUrl(reqUrl.pathname + reqUrl.search);
    const formParams = formToRecord(await req.formData().catch(() => new FormData()));
    const sig = req.headers.get("x-twilio-signature");
    if (!publicUrl || !verifyTwilioSignature(publicUrl, formParams, sig)) {
      return new Response("Forbidden", { status: 403 });
    }

    const { token } = await params;
    if (!isValidShareToken(token)) return inactiveTwiml();

    const db = serverBackend();
    const { data: share, error: shareErr } = await db
      .from("shares")
      .select("group_id, user_id, expires_at, active")
      .eq("token", hashShareToken(token))
      .maybeSingle();
    if (shareErr) {
      console.error(`voice shares lookup failed: ${shareErr.message}`);
      return genericTwiml(req);
    }
    if (!share) return inactiveTwiml();
    if (share.active !== true || !share.expires_at || Date.parse(share.expires_at) <= Date.now()) {
      // Checking in as home revokes the share, so say that if it's why the alert ended.
      const { data: ended, error: endedErr } = await db
        .from("members")
        .select("name, status")
        .eq("group_id", share.group_id)
        .eq("user_id", share.user_id)
        .maybeSingle();
      if (endedErr) console.error(`voice member lookup failed: ${endedErr.message}`);
      return inactiveTwiml(ended?.status === "reached" ? (ended.name as string | null) || "Your friend" : null);
    }

    const [memberRes, groupRes, profile] = await Promise.all([
      db
        .from("members")
        .select("name, last_lat, last_lng, last_location_at")
        .eq("group_id", share.group_id)
        .eq("user_id", share.user_id)
        .maybeSingle(),
      db.from("groups").select("venue_label").eq("id", share.group_id).maybeSingle(),
      getProfile(db, share.user_id),
    ]);
    if (memberRes.error) throw new Error(memberRes.error.message);
    if (!memberRes.data) return inactiveTwiml();

    const m = memberRes.data;
    const name = (m.name as string | null) || profile?.name || "Your friend";
    if (reqUrl.searchParams.get("reason") === "silent") {
      return new Response(buildSilentSosTwiml(name), { status: 200, headers: XML_HEADERS });
    }
    const reason = reqUrl.searchParams.get("reason") === "sos" ? "sos" : "escalation";
    const smsLinkSent = reqUrl.searchParams.get("sms") !== "0";

    // Strictly respect consent_location before speaking any place or coordinates.
    let lastKnownPlace: string | null = null;
    if (profile?.consent_location) {
      if (m.last_lat != null && m.last_lng != null) {
        const coords = `${Number(m.last_lat).toFixed(4)}, ${Number(m.last_lng).toFixed(4)}`;
        const when = m.last_location_at ? ` at ${formatTimeIst(m.last_location_at as string)}` : "";
        lastKnownPlace = `${coords}${when}`;
      } else if (groupRes.data?.venue_label) {
        lastKnownPlace = `near ${String(groupRes.data.venue_label)}`;
      }
    }

    const xml = buildEmergencyCallTwiml({
      name,
      reason,
      lastKnownPlace,
      smsLinkSent,
    });
    return new Response(xml, { status: 200, headers: XML_HEADERS });
  } catch (e) {
    console.error("voice emergency webhook failed:", escapeXml(e instanceof Error ? e.message : String(e)));
    return genericTwiml(req);
  }
}
