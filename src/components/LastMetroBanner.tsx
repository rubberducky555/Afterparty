"use client";

import metroData from "../../data/metro_last_trains.json";
import { evaluateLastMetroWarning } from "@/lib/lastMetro";
import type { MetroStation } from "@/lib/plan";
import type { RouteLeg } from "@/lib/types";
import { Card, MetroIcon } from "./ui";

const STATIONS = metroData.stations as MetroStation[];
const VERIFICATION_NOTE = metroData.verificationNote;

/**
 * Warning banner shown on Plan and Live when a member's leave-by time is within
 * the configurable window before the last metro, or after the last metro (suggests a cab).
 * Always labelled as an estimate that needs verification against official DMRC timings.
 */
export function LastMetroBanner({
  stationName,
  routeLegs,
  leaveByIso,
  nightStartIso,
}: {
  stationName?: string | null;
  routeLegs?: readonly Pick<RouteLeg, "mode" | "from">[] | null;
  leaveByIso?: string | null;
  nightStartIso?: string | null;
}) {
  const warning = evaluateLastMetroWarning({
    stationName,
    routeLegs,
    leaveByIso,
    nightStartIso,
    stations: STATIONS,
  });

  if (!warning) return null;

  return (
    // The tint is a background image, so the card underneath stays solid.
    <Card
      role="status"
      className="flex flex-col gap-space-xs border-warning/70 bg-linear-to-b from-warning/10 to-warning/10"
    >
      <div className="flex items-start gap-space-sm text-warning">
        <MetroIcon />
        <h3 className="min-w-0 flex-1 text-base font-semibold">{warning.message}</h3>
        <span className="shrink-0 rounded-full border border-warning/70 px-space-sm py-0.5 text-xs font-medium">
          Estimate
        </span>
      </div>
      <p className="text-xs text-muted">
        {warning.stationName}
        {warning.lines.length > 0 ? ` (${warning.lines.join(", ")})` : ""} · last train ~{warning.lastTrainIst} IST ·{" "}
        {VERIFICATION_NOTE}
      </p>
    </Card>
  );
}
