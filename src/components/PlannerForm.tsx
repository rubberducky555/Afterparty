"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { formatIst, formatTimeIst, istLocalToIso } from "@/lib/time";
import type { Place } from "@/lib/types";
import { PlaceSearch } from "./PlaceSearch";
import { PlannerChat } from "./PlannerChat";
import {
  Avatar,
  Button,
  Card,
  CabIcon,
  Input,
  MetroIcon,
  PenguinMark,
  ShieldIcon,
  Switch,
  memberColour,
  memberSeats,
} from "./ui";

type PlannedMember = {
  id: string;
  label: string;
  homeLabel: string;
  sample: boolean;
  mode: "metro" | "cab" | "car";
  source: "location" | "estimate";
  durationMin: number;
  nearestVenueStation: string | null;
  leaveBy: string;
  expectedHome: string;
  deadline: string;
  buddyId: string | null;
  buddyLabel: string | null;
  womenCoachHint: string | null;
  notes: string[];
};

type PlanPreview = {
  source: "location" | "estimate" | "mixed";
  venue: Place;
  nightStart: string;
  homeBy: string | null;
  groupSize: number;
  safetyMode: boolean;
  sampleHomesUsed: number;
  members: PlannedMember[];
  buddyPairs: { members: string[] }[];
  rideSuggestions: {
    kind: "cab_pool" | "metro_group";
    title: string;
    riders: string[];
    earliestLeaveBy: string;
    note: string;
  }[];
};

const DEFAULT_NIGHT_START = "2026-12-31T20:00";

/** Controlled form state shape (also used by Phase 2 Bedrock chat to patch form values). */
export type PlannerFormValues = {
  groupName: string;
  venue?: Place;
  nightStartLocal: string;
  homeByLocal: string;
  groupSize: string;
  safetyMode: boolean;
};

