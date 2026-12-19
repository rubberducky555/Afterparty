"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { backend, getMyProfile, myUserId, type GroupEventRow, type GroupRow, type MemberRow } from "@/lib/backend";
import { formatLastSeen, isLocationExpired, isLocationStale } from "@/lib/location";
import { formatDuration, formatTimeIst } from "@/lib/time";
import { CabAndLocation } from "./CabAndLocation";
import { CrowdCard } from "./CrowdCard";
import { FakeCall } from "./FakeCall";
import { ConfettiBurst, FireworksLayer } from "./FestiveEffects";
import { LastMetroBanner } from "./LastMetroBanner";
import { NightWrappedCard } from "./NightWrappedCard";
import { SafeSpotsCard } from "./SafeSpotsCard";
import { SosButton } from "./SosButton";
import { StartNight } from "./StartNight";
import { Button, buttonClass, Card, cn, StatusChip } from "./ui";

const POLL_MS = 5000;
const TICK_MS = 30_000;
const LATE_MINUTES = 20;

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
  desktopTabs,
  groupMeta,
}: {
  groupId: string;
  desktopTabs?: React.ReactNode;
  groupMeta?: { name: string; venue_label: string | null; night_start: string | null; status: GroupRow["status"] } | null;
}) {
  const [board, setBoard] = useState<Board | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [crowdTick, setCrowdTick] = useState(0);
  const [silentSosEnabled, setSilentSosEnabled] = useState(false);
  const [consentLocation, setConsentLocation] = useState(false);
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
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
      const res = await api<{ sent?: number; failed?: number }>(`/api/groups/${groupId}/${action}`, {
        method: "POST",
        body: action === "late" ? { minutes: LATE_MINUTES } : action === "need-ride" ? {} : undefined,
      });
      if (action === "reached") {
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 1200);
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

  return (
    <section className="flex flex-col gap-space-md p-space-md md:grid md:grid-cols-[280px_minmax(0,1fr)] md:items-start md:gap-space-lg md:px-0 md:pt-space-md lg:grid-cols-[290px_minmax(0,1fr)_320px] xl:grid-cols-[310px_minmax(0,1fr)_340px]">
      {/* Tablet/Desktop Right Column (sticky on lg+): SOS, check-in actions, crowd pulse & event feed.
          Mobile preserves exact original order via flex `order-*` classes. */}
      <aside className="order-2 flex min-w-0 flex-col gap-space-md md:col-span-2 md:order-3 lg:sticky lg:top-space-md lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:order-3 lg:self-start">
        <Card className="relative z-10 flex flex-col gap-space-sm">
          <SosButton
            groupId={groupId}
            disabled={!mine}
            silentSosEnabled={silentSosEnabled}
            consentLocation={consentLocation}
            isReached={mine?.status === "reached"}
            onSent={refresh}
            onSilentLocationStart={() => setHideOwnLocation(true)}
          />
          <ConfettiBurst active={showConfetti} />
          {mine?.status === "reached" ? (
            <p className="text-center text-sm font-semibold text-success">You&apos;re checked in as home ✓</p>
          ) : (
            <>
              <Button variant="success" block onClick={() => act("reached")} disabled={!mine || busy !== null}>
                {busy === "reached" ? "Saving…" : "Reached ✓"}
              </Button>
              <Button variant="warning" block onClick={() => act("late")} disabled={!mine || busy !== null}>
                {busy === "late" ? "Saving…" : `Late +${LATE_MINUTES}`}
              </Button>
              <Button variant="secondary" block onClick={() => act("need-ride")} disabled={!mine || busy !== null}>
                {busy === "need-ride" ? "Requesting…" : "Need a ride"}
              </Button>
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
        </Card>

        <CrowdCard groupId={groupId} refreshKey={crowdTick} />

        <Card className="flex flex-col gap-space-sm">
          <h2 className="font-semibold">Updates</h2>
          {events.length === 0 && <p className="text-sm text-muted">Nothing yet.</p>}
          <ul className="flex flex-col gap-space-xs">
            {events.map((e) => (
              <li key={e.id} className="text-sm">
                <span className="text-muted">{formatTimeIst(e.at)}</span>{" "}
                {(e.member_id && names.get(e.member_id)) || "Someone"} {EVENT_TEXT[e.type] ?? e.type}
                {e.detail && ` (${e.detail})`}
              </li>
            ))}
          </ul>
        </Card>
      </aside>

      {/* Centre Column: pill tabs (md+), errors, morning banner, StartNight, nudge, cab & live location, fake call */}
      <div className="order-1 flex min-w-0 flex-col gap-space-md md:col-start-2 md:row-start-1 md:order-2 lg:col-start-2">
        {desktopTabs && <div className="hidden md:block">{desktopTabs}</div>}

        {loadError && (
          <p role="alert" className="text-sm text-danger">
            Can&apos;t refresh, so this board may be out of date: {loadError}
          </p>
        )}

        {allHome && (
          <Card role="status" className="relative overflow-hidden border-success-fill/80">
            <FireworksLayer />
            <div className="relative z-10">
              <h2 className="font-display text-xl font-bold text-success">Everyone&apos;s home ✓</h2>
              <p className="text-sm text-text">
                {home.length}/{members.length} home safe{lastReachedAt && ` by ${formatTimeIst(lastReachedAt)}`}
              </p>
            </div>
          </Card>
        )}

        {(allHome || group?.status === "done") && <NightWrappedCard groupId={groupId} refreshKey={crowdTick} />}

        {group?.status === "planning" && (
          <StartNight groupId={groupId} isCreator={group.created_by === me} onStarted={refresh} />
        )}

        {mine && mine.escalation_step > 0 && mine.status !== "reached" && (
          <Card role="alert" className="border-info/80">
            <h2 className="font-display text-lg font-semibold text-info">Reached home?</h2>
            <p className="text-sm text-text">
              Tap Reached or Late +{LATE_MINUTES}
              {mine.deadline && `. You were due at ${formatTimeIst(mine.deadline)}`}.
            </p>
          </Card>
        )}

        {mine && mine.status !== "reached" && (
          <LastMetroBanner
            stationName={group?.venue_station}
            routeLegs={mine.route?.legs}
            leaveByIso={mine.leave_by}
            nightStartIso={group?.night_start}
          />
        )}

        {mine && (
          <CabAndLocation groupId={groupId} isReached={mine.status === "reached"} onChanged={refresh} />
        )}

        <SafeSpotsCard groupId={groupId} locationKey={safeSpotsLocationKey} />

        <FakeCall />
      </div>

      {/* Left Column (md+): group info + members list with status chips, leave-by / deadline & buddy */}
      <aside className="order-3 flex min-w-0 flex-col gap-space-md md:col-start-1 md:row-start-1 md:order-1 lg:col-start-1">
        {groupMeta && (
          <Card className="hidden flex-col gap-space-xs md:flex">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-gold">Group</p>
            <h2 className="font-display text-lg font-semibold text-text">{groupMeta.name}</h2>
            {groupMeta.venue_label && <p className="text-sm text-muted">{groupMeta.venue_label}</p>}
          </Card>
        )}

        <Card className="flex flex-col gap-space-sm">
          <h2 className="font-semibold">
            Home: {home.length} of {members.length}
          </h2>
          <ul className="divide-y divide-border">
            {members.map((m) => (
              <li key={m.user_id} className="flex items-start justify-between gap-space-sm py-space-sm">
                <span className="min-w-0">
                  <span className="block break-words">
                    {m.name || "—"}
                    {m.user_id === me && <span className="text-muted"> (you)</span>}
                    {m.user_id.startsWith("demo-") && <span className="text-muted"> (demo)</span>}
                  </span>
                  <Deadline member={m} now={now} />
                  <span className="block text-sm text-muted">
                    {m.buddy_id ? `Buddy: ${names.get(m.buddy_id) ?? "left the group"}` : "No buddy yet"}
                  </span>
                  {m.cab && (
                    <span className="block text-sm text-muted">
                      Cab: {m.cab.plate}
                      {m.cab.driverName ? ` · driver ${m.cab.driverName}` : ""}
                    </span>
                  )}
                  {!(hideOwnLocation && m.user_id === me) && <MemberLocation member={m} now={now} />}
                </span>
                <div className="flex shrink-0 flex-col items-end gap-space-xs">
                  <StatusChip status={m.status} />
                  {mine && m.user_id !== me && m.status !== "reached" && (
                    <Button
                      variant="secondary"
                      className="px-space-sm py-space-xs text-xs"
                      disabled={busy !== null}
                      onClick={() => vouch(m.user_id, m.name || "member")}
                    >
                      {busy === `vouch:${m.user_id}` ? "Saving…" : "With me"}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">Times are Delhi time (IST).</p>
        </Card>
      </aside>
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
