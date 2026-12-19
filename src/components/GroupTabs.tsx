"use client";

import { useState } from "react";
import LiveTab from "./LiveTab";
import PlanTab from "./PlanTab";
import RidesTab from "./RidesTab";

const TABS = ["Plan", "Rides", "Live"] as const;
type Tab = (typeof TABS)[number];

export default function GroupTabs({ groupId }: { groupId: string }) {
  const [tab, setTab] = useState<Tab>("Plan");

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
      {tab === "Plan" && <PlanTab groupId={groupId} onStarted={() => setTab("Live")} />}
      {tab === "Rides" && <RidesTab groupId={groupId} />}
      {tab === "Live" && <LiveTab groupId={groupId} />}
    </main>
  );
}
