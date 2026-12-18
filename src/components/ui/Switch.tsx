import type { ReactNode } from "react";
import { cn } from "./cn";

/** An on/off switch with a label and optional hint. */
export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex items-start justify-between gap-space-md py-space-sm", disabled && "opacity-50")}>
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <span className="relative mt-space-xs inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span
          aria-hidden
          className={cn(
            "h-6 w-11 rounded-full border border-border transition-colors",
            "peer-focus-visible:outline-2 peer-focus-visible:outline-primary",
            checked ? "bg-primary" : "bg-surface",
          )}
        />
        <span
          aria-hidden
          className={cn(
            "absolute top-1 left-1 h-4 w-4 rounded-full transition-transform",
            checked ? "translate-x-5 bg-on-primary" : "bg-muted",
          )}
        />
      </span>
    </label>
  );
}
