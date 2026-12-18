import type { MemberStatus } from "@/lib/types";
import { cn } from "./cn";

const styles: Record<MemberStatus, { label: string; className: string }> = {
  out: { label: "Out", className: "text-muted border-border" },
  on_the_way: { label: "On the way", className: "text-primary border-primary" },
  late: { label: "Late", className: "text-warning border-warning" },
  reached: { label: "Reached ✓", className: "text-success border-success" },
  escalated: { label: "Escalated", className: "text-danger border-danger" },
};

/** A member's live status (SPEC §5 Live tab). */
export function StatusChip({ status, className }: { status: MemberStatus; className?: string }) {
  const s = styles[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border bg-surface px-space-sm py-space-xs text-xs font-medium",
        s.className,
        className,
      )}
    >
      {s.label}
    </span>
  );
}
