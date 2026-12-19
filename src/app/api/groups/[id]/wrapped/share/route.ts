// POST /api/groups/[id]/wrapped/share → create a hashed, expiring Night Wrapped share link (/w/[token]).
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, requireMember, requireUser } from "@/lib/groups.server";
import { createShare, wrappedShareHours } from "@/lib/shares.server";
import { loadGroupWrapped } from "@/lib/wrapped.server";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const db = serverBackend();
    await requireMember(db, id, user.id);

    const { ready } = await loadGroupWrapped(db, id);
    if (!ready) {
      throw new HttpError(409, "not_ready", "Night Wrapped is available once everyone is home or the night has ended.");
    }

    const share = await createShare(db, id, user.id, wrappedShareHours(), "wrapped");
    if (!share) {
      throw new HttpError(500, "db_error", "Could not create a recap share link.");
    }

    return Response.json({
      ok: true,
      sharePath: `/w/${share.token}`,
      expiresAt: share.expiresAt,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
