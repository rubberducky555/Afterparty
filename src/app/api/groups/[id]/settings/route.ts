// PATCH /api/groups/[id]/settings  { allowMemberInvites } (creator only — SPEC §8.6)
// Turning member invites off deactivates every non-creator invite token. Turning them back on
// doesn't revive old links: members get a fresh link from /invite.
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, getGroup, HttpError, readJson, requireCreator, requireUser } from "@/lib/groups.server";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const body = await readJson<{ allowMemberInvites?: unknown }>(req);
    if (typeof body.allowMemberInvites !== "boolean")
      throw new HttpError(400, "bad_request", "allowMemberInvites must be true or false.");

    const db = serverBackend();
    const group = await getGroup(db, id);
    requireCreator(group, user.id);

    const { error } = await db.from("groups").update({ allow_member_invites: body.allowMemberInvites }).eq("id", id);
    if (error) throw new HttpError(500, "db_error", error.message);

    if (!body.allowMemberInvites) {
      const { error: invErr } = await db
        .from("invites")
        .update({ active: false })
        .eq("group_id", id)
        .neq("inviter_id", group.created_by);
      if (invErr) throw new HttpError(500, "db_error", invErr.message);
    }
    return Response.json({ allowMemberInvites: body.allowMemberInvites });
  } catch (e) {
    return errorResponse(e);
  }
}
