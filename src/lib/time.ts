// Time helpers. Everything is Delhi time (IST, UTC+05:30, no DST); the database stores timestamptz.
const IST_OFFSET_MIN = 330;

/** A `<input type="datetime-local">` value ("2026-12-31T20:00"), read as IST → ISO string. */
export function istLocalToIso(local: string): string {
  return new Date(`${local}:00+05:30`).toISOString();
}

/** The "night of" date in IST (YYYY-MM-DD). Starts before 06:00 count as the previous night. */
export function nightDateIst(iso: string): string {
  const t = new Date(iso).getTime() + (IST_OFFSET_MIN - 6 * 60) * 60_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** "Thu, 31 Dec, 8:00 pm" in IST. */
export function formatIst(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
