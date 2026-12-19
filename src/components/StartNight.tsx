"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button, Card } from "./ui";

/** "Start the night", while the group is planning: for the creator, or for any member in demo mode. */
export function StartNight({
  groupId,
  isCreator,
  onStarted,
}: {
  groupId: string;
  isCreator: boolean;
  onStarted: () => void;
}) {
  const [demoMode, setDemoMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ demoMode: boolean }>("/api/dev/status")
      .then((s) => setDemoMode(s.demoMode))
      .catch(() => {}); // not demo mode, as far as we know
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/groups/${groupId}/night/start`, { method: "POST", body: {} });
      onStarted();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-space-sm">
      <h3 className="font-semibold">The night hasn&apos;t started yet</h3>
      <p className="text-sm text-muted">
        Once it starts, anyone who misses their deadline gets a reminder, then their friends are alerted.
      </p>
      {isCreator || demoMode ? (
        <Button block onClick={start} disabled={busy}>
          {busy ? "Starting…" : "Start the night"}
        </Button>
      ) : (
        <p className="text-sm text-muted">The group creator starts it.</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </Card>
  );
}
