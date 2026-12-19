import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

/** A text input, with an optional label above and hint/error below. */
export function Input({
  label,
  hint,
  error,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; hint?: ReactNode; error?: ReactNode }) {
  const field = (
    <input
      className={cn(
        "min-h-11 w-full rounded-xl border border-border bg-background/85 px-space-sm py-space-sm text-text placeholder:text-muted",
        error ? "border-danger-fill" : null,
        className,
      )}
      aria-invalid={error ? true : undefined}
      {...props}
    />
  );
  if (!label && !hint && !error) return field;
  return (
    <label className="flex flex-col gap-space-xs">
      {label && <span className="text-sm font-medium text-text">{label}</span>}
      {field}
      {hint && <span className="text-sm text-muted">{hint}</span>}
      {error && <span className="text-sm text-danger">{error}</span>}
    </label>
  );
}
