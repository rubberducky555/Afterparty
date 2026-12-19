// Server-only loader for Night Wrapped recap data.
// Reads only what is needed — never fetches phone numbers, emergency contacts, locations, late, or SOS events.
import "server-only";
import type { serverBackend } from "./backend.server";
import { getGroup, HttpError } from "./groups.server";
import { getProfile } from "./profiles.server";
import { buildNightWrapped, type NightWrappedData } from "./wrapped";

type Db = ReturnType<typeof serverBackend>;

export type GroupWrappedResult = {
  ready: boolean;
  wrapped: NightWrappedData;
};

export async function loadGroupWrapped(db: Db, groupId: string): Promise<GroupWrappedResult> {
  const group = await getGroup(db, groupId);

  const [membersRes, ridesRes, checkInsRes] = await Promise.all([
    db.from("members").select("user_id, name, buddy_id, reached_at, status").eq("group_id", groupId),
    db.from("rides").select("type, driver_id, passenger_ids, total_fare").eq("group_id", groupId),
    db
      .from("group_events")
      .select("id", { count: "exact", head: true })
      .eq("group_id", groupId)
      .in("type", ["reached", "vouch"]),
  ]);

  if (membersRes.error) throw new HttpError(500, "db_error", membersRes.error.message);
  if (ridesRes.error) throw new HttpError(500, "db_error", ridesRes.error.message);
  if (checkInsRes.error) throw new HttpError(500, "db_error", checkInsRes.error.message);

  const memberRows = (membersRes.data ?? []) as {
    user_id: string;
    name: string | null;
    buddy_id: string | null;
    reached_at: string | null;
    status: string;
  }[];

  const profiles = await Promise.all(memberRows.map((m) => getProfile(db, m.user_id)));
  const members = memberRows.map((m, i) => ({
    userId: m.user_id,
    name: m.name,
    buddyId: m.buddy_id,
    reachedAt: m.reached_at,
    status: m.status,
    optedIn: Boolean(profiles[i]?.wrapped_opt_in),
  }));

  const rides = ((ridesRes.data ?? []) as {
    type: string | null;
    driver_id: string | null;
    passenger_ids: string[] | null;
    total_fare: number | null;
  }[]).map((r) => ({
    type: r.type,
    driverId: r.driver_id,
    passengerIds: r.passenger_ids,
    totalFare: r.total_fare,
  }));

  const allHome = memberRows.length > 0 && memberRows.every((m) => m.status === "reached");
  const ready = allHome || group.status === "done";

  return {
    ready,
    wrapped: buildNightWrapped({
      groupName: group.name,
      venueLabel: group.venue_label,
      nightDate: group.night_date,
      members,
      rides,
      totalCheckIns: checkInsRes.count ?? 0,
    }),
  };
}
