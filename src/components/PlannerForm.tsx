"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { formatIst, formatTimeIst, istLocalToIso } from "@/lib/time";
import type { Place } from "@/lib/types";
import { PlaceSearch } from "./PlaceSearch";
import { PlannerChat } from "./PlannerChat";
import { Button, Card, Input, Switch } from "./ui";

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
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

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
      if (!values.venue) throw new Error("Pick a venue from the search results first.");
      if (!values.nightStartLocal) throw new Error("Choose a night start date and time.");
      const data = await api<PlanPreview>("/api/planner/preview", {
        method: "POST",
        body: {
          venue: values.venue,
          nightStart: istLocalToIso(values.nightStartLocal),
          homeBy: values.homeByLocal ? istLocalToIso(values.homeByLocal) : undefined,
          groupSize: Number(values.groupSize),
          safetyMode: values.safetyMode,
        },
      });
      setPreview(data);
    } catch (err) {
      setError({ code: err instanceof ApiError ? err.code : "error", message: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function createGroup() {
    if (!values.venue || !values.nightStartLocal) return;
    setBusy("create");
    setError(null);
    try {
      const name = values.groupName.trim() || `Night out @ ${values.venue.label.split(",")[0]}`;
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
      setError({ code: err instanceof ApiError ? err.code : "error", message: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-space-md lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-space-lg">
      <div className="flex min-w-0 flex-col gap-space-md">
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
            <h2 className="font-semibold">Plan preview · {preview.venue.label}</h2>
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
            <h3 className="font-semibold">Leave-by times</h3>
            <ul className="divide-y divide-border">
              {preview.members.map((m) => (
                <li key={m.id} className="flex flex-col gap-space-xs py-space-sm text-sm">
                  <div className="flex items-center justify-between gap-space-sm">
                    <span>
                      {m.label}
                      {m.sample && <span className="text-muted"> (sample)</span>}
                    </span>
                    <span className="text-muted">
                      {m.mode === "metro" ? "Metro" : "Cab"} · {m.durationMin} min
                      {m.source === "estimate" ? " (estimate)" : ""}
                    </span>
                  </div>
                  <p className="text-xs text-muted">Home: {m.homeLabel}</p>
                  <p className="tabular-nums">
                    Leave by {formatTimeIst(m.leaveBy)} IST · home ~{formatTimeIst(m.expectedHome)} · check-in due{" "}
                    {formatTimeIst(m.deadline)}
                  </p>
                  {m.womenCoachHint && <p className="text-xs font-medium text-info">{m.womenCoachHint}</p>}
                  {m.notes.map((note) => (
                    <p key={note} className="text-xs text-muted">
                      {note}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="flex flex-col gap-space-sm">
            <h3 className="font-semibold">Buddy pairs</h3>
            {preview.buddyPairs.length === 0 ? (
              <p className="text-sm text-muted">No buddy pairs computed.</p>
            ) : (
              <ul className="flex flex-col gap-space-xs text-sm">
                {preview.buddyPairs.map((pair, idx) => (
                  <li key={`${idx}-${pair.members.join("-")}`}>{pair.members.join(" ↔ ")}</li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="flex flex-col gap-space-sm">
            <h3 className="font-semibold">Ride suggestions</h3>
            {preview.rideSuggestions.length === 0 ? (
              <p className="text-sm text-muted">No ride suggestions yet.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {preview.rideSuggestions.map((ride, idx) => (
                  <li key={`${idx}-${ride.title}`} className="flex flex-col gap-space-xs py-space-sm">
                    <div className="flex items-center justify-between gap-space-sm">
                      <span className="font-medium">{ride.title}</span>
                      <span className="text-xs text-muted tabular-nums">
                        Leave by {formatTimeIst(ride.earliestLeaveBy)}
                      </span>
                    </div>
                    <p className="text-muted">{ride.riders.join(", ")}</p>
                    <p className="text-xs text-muted">{ride.note}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Button block onClick={createGroup} disabled={busy !== null}>
            {busy === "create" ? "Creating group…" : "Create group from this plan"}
          </Button>
        </div>
      )}
    </div>
  );
}
