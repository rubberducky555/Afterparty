// POST /api/groups  { name, venue: Place, nightStart } → { groupId, inviteToken }   (SPEC §7)
// Creator becomes member depth 0 and gets their invite token.
import { serverBackend } from "@/lib/backend.server";
import type { GroupRow, MemberRow } from "@/lib/backend";
import { geohash, isLatLng } from "@/lib/geo";
import { displayName, ensureInvite, errorResponse, hasCompleteProfile, HttpError, readJson, requireUser } from "@/lib/groups.server";
import { nightDateIst } from "@/lib/time";
import type { Place } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson<{ name?: string; venue?: Place; nightStart?: string }>(req);

    const name = (body.name ?? "").trim().slice(0, 80);
    if (!name) throw new HttpError(400, "bad_request", "Give the group a name.");
    const venue = body.venue;
    if (!isLatLng(venue) || typeof venue.label !== "string" || !venue.label.trim())
      throw new HttpError(400, "bad_request", "Pick a venue from the search results.");
    const start = body.nightStart ? new Date(body.nightStart) : null;
    if (!start || Number.isNaN(start.getTime())) throw new HttpError(400, "bad_request", "Pick a date and time.");

    const db = serverBackend();
    if (!(await hasCompleteProfile(db, user.id)))
      throw new HttpError(409, "profile_required", "Finish your profile (name and home) first.");

    const { data: g, error } = await db
      .from("groups")
      .insert({
        name,
        venue_label: venue.label.trim().slice(0, 200),
        venue_lat: venue.lat,
        venue_lng: venue.lng,
        venue_area: geohash(venue, 6),
        night_start: start.toISOString(),
        night_date: nightDateIst(start.toISOString()),
        created_by: user.id,
      })
      .select("*")
      .single();
    if (error || !g) throw new HttpError(500, "db_error", error?.message ?? "Couldn't create the group.");
    const group = g as GroupRow;

    const member = {
      group_id: group.id,
      user_id: user.id,
      name: await displayName(db, user.id, user.name || user.email),
      invited_by: null,
      invite_depth: 0,
    };
    const { error: memberError } = await db.from("members").insert(member);
    if (memberError) {
      await db.from("groups").delete().eq("id", group.id); // don't leave an orphan group
      throw new HttpError(500, "db_error", memberError.message);
    }

    const inviteToken = await ensureInvite(db, group, member as MemberRow);
    return Response.json({ groupId: group.id, inviteToken }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
