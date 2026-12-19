// POST /api/planner/preview — Phase 1 form planner (no AI).
// Reuses existing route resolution, leave-by computation, and buddy pairing rules to generate:
// - per-member leave-by times & routes (signed-in user's real home + clearly labelled sample Delhi areas)
// - buddy pairs (respecting safety-mode rules)
// - shared cab-pool and metro ride suggestions
import fallbackPlaces from "../../../../../data/places_delhi.json";
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, readJson, requireUser } from "@/lib/groups.server";
import { parseCoords } from "@/lib/location";
import { loadPairingConfig } from "@/lib/pairingConfig";
import {
  applyWomenCoachHint,
  bearingDeg,
  computeLeaveBy,
  pairBuddies,
  type ComputedRoute,
  type PairingMember,
} from "@/lib/plan";
import { getProfile } from "@/lib/profiles.server";
import { resolveRoute } from "@/lib/routes.server";
import type { LatLng } from "@/lib/types";

const MAX_GROUP_SIZE = 12;
const MIN_GROUP_SIZE = 2;
const CAB_POOL_SIZE = 4;

type AreaPlace = { label: string; lat: number; lng: number; kind?: string };

const SAMPLE_AREAS: AreaPlace[] = (fallbackPlaces as AreaPlace[]).filter((p) => p.kind === "area");

