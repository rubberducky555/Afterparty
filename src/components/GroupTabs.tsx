"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { backend, type GroupRow } from "@/lib/backend";
import { formatIst } from "@/lib/time";
import { MidnightCountdown, NightSky } from "./FestiveEffects";
import LiveTab from "./LiveTab";
import PlanTab from "./PlanTab";
import RidesTab from "./RidesTab";
import { PenguinMark, Tabs } from "./ui";

const TABS = ["Plan", "Rides", "Live"] as const;
type Tab = (typeof TABS)[number];
const TAB_ITEMS = TABS.map((t) => ({ value: t, label: t }));
type GroupMeta = Pick<GroupRow, "name" | "venue_label" | "night_start" | "status">;

/** Opens on `?tab=` (SMS links use `?tab=live`), else on Live while the night is live, else on Plan. */
export default function GroupTabs({ groupId, initialTab }: { groupId: string; initialTab?: string | string[] }) {
  const [tab, setTab] = useState<Tab | null>(() => TABS.find((t) => t.toLowerCase() === initialTab) ?? null);
  const [meta, setMeta] = useState<GroupMeta | null>(null);

  useEffect(() => {
    let active = true;
    const open = (t: Tab) => setTab((current) => current ?? t); // a tab tapped meanwhile wins
    (async () => {
      try {
        const { data } = await backend()
          .from("groups")
          .select("name, venue_label, night_start, status")
          .eq("id", groupId)
          .maybeSingle();
        if (!active) return;
        const row = data as GroupMeta | null;
        if (row) setMeta(row);
        if (!tab) open(row?.status === "live" ? "Live" : "Plan");
      } catch {
        if (active && !tab) open("Plan"); // the tab itself shows what's wrong
      }
    })();
    return () => {
      active = false;
    };
  }, [groupId, tab]);

  const tabBar = <Tabs label="Group sections" items={TAB_ITEMS} value={tab} onChange={setTab} />;

  return (
    <main className="relative mx-auto min-h-dvh w-full max-w-md overflow-x-clip pb-space-lg md:max-w-[1400px] md:px-space-lg">
      <NightSky />

      {/* Mobile (<768 px) sticky header */}
      <header className="sticky top-0 z-20 bg-header backdrop-blur-[14px] md:hidden">
        {tabBar}
      </header>

      {/* Tablet & Desktop (768 px+) full-width header */}
      <header className="hidden border-b py-space-md md:block">
        <div className="flex items-center justify-between gap-space-md">
          <div className="flex min-w-0 items-center gap-space-sm">
            <Link href="/" className="flex items-center gap-space-sm">
              <PenguinMark />
              <span className="font-display text-lg font-bold tracking-tight text-text">AfterParty</span>
            </Link>
            {meta && (
              <div className="min-w-0 border-l border-border pl-space-md">
                <p className="truncate font-display text-lg font-semibold text-text">{meta.name}</p>
                <p className="truncate text-xs text-muted">
                  {meta.venue_label}
                  {meta.night_start ? ` · ${formatIst(meta.night_start)}` : ""}
                </p>
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-space-md text-sm">
            <Link href="/" className="font-medium text-muted hover:text-text">
              My groups
            </Link>
            <Link href="/plan" className="font-medium text-muted hover:text-text">
              Planner
            </Link>
            <Link href="/profile" className="font-medium text-info underline">
              Profile
            </Link>
          </div>
        </div>
      </header>

      {/* Hero countdown: compact on mobile, full-width on tablet/desktop */}
      {(tab === "Plan" || tab === "Live") && (
        <div className="mx-space-md mt-space-sm md:mx-0 md:mt-space-md">
          <MidnightCountdown />
        </div>
      )}

      {/* Tablet/desktop tabs positioned above centre column for Plan & Rides (Live renders tabsSlot inside its 3-col centre column) */}
      {tab && tab !== "Live" && (
        <div className="hidden md:mx-auto md:mt-space-md md:block md:max-w-xl">{tabBar}</div>
      )}

      {!tab && <p className="p-space-md text-muted">Loading…</p>}
      {tab === "Plan" && <PlanTab groupId={groupId} onStarted={() => setTab("Live")} />}
      {tab === "Rides" && <RidesTab groupId={groupId} />}
      {tab === "Live" && (
        <LiveTab
          groupId={groupId}
          desktopTabs={tabBar}
          groupMeta={meta}
        />
      )}
    </main>
  );
}
