"use client";

import { useEffect, useRef, useState } from "react";
import { formatLastSeen, isLocationExpired, isLocationStale } from "@/lib/location";
import { formatDuration, formatTimeIst } from "@/lib/time";
import type { MemberStatus } from "@/lib/types";
import { StatusChip } from "./ui";

type SharePayload = {
  name: string;
  status: MemberStatus;
  deadline: string | null;
  lastLocation: { lat: number; lng: number; at: string } | null;
  updatedAt: string;
};

type ViewState =
  | { kind: "loading" }
  | { kind: "active"; data: SharePayload }
  | { kind: "unavailable"; message: string }
  | { kind: "error"; message: string; retryAfterMs?: number };

const DEFAULT_POLL_MS = 5000;
const RATE_LIMIT_BACKOFF_MS = 15_000;

function pollIntervalMs(): number {
  const raw = Number(process.env.NEXT_PUBLIC_SHARE_POLL_MS);
  return Number.isFinite(raw) && raw >= 1000 ? Math.round(raw) : DEFAULT_POLL_MS;
}

/** Public, read-only share view: name, status, deadline, and last known location with timestamp only. */
export function ShareView({ token }: { token: string }) {
  const [state, setState] = useState<ViewState>({ kind: "loading" });
  const [now, setNow] = useState<number | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    const kickoff = setTimeout(() => setNow(Date.now()), 0);
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const basePoll = pollIntervalMs();

    async function poll() {
      const request = ++latest.current;
      let nextDelay = basePoll;
      try {
        const res = await fetch(`/api/share/${encodeURIComponent(token)}`, { cache: "no-store" });
        const body = await res.json().catch(() => null);
        if (stopped || request !== latest.current) return;

        if (res.status === 410 || res.status === 404) {
          setState({
            kind: "unavailable",
            message: body?.error?.message || "This share link has expired or been revoked.",
          });
          return; // Stop polling once expired or revoked.
        }
        if (res.status === 429) {
          nextDelay = RATE_LIMIT_BACKOFF_MS;
          setState((prev) =>
            prev.kind === "active"
              ? prev
              : {
                  kind: "error",
                  message: "Too many requests. Retrying shortly…",
                  retryAfterMs: RATE_LIMIT_BACKOFF_MS,
                },
          );
        } else if (!res.ok) {
          setState({ kind: "error", message: body?.error?.message || "Could not load status." });
        } else {
          setState({ kind: "active", data: body as SharePayload });
        }
      } catch {
        if (!stopped && request === latest.current) {
          setState((prev) => (prev.kind === "active" ? prev : { kind: "error", message: "Connection error. Retrying…" }));
        }
      }
      if (!stopped) timer = setTimeout(poll, nextDelay);
    }

    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [token]);

  if (state.kind === "loading") {
    return (
      <main className="mx-auto flex max-w-md flex-col gap-space-md p-space-md">
        <h1 className="text-xl font-semibold">Emergency share</h1>
        <p className="text-sm text-muted">Loading status…</p>
      </main>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <main className="mx-auto flex max-w-md flex-col gap-space-md p-space-md">
        <div role="status" className="share-card flex flex-col gap-space-sm border-warning/80 p-space-md">
          <h1 className="font-display text-xl font-semibold text-warning">Link expired or revoked</h1>
          <p className="text-sm text-text">{state.message}</p>
          <p className="text-sm text-muted">
            Sharing stops automatically once someone checks in as reached home or revokes their link.
          </p>
        </div>
      </main>
    );
  }

  if (state.kind === "error") {
    return (
      <main className="mx-auto flex max-w-md flex-col gap-space-md p-space-md">
        <div role="alert" className="share-card flex flex-col gap-space-sm border-danger-fill/80 p-space-md">
          <h1 className="font-display text-xl font-semibold text-text">Emergency share</h1>
          <p className="text-sm text-danger">{state.message}</p>
        </div>
      </main>
    );
  }

  const { data } = state;
  const deadlineMs = data.deadline ? Date.parse(data.deadline) : null;
  const left = deadlineMs !== null && now !== null ? deadlineMs - now : null;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-space-md p-space-md">
      <h1 className="font-display text-xl font-semibold">Emergency share</h1>
      <div className="share-card flex flex-col gap-space-md p-space-md">
        <div className="flex items-center justify-between gap-space-sm">
          <h2 className="text-lg font-semibold">{data.name}</h2>
          <StatusChip status={data.status} className="shrink-0" />
        </div>

        <div className="flex flex-col gap-space-xs">
          <span className="text-xs font-medium text-muted">Deadline</span>
          {data.deadline ? (
            <p className="text-sm tabular-nums">
              {formatTimeIst(data.deadline)} IST
              {left !== null && ` · ${left < 0 ? `${formatDuration(left)} overdue` : `${formatDuration(left)} left`}`}
            </p>
          ) : (
            <p className="text-sm text-muted">No deadline set</p>
          )}
        </div>

        <div className="flex flex-col gap-space-xs">
          <span className="text-xs font-medium text-muted">Last known location</span>
          {data.lastLocation && now !== null && !isLocationExpired(data.lastLocation.at, now) ? (
            <>
              <p className="text-sm tabular-nums">
                {data.lastLocation.lat.toFixed(5)}, {data.lastLocation.lng.toFixed(5)}
              </p>
              <p className={isLocationStale(data.lastLocation.at, now) ? "text-xs text-warning" : "text-xs text-muted"}>
                {formatLastSeen(data.lastLocation.at, now)} ({formatTimeIst(data.lastLocation.at)} IST)
                {isLocationStale(data.lastLocation.at, now) ? " · stale" : ""}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">No location shared</p>
          )}
        </div>

        <p className="text-xs text-muted">
          Read-only · updates every {Math.round(pollIntervalMs() / 1000)} s · last checked {formatTimeIst(data.updatedAt)} IST
        </p>
      </div>
    </main>
  );
}