function directionLabel(bearing: number): string {
  if (bearing >= 337.5 || bearing < 22.5) return "North Delhi";
  if (bearing < 67.5) return "North-East Delhi";
  if (bearing < 112.5) return "East Delhi / Noida";
  if (bearing < 157.5) return "South-East Delhi";
  if (bearing < 202.5) return "South Delhi";
  if (bearing < 247.5) return "South-West / Gurugram";
  if (bearing < 292.5) return "West Delhi / Dwarka";
  return "North-West / Rohini";
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson<{
      venue?: unknown;
      nightStart?: unknown;
      homeBy?: unknown;
      groupSize?: unknown;
      safetyMode?: unknown;
    } | null>(req);

    const venueCoords = parseCoords(body?.venue);
    const rawLabel = (body?.venue as { label?: unknown } | undefined)?.label;
    const venueLabel = typeof rawLabel === "string" ? rawLabel.trim() : "";
    if (!venueCoords || !venueLabel) {
      throw new HttpError(400, "bad_request", "Pick a venue from the search results.");
    }

    const nightStartRaw = typeof body?.nightStart === "string" ? body.nightStart : "";
    if (!nightStartRaw || !Number.isFinite(Date.parse(nightStartRaw))) {
      throw new HttpError(400, "bad_request", "Choose a valid night start date and time.");
    }
    const nightStartIso = new Date(nightStartRaw).toISOString();

    const homeByRaw = typeof body?.homeBy === "string" && body.homeBy.trim() ? body.homeBy : undefined;
    let homeByIso: string | undefined;
    if (homeByRaw) {
      if (!Number.isFinite(Date.parse(homeByRaw))) {
        throw new HttpError(400, "bad_request", "homeBy must be a valid date and time.");
      }
      homeByIso = new Date(homeByRaw).toISOString();
    }

    const groupSize = Number(body?.groupSize);
    if (!Number.isInteger(groupSize) || groupSize < MIN_GROUP_SIZE || groupSize > MAX_GROUP_SIZE) {
      throw new HttpError(400, "bad_request", `Group size must be between ${MIN_GROUP_SIZE} and ${MAX_GROUP_SIZE}.`);
    }

    const safetyMode = Boolean(body?.safetyMode);
    const config = loadPairingConfig();
    const targetHomeByIso =
      homeByIso ?? new Date(Date.parse(nightStartIso) + config.defaultEventDurationMin * 60_000).toISOString();

    const db = serverBackend();
    const profile = await getProfile(db, user.id);

    // Member #1 uses the signed-in user's real saved home (or a clearly labelled sample area if unset).
    const hasRealHome = profile?.home_lat != null && profile?.home_lng != null;
    const plannedHomes: { id: string; label: string; homeLabel: string; home: LatLng; sample: boolean }[] = [
      {
        id: "you",
        label: profile?.name?.trim() || "You",
        homeLabel: hasRealHome ? (profile?.home_label || "Saved home") : (SAMPLE_AREAS[0]?.label ?? "Dwarka"),
        home: hasRealHome
          ? { lat: Number(profile!.home_lat), lng: Number(profile!.home_lng) }
          : { lat: SAMPLE_AREAS[0].lat, lng: SAMPLE_AREAS[0].lng },
        sample: !hasRealHome,
      },
    ];

    for (let i = 1; i < groupSize; i++) {
      const area = SAMPLE_AREAS[(i + (hasRealHome ? 0 : 1)) % SAMPLE_AREAS.length];
      plannedHomes.push({
        id: `sample-${i}`,
        label: `Friend ${i}`,
        homeLabel: area.label,
        home: { lat: area.lat, lng: area.lng },
        sample: true,
      });
    }

    const venue: LatLng = venueCoords;
    const sources = new Set<"location" | "estimate">();
    const routes = new Map<string, ComputedRoute>();
    const timings = new Map<string, { leaveBy: string; expectedHome: string; deadline: string }>();
    const pairingInputs: PairingMember[] = [];

    await Promise.all(
      plannedHomes.map(async (entry) => {
        const rawRoute = await resolveRoute(venue, entry.home, nightStartIso, targetHomeByIso, config);
        sources.add(rawRoute.source);
        const route = applyWomenCoachHint(rawRoute, safetyMode, config);
        routes.set(entry.id, route);
        timings.set(
          entry.id,
          computeLeaveBy(nightStartIso, route, { homeByIso, safetyMode, config }),
        );
        pairingInputs.push({
          userId: entry.id,
          home: entry.home,
          inviteDepth: entry.id === "you" ? 0 : 1,
          safetyMode,
          firstLeg: route.mode === "metro" ? route.nearestVenueStation : "cab",
        });
      }),
    );

    const buddiesMap = pairBuddies(venue, pairingInputs, config);
    const labelById = new Map(plannedHomes.map((p) => [p.id, p.label]));

    const members = plannedHomes.map((entry) => {
      const route = routes.get(entry.id)!;
      const timing = timings.get(entry.id)!;
      const buddyId = buddiesMap.get(entry.id) ?? null;
      return {
        id: entry.id,
        label: entry.label,
        homeLabel: entry.homeLabel,
        sample: entry.sample,
        mode: route.mode,
        source: route.source,
        durationMin: route.durationMin,
        nearestVenueStation: route.nearestVenueStation ?? null,
        leaveBy: timing.leaveBy,
        expectedHome: timing.expectedHome,
        deadline: timing.deadline,
        buddyId,
        buddyLabel: buddyId ? (labelById.get(buddyId) ?? null) : null,
        womenCoachHint: route.legs.find((l) => l.hint)?.hint ?? null,
        notes: route.notes ?? [],
      };
    });

    // Build buddy pair groups (pairs / trios, deduplicated).
    const buddyPairs: { members: string[] }[] = [];
    const grouped = new Set<string>();
    for (const m of members) {
      if (grouped.has(m.id) || !m.buddyId) continue;
      const trio = members.filter((x) => x.buddyId === m.id && x.id !== m.buddyId);
      const groupLabels = [m.label, m.buddyLabel!, ...trio.map((t) => t.label)].filter(Boolean);
      buddyPairs.push({ members: groupLabels });
      grouped.add(m.id);
      grouped.add(m.buddyId);
      trio.forEach((t) => grouped.add(t.id));
    }

    // Build ride suggestions: group cab riders by direction into pools of up to CAB_POOL_SIZE,
    // and collect metro riders by nearest venue station.
    const cabRiders = members
      .filter((m) => m.mode === "cab")
      .map((m) => {
        const entry = plannedHomes.find((p) => p.id === m.id)!;
        const b = bearingDeg(venue, entry.home);
        return { ...m, bearing: b, direction: directionLabel(b) };
      })
      .sort((a, b) => a.bearing - b.bearing);

    const rideSuggestions: {
      kind: "cab_pool" | "metro_group";
      title: string;
      riders: string[];
      earliestLeaveBy: string;
      note: string;
    }[] = [];

    for (let i = 0; i < cabRiders.length; i += CAB_POOL_SIZE) {
      const batch = cabRiders.slice(i, i + CAB_POOL_SIZE);
      const earliest = batch.reduce((min, r) => (Date.parse(r.leaveBy) < Date.parse(min) ? r.leaveBy : min), batch[0].leaveBy);
      rideSuggestions.push({
        kind: "cab_pool",
        title: `Shared cab · ${batch[0].direction}`,
        riders: batch.map((r) => r.label),
        earliestLeaveBy: earliest,
        note: `${batch.length} seat${batch.length === 1 ? "" : "s"} · split fare after creating group`,
      });
    }

    const metroByStation = new Map<string, typeof members>();
    for (const m of members.filter((x) => x.mode === "metro")) {
      const key = m.nearestVenueStation || "Nearest metro";
      metroByStation.set(key, [...(metroByStation.get(key) ?? []), m]);
    }
    for (const [station, riders] of metroByStation.entries()) {
      const earliest = riders.reduce((min, r) => (Date.parse(r.leaveBy) < Date.parse(min) ? r.leaveBy : min), riders[0].leaveBy);
      rideSuggestions.push({
        kind: "metro_group",
        title: `Metro from ${station}`,
        riders: riders.map((r) => r.label),
        earliestLeaveBy: earliest,
        note: safetyMode ? config.womenCoachHintText : "Leave together to catch the last train",
      });
    }

    const source: "location" | "estimate" | "mixed" =
      sources.size === 2 ? "mixed" : sources.has("location") ? "location" : "estimate";

    return Response.json({
      source,
      venue: { label: venueLabel, lat: venueCoords.lat, lng: venueCoords.lng },
      nightStart: nightStartIso,
      homeBy: homeByIso ?? null,
      groupSize,
      safetyMode,
      sampleHomesUsed: members.filter((m) => m.sample).length,
      members,
      buddyPairs,
      rideSuggestions,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
