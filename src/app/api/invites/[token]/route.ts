// GET /api/invites/[token] → InviteInfo & { alreadyMember }   (signed-in users — SPEC §7)
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, getGroup, getMember, HttpError, requireUser } from "@/lib/groups.server";
import type { MemberRow } from "@/lib/backend";
import type { InviteInfo } from "@/lib/types";

export type InviteResponse = InviteInfo & { alreadyMember: boolean };

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const user = await requireUser();
    const { token } = await params;
    const db = serverBackend();

    const { data: invite, error } = await db.from("invites").select("*").eq("token", token).maybeSingle();
    if (error) throw new HttpError(500, "db_error", error.message);
    if (!invite?.group_id) throw new HttpError(404, "not_found", "This invite link doesn't exist.");
    if (!invite.active) throw new HttpError(410, "invite_inactive", "This invite link has been turned off. Ask for a new one.");

    const group = await getGroup(db, invite.group_id as string);
    const { data: rows, error: mErr } = await db
      .from("members")
      .select("user_id, name, invited_by, invite_depth")
      .eq("group_id", group.id)
      .order("invite_depth");
    if (mErr) throw new HttpError(500, "db_error", mErr.message);
    const members = (rows ?? []) as Pick<MemberRow, "user_id" | "name" | "invited_by" | "invite_depth">[];
    const byId = new Map(members.map((m) => [m.user_id, m]));

    const inviter = byId.get(invite.inviter_id as string);
    if (!inviter) throw new HttpError(410, "invite_inactive", "The person who sent this link has left the group.");
    const inviterName = inviter.name || "A member";
    const via = inviter.invited_by ? byId.get(inviter.invited_by) : undefined;

    return Response.json({
      token,
      groupId: group.id,
      groupName: group.name,
      inviterName,
      viaName: via ? `${inviterName} (friend of ${via.name || "a member"})` : undefined,
      members: members.map((m) => ({ userId: m.user_id, name: m.name ?? "" })),
      alreadyMember: !!(await getMember(db, group.id, user.id)),
    } satisfies InviteResponse);
  } catch (e) {
    return errorResponse(e);
  }
}
