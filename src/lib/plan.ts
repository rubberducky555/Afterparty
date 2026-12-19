// Pure route estimate, leave-by, buddy pairing, and women's-coach hint logic (SPEC §8.1, §8.2, §8.8).
// Browser, server, and Node `--test` safe: no DB, AWS, or `server-only` imports.
import { loadPairingConfig, type PairingConfig } from "./pairingConfig";
import type { LatLng, RouteLeg } from "./types";

export type MetroStation = {
  name: string;
  lines: string[];
  lat: number;
  lng: number;
  /** Typical last-train departure in HH:MM (IST). */
  lastTrainIst: string;
};

export type ComputedRoute = {
  mode: "metro" | "cab" | "car";
  legs: RouteLeg[];
  durationMin: number;
  source: "location" | "estimate";
  notes?: string[];
  nearestVenueStation?: string;
  nearestHomeStation?: string;
};

export type PairingMember = {
  userId: string;
  home: LatLng;
  inviteDepth: number;
  invitedBy?: string | null;
  safetyMode: boolean;
  /** Optional first-leg label (e.g. metro station name or "cab") to prefer shared departures. */
  firstLeg?: string;
  /** Optional car driver pairing override when ride assignments exist. */
  rideDriverId?: string | null;
};

export type ComputedTiming = {
  leaveBy: string;
  expectedHome: string;
  deadline: string;
};

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** Great-circle distance in km. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing from `origin` to `dest` in [0, 360) degrees. */
export function bearingDeg(origin: LatLng, dest: LatLng): number {
  const y = Math.sin(toRad(dest.lng - origin.lng)) * Math.cos(toRad(dest.lat));
  const x =
    Math.cos(toRad(origin.lat)) * Math.sin(toRad(dest.lat)) -
    Math.sin(toRad(origin.lat)) * Math.cos(toRad(dest.lat)) * Math.cos(toRad(dest.lng - origin.lng));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Smallest angular difference between two bearings in [0, 180] degrees. */
export function bearingDiffDeg(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Return the nearest metro station and straight-line distance in km. */
export function nearestStation(point: LatLng, stations: MetroStation[]): { station: MetroStation; distKm: number } | null {
  if (stations.length === 0) return null;
  let best = stations[0];
  let bestDist = haversineKm(point, best);
  for (let i = 1; i < stations.length; i++) {
    const d = haversineKm(point, stations[i]);
    if (d < bestDist) {
      best = stations[i];
      bestDist = d;
    }
  }
  return { station: best, distKm: bestDist };
}

/** IST hour (0–23) for an ISO timestamp. */
function istHour(iso: string): number {
  const ms = Date.parse(iso) + 330 * 60_000;
  return new Date(ms).getUTCHours();
}

/** Resolve an HH:MM IST last-train time onto the evening of `nightStartIso`. */
export function lastTrainIso(nightStartIso: string, hhmm: string): string {
  const startMs = Date.parse(nightStartIso);
  const istStart = new Date(startMs + 330 * 60_000);
  const y = istStart.getUTCFullYear();
  const m = String(istStart.getUTCMonth() + 1).padStart(2, "0");
  const d = String(istStart.getUTCDate()).padStart(2, "0");
  const candidate = new Date(`${y}-${m}-${d}T${hhmm}:00+05:30`);
  // If the night starts after midnight (00:00–05:59 IST), shift to that morning? No — last train is past.
  return candidate.toISOString();
}

/**
 * Fallback route estimate using static Delhi Metro last-train data + Haversine speed model.
 * Always marked `source: "estimate"`.
 */
export function estimateFallbackRoute(
  venue: LatLng,
  home: LatLng,
  targetHomeByIso: string,
  nightStartIso: string,
  stations: MetroStation[],
  config: PairingConfig = loadPairingConfig(),
): ComputedRoute {
  const venueNear = nearestStation(venue, stations);
  const homeNear = nearestStation(home, stations);
  const canUseMetro =
    Boolean(venueNear && homeNear) &&
    venueNear!.station.name !== homeNear!.station.name &&
    venueNear!.distKm <= config.maxMetroWalkKm &&
    homeNear!.distKm <= config.maxMetroWalkKm;

  const cabDistanceKm = haversineKm(venue, home) * config.fallbackRoadFactor;
  const cabMin = Math.max(8, Math.round((cabDistanceKm / config.fallbackCabSpeedKmph) * 60));

  if (canUseMetro) {
    const vStation = venueNear!.station;
    const hStation = homeNear!.station;
    const walkToMin = Math.max(2, Math.round(((venueNear!.distKm * config.fallbackRoadFactor) / config.fallbackWalkSpeedKmph) * 60));
    const railKm = haversineKm(vStation, hStation) * 1.2;
    const railMin = Math.max(6, Math.round((railKm / config.fallbackMetroSpeedKmph) * 60) + config.fallbackMetroOverheadMin);
    const walkFromMin = Math.max(2, Math.round(((homeNear!.distKm * config.fallbackRoadFactor) / config.fallbackWalkSpeedKmph) * 60));
    const totalMetroMin = walkToMin + railMin + walkFromMin;

    const departCutoff = lastTrainIso(nightStartIso, vStation.lastTrainIst);
    const leaveBeforeLastTrain = Date.parse(departCutoff) - (walkToMin + config.leaveBySafetyBufferMin) * 60_000;
    const desiredLeave = Date.parse(targetHomeByIso) - totalMetroMin * 60_000;

    // Only recommend metro if leaving at nightStart or later can still catch the last train.
    if (Math.min(desiredLeave, leaveBeforeLastTrain) >= Date.parse(nightStartIso) - 30 * 60_000) {
      return {
        mode: "metro",
        source: "estimate",
        durationMin: totalMetroMin,
        nearestVenueStation: vStation.name,
        nearestHomeStation: hStation.name,
        legs: [
          { mode: "walk", from: "Venue", to: vStation.name, durationMin: walkToMin },
          { mode: "metro", from: vStation.name, to: hStation.name, departAt: departCutoff, durationMin: railMin },
          { mode: "walk", from: hStation.name, to: "Home", durationMin: walkFromMin },
        ],
        notes: ["Estimate from static Delhi Metro timings"],
      };
    }
  }

  const leaveEstimateIso = new Date(Date.parse(targetHomeByIso) - cabMin * 60_000).toISOString();
  const hr = istHour(leaveEstimateIso);
  const notes = ["Estimate based on straight-line Delhi distance"];
  if (hr >= 0 && hr < 2) notes.push("Surge likely (00:00–02:00 IST)");
  return {
    mode: "cab",
    source: "estimate",
    durationMin: cabMin,
    nearestVenueStation: venueNear?.station.name,
    nearestHomeStation: homeNear?.station.name,
    legs: [{ mode: "cab", from: "Venue", to: "Home", durationMin: cabMin }],
    notes,
  };
}

/**
 * Compute `leaveBy`, `expectedHome`, and `deadline` backwards from event end (`homeByIso`)
 * or `nightStartIso + defaultEventDurationMin`, incorporating route time and safety buffers.
 * For metro routes with a last train (`departAt`), leave early enough to catch the last train.
 */
export function computeLeaveBy(
  nightStartIso: string,
  route: ComputedRoute,
  options: { homeByIso?: string; safetyMode: boolean; config?: PairingConfig },
): ComputedTiming {
  const config = options.config ?? loadPairingConfig();
  const targetHomeMs = options.homeByIso
    ? Date.parse(options.homeByIso)
    : Date.parse(nightStartIso) + config.defaultEventDurationMin * 60_000;

  let leaveByMs = targetHomeMs - (route.durationMin + config.leaveBySafetyBufferMin) * 60_000;

  // If the route has a metro leg with a last-train departure time, respect it (minus walk + buffer).
  const metroLeg = route.legs.find((l) => l.mode === "metro" && l.departAt);
  if (route.mode === "metro" && metroLeg?.departAt) {
    const metroIdx = route.legs.indexOf(metroLeg);
    const preMetroMin = route.legs.slice(0, metroIdx).reduce((sum, l) => sum + l.durationMin, 0);
    const catchTrainMs = Date.parse(metroLeg.departAt) - (preMetroMin + config.leaveBySafetyBufferMin) * 60_000;
    if (Number.isFinite(catchTrainMs) && catchTrainMs < leaveByMs) {
      leaveByMs = catchTrainMs;
    }
  }

  const expectedHomeMs = leaveByMs + route.durationMin * 60_000;
  const deadlineBufferMin = options.safetyMode ? config.deadlineBufferSafetyMin : config.deadlineBufferMin;
  const deadlineMs = expectedHomeMs + deadlineBufferMin * 60_000;

  return {
    leaveBy: new Date(leaveByMs).toISOString(),
    expectedHome: new Date(expectedHomeMs).toISOString(),
    deadline: new Date(deadlineMs).toISOString(),
  };
}

/** Attach the Delhi Metro women's-coach hint ONLY when route uses metro AND safetyMode is enabled. */
export function applyWomenCoachHint(
  route: ComputedRoute,
  safetyMode: boolean,
  config: PairingConfig = loadPairingConfig(),
): ComputedRoute {
  if (!safetyMode || !config.safetyMode.womenCoachHint || route.mode !== "metro") {
    return {
      ...route,
      legs: route.legs.map((leg) => {
        const clean: RouteLeg = {
          mode: leg.mode,
          from: leg.from,
          to: leg.to,
          durationMin: leg.durationMin,
          ...(leg.departAt ? { departAt: leg.departAt } : {}),
        };
        return clean;
      }),
    };
  }
  return {
    ...route,
    legs: route.legs.map((leg) =>
      leg.mode === "metro" ? { ...leg, hint: config.womenCoachHintText } : { ...leg },
    ),
  };
}

/** True if two members are allowed to be paired as buddies under `config`. */
export function canPairMembers(a: PairingMember, b: PairingMember, config: PairingConfig): boolean {
  if (a.userId === b.userId) return false;
  if (config.safetyMode.forbidDepth2UnlessInviter) {
    if (a.safetyMode && b.inviteDepth >= 2 && a.invitedBy !== b.userId && b.invitedBy !== a.userId) return false;
    if (b.safetyMode && a.inviteDepth >= 2 && b.invitedBy !== a.userId && a.invitedBy !== b.userId) return false;
  }
  return true;
}

/**
 * Pair buddies around `venue`: same area / bearing first, respecting safety-mode rules.
 * Returns a map `userId -> buddyUserId`. Privacy: never leaks `safetyMode`.
 */
export function pairBuddies(
  venue: LatLng,
  members: PairingMember[],
  config: PairingConfig = loadPairingConfig(),
): Map<string, string> {
  const result = new Map<string, string>();
  if (members.length < 2) return result;

  const byId = new Map(members.map((m) => [m.userId, m]));
  const bearings = new Map(members.map((m) => [m.userId, bearingDeg(venue, m.home)]));
  const used = new Set<string>();

  // 1. Honor explicit car driver pairings if present and allowed.
  for (const m of members) {
    if (m.rideDriverId && byId.has(m.rideDriverId) && canPairMembers(m, byId.get(m.rideDriverId)!, config)) {
      if (!used.has(m.userId) && !used.has(m.rideDriverId)) {
        result.set(m.userId, m.rideDriverId);
        result.set(m.rideDriverId, m.userId);
        used.add(m.userId);
        used.add(m.rideDriverId);
      }
    }
  }

  // 2. Pair depth-2 members with their own inviter first when allowed and preferred.
  if (config.safetyMode.preferInviterForDepth2) {
    for (const m of members) {
      if (used.has(m.userId) || m.inviteDepth < 2 || !m.invitedBy) continue;
      const inviter = byId.get(m.invitedBy);
      if (!inviter || used.has(inviter.userId)) continue;
      if (canPairMembers(m, inviter, config)) {
        result.set(m.userId, inviter.userId);
        result.set(inviter.userId, m.userId);
        used.add(m.userId);
        used.add(inviter.userId);
      }
    }
  }

  // 3. Score remaining compatible pairs: same area (small bearing diff + shared first leg) first.
  const remaining = members.filter((m) => !used.has(m.userId));
  remaining.sort((a, b) => bearings.get(a.userId)! - bearings.get(b.userId)!);

  type Edge = { a: PairingMember; b: PairingMember; score: number };
  const edges: Edge[] = [];
  for (let i = 0; i < remaining.length; i++) {
    for (let j = i + 1; j < remaining.length; j++) {
      const a = remaining[i];
      const b = remaining[j];
      if (!canPairMembers(a, b, config)) continue;
      const diff = bearingDiffDeg(bearings.get(a.userId)!, bearings.get(b.userId)!);
      const sameAngle = diff <= config.maxBearingDiffDeg;
      const sharedLeg = Boolean(a.firstLeg && b.firstLeg && a.firstLeg === b.firstLeg);
      const sameAreaPenalty = sameAngle ? 0 : 1000;
      const sharedLegBonus = sharedLeg ? -120 : 0;
      const safetyPriority = a.safetyMode || b.safetyMode ? -50 : 0;
      const score = sameAreaPenalty + diff + sharedLegBonus + safetyPriority;
      edges.push({ a, b, score });
    }
  }
  edges.sort((x, y) => x.score - y.score);

  for (const { a, b } of edges) {
    if (used.has(a.userId) || used.has(b.userId)) continue;
    result.set(a.userId, b.userId);
    result.set(b.userId, a.userId);
    used.add(a.userId);
    used.add(b.userId);
  }

  // 4. Handle any unpaired members (odd count or safety constraints): attach to the closest allowed buddy.
  if (!config.allowSoloFallback) {
    for (const m of members) {
      if (used.has(m.userId)) continue;
      let bestCandidate: PairingMember | null = null;
      let bestDiff = Infinity;
      for (const other of members) {
        if (other.userId === m.userId) continue;
        if (!canPairMembers(m, other, config)) continue;
        const diff = bearingDiffDeg(bearings.get(m.userId)!, bearings.get(other.userId)!);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestCandidate = other;
        }
      }
      if (bestCandidate) {
        result.set(m.userId, bestCandidate.userId);
        used.add(m.userId);
      }
    }
  }

  return result;
}
