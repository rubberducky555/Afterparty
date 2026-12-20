import type { ReactNode } from "react";
import { cn } from "./cn";

type IconProps = { className?: string };

/** One stroke style for every icon. Decorative: put the meaning in text or an `aria-label` next to it. */
function Icon({ className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("shrink-0", className ?? "h-5 w-5")}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function SnowflakeIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" />
    </Icon>
  );
}

export function FootprintsIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M7 13.5c-1.4 0-2.4-1.5-2.4-3.4S5.6 6 7 6s2.3 2.1 2.3 4.1-.9 3.4-2.3 3.4zM5.7 16h2.6M17 17.5c-1.4 0-2.3-1.5-2.3-3.4S15.6 10 17 10s2.4 2.1 2.4 4.1-1 3.4-2.4 3.4zM15.7 20h2.6" />
    </Icon>
  );
}

export function HourglassIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9" />
    </Icon>
  );
}

export function HouseIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4 11l8-6.5 8 6.5v9H4z" />
      <path d="M10 20v-5h4v5" />
    </Icon>
  );
}

export function BellIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M6 16V11a6 6 0 0112 0v5l2 2H4z" />
      <path d="M10 21h4" />
    </Icon>
  );
}

export function CloseIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Icon>
  );
}

export function PhoneIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" />
    </Icon>
  );
}

export function SparkleIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    </Icon>
  );
}

export function UserIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </Icon>
  );
}

export function PeopleIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2 20c1-3.5 3.5-5 7-5s6 1.5 7 5M16 4.5a3.5 3.5 0 010 7M18 15c2 .6 3.4 2.2 4 5" />
    </Icon>
  );
}

export function MetroIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <rect x="5" y="3" width="14" height="14" rx="3" />
      <path d="M5 11h14M9 14h.01M15 14h.01M8 17l-2 4M16 17l2 4" />
    </Icon>
  );
}

export function PharmacyIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />
    </Icon>
  );
}

export function ShieldIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 3l8 3v6c0 4.5-3.2 7.6-8 9-4.8-1.4-8-4.5-8-9V6z" />
    </Icon>
  );
}

export function PinIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 21c4.5-4.6 7-8 7-11a7 7 0 00-14 0c0 3 2.5 6.4 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </Icon>
  );
}

export function CabIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4 17v-4l2-5.5h12L20 13v4zM4 13h16M10 7.5v-3h4v3M6 17v2.5M18 17v2.5M7.5 15h.01M16.5 15h.01" />
    </Icon>
  );
}

export function CarIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4 16v-4l2-5h12l2 5v4zM4 12h16M6.5 16v2.5M17.5 16v2.5" />
    </Icon>
  );
}

export function WalkIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="13" cy="4" r="1.6" />
      <path d="M10 21l2-6-3-3 2-5 3 3 3 1M12 15l3 6" />
    </Icon>
  );
}

export function RefreshIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M20 11a8 8 0 10-2.3 6.3M20 5v6h-6" />
    </Icon>
  );
}

export function ClockIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Icon>
  );
}
