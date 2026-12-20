// Which live group the top bar's SOS pill alerts (SPEC §5). Browser and Node `--test` safe.

/** A night nobody closed stays `live`. After this long, its members shouldn't get a new SOS. */
export const SOS_LIVE_WINDOW_MS = 18 * 60 * 60_000;

/** Drops live groups whose night started more than 18 h ago. A group with no start time is kept. */
export function currentLiveGroups<T extends { night_start: string | null }>(groups: readonly T[], nowMs: number): T[] {
  return groups.filter((g) => {
    const startMs = g.night_start ? Date.parse(g.night_start) : NaN;
    return !(nowMs - startMs > SOS_LIVE_WINDOW_MS); // NaN compares false, so an unknown start is kept
  });
}
