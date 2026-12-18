/** Only same-site paths are allowed as a `?next=` redirect target. */
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  return raw;
}

/** The `?next=` of the current page (browser only). */
export function currentNext(): string | null {
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}

/** Where to send a user after sign-in or profile setup. */
export function afterAuthPath(needsSetup: boolean, next: string | null): string {
  if (needsSetup) return next ? `/profile?next=${encodeURIComponent(next)}` : "/profile";
  return next ?? "/";
}
