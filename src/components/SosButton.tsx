"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Button, buttonClass, Card, CloseIcon, PhoneIcon } from "./ui";

type SosResponse = {
  ok: boolean;
  silent?: boolean;
  sharePath: string | null;
  shareExpiresAt: string | null;
  sent: number;
  failed: number;
  sids: string[];
  dialNumber: string | null;
};

const EMERGENCY_NUMBER = process.env.NEXT_PUBLIC_EMERGENCY_NUMBER?.trim() || "112";
const GEO_TIMEOUT_MS = 2500;
const SOS_TIMEOUT_MS = 8000;
const DEFAULT_HOLD_MS = 3000;
const DEFAULT_POST_MS = 10_000;
const ABORTED_HOLD_SUPPRESS_MS = 1000;
const RING_RADIUS = 11;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function silentHoldMs(): number {
  const raw = Number(process.env.NEXT_PUBLIC_SILENT_SOS_HOLD_MS);
  return Number.isFinite(raw) && raw >= 500 ? Math.round(raw) : DEFAULT_HOLD_MS;
}

function locationPostMs(): number {
  const raw = Number(process.env.NEXT_PUBLIC_LOCATION_POST_MS);
  return Number.isFinite(raw) && raw >= 2000 ? Math.round(raw) : DEFAULT_POST_MS;
}

function readLocation(): Promise<{ lat: number; lng: number } | undefined> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), GEO_TIMEOUT_MS);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        clearTimeout(timer);
        resolve(undefined);
      },
      { enableHighAccuracy: false, timeout: GEO_TIMEOUT_MS, maximumAge: 60_000 },
    );
  });
}

/** The silent SOS hold, filling up. Calm zone: no sound and no text. */
function HoldRing({ progress, className }: { progress: number; className: string }) {
  const ring = { cx: 14, cy: 14, r: RING_RADIUS, fill: "none", stroke: "currentColor", strokeWidth: 3 };
  return (
    <svg aria-hidden="true" viewBox="0 0 28 28" className={`pointer-events-none -rotate-90 ${className}`}>
      <circle {...ring} strokeOpacity="0.25" />
      <circle
        {...ring}
        strokeLinecap="round"
        strokeDasharray={RING_CIRCUMFERENCE}
        strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress)}
      />
    </svg>
  );
}

/** The same hold on the big button: a ring filling around its edge. */
function HoldOutline({ progress }: { progress: number }) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute -inset-1.5 h-[calc(100%+12px)] w-[calc(100%+12px)] text-danger"
    >
      <rect
        x="1.5"
        y="1.5"
        rx="16"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeDasharray="1"
        strokeDashoffset={1 - progress}
        style={{ width: "calc(100% - 3px)", height: "calc(100% - 3px)" }}
      />
    </svg>
  );
}

/**
 * SOS button:
 * - Tap: creates a share token, alerts buddy + emergency contact via SMS/voice, logs to feed, then dials 112.
 * - Press-and-hold (default 3 s, when enabled in profile): silent SOS — sends SMS + share link and starts
 *   location sharing quietly with a tiny vibration, NO 112 call, NO loud UI, and hidden from the sender's feed.
 *
 * `compact` is the pill in the top bar. Without a `groupId` (no live group) nobody can be alerted: a tap
 * only dials 112, and a silent hold says so instead of dialling.
 */
