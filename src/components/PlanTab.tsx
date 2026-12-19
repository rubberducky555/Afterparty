"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { backend, getMyProfile, type GroupRow, type MemberRow } from "@/lib/backend";
import { loadPairingConfig } from "@/lib/pairingConfig";
import { formatIst, formatTimeIst, istLocalToIso } from "@/lib/time";
import { CrowdCard } from "./CrowdCard";
import { LastMetroBanner } from "./LastMetroBanner";
import { StartNight } from "./StartNight";
import { Button, Card, Input, Switch } from "./ui";

const WOMEN_COACH_HINT = loadPairingConfig().womenCoachHintText;

/** Plan tab (SPEC §5, basic): venue, members with "invited by", my invite link, creator controls. */
export default function PlanTab({ groupId, onStarted }: { groupId: string; onStarted: () => void }) {
  const [me, setMe] = useState<string | null>(null);
  const [mySafetyMode, setMySafetyMode] = useState(false);
  const [group, setGroup] = useState<GroupRow | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  if (loading) return <section className="p-space-md text-muted">Loading…</section>;
  if (error) return <section className="p-space-md text-danger">{error}</section>;
  if (!group)
    return <section className="p-space-md text-muted">Group not found, or you're not a member of it.</section>;

  const isCreator = group.created_by === me;
  const mine = members.find((m) => m.user_id === me);
  const byId = new Map(members.map((m) => [m.user_id, m]));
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
    setGroup({ ...group!, allow_member_invites: allow });
    try {
      await api(`/api/groups/${groupId}/settings`, { method: "PATCH", body: { allowMemberInvites: allow } });
    } catch (e) {
      setGroup({ ...group!, allow_member_invites: !allow });
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove(m: MemberRow) {
    if (!window.confirm(`Remove ${m.name || "this member"} from the group? Their invite link stops working.`)) return;
    setBusy(`remove:${m.user_id}`);
    try {
      await api(`/api/groups/${groupId}/members/${encodeURIComponent(m.user_id)}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function recompute() {
    setBusy("compute");
    setError(null);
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
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-space-md p-space-md md:grid md:grid-cols-[280px_minmax(0,1fr)] md:items-start md:gap-space-lg md:px-0 md:pt-space-md lg:grid-cols-[290px_minmax(0,1fr)_320px] xl:grid-cols-[310px_minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-space-md md:col-start-2 md:row-start-1">
        <div>
          <h2 className="text-lg font-semibold">{group.name}</h2>
          <p className="text-sm text-muted">
            {group.venue_label}
            {group.venue_station && ` · near ${group.venue_station}`}
            {group.night_start && ` · ${formatIst(group.night_start)}`}
          </p>
        </div>

        {group.status === "planning" && <StartNight groupId={groupId} isCreator={isCreator} onStarted={onStarted} />}

        <LastMetroBanner
          stationName={group.venue_station}
          routeLegs={mine?.route?.legs}
          leaveByIso={mine?.leave_by}
          nightStartIso={group.night_start}
        />

        <Card className="flex flex-col gap-space-sm">
          <h3 className="font-semibold">Leave-by &amp; buddies</h3>
          <Input
            label="Target home by (IST, optional)"
            type="datetime-local"
            value={homeByLocal}
            onChange={(e) => setHomeByLocal(e.target.value)}
          />
          <Button variant="secondary" block onClick={recompute} disabled={busy === "compute"}>
            {busy === "compute" ? "Calculating…" : "Recompute plan"}
          </Button>
          {computeNote && <p className="text-sm text-muted">{computeNote}</p>}
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-space-md md:col-span-2 lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:sticky lg:top-space-md">
        <CrowdCard groupId={groupId} />

        <Card className="flex flex-col gap-space-sm">
          <h3 className="font-semibold">Invite friends</h3>
          {cannotInvite ? (
            <p className="text-sm text-muted">{cannotInvite}</p>
          ) : (
            <>
              <Button block onClick={copyInvite} disabled={busy === "invite"}>
                {busy === "invite" ? "…" : "Copy my invite link"}
              </Button>
              {copied && <p className="text-sm text-success">Copied ✓</p>}
              {link && <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />}
            </>
          )}
          {inviteError && <p className="text-sm text-danger">{inviteError}</p>}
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
      </div>

      <Card className="flex min-w-0 flex-col gap-space-sm md:col-start-1 md:row-start-1">
        <h3 className="font-semibold">Members ({members.length})</h3>
        <ul className="divide-y divide-border">
          {members.map((m) => {
            const buddy = m.buddy_id ? byId.get(m.buddy_id) : undefined;
            const showWomenCoach = m.user_id === me && mySafetyMode && m.route?.mode === "metro";
            const isEstimate = m.route?.source === "estimate";
            return (
              <li key={m.user_id} className="flex items-start justify-between gap-space-sm py-space-sm">
                <span className="flex min-w-0 flex-col gap-space-xs">
                  <span className="block break-words">
                    {m.name || "—"}
                    {m.user_id === me && <span className="text-muted"> (you)</span>}
                    {m.user_id.startsWith("demo-") && <span className="text-muted"> (demo)</span>}
                  </span>
                  <span className="block text-sm text-muted">{invitedByText(m)}</span>
                  {m.route && (
                    <span className="block text-sm text-muted">
                      {m.route.mode === "metro" ? "Metro" : m.route.mode === "car" ? "Car" : "Cab"} ·{" "}
                      {m.route.durationMin} min
                      {isEstimate ? " (estimate)" : ""}
                    </span>
                  )}
                  {m.leave_by && (
                    <span className="block text-sm tabular-nums">
                      Leave by {formatTimeIst(m.leave_by)} IST
                      {m.expected_home ? ` · home ~${formatTimeIst(m.expected_home)}` : ""}
                    </span>
                  )}
                  {buddy && <span className="block text-sm text-muted">Buddy: {buddy.name || "—"}</span>}
                  {showWomenCoach && (
                    <span className="block text-sm font-medium text-info">{WOMEN_COACH_HINT}</span>
                  )}
                  {m.route?.notes?.map((note) => (
                    <span key={note} className="block text-xs text-muted">
                      {note}
                    </span>
                  ))}
                </span>
                {isCreator && m.user_id !== group.created_by && (
                  <Button
                    variant="secondary"
                    className="shrink-0 text-danger"
                    disabled={busy === `remove:${m.user_id}`}
                    onClick={() => remove(m)}
                  >
                    Remove
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
