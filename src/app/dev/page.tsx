"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, buttonClass, Card, Select } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

type Status = { demoMode: boolean; seats: { key: string; label: string }[] };

/** Where to go to fix an error, by error code. */
const FIX_LINK: Record<string, { href: string; text: string }> = {
  unauthenticated: { href: "/login?next=/dev", text: "Sign in" },
  profile_required: { href: "/profile?next=/dev", text: "Finish your profile" },
};

/** Hidden page (no nav link): load or reset the demo group (SPEC §10). */
export default function DevPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [seat, setSeat] = useState("");
  const [groupId, setGroupId] = useState<string | null>(null);
  const [reached, setReached] = useState<number | null>(null);
  const [busy, setBusy] = useState<"seed" | "reach" | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  useEffect(() => {
    api<Status>("/api/dev/status")
      .then((s) => {
        setStatus(s);
        setSeat(s.seats[0]?.key ?? "");
      })
      .catch((e: Error) => setError({ code: "error", message: e.message }));
  }, []);

  async function run(what: "seed" | "reach", action: () => Promise<void>) {
    setBusy(what);
    setError(null);
    setReached(null);
    try {
      await action();
    } catch (e) {
      setError({ code: e instanceof ApiError ? e.code : "error", message: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const loadDemo = () =>
    run("seed", async () => {
      setGroupId(null);
      setGroupId((await api<{ groupId: string }>("/api/dev/seed", { method: "POST", body: { seat } })).groupId);
    });
  const reachFakes = () =>
    run("reach", async () => {
      setReached((await api<{ reached: number }>("/api/dev/reach-fakes", { method: "POST" })).reached);
    });

  const demoMode = status?.demoMode;
  const fix = error && FIX_LINK[error.code];

  return (
    <main className="mx-auto flex max-w-md flex-col gap-space-md p-space-md">
      <h1 className="text-xl font-semibold">Dev</h1>
      <p>
        DEMO_MODE:{" "}
        {demoMode === undefined ? (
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

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error.message}{" "}
          {fix && (
            <Link href={fix.href} className="underline">
              {fix.text}
            </Link>
          )}
        </p>
      )}

      <Card className="flex flex-col gap-space-sm">
        <Select
          label="Load demo data as…"
          value={seat}
          onChange={(e) => setSeat(e.target.value)}
          disabled={!demoMode || busy !== null}
          options={(status?.seats ?? []).map((s) => ({ value: s.key, label: s.label }))}
        />
        <Button block onClick={loadDemo} disabled={!demoMode || busy !== null}>
          {busy === "seed" ? "Loading…" : "Load demo data"}
        </Button>
        <p className="text-sm text-muted">
          Resets the demo group and puts you in this seat. Other accounts keep their seats; if one already has this
          seat, you replace it.
        </p>
        {groupId && (
          <Link href={`/g/${groupId}`} className={buttonClass({ variant: "secondary", block: true })}>
            Open the demo group
          </Link>
        )}
      </Card>

      <Card className="flex flex-col gap-space-sm">
        <Button variant="secondary" block onClick={reachFakes} disabled={!demoMode || busy !== null}>
          {busy === "reach" ? "Saving…" : "Mark all fake members reached"}
        </Button>
        <p className="text-sm text-muted">
          The &quot;Everyone&apos;s home&quot; banner shows once the real accounts tap Reached too.
        </p>
        {reached !== null && <p className="text-sm text-success">Marked {reached} as reached.</p>}
      </Card>
    </main>
  );
}
