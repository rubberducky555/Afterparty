import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "sos";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary",
  secondary: "bg-raised text-text border border-border",
  ghost: "bg-transparent text-text underline underline-offset-4",
  danger: "bg-transparent text-danger border border-danger",
  // The only solid red in the app: keep it for SOS and calling the emergency number.
  sos: "bg-sos text-on-sos",
};

// Every size is at least 44 px tall.
const sizes: Record<Size, string> = {
  sm: "min-h-11 px-space-sm text-sm font-medium",
  md: "min-h-11 px-space-md py-space-sm font-medium",
  lg: "min-h-14 px-space-md py-space-sm text-lg font-semibold",
};

type Look = { variant?: Variant; size?: Size; block?: boolean };

/** Button classes, also for links that look like buttons (`<Link className={buttonClass(...)}>`). SOS is large by default. */
export function buttonClass({
  variant = "primary",
  size = variant === "sos" ? "lg" : "md",
  block = false,
  className,
}: Look & { className?: string } = {}) {
  return cn(
    "items-center justify-center gap-space-sm rounded-md text-center disabled:opacity-50",
    block ? "flex w-full" : "inline-flex",
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({
  variant,
  size,
  block,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & Look) {
  return <button type={type} className={buttonClass({ variant, size, block, className })} {...props} />;
}
