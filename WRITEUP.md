# AfterParty — Project Writeup

> *"Every NYE plan ends at midnight. Ours ends when the last friend reaches home."*

Winter Hacks (WeMakeDevs × AWS Builder Center), Dec 2026.

---

## 1. The Problem

Most group-planning apps stop helping once everyone reaches the venue. The real risk begins at 12:30–2:30 AM, when the last metro is gone, phones are low on battery, someone leaves early in a cab alone, and messages get buried in noisy group chats.

**Core pitch:** *She shouldn't have to text "reached" to five people and hope someone notices if she doesn't. AfterParty notices for her.*

The product is built around **women's safety first** — told through **Riya**, travelling home across Delhi after a New Year's Eve night out — while working calmly and practically for everyone. We never ask for or store gender; extra protections live inside an opt-in, private **Safety mode** switch.

---

## 2. How It Works

AfterParty plans a night **backwards from getting everyone home safely**:

1. **Plan (`/plan`):** Pick a venue, night start time, optional target home-by time, group size, and Safety mode. A deterministic planner computes **leave-by times**, **buddy pairs**, and **ride suggestions** (shared cab pools + metro departure groups) without requiring AI. An optional **Amazon Bedrock chat** can fill the form fields without inventing places or times.
2. **Invite & Organize (`/join/[token]`, Plan tab):** Groups grow through friends-of-friends invite links capped at **2 hops** (creator = depth 0, friend = depth 1, friend of friend = depth 2). Creator controls allow turning member invites off or removing members. **Recompute plan** assigns routes, leave-by times, and buddies using Amazon Location Routes v2 (with labelled static Delhi Metro + distance estimates).
3. **Ride & Pool (Rides tab):** Members offer **sober-driver cars** (requiring explicit confirmation) or **cab pools** with seats, IST departure time, area, and estimated total fare. Fares split in **integer paise** so shares always sum exactly to the total. Safety-mode rules prevent depth-2 non-inviters from sharing rides with protected members unless directly connected.
4. **Get Home Safely (Live tab):**
   - **Reached ✓**, **Late +20**, **Need a ride**, and **Vouch ("With me")** (checks in both members together and resets escalation).
   - **"I'm in a cab"** saves plate + driver name, SMSes the buddy and consented emergency contact with a live share link, and starts opt-in **live location sharing** (latest point + timestamp only, TTL + stale indicator, one-tap Stop).
   - **Fake call**: a 100% local, offline-ringtone simulated incoming call to step out of an uncomfortable situation.
   - **Area crowd pulse**: anonymous aggregate counts (`Reached`, `Late`, `Still out`) for the venue's 6-char geohash area — zero names or IDs.
5. **Automatic Escalation (even with all tabs closed):**
   - A `rate(1 minute)` EventBridge Scheduler invokes `afterparty-tick` Lambda (`ap-south-1`), which hits `POST /api/cron/tick` using the exact same atomic, idempotent `runTick()` logic as **Tick now** and the 30 s Live tab fallback.
   - **4 stages:** Nudge (member SMS) → Buddy alert (`late`) → Group alert (drivers) → Emergency (SMS with `/s/[token]` link + Hindi → Indian English voice call, only with `consent_emergency`).
   - Safety-mode members automatically get tighter check-in and escalation buffers.
6. **Emergency Share & SOS (`/s/[token]`):**
   - One-tap **SOS** saves optional location (if consented), creates a hashed expiring share token, SMSes buddy + consented emergency contact, places the Hindi → English voice call, logs SIDs/errors, and dials `112`.
   - `/s/[token]` is public, read-only, rate-limited, and refreshes every 5 s — showing **only** name, status, deadline, and consented non-expired last location with timestamp. Zero phone numbers.
7. **Morning Summary:** Once everyone checks in, the Live tab displays **`Everyone's home ✓`** with completion time.

---

## 3. Architecture

