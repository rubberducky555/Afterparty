"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { backend, myUserId, type GroupEventRow, type MemberRow, type RideRow } from "@/lib/backend";
import { loadPairingConfig } from "@/lib/pairingConfig";
import { formatInr, splitFareFairly } from "@/lib/rides";
import { formatIst, formatTimeIst, istLocalToIso } from "@/lib/time";
import { EmptyRidesIllustration } from "./FestiveEffects";
import { Button, Card, Input, Select, Switch } from "./ui";

const RIDES_CONFIG = loadPairingConfig().rides;

type RideMemberRow = Pick<MemberRow, "user_id" | "name" | "status" | "ride_id">;
type NeedRideEvent = Pick<GroupEventRow, "id" | "member_id" | "at" | "detail">;

/** Rides tab (SPEC §5, §8.3): offer sober-driver cars or cab pools, join/leave, and fair fare splits. */
export default function RidesTab({ groupId }: { groupId: string }) {
  const [me, setMe] = useState<string | null>(null);
  const [members, setMembers] = useState<RideMemberRow[]>([]);
  const [rides, setRides] = useState<RideRow[]>([]);
  const [needRideEvents, setNeedRideEvents] = useState<NeedRideEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [type, setType] = useState<"car" | "cab">("cab");
  const [seats, setSeats] = useState("3");
  const [area, setArea] = useState("");
  const [departLocal, setDepartLocal] = useState("");
  const [totalFare, setTotalFare] = useState("");
  const [soberConfirmed, setSoberConfirmed] = useState(false);

  const [needBusy, setNeedBusy] = useState(false);
  const [needNote, setNeedNote] = useState<string | null>(null);
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerError, setOfferError] = useState<string | null>(null);
  const [rideBusy, setRideBusy] = useState<string | null>(null);
  const [rideError, setRideError] = useState<{ rideId: string; message: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const client = backend();
      const [uid, mRes, rRes, eRes] = await Promise.all([
        myUserId(),
        client.from("members").select("user_id, name, status, ride_id").eq("group_id", groupId).order("name"),
        client.from("rides").select("*").eq("group_id", groupId).order("depart_at", { ascending: true, nullsFirst: false }),
        client
          .from("group_events")
          .select("id, member_id, at, detail")
          .eq("group_id", groupId)
          .eq("type", "need_ride")
          .order("at", { ascending: false })
          .limit(30),
      ]);
      if (mRes.error) throw new Error(mRes.error.message);
      if (rRes.error) throw new Error(rRes.error.message);
      if (eRes.error) throw new Error(eRes.error.message);
      setMe(uid);
      setMembers((mRes.data ?? []) as RideMemberRow[]);
      setRides((rRes.data ?? []) as RideRow[]);
      setNeedRideEvents((eRes.data ?? []) as NeedRideEvent[]);
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    let active = true;
    const client = backend();
    Promise.all([
      myUserId(),
      client.from("members").select("user_id, name, status, ride_id").eq("group_id", groupId).order("name"),
      client.from("rides").select("*").eq("group_id", groupId).order("depart_at", { ascending: true, nullsFirst: false }),
      client
        .from("group_events")
        .select("id, member_id, at, detail")
        .eq("group_id", groupId)
        .eq("type", "need_ride")
        .order("at", { ascending: false })
        .limit(30),
    ])
      .then(([uid, mRes, rRes, eRes]) => {
        if (!active) return;
        if (mRes.error) throw new Error(mRes.error.message);
        if (rRes.error) throw new Error(rRes.error.message);
        if (eRes.error) throw new Error(eRes.error.message);
        setMe(uid);
        setMembers((mRes.data ?? []) as RideMemberRow[]);
        setRides((rRes.data ?? []) as RideRow[]);
        setNeedRideEvents((eRes.data ?? []) as NeedRideEvent[]);
        setLoadError(null);
      })
      .catch((e: Error) => {
        if (active) setLoadError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [groupId]);

  const names = new Map(members.map((m) => [m.user_id, m.name || "—"]));
  const memberById = new Map(members.map((m) => [m.user_id, m]));
  const mine = me ? memberById.get(me) : undefined;
  const maxSeats = type === "car" ? RIDES_CONFIG.maxCarSeats : RIDES_CONFIG.maxCabSeats;

  // Latest active ride request per member (hidden once they reach home or join a ride).
  const activeRequests: NeedRideEvent[] = [];
  const seenReq = new Set<string>();
  for (const ev of needRideEvents) {
    if (!ev.member_id || seenReq.has(ev.member_id)) continue;
    seenReq.add(ev.member_id);
    const m = memberById.get(ev.member_id);
    if (!m || m.status === "reached" || m.ride_id) continue;
    activeRequests.push(ev);
  }

  async function requestRide() {
    setNeedBusy(true);
    setNeedNote(null);
    setOfferError(null);
    try {
      const res = await api<{ sent: number; failed: number }>(`/api/groups/${groupId}/need-ride`, {
        method: "POST",
        body: {},
      });
      setNeedNote(
        res.failed > 0
          ? `Request posted (${res.sent} driver SMS sent, ${res.failed} failed — see Updates).`
          : res.sent > 0
            ? `Request posted (${res.sent} driver SMS sent).`
            : "Request posted to the group.",
      );
      await load();
    } catch (err) {
      setOfferError((err as Error).message);
    } finally {
      setNeedBusy(false);
    }
  }

  async function offerRide(e: React.FormEvent) {
    e.preventDefault();
    setOfferBusy(true);
    setOfferError(null);
    try {
      if (!departLocal) throw new Error("Choose a departure time.");
      await api(`/api/groups/${groupId}/rides`, {
        method: "POST",
        body: {
          type,
          seats: Number(seats),
          area: area.trim(),
          departAt: istLocalToIso(departLocal),
          totalFare: totalFare.trim() ? Number(totalFare) : 0,
          soberConfirmed: type === "car" ? soberConfirmed : undefined,
        },
      });
      setArea("");
      setTotalFare("");
      setSoberConfirmed(false);
      await load();
    } catch (err) {
      setOfferError((err as Error).message);
    } finally {
      setOfferBusy(false);
    }
  }

  async function joinRide(rideId: string) {
    setRideBusy(rideId);
    setRideError(null);
    try {
      await api(`/api/groups/${groupId}/rides/${rideId}/join`, { method: "POST" });
      await load();
    } catch (err) {
      setRideError({ rideId, message: (err as Error).message });
    } finally {
      setRideBusy(null);
    }
  }

  async function leaveRide(rideId: string) {
    setRideBusy(rideId);
    setRideError(null);
    try {
      await api(`/api/groups/${groupId}/rides/${rideId}/leave`, { method: "POST" });
      await load();
    } catch (err) {
      setRideError({ rideId, message: (err as Error).message });
    } finally {
      setRideBusy(null);
    }
  }

  if (loading) return <section className="p-space-md text-muted">Loading…</section>;

  return (
    <section className="flex flex-col gap-space-md p-space-md md:grid md:grid-cols-[280px_minmax(0,1fr)] md:items-start md:gap-space-lg md:px-0 md:pt-space-md lg:grid-cols-[290px_minmax(0,1fr)_320px] xl:grid-cols-[310px_minmax(0,1fr)_340px]">
      {loadError && (
        <p role="alert" className="text-sm text-danger md:col-span-full">
          Can&apos;t load rides: {loadError}
        </p>
      )}

      <Card className="flex min-w-0 flex-col gap-space-sm md:col-start-1 md:row-start-1">
        <h2 className="font-semibold">Need a ride ({activeRequests.length})</h2>
        {activeRequests.length === 0 ? (
          <p className="text-sm text-muted">No open ride requests right now.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {activeRequests.map((ev) => (
              <li key={ev.id} className="flex items-center justify-between gap-space-sm py-space-xs">
                <span>
                  {ev.member_id ? (names.get(ev.member_id) ?? "Someone") : "Someone"}
                  {ev.member_id === me && <span className="text-muted"> (you)</span>}
                  {ev.member_id?.startsWith("demo-") && <span className="text-muted"> (demo)</span>}
                </span>
                <span className="text-xs text-muted">{formatTimeIst(ev.at)} IST</span>
              </li>
            ))}
          </ul>
        )}
        {mine && mine.status !== "reached" && (
          <Button variant="secondary" block onClick={requestRide} disabled={needBusy}>
            {needBusy ? "Requesting…" : "Need a ride"}
          </Button>
        )}
        {needNote && <p className="text-sm text-muted">{needNote}</p>}
      </Card>

      <Card className="flex min-w-0 flex-col gap-space-sm md:col-span-2 lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:sticky lg:top-space-md">
        <h2 className="font-semibold">Offer a ride or cab pool</h2>
        <form onSubmit={offerRide} className="flex flex-col gap-space-sm">
          <Select
            label="Type"
            value={type}
            onChange={(e) => setType(e.target.value === "car" ? "car" : "cab")}
            options={[
              { value: "cab", label: "Cab pool (split fare)" },
              { value: "car", label: "My car (sober driver)" },
            ]}
          />
          {type === "car" && (
            <Switch
              checked={soberConfirmed}
              onChange={setSoberConfirmed}
              label="I'm driving tonight and not drinking"
              hint="Required before offering a car ride."
            />
          )}
          <Input
            label="Area / drop direction"
            placeholder="e.g. Dwarka / West Delhi"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            required
            maxLength={80}
          />
          <Input
            label="Departure time (IST)"
            type="datetime-local"
            value={departLocal}
            onChange={(e) => setDepartLocal(e.target.value)}
            required
          />
          <Input
            label={`Seats (1–${maxSeats})`}
            type="number"
            min={1}
            max={maxSeats}
            step={1}
            value={seats}
            onChange={(e) => setSeats(e.target.value)}
            required
          />
          <Input
            label="Estimated total fare in ₹ (optional)"
            type="number"
            min={0}
            step="0.01"
            placeholder="e.g. 600"
            value={totalFare}
            onChange={(e) => setTotalFare(e.target.value)}
          />
          <Button type="submit" block disabled={offerBusy || (type === "car" && !soberConfirmed)}>
            {offerBusy ? "Saving…" : type === "car" ? "Offer car ride" : "Start cab pool"}
          </Button>
          {offerError && (
            <p role="alert" className="text-sm text-danger">
              {offerError}
            </p>
          )}
        </form>
      </Card>

      <div className="flex min-w-0 flex-col gap-space-sm md:col-start-2 md:row-start-1">
        <h2 className="font-semibold">Available rides ({rides.length})</h2>
        {rides.length === 0 && (
          <Card className="flex flex-col items-center gap-space-sm text-center">
            <EmptyRidesIllustration />
            <p className="font-display text-base font-semibold text-text">No rides yet</p>
            <p className="text-sm text-muted">Be the first sober driver or start a cab pool above.</p>
          </Card>
        )}

        {rides.map((r) => {
          const passengers = r.passenger_ids ?? [];
          const total = Number(r.total_fare ?? 0);
          const shares = r.fare_shares ?? splitFareFairly(total, passengers);
          const isDriver = r.type === "car" && r.driver_id === me;
          const isPassenger = me !== null && passengers.includes(me);
          const isFull = passengers.length >= (r.seats ?? 3);

          return (
            <Card key={r.id} className="flex flex-col gap-space-sm">
              <div className="flex items-start justify-between gap-space-sm">
                <div>
                  <h3 className="font-semibold">
                    {r.type === "car" ? "Sober driver car" : "Cab pool"}
                    {r.area ? ` · ${r.area}` : ""}
                  </h3>
                  <p className="text-sm text-muted">
                    {r.depart_at ? formatIst(r.depart_at) : "Time TBD"} · {passengers.length}/{r.seats ?? 3} seats filled
                  </p>
                  {r.type === "car" && r.driver_id && (
                    <p className="text-sm text-muted">
                      Driver: {names.get(r.driver_id) ?? "—"}
                      {isDriver ? " (you)" : ""}
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-sm font-medium tabular-nums">
                  {total > 0 ? `Total ${formatInr(total)}` : "Free"}
                </span>
              </div>

              {passengers.length > 0 && (
                <ul className="divide-y divide-border text-sm">
                  {passengers.map((pid) => (
                    <li key={pid} className="flex items-center justify-between gap-space-sm py-space-xs">
                      <span>
                        {names.get(pid) ?? "—"}
                        {pid === me && <span className="text-muted"> (you)</span>}
                        {pid.startsWith("demo-") && <span className="text-muted"> (demo)</span>}
                      </span>
                      <span className="tabular-nums text-muted">
                        {total > 0 ? formatInr(shares[pid] ?? 0) : "Free"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {rideError?.rideId === r.id && (
                <p role="alert" className="text-sm text-danger">
                  {rideError.message}
                </p>
              )}

              {isDriver ? (
                <Button variant="secondary" block disabled={rideBusy === r.id} onClick={() => leaveRide(r.id)}>
                  {rideBusy === r.id ? "Cancelling…" : "Cancel car ride"}
                </Button>
              ) : isPassenger ? (
                <Button variant="secondary" block disabled={rideBusy === r.id} onClick={() => leaveRide(r.id)}>
                  {rideBusy === r.id ? "Leaving…" : "Leave ride"}
                </Button>
              ) : (
                <Button block disabled={isFull || rideBusy === r.id} onClick={() => joinRide(r.id)}>
                  {isFull ? "Full" : rideBusy === r.id ? "Joining…" : "Join ride"}
                </Button>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
