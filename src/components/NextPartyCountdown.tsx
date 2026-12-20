"use client";

import { useEffect, useState } from "react";
import type { GroupRow } from "@/lib/backend";
import { MidnightCountdown } from "./FestiveEffects";

/**
 * Home's countdown: to the soonest upcoming party among my groups, moving on to the next one when it
 * starts, or to New Year when there is none. Render it only once the groups have loaded.
 */
export function NextPartyCountdown({
  groups,
}: {
  groups: readonly Pick<GroupRow, "id" | "name" | "night_start" | "status">[];
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  let next: { id: string; name: string; startsAt: string } | null = null;
  for (const g of groups) {
    if (g.status !== "planning" || !g.night_start || Date.parse(g.night_start) <= now) continue;
    if (!next || Date.parse(g.night_start) < Date.parse(next.startsAt)) {
      next = { id: g.id, name: g.name, startsAt: g.night_start };
    }
  }

  return (
    <MidnightCountdown
      party={next ? { startsAt: next.startsAt, label: `${next.name} starts in`, href: `/g/${next.id}` } : undefined}
    />
  );
}
