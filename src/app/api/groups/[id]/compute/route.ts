// POST /api/groups/[id]/compute  { homeBy? } → { source, venueStation, members }
// Recomputes route, leave-by, deadline, and buddy pairing using Amazon Location Routes v2
// (with labelled static Delhi Metro + Haversine fallback when unavailable).
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, requireMember, requireUser } from "@/lib/groups.server";
import { computeGroupPlan } from "@/lib/routes.server";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const raw = await req.text();
    let homeByIso: string | undefined;
    if (raw.trim()) {
      let body: { homeBy?: unknown };
      try {
        body = JSON.parse(raw) as { homeBy?: unknown };
      } catch {
        throw new HttpError(400, "bad_request", "Expected a JSON body.");
      }
      if (body.homeBy !== undefined && body.homeBy !== null && body.homeBy !== "") {
        if (typeof body.homeBy !== "string" || !Number.isFinite(Date.parse(body.homeBy))) {
          throw new HttpError(400, "bad_request", "homeBy must be a valid ISO timestamp.");
        }
        homeByIso = new Date(body.homeBy).toISOString();
      }
    }

    const db = serverBackend();
    await requireMember(db, id, user.id);
    const result = await computeGroupPlan(db, id, { homeByIso });
    return Response.json(result);
  } catch (e) {
    return errorResponse(e);
  }
}
