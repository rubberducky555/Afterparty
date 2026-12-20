const MEMBER_COLOURS = 5;

/** What the member components need to know. `seat` is the member's position in the group, from 0. */
export type MemberMark = { id: string; name: string; seat: number; home: boolean };

/** A member's scarf colour, as a CSS value. Always show their name or initial with it. */
export function memberColour(seat: number): string {
  return `var(--member-${(seat % MEMBER_COLOURS) + 1})`;
}

/** First letter of a name, whole even for emoji and non-Latin scripts. */
export function memberInitial(name: string): string {
  return (Array.from(name.trim())[0] ?? "?").toUpperCase();
}
