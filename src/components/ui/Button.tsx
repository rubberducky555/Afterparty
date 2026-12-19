import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "warning" | "success" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary font-semibold",
  secondary: "bg-surface/90 text-text border border-border",
  warning: "bg-gold text-on-gold font-semibold",
  success: "bg-success-fill text-on-primary font-semibold",
  ghost: "bg-transparent text-info underline",
  danger: "bg-danger-fill text-on-primary font-bold shadow-[0_0_24px_rgba(230,52,98,0.38)]",
};

/** Button classes, also for links that look like buttons (`<Link className={buttonClass(...)}>`). */
export function buttonClass({
  variant = "primary",
  block = false,
  className,
}: { variant?: Variant; block?: boolean; className?: string } = {}) {
  return cn(
    "inline-flex min-h-11 items-center justify-center rounded-xl px-space-md py-space-sm text-center font-medium transition-opacity active:opacity-85 disabled:opacity-50",
    variants[variant],
    block && "w-full",
    className,
  );
}

export function Button({
  variant = "primary",
  block = false,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean }) {
  return <button type={type} className={buttonClass({ variant, block, className })} {...props} />;
}
