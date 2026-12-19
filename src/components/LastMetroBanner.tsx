"use client";

import metroData from "../../data/metro_last_trains.json";
import { evaluateLastMetroWarning } from "@/lib/lastMetro";
import type { MetroStation } from "@/lib/plan";
import type { RouteLeg } from "@/lib/types";
import { Card, cn } from "./ui";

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

  const isMissed = warning.kind === "missed";

  return (
    <Card
      role="status"
      className={cn(
        "flex flex-col gap-space-xs",
        isMissed ? "border-danger/70" : "border-warning/80",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-space-xs">
        <h3 className={cn("font-display text-base font-bold", isMissed ? "text-danger" : "text-warning")}>
          {warning.message}
        </h3>
        <span
          className={cn(
            "rounded-full border px-space-sm py-0.5 text-xs font-medium",
            isMissed ? "border-danger/60 text-danger" : "border-warning/70 text-warning",
          )}
        >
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
