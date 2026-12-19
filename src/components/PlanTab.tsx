"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { backend, myUserId, type GroupRow, type MemberRow } from "@/lib/backend";
import { formatIst } from "@/lib/time";
import { StartNight } from "./StartNight";
import { Button, Card, Input, Switch } from "./ui";

/** Plan tab (SPEC §5, basic): venue, members with "invited by", my invite link, creator controls. */
export default function PlanTab({ groupId, onStarted }: { groupId: string; onStarted: () => void }) {
  const [me, setMe] = useState<string | null>(null);
  const [group, setGroup] = useState<GroupRow | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // what is saving right now

  const load = useCallback(async () => {
    try {
      const client = backend();
      const [uid, g, m] = await Promise.all([
        myUserId(),
        client.from("groups").select("*").eq("id", groupId).maybeSingle(),
        client.from("members").select("*").eq("group_id", groupId).order("invite_depth"),
      ]);
      if (g.error) throw new Error(g.error.message);
      if (m.error) throw new Error(m.error.message);
      setMe(uid);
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

  return (
    <section className="flex flex-col gap-space-md p-space-md">
      <div>
        <h2 className="text-lg font-semibold">{group.name}</h2>
        <p className="text-sm text-muted">
          {group.venue_label}
          {group.night_start && ` · ${formatIst(group.night_start)}`}
        </p>
      </div>

      {group.status === "planning" && <StartNight groupId={groupId} isCreator={isCreator} onStarted={onStarted} />}

      <Card className="flex flex-col gap-space-sm">
        <h3 className="font-semibold">Members ({members.length})</h3>
        <ul className="divide-y divide-border">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center justify-between gap-space-sm py-space-sm">
              <span>
                <span className="block">
                  {m.name || "—"}
                  {m.user_id === me && <span className="text-muted"> (you)</span>}
                </span>
                <span className="block text-sm text-muted">{invitedByText(m)}</span>
              </span>
              {isCreator && m.user_id !== group.created_by && (
                <Button
                  variant="secondary"
                  className="text-danger"
                  disabled={busy === `remove:${m.user_id}`}
                  onClick={() => remove(m)}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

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
    </section>
  );
}
