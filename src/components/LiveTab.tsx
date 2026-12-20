"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { backend, getMyProfile, myUserId, type GroupEventRow, type GroupRow, type MemberRow } from "@/lib/backend";
import { formatLastSeen, isLocationExpired, isLocationStale } from "@/lib/location";
import { formatDuration, formatTimeIst } from "@/lib/time";
import { firstNameOnly } from "@/lib/wrapped";
import { CabAndLocation } from "./CabAndLocation";
import { CrowdCard } from "./CrowdCard";
import { FakeCall } from "./FakeCall";
import { Huddle, SNOW_BURST_MS, SnowBurst, SnowGlobe } from "./FestiveEffects";
import { LastMetroBanner } from "./LastMetroBanner";
import { NightWrappedCard } from "./NightWrappedCard";
import { SafeSpotsCard } from "./SafeSpotsCard";
import { useShell } from "./shell";
import { SosButton } from "./SosButton";
import { StartNight } from "./StartNight";
import {
  ActionTile,
  Avatar,
  Button,
  buttonClass,
  CabIcon,
  Card,
  cn,
  HouseIcon,
  type MemberMark,
  memberSeats,
  PenguinMark,
  PinIcon,
  SnowflakeIcon,
  StatusChip,
  Toast,
} from "./ui";

const POLL_MS = 5000;
const TICK_MS = 30_000;
const LATE_MINUTES = 20;
const TOAST_MS = 8000;
const BOARD_ID = "live-board";

type LiveMember = Pick<
  MemberRow,
  | "user_id"
  | "name"
  | "status"
  | "deadline"
  | "leave_by"
  | "route"
  | "buddy_id"
  | "reached_at"
  | "escalation_step"
  | "cab"
  | "last_lat"
  | "last_lng"
  | "last_location_at"
>;
type LiveEvent = Pick<GroupEventRow, "id" | "type" | "member_id" | "at" | "detail">;
type LiveGroup = Pick<GroupRow, "status" | "created_by" | "venue_station" | "night_start">;
type Board = { me: string | null; group: LiveGroup | null; members: LiveMember[]; events: LiveEvent[] };

/** Feed text for each event type (SPEC §6); the member's name goes in front. */
const EVENT_TEXT: Record<string, string> = {
  reached: "reached home",
  late: "is running late",
  nudge: "was asked to check in",
  buddy_alert: "hasn't checked in: buddy alerted",
  group_alert: "still hasn't checked in: group alerted",
  emergency_sms: "hasn't checked in: emergency alert",
  emergency_call: "emergency contact call",
  call_failed: "had an emergency call that failed",
  sos: "sent an SOS",
  vouch: "checked in",
  cab: "is in a cab",
  need_ride: "needs a ride",
  sms_failed: "had an alert SMS that failed",
};

