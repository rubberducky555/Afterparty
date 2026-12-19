"use client";

import { useEffect, useState } from "react";
import { backend } from "@/lib/backend";
import LiveTab from "./LiveTab";
import PlanTab from "./PlanTab";
import RidesTab from "./RidesTab";
import { Tabs } from "./ui";

const TABS = ["Plan", "Rides", "Live"] as const;
type Tab = (typeof TABS)[number];

/** Opens on `?tab=` (SMS links use `?tab=live`), else on Live while the night is live, else on Plan. */
export default function GroupTabs({ groupId, initialTab }: { groupId: string; initialTab?: string | string[] }) {
  const [tab, setTab] = useState<Tab | null>(() => TABS.find((t) => t.toLowerCase() === initialTab) ?? null);

  useEffect(() => {
    if (tab) return;
    const open = (t: Tab) => setTab((current) => current ?? t); // a tab tapped meanwhile wins
    (async () => {
      try {
        const { data } = await backend().from("groups").select("status").eq("id", groupId).maybeSingle();
        open(data?.status === "live" ? "Live" : "Plan");
      } catch {
        open("Plan"); // the tab itself shows what's wrong
      }
    })();
  }, [groupId, tab]);

  return (
    <main>
      <Tabs label="Group" tabs={TABS.map((t) => ({ value: t, label: t }))} value={tab} onChange={setTab} />
      {!tab && <p className="p-space-md text-muted">Loading…</p>}
      {tab === "Plan" && <PlanTab groupId={groupId} onStarted={() => setTab("Live")} />}
      {tab === "Rides" && <RidesTab groupId={groupId} />}
      {tab === "Live" && <LiveTab groupId={groupId} />}
    </main>
  );
}
