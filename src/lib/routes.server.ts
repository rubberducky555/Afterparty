// Server-side route calculation (Amazon Location Routes v2 with labelled fallback estimate)
// and group plan computation (leave-by, deadline, buddy pairing, women's-coach hint).
import "server-only";
import {
  CalculateRoutesCommand,
  GeoRoutesClient,
  type RouteLeg as AwsRouteLeg,
} from "@aws-sdk/client-geo-routes";
import metroData from "../../data/metro_last_trains.json";
import type { MemberRow } from "./backend";
import type { serverBackend } from "./backend.server";
import { HttpError } from "./groups.server";
import { loadPairingConfig, type PairingConfig } from "./pairingConfig";
import {
  applyWomenCoachHint,
  computeLeaveBy,
  estimateFallbackRoute,
  nearestStation,
  pairBuddies,
  type ComputedRoute,
  type MetroStation,
  type PairingMember,
} from "./plan";
import { getProfile } from "./profiles.server";
import type { LatLng, RouteLeg } from "./types";

type Db = ReturnType<typeof serverBackend>;

const STATIONS = metroData.stations as MetroStation[];
const DEFAULT_GEO_REGION = "ap-southeast-2";
const ROUTE_TIMEOUT_MS = 4000;

let geoClient: GeoRoutesClient | undefined;

function getGeoClient(): GeoRoutesClient {
  if (!geoClient) {
    const region = process.env.AWS_GEO_REGION?.trim() || DEFAULT_GEO_REGION;
    geoClient = new GeoRoutesClient({ region });
  }
  return geoClient;
}

function mapAwsLeg(leg: AwsRouteLeg): RouteLeg | null {
  if (leg.Type === "Transit" && leg.TransitLegDetails) {
    const details = leg.TransitLegDetails;
    const sec = details.Summary?.Overview?.Duration ?? 0;
    const from = details.Departure?.Place?.Name ?? "Station";
    const to = details.Arrival?.Place?.Name ?? "Station";
    const departAt = details.Departure?.Time;
    return {
      mode: "metro",
      from,
      to,
      durationMin: Math.max(1, Math.round(sec / 60)),
      ...(departAt ? { departAt } : {}),
    };
  }
  if (leg.Type === "Pedestrian" && leg.PedestrianLegDetails) {
    const sec = leg.PedestrianLegDetails.Summary?.Overview?.Duration ?? 0;
    return {
      mode: "walk",
      from: "Walk",
      to: "Stop",
      durationMin: Math.max(1, Math.round(sec / 60)),
    };
  }
  if (leg.Type === "Vehicle" && leg.VehicleLegDetails) {
    const sec = leg.VehicleLegDetails.Summary?.Overview?.Duration ?? 0;
    return {
      mode: "cab",
      from: "Venue",
      to: "Home",
      durationMin: Math.max(1, Math.round(sec / 60)),
    };
  }
  return null;
}

/**
 * Try Amazon Location Routes v2 (Transit first, then Car) for Delhi.
 * Returns null if permissions block Location or no route is returned.
 */
async function tryLocationRoute(
  venue: LatLng,
  home: LatLng,
  departureTimeIso: string,
): Promise<ComputedRoute | null> {
  const client = getGeoClient();
  const origin: [number, number] = [venue.lng, venue.lat];
  const destination: [number, number] = [home.lng, home.lat];

  // Try Transit first (Delhi Metro / buses).
  try {
    const out = await client.send(
      new CalculateRoutesCommand({
        Origin: origin,
        Destination: destination,
        TravelMode: "Transit",
        DepartureTime: departureTimeIso,
      }),
      { abortSignal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) },
    );
    const route = out.Routes?.[0];
    if (route?.Legs?.length) {
      const legs = route.Legs.map(mapAwsLeg).filter((l): l is RouteLeg => l !== null);
      const hasTransit = legs.some((l) => l.mode === "metro");
      const totalMin = legs.reduce((sum, l) => sum + l.durationMin, 0);
      if (hasTransit && totalMin > 0) {
        const venueNear = nearestStation(venue, STATIONS);
        const homeNear = nearestStation(home, STATIONS);
        return {
          mode: "metro",
          source: "location",
          legs,
          durationMin: totalMin,
          nearestVenueStation: venueNear?.station.name,
          nearestHomeStation: homeNear?.station.name,
          notes: ["Live transit route from Amazon Location"],
        };
      }
    }
  } catch (e) {
    console.warn("Amazon Location Transit route failed:", (e as Error).name);
  }

  // Try Car (cab estimate).
  try {
    const out = await client.send(
      new CalculateRoutesCommand({
        Origin: origin,
        Destination: destination,
        TravelMode: "Car",
        DepartureTime: departureTimeIso,
      }),
      { abortSignal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) },
    );
    const route = out.Routes?.[0];
    const sec = route?.Summary?.Duration;
    if (sec && sec > 0) {
      const totalMin = Math.max(1, Math.round(sec / 60));
      const venueNear = nearestStation(venue, STATIONS);
      const homeNear = nearestStation(home, STATIONS);
      return {
        mode: "cab",
        source: "location",
        legs: [{ mode: "cab", from: "Venue", to: "Home", durationMin: totalMin }],
        durationMin: totalMin,
        nearestVenueStation: venueNear?.station.name,
        nearestHomeStation: homeNear?.station.name,
        notes: ["Road route from Amazon Location"],
      };
    }
  } catch (e) {
    console.warn("Amazon Location Car route failed:", (e as Error).name);
  }

  return null;
}

