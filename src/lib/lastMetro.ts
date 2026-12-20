// Pure last-metro warning helper (browser, server, and Node `--test` safe).
// Uses static timings from `data/metro_last_trains.json` passed in by the caller — never invents times.
import { lastTrainIso, type MetroStation } from "./plan";
import type { RouteLeg } from "./types";

const DEFAULT_WARNING_WINDOW_MIN = 45;
const IST_OFFSET_MS = 330 * 60_000;

export type LastMetroWarning = {
  kind: "soon" | "missed";
  stationName: string;
  lines: string[];
  lastTrainIst: string;
  lastTrainIso: string;
  minutesUntilLastTrain: number;
  message: string;
  source: "estimate";
};

/** Configurable warning window (minutes before last train). Default 45 min. */
export function lastMetroWarningMin(env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env.NEXT_PUBLIC_LAST_METRO_WARNING_MIN);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_WARNING_WINDOW_MIN;
}

/** Find a station by name (case-insensitive exact match). Returns null if not in config — never invents times. */
export function findMetroStation(
  stationName: string | null | undefined,
  stations: readonly MetroStation[],
): MetroStation | null {
  const needle = stationName?.trim().toLowerCase();
  if (!needle) return null;
  return stations.find((s) => s.name.trim().toLowerCase() === needle) ?? null;
}

/** Determine the boarding station name from a member's metro route leg, falling back to `venueStation`. */
export function resolveMemberMetroStation(
  legs: readonly Pick<RouteLeg, "mode" | "from">[] | null | undefined,
  venueStation: string | null | undefined,
): string | null {
  const metroLeg = legs?.find((l) => l.mode === "metro" && l.from.trim());
  if (metroLeg) return metroLeg.from.trim();
  return venueStation?.trim() || null;
}

/**
 * Resolve the station's last-train timestamp in IST for the night being planned.
 * Handles post-midnight `referenceIso` (00:00–05:59 IST) by anchoring to the preceding evening
 * so e.g. 00:15 IST is properly recognized as AFTER the 23:15 IST last train.
 */
export function resolveLastTrainIso(
  hhmm: string,
  referenceIso: string,
  nightStartIso?: string | null,
): string | null {
  const refMs = Date.parse(referenceIso);
  if (!Number.isFinite(refMs)) return null;

  const anchorMs = nightStartIso && Number.isFinite(Date.parse(nightStartIso)) ? Date.parse(nightStartIso) : refMs;
  const anchorIst = new Date(anchorMs + IST_OFFSET_MS);
  const anchorHour = anchorIst.getUTCHours();

  // If the anchor itself is early morning (00:00–05:59 IST), shift back to the previous calendar day's evening.
  const shiftedAnchorMs = anchorHour < 6 ? anchorMs - 24 * 3_600_000 : anchorMs;
  const iso = lastTrainIso(new Date(shiftedAnchorMs).toISOString(), hhmm);
  return Number.isFinite(Date.parse(iso)) ? iso : null;
}

/**
 * Evaluate whether to show a last-metro warning banner for a member's `leaveBy` time.
 * - `leaveBy` after last train (`minutesUntilLastTrain < 0`): returns `kind: "missed"` suggesting a cab.
 * - `0 <= minutesUntilLastTrain <= warningWindowMin`: returns `kind: "soon"` ("Your leave-by is X min before the last metro").
 * - Otherwise (outside window, unknown station, or missing `leaveBy`): returns `null`.
 */
export function evaluateLastMetroWarning(input: {
  stationName?: string | null;
  routeLegs?: readonly Pick<RouteLeg, "mode" | "from">[] | null;
  leaveByIso?: string | null;
  nightStartIso?: string | null;
  stations: readonly MetroStation[];
  warningWindowMin?: number;
}): LastMetroWarning | null {
  const { leaveByIso, nightStartIso, stations } = input;
  if (!leaveByIso) return null;
  const leaveMs = Date.parse(leaveByIso);
  if (!Number.isFinite(leaveMs)) return null;

  const stationLabel = resolveMemberMetroStation(input.routeLegs, input.stationName);
  const station = findMetroStation(stationLabel, stations);
  if (!station) return null;

  const trainIso = resolveLastTrainIso(station.lastTrainIst, leaveByIso, nightStartIso);
  if (!trainIso) return null;
  const trainMs = Date.parse(trainIso);
  const minutesUntilLastTrain = Math.floor((trainMs - leaveMs) / 60_000);
  const windowMin =
    typeof input.warningWindowMin === "number" && Number.isFinite(input.warningWindowMin) && input.warningWindowMin > 0
      ? Math.floor(input.warningWindowMin)
      : lastMetroWarningMin();

  if (minutesUntilLastTrain < 0) {
    return {
      kind: "missed",
      stationName: station.name,
      lines: [...station.lines],
      lastTrainIst: station.lastTrainIst,
      lastTrainIso: trainIso,
      minutesUntilLastTrain,
      message: `After last metro at ${station.name} (${station.lastTrainIst} IST, estimate) — take a cab instead.`,
      source: "estimate",
    };
  }

  if (minutesUntilLastTrain <= windowMin) {
    return {
      kind: "soon",
      stationName: station.name,
      lines: [...station.lines],
      lastTrainIst: station.lastTrainIst,
      lastTrainIso: trainIso,
      minutesUntilLastTrain,
      message: `Your leave-by is ${minutesUntilLastTrain} min before the last metro`,
      source: "estimate",
    };
  }

  return null;
}