export function SosButton({
  groupId,
  disabled,
  silentSosEnabled = false,
  consentLocation = false,
  isReached = false,
  compact = false,
  onSent,
  onSilentLocationStart,
  onSilentLocationStop,
}: {
  groupId: string | null;
  disabled?: boolean;
  silentSosEnabled?: boolean;
  consentLocation?: boolean;
  isReached?: boolean;
  compact?: boolean;
  onSent?: () => void;
  onSilentLocationStart?: () => void;
  onSilentLocationStop?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [sharedGroupId, setSharedGroupId] = useState<string | null>(null); // whose share link is active
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);

  const rafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const silentWatchRef = useRef<number | null>(null);
  const lastSilentPostRef = useRef(0);

  const clearHoldTimer = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    holdStartRef.current = null;
    setHoldProgress(0);
  }, []);

  const cancelHold = useCallback(() => {
    if (holdStartRef.current !== null && performance.now() - holdStartRef.current >= ABORTED_HOLD_SUPPRESS_MS) {
      // If the user held past 1 s trying to use silent SOS and let go early, don't accidentally dial 112.
      suppressClickRef.current = true;
    }
    clearHoldTimer();
  }, [clearHoldTimer]);

  const stopSilentWatch = useCallback(() => {
    if (silentWatchRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(silentWatchRef.current);
      silentWatchRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isReached) stopSilentWatch();
  }, [isReached, stopSilentWatch]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopSilentWatch();
    };
  }, [stopSilentWatch]);

  const startSilentLocationSharing = useCallback(() => {
    if (!groupId || !consentLocation || isReached) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    if (silentWatchRef.current !== null) return;

    onSilentLocationStart?.();
    const minInterval = locationPostMs();
    lastSilentPostRef.current = 0;

    silentWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nowMs = Date.now();
        if (nowMs - lastSilentPostRef.current < minInterval) return;
        lastSilentPostRef.current = nowMs;
        api(`/api/groups/${groupId}/location`, {
          method: "POST",
          body: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        }).catch((e: Error) => {
          // The top bar can't see the member's status, so the server's answer ends the sharing.
          if (/consent|reached/i.test(e.message)) {
            stopSilentWatch();
            onSilentLocationStop?.();
          }
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15_000 },
    );
  }, [consentLocation, groupId, isReached, onSilentLocationStart, onSilentLocationStop, stopSilentWatch]);

  const triggerSilentSos = useCallback(async () => {
    if (!groupId) {
      setNote(`Silent SOS works once your group's night is live. Tap SOS to call ${EMERGENCY_NUMBER}.`);
      return;
    }
    // Tiny tactile confirmation only — no sound, no alert banner, no visual change on screen.
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(40);
      } catch {
        /* ignore unsupported vibrate */
      }
    }
    startSilentLocationSharing();
    try {
      const coords = await readLocation();
      await api<SosResponse>(`/api/groups/${groupId}/sos`, {
        method: "POST",
        body: { ...(coords ?? {}), silent: true },
        signal: AbortSignal.timeout(SOS_TIMEOUT_MS),
      });
    } catch {
      // Intentionally silent on the sender's screen.
    }
  }, [groupId, startSilentLocationSharing]);

  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (!silentSosEnabled || disabled || busy) return;
    if (e.button !== 0) return;
    suppressClickRef.current = false;
    clearHoldTimer();
    const duration = silentHoldMs();
    holdStartRef.current = performance.now();

    const tick = (now: number) => {
      if (holdStartRef.current === null) return;
      const ratio = Math.min(1, (now - holdStartRef.current) / duration);
      setHoldProgress(ratio);
      if (ratio >= 1) {
        suppressClickRef.current = true;
        clearHoldTimer();
        void triggerSilentSos();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  async function triggerSos() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (!groupId) {
      window.location.href = `tel:${encodeURIComponent(EMERGENCY_NUMBER)}`;
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    let dialNumber = EMERGENCY_NUMBER;
    try {
      const coords = await readLocation();
      const res = await api<SosResponse>(`/api/groups/${groupId}/sos`, {
        method: "POST",
        body: coords ?? {},
        signal: AbortSignal.timeout(SOS_TIMEOUT_MS),
      });
      dialNumber = res.dialNumber || EMERGENCY_NUMBER;
      setSharedGroupId(res.sharePath ? groupId : null);
      if (res.failed > 0) {
        setNote(`SOS logged (${res.sent} SMS sent, ${res.failed} failed — see Updates). Dialing ${dialNumber}…`);
      } else if (res.sent > 0) {
        setNote(`SOS sent (${res.sent} SMS sent). Dialing ${dialNumber}…`);
      } else {
        setNote(`SOS logged in the app. Dialing ${dialNumber}…`);
      }
      onSent?.();
    } catch (e) {
      setError(`Could not send SOS alert (${(e as Error).message}). Dialing ${dialNumber}…`);
    } finally {
      setBusy(false);
      window.location.href = `tel:${encodeURIComponent(dialNumber)}`;
    }
  }

  async function revokeShares() {
    setRevoking(true);
    setError(null);
    try {
      const res = await api<{ revoked: number }>(`/api/groups/${sharedGroupId}/share/revoke`, { method: "POST" });
      setSharedGroupId(null);
      setNote(res.revoked > 0 ? "Active share link revoked." : "No active share links found.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRevoking(false);
    }
  }

  const feedback = (
    <>
      {sharedGroupId && (
        <Button variant="secondary" block onClick={revokeShares} disabled={revoking}>
          {revoking ? "Revoking…" : "Revoke share link"}
        </Button>
      )}
      {note && (
        <p role="status" className="text-sm text-muted">
          {note}
        </p>
      )}
      {error && (
        <div className="flex flex-col gap-space-xs">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <a href={`tel:${encodeURIComponent(EMERGENCY_NUMBER)}`} className={buttonClass({ variant: "danger", block: true })}>
            Call {EMERGENCY_NUMBER} directly
          </a>
        </div>
      )}
    </>
  );
  const handlers = {
    onClick: triggerSos,
    onPointerDown,
    onPointerUp: cancelHold,
    onPointerLeave: cancelHold,
    onPointerCancel: cancelHold,
    disabled: disabled || busy,
  };

  if (compact) {
    return (
      <div className="flex">
        <Button
          variant="danger"
          pill
          aria-label={groupId ? `SOS: alert & call ${EMERGENCY_NUMBER}` : `SOS: call ${EMERGENCY_NUMBER}`}
          className="select-none touch-manipulation"
          {...handlers}
        >
          {holdProgress > 0 ? <HoldRing progress={holdProgress} className="h-5 w-5" /> : <PhoneIcon />}
          {busy ? "Sending…" : "SOS"}
        </Button>
        {(sharedGroupId || note || error) && (
          <Card className="absolute right-space-md top-full flex w-72 flex-col gap-space-sm">
            {feedback}
            {(note || error) && (
              <Button
                variant="secondary"
                block
                onClick={() => {
                  setNote(null);
                  setError(null);
                }}
              >
                <CloseIcon className="h-4 w-4" />
                Dismiss
              </Button>
            )}
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="relative z-10 flex flex-col gap-space-xs">
      <Button
        variant="danger"
        block
        className="relative min-h-14 select-none touch-manipulation text-base tracking-wide"
        {...handlers}
      >
        {holdProgress > 0 && <HoldOutline progress={holdProgress} />}
        <PhoneIcon />
        <span>{busy ? "Sending SOS…" : `SOS: alert & call ${EMERGENCY_NUMBER}`}</span>
      </Button>
      {feedback}
    </div>
  );
}
