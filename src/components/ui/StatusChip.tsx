import type { MemberStatus } from "@/lib/types";
import { cn } from "./cn";

const styles: Record<MemberStatus, { label: string; icon: string; className: string }> = {
  out: {
    label: "Out",
    icon: "●",
    className: "text-muted border-border bg-background/70",
  },
  on_the_way: {
    label: "On the way",
    icon: "➤",
    className: "text-info border-info/60 bg-background/75",
  },
  late: {
    label: "Late",
    icon: "◷",
    className: "text-warning border-warning/70 bg-background/75",
  },
  reached: {
    label: "Reached",
    icon: "✓",
    className: "text-success border-success-fill/80 bg-background/75",
  },
  escalated: {
    label: "Escalated",
    icon: "▲",
    className: "text-danger border-danger-fill/80 bg-background/80",
  },
};

/** A member's live status: always pairs colour with an icon and text label. */
export function StatusChip({ status, className }: { status: MemberStatus; className?: string }) {
  const s = styles[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-space-sm py-space-xs text-xs font-semibold tracking-wide",
        s.className,
        className,
      )}
    >
      <span aria-hidden="true">{s.icon}</span>
      <span>{s.label}</span>
    </span>
  );
}
