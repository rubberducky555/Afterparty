"use client";

import { useEffect, useState, type ReactNode } from "react";
import { formatIst } from "@/lib/time";
import type { NightWrappedData } from "@/lib/wrapped";
import { Moon, NightSky, RecapHuddle, Snowfall } from "./FestiveEffects";
import { WrappedRecapContent } from "./NightWrappedCard";
import { Card, PenguinMark } from "./ui";

type ViewState =
  | { kind: "loading" }
  | { kind: "active"; data: NightWrappedData; expiresAt: string }
  | { kind: "unavailable"; message: string }
  | { kind: "error"; message: string };

/** The winter night around every state. The sky stays outside `page-enter`: a transform would unfix it. */
function RecapFrame({ homeCount, children }: { homeCount?: number; children: ReactNode }) {
  return (
    <>
      <NightSky />
      <main className="page-enter mx-auto flex max-w-lg flex-col gap-space-md px-space-md pt-[env(safe-area-inset-top)] pb-space-lg">
        <div className="relative -mx-space-md flex min-h-[140px] flex-col gap-space-md px-space-md pt-space-md">
          <Snowfall count={10} />
          <div className="relative flex items-center justify-between">
            <p className="flex items-center gap-space-sm font-display font-semibold">
              {homeCount !== undefined && <PenguinMark />}
              AfterParty
            </p>
            <Moon />
          </div>
          {homeCount === undefined ? (
            <PenguinMark className="relative mx-auto mt-auto h-16 w-16" />
          ) : (
            <RecapHuddle count={homeCount} className="relative mt-auto" />
          )}
        </div>
        {children}
      </main>
    </>
  );
}

/** Public, read-only Night Wrapped share view (/w/[token]). */
export function WrappedShareView({ token }: { token: string }) {
  const [state, setState] = useState<ViewState>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    fetch(`/api/wrapped/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!active) return;
        if (res.status === 410 || res.status === 404) {
          setState({
            kind: "unavailable",
            message: body?.error?.message || "This Night Wrapped link has expired or been revoked.",
          });
          return;
        }
        if (!res.ok) {
          setState({ kind: "error", message: body?.error?.message || "Could not load recap." });
          return;
        }
        setState({ kind: "active", data: body.wrapped as NightWrappedData, expiresAt: body.expiresAt as string });
      })
      .catch(() => {
        if (active) setState({ kind: "error", message: "Connection error. Please try again." });
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (state.kind === "loading") {
    return (
      <RecapFrame>
        <p role="status" className="text-center text-sm text-muted">
          Loading Night Wrapped…
        </p>
      </RecapFrame>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <RecapFrame>
        <Card role="status" className="flex flex-col gap-space-sm border-warning/70">
          <h1 className="text-xl font-semibold text-warning">Link expired or revoked</h1>
          <p className="text-sm">{state.message}</p>
        </Card>
      </RecapFrame>
    );
  }

  if (state.kind === "error") {
    return (
      <RecapFrame>
        <Card role="alert" className="flex flex-col gap-space-sm border-danger/70">
          <h1 className="text-xl font-semibold">Night Wrapped</h1>
          <p className="text-sm text-danger">{state.message}</p>
        </Card>
      </RecapFrame>
    );
  }

  return (
    <RecapFrame homeCount={state.data.reachedCount}>
      <Card>
        <WrappedRecapContent data={state.data} asPage />
      </Card>
      <p className="text-center text-xs text-muted">Read-only recap · expires {formatIst(state.expiresAt)} IST</p>
    </RecapFrame>
  );
}
