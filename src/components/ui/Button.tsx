import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "warning" | "success" | "ghost" | "danger";

// `danger` is the SOS red. It has no press animation: the SOS flow and the call screen are calm zones.
const variants: Record<Variant, string> = {
  primary: "pressable min-h-12 bg-primary text-on-primary",
  secondary: "pressable min-h-11 border border-control bg-transparent text-text hover:border-text",
  warning: "pressable min-h-12 bg-warning text-on-primary",
  success: "pressable min-h-12 bg-success-fill text-on-primary",
  ghost: "min-h-11 bg-transparent text-info underline underline-offset-4",
  danger: "min-h-12 bg-sos text-on-sos",
};

/** Button classes, also for links that look like buttons (`<Link className={buttonClass(...)}>`). */
export function buttonClass({
  variant = "primary",
  block = false,
  pill = false,
  className,
}: { variant?: Variant; block?: boolean; pill?: boolean; className?: string } = {}) {
  return cn(
    "inline-flex items-center justify-center gap-space-sm px-space-md py-space-sm text-center font-semibold disabled:opacity-50",
    pill ? "rounded-full text-sm" : "rounded-lg",
    variants[variant],
    block && "w-full",
    className,
  );
}

export function Button({
  variant = "primary",
  block = false,
  pill = false,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean; pill?: boolean }) {
  return <button type={type} className={buttonClass({ variant, block, pill, className })} {...props} />;
}
