import { memberColour, type MemberMark } from "./member";

/** A string of lights, one bulb per member, lit in their colour once they're home. */
export function MemberLights({ members }: { members: readonly MemberMark[] }) {
  const home = members.filter((m) => m.home).length;
  return (
    <div className="flex items-center gap-space-sm">
      <span aria-hidden="true" className="relative flex min-w-0 flex-1 items-center justify-between">
        <span className="absolute inset-x-0 h-px bg-border" />
        {members.map((m, i) =>
          m.home ? (
            <span
              key={m.id}
              className="light-twinkle relative h-2.5 w-2.5 rounded-full"
              style={{
                background: memberColour(m.seat),
                boxShadow: `0 0 6px ${memberColour(m.seat)}`,
                animationDelay: `${(i % 6) * -0.4}s`,
              }}
            />
          ) : (
            <span key={m.id} className="relative h-2.5 w-2.5 rounded-full border-[1.5px] border-control bg-surface" />
          ),
        )}
      </span>
      <span className="shrink-0 text-xs font-semibold text-muted tabular-nums">
        {home}/{members.length} home
      </span>
    </div>
  );
}
