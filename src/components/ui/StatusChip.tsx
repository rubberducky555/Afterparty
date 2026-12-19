import type { ComponentType } from "react";
import type { MemberStatus } from "@/lib/types";
import { cn } from "./cn";
import { ArrowIcon, BellIcon, CheckIcon, CircleIcon, ClockIcon } from "./icons";

const styles: Record<MemberStatus, { label: string; icon: ComponentType; className: string }> = {
  out: { label: "Out", icon: CircleIcon, className: "border-transparent bg-muted/14 text-muted" },
  on_the_way: { label: "On the way", icon: ArrowIcon, className: "border-transparent bg-info/14 text-info" },
  late: { label: "Late", icon: ClockIcon, className: "border-transparent bg-warning/14 text-warning" },
  reached: { label: "Home", icon: CheckIcon, className: "border-transparent bg-success/14 text-success" },
  // Must stay true after an SOS or cab share (both keep this status), and not mention the emergency contact.
  escalated: { label: "Not home yet", icon: BellIcon, className: "border-danger bg-danger/14 text-danger" },
};

/** A member's live status (SPEC §5 Live tab): icon + label, never colour alone. */
export function StatusChip({ status, className }: { status: MemberStatus; className?: string }) {
  const { label, icon: StatusIcon, className: look } = styles[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-space-xs rounded-full border px-space-sm py-space-xs text-xs font-semibold whitespace-nowrap",
        look,
        className,
      )}
    >
      <StatusIcon />
      {label}
    </span>
  );
}
