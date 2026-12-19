// POST /api/groups/[id]/rides/[rideId]/join → { ride }
// Joins a ride/cab pool after checking capacity and safety-mode pairing rules from the shared config.
// Recomputes fair fare shares so they always sum exactly to total_fare.
import type { MemberRow, RideRow } from "@/lib/backend";
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, requireMember, requireUser } from "@/lib/groups.server";
import { loadPairingConfig } from "@/lib/pairingConfig";
import { getProfile } from "@/lib/profiles.server";
import { checkRideJoinConflict, farePerHead, splitFareFairly, type RideMember } from "@/lib/rides";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string; rideId: string }> }) {
  try {
    const user = await requireUser();
    const { id, rideId } = await params;
    const db = serverBackend();
    await requireMember(db, id, user.id);

    const config = loadPairingConfig();
    const [ridesRes, membersRes] = await Promise.all([
      db.from("rides").select("*").eq("group_id", id),
      db.from("members").select("*").eq("group_id", id),
    ]);
    if (ridesRes.error) throw new HttpError(500, "db_error", ridesRes.error.message);
    if (membersRes.error) throw new HttpError(500, "db_error", membersRes.error.message);

    const rides = (ridesRes.data ?? []) as RideRow[];
    const target = rides.find((r) => r.id === rideId);
    if (!target) throw new HttpError(404, "not_found", "Ride not found.");

    const members = (membersRes.data ?? []) as MemberRow[];
    const profiles = await Promise.all(members.map((m) => getProfile(db, m.user_id)));
    const membersById = new Map<string, RideMember>();
    members.forEach((m, i) => {
      membersById.set(m.user_id, {
        userId: m.user_id,
        inviteDepth: m.invite_depth,
        invitedBy: m.invited_by,
        safetyMode: Boolean(profiles[i]?.safety_mode),
      });
    });

    const joiner = membersById.get(user.id);
    if (!joiner) throw new HttpError(403, "not_member", "You're not a member of this group.");

    const currentPassengers = target.passenger_ids ?? [];
    const conflict = checkRideJoinConflict(
      joiner,
      {
        type: target.type,
        driverId: target.driver_id,
        passengerIds: currentPassengers,
        seats: target.seats ?? 3,
      },
      membersById,
      config,
    );
    if (conflict) {
      throw new HttpError(409, conflict.code, conflict.message);
    }

    // Remove the joiner from any previous ride they were a passenger in, keeping that ride's fare split exact.
    for (const prev of rides) {
      if (prev.id === target.id) continue;
      const prevPassengers = prev.passenger_ids ?? [];
      if (!prevPassengers.includes(user.id)) continue;
      const nextPrevPassengers = prevPassengers.filter((pid) => pid !== user.id);
      if (prev.type === "cab" && nextPrevPassengers.length === 0) {
        const { error: delErr } = await db.from("rides").delete().eq("id", prev.id).eq("group_id", id);
        if (delErr) throw new HttpError(500, "db_error", delErr.message);
      } else {
        const prevTotal = Number(prev.total_fare ?? 0);
        const { error: updErr } = await db
          .from("rides")
          .update({
            passenger_ids: nextPrevPassengers,
            drop_order: nextPrevPassengers,
            fare_shares: splitFareFairly(prevTotal, nextPrevPassengers),
            fare_per_head: farePerHead(prevTotal, nextPrevPassengers.length),
          })
          .eq("id", prev.id)
          .eq("group_id", id);
        if (updErr) throw new HttpError(500, "db_error", updErr.message);
      }
    }

    const nextPassengers = [...currentPassengers, user.id];
    const totalFare = Number(target.total_fare ?? 0);
    const nextShares = splitFareFairly(totalFare, nextPassengers);
    const nextPerHead = farePerHead(totalFare, nextPassengers.length);

    const { data: updated, error: updateErr } = await db
      .from("rides")
      .update({
        passenger_ids: nextPassengers,
        drop_order: nextPassengers,
        fare_shares: nextShares,
        fare_per_head: nextPerHead,
      })
      .eq("id", target.id)
      .eq("group_id", id)
      .select("*")
      .single();
    if (updateErr) throw new HttpError(500, "db_error", updateErr.message);

    const { error: memberErr } = await db
      .from("members")
      .update({ ride_id: target.id })
      .eq("group_id", id)
      .eq("user_id", user.id);
    if (memberErr) throw new HttpError(500, "db_error", memberErr.message);

    return Response.json({ ride: updated });
  } catch (e) {
    return errorResponse(e);
  }
}
