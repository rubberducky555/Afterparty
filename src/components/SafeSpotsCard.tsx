"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { SafeSpotsResponse } from "@/lib/safeSpots";
import { formatTimeIst } from "@/lib/time";
import { Button, Card } from "./ui";

const CATEGORY_ICON: Record<string, string> = {
  metro: "🚇",
  pharmacy: "💊",
  police: "🛡️",
};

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
        <p role="alert" className="rounded-xl border border-danger/50 bg-background/60 p-space-sm text-sm text-danger">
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

          <div className="flex flex-col gap-space-sm">
            {data.categories.map((cat) => (
              <div key={cat.id} className="rounded-xl border border-border bg-background/50 p-space-sm">
                <h3 className="mb-space-xs flex items-center gap-space-xs text-sm font-semibold text-gold">
                  <span aria-hidden="true">{CATEGORY_ICON[cat.id] ?? "📍"}</span>
                  <span>{cat.label}</span>
                </h3>

                {cat.places.length === 0 ? (
                  <p className="text-sm text-muted">
                    None returned{radiusKm ? ` within ${radiusKm} km` : ""}.
                  </p>
                ) : (
                  <ul className="divide-y divide-border/70">
                    {cat.places.map((spot) => (
                      <li key={spot.id} className="flex flex-col gap-0.5 py-space-xs first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-space-sm">
                          <span className="min-w-0 break-words text-sm font-medium text-text">{spot.name}</span>
                          <span className="shrink-0 text-xs font-medium text-muted tabular-nums">
                            {spot.distanceLabel}
                          </span>
                        </div>
                        {spot.address && (
                          <span className="break-words text-xs text-muted">{spot.address}</span>
                        )}
                        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-space-sm gap-y-0.5 text-xs">
                          <span className="text-muted">
                            {spot.hours ?? "hours unknown"}
                            {spot.openNow === true && <span className="text-success"> · Open now</span>}
                            {spot.openNow === false && <span className="text-warning"> · Closed</span>}
                          </span>
                          <a
                            href={spot.directionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 font-medium text-info underline-offset-2 hover:underline"
                          >
                            Walking directions ↗
                          </a>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
