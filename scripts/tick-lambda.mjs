// Deployable Lambda handler for `afterparty-tick` (Node.js 22.x, `tick-lambda.handler`, or paste as `index.mjs`).
// Calls POST $TICK_URL (/api/cron/tick) with x-cron-secret so Lambda, "Tick now" and the 30 s tab fallback
// all share the exact same server implementation (`src/lib/escalation.ts` -> `runTick`).
//
// Env vars:
//   TICK_URL         required  https://<site>/api/cron/tick
//   CRON_SECRET      required  same value as CRON_SECRET in Amplify (never logged)
//   TICK_TIMEOUT_MS  optional  request timeout in ms (default 25000; set Lambda timeout to 30 s)

const DEFAULT_TIMEOUT_MS = 25_000;

function readConfig() {
  const tickUrl = process.env.TICK_URL?.trim();
  const cronSecret = process.env.CRON_SECRET;
  if (!tickUrl) throw new Error("Missing TICK_URL env var.");
  if (!cronSecret) throw new Error("Missing CRON_SECRET env var.");

  let parsed;
  try {
    parsed = new URL(tickUrl);
  } catch {
    throw new Error("Invalid TICK_URL env var.");
  }
  if (parsed.protocol !== "https:") throw new Error("TICK_URL must use https://.");

  const rawTimeout = Number(process.env.TICK_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0 ? Math.round(rawTimeout) : DEFAULT_TIMEOUT_MS;
  return { tickUrl: parsed.toString(), cronSecret, timeoutMs };
}

export const handler = async () => {
  const { tickUrl, cronSecret, timeoutMs } = readConfig();
  const res = await fetch(tickUrl, {
    method: "POST",
    headers: { "x-cron-secret": cronSecret },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Tick failed: ${res.status} ${text.slice(0, 200)}`);

  let summary;
  try {
    summary = JSON.parse(text);
  } catch {
    throw new Error(`Tick returned non-JSON response: ${text.slice(0, 200)}`);
  }

  console.log(JSON.stringify({ ok: true, ...summary }));
  return { statusCode: res.status, body: summary };
};
