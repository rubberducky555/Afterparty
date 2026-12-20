"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useEffect, useId, useState } from "react";
import { cn, memberColour, memberInitial, PenguinMark, SnowflakeIcon, type MemberMark } from "./ui";

/*
 * The winter set (specs: .claude/skills/afterparty-ui/references/winter-effects.md).
 * Never use any of it on SOS, the Fake call screen, /s/[token] or the escalation card.
 */

/** Repeatable 0–1 noise, so the server and the browser draw the same sky. */
function noise(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const STARS = Array.from({ length: 48 }, (_, i) => ({
  x: `${(noise(i) * 100).toFixed(1)}%`,
  y: `${(noise(i + 100) * 100).toFixed(1)}%`,
  r: [0.6, 0.8, 1, 1.2][i % 4],
  opacity: [0.35, 0.5, 0.7][i % 3],
}));

/** Faint, still stars behind a whole screen. Dark theme only. */
export function NightSky() {
  return (
    <svg aria-hidden="true" className="dark-only pointer-events-none fixed inset-0 -z-10 h-full w-full fill-text">
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={s.opacity} />
      ))}
    </svg>
  );
}

/** Crescent moon, dark theme only. Place it top right with `className`, clear of every control. */
export function Moon({ className }: { className?: string }) {
  const mask = useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 26 26" className={cn("dark-only pointer-events-none h-[26px] w-[26px]", className)}>
      <mask id={mask}>
        <circle cx="13" cy="13" r="13" fill="white" />
        <circle cx="19" cy="8" r="11.5" fill="black" />
      </mask>
      <circle cx="13" cy="13" r="13" mask={`url(#${mask})`} style={{ fill: "var(--moon)" }} />
    </svg>
  );
}

/** Two still bands of light filling their nearest positioned parent (the group header), dark theme only. Only for Live and Everyone home. */
export function Aurora({ className }: { className?: string }) {
  const gradient = useId();
  const fill = `url(#${gradient})`;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 390 190"
      preserveAspectRatio="none"
      className={cn("dark-only pointer-events-none absolute inset-x-0 top-0 -z-10 h-full w-full", className)}
    >
      <defs>
        <linearGradient id={gradient}>
          <stop offset="0" stopOpacity="0" style={{ stopColor: "var(--aurora-a)" }} />
          <stop offset="0.4" stopOpacity="0.22" style={{ stopColor: "var(--aurora-a)" }} />
          <stop offset="0.75" stopOpacity="0.2" style={{ stopColor: "var(--aurora-b)" }} />
          <stop offset="1" stopOpacity="0" style={{ stopColor: "var(--aurora-b)" }} />
        </linearGradient>
      </defs>
      <path
        d="M-20 150 C 80 70, 160 170, 250 100 S 380 60, 420 110 L 420 140 C 360 100, 300 150, 230 140 S 90 130, -20 190 Z"
        fill={fill}
      />
      <path
        d="M-20 120 C 90 60, 180 140, 270 80 S 380 50, 420 80 L 420 95 C 340 70, 280 120, 200 112 S 60 110, -20 140 Z"
        fill={fill}
        opacity="0.6"
      />
    </svg>
  );
}

/** Slow snow filling its nearest positioned parent. `fast` is only for the shaken snow globe. */
export function Snowfall({ count = 16, fast = false, className }: { count?: number; fast?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("snowfall pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {Array.from({ length: count }, (_, i) => {
        const size = [2, 2.5, 3, 3.5][i % 4];
        const y = Math.round(noise(i + 200) * 100);
        const duration = fast ? 2 + noise(i + 300) * 3 : 9 + noise(i + 300) * 9;
        return (
          <span
            key={i}
            className="snowflake"
            style={
              {
                "--y": y,
                top: `${y}%`,
                left: `${(noise(i + 400) * 100).toFixed(1)}%`,
                width: size,
                height: size,
                opacity: [0.35, 0.5, 0.7][i % 3],
                animationDuration: `${duration.toFixed(1)}s`,
                animationDelay: `${(-noise(i + 500) * duration).toFixed(1)}s`,
              } as CSSProperties
            }
          />
        );
      })}
    </span>
  );
}

