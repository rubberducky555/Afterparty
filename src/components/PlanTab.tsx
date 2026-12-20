"use client";

import { useCallback, useEffect, useState, type ComponentType } from "react";
import { api } from "@/lib/api";
import { backend, getMyProfile, type GroupRow, type MemberRow } from "@/lib/backend";
import { loadPairingConfig } from "@/lib/pairingConfig";
import { formatTimeIst, istLocalToIso } from "@/lib/time";
import type { RouteLeg } from "@/lib/types";
import { CrowdCard } from "./CrowdCard";
import { LastMetroBanner } from "./LastMetroBanner";
import { StartNight } from "./StartNight";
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
  MetroIcon,
  RefreshIcon,
  ShieldIcon,
  Switch,
  WalkIcon,
} from "./ui";

const WOMEN_COACH_HINT = loadPairingConfig().womenCoachHintText;

const COPIED_MS = 2000;

const LEG: Record<RouteLeg["mode"], { label: string; Icon: ComponentType<{ className?: string }> }> = {
  walk: { label: "Walk", Icon: WalkIcon },
  metro: { label: "Metro", Icon: MetroIcon },
  cab: { label: "Cab", Icon: CabIcon },
  car: { label: "Car", Icon: CarIcon },
};

/** Plan tab (SPEC §5): crowd pulse, leave-by times and buddies, my invite link, start the night. */
export default function PlanTab({ groupId, onStarted }: { groupId: string; onStarted: () => void }) {
  const [me, setMe] = useState<string | null>(null);
  const [mySafetyMode, setMySafetyMode] = useState(false);
  const [group, setGroup] = useState<GroupRow | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null); // the tab could not load
  const [actionError, setActionError] = useState<string | null>(null); // an action failed: shown inline

  const [homeByLocal, setHomeByLocal] = useState("");
  const [computeNote, setComputeNote] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // what is saving right now

  const load = useCallback(async () => {
    try {
      const client = backend();
      const [sessionInfo, g, m] = await Promise.all([
        getMyProfile(),
        client.from("groups").select("*").eq("id", groupId).maybeSingle(),
        client.from("members").select("*").eq("group_id", groupId).order("invite_depth"),
      ]);
      if (g.error) throw new Error(g.error.message);
      if (m.error) throw new Error(m.error.message);
      setMe(sessionInfo.user?.id ?? null);
      setMySafetyMode(Boolean(sessionInfo.profile?.safetyMode));
      setGroup((g.data as GroupRow) ?? null);
      setMembers((m.data ?? []) as MemberRow[]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  if (loading) return <section className="p-space-md text-muted">Loading…</section>;
  if (error && !group)
    return (
      <section role="alert" className="p-space-md text-danger">
        {error}
      </section>
    );
  if (!group)
    return <section className="p-space-md text-muted">Group not found, or you're not a member of it.</section>;

  const isCreator = group.created_by === me;
  const mine = members.find((m) => m.user_id === me);
  const byId = new Map(members.map((m) => [m.user_id, m]));
  const seats = memberSeats(members.map((m) => m.user_id));
  const cannotInvite =
    !mine
      ? "You're not a member."
      : mine.invite_depth >= 2
        ? "Friends of friends can't invite more people."
        : mine.invite_depth > 0 && !group.allow_member_invites
          ? "The group creator has turned off member invites."
          : null;

  function invitedByText(m: MemberRow): string {
    if (m.invite_depth === 0) return "created the group";
    const inviter = m.invited_by ? byId.get(m.invited_by) : undefined;
    if (!inviter) return "invited by a removed member";
    const via = inviter.invited_by ? byId.get(inviter.invited_by) : undefined;
    return via ? `invited by ${inviter.name} (friend of ${via.name})` : `invited by ${inviter.name}`;
  }

  async function copyInvite() {
    setInviteError(null);
    setCopied(false);
    setBusy("invite");
    try {
      const { token } = await api<{ token: string; link: string }>(`/api/groups/${groupId}/invite`);
      const url = `${window.location.origin}/join/${token}`;
      setLink(url);
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      } catch {
        /* clipboard blocked: the link is shown for manual copy */
      }
    } catch (e) {
      setInviteError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function setMemberInvites(allow: boolean) {
    setBusy("settings");
    setActionError(null);
    setGroup({ ...group!, allow_member_invites: allow });
    try {
      await api(`/api/groups/${groupId}/settings`, { method: "PATCH", body: { allowMemberInvites: allow } });
    } catch (e) {
      setGroup({ ...group!, allow_member_invites: !allow });
      setActionError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove(m: MemberRow) {
    if (!window.confirm(`Remove ${m.name || "this member"} from the group? Their invite link stops working.`)) return;
    setBusy(`remove:${m.user_id}`);
    setActionError(null);
    try {
      await api(`/api/groups/${groupId}/members/${encodeURIComponent(m.user_id)}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function recompute() {
    setBusy("compute");
    setActionError(null);
    setComputeNote(null);
    try {
      const body = homeByLocal ? { homeBy: istLocalToIso(homeByLocal) } : {};
      const res = await api<{ source: "location" | "estimate" | "mixed"; venueStation: string | null }>(
        `/api/groups/${groupId}/compute`,
        { method: "POST", body },
      );
      setComputeNote(
        res.source === "location"
          ? "Updated using Amazon Location routes."
          : res.source === "mixed"
            ? "Updated (some routes used static Delhi estimates)."
            : "Updated using static Delhi Metro + cab estimates (Amazon Location unavailable).",
      );
      await load();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-space-md p-space-md md:px-0">
      {(error || actionError) && (
        <p role="alert" className="text-sm text-danger">
          {actionError ?? error}
        </p>
      )}
      <LastMetroBanner
        stationName={group.venue_station}
        routeLegs={mine?.route?.legs}
        leaveByIso={mine?.leave_by}
        nightStartIso={group.night_start}
      />

      {/* One column on phones, in reading order. From tablets up, the plan is on the left and the rest beside it. */}
      <div className="flex flex-col gap-space-md md:grid md:grid-cols-[minmax(0,1fr)_300px] md:grid-rows-[auto_1fr] md:gap-x-space-lg lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 md:col-start-2 md:row-start-1">
          <CrowdCard groupId={groupId} />
        </div>

        <div className="flex min-w-0 flex-col gap-space-md md:col-start-1 md:row-span-2 md:row-start-1">
          <div className="flex flex-col gap-space-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-space-sm">
              <h2 className="text-lg font-semibold">Leave-by &amp; buddies</h2>
              <p className="text-xs text-muted">Times are Delhi time (IST)</p>
            </div>
            <div className="flex flex-col gap-space-sm sm:flex-row sm:items-end">
              <div className="min-w-0 sm:flex-1">
                <Input
                  label="Target home by (IST, optional)"
                  type="datetime-local"
                  value={homeByLocal}
                  onChange={(e) => setHomeByLocal(e.target.value)}
                />
              </div>
              <Button variant="secondary" className="sm:h-12" onClick={recompute} disabled={busy === "compute"}>
                <RefreshIcon className={cn("h-4 w-4", busy === "compute" && "animate-spin")} />
                {busy === "compute" ? "Calculating…" : "Recompute plan"}
              </Button>
            </div>
            {computeNote && (
              <p role="status" className="text-sm text-muted">
                {computeNote}
              </p>
            )}
          </div>

          <h3 className="sr-only">Members ({members.length})</h3>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-space-md xl:grid-cols-2">
            {members.map((m) => {
              const buddy = m.buddy_id ? byId.get(m.buddy_id) : undefined;
              const showWomenCoach = m.user_id === me && mySafetyMode && m.route?.mode === "metro";
              return (
                <li key={m.user_id}>
                  <Card className="flex h-full flex-col gap-space-sm">
                    <div className="flex items-start gap-space-sm">
                      <Avatar name={m.name || "—"} seat={seats.get(m.user_id)} />
                      <div className="min-w-0 flex-1">
                        <span className="block font-semibold break-words">
                          {m.name || "—"}
                          {m.user_id === me && <span className="font-normal text-muted"> (you)</span>}
                          {m.user_id.startsWith("demo-") && <span className="font-normal text-muted"> (demo)</span>}
                        </span>
                        <span className="block text-xs break-words text-muted">{invitedByText(m)}</span>
                      </div>
                      {m.leave_by && (
                        <div className="shrink-0 text-right">
                          <span className="block text-xs font-semibold text-muted">Leave by</span>
                          <span className="block font-display text-xl font-semibold tabular-nums">
                            {formatTimeIst(m.leave_by)}
                          </span>
                        </div>
                      )}
                    </div>

                    {m.route && <RoutePills route={m.route} />}

                    {showWomenCoach && (
                      <p className="flex items-start gap-space-sm rounded-lg bg-tint p-space-sm text-sm font-medium text-info">
                        <ShieldIcon />
                        <span className="min-w-0">{WOMEN_COACH_HINT}</span>
                      </p>
                    )}

                    {m.route?.notes?.map((note) => (
                      <p key={note} className="text-xs text-muted">
                        {note}
                      </p>
                    ))}

                    <div className="mt-auto flex items-end justify-between gap-space-sm empty:hidden">
                      {(m.expected_home || buddy) && (
                        <p className="flex min-w-0 flex-wrap gap-x-space-md text-sm text-muted">
                          {m.expected_home && (
                            <span className="tabular-nums">Home ~{formatTimeIst(m.expected_home)}</span>
                          )}
                          {buddy && (
                            <span className="min-w-0 break-words">
                              <span
                                aria-hidden="true"
                                className="mr-space-xs inline-block h-2 w-2 rounded-full"
                                style={{ background: memberColour(seats.get(buddy.user_id) ?? 0) }}
                              />
                              Buddy: {buddy.name || "—"}
                            </span>
                          )}
                        </p>
                      )}
                      {isCreator && m.user_id !== group.created_by && (
                        <Button
                          variant="secondary"
                          className="ml-auto shrink-0 text-sm"
                          aria-label={`Remove ${m.name || "this member"}`}
                          disabled={busy === `remove:${m.user_id}`}
                          onClick={() => remove(m)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex min-w-0 flex-col gap-space-md md:col-start-2 md:row-start-2 md:self-start lg:sticky lg:top-below-header">
          <Card className="flex flex-col gap-space-sm">
            <h2 className="font-semibold">Invite friends</h2>
            {cannotInvite ? (
              <p className="text-sm text-muted">{cannotInvite}</p>
            ) : (
              <>
                <Button block onClick={copyInvite} disabled={busy === "invite"}>
                  {busy === "invite" ? "Getting link…" : copied ? "Copied ✓" : "Copy my invite link"}
                </Button>
                {link && (
                  <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
                )}
                <span role="status" className="sr-only">
                  {copied ? "Invite link copied" : ""}
                </span>
              </>
            )}
            {inviteError && (
              <p role="alert" className="text-sm text-danger">
                {inviteError}
              </p>
            )}
            {isCreator && (
              <Switch
                checked={group.allow_member_invites}
                disabled={busy === "settings"}
                onChange={setMemberInvites}
                label="Members can invite friends"
                hint="Off: only you can invite, and members' links stop working."
              />
            )}
          </Card>

          {group.status === "planning" && <StartNight groupId={groupId} isCreator={isCreator} onStarted={onStarted} />}
        </div>
      </div>
    </section>
  );
}

/** One pill per leg, then the total. A one-leg trip is a single pill with the route's own mode and time. */
function RoutePills({ route }: { route: NonNullable<MemberRow["route"]> }) {
  const several = route.legs?.length > 1;
  const legs = several ? route.legs : [{ mode: route.mode, durationMin: route.durationMin }];
  const note = [several && `${route.durationMin} min total`, route.source === "estimate" && "estimate"]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex flex-wrap items-center gap-space-xs">
      {legs.map((leg, i) => {
        const { label, Icon } = LEG[leg.mode];
        return (
          <span
            key={i}
            className="inline-flex items-center gap-1 rounded-full bg-raised px-space-sm py-[3px] text-xs font-medium whitespace-nowrap tabular-nums"
          >
            <Icon className="h-3.5 w-3.5" />
            {label} {leg.durationMin} min
          </span>
        );
      })}
      {note && <span className="text-xs text-muted tabular-nums">{note}</span>}
    </div>
  );
}
