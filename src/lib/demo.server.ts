// Demo group (SPEC §10): turns data/seed_group.json into rows, with deadlines relative to now.
// Fake members aren't auth users, so they can't have a `profiles` row: their phones, emergency
// contact and safety mode stay in the JSON file (server only).
import "server-only";
import seed from "../../data/seed_group.json";
import type { MemberRow } from "./backend";
import type { serverBackend } from "./backend.server";
import { geohash } from "./geo";
import { HttpError } from "./groups.server";
import { nightDateIst } from "./time";

/** DEMO_MODE comes from the Amplify console (per environment; a change needs a redeploy). */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

const DEMO_PREFIX = "demo-";
const demoId = (key: string) => `${DEMO_PREFIX}${key}`;
const CREATOR_ID = demoId(seed.creator);

/** A member row with everything from the night itself (status, escalation, cab, location) cleared. */
function freshMember(
  m: Pick<MemberRow, "user_id" | "name" | "invited_by" | "invite_depth" | "role" | "seats" | "buddy_id"> &
    Partial<MemberRow>,
): MemberRow {
  return {
    group_id: seed.group.id,
    route: null,
    leave_by: null,
    expected_home: null,
    deadline: null,
    ride_id: null,
    status: "out",
    last_lat: null,
    last_lng: null,
    last_location_at: null,
    cab: null,
    reached_at: null,
    escalation_step: 0,
    next_action_at: null,
    share_token: null,
    ...m,
  };
}

/** Create the demo group, or reset it, with the caller in it. Other real accounts stay members. */
export async function seedDemoGroup(
  db: ReturnType<typeof serverBackend>,
  caller: { id: string; name: string },
): Promise<string> {
  const check = ({ error }: { error: { message: string } | null }) => {
    if (error) throw new HttpError(500, "db_error", error.message);
  };
  const { group } = seed;
  const now = Date.now();
  const at = (min: number) => new Date(now + min * 60_000).toISOString();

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
      created_by: CREATOR_ID,
      status: "live",
      allow_member_invites: true,
    }),
  );

  const existing = await db.from("members").select("*").eq("group_id", group.id);
  check(existing);
  const others = ((existing.data ?? []) as MemberRow[]).filter(
    (m) => !m.user_id.startsWith(DEMO_PREFIX) && m.user_id !== caller.id,
  );

  const fakeRows = seed.members.map((m) => {
    // SPEC §8.1 / §8.4: deadline = expected home + 15 min (10 in safety mode).
    const expectedHome = m.deadlineInMin - (m.safetyMode ? 10 : 15);
    const isCreator = m.key === seed.creator;
    return freshMember({
      user_id: demoId(m.key),
      name: m.name,
      invited_by: isCreator ? null : CREATOR_ID,
      invite_depth: isCreator ? 0 : 1,
      role: m.role as MemberRow["role"],
      seats: m.seats ?? null,
      route: m.route as MemberRow["route"],
      leave_by: at(expectedHome - m.route.durationMin),
      expected_home: at(expectedHome),
      deadline: at(m.deadlineInMin),
      buddy_id: demoId(m.buddy),
      status: m.status as MemberRow["status"],
    });
  });

  const callerRow = {
    user_id: caller.id,
    name: caller.name,
    invited_by: CREATOR_ID,
    invite_depth: 1,
    role: "passenger" as const,
    seats: null,
  };
  const realRows = [callerRow, ...others].map((m, i) => {
    const deadline = Math.min(10, seed.realMembers.deadlineInMin + i);
    return freshMember({
      user_id: m.user_id,
      name: m.name,
      invited_by: m.invited_by,
      invite_depth: m.invite_depth,
      role: m.role,
      seats: m.seats,
      buddy_id: demoId(seed.realMembers.buddy),
      expected_home: at(deadline - 15),
      deadline: at(deadline),
    });
  });

  check(await db.from("members").upsert([...fakeRows, ...realRows], { onConflict: "group_id,user_id" }));
  for (const table of ["group_events", "rides", "shares"]) {
    check(await db.from(table).delete().eq("group_id", group.id));
  }
  return group.id;
}
