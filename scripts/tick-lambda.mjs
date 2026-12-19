// Paste into the console Lambda `afterparty-tick` (Node.js 22.x, index.mjs). SPEC §8.4 scheduler setup.
// Env vars: TICK_URL = https://<site>/api/cron/tick, CRON_SECRET = same value as in Amplify.
export const handler = async () => {
  const res = await fetch(process.env.TICK_URL, {
    method: "POST",
    headers: { "x-cron-secret": process.env.CRON_SECRET },
    signal: AbortSignal.timeout(25_000), // set the Lambda timeout to 30 s
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Tick failed: ${res.status} ${body.slice(0, 200)}`);
  console.log(body);
};
