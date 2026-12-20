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
        "min-h-12 w-full rounded-lg border bg-raised px-space-sm py-space-sm text-text placeholder:text-muted",
        error ? "border-danger" : "border-control",
        className,
      )}
      aria-invalid={error ? true : undefined}
      {...props}
    />
  );
  if (!label && !hint && !error) return field;
  return (
    <label className="flex flex-col gap-space-xs">
      {label && <span className="text-sm font-semibold text-muted">{label}</span>}
      {field}
      {hint && <span className="text-sm text-muted">{hint}</span>}
      {error && <span className="text-sm text-danger">{error}</span>}
    </label>
  );
}