const NEW_YEAR = "2027-01-01T00:00:00+05:30";
const NEW_YEAR_ENDS_MS = Date.parse("2027-01-02T00:00:00+05:30");

function countdownCells(leftMs: number): { value: string; label: string }[] {
  const totalSec = Math.floor(leftMs / 1000);
  const days = Math.floor(totalSec / 86_400);
  const pad = (n: number) => String(n).padStart(2, "0");
  return [
    ...(days > 0 ? [{ value: String(days), label: "days" }] : []),
    { value: pad(Math.floor((totalSec % 86_400) / 3600)), label: "hours" },
    { value: pad(Math.floor((totalSec % 3600) / 60)), label: "min" },
    { value: pad(totalSec % 60), label: "sec" },
  ];
}

const UNMOUNTED_CELLS = ["days", "hours", "min", "sec"].map((label) => ({ value: "--", label }));

/**
 * Countdown card. With `party`, it counts down to that start time and disappears once it passes (the
 * caller then shows "Night is on"); `href` makes the card a link to the group. Without `party`, it
 * counts down to New Year in IST, greets 2027, and disappears after 1 January.
 */
export function MidnightCountdown({
  party,
  className,
}: {
  party?: { startsAt: string; label: string; href?: string };
  className?: string;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const kickoff = setTimeout(() => setNowMs(Date.now()), 0);
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(id);
    };
  }, []);

  const leftMs = nowMs === null ? null : Date.parse(party?.startsAt ?? NEW_YEAR) - nowMs;
  const done = leftMs !== null && leftMs <= 0;
  if (done && (party || nowMs! >= NEW_YEAR_ENDS_MS)) return null;

  const card = cn("relative block overflow-hidden rounded-card border border-warning/40 bg-surface p-space-md text-center", className);
  const content = (
    <>
      <span aria-hidden="true" className="light-edge absolute inset-x-0 top-0" />
      {done ? (
        <span className="block font-display text-2xl font-semibold">Welcome, 2027 · Stay safe</span>
      ) : (
        <>
          <span className="block text-xs font-semibold tracking-[0.14em] text-warning">
            {party?.label ?? "COUNTDOWN TO 2027 · IST"}
          </span>
          <span className="mx-auto mt-space-sm flex max-w-md">
            {(leftMs === null ? UNMOUNTED_CELLS : countdownCells(leftMs)).map((c) => (
              <span key={c.label} className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block font-display text-3xl font-semibold tabular-nums",
                    c.label === "sec" && "text-warning",
                  )}
                >
                  {c.value}
                </span>
                <span className="block text-xs text-muted">{c.label}</span>
              </span>
            ))}
          </span>
        </>
      )}
      {!party && (
        <span className="mt-space-sm block text-sm text-muted">Our night ends when the last friend reaches home.</span>
      )}
    </>
  );

  return party?.href ? (
    <Link href={party.href} className={cn(card, "pressable")}>
      {content}
    </Link>
  ) : (
    <div className={card}>{content}</div>
  );
}

