// POST /api/groups/[id]/tick (SPEC §7, §8.4): runs one group; the Live tab calls it as a fallback.
import { serverBackend } from "@/lib/backend.server";
import { runTick } from "@/lib/escalation";
import { errorResponse, requireMember, requireUser } from "@/lib/groups.server";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await requireMember(serverBackend(), id, user.id);
    return Response.json(await runTick(id));
  } catch (e) {
    return errorResponse(e);
  }
}
