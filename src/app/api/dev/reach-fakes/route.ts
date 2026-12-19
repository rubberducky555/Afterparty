// POST /api/dev/reach-fakes → { reached }   (SPEC §7). Only when DEMO_MODE=true, demo group members only.
// Checks in all fake members, to test the all-home banner.
import { serverBackend } from "@/lib/backend.server";
import { DEMO_GROUP_ID, markFakesReached, requireDemoMode } from "@/lib/demo.server";
import { errorResponse, getMember, HttpError, requireUser } from "@/lib/groups.server";

export async function POST() {
  try {
    requireDemoMode();
    const user = await requireUser();
    const db = serverBackend();
    if (!(await getMember(db, DEMO_GROUP_ID, user.id)))
      throw new HttpError(403, "not_member", "Load the demo data first.");
    return Response.json({ reached: await markFakesReached(db) });
  } catch (e) {
    return errorResponse(e);
  }
}
