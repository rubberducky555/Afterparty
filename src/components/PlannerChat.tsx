"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type { PlannerFormValues } from "./PlannerForm";
import { Button, Card, Input, SparkleIcon } from "./ui";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  appliedFields?: string[];
  notes?: string[];
};

type ChatResponse = {
  reply: string;
  patch: Partial<PlannerFormValues>;
  appliedFields: string[];
  notes: string[];
  venueSource: "location" | "fallback" | null;
};

const MAX_TURNS = 8;

/**
 * Phase 2 Bedrock chat: ONLY fills/patches the planner form values.
 * Does not invent places/times or render a separate plan — the form output is the single source of truth.
 */
export function PlannerChat({
  currentValues,
  onPatch,
}: {
  currentValues: PlannerFormValues;
  onPatch: (patch: Partial<PlannerFormValues>) => void;
}) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userTurns = messages.filter((m) => m.role === "user").length;
  const limitReached = userTurns >= MAX_TURNS;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy || limitReached) return;
    setBusy(true);
    setError(null);
    setInput("");

    const history = messages
      .slice(-MAX_TURNS)
      .map(({ role, text: t }) => ({ role, text: t }));
    const currentForm = {
      groupName: currentValues.groupName || null,
      venueLabel: currentValues.venue?.label ?? null,
      nightStartLocal: currentValues.nightStartLocal || null,
      homeByLocal: currentValues.homeByLocal || null,
      groupSize: Number(currentValues.groupSize) || null,
      safetyMode: currentValues.safetyMode,
    };

    try {
      const res = await api<ChatResponse>("/api/planner/chat", {
        method: "POST",
        body: { message: text, history, currentForm },
      });
      setMessages((prev) => [
        ...prev,
        { role: "user", text },
        {
          role: "assistant",
          text: res.reply,
          appliedFields: res.appliedFields,
          notes: res.notes,
        },
      ]);
      if (Object.keys(res.patch).length > 0) {
        onPatch(res.patch);
      }
    } catch (err) {
      setError((err as Error).message);
      setInput(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-space-sm">
      <div className="flex flex-col gap-space-xs">
        <h2 className="inline-flex items-center gap-space-xs font-display font-semibold">
          <SparkleIcon className="h-4 w-4 text-info" />
          Quick-fill with AI (optional)
        </h2>
        <p className="text-xs text-muted">
          Describe your plan to fill the form below (e.g. &ldquo;6 friends at
          Hauz Khas Village, safety mode on&rdquo;). The form always shows the
          computed plan.
        </p>
      </div>

      {messages.length > 0 && (
        <ul className="flex flex-col gap-space-xs text-sm">
          {messages.map((m, idx) => (
            <li
              key={`${idx}-${m.role}`}
              className={
                m.role === "user"
                  ? "text-right text-text"
                  : "text-left text-muted"
              }
            >
              <span className="block">{m.text}</span>
              {m.appliedFields && m.appliedFields.length > 0 && (
                <span className="block text-xs text-success">
                  Updated form: {m.appliedFields.join(", ")}
                </span>
              )}
              {m.notes?.map((note) => (
                <span key={note} className="block text-xs text-warning">
                  {note}
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={send} className="flex flex-col gap-space-xs">
        <Input
          placeholder={
            limitReached
              ? "Chat turn limit reached — edit the form below"
              : "e.g. Connaught Place, 5 people, safety mode on"
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={busy || limitReached}
          maxLength={600}
          aria-label="Describe your plan"
        />
        <Button
          type="submit"
          variant="secondary"
          block
          disabled={busy || limitReached || !input.trim()}
        >
          {busy ? "Filling form…" : "Fill form"}
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-warning">
          {error}
        </p>
      )}
    </Card>
  );
}