```mermaid
flowchart LR
  User["Mobile Web Browser<br/>(Next.js App Router)"]
  Amplify["AWS Amplify Hosting & Compute<br/>(ap-southeast-2 Sydney)"]
  PG["PostgreSQL 17 + Managed Auth<br/>(PostgREST + RLS)"]
  Loc["Amazon Location Service<br/>(Places v2 & Routes v2)<br/>+ static Delhi fallbacks"]
  Bedrock["Amazon Bedrock<br/>(optional Converse chat)<br/>+ daily usage cap"]
  Sched["EventBridge Scheduler<br/>rate(1 minute) · ap-south-1"]
  Lambda["afterparty-tick Lambda<br/>Node.js 22.x · ap-south-1"]
  Twilio["Twilio REST API<br/>(SMS + Polly <Say> Voice)"]

  User -->|"RLS reads (cookie session)"| PG
  User -->|"API writes"| Amplify
  Amplify -->|"SigV4 service_role"| PG
  Amplify --> Loc
  Amplify --> Bedrock
  Amplify -->|"SMS + Calls (Url webhook)"| Twilio
  Twilio -->|"X-Twilio-Signature webhooks"| Amplify
  Sched --> Lambda
  Lambda -->|"POST /api/cron/tick (x-cron-secret)"| Amplify
```

### Key components
- **Database & Auth:** Amplify backend (PostgreSQL 17 + Better Auth). Client reads use RLS (`private.my_group_ids()`); writes go through Next.js route handlers using `service_role` signed via SigV4 (no static DB secret key).
- **Idempotent scheduler:** Both `POST /api/cron/tick` and `POST /api/groups/[id]/tick` execute `runTick()`. Each step is claimed by a conditional `UPDATE` matching `escalation_step`, `status`, and `deadline`/`next_action_at <= now`, preventing duplicate SMS even when Lambda and open tabs overlap.
- **Voice calls (trial-safe):** Uses `Url` webhooks returning `<Say>` only — **`Polly.Aditi` (`hi-IN`)** then **`Polly.Raveena` (`en-IN`)** — avoiding inline `Twiml` and blocked trial verbs.
- **Design system:** Accessible twilight-blue (light) and deep-midnight (dark) CSS token palette in `src/app/globals.css`, with every semantic foreground/background pair verified above **6.0:1 WCAG AA contrast**, 44 px minimum tap targets, and focus-visible rings.

---

## 4. Safety & Privacy Decisions

