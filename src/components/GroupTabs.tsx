"use client";

import { useEffect, useState } from "react";
import { backend } from "@/lib/backend";
import LiveTab from "./LiveTab";
import PlanTab from "./PlanTab";
import RidesTab from "./RidesTab";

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
      <nav className="flex border-b">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`flex-1 py-3 ${tab === t ? "border-b-2 border-primary font-semibold" : "text-muted"}`}
          >
            {t}
          </button>
        ))}
      </nav>
      {!tab && <p className="p-space-md text-muted">Loading…</p>}
      {tab === "Plan" && <PlanTab groupId={groupId} onStarted={() => setTab("Live")} />}
      {tab === "Rides" && <RidesTab groupId={groupId} />}
      {tab === "Live" && <LiveTab groupId={groupId} />}
    </main>
  );
}
