"use client";

import type { CSSProperties } from "react";
import { useEffect, useState } from "react";

const TARGET_MIDNIGHT_MS = Date.parse("2027-01-01T00:00:00+05:30");

const SNOWFLAKES = [
  { left: "4%", size: 3, duration: "13s", delay: "-2s" },
  { left: "12%", size: 4, duration: "16s", delay: "-8s" },
  { left: "21%", size: 3, duration: "14s", delay: "-4s" },
  { left: "32%", size: 5, duration: "18s", delay: "-11s" },
  { left: "44%", size: 3, duration: "15s", delay: "-6s" },
  { left: "56%", size: 4, duration: "17s", delay: "-1s" },
  { left: "67%", size: 3, duration: "13.5s", delay: "-9s" },
  { left: "77%", size: 4, duration: "19s", delay: "-5s" },
  { left: "86%", size: 3, duration: "14.5s", delay: "-12s" },
  { left: "94%", size: 4, duration: "16.5s", delay: "-3s" },
];

const STARS = [
  { top: "14%", left: "5%", size: 3, delay: "0s" },
  { top: "28%", left: "11%", size: 2, delay: "1.4s" },
  { top: "62%", left: "6%", size: 3, delay: "2.3s" },
  { top: "18%", left: "91%", size: 3, delay: "0.7s" },
  { top: "40%", left: "95%", size: 2, delay: "1.9s" },
  { top: "74%", left: "92%", size: 3, delay: "2.9s" },
];

const STRING_LIGHTS = [
  { color: "bg-gold", delay: "0s" },
  { color: "bg-danger-fill", delay: "0.4s" },
  { color: "bg-info", delay: "0.8s" },
  { color: "bg-success-fill", delay: "1.2s" },
  { color: "bg-violet", delay: "1.6s" },
  { color: "bg-gold", delay: "2.0s" },
  { color: "bg-danger-fill", delay: "0.6s" },
  { color: "bg-info", delay: "1.0s" },
  { color: "bg-success-fill", delay: "1.4s" },
  { color: "bg-violet", delay: "0.2s" },
  { color: "bg-gold", delay: "1.1s" },
  { color: "bg-danger-fill", delay: "1.7s" },
  { color: "bg-info", delay: "0.5s" },
  { color: "bg-success-fill", delay: "2.2s" },
];

const CONFETTI = [
  { tx: "-74px", ty: "-68px", rot: "-45deg", bg: "bg-gold" },
  { tx: "-48px", ty: "-96px", rot: "60deg", bg: "bg-danger-fill" },
  { tx: "-18px", ty: "-88px", rot: "-30deg", bg: "bg-info" },
  { tx: "12px", ty: "-98px", rot: "75deg", bg: "bg-gold" },
  { tx: "46px", ty: "-82px", rot: "-55deg", bg: "bg-success-fill" },
  { tx: "76px", ty: "-60px", rot: "40deg", bg: "bg-violet" },
  { tx: "-62px", ty: "-28px", rot: "85deg", bg: "bg-gold" },
  { tx: "64px", ty: "-26px", rot: "-70deg", bg: "bg-danger-fill" },
  { tx: "-32px", ty: "-44px", rot: "25deg", bg: "bg-info" },
  { tx: "32px", ty: "-42px", rot: "-35deg", bg: "bg-gold" },
];

/** Original minimal spark/star brand mark for AfterParty header. */
export function AfterPartyLogo() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="10" className="fill-surface stroke-gold/70" strokeWidth="1.5" />
      <path d="M16 6l2.4 7.6L26 16l-7.6 2.4L16 26l-2.4-7.6L6 16l7.6-2.4L16 6Z" className="fill-gold" />
      <circle cx="24" cy="8" r="2" className="fill-danger-fill" />
    </svg>
  );
}

/**
 * Full-page festive background: corner aurora/firework glows, drifting snowflakes, twinkling stars,
 * and quiet low-opacity geometric holiday art on large screens (never reduces text contrast).
 */
