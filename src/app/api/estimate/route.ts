// POST /api/estimate  { venue, nightStart?, homeBy?, homes: [{ id, lat, lng }] }
// Returns route & leave-by previews using Amazon Location Routes v2 or labelled Delhi estimates.
import { errorResponse, HttpError, readJson, requireUser } from "@/lib/groups.server";
import { parseCoords } from "@/lib/location";
import { loadPairingConfig } from "@/lib/pairingConfig";
import { computeLeaveBy } from "@/lib/plan";
import { resolveRoute } from "@/lib/routes.server";

export async function POST(req: Request) {
  try {
    await requireUser();
    const body = await readJson<{
      venue?: unknown;
      nightStart?: unknown;
      homeBy?: unknown;
      homes?: unknown;
    } | null>(req);

    const venue = parseCoords(body?.venue);
    if (!venue) throw new HttpError(400, "bad_request", "Valid venue lat/lng required.");

    const config = loadPairingConfig();
    const nightStartIso =
      typeof body?.nightStart === "string" && Number.isFinite(Date.parse(body.nightStart))
        ? new Date(body.nightStart).toISOString()
        : new Date().toISOString();
    const homeByIso =
      typeof body?.homeBy === "string" && Number.isFinite(Date.parse(body.homeBy))
        ? new Date(body.homeBy).toISOString()
        : undefined;
    const targetHomeByIso =
      homeByIso ?? new Date(Date.parse(nightStartIso) + config.defaultEventDurationMin * 60_000).toISOString();

    const rawHomes = Array.isArray(body?.homes) ? body.homes.slice(0, 20) : [];
    const estimates = await Promise.all(
      rawHomes.map(async (item) => {
        const coords = parseCoords(item);
        const id = typeof (item as { id?: unknown })?.id === "string" ? (item as { id: string }).id : "";
        if (!coords || !id) return null;
        const route = await resolveRoute(venue, coords, nightStartIso, targetHomeByIso, config);
        const timing = computeLeaveBy(nightStartIso, route, { homeByIso, safetyMode: false, config });
        return { id, route, ...timing };
      }),
    );

    return Response.json({ estimates: estimates.filter(Boolean) });
  } catch (e) {
    return errorResponse(e);
  }
}
