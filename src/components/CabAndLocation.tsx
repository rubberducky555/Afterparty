"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { getMyProfile } from "@/lib/backend";
import { formatLastSeen } from "@/lib/location";
import { Button, Card, cn, Input } from "./ui";

type CabResponse = {
  ok: boolean;
  cab: { plate: string; driverName?: string; at: string };
  sharePath: string | null;
  shareExpiresAt: string | null;
  sent: number;
  failed: number;
  sids: string[];
};

const DEFAULT_POST_MS = 10_000;

function locationPostMs(): number {
  const raw = Number(process.env.NEXT_PUBLIC_LOCATION_POST_MS);
  return Number.isFinite(raw) && raw >= 2000 ? Math.round(raw) : DEFAULT_POST_MS;
}

function geoErrorMessage(err: GeolocationPositionError): string {
  if (err.code === err.PERMISSION_DENIED) {
    return "Location permission denied. Allow location access in your browser settings to share live location.";
  }
  if (err.code === err.POSITION_UNAVAILABLE) {
    return "Location is currently unavailable. Check that GPS/location services are turned on.";
  }
  if (err.code === err.TIMEOUT) {
    return "Timed out waiting for location. Trying again…";
  }
  return "Could not read your location.";
}

/**
 * "I'm in a cab" form (shown while `cabOpen`) + opt-in live location sharing for the signed-in member.
 * Only posts to /api/groups/[id]/location while sharing is on AND consent_location is enabled.
 */
