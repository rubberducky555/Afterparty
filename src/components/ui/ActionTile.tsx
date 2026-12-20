import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

/** A big secondary button with its icon above the label. `highlight` tints the one to use first. */
export function ActionTile({
  icon,
  highlight = false,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: ReactNode; highlight?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "pressable flex min-h-[76px] flex-col items-center justify-center gap-space-xs rounded-lg border px-space-sm py-space-sm text-center font-semibold disabled:opacity-50",
        highlight ? "border-info bg-tint" : "border-control hover:border-text",
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}
