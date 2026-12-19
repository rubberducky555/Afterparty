// POST /api/dev/seed → { groupId }   (SPEC §7, §10). Only when DEMO_MODE=true.
// Creates or resets the demo group and adds the caller to it.
import { serverBackend } from "@/lib/backend.server";
import { isDemoMode, seedDemoGroup } from "@/lib/demo.server";
import { displayName, errorResponse, HttpError, requireUser } from "@/lib/groups.server";

export async function POST() {
  try {
    if (!isDemoMode()) throw new HttpError(404, "not_found", "Not found.");
    const user = await requireUser();
    const db = serverBackend();
    const name = await displayName(db, user.id, user.name || user.email);
    return Response.json({ groupId: await seedDemoGroup(db, { id: user.id, name }) });
  } catch (e) {
    return errorResponse(e);
  }
}
