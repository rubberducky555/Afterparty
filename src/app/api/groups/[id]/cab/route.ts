// POST /api/groups/[id]/cab  { plate, driverName? } → { ok, cab, sharePath, shareExpiresAt, sent, failed, sids }
// Records cab details, creates a hashed share link, SMSes buddy + emergency contact (if consented),
// and logs `cab` + any `sms_failed` events (with Twilio SIDs / error codes, never phone numbers).
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, readJson, requireMember, requireUser } from "@/lib/groups.server";
import { logEvent } from "@/lib/night.server";
import { getProfile } from "@/lib/profiles.server";
import { appUrl, createShare, smsDetail } from "@/lib/shares.server";
import { sendSms } from "@/lib/twilio";

type Sms = { to: string | null; who: string; body: string };

const MAX_PLATE_LEN = 32;
const MAX_DRIVER_LEN = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const body = await readJson<{ plate?: unknown; driverName?: unknown } | null>(req);

    const plate = typeof body?.plate === "string" ? body.plate.trim().toUpperCase() : "";
    const driverName = typeof body?.driverName === "string" ? body.driverName.trim() : "";
    if (plate.length < 2 || plate.length > MAX_PLATE_LEN) {
      throw new HttpError(400, "bad_request", `Enter a cab number plate (2–${MAX_PLATE_LEN} characters).`);
    }
    if (driverName.length > MAX_DRIVER_LEN) {
      throw new HttpError(400, "bad_request", `Driver name must be ${MAX_DRIVER_LEN} characters or fewer.`);
    }

    const db = serverBackend();
    const member = await requireMember(db, id, user.id);
    if (member.status === "reached") {
      throw new HttpError(409, "already_reached", "You've already checked in as home.");
    }

    const cab = {
      plate,
      ...(driverName ? { driverName } : {}),
      at: new Date().toISOString(),
    };
    const nextStatus = member.status === "out" ? "on_the_way" : member.status;
    const { error: updateErr } = await db
      .from("members")
      .update({ cab, status: nextStatus })
      .eq("group_id", id)
      .eq("user_id", user.id)
      .neq("status", "reached");
    if (updateErr) throw new HttpError(500, "db_error", updateErr.message);

    const profile = await getProfile(db, user.id);
    const share = await createShare(db, id, user.id);
    const sharePath = share ? `/s/${share.token}` : null;
    const shareLink = sharePath ? appUrl(sharePath) : null;
    const name = member.name || profile?.name || "Your friend";

    const smsBody = [
      `${name} is in a cab: ${plate}${driverName ? `, driver ${driverName}` : ""}.`,
      shareLink ? `Live status until they reach home: ${shareLink}` : null,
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

    // Respect emergency SMS consent; never expose consent state in the group feed or response.
    if (profile?.consent_emergency) {
      messages.push({ to: profile.emergency_phone ?? null, who: "their emergency contact", body: smsBody });
    }

    const results = await Promise.all(messages.map(async (sms) => ({ ...sms, ...(await sendSms(sms.to, sms.body)) })));
    const sentResults = results.filter((r) => r.ok);
    const sids = sentResults.map((r) => r.sid).filter((sid): sid is string => Boolean(sid));
    const failed = results.filter((r) => r.error);
    const attempted = results.filter((r) => !r.skipped).length;

    const cabSummary = `${plate}${driverName ? `, driver ${driverName}` : ""}`;
    const event = { group_id: id, member_id: user.id };
    await logEvent(db, [
      { ...event, type: "cab", detail: `${cabSummary} · ${smsDetail(sentResults.length, attempted, sids)}` },
      ...failed.map((r) => ({ ...event, type: "sms_failed", detail: `to ${r.who}: ${r.error}` })),
    ]);

    return Response.json({
      ok: true,
      cab,
      sharePath,
      shareExpiresAt: share?.expiresAt ?? null,
      sent: sentResults.length,
      failed: failed.length,
      sids,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
