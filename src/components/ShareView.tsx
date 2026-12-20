"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatLastSeen, isLocationExpired, isLocationStale } from "@/lib/location";
import { formatDuration, formatOverdue, formatTimeIst } from "@/lib/time";
import type { MemberStatus } from "@/lib/types";
import { Avatar, buttonClass, Card, ClockIcon, cn, HouseIcon, PhoneIcon, PinIcon, StatusChip } from "./ui";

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

function mapsUrl({ lat, lng }: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

/** Calm zone: a plain background over the sky, with no winter decoration and no motion. */
function SharePageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b pt-[env(safe-area-inset-top)]">
        <p className="mx-auto flex min-h-14 max-w-md items-center justify-between gap-space-sm px-space-md">
          <span className="font-display font-semibold">AfterParty</span>
          <span className="text-sm text-muted">Emergency share</span>
        </p>
      </header>
      <main className="mx-auto flex max-w-md flex-col gap-3 px-space-md py-space-lg">{children}</main>
    </div>
  );
}

function Call112() {
  return (
    <a href="tel:112" className={buttonClass({ variant: "danger", block: true })}>
      <PhoneIcon />
      Call 112
    </a>
  );
}

function Disclaimer() {
  return <p className="text-center text-xs text-muted">AfterParty supports, never replaces, 112.</p>;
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
          setState((prev) =>
            prev.kind === "active"
              ? prev
              : { kind: "error", message: body?.error?.message || "Could not load status." },
          );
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
      <SharePageFrame>
        <h1 className="text-2xl font-bold">Emergency share</h1>
        <p role="status" className="text-sm text-muted">
          Loading status…
        </p>
        <Call112 />
        <Disclaimer />
      </SharePageFrame>
    );
  }

  if (state.kind === "unavailable") {
    // A closed link can mean "reached home" or "revoked", so never suggest that they're safe.
    return (
      <SharePageFrame>
        <Card role="status" className="flex flex-col gap-space-sm border-warning/70">
          <h1 className="text-xl font-semibold text-warning">Link expired or revoked</h1>
          <p className="text-sm">{state.message}</p>
          <p className="text-sm text-muted">
            Sharing stops automatically once someone checks in as reached home or revokes their link.
          </p>
        </Card>
        <Call112 />
        <Disclaimer />
      </SharePageFrame>
    );
  }

  if (state.kind === "error") {
    return (
      <SharePageFrame>
        <Card role="alert" className="flex flex-col gap-space-sm border-danger/70">
          <h1 className="text-xl font-semibold">Emergency share</h1>
          <p className="text-sm text-danger">{state.message}</p>
        </Card>
        <Call112 />
        <Disclaimer />
      </SharePageFrame>
    );
  }

  const { data } = state;
  const updateNote = (
    <p className="text-center text-xs text-muted tabular-nums">
      Read-only · updates every {Math.round(pollIntervalMs() / 1000)} s · last checked {formatTimeIst(data.updatedAt)} IST
    </p>
  );
  const person = (
    <div className="flex flex-wrap items-center gap-3">
      <Avatar name={data.name} className="h-12 w-12" />
      <h1 className="min-w-0 flex-1 text-2xl font-bold break-words">{data.name}</h1>
      <StatusChip status={data.status} className="shrink-0" />
    </div>
  );

  if (data.status === "reached") {
    return (
      <SharePageFrame>
        {person}
        <Card role="status" className="flex items-start gap-3 border-success/70">
          <HouseIcon className="mt-0.5 h-6 w-6 text-success" />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold break-words text-success">{data.name} reached home ✓</h2>
            <p className="text-sm text-muted">Location sharing has stopped.</p>
          </div>
        </Card>
        {updateNote}
        <Disclaimer />
      </SharePageFrame>
    );
  }

  const deadlineMs = data.deadline ? Date.parse(data.deadline) : null;
  const left = deadlineMs !== null && now !== null ? deadlineMs - now : null;
  const overdue = left !== null && left < 0;
  const location =
    data.lastLocation && now !== null && !isLocationExpired(data.lastLocation.at, now) ? data.lastLocation : null;
  const stale = location !== null && now !== null && isLocationStale(location.at, now);

  return (
    <SharePageFrame>
      {person}

      <div className="grid grid-cols-2 gap-space-sm">
        <Card>
          <h2 className="font-sans text-xs font-medium text-muted">Deadline</h2>
          {data.deadline ? (
            <>
              <p className="font-display text-xl font-semibold tabular-nums">{formatTimeIst(data.deadline)} IST</p>
              {left !== null && (
                <p
                  className={cn(
                    "flex items-center gap-1 text-xs tabular-nums",
                    overdue ? "font-semibold text-warning" : "text-muted",
                  )}
                >
                  {overdue && <ClockIcon className="h-3.5 w-3.5" />}
                  {overdue ? formatOverdue(left) : `${formatDuration(left)} left`}
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">No deadline set</p>
          )}
        </Card>

        <Card>
          <h2 className="font-sans text-xs font-medium text-muted">Last seen</h2>
          {location && now !== null ? (
            <>
              <p className="font-display text-xl font-semibold tabular-nums">{formatTimeIst(location.at)} IST</p>
              <p className={cn("text-xs", stale ? "font-semibold text-warning" : "text-muted")}>
                {formatLastSeen(location.at, now).replace(/^last seen /, "")}
                {stale && " · stale"}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">Not available</p>
          )}
        </Card>
      </div>

      <Card className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <PinIcon className={cn("mt-0.5 h-6 w-6", location ? "text-info" : "text-muted")} />
          <div className="min-w-0">
            <h2 className="font-semibold">Last known location</h2>
            {location ? (
              <p className="text-sm text-muted tabular-nums">
                {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
              </p>
            ) : (
              <p className="text-sm text-muted">No location shared</p>
            )}
          </div>
        </div>
        {location && (
          <a
            href={mapsUrl(location)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass({ variant: "secondary", block: true })}
          >
            Open in Maps ↗<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </Card>

      <Call112 />

      <p className="text-center text-xs break-words text-muted">Sharing stops once {data.name} taps Reached home.</p>
      <Disclaimer />
      {updateNote}
    </SharePageFrame>
  );
}
