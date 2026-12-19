// Pure ride fare-splitting and safety-mode join conflict logic (SPEC §8.3, §8.8).
// Browser, server, and Node `--test` safe: no DB, AWS, or `server-only` imports.
import { loadPairingConfig, type PairingConfig } from "./pairingConfig";

export type RideMember = {
  userId: string;
  inviteDepth: number;
  invitedBy?: string | null;
  safetyMode: boolean;
};

export type RideForCheck = {
  type: "car" | "cab";
  driverId: string | null;
  passengerIds: string[];
  seats: number;
};

export type JoinConflict = {
  code: "ride_full" | "already_joined" | "is_driver" | "pairing_conflict";
  message: string;
};

/**
 * Split `totalFare` fairly among `riderIds` in integer paise so shares ALWAYS sum exactly to `totalFare`.
 * Extra paise (remainder) go 1 paisa each to the first riders in list order.
 */
export function splitFareFairly(totalFare: number, riderIds: string[]): Record<string, number> {
  const shares: Record<string, number> = {};
  if (riderIds.length === 0) return shares;
  const safeTotal = Number.isFinite(totalFare) && totalFare > 0 ? totalFare : 0;
  const totalPaise = Math.round(safeTotal * 100);
  const basePaise = Math.floor(totalPaise / riderIds.length);
  const remainder = totalPaise - basePaise * riderIds.length;

  for (let i = 0; i < riderIds.length; i++) {
    const paise = i < remainder ? basePaise + 1 : basePaise;
    shares[riderIds[i]] = paise / 100;
  }
  return shares;
}

/** Average fare per head rounded to 2 decimals (for display/summary). */
export function farePerHead(totalFare: number, riderCount: number): number {
  if (riderCount <= 0 || !Number.isFinite(totalFare) || totalFare <= 0) return 0;
  return Math.round((totalFare / riderCount) * 100) / 100;
}

/** Format an INR fare amount cleanly ("₹100.00" or "Free"). */
export function formatInr(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount) || amount <= 0) return "Free";
  return `₹${amount.toFixed(2)}`;
}

/** True if two members are allowed to share a ride under the shared pairing config. */
export function canShareRide(a: RideMember, b: RideMember, config: PairingConfig): boolean {
  if (a.userId === b.userId) return true;
  if (!config.rides.forbidDepth2UnlessInviter) return true;
  const maxDepth = config.rides.safetyMaxDepth;
  const directlyConnected = a.invitedBy === b.userId || b.invitedBy === a.userId;
  if (directlyConnected) return true;
  if (a.safetyMode && b.inviteDepth > maxDepth) return false;
  if (b.safetyMode && a.inviteDepth > maxDepth) return false;
  return true;
}

/**
 * Check whether `joiner` can join `ride` without violating capacity or safety-mode pairing rules.
 * Privacy rule: conflict messages NEVER reveal which member has safety mode enabled.
 */
export function checkRideJoinConflict(
  joiner: RideMember,
  ride: RideForCheck,
  membersById: Map<string, RideMember>,
  config: PairingConfig = loadPairingConfig(),
): JoinConflict | null {
  if (ride.type === "car" && ride.driverId === joiner.userId) {
    return { code: "is_driver", message: "You're already driving this ride." };
  }
  if (ride.passengerIds.includes(joiner.userId)) {
    return { code: "already_joined", message: "You've already joined this ride." };
  }
  if (ride.passengerIds.length >= ride.seats) {
    return { code: "ride_full", message: "This ride is full." };
  }

  const occupants = new Set<string>(ride.passengerIds);
  if (ride.type === "car" && ride.driverId) occupants.add(ride.driverId);

  for (const occId of occupants) {
    const other = membersById.get(occId);
    if (!other) continue;
    if (!canShareRide(joiner, other, config)) {
      return {
        code: "pairing_conflict",
        message:
          "Can't join this ride due to safety pairing rules (direct friends only for this group). Try another ride or start a new cab pool.",
      };
    }
  }
  return null;
}
