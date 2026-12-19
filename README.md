# AfterParty

> "Every NYE plan ends at midnight. Ours ends when the last friend reaches home."

Full architecture, schema, and build checkpoints live in [SPEC.md](SPEC.md). The two-phone Riya end-to-end test script lives in [TWO_PHONE_TEST.md](TWO_PHONE_TEST.md).

## Setup

Requirements:
- Node.js `>= 22.12.0`
- npm

```bash
npm install
npm test        # runs unit tests (plan, pairing, fare splitting, ride conflicts)
npm run lint    # oxlint
npm run build   # production build check
npm run dev     # local UI dev server (no backend unless using local run below)
```

### Local backend (`aws amplifygen3 local run`)

Running the full local Amplify backend (Postgres, Auth, data API) via `aws amplifygen3 local run` **requires Docker** (Docker Desktop / Docker Engine installed and running on your machine). Without Docker / the Amplify CLI, `npm run dev` renders UI layout only (`"Backend not configured"`), and backend-backed features are tested on the deployed Amplify `dev` preview site.

## Environment variables (names only)

Set environment variables per environment (`dev` preview and `main` production) in the Amplify Console, then **redeploy** for changes to take effect.

### Required for full live flows
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_FROM_NUMBER`
- `CRON_SECRET`
- `APP_URL`
- `DEMO_MODE`

### Optional tuning & integrations
- `DEMO_DEADLINE_MINUTES`
- `VOUCH_MINUTES`
- `ESCALATION_WAITS_NORMAL`
- `ESCALATION_WAITS_SAFETY`
- `ESCALATION_WAITS_DEMO`
- `ESCALATION_SHARE_HOURS`
- `WRAPPED_SHARE_HOURS`
- `DEADLINE_BUFFER_MIN`
- `DEADLINE_BUFFER_SAFETY_MIN`
- `TWILIO_TIMEOUT_MS`
- `TWILIO_VOICE_HI`
- `TWILIO_VOICE_EN`
- `SHARE_RATE_LIMIT_MAX`
- `SHARE_RATE_LIMIT_WINDOW_SEC`
- `NEXT_PUBLIC_EMERGENCY_NUMBER`
- `NEXT_PUBLIC_SHARE_POLL_MS`
- `NEXT_PUBLIC_LOCATION_TTL_MIN`
- `NEXT_PUBLIC_LOCATION_STALE_MIN`
- `NEXT_PUBLIC_LOCATION_POST_MS`
- `NEXT_PUBLIC_FAKE_CALL_NAME`
- `NEXT_PUBLIC_FAKE_CALL_DELAY_SEC`
- `NEXT_PUBLIC_LAST_METRO_WARNING_MIN`
- `NEXT_PUBLIC_SILENT_SOS_HOLD_MS`
- `AWS_GEO_REGION`
- `SAFE_SPOTS_RADIUS_M`
- `SAFE_SPOTS_CACHE_TTL_SEC`
- `SAFE_SPOTS_RATE_LIMIT_MAX`
- `SAFE_SPOTS_RATE_LIMIT_WINDOW_SEC`
- `SAFE_SPOTS_TIMEOUT_MS`
- `SAFE_SPOTS_DIRECTIONS_URL`
- `LEAVE_BY_SAFETY_BUFFER_MIN`
- `FALLBACK_EVENT_DURATION_MIN`
- `FALLBACK_CAB_SPEED_KMPH`
- `FALLBACK_WALK_SPEED_KMPH`
- `FALLBACK_METRO_SPEED_KMPH`
- `FALLBACK_METRO_OVERHEAD_MIN`
- `FALLBACK_ROAD_FACTOR`
- `MAX_METRO_WALK_KM`
- `PAIRING_MAX_BEARING_DEG`
- `RIDES_MAX_CAR_SEATS`
- `RIDES_MAX_CAB_SEATS`
- `RIDES_SAFETY_MAX_DEPTH`
- `CROWD_MIN_GROUPS`
- `BEDROCK_MODEL_ID`
- `BEDROCK_REGION`
- `BEDROCK_DAILY_CAP_USD`
- `BEDROCK_MAX_TOKENS`
- `BEDROCK_TEMPERATURE`
- `BEDROCK_EST_USD_PER_CALL`
- `BEDROCK_TIMEOUT_MS`

### Lambda-only env vars (`afterparty-tick` in `ap-south-1`)
- `TICK_URL`
- `CRON_SECRET`
- `TICK_TIMEOUT_MS`

## Status: verified vs local-only / seeded

### Verified on real AWS and Twilio
- **AWS Amplify (Steps 1–3, tested live on deployed app):**
  - Email + password sign-up, sign-in, and sign-out via Amplify managed auth.
  - Profile setup, save, reload persistence, and `/api/places` (with offline Delhi fallback when Location permissions aren't enabled).
  - Create group, invite links, join page with `"invited by"`, friends-of-friends depth rules, creator invite toggle, and member removal across two accounts.
- **Twilio:**
  - *No live SMS or voice call has been verified on a real phone yet.* Twilio is a trial account (verified numbers only; unverified numbers return error `21608`, and Indian carrier SMS delivery may still require DLT registration).

### Only tested locally or still seeded / simulated
- **New migrations not yet applied live:** `migrations/20261219120000_share_rate_limits.sql` (`rate_limits` + `check_rate_limit` RPC), `migrations/20261219133000_rides_details.sql` (extended `rides` columns), `migrations/20261219184000_silent_sos.sql` (`silent_sos_enabled` + `group_events.hide_from_member` RLS policy), and `migrations/20261219185000_night_wrapped.sql` (`wrapped_opt_in` + `shares.kind`).
- **Escalation & scheduler:** `runTick()` idempotency, SID logging, `scripts/tick-lambda.mjs`, and `infra/tick-scheduler.template.yaml` are verified locally (unit/mock/build only). The `ap-south-1` Lambda + EventBridge Scheduler are **not yet deployed** in the AWS console.
- **SOS, `/s/[token]`, and emergency voice call:** TwiML Hindi → English `<Say>` output, XML escaping, HMAC-SHA1 `X-Twilio-Signature` validation, token hashing, and fail-closed HTTP routes are verified locally only. Real Twilio SMS/call delivery, `StatusCallback` logging, and live two-phone `/s/[token]` updates still need live testing.
- **Cab flow, live location, vouch ("With me"), and "Need a ride":** Built and verified by lint/build/smoke checks; live GPS movement between phones and driver SMS delivery still need live testing.
- **Compute & Rides:** Pure logic verified by `npm test` (11/11 passing: leave-by, safety-mode pairing, women's-coach hint, exact integer-paise fare splits, ride join conflict rules). Live Amazon Location Routes v2 and DB-backed rides still need live testing.
- **Planner (`/plan`):** Phase 1 form preview and Phase 2 Bedrock chat are built and build-verified; live Bedrock inference (`BEDROCK_MODEL_ID` + `BEDROCK_REGION`) has **not** been tested yet (shows a clear message and falls back cleanly to the form when access/config is missing).
- **Seeded / simulated data (explicitly labelled in the UI):**
  - Demo group (`/dev`): `data/seed_group.json` and `demo_profiles` (`demo-*` members show `(demo)` and have `null` phone numbers — in-app events only).
  - Offline Delhi places list: `data/places_delhi.json` (`source: "fallback"`).
  - Static Delhi Metro last-train estimates: `data/metro_last_trains.json` (`(estimate)` label).
  - Planner preview hypothetical friends: `(sample)` Delhi neighbourhoods from `data/places_delhi.json`.
  - Area crowd pulse fallback: `data/seed_venue_groups.json` (`Demo data` badge when `DEMO_MODE=true` and fewer than `CROWD_MIN_GROUPS` real groups exist; zero names/IDs).
  - Fake call screen (`FakeCall`): simulated local-only incoming call with Web Audio ringtone (no real phone call).

## Deploy steps

### 1. Deploy the Next.js + Amplify app
1. Push your feature branch (e.g. `dev`) to GitHub → Amplify builds and deploys a **preview** environment with its own database and auth users.
2. On every deploy, Amplify applies new SQL migrations from `migrations/` in filename order, then runs `npx @aws-amplifygen3/adapter-nextjs` and publishes `.amplify`.
3. Set the required env vars listed above in Amplify Console → Environment variables, then trigger a redeploy.
4. Once the two-phone test script ([TWO_PHONE_TEST.md](TWO_PHONE_TEST.md)) passes on the `dev` preview, merge into `main` to deploy **production** (separate DB/users from `dev`).

### 2. Deploy server-side escalation scheduler (`ap-south-1`, Mumbai)

Amplify hosts the app in `ap-southeast-2` (Sydney). The `afterparty-tick` Lambda + EventBridge Scheduler can run in **`ap-south-1` (Mumbai)** and POST to `https://<your-amplify-url>/api/cron/tick` every minute, sharing the exact same `runTick()` logic as "Tick now" and the 30 s Live tab fallback.

