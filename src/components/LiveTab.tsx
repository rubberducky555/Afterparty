"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { backend, myUserId, type GroupEventRow, type MemberRow } from "@/lib/backend";
import { formatDuration, formatTimeIst } from "@/lib/time";
import { Button, buttonClass, Card, cn, StatusChip } from "./ui";

const POLL_MS = 5000;
const LATE_MINUTES = 20;

type LiveMember = Pick<MemberRow, "user_id" | "name" | "status" | "deadline" | "buddy_id" | "reached_at">;
type LiveEvent = Pick<GroupEventRow, "id" | "type" | "member_id" | "at" | "detail">;
type Board = { me: string | null; members: LiveMember[]; events: LiveEvent[] };

/** Feed text for each event type (SPEC §6); the member's name goes in front. */
const EVENT_TEXT: Record<string, string> = {
  reached: "reached home",
  late: "is running late",
  nudge: "was asked to check in",
  buddy_alert: "hasn't checked in: buddy alerted",
  group_alert: "still hasn't checked in: group alerted",
  emergency_sms: "hasn't checked in: emergency contact messaged",
  emergency_call: "hasn't checked in: emergency contact called",
  sos: "sent an SOS",
  vouch: "is with their buddy",
  cab: "is in a cab",
  need_ride: "needs a ride",
  sms_failed: "couldn't be reached by SMS",
};

/** Live tab (SPEC §5): the board, polled every 5 s as the signed-in user (RLS), and my buttons. */
export default function LiveTab({ groupId }: { groupId: string }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"reached" | "late" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef(0); // a slow, older response must not overwrite a newer one

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const client = backend();
      const [me, m, e] = await Promise.all([
        myUserId(),
        client
          .from("members")
          .select("user_id, name, status, deadline, buddy_id, reached_at")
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
      if (m.error) throw new Error(m.error.message);
      if (e.error) throw new Error(e.error.message);
      if (request !== latest.current) return;
      setBoard({ me, members: (m.data ?? []) as LiveMember[], events: (e.data ?? []) as LiveEvent[] });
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

  async function act(action: "reached" | "late") {
    setBusy(action);
    setActionError(null);
    try {
      await api(`/api/groups/${groupId}/${action}`, {
        method: "POST",
        body: action === "late" ? { minutes: LATE_MINUTES } : undefined,
      });
      await refresh();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const sos = (
    <a href="tel:112" className={buttonClass({ variant: "danger", block: true })}>
      SOS: call 112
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
        {sos}
      </section>
    );
  }

  const { me, members, events } = board;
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
        <Card role="status" className="border-success">
          <h2 className="text-lg font-semibold text-success">Everyone&apos;s home ✓</h2>
          <p>
            {home.length}/{members.length} home safe{lastReachedAt && ` by ${formatTimeIst(lastReachedAt)}`}
          </p>
        </Card>
      )}

      <Card className="flex flex-col gap-space-sm">
        {mine?.status === "reached" ? (
          <p className="text-success">You&apos;re checked in as home ✓</p>
        ) : (
          <>
            <Button block onClick={() => act("reached")} disabled={!mine || busy !== null}>
              {busy === "reached" ? "Saving…" : "Reached ✓"}
            </Button>
            <Button variant="secondary" block onClick={() => act("late")} disabled={!mine || busy !== null}>
              {busy === "late" ? "Saving…" : `Late +${LATE_MINUTES}`}
            </Button>
          </>
        )}
        {sos}
        {actionError && (
          <p role="alert" className="text-sm text-danger">
            {actionError}
          </p>
        )}
      </Card>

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
                </span>
                <Deadline member={m} now={now} />
                <span className="block text-sm text-muted">
                  {m.buddy_id ? `Buddy: ${names.get(m.buddy_id) ?? "left the group"}` : "No buddy yet"}
                </span>
              </span>
              <StatusChip status={m.status} className="shrink-0" />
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
