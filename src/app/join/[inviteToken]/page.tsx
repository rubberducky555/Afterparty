"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonClass, Card } from "@/components/ui";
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

  return (
    <main className="page-enter mx-auto flex max-w-md flex-col gap-space-md p-space-md">
      <h1 className="text-xl font-semibold">Join group</h1>

      {!invite && !error && <p className="text-muted">Loading…</p>}
      {error && <p className="text-danger">{error}</p>}

      {invite && (
        <Card className="flex flex-col gap-space-sm">
          <h2 className="text-lg font-semibold">{invite.groupName}</h2>
          <p className="text-sm">
            Invited by <b>{invite.viaName ?? invite.inviterName}</b>
          </p>
          <div>
            <p className="text-sm font-medium">Members ({invite.members.length})</p>
            <ul className="text-sm text-muted">
              {invite.members.map((m) => (
                <li key={m.userId}>{m.name || "—"}</li>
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
            <Button block onClick={join} disabled={joining}>
              {joining ? "Joining…" : "Join"}
            </Button>
          )}
        </Card>
      )}

      <Link href="/" className="text-center text-sm text-muted underline">
        My groups
      </Link>
    </main>
  );
}
