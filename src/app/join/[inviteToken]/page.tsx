"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Moon, Snowfall } from "@/components/FestiveEffects";
import { Avatar, Button, buttonClass, Card, memberSeats } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { getMyProfile, needsProfileSetup } from "@/lib/backend";
import { afterAuthPath } from "@/lib/nav";
import type { InviteInfo } from "@/lib/types";

type InviteResponse = InviteInfo & { alreadyMember: boolean };

export default function JoinPage() {
  const router = useRouter();
  const { inviteToken } = useParams<{ inviteToken: string }>();
  const [invite, setInvite] = useState<InviteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    const here = `/join/${inviteToken}`;
    (async () => {
      try {
        // Not signed in → login, then back here. No profile yet → profile, then back here.
        const { user, profile } = await getMyProfile();
        if (!user) return router.replace(`/login?next=${encodeURIComponent(here)}`);
        if (needsProfileSetup(profile)) return router.replace(afterAuthPath(true, here));
        setInvite(await api<InviteResponse>(`/api/invites/${encodeURIComponent(inviteToken)}`));
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [inviteToken, router]);

  async function join() {
    setJoining(true);
    setError(null);
    try {
      const { groupId } = await api<{ groupId: string }>(`/api/invites/${encodeURIComponent(inviteToken)}/join`, {
        method: "POST",
      });
      router.push(`/g/${groupId}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "profile_required")
        return router.push(afterAuthPath(true, `/join/${inviteToken}`));
      setError((e as Error).message);
      setJoining(false);
    }
  }

  const seats = invite ? memberSeats(invite.members.map((m) => m.userId)) : null;

  return (
    <main className="page-enter relative mx-auto flex max-w-md flex-col gap-space-md overflow-x-clip p-space-md">
      <Snowfall count={12} className="bottom-auto -z-10 h-48" />
      <header className="flex items-center justify-between gap-space-sm">
        <h1 className="font-display text-2xl font-bold">Join group</h1>
        <Moon />
      </header>

      {!invite && !error && <p className="text-muted">Loading…</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      {invite && seats && (
        <Card className="flex flex-col gap-space-md">
          <div className="flex flex-col gap-space-xs">
            <h2 className="font-display text-xl font-semibold">{invite.groupName}</h2>
            <p className="text-sm text-muted">
              Invited by <b className="text-text">{invite.viaName ?? invite.inviterName}</b>
            </p>
          </div>
          <div className="flex flex-col gap-space-sm">
            <p className="text-sm font-medium">
              {invite.members.length} {invite.members.length === 1 ? "member" : "members"} so far
            </p>
            <ul className="flex flex-wrap gap-space-xs">
              {invite.members.map((m) => (
                <li key={m.userId} className="flex items-center gap-space-xs rounded-full border border-border bg-raised py-1 pl-1 pr-space-sm text-sm">
                  <Avatar name={m.name || "?"} seat={seats.get(m.userId)} className="h-7 w-7 text-xs" />
                  <span className="max-w-32 truncate">{m.name || "—"}</span>
                </li>
              ))}
            </ul>
          </div>
          {invite.alreadyMember ? (
            <>
              <p className="text-sm text-success">You're already in this group.</p>
              <Link href={`/g/${invite.groupId}`} className={buttonClass({ block: true })}>
                Open group
              </Link>
            </>
          ) : (
            <>
              <Button block onClick={join} disabled={joining}>
                {joining ? "Joining…" : "Join"}
              </Button>
              <p className="text-center text-sm text-muted">New here? Profile setup comes next, then you're in.</p>
            </>
          )}
        </Card>
      )}

      <Link href="/" className="inline-flex min-h-11 items-center justify-center text-sm text-muted underline">
        My groups
      </Link>
    </main>
  );
}
