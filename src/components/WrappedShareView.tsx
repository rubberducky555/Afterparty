"use client";

import { useEffect, useState } from "react";
import type { NightWrappedData } from "@/lib/wrapped";
import { FireworksLayer } from "./FestiveEffects";
import { WrappedRecapContent } from "./NightWrappedCard";
import { Card } from "./ui";

type ViewState =
  | { kind: "loading" }
  | { kind: "active"; data: NightWrappedData; expiresAt: string }
  | { kind: "unavailable"; message: string }
  | { kind: "error"; message: string };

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
      <main className="mx-auto flex max-w-lg flex-col gap-space-md p-space-md">
        <p className="text-sm text-muted">Loading Night Wrapped…</p>
      </main>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-space-md p-space-md">
        <Card role="status" className="flex flex-col gap-space-sm border-warning/80">
          <h1 className="font-display text-xl font-semibold text-warning">Link expired or revoked</h1>
          <p className="text-sm text-text">{state.message}</p>
        </Card>
      </main>
    );
  }

  if (state.kind === "error") {
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-space-md p-space-md">
        <Card role="alert" className="flex flex-col gap-space-sm border-danger/70">
          <h1 className="font-display text-xl font-semibold text-text">Night Wrapped</h1>
          <p className="text-sm text-danger">{state.message}</p>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-space-md p-space-md">
      <Card className="relative overflow-hidden border-gold/70">
        <FireworksLayer />
        <WrappedRecapContent data={state.data} />
        <p className="relative z-10 mt-space-sm text-xs text-muted">
          Read-only recap · expires {new Date(state.expiresAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
        </p>
      </Card>
    </main>
  );
}
