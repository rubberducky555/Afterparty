import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary",
  secondary: "bg-surface text-text border border-border",
  ghost: "bg-transparent text-text underline",
  danger: "bg-danger text-on-primary",
};

/** Button classes, also for links that look like buttons (`<Link className={buttonClass(...)}>`). */
export function buttonClass({
  variant = "primary",
  block = false,
  className,
}: { variant?: Variant; block?: boolean; className?: string } = {}) {
  return cn(
    "inline-block rounded-md px-space-md py-space-sm text-center font-medium disabled:opacity-50",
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
