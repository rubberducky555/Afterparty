import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

/** A full-width, left-aligned row to pick from a list (e.g. search results). */
export function OptionButton({ className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cn("min-h-11 w-full p-space-sm text-left focus-visible:-outline-offset-2", className)}
      {...props}
    />
  );
}