/** One slot per member: a penguin in their scarf once home. `justHomeId` pops in (they just tapped Reached). */
export function Huddle({ members, justHomeId }: { members: readonly MemberMark[]; justHomeId?: string | null }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-space-sm">
      <ul aria-label="Who's home" className="flex flex-wrap items-end gap-space-sm">
        {members.map((m) => (
          <li key={m.id} className="flex">
            <span className="sr-only">
              {m.name}, {m.home ? "home" : "not home yet"}
            </span>
            {m.home ? (
              <span className={cn("flex", m.id === justHomeId && "huddle-pop")}>
                <PenguinMark scarf={memberColour(m.seat)} className="h-[34px] w-[34px]" />
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="flex h-[38px] w-[34px] items-center justify-center rounded-t-full rounded-b-lg border-[1.5px] border-dashed border-control text-xs font-semibold text-muted"
              >
                {memberInitial(m.name)}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="min-w-32 flex-1 text-right text-xs text-muted">The huddle grows as friends get home</p>
    </div>
  );
}

/** Night Wrapped's public huddle: one penguin per person home. Decorative, so show the "Home safe" count with it. */
export function RecapHuddle({ count, className }: { count: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex flex-wrap items-end justify-center gap-space-sm", className)}>
      {Array.from({ length: count }, (_, i) => (
        <PenguinMark key={i} scarf={memberColour(i)} className="h-11 w-11" />
      ))}
    </span>
  );
}

const BURST = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * 2 * Math.PI;
  const distance = 70 + (i % 3) * 22;
  return {
    dx: `${Math.round(Math.cos(angle) * distance)}px`,
    dy: `${Math.round(Math.sin(angle) * distance * 0.7)}px`,
    size: 12 + (i % 4) * 2,
    delay: `${i * 40}ms`,
  };
});

/** How long to keep `SnowBurst` active: 1.2 s plus the last flake's delay. */
export const SNOW_BURST_MS = 1700;

/** A ring of snowflakes when someone taps Reached. */
export function SnowBurst({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none relative h-0 w-full overflow-visible">
      {BURST.map((f, i) => (
        <span
          key={i}
          className="snow-burst absolute left-1/2 flex text-snow"
          style={
            { "--dx": f.dx, "--dy": f.dy, width: f.size, height: f.size, animationDelay: f.delay } as CSSProperties
          }
        >
          <SnowflakeIcon className="h-full w-full" />
        </span>
      ))}
    </div>
  );
}

const GLOBE_PENGUIN_SIZES = [30, 38, 46, 38, 30];
const GLOBE_SETTLE_MS = 5000;

/** The Everyone home snow globe. Tapping rocks it and stirs up the snow for a few seconds. Say "Tap the globe to shake it" near it. */
export function SnowGlobe({ members }: { members: readonly Pick<MemberMark, "id" | "seat">[] }) {
  const [shakes, setShakes] = useState(0);
  const [snowing, setSnowing] = useState(false);

  useEffect(() => {
    if (shakes === 0) return;
    const timer = setTimeout(() => setSnowing(false), GLOBE_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [shakes]);

  return (
    <button
      type="button"
      aria-label="Shake the snow globe"
      onClick={() => {
        setShakes((n) => n + 1);
        setSnowing(true);
      }}
      className="flex flex-col items-center rounded-card"
    >
      {/* A new key restarts the rocking on every tap */}
      <span key={shakes} className={cn("flex flex-col items-center", shakes > 0 && "globe-rock")}>
        <span className="relative block h-[214px] w-[214px] overflow-hidden rounded-full border-2 border-info/45 bg-tint">
          <Snowfall count={snowing ? 46 : 16} fast={snowing} />
          <span className="absolute inset-x-[-20px] bottom-[-46px] h-24 rounded-[50%] bg-penguin-belly opacity-90" />
          <span className="absolute inset-x-0 bottom-[30px] flex items-end justify-center">
            {members.slice(0, GLOBE_PENGUIN_SIZES.length).map((m, i) => (
              <span key={m.id} className="penguin-sway flex" style={{ animationDelay: `${i * 0.35}s` }}>
                <span style={{ width: GLOBE_PENGUIN_SIZES[i], height: GLOBE_PENGUIN_SIZES[i] }}>
                  <PenguinMark scarf={memberColour(m.seat)} className="h-full w-full" />
                </span>
              </span>
            ))}
          </span>
          <svg aria-hidden="true" viewBox="0 0 214 214" className="absolute inset-0 h-full w-full" fill="none">
            <path d="M28 92 A 82 82 0 0 1 84 30" style={{ stroke: "var(--penguin-belly)" }} strokeWidth="3" strokeLinecap="round" opacity="0.35" />
          </svg>
        </span>
        <span className="relative -mt-2 block h-[26px] w-[156px] rounded-t-[6px] rounded-b-[14px] border bg-raised" />
      </span>
    </button>
  );
}
