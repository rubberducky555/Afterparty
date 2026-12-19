// GET /api/dev/status → { demoMode }: whether the running server sees DEMO_MODE=true.
import { isDemoMode } from "@/lib/demo.server";

export const dynamic = "force-dynamic"; // read the variable at request time, never at build time

export function GET() {
  return Response.json({ demoMode: isDemoMode() });
}
