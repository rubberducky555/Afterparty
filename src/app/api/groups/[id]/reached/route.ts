// POST /api/groups/[id]/reached → { status, reachedAt }   (SPEC §7, §8.4)
// I'm home: stop the escalation, stop sharing my location link, log the event.
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, requireMember, requireUser } from "@/lib/groups.server";
import { logEvent } from "@/lib/night.server";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const db = serverBackend();
    const member = await requireMember(db, id, user.id);

    // Conditional, so a double tap keeps the first time and logs one event.
    // Also clear any stored live location so sharing truly stops on check-in.
    const reachedAt = new Date().toISOString();
    const { data, error } = await db
      .from("members")
      .update({
        status: "reached",
        reached_at: reachedAt,
        escalation_step: 0,
        next_action_at: null,
        last_lat: null,
        last_lng: null,
        last_location_at: null,
      })
      .eq("group_id", id)
      .eq("user_id", user.id)
      .neq("status", "reached")
      .select("user_id");
    if (error) throw new HttpError(500, "db_error", error.message);
    const changed = !!data && data.length > 0;
    if (changed) await logEvent(db, { group_id: id, type: "reached", member_id: user.id });

    // Every time, so tapping again retries it if it failed.
    const { error: shareErr } = await db.from("shares").update({ active: false }).eq("group_id", id).eq("user_id", user.id);
    if (shareErr) throw new HttpError(500, "db_error", shareErr.message);

    return Response.json({ status: "reached", reachedAt: changed ? reachedAt : (member.reached_at ?? reachedAt) });
  } catch (e) {
    return errorResponse(e);
  }
}
