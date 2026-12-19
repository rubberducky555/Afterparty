"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { backend, myUserId } from "@/lib/backend";
import { formatTimeIst } from "@/lib/time";
import type { NightWrappedData } from "@/lib/wrapped";
import { FireworksLayer } from "./FestiveEffects";
import { Button, Card, Input, Switch } from "./ui";

type WrappedApiResponse = {
  ready: boolean;
  wrapped: NightWrappedData;
  myOptIn: boolean;
};

type ShareApiResponse = {
  ok: boolean;
  sharePath: string;
  expiresAt: string;
};

function readToken(varName: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return val || fallback;
}

/** Render a crisp 1080x1350 PNG recap card using the theme's CSS custom properties. */
function downloadWrappedImage(data: NightWrappedData): void {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const bg = readToken("--color-background", "#0b1026");
  const surface = readToken("--color-surface", "#141b3a");
  const border = readToken("--color-border", "#2a3366");
  const text = readToken("--color-text", "#f6f7fb");
  const muted = readToken("--color-muted", "#b5bce0");
  const gold = readToken("--color-gold", "#ffc857");
  const cyan = readToken("--color-info", "#5ce1e6");
  const emerald = readToken("--color-success", "#3dd6a4");
  const violet = readToken("--color-accent", "#8b5cf6");

  // Midnight aurora backdrop
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, bg);
  baseGrad.addColorStop(1, surface);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  const glow1 = ctx.createRadialGradient(180, 180, 20, 180, 180, 520);
  glow1.addColorStop(0, `${violet}44`);
  glow1.addColorStop(1, "transparent");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(width - 160, 260, 20, width - 160, 260, 480);
  glow2.addColorStop(0, `${cyan}33`);
  glow2.addColorStop(1, "transparent");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);

  // Inner card border
  ctx.strokeStyle = gold;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(64, 64, width - 128, height - 128, 36);
  ctx.stroke();

  ctx.fillStyle = `${surface}cc`;
  ctx.beginPath();
  ctx.roundRect(66, 66, width - 132, height - 132, 34);
  ctx.fill();

  const pad = 112;
  let y = 152;

  ctx.fillStyle = gold;
  ctx.font = "600 28px system-ui, sans-serif";
  ctx.fillText("AFTERPARTY · NIGHT WRAPPED", pad, y);
  y += 72;

  ctx.fillStyle = text;
  ctx.font = "700 56px system-ui, sans-serif";
  ctx.fillText(data.groupName.slice(0, 28), pad, y);
  y += 48;

  if (data.venueLabel || data.nightDate) {
    ctx.fillStyle = muted;
    ctx.font = "500 28px system-ui, sans-serif";
    const meta = [data.venueLabel, data.nightDate].filter(Boolean).join(" · ");
    ctx.fillText(meta.slice(0, 48), pad, y);
    y += 56;
  } else {
    y += 28;
  }

  // Stat boxes
  const stats = [
    { label: "HOME SAFE", value: `${data.reachedCount}/${data.memberCount}`, color: emerald },
    { label: "CHECK-INS", value: `${data.totalCheckIns}`, color: cyan },
    { label: "RIDES SHARED", value: `${data.ridesShared}`, color: gold },
    { label: "EST. SAVED", value: `₹${Math.round(data.fareSaved)}`, color: gold },
  ];
  const boxW = (width - pad * 2 - 24) / 2;
  const boxH = 126;
  stats.forEach((s, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = pad + col * (boxW + 24);
    const by = y + row * (boxH + 20);
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = s.color;
    ctx.font = "700 46px system-ui, sans-serif";
    ctx.fillText(s.value, bx + 28, by + 64);

    ctx.fillStyle = muted;
    ctx.font = "600 20px system-ui, sans-serif";
    ctx.fillText(s.label, bx + 28, by + 100);
  });
  y += boxH * 2 + 76;

  // Arrivals (first names of opted-in members only)
  ctx.fillStyle = emerald;
  ctx.font = "700 28px system-ui, sans-serif";
  ctx.fillText("Home safe", pad, y);
  y += 42;

  ctx.fillStyle = text;
  ctx.font = "500 28px system-ui, sans-serif";
  for (const a of data.arrivals.slice(0, 6)) {
    ctx.fillText(`${a.firstName} · ${formatTimeIst(a.reachedAt)} IST`, pad, y);
    y += 38;
  }
  if (data.unnamedArrivalsCount > 0) {
    ctx.fillStyle = muted;
    ctx.font = "500 24px system-ui, sans-serif";
    ctx.fillText(`+ ${data.unnamedArrivalsCount} opted-out member${data.unnamedArrivalsCount === 1 ? "" : "s"}`, pad, y);
    y += 38;
  }
  y += 26;

  // Buddy pairs (only when both opted in)
  ctx.fillStyle = cyan;
  ctx.font = "700 28px system-ui, sans-serif";
  ctx.fillText("Buddy pairs", pad, y);
  y += 42;

  ctx.fillStyle = text;
  ctx.font = "500 26px system-ui, sans-serif";
  for (const [a, b] of data.buddyPairs.slice(0, 4)) {
    ctx.fillText(`${a} & ${b}`, pad, y);
    y += 36;
  }
  if (data.unnamedPairCount > 0) {
    ctx.fillStyle = muted;
    ctx.font = "500 24px system-ui, sans-serif";
    ctx.fillText(`+ ${data.unnamedPairCount} private pair${data.unnamedPairCount === 1 ? "" : "s"}`, pad, y);
  }

  // Footer
  ctx.fillStyle = muted;
  ctx.font = "500 22px system-ui, sans-serif";
  ctx.fillText("First names of opted-in members only · No phones, locations, or alerts", pad, height - 108);

  const link = document.createElement("a");
  const slug = data.groupName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "night";
  link.download = `afterparty-${slug}-wrapped.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

/** Shared festive display card for both the Live tab summary and public /w/[token] page. */
export function WrappedRecapContent({
  data,
  showImageButton = true,
}: {
  data: NightWrappedData;
  showImageButton?: boolean;
}) {
  return (
    <div className="relative z-10 flex flex-col gap-space-md">
      <div className="flex flex-wrap items-start justify-between gap-space-sm">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Night Wrapped</p>
          <h3 className="font-display text-2xl font-bold text-text">{data.groupName}</h3>
          {(data.venueLabel || data.nightDate) && (
            <p className="text-sm text-muted">
              {[data.venueLabel, data.nightDate].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
        {showImageButton && (
          <Button variant="secondary" className="shrink-0 text-xs" onClick={() => downloadWrappedImage(data)}>
            Save as image
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-space-sm sm:grid-cols-4">
        <div className="rounded-xl border border-success-fill/50 bg-background/60 p-space-sm text-center">
          <span className="block font-display text-xl font-bold text-success tabular-nums">
            {data.reachedCount}/{data.memberCount}
          </span>
          <span className="block text-xs text-muted">Home safe</span>
        </div>
        <div className="rounded-xl border border-info/50 bg-background/60 p-space-sm text-center">
          <span className="block font-display text-xl font-bold text-info tabular-nums">{data.totalCheckIns}</span>
          <span className="block text-xs text-muted">Check-ins</span>
        </div>
        <div className="rounded-xl border border-gold/50 bg-background/60 p-space-sm text-center">
          <span className="block font-display text-xl font-bold text-gold tabular-nums">{data.ridesShared}</span>
          <span className="block text-xs text-muted">Rides shared</span>
        </div>
        <div className="rounded-xl border border-gold/50 bg-background/60 p-space-sm text-center">
          <span className="block font-display text-xl font-bold text-gold tabular-nums">₹{Math.round(data.fareSaved)}</span>
          <span className="block text-xs text-muted">Est. saved</span>
        </div>
      </div>

      <div className="grid gap-space-sm sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-background/50 p-space-sm">
          <h4 className="mb-space-xs text-sm font-semibold text-success">When everyone got home</h4>
          {data.arrivals.length === 0 && data.unnamedArrivalsCount === 0 ? (
            <p className="text-sm text-muted">No arrivals recorded yet.</p>
          ) : (
            <ul className="flex flex-col gap-0.5 text-sm">
              {data.arrivals.map((a, idx) => (
                <li key={`${a.firstName}-${a.reachedAt}-${idx}`} className="flex justify-between gap-space-sm">
                  <span className="truncate text-text">{a.firstName}</span>
                  <span className="shrink-0 text-muted tabular-nums">{formatTimeIst(a.reachedAt)} IST</span>
                </li>
              ))}
              {data.unnamedArrivalsCount > 0 && (
                <li className="text-xs text-muted">
                  + {data.unnamedArrivalsCount} member{data.unnamedArrivalsCount === 1 ? "" : "s"} not listed (opted out)
                </li>
              )}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-border bg-background/50 p-space-sm">
          <h4 className="mb-space-xs text-sm font-semibold text-info">Buddy pairs</h4>
          {data.buddyPairs.length === 0 && data.unnamedPairCount === 0 ? (
            <p className="text-sm text-muted">No buddy pairs recorded.</p>
          ) : (
            <ul className="flex flex-col gap-0.5 text-sm">
              {data.buddyPairs.map(([a, b], idx) => (
                <li key={`${a}-${b}-${idx}`} className="text-text">
                  {a} &amp; {b}
                </li>
              ))}
              {data.unnamedPairCount > 0 && (
                <li className="text-xs text-muted">
                  + {data.unnamedPairCount} private pair{data.unnamedPairCount === 1 ? "" : "s"} (not opted in)
                </li>
              )}
            </ul>
          )}
        </div>
      </div>

      <p className="text-xs text-muted">
        First names of opted-in members only ({data.optedInCount} of {data.memberCount}). No phone numbers, emergency
        contacts, location trails, late counts, or SOS info.
      </p>
    </div>
  );
}

/** Mounted on the Live tab morning summary once everyone is home or the night has ended. */
export function NightWrappedCard({ groupId, refreshKey = 0 }: { groupId: string; refreshKey?: number }) {
  const [reloadTick, setReloadTick] = useState(0);
  const [payload, setPayload] = useState<WrappedApiResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [optInBusy, setOptInBusy] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [shareExpiresAt, setShareExpiresAt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    api<WrappedApiResponse>(`/api/groups/${groupId}/wrapped`)
      .then((res) => {
        if (!active) return;
        setPayload(res);
        setError(null);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [groupId, refreshKey, reloadTick]);

  async function toggleOptIn(next: boolean) {
    setOptInBusy(true);
    setError(null);
    try {
      const uid = await myUserId();
      if (!uid) throw new Error("Sign in first.");
      const { error: dbErr } = await backend().from("profiles").update({ wrapped_opt_in: next }).eq("id", uid);
      if (dbErr) throw new Error(dbErr.message);
      setReloadTick((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOptInBusy(false);
    }
  }

  async function createShareLink() {
    setShareBusy(true);
    setError(null);
    setCopied(false);
    try {
      const res = await api<ShareApiResponse>(`/api/groups/${groupId}/wrapped/share`, { method: "POST" });
      const url = `${window.location.origin}${res.sharePath}`;
      setShareLink(url);
      setShareExpiresAt(res.expiresAt);
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      } catch {
        /* clipboard blocked: link shown for manual copy */
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setShareBusy(false);
    }
  }

  return (
    <Card className="relative flex flex-col gap-space-md overflow-hidden border-gold/70">
      <FireworksLayer />
      {error && (
        <p role="alert" className="relative z-10 text-sm text-danger">
          {error}
        </p>
      )}
      {!payload && !error && <p className="relative z-10 text-sm text-muted">Building your Night Wrapped…</p>}
      {payload && (
        <>
          <WrappedRecapContent data={payload.wrapped} />

          <div className="relative z-10 flex flex-col gap-space-sm border-t border-border pt-space-sm">
            <Switch
              checked={payload.myOptIn}
              disabled={optInBusy}
              onChange={toggleOptIn}
              label="Show my first name in Night Wrapped"
              hint="Off: you're still counted in totals, never named."
            />

            <Button variant="secondary" block onClick={createShareLink} disabled={shareBusy || !payload.ready}>
              {shareBusy ? "Creating link…" : "Share Night Wrapped link"}
            </Button>

            {copied && <p className="text-sm text-success">Copied ✓</p>}
            {shareLink && (
              <div className="flex flex-col gap-space-xs">
                <Input
                  readOnly
                  value={shareLink}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Night Wrapped share link"
                />
                {shareExpiresAt && (
                  <p className="text-xs text-muted">
                    Expires {new Date(shareExpiresAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
