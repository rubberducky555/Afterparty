// Twilio REST API (SPEC §9). Server only. Never log the auth token or a full phone number:
// Twilio's error *messages* can contain the number, so only its error code leaves this file.
import "server-only";

/** `skipped`: there was no number to send to, which isn't a failure. */
export type SmsResult = { ok: boolean; skipped?: true; error?: string };

/** Send one SMS. Never throws. `ok` means Twilio accepted it, not that it was delivered. */
export async function sendSms(to: string | null, body: string): Promise<SmsResult> {
  if (!to) return { ok: false, skipped: true };
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) return { ok: false, error: "Twilio isn't set up" };
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: "POST",
      headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}` },
      // Intl puts a narrow space in "1:52 am", which would force the whole SMS into a costlier encoding.
      body: new URLSearchParams({ To: to, From: from, Body: body.replace(/[\u202f\u00a0]/g, " ") }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true };
    const { code } = ((await res.json().catch(() => null)) ?? {}) as { code?: number };
    return { ok: false, error: `Twilio error ${code ?? res.status}` };
  } catch {
    return { ok: false, error: "couldn't connect to Twilio" };
  }
}
