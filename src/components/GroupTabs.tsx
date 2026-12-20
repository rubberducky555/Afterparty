"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { backend, myUserId, type GroupRow, type MemberRow } from "@/lib/backend";
import { formatIst, formatTimeIst } from "@/lib/time";
import { Aurora, MidnightCountdown } from "./FestiveEffects";
import LiveTab from "./LiveTab";
import PlanTab from "./PlanTab";
import RidesTab from "./RidesTab";
import { useShell } from "./shell";
import { ClockIcon, cn, FootprintsIcon, HouseIcon, PeopleIcon, Tabs } from "./ui";

const TABS = ["Plan", "Rides", "Live"] as const;
type Tab = (typeof TABS)[number];
const TAB_ITEMS = TABS.map((t) => ({ value: t, label: t }));

type GroupMeta = Pick<GroupRow, "name" | "venue_label" | "venue_station" | "night_start" | "status"> & {
  members: Pick<MemberRow, "user_id" | "leave_by" | "status">[];
};

const STATUS: Record<GroupRow["status"], { text: string; className: string; Icon: typeof ClockIcon }> = {
  planning: { text: "Planning", className: "border-border text-muted", Icon: ClockIcon },
  live: { text: "Night is on", className: "border-warning text-warning", Icon: FootprintsIcon },
  done: { text: "Done", className: "border-success text-success", Icon: HouseIcon },
};

/** Opens on `?tab=` (SMS links use `?tab=live`), else on Live while the night is live, else on Plan. */
export default function GroupTabs({ groupId, initialTab }: { groupId: string; initialTab?: string | string[] }) {
  const [tab, setTab] = useState<Tab | null>(() => TABS.find((t) => t.toLowerCase() === initialTab) ?? null);
  const [liveOpened, setLiveOpened] = useState(false);
  const [meta, setMeta] = useState<GroupMeta | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const latest = useRef(0); // a slow, older response must not overwrite a newer one
  const { refresh: refreshShell } = useShell();

  // Once opened, Live stays mounted: unmounting it stops location sharing and cancels a fake call.
  if (tab === "Live" && !liveOpened) setLiveOpened(true);

  const loadMeta = useCallback(async () => {
    const request = ++latest.current;
    const open = (t: Tab) => setTab((current) => current ?? t); // a tab tapped meanwhile wins
    try {
      const [uid, { data }] = await Promise.all([
        myUserId(),
        backend()
          .from("groups")
          .select("name, venue_label, venue_station, night_start, status, members(user_id, leave_by, status)")
          .eq("id", groupId)
          .maybeSingle(),
      ]);
      if (request !== latest.current) return;
      const row = data as GroupMeta | null;
      setMe(uid);
      if (row) setMeta(row);
      open(row?.status === "live" ? "Live" : "Plan");
    } catch {
      if (request === latest.current) open("Plan"); // the tab itself shows what's wrong
    }
  }, [groupId]);

  useEffect(() => {
    (async () => {
      await loadMeta();
    })();
  }, [loadMeta, tab]);

  // The SOS pill alerts only live groups, so it must know as soon as this night starts or ends.
  const status = meta?.status;
  useEffect(() => {
    if (status) refreshShell();
  }, [status, refreshShell]);

  return (
    <main className="page-enter relative mx-auto min-h-dvh w-full max-w-md overflow-x-clip pb-space-lg md:max-w-[1400px] md:px-space-lg">
      <div className="relative">
        {tab === "Live" && <Aurora />}
        {meta && <GroupHeader meta={meta} me={me} />}
      </div>

      <div className="sticky top-header z-20 mt-space-sm bg-header px-space-md backdrop-blur-[14px] md:static md:mx-auto md:max-w-xl md:bg-transparent md:px-0 md:backdrop-blur-none">
        <Tabs label="Group sections" items={TAB_ITEMS} value={tab} onChange={setTab} />
      </div>

      {!tab && <p className="p-space-md text-muted">Loading…</p>}
      {tab === "Plan" && <PlanTab groupId={groupId} onStarted={() => setTab("Live")} />}
      {tab === "Rides" && <RidesTab groupId={groupId} />}
      {liveOpened && (
        <div hidden={tab !== "Live"}>
          <LiveTab groupId={groupId} onHeaderChange={loadMeta} />
        </div>
      )}
    </main>
  );
}

function GroupHeader({ meta, me }: { meta: GroupMeta; me: string | null }) {
  const { text, className, Icon } = STATUS[meta.status];
  const mine = meta.members.find((m) => m.user_id === me);
  const count = meta.members.length;
  const details = [
    meta.venue_label,
    meta.night_start && `${formatIst(meta.night_start)} IST`,
    meta.venue_station && `near ${meta.venue_station}`,
  ].filter(Boolean);

  return (
    <header className="flex flex-col gap-space-sm px-space-md pt-space-md md:flex-row md:items-center md:justify-between md:gap-space-lg md:px-0">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold break-words">{meta.name}</h1>
        <p className="text-sm text-muted">{details.join(" · ")}</p>
        <div className="mt-space-sm flex flex-wrap items-center gap-space-sm text-xs font-semibold">
          <span className={cn("inline-flex items-center gap-1 rounded-full border px-space-sm py-[3px]", className)}>
            <Icon className="h-3.5 w-3.5" />
            {text}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-tint px-space-sm py-1 text-info">
            <PeopleIcon className="h-3.5 w-3.5" />
            {count} {count === 1 ? "member" : "members"}
          </span>
          {meta.status === "live" && mine?.leave_by && mine.status !== "reached" && (
            <span className="tabular-nums">Leave by {formatTimeIst(mine.leave_by)}</span>
          )}
        </div>
      </div>
      {meta.status === "planning" && meta.night_start && (
        <MidnightCountdown
          party={{ startsAt: meta.night_start, label: `Starts in · ${formatTimeIst(meta.night_start)} IST` }}
          className="md:w-96 md:shrink-0"
        />
      )}
    </header>
  );
}
