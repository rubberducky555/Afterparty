"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { backend, myUserId, type GroupEventRow, type GroupRow, type MemberRow } from "@/lib/backend";
import { formatLastSeen, isLocationExpired, isLocationStale } from "@/lib/location";
import { formatDuration, formatTimeIst } from "@/lib/time";
import { CabAndLocation } from "./CabAndLocation";
import { CrowdCard } from "./CrowdCard";
import { FakeCall } from "./FakeCall";
import { SosButton } from "./SosButton";
import { StartNight } from "./StartNight";
import { Button, buttonClass, Card, CheckIcon, cn, PhoneIcon, StatusChip } from "./ui";

const POLL_MS = 5000;
const TICK_MS = 30_000;
const LATE_MINUTES = 20;

type LiveMember = Pick<
  MemberRow,
  | "user_id"
  | "name"
  | "status"
  | "deadline"
  | "buddy_id"
  | "reached_at"
  | "escalation_step"
  | "cab"
  | "last_lat"
  | "last_lng"
  | "last_location_at"
>;
type LiveEvent = Pick<GroupEventRow, "id" | "type" | "member_id" | "at" | "detail">;
type LiveGroup = Pick<GroupRow, "status" | "created_by">;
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
export default function LiveTab({ groupId }: { groupId: string }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [crowdTick, setCrowdTick] = useState(0);
  const latest = useRef(0); // a slow, older response must not overwrite a newer one

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const client = backend();
      const [me, g, m, e] = await Promise.all([
        myUserId(),
        client.from("groups").select("status, created_by").eq("id", groupId).maybeSingle(),
        client
          .from("members")
          .select("user_id, name, status, deadline, buddy_id, reached_at, escalation_step, cab, last_lat, last_lng, last_location_at")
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
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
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
    <a href={`tel:${encodeURIComponent(emergencyNumber)}`} className={buttonClass({ variant: "sos", block: true })}>
      <PhoneIcon /> SOS: call {emergencyNumber}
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
  const home = members.filter((m) => m.status === "reached");
  const allHome = home.length === members.length;
  const lastReachedAt = home.reduce<string | null>(
    (last, m) => (m.reached_at && (!last || Date.parse(m.reached_at) > Date.parse(last)) ? m.reached_at : last),
    null,
  );

  return (
    <section className="flex flex-col gap-space-md p-space-md">
      {loadError && (
        <p role="alert" className="text-sm text-danger">
          Can&apos;t refresh, so this board may be out of date: {loadError}
        </p>
      )}

      {allHome && (
        <Card role="status" tone="success">
          <h2 className="text-lg font-semibold text-success"><CheckIcon /> Everyone&apos;s home</h2>
          <p>
            {home.length}/{members.length} home safe{lastReachedAt && ` by ${formatTimeIst(lastReachedAt)}`}
          </p>
        </Card>
      )}

      {group?.status === "planning" && (
        <StartNight groupId={groupId} isCreator={group.created_by === me} onStarted={refresh} />
      )}

      <CrowdCard groupId={groupId} refreshKey={crowdTick} />

      {mine && mine.escalation_step > 0 && mine.status !== "reached" && (
        <Card role="alert" tone="warning">
          <h2 className="text-lg font-semibold text-warning">Reached home?</h2>
          <p>
            Tap Reached or Late +{LATE_MINUTES}
            {mine.deadline && `. You were due at ${formatTimeIst(mine.deadline)}`}.
          </p>
        </Card>
      )}

      <Card className="flex flex-col gap-space-sm">
        {mine?.status === "reached" ? (
          <p className="text-success"><CheckIcon /> You&apos;re checked in as home</p>
        ) : (
          <>
            <Button size="lg" block onClick={() => act("reached")} disabled={!mine || busy !== null}>
              {busy === "reached" ? (
                "Saving…"
              ) : (
                <>
                  <CheckIcon /> Reached
                </>
              )}
            </Button>
            <Button variant="secondary" block onClick={() => act("late")} disabled={!mine || busy !== null}>
              {busy === "late" ? "Saving…" : `Late +${LATE_MINUTES}`}
            </Button>
            <Button variant="secondary" block onClick={() => act("need-ride")} disabled={!mine || busy !== null}>
              {busy === "need-ride" ? "Requesting…" : "Need a ride"}
            </Button>
          </>
        )}
        <SosButton groupId={groupId} disabled={!mine} onSent={refresh} />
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

      {mine && (
        <CabAndLocation groupId={groupId} isReached={mine.status === "reached"} onChanged={refresh} />
      )}

      <FakeCall />

      <Card className="flex flex-col gap-space-sm">
        <h2 className="font-semibold">
          Home: {home.length} of {members.length}
        </h2>
        <ul className="divide-y divide-border">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center justify-between gap-space-sm py-space-sm">
              <span>
                <span className="block">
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
                <MemberLocation member={m} now={now} />
              </span>
              <div className="flex shrink-0 flex-col items-end gap-space-xs">
                <StatusChip status={m.status} />
                {mine && m.user_id !== me && m.status !== "reached" && (
                  <Button
                    variant="secondary"
                    size="sm"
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
    </section>
  );
}

function Deadline({ member, now }: { member: LiveMember; now: number }) {
  if (member.status === "reached") {
    return (
      <span className="block text-sm text-success">
        Home{member.reached_at && ` at ${formatTimeIst(member.reached_at)}`}
      </span>
    );
  }
  if (!member.deadline) return <span className="block text-sm text-muted">No deadline yet</span>;
  const left = Date.parse(member.deadline) - now;
  return (
    <span className={cn("block text-sm tabular-nums", left < 0 ? "text-danger" : "text-text")}>
      Due {formatTimeIst(member.deadline)} · {left < 0 ? `${formatDuration(left)} overdue` : `${formatDuration(left)} left`}
    </span>
  );
}

function MemberLocation({ member, now }: { member: LiveMember; now: number }) {
  if (member.status === "reached") return null;
  if (member.last_lat == null || member.last_lng == null || !member.last_location_at) return null;
  if (isLocationExpired(member.last_location_at, now)) return null;
  const stale = isLocationStale(member.last_location_at, now);
  return (
    <span className={cn("block text-sm tabular-nums", stale ? "text-warning" : "text-muted")}>
      Location: {member.last_lat.toFixed(5)}, {member.last_lng.toFixed(5)} · {formatLastSeen(member.last_location_at, now)}
      {stale ? " (stale)" : ""}
    </span>
  );
}
