// DELETE /api/groups/[id]/members/[userId] (creator only) — removes the member and deactivates
// their invite links. People they invited stay in the group. (SPEC §7, §8.6)
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, getGroup, HttpError, requireCreator, requireUser } from "@/lib/groups.server";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; userId: string }> }) {
  try {
    const user = await requireUser();
    const { id, userId } = await params;
    const db = serverBackend();
    const group = await getGroup(db, id);
    requireCreator(group, user.id);
    if (userId === group.created_by) throw new HttpError(400, "bad_request", "The creator can't be removed.");

    const { data, error } = await db.from("members").delete().eq("group_id", id).eq("user_id", userId).select("user_id");
    if (error) throw new HttpError(500, "db_error", error.message);
    if (!data || data.length === 0) throw new HttpError(404, "not_found", "That person isn't in this group.");

    const { error: invErr } = await db.from("invites").update({ active: false }).eq("group_id", id).eq("inviter_id", userId);
    if (invErr) throw new HttpError(500, "db_error", invErr.message);

    return Response.json({ removed: userId });
  } catch (e) {
    return errorResponse(e);
  }
}
