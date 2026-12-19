"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatTimeIst } from "@/lib/time";
import { Card } from "./ui";

type CrowdPayload = {
  enoughData: boolean;
  source: "live" | "demo" | "none";
  areaLabel: string;
  totalGroups: number;
  totalPeople: number;
  reached: number;
  late: number;
  out: number;
  updatedAt: string;
};

/**
 * Anonymous venue-area crowd pulse: aggregate counts only (reached, late, still out).
 * Never displays names or personal details. Explicitly labels seeded demo data.
 */
export function CrowdCard({ groupId, refreshKey = 0 }: { groupId: string; refreshKey?: number }) {
  const [data, setData] = useState<CrowdPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<CrowdPayload>(`/api/groups/${groupId}/crowd`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [groupId, refreshKey]);

  return (
    <Card className="flex flex-col gap-space-sm">
      <div className="flex flex-wrap items-center justify-between gap-space-xs">
        <h2 className="font-semibold">Area crowd pulse</h2>
        {data?.source === "demo" && (
          <span className="rounded-full border border-warning px-space-sm py-space-xs text-xs font-medium text-warning">
            Demo data
          </span>
        )}
      </div>

      {error ? (
        <p className="text-sm text-danger">Couldn&apos;t load area counts: {error}</p>
      ) : !data ? (
        <p className="text-sm text-muted">Loading area counts…</p>
      ) : !data.enoughData ? (
        <p className="text-sm text-muted">
          Not enough nearby groups yet to show anonymous area counts.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-space-sm text-center">
            <div className="rounded-xl border border-success-fill/50 bg-background/60 p-space-sm">
              <span className="block font-display text-2xl font-bold text-success tabular-nums">{data.reached}</span>
              <span className="block text-xs text-muted">Reached</span>
            </div>
            <div className="rounded-xl border border-warning/60 bg-background/60 p-space-sm">
              <span className="block font-display text-2xl font-bold text-warning tabular-nums">{data.late}</span>
              <span className="block text-xs text-muted">Late</span>
            </div>
            <div className="rounded-xl border border-info/50 bg-background/60 p-space-sm">
              <span className="block font-display text-2xl font-bold text-info tabular-nums">{data.out}</span>
              <span className="block text-xs text-muted">Still out</span>
            </div>
          </div>
          <p className="text-xs text-muted">
            Anonymous totals across {data.totalGroups} groups ({data.totalPeople} people) in {data.areaLabel} · updated{" "}
            {formatTimeIst(data.updatedAt)} IST
            {data.source === "demo" ? " · seeded demo counts" : ""}.
          </p>
        </>
      )}
    </Card>
  );
}
