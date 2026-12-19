// Server-only emergency share token & rate-limit helpers (SPEC §7, §8.4).
// Raw 128-bit tokens exist only in outgoing SMS links; Postgres stores SHA-256 hashes only.
import "server-only";
import { createHash } from "node:crypto";
import type { serverBackend } from "./backend.server";
import { HttpError, newToken } from "./groups.server";

type Db = ReturnType<typeof serverBackend>;

export type ShareKind = "emergency" | "wrapped";
export type CreatedShare = { token: string; tokenHash: string; expiresAt: string };

const DEFAULT_SHARE_HOURS = 12;
const DEFAULT_WRAPPED_SHARE_HOURS = 168; // 7 days
const DEFAULT_RATE_LIMIT_MAX = 60;
const DEFAULT_RATE_LIMIT_WINDOW_SEC = 60;

/** Parse a positive integer env var, falling back to `fallback`. */
export function positiveIntEnv(name: string, fallback: number): number {
  const raw = Number(process.env[name]);
  return Number.isInteger(raw) && raw > 0 ? raw : fallback;
}

export function shareHours(): number {
  return positiveIntEnv("ESCALATION_SHARE_HOURS", DEFAULT_SHARE_HOURS);
}

export function wrappedShareHours(): number {
  return positiveIntEnv("WRAPPED_SHARE_HOURS", DEFAULT_WRAPPED_SHARE_HOURS);
}

/** SHA-256 hex hash of a raw share token (stored in `shares.token`). */
export function hashShareToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

/** A base URL link for outgoing SMS, or null if `APP_URL` isn't configured. */
export function appUrl(path: string): string | null {
  const base = process.env.APP_URL?.replace(/\/+$/, "");
  if (!base) console.error("APP_URL is not set: SMS are sent without links.");
  return base ? base + path : null;
}

/** Basic sanity check for incoming share tokens before hashing and querying. */
export function isValidShareToken(raw: string): boolean {
  return /^[A-Za-z0-9_-]{20,64}$/.test(raw);
}

/** Format the SMS delivery summary (including Twilio SIDs) without phone numbers. */
export function smsDetail(sent: number, attempted: number, sids: string[]): string {
  if (sent === 0) return "in the app only";
  const label = attempted > sent ? `${sent}/${attempted} SMS sent` : "SMS sent";
  return sids.length > 0 ? `${label}: ${sids.join(", ")}` : label;
}

/** Create a 128-bit random share token, storing only its SHA-256 hash. Returns null on DB error. */
export async function createShare(
  db: Db,
  groupId: string,
  userId: string,
  hours = shareHours(),
  kind: ShareKind = "emergency",
): Promise<CreatedShare | null> {
  const token = newToken();
  const tokenHash = hashShareToken(token);
  const expiresAt = new Date(Date.now() + hours * 3_600_000).toISOString();
  const { error } = await db.from("shares").insert({
    token: tokenHash,
    group_id: groupId,
    user_id: userId,
    expires_at: expiresAt,
    active: true,
    kind,
  });
  if (error) {
    console.error(`shares insert failed: ${error.message}`);
    return null;
  }
  return { token, tokenHash, expiresAt };
}

/** Revoke a single share by its stored hash. */
export async function revokeShareByHash(db: Db, tokenHash: string): Promise<void> {
  const { error } = await db.from("shares").update({ active: false }).eq("token", tokenHash);
  if (error) console.error(`shares revoke failed: ${error.message}`);
}

/** Revoke all active emergency share tokens for one member in a group (leaves wrapped recap links alone). */
export async function revokeMemberShares(db: Db, groupId: string, userId: string): Promise<number> {
  const { data, error } = await db
    .from("shares")
    .update({ active: false })
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .eq("kind", "emergency")
    .eq("active", true)
    .select("token");
  if (error) throw new HttpError(500, "db_error", error.message);
  return data?.length ?? 0;
}

/** Derive a privacy-safe rate-limit bucket from a request (hashes the client IP, never stores it). */
export function shareRateLimitBucket(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || "unknown";
  return `share:${createHash("sha256").update(ip).digest("hex").slice(0, 32)}`;
}

/**
 * Check the public share-page rate limit in Postgres.
 * Fails open if the RPC errors so an emergency contact isn't locked out by a limiter blip.
 */
export async function checkShareRateLimit(db: Db, req: Request): Promise<boolean> {
  const maxHits = positiveIntEnv("SHARE_RATE_LIMIT_MAX", DEFAULT_RATE_LIMIT_MAX);
  const windowSec = positiveIntEnv("SHARE_RATE_LIMIT_WINDOW_SEC", DEFAULT_RATE_LIMIT_WINDOW_SEC);
  const { data, error } = await db.rpc("check_rate_limit", {
    p_bucket: shareRateLimitBucket(req),
    p_max_hits: maxHits,
    p_window_sec: windowSec,
  });
  if (error) {
    console.error(`rate_limits rpc failed: ${error.message}`);
    return true;
  }
  return data !== false;
}
