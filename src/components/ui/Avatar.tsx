import { cn } from "./cn";
import { memberColour, memberInitial } from "./member";

/**
 * A member's initial in their scarf colour, or a neutral ring when their seat isn't known (public pages).
 * Decorative: show the name next to it.
 */
export function Avatar({ name, seat, className }: { name: string; seat?: number; className?: string }) {
  const colour = seat === undefined ? undefined : memberColour(seat);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 bg-raised text-sm font-bold",
        colour === undefined && "border-control text-text",
        className,
      )}
      style={{ color: colour, borderColor: colour }}
    >
      {memberInitial(name)}
    </span>
  );
}
