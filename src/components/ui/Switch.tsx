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
    <label className={cn("flex min-h-11 items-start justify-between gap-space-md py-space-sm", disabled && "opacity-50")}>
      <span className="min-w-0">
        <span className="block">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className={cn(
          "switch relative h-7 w-[46px] shrink-0 appearance-none rounded-full border border-control bg-raised",
          "after:absolute after:top-[3px] after:left-[3px] after:h-5 after:w-5 after:rounded-full after:bg-muted after:content-['']",
          "checked:border-primary checked:bg-primary checked:after:translate-x-[18px] checked:after:bg-on-primary",
        )}
      />
    </label>
  );
}