export function SnowBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="corner-glow-tl" />
      <div className="corner-glow-tr" />
      <div className="corner-glow-br" />

      {STARS.map((s, i) => (
        <span
          key={`star-${i}`}
          className="star-dot"
          style={{
            top: s.top,
            left: s.left,
            width: `${s.size}px`,
            height: `${s.size}px`,
            animationDelay: s.delay,
          }}
        />
      ))}

      {SNOWFLAKES.map((f, i) => (
        <span
          key={`snow-${i}`}
          className="snowflake"
          style={{
            left: f.left,
            width: `${f.size}px`,
            height: `${f.size}px`,
            animationDuration: f.duration,
            animationDelay: f.delay,
          }}
        />
      ))}

      {/* Quiet low-opacity "2027" watermark outline behind desktop/widescreen margins */}
      <svg
        viewBox="0 0 900 220"
        className="fixed bottom-4 left-1/2 hidden w-[min(92vw,1200px)] -translate-x-1/2 opacity-[0.06] lg:block"
        fill="none"
      >
        <text
          x="50%"
          y="78%"
          textAnchor="middle"
          stroke="currentColor"
          strokeWidth="2.5"
          className="fill-none font-display text-[170px] font-bold tracking-[0.14em] text-gold"
        >
          2027
        </text>
      </svg>

      {/* Quiet geometric gift box (bottom-left margin, large screens) */}
      <svg viewBox="0 0 120 120" className="fixed bottom-12 left-6 hidden h-28 w-28 opacity-[0.09] xl:block" fill="none">
        <rect x="20" y="48" width="80" height="54" rx="8" stroke="currentColor" strokeWidth="2.5" className="text-gold" />
        <rect x="14" y="34" width="92" height="16" rx="5" stroke="currentColor" strokeWidth="2.5" className="text-danger-fill" />
        <line x1="60" y1="34" x2="60" y2="102" stroke="currentColor" strokeWidth="2.5" className="text-gold" />
        <path d="M60 34C50 18 34 18 36 30C38 35 50 34 60 34ZM60 34C70 18 86 18 84 30C82 35 70 34 60 34Z" stroke="currentColor" strokeWidth="2.5" className="text-danger-fill" />
      </svg>

      {/* Quiet geometric baubles (top-right margin, large screens) */}
      <svg viewBox="0 0 120 150" className="fixed right-6 top-28 hidden h-36 w-28 opacity-[0.09] xl:block" fill="none">
        <line x1="42" y1="0" x2="42" y2="44" stroke="currentColor" strokeWidth="1.8" className="text-gold" />
        <rect x="35" y="42" width="14" height="8" rx="2" stroke="currentColor" strokeWidth="1.8" className="text-gold" />
        <circle cx="42" cy="76" r="26" stroke="currentColor" strokeWidth="2.2" className="text-info" />
        <path d="M18 76h48" stroke="currentColor" strokeWidth="1.8" strokeDasharray="4 4" className="text-gold" />

        <line x1="88" y1="0" x2="88" y2="66" stroke="currentColor" strokeWidth="1.8" className="text-gold" />
        <rect x="82" y="64" width="12" height="7" rx="2" stroke="currentColor" strokeWidth="1.8" className="text-gold" />
        <circle cx="88" cy="94" r="22" stroke="currentColor" strokeWidth="2.2" className="text-danger-fill" />
        <circle cx="88" cy="94" r="8" stroke="currentColor" strokeWidth="1.6" className="text-gold" />
      </svg>
    </div>
  );
}

/** Tiny decorative string-light dots spanning full width of the header. */
export function StringLights() {
  return (
    <div aria-hidden="true" className="flex w-full items-center justify-around px-space-sm pt-space-xs">
      {STRING_LIGHTS.map((light, i) => (
        <span
          key={i}
          className={`string-dot h-2 w-2 rounded-full ${light.color} ${i >= 9 ? "hidden md:inline-block" : ""}`}
          style={{ animationDelay: light.delay }}
        />
      ))}
    </div>
  );
}

