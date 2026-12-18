// GET /api/places?q= → { source, places: Place[] }   (SPEC §7, Plan module)
// Amazon Location (Places v2, Sydney) with the environment's IAM role via the SDK's default
// credentials (add-IAM-roles.md). In the default "scoped" permission mode Amplify denies Location
// at runtime, so this falls back to data/places_delhi.json until the environment is set to full.
import { GeoPlacesClient, SearchTextCommand } from "@aws-sdk/client-geo-places";
import type { NextRequest } from "next/server";
import fallbackPlaces from "../../../../data/places_delhi.json";
import { apiError, getUser } from "@/lib/auth";
import type { Place } from "@/lib/types";

export type PlacesResponse = { source: "location" | "fallback"; places: Place[] };

const DELHI: [number, number] = [77.209, 28.6139]; // [lng, lat]
const LOCATION_TIMEOUT_MS = 3000;
const MAX_RESULTS = 8;

let geo: GeoPlacesClient | undefined;

async function searchLocation(q: string): Promise<Place[]> {
  geo ??= new GeoPlacesClient({ region: "ap-southeast-2" });
  const out = await geo.send(
    new SearchTextCommand({
      QueryText: q,
      BiasPosition: DELHI,
      Filter: { IncludeCountries: ["IND"] },
      MaxResults: MAX_RESULTS,
      Language: "en",
      IntendedUse: "Storage", // we save the picked home's coordinates
    }),
    { abortSignal: AbortSignal.timeout(LOCATION_TIMEOUT_MS) },
  );
  return (out.ResultItems ?? [])
    .filter((r) => r.Position && r.Position.length >= 2)
    .map((r) => ({
      label: r.Address?.Label ?? r.Title ?? q,
      lng: r.Position![0],
      lat: r.Position![1],
    }));
}

function searchFallback(q: string): Place[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return fallbackPlaces
    .filter((p) => words.every((w) => p.label.toLowerCase().includes(w)))
    .slice(0, MAX_RESULTS)
    .map(({ label, lat, lng }) => ({ label, lat, lng }));
}

export async function GET(req: NextRequest) {
  const user = await getUser();
  if (!user) return apiError(401, "unauthenticated", "Sign in first.");

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return Response.json({ source: "fallback", places: [] } satisfies PlacesResponse);

  try {
    const places = await searchLocation(q);
    if (places.length > 0) return Response.json({ source: "location", places } satisfies PlacesResponse);
  } catch (e) {
    console.warn("Amazon Location search failed, using fallback:", (e as Error).name, (e as Error).message);
  }
  return Response.json({ source: "fallback", places: searchFallback(q) } satisfies PlacesResponse);
}