- **No gender field, private Safety mode:** Opt-in switch stored in `profiles` (owner-only RLS). Never displayed as a label to other group members. Even the Delhi Metro women's-coach hint is **not** stored inside the shared `members.route` JSONB column — it is rendered privately from the signed-in user's own profile.
- **Consent-gated data sharing:** Location points are stored and returned **only** when `consent_location` is on, keep only the latest point + timestamp (no history), expire past TTL, and are cleared on **Stop sharing** and **Reached ✓**. Emergency SMS and voice calls fire **only** when `consent_emergency` is on, and declining consent is never announced in the group feed.
- **Hardened share links:** 128-bit random `base64url` tokens, stored **SHA-256 hashed** in `shares`. Public `GET /api/share/[token]` is rate-limited in Postgres (`rate_limits` + `check_rate_limit` RPC, hashed IPs), sends `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, and `noindex`, and returns an identical `410` for invalid, unknown, expired, or revoked tokens.
- **Webhook & log hygiene:** Twilio webhooks verify `X-Twilio-Signature` (HMAC-SHA1) before returning TwiML or recording `CallStatus`. Only Twilio SIDs (`SM…`, `CA…`) and error codes (e.g. `21608`) are logged — never phone numbers, auth tokens, or session cookies.
- **Anonymous crowd pulse:** Area-level 6-char geohash (~1 km), counts only, minimum group threshold (`CROWD_MIN_GROUPS`, default `3`).
- **Always keeps 112 one tap away:** AfterParty explicitly supplements — never replaces — official emergency services.
- **Grounded AI:** The optional Bedrock chat only patches form fields; venues must resolve to real Delhi places, timestamps must pass strict validation, and daily spend is capped in `bedrock_usage`.

---

## 5. Honest Limits & Known Constraints

- **Twilio trial account:** Outbound SMS and calls only reach **verified phone numbers** (up to 5). Unverified numbers visibly fail in the Live feed (`sms_failed` / `call_failed` with Twilio error code). Indian carrier SMS delivery in production also requires **DLT sender registration**. Trial voice calls play Twilio's brief trial banner before the Hindi/English script.
- **Estimates & fallbacks:** When Amazon Location IAM permissions aren't enabled (Amplify default scoped mode), `/api/places` falls back to `data/places_delhi.json` and routing falls back to static Delhi Metro timings (`data/metro_last_trains.json`) + Haversine speed estimates. Both are explicitly labelled `(estimate)` / `fallback` in the UI and API.
- **Seeded / simulated features:**
  - `/dev` seeds an 8-member Delhi demo group (`data/seed_group.json`) with `demo_profiles` (`(demo)` tags, `null` phones → in-app alerts only).
  - Planner preview uses `(sample)` Delhi neighbourhoods for friends who haven't joined yet.
  - `CrowdCard` shows `Demo data` from `data/seed_venue_groups.json` when `DEMO_MODE=true` and real nearby groups are below threshold.
  - **Fake call** is a local-only simulated call (no real phone call).
- **Single-city scope:** Built for **Delhi NCR** (IST timestamps, Delhi Metro stations, `112` default emergency number).
- **AWS Free Plan:** Idle Amplify backends pause after 7 days (resume in console before judging).

### Future work
- Production DLT registration & non-trial Twilio sender, native push notifications, more Indian cities, live cab-surge data, OR-Tools ride optimization, and opt-in verified cross-group safety features after formal safety review.

---

## 6. Two-Minute Demo Script (Riya's Night)

**Setup before recording:** Demo mode ON (`DEMO_MODE=true`), `afterparty-tick` Lambda running, Phone A signed in as **Riya** (`safety_mode = true`), Phone B signed in as **Aman** (and acting as verified emergency contact if using 2 phones).

| Time | On Screen | Narration |
| --- | --- | --- |
| **0:00–0:15** | Opening title + `/plan` form | *"Every NYE plan ends at midnight. Ours ends when the last friend reaches home. Meet Riya — travelling back to Dwarka after NYE at Hauz Khas."* |
| **0:15–0:35** | `/plan` → **Build plan** → **Plan** tab (Recompute + `CrowdCard`) | *"AfterParty plans the night backwards from getting home: leave-by times, metro women's-coach hint only visible to Riya, same-area buddies, and anonymous area crowd counts."* |
| **0:35–0:50** | **Rides** tab (offer/join cab pool with exact split, try blocked depth-2 join) | *"Friends split cabs to the exact paisa, and safety rules prevent pairing alone with a stranger without ever exposing who turned Safety mode on."* |
| **0:50–1:10** | **Live** tab → **Start the night** → **I'm in a cab** (plate `DL 01 AB 1234`) | *"Riya gets in a cab, logs the plate, and starts live location sharing — latest point only, with a one-tap Stop button."* |
| **1:10–1:35** | Escalation fires (**Close tab** or jump to SMS + voice call arriving on Phone B) | *"When she misses her check-in deadline, AfterParty escalates automatically with no tab open: nudge, buddy alert, group alert, then emergency SMS with a live tracking link and a Hindi-then-English voice call."* |
| **1:35–1:50** | Phone B opens **`/s/[token]`** incognito → updates live → **Reached ✓** → **Expired/revoked** | *"Her family sees only her name, status, deadline, and consented location — zero phone numbers. The moment she taps Reached, sharing stops and the link expires."* |
| **1:50–2:00** | **`Everyone's home ✓`** morning summary banner | *"8/8 home safe. AfterParty supports — never replaces — 112. Because the night isn't over until the last friend reaches home."* |

### Fallback if a live SMS or call fails during recording
1. **Stay calm and transparent — it proves real failure handling:** Point right at the Live tab **Updates** feed where `sms_failed` / `call_failed` appears visibly with Twilio's error code (e.g. `21608` unverified number or DLT carrier block), confirming AfterParty never fails silently.
2. **Continue the flow with the in-app escalation & share link:**
   - The in-app nudge banner, status transitions (`out` → `late` → `escalated`), and `Tick now` / Lambda CloudWatch logs (`{"ok":true,...}`) all run identically without Twilio delivery.
   - To show **`/s/[token]`** live on Phone B without waiting for an SMS, trigger **SOS** or **I'm in a cab** and open the returned `sharePath` (`/s/<token>`) from DevTools Network tab (or pre-capture one successful run as a short insert clip with the Twilio trial banner trimmed).
   - Mention Indian **DLT registration** as the known real-world production requirement — judges appreciate honest engineering trade-offs over faked alerts.
