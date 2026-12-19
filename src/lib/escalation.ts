// Escalation (SPEC §8.4): one tick runs the next step for every member who is past due.
// Server only, service_role: callers check the caller first.
import "server-only";
import type { GroupRow, MemberRow } from "./backend";
import { serverBackend } from "./backend.server";
import { isDemoMode } from "./demo.server";
import { HttpError, newToken } from "./groups.server";
import { logEvent } from "./night.server";
import { getProfile } from "./profiles.server";
import { formatTimeIst } from "./time";
import { sendSms } from "./twilio";

type Db = ReturnType<typeof serverBackend>;
type Group = Pick<GroupRow, "id" | "name">;
type Person = Pick<MemberRow, "group_id" | "user_id" | "name" | "role">;
type Sms = { to: string | null; who: string; body: string };

export type TickAction = {
  groupId: string;
  memberId: string;
  /** "stopped": every step that applies has run. */
  action: "nudge" | "buddy_alert" | "group_alert" | "emergency_sms" | "stopped";
  sent: number;
  failed: number;
};
export type TickSummary = { liveGroups: number; due: number; actions: TickAction[]; errors: number };

const ACTIONS = ["nudge", "buddy_alert", "group_alert", "emergency_sms"] as const;
/** Minutes to wait after steps 1, 2 and 3. */
const WAITS = { normal: [10, 10, 15], safety: [5, 5, 10], demo: [1, 1, 1] };
const SHARE_HOURS = 12;

const addMinutes = (from: number, min: number) => new Date(from + min * 60_000).toISOString();

/** SPEC §8.1 / §8.4: 15 min after the expected time home, 10 in safety mode. */
export function deadlineFor(expectedHome: string, safetyMode: boolean): string {
  return addMinutes(Date.parse(expectedHome), safetyMode ? 10 : 15);
}

/** A link for an SMS, or null if APP_URL isn't set (preview deployments have no automatic one). */
function appUrl(path: string): string | null {
  const base = process.env.APP_URL?.replace(/\/+$/, "");
  if (!base) console.error("APP_URL is not set: SMS are sent without links.");
  return base ? base + path : null;
}

/** Run the next step for everyone who is due, in one live group or in all of them. */
export async function runTick(groupId?: string): Promise<TickSummary> {
  const db = serverBackend();
  const now = new Date().toISOString();

  let liveQuery = db.from("groups").select("id, name").eq("status", "live");
  if (groupId) liveQuery = liveQuery.eq("id", groupId);
  const live = await liveQuery;
  if (live.error) throw new HttpError(500, "db_error", live.error.message);
  const groups = new Map(((live.data ?? []) as Group[]).map((g) => [g.id, g]));
  const summary: TickSummary = { liveGroups: groups.size, due: 0, actions: [], errors: 0 };
  if (groups.size === 0) return summary;

  const dueQuery = await db
    .from("members")
    .select("*")
    .in("group_id", [...groups.keys()])
    .in("status", ["out", "on_the_way", "late"])
    .or(`and(escalation_step.eq.0,deadline.lte."${now}"),next_action_at.lte."${now}"`);
  if (dueQuery.error) throw new HttpError(500, "db_error", dueQuery.error.message);
  const due = (dueQuery.data ?? []) as MemberRow[];
  summary.due = due.length;
  if (due.length === 0) return summary;

  const peopleQuery = await db
    .from("members")
    .select("group_id, user_id, name, role")
    .in("group_id", [...new Set(due.map((m) => m.group_id))]);
  if (peopleQuery.error) throw new HttpError(500, "db_error", peopleQuery.error.message);
  const people = (peopleQuery.data ?? []) as Person[];

  // One member's problem must not stop the others; they are picked up again on the next tick.
  const results = await Promise.allSettled(
    due.map((m) =>
      runStep(
        db,
        groups.get(m.group_id)!,
        m,
        people.filter((p) => p.group_id === m.group_id && p.user_id !== m.user_id),
        now,
      ),
    ),
  );
  for (const r of results) {
    if (r.status === "rejected") {
      summary.errors++;
      console.error("Escalation step failed:", r.reason instanceof Error ? r.reason.message : r.reason);
    } else if (r.value) summary.actions.push(r.value);
  }
  return summary;
}

