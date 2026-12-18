// POST /api/invites/[token]/join → { groupId }   (SPEC §7, §8.6)
// Sets invited_by and invite_depth = inviter's depth + 1 (max 2 hops).
import { serverBackend } from "@/lib/backend.server";
import {
  displayName,
  errorResponse,
  getGroup,
  getMember,
  hasCompleteProfile,
  HttpError,
  inviteBlockedReason,
  MAX_DEPTH,
  requireUser,
} from "@/lib/groups.server";

export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const user = await requireUser();
    const { token } = await params;
    const db = serverBackend();

    const { data: invite, error } = await db.from("invites").select("*").eq("token", token).maybeSingle();
    if (error) throw new HttpError(500, "db_error", error.message);
    if (!invite?.group_id) throw new HttpError(404, "not_found", "This invite link doesn't exist.");

    const group = await getGroup(db, invite.group_id as string);
    if (await getMember(db, group.id, user.id)) return Response.json({ groupId: group.id, alreadyMember: true });

    if (!invite.active) throw new HttpError(410, "invite_inactive", "This invite link has been turned off. Ask for a new one.");
    const inviter = await getMember(db, group.id, invite.inviter_id as string);
    if (!inviter) throw new HttpError(410, "invite_inactive", "The person who sent this link has left the group.");
    const blocked = inviteBlockedReason(group, inviter); // re-check: rules may have changed since the link was made
    if (blocked) throw new HttpError(403, "cannot_join", blocked);
    const depth = inviter.invite_depth + 1;
    if (depth > MAX_DEPTH) throw new HttpError(403, "cannot_join", "Invites only go two friends deep.");

    if (!(await hasCompleteProfile(db, user.id)))
      throw new HttpError(409, "profile_required", "Finish your profile (name and home) first.");

    const { error: insErr } = await db.from("members").insert({
      group_id: group.id,
      user_id: user.id,
      name: await displayName(db, user.id, user.name || user.email),
      invited_by: inviter.user_id,
      invite_depth: depth,
    });
    // 23505 = joined twice at the same moment: already a member, fine.
    if (insErr && insErr.code !== "23505") throw new HttpError(500, "db_error", insErr.message);

    return Response.json({ groupId: group.id, alreadyMember: false }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
