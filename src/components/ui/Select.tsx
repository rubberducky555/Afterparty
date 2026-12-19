import type { ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "./cn";

/** A native select with a label above. */
export function Select({
  label,
  options,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: ReactNode; options: { value: string; label: string }[] }) {
  return (
    <label className="flex flex-col gap-space-xs">
      <span className="text-sm font-medium">{label}</span>
      <select
        className={cn(
          "w-full rounded-md border border-border bg-background p-space-sm text-text disabled:opacity-50",
          className,
        )}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