function countdownParts(nowMs: number) {
  const diff = Math.max(0, TARGET_MIDNIGHT_MS - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86_400);
  const hours = Math.floor((totalSec % 86_400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return { done: diff === 0, days, hours: pad(hours), mins: pad(mins), secs: pad(secs) };
}

/**
 * Hero countdown to midnight 31 Dec (IST).
 * Days, hours, minutes and seconds are rendered in separate blocks, each with its label directly underneath.
 */
export function MidnightCountdown({ className = "" }: { className?: string }) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const kickoff = setTimeout(() => setNowMs(Date.now()), 0);
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(id);
    };
  }, []);

  const t = nowMs === null ? null : countdownParts(nowMs);
  const blocks =
    t === null
      ? [
          { value: "--", label: "days", tone: "text-text" },
          { value: "--", label: "hrs", tone: "text-text" },
          { value: "--", label: "min", tone: "text-text" },
          { value: "--", label: "sec", tone: "text-info" },
        ]
      : [
          ...(t.days > 0 ? [{ value: String(t.days), label: "days", tone: "text-text" }] : []),
          { value: t.hours, label: "hrs", tone: "text-text" },
          { value: t.mins, label: "min", tone: "text-text" },
          { value: t.secs, label: "sec", tone: "text-info" },
        ];

  return (
    <div
      className={`aurora-hero overflow-hidden rounded-2xl px-space-sm py-space-md text-center md:px-space-lg md:py-space-lg ${className}`}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">
        {t?.done ? "Happy New Year · Stay safe" : "Countdown to 2027 · IST"}
      </p>

      {t?.done ? (
        <p className="mt-space-xs font-display text-2xl font-bold text-text md:text-4xl">Welcome, 2027 ✨</p>
      ) : (
        <div className="mx-auto mt-space-sm flex max-w-lg items-stretch justify-center gap-space-xs sm:gap-space-sm md:gap-space-md">
          {blocks.map((b) => (
            <div
              key={b.label}
              className="flex min-w-[66px] flex-1 flex-col items-center justify-center rounded-xl border border-gold/30 bg-background/65 px-space-xs py-space-sm sm:min-w-[78px] md:min-w-[96px] md:py-space-md"
            >
              <span className={`font-display text-2xl font-bold leading-none tabular-nums sm:text-3xl md:text-4xl ${b.tone}`}>
                {b.value}
              </span>
              <span className="mt-space-xs text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                {b.label}
              </span>
            </div>
          ))}
        </div>
      )}

      <p className="mt-space-sm text-xs text-muted md:text-sm">
        Our night ends when the last friend reaches home.
      </p>
    </div>
  );
}

/** Gold-and-cranberry confetti burst when someone taps "Reached ✓". */
export function ConfettiBurst({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none relative h-0 w-full overflow-visible">
      {CONFETTI.map((p, i) => (
        <span
          key={i}
          className={`confetti-piece ${p.bg}`}
          style={
            {
              "--tx": p.tx,
              "--ty": p.ty,
              "--rot": p.rot,
              animationDelay: `${(i % 4) * 35}ms`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Gentle firework rings behind the morning "Everyone's home ✓" banner. */
export function FireworksLayer() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
      <span className="firework-burst -top-3 left-4" style={{ animationDelay: "0s" }} />
      <span className="firework-burst -bottom-4 right-5 border-info" style={{ animationDelay: "1.1s" }} />
      <span className="firework-burst right-16 top-2 border-danger-fill" style={{ animationDelay: "1.8s" }} />
    </div>
  );
}

/** Original minimal SVG illustration for empty rides state. */
export function EmptyRidesIllustration() {
  return (
    <svg viewBox="0 0 120 72" className="mx-auto h-16 w-28" fill="none" aria-hidden="true">
      <circle cx="96" cy="18" r="10" className="fill-gold/25 stroke-gold" strokeWidth="1.5" />
      <path d="M22 46h76l-8-14a8 8 0 0 0-7-4H40a8 8 0 0 0-7 4l-11 14Z" className="fill-violet/25 stroke-info" strokeWidth="2" strokeLinejoin="round" />
      <rect x="16" y="45" width="88" height="11" rx="5.5" className="fill-surface stroke-gold" strokeWidth="1.8" />
      <circle cx="34" cy="56" r="7" className="fill-background stroke-text" strokeWidth="2" />
      <circle cx="86" cy="56" r="7" className="fill-background stroke-text" strokeWidth="2" />
      <path d="M18 16l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z" className="fill-gold" />
    </svg>
  );
}

/** Original minimal SVG illustration for empty groups state. */
export function EmptyGroupsIllustration() {
  return (
    <svg viewBox="0 0 120 68" className="mx-auto h-14 w-28" fill="none" aria-hidden="true">
      <circle cx="60" cy="34" r="22" className="fill-violet/20 stroke-gold" strokeWidth="1.5" strokeDasharray="4 4" />
      <path d="M60 14l4 11 11 4-11 4-4 11-4-11-11-4 11-4 4-11Z" className="fill-gold/85" />
      <circle cx="28" cy="24" r="3" className="fill-info" />
      <circle cx="94" cy="44" r="3.5" className="fill-danger-fill" />
      <circle cx="90" cy="20" r="2.5" className="fill-success-fill" />
    </svg>
  );
}