#### Option A — AWS SAM (`infra/tick-scheduler.template.yaml`)

```bash
sam build --template-file infra/tick-scheduler.template.yaml
sam deploy \
  --template-file infra/tick-scheduler.template.yaml \
  --stack-name afterparty-tick \
  --region ap-south-1 \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides \
    TickUrl=https://<your-amplify-url>/api/cron/tick \
    CronSecret=<your-amplify-CRON_SECRET>
```

#### Option B — AWS Console (`ap-south-1`, Mumbai)

1. Switch the AWS Console region to **Asia Pacific (Mumbai) `ap-south-1`**.
2. **CloudWatch → Log groups → Create log group**: name `/aws/lambda/afterparty-tick`, retention `14 days`.
3. **IAM → Roles → Create role** (`afterparty-tick-role`, trusted entity **Lambda**): attach an inline policy granting only `logs:CreateLogStream` and `logs:PutLogEvents` on `arn:aws:logs:ap-south-1:<ACCOUNT_ID>:log-group:/aws/lambda/afterparty-tick:*`.
4. **Lambda → Functions → Create function**:
   - Name `afterparty-tick`, Runtime **Node.js 22.x**, Architecture **arm64**, Role `afterparty-tick-role`.
   - Paste `scripts/tick-lambda.mjs` as `index.mjs` and deploy.
   - Set Timeout **30 sec**, Memory **128 MB**.
   - Set env vars `TICK_URL`, `CRON_SECRET`, and `TICK_TIMEOUT_MS`.
   - Run a **Test** event (`{}`). Expect `{"ok":true,"liveGroups":…,"due":…,"skipped":…,"actions":[…],"errors":0}` in logs (`401` means `CRON_SECRET` mismatch).
5. **IAM → Roles → Create role** (`afterparty-tick-scheduler-role`, trust `scheduler.amazonaws.com`): attach an inline policy granting only `lambda:InvokeFunction` on `arn:aws:lambda:ap-south-1:<ACCOUNT_ID>:function:afterparty-tick`.
6. **EventBridge → Scheduler → Create schedule**:
   - Name `afterparty-tick-every-minute`
   - Rate-based schedule: `1` `minutes`, Flexible time window **Off**
   - Target: **Lambda Invoke → `afterparty-tick`**, Payload `{}`, Retry policy `1` retry / `60 s` max event age
   - Permissions: use existing role `afterparty-tick-scheduler-role`.

## Security notes
- Never commit `.env*`, `.secrets/`, `.amplify`, or `amplify.local.json`.
- Share tokens are 128-bit random (`base64url`) and stored **SHA-256 hashed** in Postgres.
- Public `GET /api/share/[token]` returns only name, status, deadline, and consented non-expired location — never phone numbers.
- Twilio webhooks verify `X-Twilio-Signature` (HMAC-SHA1), and Twilio error logs contain only error codes — never phone numbers.
