"use client";

import { useRef, type KeyboardEvent } from "react";
import { cn } from "./cn";

/**
 * A row of tabs. Arrow keys only move the focus; a tap, Enter or Space selects. This matters on the
 * group page, where leaving Live stops location sharing.
 */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const selected = tabs.findIndex((t) => t.value === value);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return; // e.g. Alt+Left is browser back
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const buttons = Array.from(list.current?.querySelectorAll("button") ?? []);
    const at = buttons.findIndex((b) => b === document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    buttons[(at + step + buttons.length) % buttons.length].focus();
  }

  return (
    <div ref={list} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex border-b border-border">
      {tabs.map((t, i) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={t.value === value}
          tabIndex={i === Math.max(selected, 0) ? 0 : -1}
          onClick={() => onChange(t.value)}
          className={cn(
            "-mb-px min-h-12 flex-1 border-b-2 px-space-sm focus-visible:-outline-offset-2",
            t.value === value ? "border-primary font-semibold text-text" : "border-transparent font-medium text-muted",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
