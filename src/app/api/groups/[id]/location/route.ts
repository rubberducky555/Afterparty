// POST /api/groups/[id]/location  { lat, lng } → { ok, at }
// DELETE /api/groups/[id]/location → { ok }
// Stores ONLY the latest point + timestamp (no history), only while consent_location is on and not reached.
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, readJson, requireMember, requireUser } from "@/lib/groups.server";
import { parseCoords } from "@/lib/location";
import { getProfile } from "@/lib/profiles.server";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const coords = parseCoords(await readJson<unknown>(req));
    if (!coords) throw new HttpError(400, "bad_request", "Valid lat and lng numbers are required.");

    const db = serverBackend();
    const member = await requireMember(db, id, user.id);
    if (member.status === "reached") {
      throw new HttpError(409, "already_reached", "Location sharing stops once you've reached home.");
    }
    const profile = await getProfile(db, user.id);
    if (!profile?.consent_location) {
      throw new HttpError(403, "consent_required", "Turn on live location consent in your profile first.");
    }

    const at = new Date().toISOString();
    const { data, error } = await db
      .from("members")
      .update({
        last_lat: coords.lat,
        last_lng: coords.lng,
        last_location_at: at,
      })
      .eq("group_id", id)
      .eq("user_id", user.id)
      .neq("status", "reached")
      .select("user_id");
    if (error) throw new HttpError(500, "db_error", error.message);
    if (!data || data.length === 0) {
      throw new HttpError(409, "already_reached", "Location sharing stops once you've reached home.");
    }

    return Response.json({ ok: true, at });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const db = serverBackend();
    await requireMember(db, id, user.id);

    const { error } = await db
      .from("members")
      .update({
        last_lat: null,
        last_lng: null,
        last_location_at: null,
      })
      .eq("group_id", id)
      .eq("user_id", user.id);
    if (error) throw new HttpError(500, "db_error", error.message);

    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
