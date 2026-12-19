// POST /api/dev/seed  { seat } → { groupId }   (SPEC §7, §10). Only when DEMO_MODE=true.
// Creates or resets the demo group and puts the caller in that seat.
import { serverBackend } from "@/lib/backend.server";
import { DEMO_SEATS, requireDemoMode, seedDemoGroup } from "@/lib/demo.server";
import { displayName, errorResponse, hasCompleteProfile, HttpError, readJson, requireUser } from "@/lib/groups.server";

export async function POST(req: Request) {
  try {
    requireDemoMode();
    const user = await requireUser();
    const seat = (await readJson<{ seat?: unknown } | null>(req))?.seat;
    if (typeof seat !== "string" || !DEMO_SEATS.some((s) => s.key === seat))
      throw new HttpError(400, "bad_request", "Pick a seat from the list.");

    const db = serverBackend();
    if (!(await hasCompleteProfile(db, user.id)))
      throw new HttpError(409, "profile_required", "Finish your profile (name and home) first.");
    const name = await displayName(db, user.id, user.name || user.email);
    return Response.json({ groupId: await seedDemoGroup(db, { id: user.id, name }, seat) });
  } catch (e) {
    return errorResponse(e);
  }
}
