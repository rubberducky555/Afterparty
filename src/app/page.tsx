"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Moon, Snowfall } from "@/components/FestiveEffects";
import { NextPartyCountdown } from "@/components/NextPartyCountdown";
import { PlaceSearch } from "@/components/PlaceSearch";
import {
  Button,
  buttonClass,
  Card,
  ClockIcon,
  FootprintsIcon,
  HouseIcon,
  Input,
  MemberLights,
  PenguinMark,
  cn,
  memberSeats,
} from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { backend, getMyProfile, needsProfileSetup, type GroupRow, type MemberRow } from "@/lib/backend";
import { formatIst, istLocalToIso } from "@/lib/time";
import type { Place } from "@/lib/types";

type GroupCard = Pick<GroupRow, "id" | "name" | "venue_label" | "night_start" | "status" | "created_by"> & {
  members: Pick<MemberRow, "user_id" | "status">[];
};

const STATUS_LABEL: Record<GroupRow["status"], { text: string; className: string; Icon: typeof ClockIcon }> = {
  planning: { text: "Planning", className: "text-muted border-border", Icon: ClockIcon },
  live: { text: "Live now", className: "text-warning border-warning", Icon: FootprintsIcon },
  done: { text: "Done", className: "text-success border-success", Icon: HouseIcon },
};

export default function HomePage() {
  const router = useRouter();
  const [me, setMe] = useState<string | null>(null);
  const [groups, setGroups] = useState<GroupCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // create form
  const [name, setName] = useState("");
  const [venue, setVenue] = useState<Place | undefined>();
  const [when, setWhen] = useState("2026-12-31T20:00");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { user, profile } = await getMyProfile();
        if (!user) return router.replace("/login");
        if (needsProfileSetup(profile)) return router.replace("/profile");
        setMe(user.id);
        const { data, error } = await backend()
          .from("groups")
          .select("id, name, venue_label, night_start, status, created_by, members(user_id, status)")
          .order("night_start", { ascending: true });
        if (error) throw new Error(error.message);
        setGroups((data ?? []) as GroupCard[]);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [router]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    if (!name.trim()) return setCreateError("Give the group a name.");
    if (!venue) return setCreateError("Search for the venue and pick it from the list.");
    if (!when) return setCreateError("Pick a date and time.");
    setCreating(true);
    try {
      const { groupId } = await api<{ groupId: string }>("/api/groups", {
        method: "POST",
        body: { name: name.trim(), venue, nightStart: istLocalToIso(when) },
      });
      router.push(`/g/${groupId}`);
    } catch (e) {
      setCreateError(e instanceof ApiError ? e.message : "Couldn't create the group.");
      setCreating(false);
    }
  }

  return (
    <main className="page-enter relative mx-auto flex max-w-md flex-col gap-space-lg overflow-x-clip p-space-md md:max-w-[1200px] md:px-space-lg">
      <Snowfall count={10} className="bottom-auto -z-10 h-36" />
      <header className="flex items-center justify-between gap-space-sm">
        <h1 className="font-display text-2xl font-bold md:text-3xl">My groups</h1>
        <Moon />
      </header>

      {groups && <NextPartyCountdown groups={groups} />}

      <div className="flex flex-col gap-space-lg md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-start">
        <div className="flex min-w-0 flex-col gap-space-md">
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {!groups && !error && <p className="text-muted">Loading…</p>}
          {groups?.length === 0 && (
            <Card className="flex flex-col items-center gap-space-sm text-center">
              <PenguinMark className="h-14 w-14" />
              <p className="font-display text-base font-semibold text-text">No groups yet</p>
              <p className="text-sm text-muted">Create one below, or open an invite link from a friend.</p>
            </Card>
          )}

          {groups && groups.length > 0 && (
            <ul className={cn("flex flex-col gap-space-sm", groups.length > 1 && "md:grid md:grid-cols-2")}>
              {groups.map((g) => {
                const s = STATUS_LABEL[g.status];
                const seats = memberSeats(g.members.map((m) => m.user_id));
                return (
                  <li key={g.id} className="min-w-0">
                    <Link href={`/g/${g.id}`} className="block h-full">
                      <Card className="flex h-full flex-col gap-space-xs">
                        <div className="flex items-center justify-between gap-space-sm">
                          <span className="truncate font-semibold">{g.name}</span>
                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center gap-1 rounded-full border px-space-sm py-space-xs text-xs font-medium",
                              s.className,
                            )}
                          >
                            <s.Icon className="h-3.5 w-3.5" />
                            {s.text}
                          </span>
                        </div>
                        <span className="text-sm text-muted">
                          {g.venue_label}
                          {g.night_start && ` · ${formatIst(g.night_start)}`}
                        </span>
                        <span className="text-sm text-muted">
                          {g.members.length} {g.members.length === 1 ? "member" : "members"}
                          {g.created_by === me && " · you created it"}
                        </span>
                        {g.status !== "planning" && (
                          <MemberLights
                            members={g.members.map((m, i) => ({
                              id: m.user_id,
                              name: "",
                              seat: seats.get(m.user_id) ?? i,
                              home: m.status === "reached",
                            }))}
                          />
                        )}
                      </Card>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          <Link href="/plan" className={buttonClass({ variant: "secondary", block: true })}>
            Plan with agent
          </Link>
        </div>

        <Card className="md:sticky md:top-below-header">
          <form onSubmit={onCreate} className="flex flex-col gap-space-md">
            <h2 className="font-semibold">Create group</h2>
            <Input label="Group name" placeholder="NYE @ Hauz Khas" value={name} onChange={(e) => setName(e.target.value)} />
            <PlaceSearch
              label="Venue"
              value={venue}
              onPick={setVenue}
              placeholder="Search: Hauz Khas Village, Cyber Hub…"
              changePlaceholder="Search to change the venue"
            />
            <Input
              label="Night starts (Delhi time)"
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
            {createError && (
              <p role="alert" className="text-sm text-danger">
                {createError}
              </p>
            )}
            <Button type="submit" block disabled={creating}>
              {creating ? "Creating…" : "Create group"}
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
