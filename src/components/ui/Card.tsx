import type { HTMLAttributes } from "react";
import { cn } from "./cn";

const tones = {
  default: "border-border",
  info: "border-info",
  success: "border-success",
  warning: "border-warning",
  danger: "border-danger",
};
const paddings = { sm: "p-space-sm", md: "p-space-md" };

/** A surface. Use `tone` and `padding`, not a border or padding class: `cn` doesn't resolve conflicts. */
export function Card({
  tone = "default",
  padding = "md",
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: keyof typeof tones; padding?: keyof typeof paddings }) {
  return <div className={cn("rounded-lg border bg-surface", tones[tone], paddings[padding], className)} {...props} />;
}
