"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { formatDuration } from "@/lib/time";
import { ActionTile, Button, Card, cn, HouseIcon, Input, memberInitial, PhoneIcon } from "./ui";

type Phase = "idle" | "countdown" | "ringing" | "in_call";

const DEFAULT_CALLER = process.env.NEXT_PUBLIC_FAKE_CALL_NAME?.trim() || "Mummy";
const DEFAULT_DELAY_SEC = (() => {
  const n = Number(process.env.NEXT_PUBLIC_FAKE_CALL_DELAY_SEC);
  return Number.isInteger(n) && n >= 0 && n <= 120 ? n : 10;
})();

/** A round button on the call screen. */
function CallButton({ kind, label, onClick }: { kind: "accept" | "end"; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-space-sm text-sm">
      <span
        className={cn(
          "flex h-[72px] w-[72px] items-center justify-center rounded-full text-on-call",
          kind === "accept" ? "bg-call-accept" : "bg-call-end",
        )}
      >
        <PhoneIcon className={cn("h-[30px] w-[30px]", kind === "end" && "rotate-[135deg]")} />
      </span>
      {label}
    </button>
  );
}

/** Moves focus into the call screen, makes the page behind inert, and puts focus back when it closes. */
function useCallDialog(open: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const inerted: HTMLElement[] = [];
    for (const el of Array.from(document.body.children)) {
      if (el instanceof HTMLElement && !el.contains(dialog) && !el.inert) {
        el.inert = true;
        inerted.push(el);
      }
    }
    dialog?.focus();
    return () => {
      inerted.forEach((el) => (el.inert = false));
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);
  return ref;
}

/**
 * The "Getting home" card: the fake call, next to `cabTile`. The call screen is a calm zone, and nothing
 * on it may show that the call is simulated.
 *
 * Local-only simulated incoming call (SPEC §5, §8.8). No API calls, no real phone calls.
 * Uses the Web Audio API to play an offline ringtone and stops cleanly on Accept, Decline, or unmount.
 */
export function FakeCall({ cabTile }: { cabTile?: ReactNode }) {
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
  const callOpen = phase === "ringing" || phase === "in_call";
  const dialogRef = useCallDialog(callOpen);

  return (
    <>
      <Card className="flex flex-col gap-space-sm">
        <h2 className="flex items-center gap-space-sm font-semibold">
          <HouseIcon className="h-5 w-5 text-info" />
          Getting home
        </h2>

        <div className={cn("grid gap-space-sm", cabTile ? "grid-cols-2" : "grid-cols-1")}>
          {cabTile}
          <ActionTile icon={<PhoneIcon />} onClick={scheduleCall} disabled={phase !== "idle"}>
            Fake call ({DEFAULT_DELAY_SEC} s)
          </ActionTile>
        </div>

        {phase === "countdown" && (
          <div className="flex flex-col gap-space-xs">
            {/* Announced once; the ticking number is hidden from screen readers. */}
            <p role="status" className="sr-only">
              A call from {displayCaller} is coming in {DEFAULT_DELAY_SEC} seconds.
            </p>
            <p aria-hidden="true" className="text-sm text-info tabular-nums">
              Call from {displayCaller} in {secondsLeft} s…
            </p>
            <Button variant="secondary" block onClick={cancel}>
              Cancel
            </Button>
          </div>
        )}

        <Input
          label="Caller name"
          hint="A fake call rings on this phone only, so you can step away. No real call is made."
          value={callerName}
          onChange={(e) => setCallerName(e.target.value)}
          maxLength={32}
          disabled={phase !== "idle"}
        />
      </Card>

      {/* On <body>, so the call still shows while the Live tab is hidden behind another tab */}
      {callOpen &&
        createPortal(
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={phase === "ringing" ? `Incoming call from ${displayCaller}` : `In call with ${displayCaller}`}
            className="fixed inset-0 z-50 flex flex-col items-center overflow-y-auto bg-background px-space-lg pt-[max(15vh,env(safe-area-inset-top))] pb-[calc(env(safe-area-inset-bottom)+4rem)] text-center text-text outline-none"
          >
            <p className={cn("tabular-nums", phase === "ringing" ? "text-muted" : "text-success")}>
              {phase === "ringing" ? "Incoming call…" : formatDuration(callSeconds * 1000)}
            </p>
            <h2 className="mt-space-sm max-w-full font-sans text-4xl font-medium break-words">{displayCaller}</h2>
            <p className="mt-space-xs text-muted">mobile</p>
            <span
              aria-hidden="true"
              className="mt-space-xl flex h-[120px] w-[120px] shrink-0 items-center justify-center rounded-full bg-raised text-5xl font-semibold text-muted"
            >
              {memberInitial(displayCaller)}
            </span>

            <div className="mt-auto flex w-full max-w-sm justify-around pt-space-xl">
              {phase === "ringing" ? (
                <>
                  <CallButton kind="end" label="Decline" onClick={cancel} />
                  <CallButton kind="accept" label="Accept" onClick={accept} />
                </>
              ) : (
                <CallButton kind="end" label="End call" onClick={cancel} />
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
