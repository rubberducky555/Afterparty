"use client";

import { useEffect, useState, type ComponentType } from "react";
import { api } from "@/lib/api";
import type { SafeSpotsResponse } from "@/lib/safeSpots";
import { formatTimeIst } from "@/lib/time";
import { Button, Card, ClockIcon, cn, MetroIcon, PharmacyIcon, PinIcon, ShieldIcon } from "./ui";

const CATEGORY_ICON: Record<string, ComponentType<{ className?: string }>> = {
  metro: MetroIcon,
  pharmacy: PharmacyIcon,
  police: ShieldIcon,
};

function OpenChip({ open }: { open: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-space-sm py-[3px] text-xs font-semibold",
        open ? "bg-success-fill/14 text-success" : "bg-muted/14 text-muted",
      )}
    >
      <ClockIcon className="h-3.5 w-3.5" />
      {open ? "Open now" : "Closed"}
    </span>
  );
}

/**
 * Displays top 2 nearby metro stations, pharmacies, and police stations from
 * Amazon Location Places v2 (server-side). Never invents places or hours.
 */
export function SafeSpotsCard({ groupId, locationKey }: { groupId: string; locationKey: string }) {
  const [manualTick, setManualTick] = useState(0);
  const requestKey = `${locationKey}:${manualTick}`;
  const [data, setData] = useState<SafeSpotsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resolvedKey, setResolvedKey] = useState<string | null>(null);
  const loading = resolvedKey !== requestKey;

  useEffect(() => {
    let active = true;
    api<SafeSpotsResponse>(`/api/groups/${groupId}/safe-spots`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((e: Error) => {
        if (!active) return;
        setData(null);
        setError(e.message || "Couldn't load nearby safe spots.");
      })
      .finally(() => {
        if (active) setResolvedKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [groupId, requestKey]);

  const radiusKm = data ? (data.radiusM / 1000).toFixed(data.radiusM % 1000 === 0 ? 0 : 1) : null;

  return (
    <Card className="flex flex-col gap-space-sm">
      <div className="flex flex-wrap items-center justify-between gap-space-xs">
        <h2 className="font-semibold">Safe spots nearby</h2>
        <Button
          variant="secondary"
          className="px-space-sm py-space-xs text-xs"
          disabled={loading}
          onClick={() => setManualTick((n) => n + 1)}
        >
          {loading ? "Loading…" : "Refresh"}
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {!error && !data && loading && <p className="text-sm text-muted">Finding nearby metro, pharmacy, and police…</p>}

      {data && (
        <>
          <p className="text-xs text-muted">
            {data.originLabel}
            {radiusKm ? ` · within ${radiusKm} km` : ""}
            {` · updated ${formatTimeIst(data.fetchedAt)} IST`}
            {data.cached ? " (cached)" : ""}
          </p>

          {data.categories.map((cat) => {
            const CategoryIcon = CATEGORY_ICON[cat.id] ?? PinIcon;
            return (
              <div key={cat.id} className="border-t pt-space-sm">
                <h3 className="flex items-center gap-space-sm text-sm font-semibold">
                  <CategoryIcon className="h-5 w-5 text-info" />
                  {cat.label}
                </h3>

                {cat.places.length === 0 ? (
                  <p className="mt-space-xs text-sm text-muted">
                    None returned{radiusKm ? ` within ${radiusKm} km` : ""}.
                  </p>
                ) : (
                  <ul>
                    {cat.places.map((spot) => (
                      <li key={spot.id} className="pt-space-sm text-sm">
                        <div className="flex items-start justify-between gap-space-sm">
                          <span className="min-w-0 font-medium break-words">{spot.name}</span>
                          <span className="shrink-0 text-muted tabular-nums">{spot.distanceLabel}</span>
                        </div>
                        {spot.address && <p className="text-xs break-words text-muted">{spot.address}</p>}
                        <p className="text-xs text-muted">{spot.hours ?? "hours unknown"}</p>
                        <div className="flex flex-wrap items-center justify-between gap-x-space-sm">
                          {spot.openNow === null ? <span /> : <OpenChip open={spot.openNow} />}
                          <a
                            href={spot.directionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center font-medium text-info underline-offset-2 hover:underline"
                          >
                            Walking directions ↗
                          </a>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </>
      )}
    </Card>
  );
}
