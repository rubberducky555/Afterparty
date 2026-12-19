// POST /api/groups/[id]/share/revoke → { revoked }
// Immediately revokes all active emergency share links for the signed-in member in this group.
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, requireMember, requireUser } from "@/lib/groups.server";
import { revokeMemberShares } from "@/lib/shares.server";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const db = serverBackend();
    await requireMember(db, id, user.id);
    const revoked = await revokeMemberShares(db, id, user.id);
    return Response.json({ revoked });
  } catch (e) {
    return errorResponse(e);
  }
}
