// POST /api/groups/[id]/rides/[rideId]/leave → { ok, deleted }
// Leaves a ride/cab pool (or cancels it if the driver leaves / last cab rider leaves), recomputing fare shares.
import type { RideRow } from "@/lib/backend";
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, requireMember, requireUser } from "@/lib/groups.server";
import { farePerHead, splitFareFairly } from "@/lib/rides";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string; rideId: string }> }) {
  try {
    const user = await requireUser();
    const { id, rideId } = await params;
    const db = serverBackend();
    await requireMember(db, id, user.id);

    const { data, error } = await db
      .from("rides")
      .select("*")
      .eq("id", rideId)
      .eq("group_id", id)
      .maybeSingle();
    if (error) throw new HttpError(500, "db_error", error.message);
    if (!data) throw new HttpError(404, "not_found", "Ride not found.");

    const ride = data as RideRow;
    const passengers = ride.passenger_ids ?? [];
    const isDriver = ride.type === "car" && ride.driver_id === user.id;
    const isPassenger = passengers.includes(user.id);
    if (!isDriver && !isPassenger) {
      throw new HttpError(409, "not_in_ride", "You're not in this ride.");
    }

    if (isDriver) {
      // Driver cancelling removes the car ride and clears ride_id for everyone in it.
      const { error: clearErr } = await db
        .from("members")
        .update({ ride_id: null })
        .eq("group_id", id)
        .eq("ride_id", ride.id);
      if (clearErr) throw new HttpError(500, "db_error", clearErr.message);
      const { error: roleErr } = await db
        .from("members")
        .update({ role: "passenger", seats: null })
        .eq("group_id", id)
        .eq("user_id", user.id);
      if (roleErr) throw new HttpError(500, "db_error", roleErr.message);
      const { error: delErr } = await db.from("rides").delete().eq("id", ride.id).eq("group_id", id);
      if (delErr) throw new HttpError(500, "db_error", delErr.message);
      return Response.json({ ok: true, deleted: true });
    }

    const nextPassengers = passengers.filter((pid) => pid !== user.id);
    const { error: clearMineErr } = await db
      .from("members")
      .update({ ride_id: null })
      .eq("group_id", id)
      .eq("user_id", user.id);
    if (clearMineErr) throw new HttpError(500, "db_error", clearMineErr.message);

    if (ride.type === "cab" && nextPassengers.length === 0) {
      const { error: delErr } = await db.from("rides").delete().eq("id", ride.id).eq("group_id", id);
      if (delErr) throw new HttpError(500, "db_error", delErr.message);
      return Response.json({ ok: true, deleted: true });
    }

    const totalFare = Number(ride.total_fare ?? 0);
    const { error: updErr } = await db
      .from("rides")
      .update({
        passenger_ids: nextPassengers,
        drop_order: nextPassengers,
        fare_shares: splitFareFairly(totalFare, nextPassengers),
        fare_per_head: farePerHead(totalFare, nextPassengers.length),
      })
      .eq("id", ride.id)
      .eq("group_id", id);
    if (updErr) throw new HttpError(500, "db_error", updErr.message);

    return Response.json({ ok: true, deleted: false });
  } catch (e) {
    return errorResponse(e);
  }
}
