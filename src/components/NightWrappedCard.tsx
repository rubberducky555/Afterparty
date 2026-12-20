"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { backend, myUserId } from "@/lib/backend";
import { formatIst, formatTimeIst } from "@/lib/time";
import type { NightWrappedData } from "@/lib/wrapped";
import { Moon, Snowfall } from "./FestiveEffects";
import { Button, Card, cn, Input, memberColour, Switch } from "./ui";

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

/** Render a crisp 1080x1350 PNG recap card using the theme's CSS custom properties and fonts. */
function downloadWrappedImage(data: NightWrappedData): void {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const bg = readToken("--background", "#0b1226");
  const surface = readToken("--surface", "#141c36");
  const border = readToken("--border", "#243150");
  const text = readToken("--text", "#eef2f8");
  const muted = readToken("--muted", "#9eacc4");
  const gold = readToken("--warning", "#f2b84b");
  const ice = readToken("--info", "#8cc4f0");
  const green = readToken("--success", "#86d39b");
  const snow = readToken("--snow", "#c9d8ee");
  const sans = readToken("--font-sans", "system-ui, sans-serif");
  const display = readToken("--font-display", "system-ui, sans-serif");
  const dark = document.documentElement.dataset.theme !== "light";

  // A still winter night: a plain sky, a little snow, and the moon in the dark theme
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Inner card border
  ctx.strokeStyle = border;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(64, 64, width - 128, height - 128, 36);
  ctx.stroke();

  ctx.fillStyle = surface;
  ctx.beginPath();
  ctx.roundRect(66, 66, width - 132, height - 132, 34);
  ctx.fill();

  ctx.fillStyle = snow;
  for (let i = 0; i < 40; i++) {
    ctx.globalAlpha = [0.15, 0.25, 0.35][i % 3]; // faint, as the text is drawn over it
    ctx.beginPath();
    ctx.arc(66 + ((i * 397) % (width - 132)), 66 + ((i * 229) % (height - 132)), 2 + (i % 4), 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (dark) {
    ctx.fillStyle = readToken("--moon", "#f3e9cf");
    ctx.beginPath();
    ctx.arc(width - 152, 160, 40, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = surface;
    ctx.beginPath();
    ctx.arc(width - 134, 145, 35, 0, 2 * Math.PI);
    ctx.fill();
  }

  const pad = 112;
  let y = 152;

  ctx.fillStyle = gold;
  ctx.font = `600 28px ${sans}`;
  ctx.fillText("AFTERPARTY · NIGHT WRAPPED", pad, y);
  y += 72;

  ctx.fillStyle = text;
  ctx.font = `700 56px ${display}`;
  ctx.fillText(data.groupName.slice(0, 28), pad, y);
  y += 48;

  if (data.venueLabel || data.nightDate) {
    ctx.fillStyle = muted;
    ctx.font = `500 28px ${sans}`;
    const meta = [data.venueLabel, data.nightDate].filter(Boolean).join(" · ");
    ctx.fillText(meta.slice(0, 48), pad, y);
    y += 56;
  } else {
    y += 28;
  }

  // Stat boxes
  const stats = [
    { label: "HOME SAFE", value: `${data.reachedCount}/${data.memberCount}`, color: green },
    { label: "CHECK-INS", value: `${data.totalCheckIns}`, color: text },
    { label: "RIDES SHARED", value: `${data.ridesShared}`, color: text },
    { label: "EST. SAVED", value: `₹${Math.round(data.fareSaved)}`, color: text },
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
    ctx.font = `600 46px ${display}`;
    ctx.fillText(s.value, bx + 28, by + 64);

    ctx.fillStyle = muted;
    ctx.font = `600 20px ${sans}`;
    ctx.fillText(s.label, bx + 28, by + 100);
  });
  y += boxH * 2 + 76;

  // Arrivals (first names of opted-in members only)
  ctx.fillStyle = green;
  ctx.font = `700 28px ${sans}`;
  ctx.fillText("Home safe", pad, y);
  y += 42;

  ctx.fillStyle = text;
  ctx.font = `500 28px ${sans}`;
  for (const a of data.arrivals.slice(0, 6)) {
    ctx.fillText(`${a.firstName} · ${formatTimeIst(a.reachedAt)} IST`, pad, y);
    y += 38;
  }
  if (data.unnamedArrivalsCount > 0) {
    ctx.fillStyle = muted;
    ctx.font = `500 24px ${sans}`;
    ctx.fillText(`+ ${data.unnamedArrivalsCount} opted-out member${data.unnamedArrivalsCount === 1 ? "" : "s"}`, pad, y);
    y += 38;
  }
  y += 26;

  // Buddy pairs (only when both opted in)
  ctx.fillStyle = ice;
  ctx.font = `700 28px ${sans}`;
  ctx.fillText("Buddy pairs", pad, y);
  y += 42;

  ctx.fillStyle = text;
  ctx.font = `500 26px ${sans}`;
  for (const [a, b] of data.buddyPairs.slice(0, 4)) {
    ctx.fillText(`${a} & ${b}`, pad, y);
    y += 36;
  }
  if (data.unnamedPairCount > 0) {
    ctx.fillStyle = muted;
    ctx.font = `500 24px ${sans}`;
    ctx.fillText(`+ ${data.unnamedPairCount} private pair${data.unnamedPairCount === 1 ? "" : "s"}`, pad, y);
  }

  // Footer
  ctx.fillStyle = muted;
  ctx.font = `500 22px ${sans}`;
  ctx.fillText("First names of opted-in members only · No phones, locations, or alerts", pad, height - 108);

  const link = document.createElement("a");
  const slug = data.groupName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "night";
  link.download = `afterparty-${slug}-wrapped.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function StatTile({ value, label, className }: { value: string | number; label: string; className?: string }) {
  return (
    <div className="rounded-lg border bg-raised p-space-sm text-center">
      <span className={cn("block font-display text-xl font-semibold tabular-nums", className)}>{value}</span>
      <span className="block text-xs text-muted">{label}</span>
    </div>
  );
}

/**
 * Shared recap for both the Live tab summary and the public /w/[token] page. `seatByName` (first name →
 * seat) adds scarf-colour dots to the buddy pairs; the public page doesn't have it. `asPage` makes the
 * group name the page's h1.
 */
export function WrappedRecapContent({
  data,
  showImageButton = true,
  seatByName,
  asPage = false,
}: {
  data: NightWrappedData;
  showImageButton?: boolean;
  seatByName?: ReadonlyMap<string, number>;
  asPage?: boolean;
}) {
  const Title = asPage ? "h1" : "h3";
  const Section = asPage ? "h2" : "h4";
  const buddy = (name: string) => {
    const seat = seatByName?.get(name);
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        {seat !== undefined && (
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ background: memberColour(seat) }}
          />
        )}
        <span className="min-w-0 break-words">{name}</span>
      </span>
    );
  };

  return (
    <div className="relative z-10 flex flex-col gap-space-md">
      <div className="min-w-0 pr-space-xl">
        <p className="text-xs font-semibold text-muted">Night Wrapped</p>
        <Title className="text-2xl font-bold break-words">{data.groupName}</Title>
        {(data.venueLabel || data.nightDate) && (
          <p className="text-sm text-muted">{[data.venueLabel, data.nightDate].filter(Boolean).join(" · ")}</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-space-sm sm:grid-cols-4">
        <StatTile value={`${data.reachedCount}/${data.memberCount}`} label="Home safe" className="text-success" />
        <StatTile value={data.totalCheckIns} label="Check-ins" />
        <StatTile value={data.ridesShared} label="Rides shared" />
        <StatTile value={`₹${Math.round(data.fareSaved)}`} label="Est. saved" />
      </div>

      <div className="grid gap-space-md sm:grid-cols-2">
        <div>
          <Section className="mb-space-xs font-sans text-sm font-semibold tracking-normal">When everyone got home</Section>
          {data.arrivals.length === 0 && data.unnamedArrivalsCount === 0 ? (
            <p className="text-sm text-muted">No arrivals recorded yet.</p>
          ) : (
            <ul className="flex flex-col gap-0.5 text-sm">
              {data.arrivals.map((a, idx) => (
                <li key={`${a.firstName}-${a.reachedAt}-${idx}`} className="flex justify-between gap-space-sm">
                  <span className="truncate">{a.firstName}</span>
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

        <div>
          <Section className="mb-space-xs font-sans text-sm font-semibold tracking-normal">Buddy pairs</Section>
          {data.buddyPairs.length === 0 && data.unnamedPairCount === 0 ? (
            <p className="text-sm text-muted">No buddy pairs recorded.</p>
          ) : (
            <ul className="flex flex-col gap-0.5 text-sm">
              {data.buddyPairs.map(([a, b], idx) => (
                <li key={`${a}-${b}-${idx}`} className="flex flex-wrap items-center gap-x-1.5">
                  {buddy(a)} &amp; {buddy(b)}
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

      {showImageButton && (
        <Button variant="secondary" block onClick={() => downloadWrappedImage(data)}>
          Save as image
        </Button>
      )}
    </div>
  );
}

/** Mounted on the Live tab morning summary once everyone is home or the night has ended. */
export function NightWrappedCard({
  groupId,
  refreshKey = 0,
  seatByName,
}: {
  groupId: string;
  refreshKey?: number;
  seatByName?: ReadonlyMap<string, number>;
}) {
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
    <Card className="relative flex flex-col gap-space-md overflow-hidden">
      <Snowfall count={10} />
      <Moon className="absolute top-space-md right-space-md" />
      {error && (
        <p role="alert" className="relative z-10 text-sm text-danger">
          {error}
        </p>
      )}
      {!payload && !error && <p className="relative z-10 text-sm text-muted">Building your Night Wrapped…</p>}
      {payload && (
        <>
          <WrappedRecapContent data={payload.wrapped} seatByName={seatByName} />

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
                    Expires {formatIst(shareExpiresAt)} IST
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
