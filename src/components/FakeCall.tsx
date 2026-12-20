"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatDuration } from "@/lib/time";
import { Button, Card, Input } from "./ui";

type Phase = "idle" | "countdown" | "ringing" | "in_call";

const DEFAULT_CALLER = process.env.NEXT_PUBLIC_FAKE_CALL_NAME?.trim() || "Mummy";
const DEFAULT_DELAY_SEC = (() => {
  const n = Number(process.env.NEXT_PUBLIC_FAKE_CALL_DELAY_SEC);
  return Number.isInteger(n) && n >= 0 && n <= 120 ? n : 10;
})();

/**
 * Local-only simulated incoming call (SPEC §5, §8.8). No API calls, no real phone calls.
 * Uses the Web Audio API to play an offline ringtone and stops cleanly on Accept, Decline, or unmount.
 */
export function FakeCall() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [callerName, setCallerName] = useState(DEFAULT_CALLER);
  const [secondsLeft, setSecondsLeft] = useState(DEFAULT_DELAY_SEC);
  const [callSeconds, setCallSeconds] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopRingtone = useCallback(() => {
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(0);
    }
  }, []);

  const ensureAudioContext = useCallback(async () => {
    if (typeof window === "undefined") return null;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new Ctor();
    }
    if (audioCtxRef.current.state === "suspended") {
      await audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playRingBurst = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    for (const offset of [0, 0.25]) {
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const gain = ctx.createGain();
      oscA.type = "sine";
      oscB.type = "sine";
      oscA.frequency.setValueAtTime(440, now + offset);
      oscB.frequency.setValueAtTime(480, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);
      oscA.connect(gain);
      oscB.connect(gain);
      gain.connect(ctx.destination);
      oscA.start(now + offset);
      oscB.start(now + offset);
      oscA.stop(now + offset + 0.21);
      oscB.stop(now + offset + 0.21);
    }
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([200, 100, 200]);
    }
  }, []);

  useEffect(() => {
    if (phase !== "countdown") return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setPhase("ringing");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "ringing") return;
    playRingBurst();
    ringIntervalRef.current = setInterval(playRingBurst, 1800);
    return () => stopRingtone();
  }, [phase, playRingBurst, stopRingtone]);

  useEffect(() => {
    if (phase !== "in_call") return;
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    return () => {
      stopRingtone();
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
    };
  }, [stopRingtone]);

  async function scheduleCall() {
    // Unlock audio inside the click gesture so mobile browsers allow playback after the timer fires.
    await ensureAudioContext();
    setCallSeconds(0);
    if (DEFAULT_DELAY_SEC === 0) {
      setSecondsLeft(0);
      setPhase("ringing");
    } else {
      setSecondsLeft(DEFAULT_DELAY_SEC);
      setPhase("countdown");
    }
  }

  function cancel() {
    stopRingtone();
    setPhase("idle");
  }

  function accept() {
    stopRingtone();
    setCallSeconds(0);
    setPhase("in_call");
  }

  const displayCaller = callerName.trim() || DEFAULT_CALLER;

  return (
    <>
      <Card className="flex flex-col gap-space-sm">
        <div className="flex flex-col gap-space-xs">
          <h2 className="font-semibold">Fake call</h2>
          <p className="text-xs text-muted">
            Simulated local incoming call (no real call is placed). Helpful to step out of an uncomfortable situation.
          </p>
        </div>

        <Input
          label="Caller name"
          value={callerName}
          onChange={(e) => setCallerName(e.target.value)}
          maxLength={32}
          disabled={phase !== "idle"}
        />

        {phase === "countdown" ? (
          <div className="flex flex-col gap-space-xs">
            <p role="status" className="text-sm text-info tabular-nums">
              Incoming fake call from {displayCaller} in {secondsLeft} s…
            </p>
            <Button variant="secondary" block onClick={cancel}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="secondary" block onClick={scheduleCall}>
            Fake call ({DEFAULT_DELAY_SEC} s)
          </Button>
        )}
      </Card>

      {/* On <body>, so the call still shows while the Live tab is hidden behind another tab */}
      {(phase === "ringing" || phase === "in_call") &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={phase === "ringing" ? `Incoming call from ${displayCaller}` : `In call with ${displayCaller}`}
            className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-background p-space-xl text-text"
          >
            <div className="flex flex-col items-center gap-space-sm pt-space-xl text-center">
              <p className="text-xs uppercase tracking-wide text-muted">Simulated local call</p>
              <h2 className="text-3xl font-semibold">{displayCaller}</h2>
              <p className="text-base text-muted tabular-nums">
                {phase === "ringing" ? "Incoming call…" : formatDuration(callSeconds * 1000)}
              </p>
            </div>

            {phase === "ringing" ? (
              <div className="grid w-full max-w-xs grid-cols-2 gap-space-md pb-space-xl">
                <Button variant="danger" block onClick={cancel}>
                  Decline
                </Button>
                <Button variant="primary" block onClick={accept}>
                  Accept
                </Button>
              </div>
            ) : (
              <div className="w-full max-w-xs pb-space-xl">
                <Button variant="danger" block onClick={cancel}>
                  End call
                </Button>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
