"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Moon, NightSky, Snowfall } from "@/components/FestiveEffects";
import { PlaceSearch } from "@/components/PlaceSearch";
import { Button, buttonClass, Card, Input, PenguinMark, cn } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { backend, getMyProfile, needsProfileSetup, type GroupRow } from "@/lib/backend";
import { formatIst, istLocalToIso } from "@/lib/time";
import type { Place } from "@/lib/types";

type GroupCard = Pick<GroupRow, "id" | "name" | "venue_label" | "night_start" | "status" | "created_by"> & {
  members: { user_id: string }[];
};

const STATUS_LABEL: Record<GroupRow["status"], { text: string; className: string }> = {
  planning: { text: "Planning", className: "text-muted border-border" },
  live: { text: "Live now", className: "text-warning border-warning" },
  done: { text: "Done", className: "text-success border-success" },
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
          .select("id, name, venue_label, night_start, status, created_by, members(user_id)")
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
    <main className="relative mx-auto flex max-w-md flex-col gap-space-lg overflow-x-clip p-space-md md:max-w-[1200px] md:px-space-lg">
      <NightSky />
      <Snowfall count={10} className="bottom-auto -z-10 h-36" />
      <header>
        <div className="flex min-h-11 items-center justify-between gap-space-sm">
          <p className="flex items-center gap-space-sm font-display font-semibold">
            <PenguinMark />
            AfterParty
          </p>
          <Link href="/profile" className="text-sm font-medium text-info underline">
            Profile
          </Link>
        </div>
        <div className="mt-space-md flex items-center justify-between gap-space-sm">
          <h1 className="font-display text-2xl font-bold md:text-3xl">My groups</h1>
          <Moon />
        </div>
      </header>

      <div className="flex flex-col gap-space-lg md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-start">
        <div className="flex min-w-0 flex-col gap-space-md">
          {error && <p className="text-sm text-danger">{error}</p>}
          {!groups && !error && <p className="text-muted">Loading…</p>}
          {groups?.length === 0 && (
            <Card className="flex flex-col items-center gap-space-sm text-center">
              <PenguinMark className="h-14 w-14" />
              <p className="font-display text-base font-semibold text-text">No groups yet</p>
              <p className="text-sm text-muted">Create one below, or open an invite link from a friend.</p>
            </Card>
          )}

          {groups && groups.length > 0 && (
            <ul className="flex flex-col gap-space-sm md:grid md:grid-cols-2">
              {groups.map((g) => {
                const s = STATUS_LABEL[g.status];
                return (
                  <li key={g.id} className="min-w-0">
                    <Link href={`/g/${g.id}`} className="block h-full">
                      <Card className="flex h-full flex-col gap-space-xs">
                        <div className="flex items-center justify-between gap-space-sm">
                          <span className="truncate font-semibold">{g.name}</span>
                          <span className={cn("shrink-0 rounded-full border px-space-sm py-space-xs text-xs font-medium", s.className)}>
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

        <Card className="md:sticky md:top-space-md">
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
            {createError && <p className="text-sm text-danger">{createError}</p>}
            <Button type="submit" block disabled={creating}>
              {creating ? "Creating…" : "Create group"}
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
