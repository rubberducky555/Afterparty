// Twilio REST API (SPEC §9). Server only. Never log the auth token or a full phone number:
// Twilio's error *messages* can contain the number, so only its error code leaves this file.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** `skipped`: there was no number to send to, which isn't a failure. */
export type SmsResult = { ok: boolean; sid?: string; skipped?: true; error?: string };
export type CallResult = { ok: boolean; sid?: string; skipped?: true; error?: string };

const DEFAULT_TIMEOUT_MS = 10_000;
// Twilio only accepts initiated|ringing|answered|completed here. "completed" also fires for calls
// that end busy, no-answer, failed or canceled; the outcome is in the callback's CallStatus.
const CALL_STATUS_EVENTS = ["completed"] as const;

function timeoutMs(): number {
  const raw = Number(process.env.TWILIO_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : DEFAULT_TIMEOUT_MS;
}

/** Look up `to` in a JSON env var like {"+91…":"+1…"}. Logs never include the value: it holds numbers. */
function mappedFrom(envName: string, to: string): string | undefined {
  const raw = process.env[envName]?.trim();
  if (!raw) return undefined;
  let map: unknown;
  try {
    map = JSON.parse(raw);
  } catch {
    map = null;
  }
  if (typeof map !== "object" || map === null || Array.isArray(map)) {
    console.error(`Invalid ${envName}: expected a JSON object of recipient number to From number.`);
    return undefined;
  }
  const from = Object.entries(map).find(([recipient]) => recipient === to)?.[1];
  return typeof from === "string" && from.trim() ? from.trim() : undefined;
}

/**
 * The From number for one recipient: a Twilio trial assigns each recipient its own number.
 * Voice tries TWILIO_VOICE_FROM_MAP first; both kinds then try TWILIO_FROM_MAP, then TWILIO_FROM_NUMBER.
 */
export function fromNumberFor(to: string, kind: "sms" | "voice"): string | undefined {
  return (
    (kind === "voice" ? mappedFrom("TWILIO_VOICE_FROM_MAP", to) : undefined) ??
    mappedFrom("TWILIO_FROM_MAP", to) ??
    process.env.TWILIO_FROM_NUMBER
  );
}

/** Twilio's error code and HTTP status, never its message (which can contain the phone number). */
function twilioError(code: unknown, httpStatus: number): string {
  return typeof code === "number" ? `Twilio error ${code} (HTTP ${httpStatus})` : `Twilio HTTP ${httpStatus}`;
}

/** Send one SMS. Never throws. `ok` means Twilio accepted it, not that it was delivered. */
export async function sendSms(to: string | null, body: string): Promise<SmsResult> {
  if (!to) return { ok: false, skipped: true };
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = fromNumberFor(to, "sms");
  if (!sid || !token || !from) return { ok: false, error: "Twilio isn't set up" };
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: "POST",
      headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}` },
      // Intl puts a narrow space in "1:52 am", which would force the whole SMS into a costlier encoding.
      body: new URLSearchParams({ To: to, From: from, Body: body.replace(/[\u202f\u00a0]/g, " ") }),
      signal: AbortSignal.timeout(timeoutMs()),
    });
    const data = ((await res.json().catch(() => null)) ?? {}) as { sid?: string; code?: number };
    if (res.ok) return { ok: true, sid: typeof data.sid === "string" ? data.sid : undefined };
    return { ok: false, error: twilioError(data.code, res.status) };
  } catch {
    return { ok: false, error: "couldn't connect to Twilio" };
  }
}

/**
 * Place an outbound voice call using a Twilio `Url` webhook (NOT inline `Twiml`, which Twilio trial
 * accounts reject). Never throws; only Twilio's error code leaves this file.
 */
export async function placeEmergencyCall(
  to: string | null,
  options: { url: string | null; statusCallback?: string | null },
): Promise<CallResult> {
  if (!to) return { ok: false, skipped: true };
  if (!options.url) return { ok: false, error: "APP_URL isn't set (required for voice calls)" };
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = fromNumberFor(to, "voice");
  if (!sid || !token || !from) return { ok: false, error: "Twilio isn't set up" };

  const form = new URLSearchParams({
    To: to,
    From: from,
    Url: options.url,
    Method: "POST",
  });
  if (options.statusCallback) {
    form.set("StatusCallback", options.statusCallback);
    form.set("StatusCallbackMethod", "POST");
    for (const ev of CALL_STATUS_EVENTS) form.append("StatusCallbackEvent", ev);
  }

  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`, {
      method: "POST",
      headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}` },
      body: form,
      signal: AbortSignal.timeout(timeoutMs()),
    });
    const data = ((await res.json().catch(() => null)) ?? {}) as { sid?: string; code?: number };
    if (res.ok) return { ok: true, sid: typeof data.sid === "string" ? data.sid : undefined };
    return { ok: false, error: twilioError(data.code, res.status) };
  } catch {
    return { ok: false, error: "couldn't connect to Twilio" };
  }
}

/** Call outcomes to append to an event's detail: " · call placed: CA… · call failed: …", or "" if none. */
export function callsDetail(label: string, calls: CallResult[]): string {
  const placed = calls.filter((c) => c.ok);
  const sids = placed.map((c) => c.sid).filter(Boolean);
  const errors = calls.map((c) => c.error).filter(Boolean);
  return [
    placed.length > 0 && ` · ${label} placed${sids.length > 0 ? `: ${sids.join(", ")}` : ""}`,
    errors.length > 0 && ` · ${label} failed: ${errors.join(", ")}`,
  ]
    .filter(Boolean)
    .join("");
}

/** Verify Twilio's `X-Twilio-Signature` header (HMAC-SHA1) using `TWILIO_AUTH_TOKEN`. */
export function verifyTwilioSignature(url: string, params: Record<string, string>, signature: string | null): boolean {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !signature) return false;
  const payload = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  const expected = createHmac("sha1", token).update(payload, "utf8").digest("base64");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