export function CabAndLocation({
  groupId,
  isReached,
  cabOpen,
  onCabOpenChange,
  onSharingChange,
  onChanged,
}: {
  groupId: string;
  isReached: boolean;
  cabOpen: boolean;
  onCabOpenChange: (open: boolean) => void;
  /** Sharing that the member turned on here has started or stopped. Never called for a silent SOS. */
  onSharingChange?: (sharing: boolean) => void;
  onChanged?: () => void;
}) {
  const [consentLocation, setConsentLocation] = useState<boolean | null>(null);
  const [plate, setPlate] = useState("");
  const [driverName, setDriverName] = useState("");
  const [cabBusy, setCabBusy] = useState(false);
  const [cabNote, setCabNote] = useState<string | null>(null);
  const [cabError, setCabError] = useState<string | null>(null);
  const [hasActiveShare, setHasActiveShare] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const [sharing, setSharing] = useState(false);
  const [lastSentAt, setLastSentAt] = useState<string | null>(null);
  const [locError, setLocError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastPostMsRef = useRef(0);

  useEffect(() => {
    let active = true;
    getMyProfile()
      .then(({ profile }) => {
        if (active) setConsentLocation(Boolean(profile?.consentLocation));
      })
      .catch(() => {
        if (active) setConsentLocation(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!sharing) return;
    const kickoff = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(timer);
    };
  }, [sharing]);

  useEffect(() => {
    onSharingChange?.(sharing);
  }, [sharing, onSharingChange]);

  const stopWatchOnly = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharing(false);
  }, []);

  const stopSharing = useCallback(async () => {
    stopWatchOnly();
    setLastSentAt(null);
    setLocError(null);
    try {
      await api(`/api/groups/${groupId}/location`, { method: "DELETE" });
      onChanged?.();
    } catch (e) {
      setLocError(`Stopped locally, but couldn't clear saved location: ${(e as Error).message}`);
    }
  }, [groupId, onChanged, stopWatchOnly]);

  const startSharing = useCallback(() => {
    if (isReached) return;
    if (consentLocation !== true) {
      setLocError("Turn on live location consent in your profile before sharing.");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocError("Your browser does not support location sharing.");
      return;
    }
    if (watchIdRef.current !== null) return;

    setLocError(null);
    setSharing(true);
    const minInterval = locationPostMs();
    lastPostMsRef.current = 0;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const currentMs = Date.now();
        if (currentMs - lastPostMsRef.current < minInterval) return;
        lastPostMsRef.current = currentMs;
        api<{ ok: boolean; at: string }>(`/api/groups/${groupId}/location`, {
          method: "POST",
          body: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        })
          .then((res) => {
            setLastSentAt(res.at);
            setLocError(null);
            onChanged?.();
          })
          .catch((e: Error) => {
            setLocError(e.message);
            if (/consent|reached/i.test(e.message)) {
              stopWatchOnly();
            }
          });
      },
      (err) => {
        setLocError(geoErrorMessage(err));
        if (err.code === err.PERMISSION_DENIED) {
          stopWatchOnly();
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15_000 },
    );
  }, [consentLocation, groupId, isReached, onChanged, stopWatchOnly]);

  // Always stop watching if the member checks in or leaves the screen.
  useEffect(() => {
    if (isReached && watchIdRef.current !== null) {
      if (typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      watchIdRef.current = null;
    }
  }, [isReached]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  async function submitCab(e: React.FormEvent) {
    e.preventDefault();
    setCabBusy(true);
    setCabError(null);
    setCabNote(null);
    try {
      const res = await api<CabResponse>(`/api/groups/${groupId}/cab`, {
        method: "POST",
        body: { plate: plate.trim(), driverName: driverName.trim() || undefined },
      });
      setHasActiveShare(Boolean(res.sharePath));
      if (res.failed > 0) {
        setCabNote(`Cab saved (${res.sent} SMS sent, ${res.failed} failed — see Updates).`);
      } else if (res.sent > 0) {
        setCabNote(`Cab shared (${res.sent} SMS sent).`);
      } else {
        setCabNote("Cab saved in the app.");
      }
      onCabOpenChange(false);
      onChanged?.();
      if (consentLocation === true && !sharing) {
        startSharing();
      }
    } catch (err) {
      setCabError((err as Error).message);
    } finally {
      setCabBusy(false);
    }
  }

  async function revokeShares() {
    setRevoking(true);
    setCabError(null);
    try {
      const res = await api<{ revoked: number }>(`/api/groups/${groupId}/share/revoke`, { method: "POST" });
      setHasActiveShare(false);
      setCabNote(res.revoked > 0 ? "Active share link revoked." : "No active share links found.");
    } catch (err) {
      setCabError((err as Error).message);
    } finally {
      setRevoking(false);
    }
  }

  if (isReached) return null;

  const isActivelySharing = sharing && !isReached;

  return (
    <Card className={cn("flex flex-col gap-space-sm", isActivelySharing && "border-info/80")}>
      <h2 className="font-semibold">Cab &amp; live location</h2>

      {cabOpen && (
        <form onSubmit={submitCab} className="flex flex-col gap-space-sm">
          <Input
            label="Cab number plate"
            placeholder="DL 01 AB 1234"
            value={plate}
            onChange={(e) => setPlate(e.target.value)}
            required
            maxLength={32}
            autoFocus // opened from the Getting home card, so bring the form into view
          />
          <Input
            label="Driver name (optional)"
            placeholder="Name shown in cab app"
            value={driverName}
            onChange={(e) => setDriverName(e.target.value)}
            maxLength={60}
          />
          <div className="flex gap-space-sm">
            <Button type="submit" block disabled={cabBusy}>
              {cabBusy ? "Sharing…" : "Share cab details"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => onCabOpenChange(false)} disabled={cabBusy}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {hasActiveShare && (
        <Button variant="secondary" block onClick={revokeShares} disabled={revoking}>
          {revoking ? "Revoking…" : "Revoke share link"}
        </Button>
      )}

      {cabNote && <p className="text-sm text-muted">{cabNote}</p>}
      {cabError && (
        <p role="alert" className="text-sm text-danger">
          {cabError}
        </p>
      )}

      <div className="flex flex-col gap-space-xs border-t border-border pt-space-sm">
        {consentLocation === false ? (
          <p className="text-sm text-muted">
            Live location sharing is off in your profile.{" "}
            <Link href={`/profile?next=${encodeURIComponent(`/g/${groupId}?tab=live`)}`} className="underline">
              Update consent
            </Link>
          </p>
        ) : isActivelySharing ? (
          <>
            <p className="text-sm text-info">
              Sharing latest point only while this tab stays open
              {lastSentAt ? (now !== null ? ` · ${formatLastSeen(lastSentAt, now)}` : "") : " · waiting for GPS…"}
            </p>
            <Button variant="secondary" block onClick={stopSharing}>
              Stop sharing location
            </Button>
          </>
        ) : (
          <Button variant="secondary" block onClick={startSharing} disabled={consentLocation === null}>
            Share live location
          </Button>
        )}
        {locError && (
          <p role="alert" className="text-sm text-danger">
            {locError}
          </p>
        )}
      </div>
    </Card>
  );
}
