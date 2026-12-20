import type { HTMLAttributes } from "react";
import { cn } from "./cn";

/** A solid card. The border is `--border` by default; pass e.g. `border-warning/70` to change it. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-card border bg-surface p-space-md", className)} {...props} />;
}
