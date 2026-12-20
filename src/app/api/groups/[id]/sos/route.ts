// POST /api/groups/[id]/sos  { lat?, lng? } → { ok, sharePath, shareExpiresAt, sent, failed, sids, dialNumber }
// Creates a hashed share token, saves last location (only with consent_location), SMSes buddy and
// emergency contact (only with consent_emergency), calls both (silent SOS: buddy only), logs `sos` + any `sms_failed` events.
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, requireMember, requireUser } from "@/lib/groups.server";
import { parseCoords } from "@/lib/location";
import { logEvent } from "@/lib/night.server";
import { getProfile } from "@/lib/profiles.server";
import { appUrl, createShare, smsDetail } from "@/lib/shares.server";
import { callsDetail, placeEmergencyCall, sendSms, type CallResult } from "@/lib/twilio";

type Sms = { to: string | null; who: string; body: string };

function emergencyNumber(): string {
  return process.env.NEXT_PUBLIC_EMERGENCY_NUMBER?.trim() || "112";
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const rawBody = await req.text();
    let coords: { lat: number; lng: number } | null = null;
    let silent = false;
    if (rawBody.trim()) {
      try {
        const parsed = JSON.parse(rawBody) as { silent?: unknown };
        coords = parseCoords(parsed);
        silent = parsed?.silent === true;
      } catch {
        throw new HttpError(400, "bad_request", "Expected a JSON body.");
      }
    }

    const db = serverBackend();
    const member = await requireMember(db, id, user.id);
    const profile = await getProfile(db, user.id);

    if (silent && !profile?.silent_sos_enabled) {
      throw new HttpError(403, "silent_sos_disabled", "Silent SOS is turned off in your profile.");
    }

    // Only persist location if the user consented to location sharing.
    if (coords && profile?.consent_location) {
      const { error } = await db
        .from("members")
        .update({
          last_lat: coords.lat,
          last_lng: coords.lng,
          last_location_at: new Date().toISOString(),
        })
        .eq("group_id", id)
        .eq("user_id", user.id);
      if (error) console.error(`sos location update failed: ${error.message}`);
    }

    const share = await createShare(db, id, user.id);
    const sharePath = share ? `/s/${share.token}` : null;
    const shareLink = sharePath ? appUrl(sharePath) : null;
    const name = member.name || profile?.name || "Your friend";

    const smsBody = [
      silent ? `Silent SOS from ${name}. Do NOT call them.` : `SOS from ${name}.`,
      shareLink ? `Location: ${shareLink}.` : null,
      silent ? "Contact them carefully or call 112 if needed." : "Call them now.",
    ]
      .filter(Boolean)
      .join(" ");

    const messages: Sms[] = [];
    if (member.buddy_id) {
      const { data: buddyRow, error: buddyErr } = await db
        .from("members")
        .select("user_id")
        .eq("group_id", id)
        .eq("user_id", member.buddy_id)
        .maybeSingle();
      if (buddyErr) throw new HttpError(500, "db_error", buddyErr.message);
      if (buddyRow) {
        const buddyProfile = await getProfile(db, member.buddy_id);
        messages.push({ to: buddyProfile?.phone ?? null, who: "their buddy", body: smsBody });
      }
    }

    // Respect emergency SMS consent; never mention consent status in the group feed or response.
    if (profile?.consent_emergency) {
      messages.push({ to: profile.emergency_phone ?? null, who: "their emergency contact", body: smsBody });
    }

    const results = await Promise.all(messages.map(async (sms) => ({ ...sms, ...(await sendSms(sms.to, sms.body)) })));
    const sentResults = results.filter((r) => r.ok);
    const sids = sentResults.map((r) => r.sid).filter((sid): sid is string => Boolean(sid));
    const failed = results.filter((r) => r.error);
    const attempted = results.filter((r) => !r.skipped).length;

    // Call the buddy too, for silent SOS as well. No statusCallback: its events aren't hidden from the
    // member, so they would give a silent SOS away on their screen.
    const buddyCall = messages
      .filter((sms) => sms.who === "their buddy")
      .map(({ to }) =>
        placeEmergencyCall(to, {
          url: share ? appUrl(`/api/voice/emergency/${share.token}?reason=${silent ? "silent" : "sos"}&sms=0`) : null,
        }),
      );

    // Place the Hindi → English emergency call only for normal (non-silent) SOS when consent is on.
    let callResult: CallResult | null = null;
    if (!silent && profile?.consent_emergency) {
      const emergencySmsSent = results.some((r) => r.who === "their emergency contact" && r.ok);
      const voiceUrl = share
        ? appUrl(`/api/voice/emergency/${share.token}?reason=sos&sms=${emergencySmsSent ? "1" : "0"}`)
        : null;
      const statusCallback = appUrl(
        `/api/voice/status?groupId=${encodeURIComponent(id)}&memberId=${encodeURIComponent(user.id)}`,
      );
      callResult = await placeEmergencyCall(profile.emergency_phone ?? null, { url: voiceUrl, statusCallback });
    }

    const buddyCallDetail = callsDetail("buddy call", await Promise.all(buddyCall));

    const event = { group_id: id, member_id: user.id, ...(silent ? { hide_from_member: true } : {}) };
    await logEvent(db, [
      { ...event, type: "sos", detail: smsDetail(sentResults.length, attempted, sids) + buddyCallDetail },
      ...failed.map((r) => ({ ...event, type: "sms_failed", detail: `to ${r.who}: ${r.error}` })),
      ...(callResult?.ok
        ? [{ ...event, type: "emergency_call", detail: callResult.sid ? `call placed: ${callResult.sid}` : "call placed" }]
        : callResult?.error
          ? [{ ...event, type: "call_failed", detail: `to their emergency contact: ${callResult.error}` }]
          : []),
    ]);

    return Response.json({
      ok: true,
      silent,
      sharePath,
      shareExpiresAt: share?.expiresAt ?? null,
      sent: sentResults.length,
      failed: failed.length,
      sids,
      callSid: callResult?.sid ?? null,
      dialNumber: silent ? null : emergencyNumber(),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
