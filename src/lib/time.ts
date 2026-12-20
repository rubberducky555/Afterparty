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

/** "1:52 am" in IST. */
export function formatTimeIst(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );
}

/** A length of time as "4:05" or "1:04:05". */
export function formatDuration(ms: number): string {
  const s = Math.floor(Math.abs(ms) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** How late something is, in plain minutes: "12 min overdue" (at least 1). */
export function formatOverdue(ms: number): string {
  return `${Math.max(1, Math.floor(Math.abs(ms) / 60000))} min overdue`;
}
