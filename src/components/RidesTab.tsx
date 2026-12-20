"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { backend, myUserId, type GroupEventRow, type MemberRow, type RideRow } from "@/lib/backend";
import { loadPairingConfig } from "@/lib/pairingConfig";
import { farePerHead, formatInr, splitFareFairly } from "@/lib/rides";
import { formatIst, formatTimeIst, istLocalToIso } from "@/lib/time";
import {
  Avatar,
  Button,
  CabIcon,
  CarIcon,
  Card,
  cn,
  Input,
  memberColour,
  memberSeats,
  PenguinMark,
  Select,
  Switch,
} from "./ui";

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
  const [needError, setNeedError] = useState<string | null>(null);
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
  const seatOf = memberSeats(members.map((m) => m.user_id));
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
    setNeedError(null);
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
      setNeedError((err as Error).message);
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
    <section className="flex flex-col gap-space-md p-space-md md:grid md:grid-cols-[300px_minmax(0,1fr)] md:items-start md:gap-x-space-lg md:px-0 lg:grid-cols-[360px_minmax(0,1fr)]">
      {loadError && (
        <p role="alert" className="text-sm text-danger md:col-span-full">
          Can&apos;t load rides: {loadError}
        </p>
      )}

      <div className="flex min-w-0 flex-col gap-space-md">
        <Card className="flex flex-col gap-space-sm">
          <h2 className="font-semibold">Offer a ride or cab pool</h2>
          <form onSubmit={offerRide} className="flex flex-col gap-space-sm">
            <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-space-sm">
              <Select
                label="Type"
                value={type}
                onChange={(e) => setType(e.target.value === "car" ? "car" : "cab")}
                options={[
                  { value: "cab", label: "Cab pool (split fare)" },
                  { value: "car", label: "My car (sober driver)" },
                ]}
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
            </div>
            {type === "car" && (
              <Switch
                checked={soberConfirmed}
                onChange={setSoberConfirmed}
                label="I'm driving tonight and not drinking"
                hint="Required before offering a car ride."
              />
            )}
            <Input
              label="Departure time (IST)"
              type="datetime-local"
              value={departLocal}
              onChange={(e) => setDepartLocal(e.target.value)}
              required
            />
            <Input
              label="Area / drop direction"
              placeholder="e.g. Dwarka / West Delhi"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              required
              maxLength={80}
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
            <Button
              type="submit"
              block
              className="mt-space-xs"
              disabled={offerBusy || (type === "car" && !soberConfirmed)}
            >
              {offerBusy ? "Saving…" : type === "car" ? "Offer car ride" : "Start cab pool"}
            </Button>
            {offerError && (
              <p role="alert" className="text-sm text-danger">
                {offerError}
              </p>
            )}
          </form>
        </Card>

        <Card className="flex flex-col gap-space-sm">
          <h2 className="font-semibold">Need a ride ({activeRequests.length})</h2>
          {activeRequests.length === 0 ? (
            <p className="text-sm text-muted">No open ride requests right now.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {activeRequests.map((ev) => {
                const id = ev.member_id!;
                return (
                  <li key={ev.id} className="flex items-center gap-space-sm py-space-sm">
                    <Avatar name={names.get(id) ?? "Someone"} seat={seatOf.get(id)} />
                    <span className="min-w-0 flex-1 break-words">
                      <MemberName id={id} name={names.get(id) ?? "Someone"} me={me} />
                    </span>
                    <span className="shrink-0 text-xs text-muted tabular-nums">{formatTimeIst(ev.at)} IST</span>
                  </li>
                );
              })}
            </ul>
          )}
          {mine && mine.status !== "reached" && (
            <Button variant="secondary" block onClick={requestRide} disabled={needBusy}>
              {needBusy ? "Requesting…" : "Need a ride"}
            </Button>
          )}
          {needNote && (
            <p role="status" className="text-sm text-muted">
              {needNote}
            </p>
          )}
          {needError && (
            <p role="alert" className="text-sm text-danger">
              {needError}
            </p>
          )}
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-space-md">
        <h2 className="text-lg font-semibold">Available rides ({rides.length})</h2>
        {rides.length === 0 && (
          <Card className="flex flex-col items-center gap-space-sm text-center">
            <PenguinMark className="h-14 w-14" />
            <p className="font-display text-base font-semibold text-text">No rides yet</p>
            <p className="text-sm text-muted">Be the first sober driver or start a cab pool.</p>
          </Card>
        )}

        {rides.map((r) => {
          const passengers = r.passenger_ids ?? [];
          const capacity = r.seats ?? 3;
          const total = Number(r.total_fare ?? 0);
          const isDriver = r.type === "car" && r.driver_id === me;
          const isPassenger = me !== null && passengers.includes(me);
          const isFull = passengers.length >= capacity;
          const busy = rideBusy === r.id;
          const Icon = r.type === "car" ? CarIcon : CabIcon;

          return (
            <Card key={r.id} className="flex flex-col gap-space-sm">
              <div className="flex items-start gap-space-sm">
                <Icon className="mt-0.5 h-6 w-6" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold break-words">
                    {r.type === "car" ? "Sober driver car" : "Cab pool"}
                    {r.area ? ` · ${r.area}` : ""}
                  </h3>
                  <p className="text-sm text-muted tabular-nums">
                    {r.depart_at ? `Leaves ${formatIst(r.depart_at)} IST` : "Time TBD"}
                  </p>
                  {r.type === "car" && r.driver_id && (
                    <p className="text-sm break-words text-muted">
                      Driver: {names.get(r.driver_id) ?? "—"}
                      {isDriver ? " (you)" : ""}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-space-xs">
                  <Chip className={isFull ? "bg-muted/14 text-muted" : "bg-success/14 text-success"}>
                    {isFull ? "Full" : seatsFree(capacity - passengers.length)}
                  </Chip>
                  {total > 0 && passengers.length > 0 && (
                    <Chip className="bg-raised text-text">
                      {formatInr(farePerHead(total, passengers.length))} each
                    </Chip>
                  )}
                </div>
              </div>

              {passengers.length > 0 && <DropTimeline ride={r} names={names} seatOf={seatOf} me={me} />}

              <p className="text-sm text-muted tabular-nums">
                {total > 0 ? `Total ${formatInr(total)}` : "No fare"} · {passengers.length} of {capacity} seats taken
              </p>

              {rideError?.rideId === r.id && (
                <p role="alert" className="text-sm text-danger">
                  {rideError.message}
                </p>
              )}

              {isDriver ? (
                <Button variant="secondary" block disabled={busy} onClick={() => leaveRide(r.id)}>
                  {busy ? "Cancelling…" : "Cancel car ride"}
                </Button>
              ) : isPassenger ? (
                <Button variant="secondary" block disabled={busy} onClick={() => leaveRide(r.id)}>
                  {busy ? "Leaving…" : "Leave ride"}
                </Button>
              ) : (
                <Button block disabled={isFull || busy} onClick={() => joinRide(r.id)}>
                  {isFull ? "Full" : busy ? "Joining…" : "Join ride"}
                </Button>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function seatsFree(n: number): string {
  return `${n} ${n === 1 ? "seat" : "seats"} free`;
}

function Chip({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-space-sm py-[3px] text-xs font-semibold whitespace-nowrap tabular-nums",
        className,
      )}
    >
      {children}
    </span>
  );
}

function MemberName({ id, name, me }: { id: string; name: string; me: string | null }) {
  return (
    <>
      {name}
      {id === me && <span className="font-normal text-muted"> (you)</span>}
      {id.startsWith("demo-") && <span className="font-normal text-muted"> (demo)</span>}
    </>
  );
}

/** Pickup, then each rider with a dot in their scarf colour, their arrival time (if known) and fare share. */
function DropTimeline({
  ride,
  names,
  seatOf,
  me,
}: {
  ride: RideRow;
  names: Map<string, string>;
  seatOf: Map<string, number>;
  me: string | null;
}) {
  const passengers = ride.passenger_ids ?? [];
  const total = Number(ride.total_fare ?? 0);
  const shares = ride.fare_shares ?? splitFareFairly(total, passengers);
  const ordered = (ride.drop_order ?? []).filter((id) => passengers.includes(id));
  const riders = [...new Set([...ordered, ...passengers])];

  return (
    <div className="flex flex-col gap-space-xs">
      <ol className="text-sm">
        <Stop colour="var(--primary)">
          <span className="min-w-0 flex-1 font-semibold">Pickup</span>
          <span className="shrink-0 font-semibold tabular-nums">
            {ride.depart_at ? formatTimeIst(ride.depart_at) : "Time TBD"}
          </span>
        </Stop>
        {riders.map((id, i) => {
          const seat = seatOf.get(id);
          const eta = ride.eta_by_member?.[id];
          return (
            <Stop
              key={id}
              colour={seat === undefined ? "var(--control)" : memberColour(seat)}
              last={i === riders.length - 1}
            >
              <span className="min-w-0 flex-1 break-words">
                <span className="font-semibold">
                  <MemberName id={id} name={names.get(id) ?? "—"} me={me} />
                </span>
                {eta && <span className="text-muted tabular-nums"> · ~{formatTimeIst(eta)}</span>}
              </span>
              {total > 0 && (
                <span className="shrink-0 text-muted tabular-nums">{formatInr(shares[id] ?? 0)}</span>
              )}
            </Stop>
          );
        })}
      </ol>
      {/* The API stores the order people joined, not a route order. */}
      {riders.length > 1 && <p className="text-xs text-muted">Drops in joining order</p>}
    </div>
  );
}

/** One timeline row. The line runs from its dot down to the next one. */
function Stop({ colour, last = false, children }: { colour: string; last?: boolean; children: ReactNode }) {
  return (
    <li className={cn("relative flex gap-space-sm", !last && "pb-space-sm")}>
      {!last && <span aria-hidden="true" className="absolute top-4 -bottom-1 left-[5px] w-0.5 bg-border" />}
      <span
        aria-hidden="true"
        className="mt-1 h-3 w-3 shrink-0 rounded-full border-[3px] bg-surface"
        style={{ borderColor: colour }}
      />
      {children}
    </li>
  );
}
