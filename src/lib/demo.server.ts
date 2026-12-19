// Demo group (SPEC §10): 8 seats from data/seed_group.json, with deadlines relative to now.
// A seat is a fake member (`demo-<key>`) until a real account takes it over. `demo_profiles` has a
// row per seat: the fake member's profile, and `held_by` = the real account in the seat.
import "server-only";
import seed from "../../data/seed_group.json";
import type { MemberRow } from "./backend";
import type { serverBackend } from "./backend.server";
import { geohash } from "./geo";
import { HttpError } from "./groups.server";
import { logEvent } from "./night.server";
import { DEMO_PREFIX } from "./profiles.server";
import { nightDateIst } from "./time";

type Db = ReturnType<typeof serverBackend>;

export const DEMO_GROUP_ID = seed.group.id;

/** DEMO_MODE comes from the Amplify console (per environment; a change needs a redeploy). */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

export function requireDemoMode(): void {
  if (!isDemoMode()) throw new HttpError(404, "not_found", "Not found.");
}

const demoId = (key: string) => `${DEMO_PREFIX}${key}`;

/** The seats to choose from on /dev; the first is the default. */
export const DEMO_SEATS = seed.members.map((m) => ({
  key: m.key,
  label: `${m.name} (${seed.members.find((b) => b.key === m.buddy)?.name}'s buddy)`,
}));

function check({ error }: { error: { message: string } | null }): void {
  if (error) throw new HttpError(500, "db_error", error.message);
}

/**
 * Create or reset the demo group, with the caller in the given seat. Other real accounts keep their
 * seats, unless the caller takes theirs: then they leave the group.
 */
export async function seedDemoGroup(db: Db, caller: { id: string; name: string }, seat: string): Promise<string> {
  const { group } = seed;
  const now = Date.now();
  const at = (min: number) => new Date(now + min * 60_000).toISOString();

  const [current, held] = await Promise.all([
    db.from("members").select("user_id, name").eq("group_id", group.id),
    db.from("demo_profiles").select("id, held_by").not("held_by", "is", null),
  ]);
  check(current);
  check(held);
  const currentMembers = (current.data ?? []) as { user_id: string; name: string | null }[];

  // Who is in each seat: real accounts that are still members, then the caller.
  const holders = new Map<string, { id: string; name: string | null }>();
  for (const h of (held.data ?? []) as { id: string; held_by: string }[]) {
    const m = currentMembers.find((c) => c.user_id === h.held_by);
    if (m && m.user_id !== caller.id) holders.set(h.id, { id: m.user_id, name: m.name });
  }
  holders.set(demoId(seat), caller);
  const userIn = (key: string) => holders.get(demoId(key))?.id ?? demoId(key);

  check(
    await db.from("groups").upsert({
      id: group.id,
      name: group.name,
      venue_label: group.venue.label,
      venue_lat: group.venue.lat,
      venue_lng: group.venue.lng,
      venue_station: group.venueStation,
      venue_area: geohash(group.venue, 6),
      night_start: new Date(group.nightStart).toISOString(),
      night_date: nightDateIst(group.nightStart),
      created_by: userIn(seed.creator),
      status: "planning", // night/start makes it live
      allow_member_invites: true,
    }),
  );

  // Phones stay null, so nothing is ever sent to a fake member or their contact.
  check(
    await db.from("demo_profiles").upsert(
      seed.members.map((m) => ({
        id: demoId(m.key),
        name: m.name,
        phone: null,
        home_label: m.home.label,
        home_lat: m.home.lat,
        home_lng: m.home.lng,
        emergency_name: m.emergencyName,
        emergency_phone: null,
        consent_location: true,
        consent_emergency: true,
        safety_mode: m.safetyMode,
        held_by: holders.get(demoId(m.key))?.id ?? null,
      })),
    ),
  );

  const rows = seed.members.map((m): MemberRow => {
    // SPEC §8.1 / §8.4: deadline = expected home + 15 min (10 in safety mode).
    const expectedHome = m.deadlineInMin - (m.safetyMode ? 10 : 15);
    const isCreator = m.key === seed.creator;
    const holder = holders.get(demoId(m.key));
    return {
      group_id: group.id,
      user_id: userIn(m.key),
      name: holder ? holder.name : m.name,
      invited_by: isCreator ? null : userIn(seed.creator),
      invite_depth: isCreator ? 0 : 1,
      role: m.role as MemberRow["role"],
      seats: m.seats ?? null,
      route: m.route as MemberRow["route"],
      leave_by: at(expectedHome - m.route.durationMin),
      expected_home: at(expectedHome),
      deadline: at(m.deadlineInMin),
      buddy_id: userIn(m.buddy),
      status: m.status as MemberRow["status"],
      // clear everything from the last run
      ride_id: null,
      last_lat: null,
      last_lng: null,
      last_location_at: null,
      cab: null,
      reached_at: null,
      escalation_step: 0,
      next_action_at: null,
      share_token: null,
    };
  });
  check(await db.from("members").upsert(rows, { onConflict: "group_id,user_id" }));

  // Anyone without a seat leaves: fake members just replaced, and accounts that lost their seat.
  const seated = new Set(rows.map((r) => r.user_id));
  const unseated = currentMembers.map((m) => m.user_id).filter((id) => !seated.has(id));
  if (unseated.length > 0) {
    check(await db.from("members").delete().eq("group_id", group.id).in("user_id", unseated));
  }
  for (const table of ["group_events", "rides", "shares"]) {
    check(await db.from(table).delete().eq("group_id", group.id));
  }
  return group.id;
}

/** Check in every fake member who isn't home yet; returns how many. */
export async function markFakesReached(db: Db): Promise<number> {
  const result = await db
    .from("members")
    .update({ status: "reached", reached_at: new Date().toISOString(), escalation_step: 0, next_action_at: null })
    .eq("group_id", DEMO_GROUP_ID)
    .like("user_id", `${DEMO_PREFIX}%`)
    .neq("status", "reached")
    .select("user_id");
  check(result);
  const ids = ((result.data ?? []) as { user_id: string }[]).map((m) => m.user_id);
  if (ids.length > 0) {
    await logEvent(db, ids.map((id) => ({ group_id: DEMO_GROUP_ID, type: "reached", member_id: id })));
  }
  check(
    await db.from("shares").update({ active: false }).eq("group_id", DEMO_GROUP_ID).like("user_id", `${DEMO_PREFIX}%`),
  );
  return ids.length;
}

/** Who is in the hero's seat (Riya, the first seat) of the demo group; null for any other group. */
export async function demoHeroId(db: Db, groupId: string): Promise<string | null> {
  if (groupId !== DEMO_GROUP_ID) return null;
  const id = demoId(seed.members[0].key);
  const result = await db.from("demo_profiles").select("held_by").eq("id", id).maybeSingle();
  check(result);
  return (result.data?.held_by as string | null) ?? id;
}
