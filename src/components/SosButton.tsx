"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Button, buttonClass } from "./ui";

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

/**
 * SOS button:
 * - Tap: creates a share token, alerts buddy + emergency contact via SMS/voice, logs to feed, then dials 112.
 * - Press-and-hold (default 3 s, when enabled in profile): silent SOS — sends SMS + share link and starts
 *   location sharing quietly with a tiny vibration, NO 112 call, NO loud UI, and hidden from the sender's feed.
 */
export function SosButton({
  groupId,
  disabled,
  silentSosEnabled = false,
  consentLocation = false,
  isReached = false,
  onSent,
  onSilentLocationStart,
}: {
  groupId: string;
  disabled?: boolean;
  silentSosEnabled?: boolean;
  consentLocation?: boolean;
  isReached?: boolean;
  onSent?: () => void;
  onSilentLocationStart?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [hasActiveShare, setHasActiveShare] = useState(false);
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
    if (!consentLocation || isReached) return;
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
        }).catch(() => {});
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15_000 },
    );
  }, [consentLocation, groupId, isReached, onSilentLocationStart]);

  const triggerSilentSos = useCallback(async () => {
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
      setHasActiveShare(Boolean(res.sharePath));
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
      const res = await api<{ revoked: number }>(`/api/groups/${groupId}/share/revoke`, { method: "POST" });
      setHasActiveShare(false);
      setNote(res.revoked > 0 ? "Active share link revoked." : "No active share links found.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRevoking(false);
    }
  }

  const dashOffset = RING_CIRCUMFERENCE * (1 - holdProgress);

  return (
    <div className="relative z-10 flex flex-col gap-space-xs">
      <Button
        variant="danger"
        block
        onClick={triggerSos}
        onPointerDown={onPointerDown}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        disabled={disabled || busy}
        className="relative min-h-14 select-none touch-manipulation text-base tracking-wide"
      >
        {holdProgress > 0 && (
          <svg
            aria-hidden="true"
            viewBox="0 0 28 28"
            className="pointer-events-none absolute right-3 top-1/2 h-7 w-7 -translate-y-1/2 -rotate-90"
          >
            <circle
              cx="14"
              cy="14"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.25"
              strokeWidth="3"
            />
            <circle
              cx="14"
              cy="14"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
            />
          </svg>
        )}
        <span>{busy ? "Sending SOS…" : `SOS: alert & call ${EMERGENCY_NUMBER}`}</span>
      </Button>
      {hasActiveShare && (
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
    </div>
  );
}
