"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatTimeIst } from "@/lib/time";
import { Card, cn, PeopleIcon } from "./ui";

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

function Total({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className="min-w-0 rounded-lg border p-space-sm">
      <span className={cn("block font-display text-xl font-semibold tabular-nums", className)}>{value}</span>
      <span className="block text-xs text-muted">{label}</span>
    </div>
  );
}

/**
 * Anonymous venue-area crowd pulse: aggregate counts only (reached, late, still out).
 * Never displays names or personal details. Explicitly labels seeded demo data.
 * No 15-minute slot bars or timing advice yet: the API returns totals only (SPEC §13, backend gaps).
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
        <h2 className="flex items-center gap-space-sm font-semibold">
          <PeopleIcon className="h-5 w-5 text-info" />
          Area crowd pulse
        </h2>
        {data?.source === "demo" && (
          <span className="rounded-full border border-warning px-space-sm py-[3px] text-xs font-semibold text-warning">
            Demo data
          </span>
        )}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-danger">Couldn&apos;t load area counts: {error}</p>
      ) : !data ? (
        <p className="text-sm text-muted">Loading area counts…</p>
      ) : !data.enoughData ? (
        <p className="text-sm text-muted">
          Not enough nearby groups yet to show anonymous area counts.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-space-sm text-center">
            <Total label="Reached" value={data.reached} className="text-success" />
            <Total label="Late" value={data.late} className="text-warning" />
            <Total label="Still out" value={data.out} />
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
