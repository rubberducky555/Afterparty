// Single editable config for buddy pairing rules, leave-by buffers, and fallback routing estimates.
// Every timing/threshold is overridable via environment variables (no magic numbers scattered across files).

export type PairingConfig = {
  /** Max bearing difference (degrees) to treat two homes as "same area / same direction". */
  maxBearingDiffDeg: number;
  /** If false, an odd remaining member joins the closest compatible pair as a trio. */
  allowSoloFallback: boolean;
  /** Women's safety mode pairing & hint rules (never exposed as a label to other members). */
  safetyMode: {
    forbidDepth2UnlessInviter: boolean;
    neverSolo: boolean;
    preferInviterForDepth2: boolean;
    womenCoachHint: boolean;
  };
  /** Copy for the Delhi Metro women's coach hint (shown only on metro routes when safety mode is on). */
  womenCoachHintText: string;
  /** Safety buffer subtracted before last-train / leave-by time (minutes). */
  leaveBySafetyBufferMin: number;
  /** Grace period after expected_home before escalation deadline (minutes). */
  deadlineBufferMin: number;
  deadlineBufferSafetyMin: number;
  /** Default event duration when no explicit homeBy / event end time is given (minutes after night_start). */
  defaultEventDurationMin: number;
  /** Max walking distance to consider a metro station reachable on foot (km). */
  maxMetroWalkKm: number;
  /** Speed assumptions for clearly-labelled fallback estimates. */
  fallbackCabSpeedKmph: number;
  fallbackWalkSpeedKmph: number;
  fallbackMetroSpeedKmph: number;
  /** Minimum fixed wait/transfer overhead for estimated metro rides (minutes). */
  fallbackMetroOverheadMin: number;
  /** Approximate road winding factor over straight-line Haversine distance. */
  fallbackRoadFactor: number;
  /** Rides / cab-pool limits and safety-mode join rules. */
  rides: {
    minSeats: number;
    maxCarSeats: number;
    maxCabSeats: number;
    /** Max invite depth allowed to share a ride with a safety-mode member unless directly connected via invitedBy. */
    safetyMaxDepth: number;
    /** Enforce depth restriction bidirectionally (joiner safetyMode OR existing rider/driver safetyMode). */
    forbidDepth2UnlessInviter: boolean;
  };
};

function positiveNum(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Build the effective pairing & routing config from env vars + safe defaults. */
export function loadPairingConfig(env: Record<string, string | undefined> = process.env): PairingConfig {
  return {
    maxBearingDiffDeg: positiveNum(env.PAIRING_MAX_BEARING_DEG, 45),
    allowSoloFallback: false,
    safetyMode: {
      forbidDepth2UnlessInviter: true,
      neverSolo: true,
      preferInviterForDepth2: true,
      womenCoachHint: true,
    },
    womenCoachHintText: "Board the women's coach (first coach)",
    leaveBySafetyBufferMin: positiveNum(env.LEAVE_BY_SAFETY_BUFFER_MIN, 10),
    deadlineBufferMin: positiveNum(env.DEADLINE_BUFFER_MIN, 15),
    deadlineBufferSafetyMin: positiveNum(env.DEADLINE_BUFFER_SAFETY_MIN, 10),
    defaultEventDurationMin: positiveNum(env.FALLBACK_EVENT_DURATION_MIN, 240),
    maxMetroWalkKm: positiveNum(env.MAX_METRO_WALK_KM, 3.0),
    fallbackCabSpeedKmph: positiveNum(env.FALLBACK_CAB_SPEED_KMPH, 25),
    fallbackWalkSpeedKmph: positiveNum(env.FALLBACK_WALK_SPEED_KMPH, 4.5),
    fallbackMetroSpeedKmph: positiveNum(env.FALLBACK_METRO_SPEED_KMPH, 32),
    fallbackMetroOverheadMin: positiveNum(env.FALLBACK_METRO_OVERHEAD_MIN, 8),
    fallbackRoadFactor: positiveNum(env.FALLBACK_ROAD_FACTOR, 1.3),
    rides: {
      minSeats: 1,
      maxCarSeats: positiveNum(env.RIDES_MAX_CAR_SEATS, 8),
      maxCabSeats: positiveNum(env.RIDES_MAX_CAB_SEATS, 6),
      safetyMaxDepth: positiveNum(env.RIDES_SAFETY_MAX_DEPTH, 1),
      forbidDepth2UnlessInviter: true,
    },
  };
}
