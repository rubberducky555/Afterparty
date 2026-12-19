"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, buttonClass, Card } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

/** Hidden page (no nav link): load or reset the demo group (SPEC §10). */
export default function DevPage() {
  const [demoMode, setDemoMode] = useState<boolean | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    api<{ demoMode: boolean }>("/api/dev/status")
      .then((s) => setDemoMode(s.demoMode))
      .catch((e: Error) => setError(e.message));
  }, []);

  async function loadDemo() {
    setBusy(true);
    setError(null);
    setGroupId(null);
    setSignedOut(false);
    try {
      setGroupId((await api<{ groupId: string }>("/api/dev/seed", { method: "POST" })).groupId);
    } catch (e) {
      setSignedOut(e instanceof ApiError && e.status === 401);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-space-md p-space-md">
      <h1 className="text-xl font-semibold">Dev</h1>
      <Card className="flex flex-col gap-space-sm">
        <p>
          DEMO_MODE:{" "}
          {demoMode === null ? (
            <span className="text-muted">{error ? "unknown" : "checking…"}</span>
          ) : demoMode ? (
            <span className="text-success">on</span>
          ) : (
            <span className="text-danger">off</span>
          )}
        </p>
        {demoMode === false && (
          <p className="text-sm text-muted">
            Set DEMO_MODE to true for this environment in the Amplify console, then redeploy.
          </p>
        )}
        <Button block onClick={loadDemo} disabled={busy || !demoMode}>
          {busy ? "Loading…" : "Load demo data"}
        </Button>
        <p className="text-sm text-muted">
          Adds you to the demo group. If it already exists, everyone&apos;s status and timers start again.
        </p>
        {error && <p className="text-sm text-danger">{error}</p>}
        {signedOut && (
          <Link href="/login?next=/dev" className="text-sm underline">
            Sign in
          </Link>
        )}
        {groupId && (
          <Link href={`/g/${groupId}`} className={buttonClass({ variant: "secondary", block: true })}>
            Open the demo group
          </Link>
        )}
      </Card>
    </main>
  );
}
