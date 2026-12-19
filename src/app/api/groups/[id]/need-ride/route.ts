// POST /api/groups/[id]/need-ride  { note? } → { ok, sent, failed, sids }
// Logs a `need_ride` event visible on the Live feed and Rides tab, and SMSes car drivers with free seats.
import type { RideRow } from "@/lib/backend";
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, requireMember, requireUser } from "@/lib/groups.server";
import { logEvent } from "@/lib/night.server";
import { getProfile } from "@/lib/profiles.server";
import { appUrl, smsDetail } from "@/lib/shares.server";
import { sendSms } from "@/lib/twilio";

const MAX_NOTE_LEN = 100;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const raw = await req.text();
    let note = "";
    if (raw.trim()) {
      try {
        const body = JSON.parse(raw) as { note?: unknown };
        if (typeof body?.note === "string") note = body.note.trim().slice(0, MAX_NOTE_LEN);
      } catch {
        throw new HttpError(400, "bad_request", "Expected a JSON body.");
      }
    }

    const db = serverBackend();
    const member = await requireMember(db, id, user.id);
    if (member.status === "reached") {
      throw new HttpError(409, "already_reached", "You've already checked in as home.");
    }

    const { data: ridesData, error: ridesErr } = await db
      .from("rides")
      .select("type, driver_id, passenger_ids, seats")
      .eq("group_id", id)
      .eq("type", "car");
    if (ridesErr) throw new HttpError(500, "db_error", ridesErr.message);

    // Notify distinct drivers with at least one free seat (excluding the requester).
    const freeDriverIds = new Set<string>();
    for (const r of (ridesData ?? []) as Pick<RideRow, "type" | "driver_id" | "passenger_ids" | "seats">[]) {
      if (!r.driver_id || r.driver_id === user.id) continue;
      if ((r.passenger_ids ?? []).length < (r.seats ?? 3)) freeDriverIds.add(r.driver_id);
    }

    const name = member.name || "A friend";
    const ridesLink = appUrl(`/g/${id}?tab=rides`);
    const body = [
      `${name} needs a ride home${note ? ` (${note})` : ""}.`,
      ridesLink ? `See Rides: ${ridesLink}` : null,
    ]
      .filter(Boolean)
      .join(" ");

    const driverProfiles = await Promise.all([...freeDriverIds].map((uid) => getProfile(db, uid)));
    const results = await Promise.all(
      driverProfiles.map(async (p) => ({
        who: "a driver",
        ...(await sendSms(p?.phone ?? null, body)),
      })),
    );
    const sentResults = results.filter((r) => r.ok);
    const sids = sentResults.map((r) => r.sid).filter((sid): sid is string => Boolean(sid));
    const failed = results.filter((r) => r.error);
    const attempted = results.filter((r) => !r.skipped).length;

    const detailParts = [note, smsDetail(sentResults.length, attempted, sids)].filter(Boolean);
    const event = { group_id: id, member_id: user.id };
    await logEvent(db, [
      { ...event, type: "need_ride", detail: detailParts.join(" · ") },
      ...failed.map((r) => ({ ...event, type: "sms_failed", detail: `to ${r.who}: ${r.error}` })),
    ]);

    return Response.json({ ok: true, sent: sentResults.length, failed: failed.length, sids });
  } catch (e) {
    return errorResponse(e);
  }
}