/** Live tab (SPEC §5): the board, polled every 5 s as the signed-in user (RLS), and my buttons. */
export default function LiveTab({
  groupId,
  onHeaderChange,
}: {
  groupId: string;
  /** Something the group header shows has changed (status, member count, my leave-by or check-in). */
  onHeaderChange?: () => void;
}) {
  const { silentSharing } = useShell();
  const [board, setBoard] = useState<Board | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showBurst, setShowBurst] = useState(false);
  const [checkedInAt, setCheckedInAt] = useState<string | null>(null); // shows the toast
  const [justHomeId, setJustHomeId] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [crowdTick, setCrowdTick] = useState(0);
  const [silentSosEnabled, setSilentSosEnabled] = useState(false);
  const [consentLocation, setConsentLocation] = useState(false);
  const [safetyMode, setSafetyMode] = useState(false); // mine, and only ever shown to me
  const [cabOpen, setCabOpen] = useState(false);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [hideOwnLocation, setHideOwnLocation] = useState(false);
  const latest = useRef(0); // a slow, older response must not overwrite a newer one

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const client = backend();
      const [me, g, m, e] = await Promise.all([
        myUserId(),
        client.from("groups").select("status, created_by, venue_station, night_start").eq("id", groupId).maybeSingle(),
        client
          .from("members")
          .select("user_id, name, status, deadline, leave_by, route, buddy_id, reached_at, escalation_step, cab, last_lat, last_lng, last_location_at")
          .eq("group_id", groupId)
          .order("deadline", { ascending: true, nullsFirst: false })
          .order("user_id"),
        client
          .from("group_events")
          .select("id, type, member_id, at, detail")
          .eq("group_id", groupId)
          .order("at", { ascending: false })
          .limit(20),
      ]);
      if (g.error) throw new Error(g.error.message);
      if (m.error) throw new Error(m.error.message);
      if (e.error) throw new Error(e.error.message);
      if (request !== latest.current) return;
      setBoard({
        me,
        group: g.data as LiveGroup | null,
        members: (m.data ?? []) as LiveMember[],
        events: (e.data ?? []) as LiveEvent[],
      });
      setCrowdTick((n) => n + 1);
      setLoadError(null);
    } catch (err) {
      if (request === latest.current) setLoadError((err as Error).message);
    }
  }, [groupId]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      await refresh();
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [refresh]);

  useEffect(() => {
    const kickoff = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    getMyProfile()
      .then(({ profile }) => {
        if (!active) return;
        setSilentSosEnabled(Boolean(profile?.silentSosEnabled));
        setConsentLocation(Boolean(profile?.consentLocation));
        setSafetyMode(Boolean(profile?.safetyMode));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!checkedInAt) return;
    const timer = setTimeout(() => setCheckedInAt(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [checkedInAt]);

  const myRow = board?.members.find((m) => m.user_id === board.me);
  const headerKey = board && [board.group?.status, board.members.length, myRow?.leave_by, myRow?.status].join("|");
  useEffect(() => {
    if (headerKey) onHeaderChange?.();
  }, [headerKey, onHeaderChange]);

  // Fallback for the scheduler (SPEC §8.4): an open board also runs the escalation. Ticks are
  // idempotent, so it doesn't matter how many people have it open.
  const ticking = board?.group?.status === "live" && board.members.some((m) => m.status !== "reached");
  useEffect(() => {
    if (!ticking) return;
    const tick = () => {
      api(`/api/groups/${groupId}/tick`, { method: "POST" }).catch(() => {}); // the next one retries
    };
    tick();
    const timer = setInterval(tick, TICK_MS);
    return () => clearInterval(timer);
  }, [groupId, ticking]);

  async function act(action: "reached" | "late" | "need-ride") {
    setBusy(action);
    setActionError(null);
    setActionNote(null);
    try {
      const res = await api<{ sent?: number; failed?: number; reachedAt?: string }>(`/api/groups/${groupId}/${action}`, {
        method: "POST",
        body: action === "late" ? { minutes: LATE_MINUTES } : action === "need-ride" ? {} : undefined,
      });
      if (action === "reached") {
        setShowBurst(true);
        setTimeout(() => setShowBurst(false), SNOW_BURST_MS);
        setCheckedInAt(res.reachedAt ?? new Date().toISOString());
        setJustHomeId(board?.me ?? null);
      }
      if (action === "need-ride") {
        setActionNote(
          res.failed && res.failed > 0
            ? `Ride request posted (${res.sent ?? 0} driver SMS sent, ${res.failed} failed — see Updates).`
            : res.sent && res.sent > 0
              ? `Ride request posted (${res.sent} driver SMS sent).`
              : "Ride request posted to the group and Rides tab.",
        );
      }
      await refresh();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function vouch(targetId: string, targetName: string) {
    setBusy(`vouch:${targetId}`);
    setActionError(null);
    setActionNote(null);
    try {
      const res = await api<{ minutes: number }>(`/api/groups/${groupId}/vouch/${encodeURIComponent(targetId)}`, {
        method: "POST",
      });
      setActionNote(`Checked in with ${targetName} (+${res.minutes} min).`);
      await refresh();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const emergencyNumber = process.env.NEXT_PUBLIC_EMERGENCY_NUMBER?.trim() || "112";
  const sosFallback = (
    <a href={`tel:${encodeURIComponent(emergencyNumber)}`} className={buttonClass({ variant: "danger", block: true })}>
      SOS: call {emergencyNumber}
    </a>
  );

  if (!board || board.members.length === 0) {
    return (
      <section className="flex flex-col gap-space-md p-space-md">
        {loadError ? (
          <p className="text-danger">Can&apos;t load the board: {loadError}</p>
        ) : (
          <p className="text-muted">{board ? "Group not found, or you're not a member of it." : "Loading…"}</p>
        )}
        {sosFallback}
      </section>
    );
  }

  const { me, group, members, events } = board;
  const names = new Map(members.map((m) => [m.user_id, m.name || "—"]));
  const mine = members.find((m) => m.user_id === me);
  const safeSpotsLocationKey =
    mine &&
    mine.last_lat != null &&
    mine.last_lng != null &&
    mine.last_location_at &&
    now !== null &&
    !isLocationExpired(mine.last_location_at, now)
      ? `${mine.last_lat.toFixed(3)},${mine.last_lng.toFixed(3)}`
      : "fallback";
  const home = members.filter((m) => m.status === "reached");
  const allHome = home.length === members.length;
  const lastReachedAt = home.reduce<string | null>(
    (last, m) => (m.reached_at && (!last || Date.parse(m.reached_at) > Date.parse(last)) ? m.reached_at : last),
    null,
  );

  const isReached = mine?.status === "reached";

  // Scarf colours come from this fixed order, never from the board's (which is sorted by deadline).
  const seats = memberSeats(members.map((m) => m.user_id));
  const seatOf = (id: string) => seats.get(id) ?? 0;
  const marks: MemberMark[] = members
    .map((m) => ({ id: m.user_id, name: m.name || "—", seat: seatOf(m.user_id), home: m.status === "reached" }))
    .sort((a, b) => a.seat - b.seat);
  // Night Wrapped only has first names, so a name that two members share gets no colour.
  const firstNames = members.map((m) => firstNameOnly(m.name));
  const seatByName = new Map(
    members
      .map((m, i) => [firstNames[i], seatOf(m.user_id)] as const)
      .filter(([name]) => firstNames.filter((n) => n === name).length === 1),
  );

  // On phones the column wrappers are `contents`, so the cards follow `order-*` in one list: notices,
  // board, my buttons, getting home, area and updates. From md up they are real columns.
  // SosButton, CabAndLocation and FakeCall must keep their place in the tree: remounting them stops
  // location sharing or cancels a call.
  return (
    <section className="flex flex-col gap-space-md p-space-md md:grid md:grid-cols-[280px_minmax(0,1fr)] md:items-start md:gap-space-lg md:px-0 md:pt-space-md lg:grid-cols-[290px_minmax(0,1fr)_320px] xl:grid-cols-[310px_minmax(0,1fr)_340px]">
      <div className="pointer-events-none fixed inset-x-0 top-1/3 z-30">
        <SnowBurst active={showBurst} />
      </div>
      {checkedInAt && (
        <Toast
          icon={<SnowflakeIcon />}
          title="You're home, stay warm"
          detail={`Checked in at ${formatTimeIst(checkedInAt)} · location sharing stopped`}
          action={
            <Button
              variant="ghost"
              className="text-sm"
              onClick={() => document.getElementById(BOARD_ID)?.scrollIntoView({ block: "start" })}
            >
              Board
            </Button>
          }
          onDismiss={() => setCheckedInAt(null)}
        />
      )}

      {/* Centre column: notices, then getting home */}
      <div className="contents min-w-0 flex-col gap-space-md md:col-start-2 md:row-start-1 md:flex">
        <div className="order-1 flex min-w-0 flex-col gap-space-md empty:hidden">
          {loadError && (
            <p role="alert" className="text-sm text-danger">
              Can&apos;t refresh, so this board may be out of date: {loadError}
            </p>
          )}

          {allHome && (
            <div className="flex flex-col items-center gap-space-xs text-center">
              <SnowGlobe members={marks} />
              <div role="status" className="mt-space-sm">
                <h2 className="text-2xl font-bold">Everyone&apos;s home</h2>
                <p className="text-muted tabular-nums">
                  {home.length}/{members.length} home safe{lastReachedAt && ` by ${formatTimeIst(lastReachedAt)}`}
                </p>
              </div>
              <p className="text-xs text-muted">Tap the globe to shake it</p>
            </div>
          )}

          {(allHome || group?.status === "done") && (
            <NightWrappedCard groupId={groupId} refreshKey={crowdTick} seatByName={seatByName} />
          )}

          {group?.status === "planning" && (
            <StartNight groupId={groupId} isCreator={group.created_by === me} onStarted={refresh} />
          )}

          {/* Calm card: a still penguin and nothing else that moves */}
          {mine && mine.escalation_step > 0 && !isReached && (
            <Card className="flex flex-col gap-space-sm border-warning">
              <div className="flex items-center gap-space-md">
                <div role="alert" className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold text-warning">Reached home?</h2>
                  <p className="text-sm">
                    Tap Reached or Late +{LATE_MINUTES}
                    {mine.deadline && `. You were due at ${formatTimeIst(mine.deadline)}`}.
                  </p>
                </div>
                <PenguinMark pose="lantern" still className="h-16 w-[70px]" />
              </div>
              <div className="grid grid-cols-2 gap-space-sm">
                <Button onClick={() => act("reached")} disabled={busy !== null}>
                  {busy === "reached" ? "Saving…" : "Reached ✓"}
                </Button>
                <Button variant="secondary" onClick={() => act("late")} disabled={busy !== null}>
                  {busy === "late" ? "Saving…" : `Late +${LATE_MINUTES}`}
                </Button>
              </div>
            </Card>
          )}

          {mine && !isReached && (
            <LastMetroBanner
              stationName={group?.venue_station}
              routeLegs={mine.route?.legs}
              leaveByIso={mine.leave_by}
              nightStartIso={group?.night_start}
            />
          )}

          {/* Only for sharing I turned on myself: a silent SOS must leave no trace on this screen */}
          {sharingLocation && mine && !isReached && (
            <p
              role="status"
              className="flex items-center gap-space-sm rounded-lg border border-info/40 bg-surface p-space-sm text-sm"
            >
              <PinIcon className="h-5 w-5 text-info" />
              <span className="min-w-0">
                <strong className="font-semibold">Sharing live location</strong> with your group and anyone with your
                share link · stops when you tap Reached
              </span>
            </p>
          )}
        </div>

        <div className="order-4 flex min-w-0 flex-col gap-space-md">
          <FakeCall
            cabTile={
              mine &&
              !isReached && (
                <ActionTile
                  icon={<CabIcon />}
                  highlight={safetyMode}
                  aria-expanded={cabOpen}
                  onClick={() => setCabOpen((open) => !open)}
                >
                  I&apos;m in a cab
                </ActionTile>
              )
            }
          />

          {mine && (
            <CabAndLocation
              groupId={groupId}
              isReached={isReached}
              cabOpen={cabOpen}
              onCabOpenChange={setCabOpen}
              onSharingChange={setSharingLocation}
              onChanged={refresh}
            />
          )}

          <SafeSpotsCard groupId={groupId} locationKey={safeSpotsLocationKey} />
        </div>
      </div>

      {/* Left column: the board */}
      <div className="contents min-w-0 md:col-start-1 md:row-start-1 md:block">
        <Card id={BOARD_ID} className="order-2 scroll-mt-space-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-x-space-sm">
            <h2 className="text-lg font-semibold tabular-nums">
              {home.length}/{members.length} home safe
            </h2>
            <p className="text-xs text-muted">Times are Delhi time (IST)</p>
          </div>
          {!allHome && (
            <div className="pt-space-sm">
              <Huddle members={marks} justHomeId={justHomeId} />
            </div>
          )}
          <ul className="-mb-space-sm mt-space-md divide-y divide-border border-t">
            {members.map((m) => (
              <li key={m.user_id} className="flex items-start gap-space-sm py-space-sm">
                <Avatar name={m.name || "—"} seat={seatOf(m.user_id)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-space-sm gap-y-space-xs">
                    <span className="min-w-0 font-semibold break-words">
                      {m.name || "—"}
                      {m.user_id === me && <span className="font-normal text-muted"> (you)</span>}
                      {m.user_id.startsWith("demo-") && <span className="font-normal text-muted"> (demo)</span>}
                    </span>
                    <StatusChip status={m.status} />
                  </div>
                  <Deadline member={m} now={now} />
                  <div className="flex items-end justify-between gap-space-sm">
                    <div className="min-w-0">
                      <span className="block text-sm text-muted">
                        {m.buddy_id ? `Buddy: ${names.get(m.buddy_id) ?? "left the group"}` : "No buddy yet"}
                      </span>
                      {m.cab && (
                        <span className="block text-sm text-muted">
                          Cab: {m.cab.plate}
                          {m.cab.driverName ? ` · driver ${m.cab.driverName}` : ""}
                        </span>
                      )}
                      {!((hideOwnLocation || silentSharing) && m.user_id === me) && (
                        <MemberLocation member={m} now={now} />
                      )}
                    </div>
                    {mine && m.user_id !== me && m.status !== "reached" && (
                      <Button
                        variant="secondary"
                        className="shrink-0 text-xs"
                        disabled={busy !== null}
                        onClick={() => vouch(m.user_id, m.name || "member")}
                      >
                        {busy === `vouch:${m.user_id}` ? "Saving…" : "With me"}
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Right column (below the others on tablets, sticky on desktop): my buttons, area, updates */}
      <div className="contents min-w-0 flex-col gap-space-md md:col-span-2 md:flex lg:sticky lg:top-below-header lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:self-start">
        <Card className="order-3 flex flex-col gap-space-sm">
          {isReached ? (
            <p className="flex items-center justify-center gap-space-sm text-sm font-semibold text-success">
              <HouseIcon />
              You&apos;re checked in as home ✓
            </p>
          ) : (
            <>
              <Button block onClick={() => act("reached")} disabled={!mine || busy !== null}>
                {busy === "reached" ? "Saving…" : "Reached ✓"}
              </Button>
              <div className="grid grid-cols-2 gap-space-sm">
                <Button variant="secondary" onClick={() => act("late")} disabled={!mine || busy !== null}>
                  {busy === "late" ? "Saving…" : `Late +${LATE_MINUTES}`}
                </Button>
                <Button variant="secondary" onClick={() => act("need-ride")} disabled={!mine || busy !== null}>
                  {busy === "need-ride" ? "Requesting…" : "Need a ride"}
                </Button>
              </div>
            </>
          )}
          {actionNote && (
            <p role="status" className="text-sm text-muted">
              {actionNote}
            </p>
          )}
          {actionError && (
            <p role="alert" className="text-sm text-danger">
              {actionError}
            </p>
          )}
          <SosButton
            groupId={groupId}
            disabled={!mine}
            silentSosEnabled={silentSosEnabled}
            consentLocation={consentLocation}
            isReached={isReached}
            onSent={refresh}
            onSilentLocationStart={() => setHideOwnLocation(true)}
          />
        </Card>

        <div className="order-5 flex min-w-0 flex-col gap-space-md">
          <CrowdCard groupId={groupId} refreshKey={crowdTick} />

          <Card>
            <h2 className="font-semibold">Updates</h2>
            {events.length === 0 && <p className="mt-space-sm text-sm text-muted">Nothing yet.</p>}
            <ul className="divide-y divide-border">
              {events.map((e) => (
                <li key={e.id} className="py-space-sm text-sm break-words last:pb-0">
                  <span className="text-muted tabular-nums">{formatTimeIst(e.at)}</span> ·{" "}
                  {(e.member_id && names.get(e.member_id)) || "Someone"} {EVENT_TEXT[e.type] ?? e.type}
                  {e.detail && ` (${e.detail})`}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </section>
  );
}

function Deadline({ member, now }: { member: LiveMember; now: number | null }) {
  if (member.status === "reached") {
    return (
      <span className="block text-sm text-success">
        Home{member.reached_at && ` at ${formatTimeIst(member.reached_at)}`}
      </span>
    );
  }
  if (!member.deadline) return <span className="block text-sm text-muted">No deadline yet</span>;
  if (now === null) {
    return <span className="block text-sm text-text tabular-nums">Due {formatTimeIst(member.deadline)}</span>;
  }
  const left = Date.parse(member.deadline) - now;
  return (
    <span className={cn("block text-sm tabular-nums", left < 0 ? "text-danger" : "text-text")}>
      Due {formatTimeIst(member.deadline)} · {left < 0 ? `${formatDuration(left)} overdue` : `${formatDuration(left)} left`}
    </span>
  );
}

function MemberLocation({ member, now }: { member: LiveMember; now: number | null }) {
  if (member.status === "reached") return null;
  if (now === null || member.last_lat == null || member.last_lng == null || !member.last_location_at) return null;
  if (isLocationExpired(member.last_location_at, now)) return null;
  const stale = isLocationStale(member.last_location_at, now);
  return (
    <span className={cn("block text-sm tabular-nums", stale ? "text-warning" : "text-muted")}>
      Location: {member.last_lat.toFixed(5)}, {member.last_lng.toFixed(5)} · {formatLastSeen(member.last_location_at, now)}
      {stale ? " (stale)" : ""}
    </span>
  );
}