/** Phase 1 form-only planner (no AI). Uses existing compute: routes, leave-by, buddy pairs & ride suggestions. */
export function PlannerForm() {
  const router = useRouter();
  const [values, setValues] = useState<PlannerFormValues>({
    groupName: "",
    venue: undefined,
    nightStartLocal: DEFAULT_NIGHT_START,
    homeByLocal: "",
    groupSize: "4",
    safetyMode: false,
  });

  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const [busy, setBusy] = useState<"preview" | "create" | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null,
  );

  function patch(next: Partial<PlannerFormValues>) {
    setValues((prev) => ({ ...prev, ...next }));
    setPreview(null);
  }

  async function buildPlan(e: React.FormEvent) {
    e.preventDefault();
    setBusy("preview");
    setError(null);
    setPreview(null);
    try {
      if (!values.venue)
        throw new Error("Pick a venue from the search results first.");
      if (!values.nightStartLocal)
        throw new Error("Choose a night start date and time.");
      const data = await api<PlanPreview>("/api/planner/preview", {
        method: "POST",
        body: {
          venue: values.venue,
          nightStart: istLocalToIso(values.nightStartLocal),
          homeBy: values.homeByLocal
            ? istLocalToIso(values.homeByLocal)
            : undefined,
          groupSize: Number(values.groupSize),
          safetyMode: values.safetyMode,
        },
      });
      setPreview(data);
    } catch (err) {
      setError({
        code: err instanceof ApiError ? err.code : "error",
        message: (err as Error).message,
      });
    } finally {
      setBusy(null);
    }
  }

  async function createGroup() {
    if (!values.venue || !values.nightStartLocal) return;
    setBusy("create");
    setError(null);
    try {
      const name =
        values.groupName.trim() ||
        `Night out @ ${values.venue.label.split(",")[0]}`;
      const res = await api<{ groupId: string }>("/api/groups", {
        method: "POST",
        body: {
          name,
          venue: values.venue,
          nightStart: istLocalToIso(values.nightStartLocal),
        },
      });
      router.push(`/g/${res.groupId}`);
    } catch (err) {
      setError({
        code: err instanceof ApiError ? err.code : "error",
        message: (err as Error).message,
      });
    } finally {
      setBusy(null);
    }
  }

  // Scarf colours follow the member's id order, as everywhere else. Buddy pairs only carry labels.
  const seats = memberSeats(preview?.members.map((m) => m.id) ?? []);
  const seatByLabel = new Map(
    preview?.members.map((m) => [m.label, seats.get(m.id)]) ?? [],
  );
  const dotFor = (label: string) => {
    const seat = seatByLabel.get(label);
    return seat === undefined ? "var(--control)" : memberColour(seat);
  };

  return (
    <div
      className={
        preview
          ? "flex flex-col gap-space-md lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-space-lg"
          : "mx-auto flex w-full flex-col gap-space-md lg:max-w-[640px]"
      }
    >
      <div className="flex min-w-0 flex-col gap-space-md">
        <header className="flex items-center gap-space-md">
          <PenguinMark pose="map" className="h-16 w-16 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold">Planner</h1>
            <p className="mt-space-xs text-sm text-muted">
              Build a plan backwards from getting everyone home safely — leave-by times, buddy pairs, and ride suggestions.
            </p>
          </div>
        </header>
        <PlannerChat currentValues={values} onPatch={patch} />

        <Card className="flex flex-col gap-space-sm">
          <form onSubmit={buildPlan} className="flex flex-col gap-space-sm">
            <Input
              label="Group name (optional)"
              placeholder="e.g. NYE @ Hauz Khas"
              value={values.groupName}
              onChange={(e) => patch({ groupName: e.target.value })}
              maxLength={80}
            />
            <PlaceSearch
              label="Venue"
              value={values.venue}
              onPick={(place) => patch({ venue: place })}
              placeholder="Search Delhi venues (e.g. Hauz Khas Village)"
            />
            <Input
              label="Night start (IST)"
              type="datetime-local"
              value={values.nightStartLocal}
              onChange={(e) => patch({ nightStartLocal: e.target.value })}
              required
            />
            <Input
              label="Target home by (IST, optional)"
              type="datetime-local"
              value={values.homeByLocal}
              onChange={(e) => patch({ homeByLocal: e.target.value })}
            />
            <Input
              label="Group size (2–12)"
              type="number"
              min={2}
              max={12}
              step={1}
              value={values.groupSize}
              onChange={(e) => patch({ groupSize: e.target.value })}
              required
            />
            <Switch
              checked={values.safetyMode}
              onChange={(checked) => patch({ safetyMode: checked })}
              label="Safety mode"
              hint="Applies stricter pairing rules, shorter check-in buffer, and the Delhi Metro women's-coach hint."
            />
            <Button type="submit" block disabled={busy !== null}>
              {busy === "preview" ? "Building plan…" : "Build plan"}
            </Button>
          </form>

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error.message}{" "}
              {error.code === "unauthenticated" && (
                <Link href="/login?next=/plan" className="underline">
                  Sign in
                </Link>
              )}
              {error.code === "profile_required" && (
                <Link href="/profile?next=/plan" className="underline">
                  Finish your profile
                </Link>
              )}
            </p>
          )}
        </Card>
      </div>

      {preview && (
        <div className="flex min-w-0 flex-col gap-space-md">
          <Card className="flex flex-col gap-space-xs">
            <h2 className="font-display font-semibold">
              Plan preview · {preview.venue.label}
            </h2>
            <p className="text-sm text-muted">
              {formatIst(preview.nightStart)} · {preview.groupSize} people
              {preview.safetyMode ? " · Safety mode on" : ""}
            </p>
            <p className="text-xs text-muted">
              Routes source:{" "}
              {preview.source === "location"
                ? "Amazon Location"
                : preview.source === "mixed"
                  ? "Amazon Location + static Delhi estimate"
                  : "Static Delhi Metro + distance estimate (Amazon Location unavailable)"}
              {preview.sampleHomesUsed > 0
                ? ` · ${preview.sampleHomesUsed} sample Delhi home${preview.sampleHomesUsed === 1 ? "" : "s"} used until friends join`
                : ""}
            </p>
          </Card>

          <Card className="flex flex-col gap-space-sm">
            <h3 className="font-display font-semibold">Leave-by times</h3>
            <ul className="divide-y divide-border">
              {preview.members.map((m) => {
                const ModeIcon = m.mode === "metro" ? MetroIcon : CabIcon;
                return (
                  <li
                    key={m.id}
                    className="flex gap-space-sm py-space-sm text-sm"
                  >
                    <Avatar name={m.label} seat={seats.get(m.id)} />
                    <div className="flex min-w-0 flex-1 flex-col gap-space-xs">
                      <div className="flex items-center justify-between gap-space-sm">
                        <span className="min-w-0 font-medium">
                          {m.label}
                          {m.sample && (
                            <span className="font-normal text-muted">
                              {" "}
                              (sample)
                            </span>
                          )}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-raised px-space-sm py-[3px] text-xs font-semibold text-muted">
                          <ModeIcon className="h-3.5 w-3.5" />
                          {m.mode === "metro"
                            ? "Metro"
                            : m.mode === "car"
                              ? "Car"
                              : "Cab"}{" "}
                          · {m.durationMin} min
                          {m.source === "estimate" ? " (estimate)" : ""}
                        </span>
                      </div>
                      <p className="text-xs text-muted">Home: {m.homeLabel}</p>
                      <p className="tabular-nums">
                        <span className="text-xs font-semibold tracking-wide text-muted">
                          LEAVE BY{" "}
                        </span>
                        <span className="font-display text-lg font-semibold">
                          {formatTimeIst(m.leaveBy)}
                        </span>
                        <span className="text-muted">
                          {" "}
                          IST · home ~{formatTimeIst(m.expectedHome)} · check-in
                          due {formatTimeIst(m.deadline)}
                        </span>
                      </p>
                      {m.womenCoachHint && (
                        <p className="flex items-start gap-space-xs text-xs font-medium text-info">
                          <ShieldIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          {m.womenCoachHint}
                        </p>
                      )}
                      {m.notes.map((note) => (
                        <p key={note} className="text-xs text-muted">
                          {note}
                        </p>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="flex flex-col gap-space-sm">
            <h3 className="font-display font-semibold">Buddy pairs</h3>
            {preview.buddyPairs.length === 0 ? (
              <p className="text-sm text-muted">No buddy pairs computed.</p>
            ) : (
              <ul className="flex flex-wrap gap-space-xs text-sm">
                {preview.buddyPairs.map((pair, idx) => (
                  <li
                    key={`${idx}-${pair.members.join("-")}`}
                    className="flex items-center gap-space-sm rounded-full border border-border bg-raised px-space-sm py-space-xs"
                  >
                    {pair.members.map((name, i) => (
                      <span
                        key={`${name}-${i}`}
                        className="flex items-center gap-space-xs"
                      >
                        {i > 0 && (
                          <span aria-hidden="true" className="text-muted">
                            ↔
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-full bg-muted"
                          style={{ background: dotFor(name) }}
                        />
                        {name}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="flex flex-col gap-space-sm">
            <h3 className="font-display font-semibold">Ride suggestions</h3>
            {preview.rideSuggestions.length === 0 ? (
              <p className="text-sm text-muted">No ride suggestions yet.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {preview.rideSuggestions.map((ride, idx) => {
                  const RideIcon =
                    ride.kind === "metro_group" ? MetroIcon : CabIcon;
                  return (
                    <li
                      key={`${idx}-${ride.title}`}
                      className="flex flex-col gap-space-xs py-space-sm"
                    >
                      <div className="flex items-center justify-between gap-space-sm">
                        <span className="flex min-w-0 items-center gap-space-xs font-medium">
                          <RideIcon className="h-4 w-4 shrink-0 text-muted" />
                          <span className="truncate">{ride.title}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted tabular-nums">
                          Leave by {formatTimeIst(ride.earliestLeaveBy)}
                        </span>
                      </div>
                      <p className="text-muted">{ride.riders.join(", ")}</p>
                      <p className="text-xs text-muted">{ride.note}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Button block onClick={createGroup} disabled={busy !== null}>
            {busy === "create"
              ? "Creating group…"
              : "Create group from this plan"}
          </Button>
        </div>
      )}
    </div>
  );
}
