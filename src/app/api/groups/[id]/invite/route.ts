// GET /api/groups/[id]/invite → { token, link }   (my link; 403 if I may not invite — SPEC §8.6)
import type { NextRequest } from "next/server";
import { serverBackend } from "@/lib/backend.server";
import { ensureInvite, errorResponse, getGroup, HttpError, inviteBlockedReason, requireMember, requireUser } from "@/lib/groups.server";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const db = serverBackend();
    const group = await getGroup(db, id);
    const member = await requireMember(db, id, user.id);
    const blocked = inviteBlockedReason(group, member);
    if (blocked) throw new HttpError(403, "cannot_invite", blocked);

    const token = await ensureInvite(db, group, member);
    const origin = process.env.APP_URL?.replace(/\/$/, "") || req.nextUrl.origin;
    return Response.json({ token, link: `${origin}/join/${token}` });
  } catch (e) {
    return errorResponse(e);
  }
}
