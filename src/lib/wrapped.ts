// Pure "Night Wrapped" recap builder (browser, server, and Node `--test` safe).
// Privacy guarantees enforced in code:
// - First names only, and ONLY for members who opted in.
// - Non-opted-in members are counted, never named.
// - Buddy pairs appear ONLY when both members opted in.
// - Zero phone numbers, emergency contacts, location trails, late counts, or SOS info.

export type WrappedArrival = {
  firstName: string;
  reachedAt: string;
};

export type NightWrappedData = {
  groupName: string;
  venueLabel: string | null;
  nightDate: string | null;
  memberCount: number;
  optedInCount: number;
  nonOptedInCount: number;
  reachedCount: number;
  arrivals: WrappedArrival[];
  unnamedArrivalsCount: number;
  buddyPairs: [string, string][];
  unnamedPairCount: number;
  ridesShared: number;
  fareSaved: number;
  totalCheckIns: number;
};

export type WrappedMemberInput = {
  userId: string;
  name: string | null;
  buddyId: string | null;
  reachedAt: string | null;
  status: string;
  optedIn: boolean;
};

export type WrappedRideInput = {
  type: "car" | "cab" | string | null;
  driverId: string | null;
  passengerIds: string[] | null;
  totalFare: number | null;
};

/** Extract first name only; returns "Friend" if empty. */
export function firstNameOnly(raw: string | null | undefined): string {
  const first = (raw ?? "").trim().split(/\s+/)[0] ?? "";
  return first || "Friend";
}

/**
 * Build a strictly privacy-safe Night Wrapped recap payload.
 * Never includes full names, user IDs, phone numbers, emergency contacts, location trails,
 * late statuses, or SOS events.
 */
export function buildNightWrapped(input: {
  groupName: string;
  venueLabel?: string | null;
  nightDate?: string | null;
  members: WrappedMemberInput[];
  rides: WrappedRideInput[];
  totalCheckIns: number;
}): NightWrappedData {
  const byId = new Map(input.members.map((m) => [m.userId, m]));
  const memberCount = input.members.length;
  const optedInCount = input.members.filter((m) => m.optedIn).length;
  const nonOptedInCount = memberCount - optedInCount;

  const reachedMembers = input.members.filter((m) => m.status === "reached" || Boolean(m.reachedAt));
  const arrivals: WrappedArrival[] = reachedMembers
    .filter((m) => m.optedIn && m.reachedAt)
    .map((m) => ({
      firstName: firstNameOnly(m.name),
      reachedAt: m.reachedAt!,
    }))
    .sort((a, b) => Date.parse(a.reachedAt) - Date.parse(b.reachedAt));
  const unnamedArrivalsCount = Math.max(0, reachedMembers.length - arrivals.length);

  // Deduplicate undirected buddy pairs and name them ONLY when both members opted in.
  const seenPairs = new Set<string>();
  const buddyPairs: [string, string][] = [];
  let unnamedPairCount = 0;

  for (const m of input.members) {
    if (!m.buddyId) continue;
    const other = byId.get(m.buddyId);
    if (!other || other.userId === m.userId) continue;
    const key = [m.userId, other.userId].sort().join("|");
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);

    if (m.optedIn && other.optedIn) {
      buddyPairs.push([firstNameOnly(m.name), firstNameOnly(other.name)]);
    } else {
      unnamedPairCount += 1;
    }
  }

  // Count shared rides and estimated cab-pool savings (totalFare * (riders - 1)).
  let ridesShared = 0;
  let fareSavedPaise = 0;
  for (const ride of input.rides) {
    const passengers = Array.isArray(ride.passengerIds) ? ride.passengerIds.filter(Boolean) : [];
    const riderSet = new Set(passengers);
    if (ride.driverId) riderSet.add(ride.driverId);
    const riderCount = riderSet.size;
    if (riderCount >= 2) {
      ridesShared += 1;
      if (ride.type === "cab" && typeof ride.totalFare === "number" && Number.isFinite(ride.totalFare) && ride.totalFare > 0) {
        fareSavedPaise += Math.round(ride.totalFare * (riderCount - 1) * 100);
      }
    }
  }

  return {
    groupName: input.groupName,
    venueLabel: input.venueLabel?.trim() || null,
    nightDate: input.nightDate ?? null,
    memberCount,
    optedInCount,
    nonOptedInCount,
    reachedCount: reachedMembers.length,
    arrivals,
    unnamedArrivalsCount,
    buddyPairs,
    unnamedPairCount,
    ridesShared,
    fareSaved: fareSavedPaise / 100,
    totalCheckIns: Math.max(0, Math.floor(input.totalCheckIns)),
  };
}
