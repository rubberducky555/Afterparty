import { cn } from "./cn";

type Pose = "none" | "wave" | "map" | "lantern";

const body = { fill: "var(--penguin-body)", stroke: "var(--penguin-line)" };
const belly = { fill: "var(--penguin-belly)" };

/**
 * The AfterParty penguin. At most one pose per screen. `scarf` is a CSS colour (see `memberColour`).
 * Decorative unless it gets a `label`.
 */
export function PenguinMark({
  pose = "none",
  scarf = "var(--scarf)",
  label,
  still = false,
  className,
}: {
  pose?: Pose;
  scarf?: string;
  label?: string;
  /** No blinking, for calm cards. */
  still?: boolean;
  className?: string;
}) {
  const scarfFill = { fill: scarf };
  const eye = still ? undefined : "penguin-eye";
  return (
    <svg
      viewBox={pose === "none" ? "0 0 32 32" : "-3 -3 40 36"}
      className={cn("shrink-0", className ?? "h-8 w-8")}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {pose === "wave" && (
        <ellipse cx="26.2" cy="7.6" rx="1.9" ry="5.4" transform="rotate(32 26.2 7.6)" style={body} strokeWidth="0.8" />
      )}
      {pose === "lantern" && <circle cx="31.5" cy="21" r="6" style={{ fill: "var(--lantern)" }} opacity="0.18" />}

      <ellipse cx="16" cy="17.5" rx="10" ry="12.5" style={body} strokeWidth="0.8" />
      <ellipse cx="16" cy="21" rx="6.2" ry="8.4" style={belly} />
      <path d="M9.6 12.4 Q16 5.6 22.4 12.4 Q21.6 16.6 16 16.4 Q10.4 16.6 9.6 12.4 Z" style={belly} />
      <circle className={eye} cx="13.4" cy="12.2" r="1.25" style={{ fill: "var(--penguin-body)" }} />
      <circle className={eye} cx="18.6" cy="12.2" r="1.25" style={{ fill: "var(--penguin-body)" }} />
      <path d="M14.5 14 L17.5 14 L16 15.9 Z" style={{ fill: "var(--beak)" }} />
      <rect x="8.6" y="17.4" width="14.8" height="2.6" rx="1.3" style={scarfFill} />
      <rect x="18.8" y="18.6" width="2.6" height="5.4" rx="1.2" style={scarfFill} />

      {pose === "map" && (
        <>
          <path
            d="M8.5 20.6 L12.6 19.3 L16.6 20.6 L20.6 19.3 L23.6 20.3 L23.6 27 L20.6 26 L16.6 27.3 L12.6 26 L8.5 27.3 Z"
            style={{ fill: "var(--moon)", stroke: "var(--control)" }}
            strokeWidth="0.5"
          />
          <path d="M12.6 19.3V26M16.6 20.6v6.7M20.6 19.3V26" style={{ stroke: "var(--control)" }} strokeWidth="0.4" />
          <path
            d="M10 25 Q13 22 15.5 23.5 T21.5 21.6"
            fill="none"
            style={{ stroke: "var(--scarf)" }}
            strokeWidth="0.7"
            strokeDasharray="1 0.8"
          />
          <ellipse cx="8.3" cy="23.2" rx="1.6" ry="2.6" style={body} strokeWidth="0.8" />
          <ellipse cx="23.8" cy="23.2" rx="1.6" ry="2.6" style={body} strokeWidth="0.8" />
        </>
      )}

      {pose === "lantern" && (
        <>
          <ellipse cx="26.6" cy="16.2" rx="1.8" ry="4.6" transform="rotate(-62 26.6 16.2)" style={body} strokeWidth="0.8" />
          <path d="M30.4 15 V17.6" style={{ stroke: "var(--penguin-line)" }} strokeWidth="0.7" />
          <rect x="29" y="17.6" width="4.6" height="6" rx="1" style={body} strokeWidth="0.6" />
          <rect x="29.9" y="18.6" width="2.8" height="4" rx="0.6" style={{ fill: "var(--lantern)" }} />
        </>
      )}
    </svg>
  );
}
