// GET /api/dev/status → { demoMode, seats, groupId }: whether the running server sees DEMO_MODE=true, and if
// so the demo seats to choose from and the demo group's id.
import { DEMO_GROUP_ID, DEMO_SEATS, isDemoMode } from "@/lib/demo.server";

export const dynamic = "force-dynamic"; // read the variable at request time, never at build time

export function GET() {
  const demoMode = isDemoMode();
  return Response.json({ demoMode, seats: demoMode ? DEMO_SEATS : [], groupId: demoMode ? DEMO_GROUP_ID : null });
}
