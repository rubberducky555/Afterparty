"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Button, buttonClass } from "./ui";

type SosResponse = {
  ok: boolean;
  sharePath: string | null;
  shareExpiresAt: string | null;
  sent: number;
  failed: number;
  sids: string[];
  dialNumber: string;
};

const EMERGENCY_NUMBER = process.env.NEXT_PUBLIC_EMERGENCY_NUMBER?.trim() || "112";
const GEO_TIMEOUT_MS = 2500;
const SOS_TIMEOUT_MS = 8000;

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
 * SOS button: creates a share token, alerts buddy + emergency contact via SMS, logs to feed,
 * then dials the emergency number (112 by default) — even if the API request fails or times out.
 */
export function SosButton({
  groupId,
  disabled,
  onSent,
}: {
  groupId: string;
  disabled?: boolean;
  onSent?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [hasActiveShare, setHasActiveShare] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function triggerSos() {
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

  return (
    <div className="relative z-10 flex flex-col gap-space-xs">
      <Button
        variant="danger"
        block
        onClick={triggerSos}
        disabled={disabled || busy}
        className="min-h-14 text-base tracking-wide"
      >
        {busy ? "Sending SOS…" : `SOS: alert & call ${EMERGENCY_NUMBER}`}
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
