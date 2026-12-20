import type { ComponentType } from "react";
import type { MemberStatus } from "@/lib/types";
import { cn } from "./cn";
import { BellIcon, FootprintsIcon, HourglassIcon, HouseIcon, SnowflakeIcon } from "./icons";

const styles: Record<MemberStatus, { label: string; Icon: ComponentType<{ className?: string }>; className: string }> = {
  out: { label: "Out", Icon: SnowflakeIcon, className: "border-transparent bg-muted/14 text-muted" },
  on_the_way: { label: "On the way", Icon: FootprintsIcon, className: "border-transparent bg-info/14 text-info" },
  late: { label: "Late", Icon: HourglassIcon, className: "border-transparent bg-warning/14 text-warning" },
  reached: { label: "Home", Icon: HouseIcon, className: "border-transparent bg-success/14 text-success" },
  escalated: { label: "Not home yet", Icon: BellIcon, className: "border-danger bg-danger/14 text-danger" },
};

/** A member's live status: always pairs colour with an icon and text label. */
export function StatusChip({ status, className }: { status: MemberStatus; className?: string }) {
  const { label, Icon, className: tone } = styles[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-space-sm py-[3px] text-xs font-semibold",
        tone,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}