/** The member's next step, or null if another tick (or the member) got there first. */
async function runStep(db: Db, group: Group, m: MemberRow, others: Person[], now: string): Promise<TickAction | null> {
  const step = m.escalation_step + 1;
  const action = ACTIONS[step - 1];
  const name = m.name || "Your friend";
  const buddy = others.find((p) => p.user_id === m.buddy_id); // undefined if they left the group
  const due = m.deadline ? formatTimeIst(m.deadline) : "now";
  const appLink = appUrl(`/g/${group.id}?tab=live`);
  const withLink = (text: string) => (appLink ? `${text}: ${appLink}` : `${text}.`);

  // Read everything before claiming the step, so a failed read is retried on the next tick.
  const profile = await getProfile(db, m.user_id);
  const messages: Sms[] = [];
  if (action === "nudge") {
    messages.push({
      to: profile?.phone ?? null,
      who: "them",
      body: withLink(`AfterParty: reached home? You were due at ${due}. Tap Reached or Late +20`),
    });
  } else if (action === "buddy_alert" && buddy) {
    messages.push({
      to: (await getProfile(db, buddy.user_id))?.phone ?? null,
      who: "their buddy",
      body: `${name} hasn't checked in (due ${due}). Can you call them? ${appLink ?? ""}`.trim(),
    });
  } else if (action === "group_alert") {
    for (const driver of others.filter((p) => p.role === "driver")) {
      messages.push({
        to: (await getProfile(db, driver.user_id))?.phone ?? null,
        who: "a driver",
        body: withLink(`${name} still hasn't reached home. Check the group`),
      });
    }
  }
  const buddyPhone = action === "emergency_sms" && buddy ? (await getProfile(db, buddy.user_id))?.phone : null;
  const noConsent = action === "emergency_sms" && !profile?.consent_emergency;

  // Claim the step. Only the tick whose update changes the row goes on to send anything, and
  // checking the time again means a "Late +20" tapped a moment ago wins.
  const waits = isDemoMode() ? WAITS.demo : profile?.safety_mode ? WAITS.safety : WAITS.normal;
  const wait = waits[step - 1];
  const claim = await db
    .from("members")
    .update({
      escalation_step: step,
      next_action_at: wait === undefined ? null : addMinutes(Date.now(), wait),
      ...(action === "buddy_alert" && { status: "late" }),
      ...(action === "emergency_sms" && !noConsent && { status: "escalated" }),
    })
    .eq("group_id", m.group_id)
    .eq("user_id", m.user_id)
    .eq("escalation_step", m.escalation_step)
    .in("status", ["out", "on_the_way", "late"])
    .lte(m.escalation_step === 0 ? "deadline" : "next_action_at", now)
    .select("user_id");
  if (claim.error) throw new Error(claim.error.message);
  if (claim.data?.length !== 1) return null;

  const base = { groupId: m.group_id, memberId: m.user_id };
  // Whether someone allowed emergency messages is private, so this isn't shown in the feed.
  if (noConsent || !action) return { ...base, action: "stopped", sent: 0, failed: 0 };

  if (action === "emergency_sms") {
    const token = await createShare(db, m);
    if (!(await stillEscalated(db, m))) {
      // They tapped Reached or Late just now: don't alarm their family.
      if (token) await db.from("shares").update({ active: false }).eq("token", token);
      return null;
    }
    const shareLink = token && appUrl(`/s/${token}`);
    const cab = profile?.safety_mode ? m.cab : null;
    messages.push({
      to: profile?.emergency_phone ?? null,
      who: "their emergency contact",
      body: [
        `${name} hasn't confirmed reaching home after New Year's plans.`,
        shareLink && `Last location: ${shareLink}.`,
        cab && `Cab: ${cab.plate}${cab.driverName ? `, driver ${cab.driverName}` : ""}.`,
        buddy && `Their friend ${buddy.name}${buddyPhone ? ` (${buddyPhone})` : ""} has been alerted.`,
      ]
        .filter(Boolean)
        .join(" "),
    });
    // TODO (SPEC §12 step 7): also call the emergency contact (<Say> TwiML, Hindi then English),
    // and build the /s/[token] page this link opens.
  }

  const results = await Promise.all(messages.map(async (sms) => ({ ...sms, ...(await sendSms(sms.to, sms.body)) })));
  const sent = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => r.error);
  const event = { group_id: m.group_id, member_id: m.user_id };
  await logEvent(db, [
    { ...event, type: action, detail: detailFor(action, !!buddy, sent) },
    ...failed.map((r) => ({ ...event, type: "sms_failed", detail: `to ${r.who}: ${r.error}` })),
  ]);
  return { ...base, action, sent, failed: failed.length };
}

/** What the feed adds in brackets, so it never claims a message that wasn't sent. */
function detailFor(action: TickAction["action"], hasBuddy: boolean, sent: number): string {
  if (action === "buddy_alert" && !hasBuddy) return "no buddy to alert";
  return sent > 0 ? "SMS sent" : "in the app only";
}

/** A share link token for the emergency contact, or null: the SMS still goes out without the link. */
async function createShare(db: Db, m: MemberRow): Promise<string | null> {
  const token = newToken();
  const { error } = await db.from("shares").insert({
    token,
    group_id: m.group_id,
    user_id: m.user_id,
    expires_at: addMinutes(Date.now(), SHARE_HOURS * 60),
    active: true,
  });
  if (error) console.error(`shares insert failed: ${error.message}`);
  return error ? null : token;
}

async function stillEscalated(db: Db, m: MemberRow): Promise<boolean> {
  const { data, error } = await db
    .from("members")
    .select("status")
    .eq("group_id", m.group_id)
    .eq("user_id", m.user_id)
    .maybeSingle();
  return error ? true : data?.status === "escalated"; // if we can't tell, send
}