/** Resolve a route from Amazon Location Routes v2, falling back to a labelled Delhi estimate. */
export async function resolveRoute(
  venue: LatLng,
  home: LatLng,
  nightStartIso: string,
  targetHomeByIso: string,
  config: PairingConfig = loadPairingConfig(),
): Promise<ComputedRoute> {
  const live = await tryLocationRoute(venue, home, nightStartIso);
  if (live) return live;
  return estimateFallbackRoute(venue, home, targetHomeByIso, nightStartIso, STATIONS, config);
}

export type ComputedMemberSummary = {
  userId: string;
  name: string | null;
  mode: "metro" | "cab" | "car" | null;
  source: "location" | "estimate" | null;
  durationMin: number | null;
  leaveBy: string | null;
  expectedHome: string | null;
  deadline: string | null;
  buddyId: string | null;
};

/** Recompute routes, leave-by times, deadlines, and buddy pairings for one group. */
export async function computeGroupPlan(
  db: Db,
  groupId: string,
  options: { homeByIso?: string } = {},
): Promise<{
  source: "location" | "estimate" | "mixed";
  venueStation: string | null;
  members: ComputedMemberSummary[];
}> {
  const config = loadPairingConfig();

  const [groupRes, membersRes] = await Promise.all([
    db.from("groups").select("*").eq("id", groupId).maybeSingle(),
    db.from("members").select("*").eq("group_id", groupId).order("invite_depth").order("user_id"),
  ]);
  if (groupRes.error) throw new HttpError(500, "db_error", groupRes.error.message);
  if (membersRes.error) throw new HttpError(500, "db_error", membersRes.error.message);
  const group = groupRes.data;
  if (!group) throw new HttpError(404, "not_found", "Group not found.");
  if (group.venue_lat == null || group.venue_lng == null) {
    throw new HttpError(400, "missing_venue", "Group venue coordinates are missing.");
  }

  const venue: LatLng = { lat: Number(group.venue_lat), lng: Number(group.venue_lng) };
  const nightStartIso = group.night_start ? String(group.night_start) : new Date().toISOString();
  const targetHomeByIso =
    options.homeByIso ?? new Date(Date.parse(nightStartIso) + config.defaultEventDurationMin * 60_000).toISOString();
  const venueNear = nearestStation(venue, STATIONS);

  const members = (membersRes.data ?? []) as MemberRow[];
  const profiles = await Promise.all(members.map((m) => getProfile(db, m.user_id)));

  const routes = new Map<string, ComputedRoute>();
  const timings = new Map<string, { leaveBy: string; expectedHome: string; deadline: string }>();
  const pairingInputs: PairingMember[] = [];
  const sources = new Set<"location" | "estimate">();

  await Promise.all(
    members.map(async (m, i) => {
      const p = profiles[i];
      const safetyMode = Boolean(p?.safety_mode);
      if (p?.home_lat == null || p?.home_lng == null) return;

      const home: LatLng = { lat: Number(p.home_lat), lng: Number(p.home_lng) };
      const rawRoute = await resolveRoute(venue, home, nightStartIso, targetHomeByIso, config);
      sources.add(rawRoute.source);
      // Do NOT store `hint` inside shared `members.route` (RLS lets all members read `members`,
      // which would reveal who has safety_mode enabled). PlanTab computes the hint privately from own profile.
      const route = applyWomenCoachHint(rawRoute, false, config);
      routes.set(m.user_id, route);
      timings.set(
        m.user_id,
        computeLeaveBy(nightStartIso, route, { homeByIso: options.homeByIso, safetyMode, config }),
      );
      pairingInputs.push({
        userId: m.user_id,
        home,
        inviteDepth: m.invite_depth,
        invitedBy: m.invited_by,
        safetyMode,
        firstLeg: route.mode === "metro" ? route.nearestVenueStation : "cab",
      });
    }),
  );

  const buddies = pairBuddies(venue, pairingInputs, config);

  const summaries: ComputedMemberSummary[] = [];
  await Promise.all(
    members.map(async (m) => {
      const route = routes.get(m.user_id);
      const timing = timings.get(m.user_id);
      const buddyId = buddies.get(m.user_id) ?? m.buddy_id ?? null;

      if (route && timing) {
        const storedRoute = {
          mode: route.mode,
          legs: route.legs,
          durationMin: route.durationMin,
          source: route.source,
          ...(route.notes?.length ? { notes: route.notes } : {}),
        };
        const { error } = await db
          .from("members")
          .update({
            route: storedRoute,
            leave_by: timing.leaveBy,
            expected_home: timing.expectedHome,
            deadline: timing.deadline,
            buddy_id: buddyId,
          })
          .eq("group_id", groupId)
          .eq("user_id", m.user_id);
        if (error) throw new HttpError(500, "db_error", error.message);
      }

      summaries.push({
        userId: m.user_id,
        name: m.name,
        mode: route?.mode ?? null,
        source: route?.source ?? null,
        durationMin: route?.durationMin ?? null,
        leaveBy: timing?.leaveBy ?? m.leave_by,
        expectedHome: timing?.expectedHome ?? m.expected_home,
        deadline: timing?.deadline ?? m.deadline,
        buddyId,
      });
    }),
  );

  if (venueNear?.station.name) {
    const { error } = await db.from("groups").update({ venue_station: venueNear.station.name }).eq("id", groupId);
    if (error) console.warn("groups venue_station update failed:", error.message);
  }

  const source: "location" | "estimate" | "mixed" =
    sources.size === 2 ? "mixed" : sources.has("location") ? "location" : "estimate";

  return {
    source,
    venueStation: venueNear?.station.name ?? null,
    members: summaries,
  };
}
