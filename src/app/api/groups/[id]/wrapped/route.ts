// GET /api/groups/[id]/wrapped → privacy-safe Night Wrapped recap + caller's own opt-in flag.
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, requireMember, requireUser } from "@/lib/groups.server";
import { getProfile } from "@/lib/profiles.server";
import { loadGroupWrapped } from "@/lib/wrapped.server";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const db = serverBackend();
    await requireMember(db, id, user.id);

    const [result, profile] = await Promise.all([loadGroupWrapped(db, id), getProfile(db, user.id)]);

    return Response.json(
      {
        ready: result.ready,
        wrapped: result.wrapped,
        myOptIn: Boolean(profile?.wrapped_opt_in),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
