// POST /api/groups/[id]/rides  { type, seats, departAt, area, totalFare?, soberConfirmed? }
// Offers a sober-driver car or a cab pool in the group.
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, readJson, requireMember, requireUser } from "@/lib/groups.server";
import { loadPairingConfig } from "@/lib/pairingConfig";
import { farePerHead, splitFareFairly } from "@/lib/rides";

const MAX_AREA_LEN = 80;
const MAX_FARE = 50_000;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const body = await readJson<{
      type?: unknown;
      seats?: unknown;
      departAt?: unknown;
      area?: unknown;
      totalFare?: unknown;
      soberConfirmed?: unknown;
    } | null>(req);

    const config = loadPairingConfig();
    const type = body?.type === "car" || body?.type === "cab" ? body.type : null;
    if (!type) throw new HttpError(400, "bad_request", "Ride type must be 'car' or 'cab'.");

    if (type === "car" && body?.soberConfirmed !== true) {
      throw new HttpError(400, "sober_required", "Confirm you are driving and not drinking to offer a car ride.");
    }

    const maxSeats = type === "car" ? config.rides.maxCarSeats : config.rides.maxCabSeats;
    const seats = Number(body?.seats);
    if (!Number.isInteger(seats) || seats < config.rides.minSeats || seats > maxSeats) {
      throw new HttpError(400, "bad_request", `Seats must be a whole number from ${config.rides.minSeats} to ${maxSeats}.`);
    }

    const area = typeof body?.area === "string" ? body.area.trim() : "";
    if (area.length < 2 || area.length > MAX_AREA_LEN) {
      throw new HttpError(400, "bad_request", `Enter an area or drop direction (2–${MAX_AREA_LEN} characters).`);
    }

    const departRaw = typeof body?.departAt === "string" ? body.departAt : "";
    if (!departRaw || !Number.isFinite(Date.parse(departRaw))) {
      throw new HttpError(400, "bad_request", "Enter a valid departure time.");
    }
    const departAt = new Date(departRaw).toISOString();

    const totalFareRaw = body?.totalFare == null || body?.totalFare === "" ? 0 : Number(body.totalFare);
    if (!Number.isFinite(totalFareRaw) || totalFareRaw < 0 || totalFareRaw > MAX_FARE) {
      throw new HttpError(400, "bad_request", `Total fare must be between 0 and ${MAX_FARE}.`);
    }
    const totalFare = Math.round(totalFareRaw * 100) / 100;

    const db = serverBackend();
    await requireMember(db, id, user.id);

    const passengerIds = type === "cab" ? [user.id] : [];
    const fareShares = splitFareFairly(totalFare, passengerIds);
    const perHead = farePerHead(totalFare, passengerIds.length);

    const { data: ride, error } = await db
      .from("rides")
      .insert({
        group_id: id,
        type,
        driver_id: type === "car" ? user.id : null,
        passenger_ids: passengerIds,
        drop_order: passengerIds,
        seats,
        depart_at: departAt,
        area,
        total_fare: totalFare,
        fare_shares: fareShares,
        fare_per_head: perHead,
        created_by: user.id,
      })
      .select("*")
      .single();
    if (error) throw new HttpError(500, "db_error", error.message);

    const memberUpdate =
      type === "car"
        ? { role: "driver", seats, ride_id: ride.id }
        : { ride_id: ride.id };
    const { error: mErr } = await db
      .from("members")
      .update(memberUpdate)
      .eq("group_id", id)
      .eq("user_id", user.id);
    if (mErr) throw new HttpError(500, "db_error", mErr.message);

    return Response.json({ ride }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
