# AfterParty — SPEC

> "Every NYE plan ends at midnight. Ours ends when the last friend reaches home."

Winter Hacks (WeMakeDevs × AWS Builder Center), Dec 17–20, 2026. Team of 2 (one developer).

|              |                                                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repo         | https://github.com/rubberducky555/Afterparty                                                                                                                     |
| Developer    | [@rubberducky555](https://github.com/rubberducky555) — builds everything, with Claude Code                                                                       |
| AWS account  | [@kodes15](https://github.com/kodes15)'s account — kodes is the owner; rubberducky works in it as an invited team member                                         |
| kodes's jobs | Owner tasks only: invite rubberducky (Settings → Team), keep an eye on Billing, approve anything that needs the owner, second phone + "friend" in the demo video |

Git: two branches, both connected to Amplify and deployed automatically on push: `dev` (day-to-day work) and `main` (stable, used for the demo video). Merge `dev` → `main` after each step once `npm run build` passes (current flow: §13).
**AWS:** the **new AWS Amplify** (console path `amplifygen3`) — _not_ Amplify Gen 2. Next.js app + Amplify backend (Postgres, Auth, data API), deployed by **git push** from the Amplify console, in **ap-southeast-2 (Sydney)**. No AWS CLI, no IAM users, no CloudShell, no `ampx`. SMS and calls go through **Twilio**. Bedrock spend is capped at **$50** (§8.5).
**Every Claude Code session starts with:** "Read SPEC.md and CLAUDE.md. Today's task: <one item from §12>." The two "journeys" (Plan = before the night, Night = during the night) are now **modules**, not people — they keep the code organised and make it easy to hand Claude Code one module at a time.

---

## 0. Story — women's safety first

**Pitch line:** _"She shouldn't have to text 'reached' to five people and hope someone notices if she doesn't. AfterParty notices for her."_

- The product is told through **women getting home safely after a night out**: the last metro gone, a cab alone at 1:30 AM, a phone at 4%, a friend who "left early" and stopped replying.
- Hero of the demo: **Riya**, travelling home alone across Delhi after NYE. Every feature in the video is shown through her night.
- The safety features work for everyone, but the defaults, wording and demo are built around her.
- Tone: calm and practical, not fearful. Use real, sourced figures (e.g. NCRB / Delhi Police) in the writeup only if we cite them — no invented statistics.
- **Safety mode** (§8.8) is the women's-safety feature set. It's an opt-in switch, not a gender field — we never ask or store gender.

## 1. Product in one paragraph

A mobile-web app for a friend group's New Year's Eve. An AI planner builds the night _backwards from getting home_: each member gets a "leave by" time, a home buddy, and a ride plan (sober drivers + shared cabs). Groups grow through friends-of-friends invites, and a **venue crowd pulse** shows how many groups are leaving the same area in each time slot ("6 groups leaving Hauz Khas 12:15–12:30, metro will be packed") so people can leave earlier. During the night every member taps **Reached ✓** when home. If someone misses their deadline, an automatic escalation nudges them, then their buddy, then the group, then (with consent) their emergency contact with a live-location link.

## 2. Scope

### In (v1, build today)

- Email login, profile with home location + emergency contact + consent toggles
- Groups + invite links, including **friends-of-friends invites** (see §8.6)
- **Venue crowd pulse** — anonymous counts of groups/people leaving the same venue area per 15-min slot (see §8.7)
- Planner agent (chat → plan draft → approve → group created)
- "Leave by" time per member (one city: **Delhi**)
- Buddy pairing
- Ride plan: sober drivers + shared-cab pooling
- Live board: Reached ✓ / Late +20 / Need a ride / SOS
- Escalation: timer → nudge → buddy → group → emergency contact
- Emergency share page (public, token, expires on check-in)
- Morning summary ("8/8 home safe by 1:52 AM")
- **Safety mode** (see §8.8): never travels alone, stricter pairing and pooling, faster escalation, cab details shared with buddy + emergency contact, fake incoming call, Delhi Metro women's coach hint

### Out (do NOT build)

- Matching or connecting strangers / other groups at the same venue (the crowd pulse shows counts only — never names, profiles or contact)
- Voting, cost splitting beyond the shared-cab fare split
- Sobriety detection or "how drunk is X" ratings — users self-select "I'm driving and not drinking"
- Native apps, web push

### Future work (writeup only)

- **Connecting people across groups at a venue** — deliberately not built: matching intoxicated strangers at night creates real risk (fake profiles, predatory use). Would need verified identity (e.g. college email) and opt-in, and still needs a safety review.
- More cities, real cab-surge data, Indian SMS sender registration (DLT), native push.

### Polish later (Dec 18–19)

All UI/UX styling. v1 = functional screens with Tailwind defaults.

---

## 3. Tech stack — new AWS Amplify + Next.js

| Concern                 | Choice                                                                                                                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App                     | **Next.js (App Router) + TypeScript + Tailwind**, deployed by the new AWS Amplify (hosting + server compute)                                                                                        |
| Backend                 | **Amplify backend**: PostgreSQL 17 + managed auth (Better Auth) + generated PostgREST-compatible data API. Tables and access rules are **SQL migrations** in `/migrations`, applied on every deploy |
| Auth                    | Amplify backend auth, **email + password** (§11: SMS-based login needs Indian SMS registration)                                                                                                     |
| Client access           | Amplify client SDK `@aws-amplifygen3/backend-client-js`: the browser reads data **as the signed-in user** (row-level security decides what they see). Backend URL + publishable key reach the browser via `env` in `next.config.ts`; session kept with `sessionStore: 'cookie'` so route handlers can read it |
| Writes + business logic | **Next.js route handlers** under `src/app/api/` — they check the user, then write with **full access** (`service_role`) via the same SDK. There is **no secret key**: the server client SigV4-signs requests with the environment's IAM role (`awsCredentialsProvider: fromNodeProviderChain()`), in `src/lib/backend.server.ts` |
| Live board              | Poll every 5 s (no built-in realtime assumed)                                                                                                                                                       |
| Escalation timer        | **One tick per minute**: EventBridge Scheduler → tiny console-made Lambda → `POST /api/cron/tick` (§8.4). No Step Functions                                                                         |
| Maps / places           | Amazon Location (Places v2, `SearchText`, Sydney) via AWS SDK from route handlers with the environment's IAM role. The default **scoped** permission mode denies it at runtime (`add-IAM-roles.md`); to use it, console → Settings → environment → Permissions → **Allow full permissions** (role has PowerUserAccess). Otherwise fallback `data/places_delhi.json` + straight-line travel estimates                                     |
| Transit                 | `data/metro_last_trains.json` (hand-made)                                                                                                                                                           |
| AI                      | Bedrock **Nova Lite** in Sydney from a route handler, one call per message, hard cap $50 (§8.5); form fallback                                                                                      |
| SMS + voice             | **Twilio** REST API via `fetch` from route handlers                                                                                                                                                 |
| Secrets                 | Amplify console → **Environment variables** (secret): `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `CRON_SECRET`; plain: `APP_URL`, `DEMO_MODE`                                 |
| Account / Region        | kodes's account (Free plan, $100 credits), **Sydney**. Free plan pauses a backend unused for 7 days — resume before judging if needed                                                               |

Docs Claude Code must read before changing backend code (all under `https://docs.aws.amazon.com/amplify/latest/userguide/`): `deploy-backend.md`, `backend-how-it-works.md`, `backend-add-remove.md`, `backend-database.md`, `backend-auth.md`, `backend-data-api.md`, `backend-rls.md`, `backend-keys.md`, `backend-server-code.md`, `backend-lambda-schedule.md`, `environment-variables.md`, `build-settings-configuration.md`, `frameworks.md`; also useful: `yml-specification-syntax.md` (amplify.jsonc reference), `ssr-amplify-support.md` (Next.js), `backend-data.md` (migrations), `backend-auth-password.md`, `backend-auth-sessions.md`, `backend-auth-server-side.md`, and the [client SDK README](https://github.com/aws-amplifygen3/amplifygen3/blob/main/packages/client-sdk/js/README.md). **When the docs and this spec disagree on syntax, the docs win; update this spec.**

### 3a. How deploying works

1. The Amplify app **afterparty** (Sydney) is connected to `rubberducky555/Afterparty`. Framework: **Next.js**. Build settings come from `amplify.jsonc`, which overrides the console: install `npm ci`, build `npx @aws-amplifygen3/adapter-nextjs` (the Amplify adapter runs `next build`), output `.amplify`. Check that the old Gen 2 `pipeline-deploy` command is gone from the console build settings. Node ≥ 22.12 (SDK requirement, `engines` in `package.json`).
2. The backend is turned on **once in the console** (**Add data and auth**). A git push does **not** create a backend, even with the `backend` block committed in `amplify.jsonc` (the block only holds settings, e.g. `backend.auth`). After that, **each push** applies new migrations (`migrations/<14-digit UTC timestamp>_<description>.sql`, in name order), then builds and deploys the site — usually in about a minute. Deployments set `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` (not secrets) for the build and runtime.
3. Environments: `main` → **production**, `dev` (and any other branch) → **preview**. Each Git branch gets its own backend branch with its own database and users.
4. **Testing:** UI layout locally with `npm run dev` — but it gets **no backend** (no URL/key; the local backend only runs via `aws amplifygen3 local run`, which we don't use). So login, data, route handlers with `service_role`, Twilio and Bedrock are all tested on a deployed site (§13).
5. Never run `aws`, `aws amplifygen3`, `ampx` or `npm create` commands — no CLI credentials exist.

---

## 4. Repo layout

```
/SPEC.md, /CLAUDE.md, /README.md    project docs — update SPEC.md first when a decision changes
/amplify.jsonc                      app + backend config (format per build-settings-configuration.md)
/migrations/                        SQL migrations: tables, grants, RLS (§6). Never edit an applied migration — add a new one
/data/
  metro_last_trains.json            plan module
  places_delhi.json                 plan module (fallback place search, ~40 Delhi venues + localities)
  seed_group.json                   demo group, 8 members, Delhi
  seed_venue_groups.json            night module (synthetic groups at Hauz Khas for the crowd pulse)
/scripts/tick-lambda.mjs            code pasted into the console Lambda (§8.4)
/src/app/                           Next.js pages = §5 screens
  login/, profile/, page.tsx (home), plan/, join/[token]/, g/[groupId]/, s/[token]/, dev/
  api/...                           route handlers (§7)
/src/components/                    GroupTabs, PlanTab, RidesTab, LiveTab, CrowdCard, SosButton, FakeCall, ...
/src/lib/
  backend.ts                        browser SDK client (as the signed-in user, RLS applies)
  backend.server.ts                 server SDK client (service_role via the app's IAM role; server-only, never import in browser code)
  auth.ts                           get the signed-in user in route handlers
  types.ts                          UI types (§6)
  geo.ts, time.ts                   geohash, bearing, distance, IST helpers
  plan.ts                           leave-by, buddies, rides (§8.1–8.3)
  escalation.ts, twilio.ts          §8.4, §9
  crowd.ts                          §8.7
  bedrock.ts                        §8.5
```

**P1 = Plan module ("before the night"). P2 = Night module ("during the night").** Both are built by @rubberducky555. "Owner" columns below mean _which module the code belongs to_.

---

## 5. Screens (7)

| #   | Route                | Screen          | Contents                                                                                                                                                                                                                                                                                                | Owner      |
| --- | -------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | `/login`             | Login           | Email + password sign up / sign in (Amplify backend auth)                                                                                                                                                                                                                                               | P1         |
| 2   | `/profile`           | Profile setup   | Name, phone, home (place search → lat/lng), emergency contact name + phone, toggles: share live location with group, allow emergency SMS/call, **Safety mode** ("Extra protection when I travel home: never alone, faster alerts, share my cab details") — private, never shown to the group as a label | P1         |
| 3   | `/`                  | Home            | My groups (cards with status), "Plan with agent" button                                                                                                                                                                                                                                                 | P1         |
| 4   | `/plan`              | Planner chat    | Chat with agent → Plan card (venue, time, members, leave-by summary) → Approve / Edit                                                                                                                                                                                                                   | P1         |
| 5   | `/g/:groupId`        | Group           | Tabs: **Plan** (P1), **Rides** (P1), **Live** (P2)                                                                                                                                                                                                                                                      | shell core |
| 6   | `/s/:token`          | Emergency share | Public, no login: name, last location map, last seen time, buddy name + phone, status. Shows "Reached home ✓" and stops sharing once checked in                                                                                                                                                         | P2         |
| 7   | `/join/:inviteToken` | Join            | Group name, members, **"Invited by Aman (friend of Riya)"** → Join (→ profile setup if new user)                                                                                                                                                                                                        | P1         |

### Group → Plan tab (P1)

Venue, night start, each member: route home (metro/cab), **leave by** time, expected home time, buddy, and "invited by" (for friends of friends). **CrowdCard** (venue crowd pulse) with advice such as "Leave by 12:10 to beat the rush". Buttons: "Recompute", "Copy my invite link", "Start the night" (calls `POST /api/groups/[id]/night/start`). Group creator sees a switch "Members can invite friends" and can remove any member.

### Group → Rides tab (P1)

Toggle "I'm driving tonight and not drinking" + seats. List of drivers with seats. "Assign rides" → cards per car/cab with drop order, ETA, fare split; routes on a map.

### Group → Live tab (P2)

Board: one row per member — status chip (out / on the way / late / reached / escalated), deadline countdown, buddy.
My buttons: **Reached ✓**, **Late +20**, **Need a ride**, **SOS** (dials 112 via `tel:112` and calls `sos`).
Buddy action on a late member: **"With me"** (vouch).
Safety-mode buttons (shown to everyone, highlighted when Safety mode is on):

- **"I'm in a cab"** → enter cab number (and optional photo of the plate) + driver name → sent to buddy and, if consented, emergency contact; live location sharing turns on until Reached.
- **"Fake call"** → after 10 s the phone shows a full-screen incoming call ("Mummy calling…") with ringtone, to get out of an uncomfortable situation. Frontend only.
- **SOS** stays one tap away on every screen: the top-bar pill alerts contacts only through a group whose status is `live` and whose `night_start` is at most 18 h ago (this page's group, else your latest one), then dials 112. With no live group it just dials 112.
  **CrowdCard** at the top (refreshes with the board): busiest slots in the venue area and "leave now / wait 20 min" advice.
  When everyone has reached: morning summary banner.

---

## 6. Data model — Postgres (`/migrations`)

Times are `timestamptz` (show in IST). Coordinates as `lat`/`lng` doubles. User ids are **`text`** because the user-id function `auth.uid()` returns text (`backend-rls.md`); roles are `anon`, `authenticated`, `service_role`. Tables live in `public`; helper functions in a `private` schema. The applied version is `migrations/20261218000000_init_schema.sql` (only `profiles.id` references `auth."user"(id)`, so seed members needn't be real users).

```sql
create table profiles (            -- one row per user; private to its owner
  id text primary key default auth.uid() references auth."user"(id) on delete cascade,
  name text, email text, phone text,
  home_label text, home_lat double precision, home_lng double precision,
  emergency_name text, emergency_phone text,
  consent_location boolean not null default false,
  consent_emergency boolean not null default false,
  safety_mode boolean not null default false,
  created_at timestamptz not null default now()
);

create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  venue_label text, venue_lat double precision, venue_lng double precision, venue_station text,
  venue_area text,                  -- 6-char geohash (~1 km), for the crowd pulse
  night_date date, night_start timestamptz,
  created_by text not null,
  status text not null default 'planning' check (status in ('planning','live','done')),
  allow_member_invites boolean not null default true,
  created_at timestamptz not null default now()
);
create index on groups (venue_area, night_date);

create table members (
  group_id uuid not null references groups(id) on delete cascade,
  user_id text not null,
  name text,
  invited_by text, invite_depth int not null default 0,          -- 0 creator, 1 friend, 2 friend of friend
  role text not null default 'passenger' check (role in ('driver','passenger')), seats int,
  route jsonb, leave_by timestamptz, expected_home timestamptz, deadline timestamptz,
  buddy_id text, ride_id uuid,
  status text not null default 'out' check (status in ('out','on_the_way','late','reached','escalated')),
  last_lat double precision, last_lng double precision, last_location_at timestamptz,
  cab jsonb,                        -- { plate, driverName, at }
  reached_at timestamptz,
  escalation_step int not null default 0, next_action_at timestamptz,   -- §8.4
  share_token text,
  primary key (group_id, user_id)
);
create index on members (user_id);

create table rides (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  type text check (type in ('car','cab')), driver_id text,
  passenger_ids text[], drop_order text[], eta_by_member jsonb, fare_per_head numeric
);

create table group_events (
  id bigint generated always as identity primary key,
  group_id uuid not null references groups(id) on delete cascade,
  type text not null,               -- nudge, buddy_alert, group_alert, emergency_sms, emergency_call, reached, late, sos, vouch, cab, need_ride, sms_failed
  member_id text, at timestamptz not null default now(), detail text
);

create table invites (token text primary key, group_id uuid references groups(id) on delete cascade, inviter_id text, depth int, active boolean default true);
create table shares  (token text primary key, group_id uuid references groups(id) on delete cascade, user_id text, expires_at timestamptz, active boolean default true);
create table demo_profiles (id text primary key, /* same columns as profiles */ held_by text); -- demo group's fake members ('demo-<seat>'); held_by = real account in that seat
create table bedrock_usage (day date primary key, calls int not null default 0, est_usd numeric not null default 0);
```

**Access rules (RLS):**

- `profiles`: a user can select/insert/update **only their own row**. No one else ever reads a profile through the API — route handlers read phones, emergency contacts and `safety_mode` with `service_role`.
- `groups`, `members`, `rides`, `group_events`: **select** only if the user has a `members` row in that group — checked via `private.my_group_ids()` (`security definer`), because a policy on `members` that reads `members` recurses. **No client inserts/updates/deletes** — all writes go through route handlers.
- Every table: RLS enabled, and only the grants above to `authenticated` (nothing to `anon`). `profiles` insert/update are column-level grants.
- `invites`, `shares`, `bedrock_usage`, `demo_profiles`: no client access at all (RLS on, no grants, no policies).

### UI types (`src/lib/types.ts`) — camelCase shapes the UI works with; map from the snake_case columns in `src/lib/backend.ts`

```ts
export type LatLng = { lat: number; lng: number };
export type Place = LatLng & { label: string };
export type MemberStatus =
  "out" | "on_the_way" | "late" | "reached" | "escalated";

export interface Profile {
  userId: string;
  name: string;
  email: string;
  phone: string;
  home?: Place; // unset until profile setup
  emergencyContact?: { name: string; phone: string };
  consentLocation: boolean;
  consentEmergencySms: boolean;
  safetyMode: boolean; // private; never returned in other users' views
}

export interface RouteLeg {
  mode: "walk" | "metro" | "cab" | "car";
  from: string;
  to: string;
  departAt?: string;
  durationMin: number;
}

export interface Member {
  userId: string;
  name: string;
  invitedBy?: string;
  inviteDepth: 0 | 1 | 2;
  role: "driver" | "passenger";
  seats?: number;
  route?: {
    mode: "metro" | "cab" | "car";
    legs: RouteLeg[];
    durationMin: number;
  };
  leaveBy?: string;
  expectedHome?: string;
  deadline?: string;
  buddyId?: string;
  rideId?: string;
  status: MemberStatus;
  reachedAt?: string;
  lastLocation?: LatLng & { at: string };
  cab?: { plate: string; driverName?: string; at: string };
}

export interface Group {
  groupId: string;
  name: string;
  venue: Place & { nearestStation?: string };
  nightStart: string;
  status: "planning" | "live" | "done";
  allowMemberInvites: boolean;
  members: Member[];
}

export interface InviteInfo {
  token: string;
  groupId: string;
  groupName: string;
  inviterName: string;
  viaName?: string; // "Aman (friend of Riya)"
  members: Pick<Member, "userId" | "name">[];
}

export interface CrowdSlot {
  from: string;
  to: string; // 15-min slot
  groups: number;
  people: number; // counts only
  level: "quiet" | "busy" | "packed";
}

export interface CrowdPulse {
  venueLabel: string;
  enoughData: boolean; // false if < 3 groups in the area
  slots: CrowdSlot[]; // 22:00–03:00
  advice?: string; // "Leave by 12:10 to beat the rush"
  updatedAt: string;
}

export interface Ride {
  rideId: string;
  type: "car" | "cab";
  driverId?: string;
  passengerIds: string[];
  dropOrder: string[];
  etaByMember: Record<string, string>;
  farePerHead?: number;
}

export interface PlanDraft {
  draftId: string;
  groupName: string;
  venue: Place;
  nightStart: string;
  budgetPerHead?: number;
  homeBy?: string;
  memberEmails: string[];
  notes: string[];
}

export interface LiveBoard {
  group: Pick<Group, "groupId" | "name" | "status">;
  members: Member[];
  events: { type: string; memberId: string; at: string; detail?: string }[];
  summary?: { reached: number; total: number; lastReachedAt?: string };
}
```

---

## 7. API — Next.js route handlers (`src/app/api/`)

Every handler (except the public ones) gets the signed-in user from the request, checks they're allowed (member / creator / buddy), does the work with `service_role`, and returns JSON. Errors: `{ "error": { "code", "message" } }` with a 4xx/5xx status.

### Read directly from the browser (as the user, RLS applies)

`profiles` (own row, also insert/update), `groups`, `members`, `rides`, `group_events`. The Live tab polls `members` + latest `group_events` every 5 s.

### Plan module (P1)

| Method | Path                                | Body → Response                                                              |
| ------ | ----------------------------------- | ---------------------------------------------------------------------------- |
| GET    | `/api/places?q=`                    | → `{ source: 'location' \| 'fallback', places: Place[] }` (Location, else `places_delhi.json`) |
| POST   | `/api/groups`                       | `{name, venue, nightStart}` → `{groupId, inviteToken}` (creator = member depth 0; sets `venue_area` geohash-6 and `night_date` = IST "night of" date; 409 `profile_required` without name + home) |
| GET    | `/api/groups/[id]/invite`           | → `{token, link}` (my link; 403 if I may not invite)                         |
| GET    | `/api/invites/[token]`              | → `InviteInfo & {alreadyMember}` (signed-in; 404 unknown, 410 turned off)    |
| POST   | `/api/invites/[token]/join`         | → `{groupId}` (sets invited_by, invite_depth = inviter's + 1; re-checks §8.6 rules; 409 `profile_required`) |
| PATCH  | `/api/groups/[id]/settings`         | `{allowMemberInvites}` (creator only)                                        |
| DELETE | `/api/groups/[id]/members/[userId]` | creator only; deactivates their invite                                       |
| POST   | `/api/groups/[id]/compute`          | fills route, leave_by, expected_home, deadline, buddy_id                     |
| POST   | `/api/estimate`                     | `{venue, homeBy, userIds}` → per-member leave-by preview                     |
| PUT    | `/api/groups/[id]/driving`          | `{driving, seats}`                                                           |
| POST   | `/api/groups/[id]/rides/assign`     | → rides                                                                      |
| POST   | `/api/planner/chat`                 | `{message, history}` → `{reply, plan?}` (§8.5)                               |

### Night module (P2)

| Method | Path                              | Body → Response                                                                             |
| ------ | --------------------------------- | ------------------------------------------------------------------------------------------- |
| POST   | `/api/groups/[id]/night/start`    | `{demoMinutes?}` → `{status}`: creator only (any member in demo mode), 409 `already_started`. Resets escalation, deadline = expected home + 15 min (10 in safety mode). Demo mode instead sets deadlines `demoMinutes` (1–30, default 2) apart, Riya's seat first |
| POST   | `/api/groups/[id]/reached`        | → `{status, reachedAt}`: status `reached`, stop escalation, deactivate share; a repeat tap changes nothing |
| POST   | `/api/groups/[id]/late`           | `{minutes}` (1–120) → `{status, deadline}`: status `late`, deadline = the later of now and the old deadline, + minutes; reset escalation; 409 `already_reached` |
| POST   | `/api/groups/[id]/need-ride`      | event + SMS to drivers with free seats                                                      |
| POST   | `/api/groups/[id]/sos`            | `{lat, lng}` → SMS buddy + emergency contact (if consented) with share link                 |
| POST   | `/api/groups/[id]/location`       | `{lat, lng}` (only if consent and not reached)                                              |
| POST   | `/api/groups/[id]/vouch/[userId]` | buddy "with me": `on_the_way`, deadline +30, reset escalation                               |
| POST   | `/api/groups/[id]/cab`            | `{plate, driverName?}` → store cab, SMS buddy + emergency contact, turn on location sharing |
| GET    | `/api/groups/[id]/crowd`          | → `CrowdPulse`                                                                              |
| GET    | `/api/share/[token]`              | **public** → `ShareView` or 410                                                             |
| POST   | `/api/cron/tick`                  | header `x-cron-secret: $CRON_SECRET` (else 401) → runs §8.4 for all live groups → `{liveGroups, due, actions, errors}` |
| POST   | `/api/groups/[id]/tick`           | signed-in member; runs §8.4 for that group only, same response (fallback if the scheduler isn't set up) |
| POST   | `/api/dev/seed`                   | `{seat}` → `{groupId}`: only when `DEMO_MODE=true`, else 404. Creates or resets the demo group (status `planning`) and puts the caller in that seat (§10); 409 `profile_required` |
| POST   | `/api/dev/reach-fakes`            | → `{reached}`: only when `DEMO_MODE=true`, demo group members only. Checks in every fake member |
| GET    | `/api/dev/status`                 | **public** → `{demoMode, seats, groupId}`: whether the running server sees `DEMO_MODE=true` (`seats` empty and `groupId` null if not) |

**Contract between modules:** the Night module only needs `deadline`, `buddy_id`, `ride_id`, `status` on members. Until `compute` exists, use `/api/dev/seed`.

---

## 8. Logic

### 8.1 Leave-by time (P1, `compute`)

For each member:

1. Find the venue's nearest metro station and the member's nearest station (Location Service + station list in `metro_last_trains.json`).
2. If a metro route exists: `leaveBy = lastDepartureFromVenueStation (towards home) − walkVenueToStation − 10 min buffer`.
3. Else, cab: `leaveBy = homeBy − cabDuration`. If leaveBy falls between 00:00 and 02:00, add note "surge likely" (rule-based, no live surge data).
4. If the member is a car passenger (after ride assignment): leaveBy = driver's departure.
5. `expectedHome = leaveBy + total route duration`; `deadline = expectedHome + 15 min`.

### 8.2 Buddy pairing (P1)

- Compute each home's bearing from the venue and distance.
- Greedy: sort by bearing; pair neighbours whose bearing difference < 45° and whose routes share at least the first leg; never leave someone alone — odd one joins the closest pair as a trio.
- Car passengers' buddy = their driver (and vice versa).
- Safety-mode members: always paired (never solo, never only a trio's third wheel off-route); never paired with a depth-2 member (friend of a friend) unless that person is their own inviter; prefer a buddy whose route covers their whole journey.

### 8.3 Ride assignment (P1, `rides/assign`)

- Drivers = members with role `driver` and seats > 0. Passengers = everyone else who opts in or has no metro route.
- Cost = extra minutes a driver's route takes to drop the passenger (Location Service **route matrix**).
- Greedy insertion: repeatedly assign the (passenger, driver) pair with the lowest detour while seats remain; reject detours > 25 min.
- Leftover passengers → cabs: group by bearing in batches of ≤ 4, drop order by distance, `farePerHead = estimate / n`.
- Safety-mode passengers: only placed in a car whose driver is depth ≤ 1 or their own inviter; **never the last drop alone with a driver they're not directly connected to** (reorder drops or move them to another car/cab); in cab pools, only pooled with depth ≤ 1 members.
- Stretch: replace greedy with OR-Tools.

### 8.4 Escalation (P2) — one tick per minute

`/api/cron/tick` selects members of `live` groups whose status isn't `reached`/`escalated` and where either `escalation_step = 0 and deadline <= now()` or `next_action_at <= now()`. For each, it runs the next step, then sets `escalation_step + 1` and `next_action_at`:

1. **Nudge** — event + browser notification (via polling) + Twilio SMS to the member. Next in 10 min.
2. **Buddy alert** — Twilio SMS + event to buddy. status=`late`. Next in 10 min.
3. **Group alert** — event for all + Twilio SMS to drivers. Next in 15 min.
4. **Emergency** — only if `consent_emergency`: create share token, Twilio SMS to the emergency contact with `/s/<token>` **and a Twilio voice call** (`<Say>` TwiML, Hindi then English). status=`escalated`. Done.

If a Twilio request fails, log a `sms_failed` event and carry on — in-app alerts still show.
**Safety mode timings:** deadline = expected_home + 10 min (not 15); waits 5 / 5 / 10 min; the emergency SMS includes cab details.
**Demo mode** (`DEMO_MODE=true`): all waits are 1 minute; `/dev` has a "Tick now" button.
`late`, `vouch` → new deadline, `escalation_step = 0`, `next_action_at = null`. `reached` → stop, deactivate share token, log event.
Ticks must be idempotent: update the row with a condition on the old `escalation_step` so a double tick can't send twice.

**Scheduler setup (`ap-south-1` Mumbai, once, ~10 min — see `README.md` and `infra/tick-scheduler.template.yaml`):**

1. Deploy `infra/tick-scheduler.template.yaml` with SAM in `ap-south-1`, OR create Lambda `afterparty-tick` (Node.js 22.x, arm64, 30 s timeout) in the console with `scripts/tick-lambda.mjs` (validates `TICK_URL` + `CRON_SECRET`, calls `POST $TICK_URL`, logs the JSON summary including `skipped` and Twilio SIDs, throws on non-2xx). Least-privilege execution role allows only CloudWatch Logs on `/aws/lambda/afterparty-tick:*`. Env vars: `TICK_URL`, `CRON_SECRET`, optional `TICK_TIMEOUT_MS`.
2. EventBridge Scheduler → `rate(1 minute)`, flexible time window **Off**, target **Lambda Invoke** → `afterparty-tick`, least-privilege invoke role scoped to that function ARN.
3. The Live tab also calls `/api/groups/[id]/tick` every 30 s while any member has it open. Overlapping runs are harmless because `runTick()` atomically claims each step with a conditional UPDATE.

### 8.5 Planner agent (P1, Bedrock from a route handler)

Model: **Amazon Nova Lite, in-Region in Sydney** (`amazon.nova-lite-v1:0`, region `ap-southeast-2`; never an `apac.`/`global.` profile — cross-Region inference is blocked on the Free plan). The console Workbench returned _Operation not allowed_ on Dec 18; test with one call from the deployed app at build step 11. If it fails (no credentials on the app's server, or blocked) → form fallback.
**One call per message:** `/api/planner/chat` sends the user's message + short history; the model returns **only JSON** `{ venueQuery, nightStart, homeBy, budgetPerHead, notes, reply }`. The server then runs `places` + `estimate` itself and returns a plan card. No multi-step tool loops.
System prompt: plans NYE nights for a friend group in Delhi backwards from everyone getting home safely; never suggests anyone drive after drinking; never suggests a safety-mode member travel alone.
**Budget — hard cap $50:** only the planner calls a model; `maxTokens 500`, `temperature 0.3`; max 8 messages per chat and 3 chats per user per day; `bedrock_usage` stops all calls at an estimated **$40**; build the UI against a stubbed reply, use the real model only for end-to-end checks and the video; check Settings → Billing daily.
Fallback: the Planner page is a form (venue search + time + home-by) calling `/api/estimate` and `POST /api/groups`.

### 8.6 Friends-of-friends invites (P1)

- Group creator (depth 0) and directly invited friends (depth 1) each get their own invite link. Friends of friends (depth 2) **cannot** invite further — caps the chain at 2 hops.
- Only if the group's `allowMemberInvites` is on (creator can switch it off at any time; that deactivates all non-creator tokens). Switching it back on doesn't revive old links — members get a fresh one.
- `invites.depth` = the depth a joiner gets (inviter's depth + 1).
- Join page always shows who invited you and through whom.
- Plan tab shows "invited by" for every member; the creator can remove anyone.
- A friend of a friend is a full member: gets leave-by, buddy, rides and escalation like everyone else. Buddy pairing (8.2) prefers pairing a depth-2 member with their inviter when routes allow.

### 8.7 Venue crowd pulse (P2)

- Each group's venue is reduced to `venueArea` (6-char geohash ≈ 1 km) — exact venue and identities are never shared.
- `/api/groups/[id]/crowd`: find groups with the same `venue_area` + `night_date`, read their members' `leave_by`, count groups and people per 15-min slot from 22:00 to 03:00.
- **Privacy rules:** return `enoughData: false` if fewer than 3 groups are in the area; slots with 1–2 groups show as `quiet` with no numbers; never return group names, member names or exact locations.
- Level: `quiet` < 30 people, `busy` 30–80, `packed` > 80 (tune with seed data).
- Advice: if the member's own leaveBy falls in a `packed` slot, suggest the nearest earlier non-packed slot that still catches their route ("Leave by 12:10 to beat the rush"), or "wait 20 min" if a later slot is quiet and their last metro allows it.
- Recomputed on every request (cheap at hackathon scale); CrowdCard refreshes with the board.
- Demo: `data/seed_venue_groups.json` adds ~8 synthetic groups (≈ 120 people) at Hauz Khas so the pulse has real-looking numbers.

---

### 8.8 Safety mode (women's safety) — owners split

| Piece                                                                                                    | Owner |
| -------------------------------------------------------------------------------------------------------- | ----- |
| Toggle on profile, stored privately                                                                      | P1    |
| Pairing + ride constraints (§8.2, §8.3)                                                                  | P1    |
| Metro hint in route: "Board the women's coach (first coach)" for safety-mode members on Delhi Metro legs | P1    |
| Faster escalation (§8.4), cab details, location sharing while in a cab                                   | P2    |
| Fake call screen, SOS on every screen                                                                    | P2    |
| Planner agent: never suggests a safety-mode member travels alone; flags plans where she would            | P1    |

Rules: safetyMode is never shown to other members as a label — the group only sees its effects (e.g. "Riya rides with Aman"). No gender is collected anywhere.

## 9. Messages (Twilio SMS + emergency voice call, English + Hinglish)

`{appLink}` = `APP_URL/g/<id>?tab=live`.

| Event                    | To                                       | Text                                                                                                                                                                                                                                                                       |
| ------------------------ | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nudge                    | member                                   | `AfterParty: reached home? You were due at {deadline}. Tap Reached or Late +20: {appLink}`                                                                                                                                                                                 |
| Buddy alert              | buddy                                    | `{name} hasn't checked in (due {deadline}). Can you call them? {appLink}`                                                                                                                                                                                                  |
| Group alert              | drivers                                  | `{name} still hasn't reached home. Check the group: {appLink}`                                                                                                                                                                                                             |
| Emergency                | emergency contact                        | `{name} hasn't confirmed reaching home after New Year's plans. Last location: {shareLink}. Their friend {buddyName} ({buddyPhone}) has been alerted.`                                                                                                                      |
| SOS                      | buddy + emergency contact                | `SOS from {name}. Location: {shareLink}. Call them now.`                                                                                                                                                                                                                   |
| Cab shared               | buddy + emergency contact (if consented) | `{name} is in a cab: {plate}{, driver driverName}. Live location until they reach home: {shareLink}`                                                                                                                                                                       |
| Emergency **voice call** | emergency contact                        | Hindi then English, via `<Say>`: "AfterParty se call hai. {name} ne abhi tak ghar pahunchne ki pushti nahi ki hai. Unki location aapko SMS par bheji gayi hai." / "This is AfterParty. {name} hasn't confirmed reaching home. Their location has been sent to you by SMS." |

---

## 10. Demo data (`data/seed_group.json`)

Group "NYE @ Hauz Khas", venue Hauz Khas Village, night start 2026-12-31T20:00+05:30. 8 members with homes spread across Delhi (Dwarka, Rajouri Garden, Lajpat Nagar, Saket, Noida Sec 18, Rohini, Mayur Vihar, Gurugram Cyber City). 2 drivers with 3 seats each. Fake members have no phone numbers; our 2 verified numbers belong to the real accounts that take over seats.
**Riya** (safety mode on, home in Dwarka, invited directly by the creator) is the demo hero: she takes a cab alone after a driver drops out, records the cab, misses her deadline, and the escalation reaches her buddy and her mother before she taps Reached.
**Demo mode:** `POST /api/groups/[id]/night/start` with `demoMinutes` sets each deadline a few minutes ahead (staggered), and `DEMO_MODE=true` makes escalation waits 1 minute, so the whole night can be recorded in one go. Load demo data from the hidden `/dev` page (`/api/dev/seed`).
**Seats:** "Load demo data as…" puts the signed-in account in one of the 8 seats (default Riya; Aman = her buddy and the group's creator). It takes over that seat's buddy, route, deadline, role and invite depth, under its own name and with its own profile (phone, safety mode, emergency contact). Loading resets the group; other accounts keep their seats, but an account whose seat is taken, or that joined without a seat, leaves the group.

---

## 11. Known risks

| Risk                                                                                            | Handling                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SMS to Indian numbers needs DLT sender registration; Twilio trial only reaches verified numbers | Verify our demo phones in Twilio (max 5). Send one test SMS to an Indian number first; if SMS isn't delivered, use the Twilio voice call + in-app alerts. Mention DLT in the writeup |
| Twilio trial notice at the start of calls/SMS                                                   | Fine for a prototype; trim it from the video                                                                                                                                         |
| Region                                                                                          | Decided: Sydney. Mumbai would need upgrading kodes's account (card, no spend limit, irreversible)                                                                                    |
| Bedrock overspend                                                                               | Hard cap and usage guard in §8.5; budget alert in Billing if available                                                                                                               |
| SMS-based login hits the same SMS rule                                                          | Email + password login in v1                                                                                                                                                         |
| New Amplify is very new; docs may differ from this spec                                         | Claude Code reads the §3 doc pages first; docs win; update the spec. Checked Dec 18: no backend from git push alone, no secret key, `auth.uid()` is text, adapter build command      |
| No local backend without the CLI                                                                | Test anything that touches the backend on the `dev` preview deployment                                                                                                               |
| Browsers can block the backend's third-party cookie                                             | Deployed app uses token mode with `sessionStore: 'cookie'` on the app's own host; test sign-in on preview, not just locally                                                         |
| App's IAM role may not be allowed to call Location / Bedrock (backend access always works)      | Places fallback file; planner form fallback                                                                                                                                          |
| Free plan pauses an idle backend after 7 days                                                   | Open the app (or resume in the console) before judges look                                                                                                                           |
| Scheduler/Lambda not available                                                                  | Live tab triggers `/api/groups/[id]/tick` every 30 s while open                                                                                                                      |
| One developer, big scope, 2.5 days                                                              | Build in the priority order of §12; cut from the bottom of the list, never the core safety loop                                                                                      |
| rubberducky can't reach kodes's AWS account when needed                                         | Invite rubberducky as a team member first thing; kodes stays reachable for owner-only steps                                                                                          |
| Location privacy                                                                                | Shared only with consent, only until reached, share tokens expire                                                                                                                    |
| Crowd pulse revealing who is where                                                              | Area-level geohash, counts only, minimum 3 groups, no names                                                                                                                          |
| Friends-of-friends chain growing too far                                                        | Max 2 hops, creator can switch off member invites and remove members                                                                                                                 |
| Safety mode outing someone or implying gender                                                   | Opt-in switch, private, no gender field; group only sees ride/buddy outcomes                                                                                                         |
| App giving false reassurance                                                                    | Every screen keeps SOS → 112; writeup states AfterParty supports, never replaces, emergency services                                                                                 |

---

## 12. Checkpoints

### Step 0 — account + service check (~20 min, today)

- [ ] **kodes**: Settings → Team → invite rubberducky; rubberducky accepts and can open kodes's console
- [x] **Region**: Mumbai isn't available on the Free plan → **Sydney** chosen
- [x] **Amplify**: app `afterparty` created from the GitHub repo (new Amplify, Sydney)
- [ ] **Twilio** (rubberducky's account): trial created, demo phones verified, one test SMS + one test call to an Indian number
- [ ] **Bedrock**: console Workbench said _Operation not allowed_ → re-test from the app at step 11
- [x] **Location Service** console opens
- [x] **EventBridge Scheduler** console opens (Step Functions no longer needed)
      Anything blocked → use the fallback in §11.

### Build order (one developer + Claude Code) — top to bottom; if time runs out, cut from the bottom

**Dec 18 (today)**

1. [x] Skeleton on the new Amplify: Next.js (pages carried over from the Vite skeleton), Gen 2 files removed, `amplify.jsonc` + backend on, first migration (§6), sign-up/sign-in working on the deployed `main` and `dev`
2. [x] Profile page (incl. safety mode, emergency contact) + `/api/places`
3. [x] Create group, invites, join (friends-of-friends depth rules)
4. [x] `/api/dev/seed` + Live tab (5 s polling) + reached / late
5. [x] Escalation: night/start → tick (§8.4) → **Twilio SMS**; console Lambda + Scheduler; demo mode

**Dec 19** 6. [ ] `compute`: leave-by times + buddy pairing incl. safety-mode rules + women's-coach hint 7. [ ] Emergency share page + SOS + emergency **voice call** 8. [ ] "I'm in a cab" (plate + driver; photo only if time), vouch, need-a-ride, fake call, morning summary 9. [ ] Crowd pulse + CrowdCard (with seed venue groups) 10. [ ] Rides (sober drivers + cab pools, safety-mode constraints) 11. [ ] Planner chat (Bedrock, within the §8.5 cap) — form fallback first, chat on top

**Dec 20** 12. [ ] Merge to `main`, full Riya scenario on two phones (rubberducky + kodes) in demo mode 13. [ ] UI/UX polish, writeup (incl. future work + DLT note), demo video < 3 min; submit before midnight

**Cut order if behind:** 11 Planner chat → form only; 10 Rides → simple "who's driving" list; 9 Crowd pulse → static mock from seed data. Never cut 4, 5, 7 — they are the women's-safety story.

---

## 13. Progress

_Last updated Dec 20, 2026. Update this section at the end of every step._

### Done

Steps 1–3 of §12 are built, merged into `main` and **tested live**: login, profile save + reload, and create group / invite / join with two accounts all passed. Steps 4 and 5 are built on `dev` and pass `npm run build`; their **live tests are still to do** (checklists below). No SMS has been sent through Twilio yet. **Next: step 6** (`compute`).

| Step | What exists | Main files |
| ---- | ----------- | ---------- |
| 1. Skeleton | Next.js App Router, `amplify.jsonc`, first migration (§6 tables, grants, RLS), email + password sign-up / sign-in / sign-out | `src/app/login/`, `src/lib/backend.ts`, `src/lib/backend.server.ts`, `migrations/` |
| 2. Profile | `/profile` (home search, emergency contact, consents, Safety mode), `/api/places` with offline fallback, redirect to `/profile` until name + home are set | `src/app/profile/`, `src/app/api/places/`, `data/places_delhi.json`, `src/lib/auth.ts`, `src/lib/types.ts` |
| 3. Groups | Create group, invite links, join, depth rules (§8.6), home page cards, basic Plan tab (members, invite link, creator switch, remove) | `src/app/api/groups/`, `src/app/api/invites/`, `src/lib/groups.server.ts`, `src/components/PlanTab.tsx` |
| 4. Live board | `/dev` page, demo group seed / reset with seats, "Mark all fake members reached", Live tab (5 s polling, countdowns, Reached ✓, Late +20, SOS as a plain `tel:112` link, updates feed, all-home banner) | `data/seed_group.json`, `src/lib/demo.server.ts`, `src/lib/profiles.server.ts`, `src/lib/night.server.ts`, `migrations/20261219081410_demo_profiles.sql`, `src/app/api/dev/`, `src/app/api/groups/[id]/reached/`, `…/late/`, `src/app/dev/`, `src/components/LiveTab.tsx` |
| 5. Escalation | Start the night (Plan + Live tabs), tick (§8.4 steps 1–4) with env-configurable timings and `skipped` idempotency count, Twilio SMS returning Message SID logged to `group_events`, cron route, 30 s fallback tick from the Live tab, "Reached home?" banner, group page opens on Live while the night is live (`?tab=plan`, `rides` or `live` overrides), "Tick now" on `/dev` (shows SIDs), hardened `scripts/tick-lambda.mjs`, SAM template (`infra/tick-scheduler.template.yaml`) + `README.md` console steps for `ap-south-1`, `(demo)` tags on seeded members | `src/lib/escalation.ts`, `src/lib/twilio.ts`, `src/app/api/groups/[id]/night/start/`, `…/tick/`, `src/app/api/cron/tick/`, `src/components/StartNight.tsx`, `scripts/tick-lambda.mjs`, `infra/tick-scheduler.template.yaml`, `README.md` |
| 11. Planner (form + Bedrock chat) | Phase 1 form-only `/plan` (`POST /api/planner/preview`: leave-by times, buddy pairs, ride suggestions, `(sample)` homes & `(estimate)` routes, create group). Phase 2 optional Bedrock chat (`POST /api/planner/chat` + `PlannerChat`: env-only `BEDROCK_MODEL_ID`/`BEDROCK_REGION`, daily `bedrock_usage` cap, strictly patches form without inventing places/times, clear missing-access fallback) | `src/app/api/planner/preview/`, `src/app/api/planner/chat/`, `src/lib/bedrock.server.ts`, `src/components/PlannerForm.tsx`, `src/components/PlannerChat.tsx`, `src/app/plan/page.tsx` |
| 9. Crowd pulse | `GET /api/groups/[id]/crowd` + `CrowdCard` (on Live + Plan tabs): anonymous area-level aggregate counts (`reached`, `late`, `out`) with zero names/IDs; enforces `CROWD_MIN_GROUPS` (default `3`) and falls back to clearly labelled **`Demo data`** (`data/seed_venue_groups.json`) in demo mode | `data/seed_venue_groups.json`, `src/app/api/groups/[id]/crowd/`, `src/components/CrowdCard.tsx`, `src/components/LiveTab.tsx`, `src/components/PlanTab.tsx` |
| 10. Rides | Offer sober-driver car (requires confirmation) or cab pool with seats, departure time, area, total fare; join/leave APIs; fair integer-paise fare split summing exactly to total; shared-config safety-mode join conflicts (privacy-safe messages); unit tests (`tests/rides.test.mjs`) | `migrations/20261219133000_rides_details.sql`, `src/lib/rides.ts`, `src/app/api/groups/[id]/rides/`, `src/components/RidesTab.tsx`, `tests/rides.test.mjs` |
| 6. Compute | `compute` (`POST /api/groups/[id]/compute`, `POST /api/estimate`): Amazon Location Routes v2 (`Transit` + `Car`) with labelled static Delhi Metro (`data/metro_last_trains.json`) + Haversine fallback estimates (`source: "estimate"`), single pairing/buffer config (`src/lib/pairingConfig.ts`), same-area buddy pairing with safety-mode depth-2 rules, private women's-coach hint on Plan tab only when metro + own `safetyMode`, unit tests (`tests/plan.test.mjs`) | `data/metro_last_trains.json`, `src/lib/pairingConfig.ts`, `src/lib/plan.ts`, `src/lib/routes.server.ts`, `src/app/api/groups/[id]/compute/`, `src/app/api/estimate/`, `src/components/PlanTab.tsx`, `tests/plan.test.mjs` |
| 7. Share, SOS + voice call | Full SOS (`POST /api/groups/[id]/sos` + `SosButton`: hashed share token, SMS buddy + consented emergency contact with SIDs/`sms_failed`, emergency call, then dials `112`), manual revoke (`POST /api/groups/[id]/share/revoke`), public read-only `/s/[token]` (name, status, deadline, consented last location + timestamp, 5 s polling, clear expired/revoked state, no phone numbers), Postgres-backed rate limit (`rate_limits` + `check_rate_limit` RPC), Hindi → Indian English Twilio `<Say>` emergency voice call via `Url` webhook (trial-safe, no blocked verbs) + `StatusCallback` logging Call SIDs/outcomes (`X-Twilio-Signature` verified) | `migrations/20261219120000_share_rate_limits.sql`, `src/lib/shares.server.ts`, `src/lib/voiceMessages.ts`, `src/lib/twilio.ts`, `src/app/api/groups/[id]/sos/`, `…/share/revoke/`, `src/app/api/share/[token]/`, `src/app/api/voice/emergency/[token]/`, `src/app/api/voice/status/`, `src/components/SosButton.tsx`, `src/components/ShareView.tsx`, `src/app/s/[token]/` |
| 8 (partial). Fake call | Local-only simulated incoming call (`FakeCall`): configurable caller + countdown (`NEXT_PUBLIC_FAKE_CALL_NAME`, `NEXT_PUBLIC_FAKE_CALL_DELAY_SEC`), Web Audio offline ringtone, vibration, full-screen Accept / Decline / in-call timer overlay | `src/components/FakeCall.tsx`, `src/components/LiveTab.tsx` |
| 8 (partial). Vouch "With me" | `POST /api/groups/[id]/vouch/[userId]`: marks two members as together, extends both non-reached deadlines by `VOUCH_MINUTES` (default `30`), resets escalation, sets `on_the_way`, logs `vouch` event with both names; compact **With me** button on Live tab member rows | `src/app/api/groups/[id]/vouch/[userId]/`, `src/components/LiveTab.tsx` |
| 8 (partial). Need a ride | `POST /api/groups/[id]/need-ride`: logs `need_ride` event visible on Live feed and Rides tab ("Need a ride" card, clears once reached/joined), SMSes car drivers with free seats (SIDs / `sms_failed`) | `src/app/api/groups/[id]/need-ride/`, `src/components/LiveTab.tsx`, `src/components/RidesTab.tsx` |
| 8 (partial). Cab + live location | "I'm in a cab" form (`POST /api/groups/[id]/cab`: plate + optional driver name, hashed share link, SMS buddy + consented emergency contact with SIDs/`sms_failed`), opt-in live location (`POST`/`DELETE /api/groups/[id]/location`: latest point + timestamp only, requires `consent_location`, stops + clears on Stop/Reached), TTL + stale "last seen X min ago" indicator on both Live tab and `/s/[token]`, permission-denied handling | `src/lib/location.ts`, `src/app/api/groups/[id]/cab/`, `…/location/`, `src/components/CabAndLocation.tsx`, `src/components/LiveTab.tsx`, `src/components/ShareView.tsx` |
| UI base | Real accessible twilight-blue (light) / deep-midnight (dark) palette (all pairs ≥ 6.0:1 WCAG AA), 44 px mobile tap targets, focus-visible rings, sticky accessible group tabs, and project writeup + 2-min demo script (`WRITEUP.md`) | `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/`, `src/components/GroupTabs.tsx`, `WRITEUP.md` |
| Winter theme, step 1 of 12 (foundation) | Replaces the Midnight Countdown look. Dark (default) and light winter tokens, Inter + Space Grotesk, restyled `ui/` plus `Tabs`, `Avatar`, `PenguinMark`, `Toast`, `MemberLights` and icons, and the winter effects. `Aurora`, `Huddle`, `SnowGlobe`, `MemberLights`, `Avatar` and `Toast` are built but not on a screen yet. Steps: `.claude/skills/afterparty-ui/references/build-plan.md` | `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/`, `src/components/FestiveEffects.tsx` |
| Winter theme, step 2 of 12 (app shell) | Top bar on every route except `/login`, `/s/*` and `/w/*` (logo, SOS pill, Planner, Profile), group header with status chip and countdown to `night_start` (Home counts down to the next party, else New Year), `LiveTab` kept mounted once opened, light mode switch on `/profile`, page enter motion. **To test on the dev preview:** SOS pill with and without a live group, silent hold from the pill, location sharing and a fake call while on another tab | `src/components/AppShell.tsx`, `src/components/shell.ts`, `src/components/SosButton.tsx`, `src/components/GroupTabs.tsx`, `src/components/NextPartyCountdown.tsx`, `src/lib/theme.ts` |
| Winter theme, step 3 of 12 (Live tab) | Reached home? card with the lantern penguin, sharing strip (only for sharing you turned on yourself, never a silent SOS), board with the growing huddle, Getting home card (cab + fake call), Reached burst and toast, Everyone home snow globe, restyled safe spots, last metro banner and Night Wrapped (with its saved image), plain call screen. The SOS pill ignores live groups that started over 18 h ago (`tests/sos.test.mjs`). Checked at 390 px in dark and light with mocked data only. **To test on the dev preview:** Everyone home, the fake call screen, Save as image, the silent hold ring, Reached (burst, toast), cab form, location strip on and off, tablet and desktop widths. **Backend gap:** a `members.joined_at` column, so scarf colours can follow join order | `src/components/LiveTab.tsx`, `src/components/FakeCall.tsx`, `src/components/CabAndLocation.tsx`, `src/components/SafeSpotsCard.tsx`, `src/components/NightWrappedCard.tsx`, `src/lib/sos.ts`, `src/components/ui/member.ts` |
| Winter theme, steps 4 and 4b of 12 (public pages) | `/s/:token`: calm page on a plain background with name, status chip, deadline and last seen tiles, last known location with **Open in Maps** (a Google Maps link, opens only on tap), Call 112 in every state except Reached, and a Reached home state. `/w/:token`: night sky, moon, light snow, one penguin per person home, then the recap. Same API calls, polling and messages as before. Rendered at 390 px in dark only, with mocked data (`/s` overdue, `/w` with one opted-out member). **To test on the dev preview:** light mode, the loading, error, expired and Reached states, Open in Maps and Call 112 on a phone, Save as image; `/hallmark audit` was not run. **Backend gaps:** (1) `POST …/reached` deactivates the share, so the next poll gets 410 and the contact sees "Link expired or revoked", almost never "Reached home ✓": the share API should return `reached` for links closed by a check-in; (2) cab details, "Shared with", and the buddy's name and phone (§5 wants the phone, but the route returns no phone numbers: needs a decision); (3) the member's seat, for the avatar and pin in their scarf colour (neutral for now); (4) an embedded last-location map | `src/components/ShareView.tsx`, `src/components/WrappedShareView.tsx`, `src/components/NightWrappedCard.tsx`, `src/components/FestiveEffects.tsx`, `src/components/ui/Avatar.tsx` |
| Winter theme, step 5 of 12 (Plan tab) | Phone order: last metro banner, crowd card, Leave-by & buddies (target time, Recompute plan), member cards (avatar, leave-by, a pill per route leg, home time, buddy, invited by, own women's-coach hint, Remove), Invite friends ("Copied ✓" for 2 s), Start the night. Tablet and desktop: the plan on the left, the other cards beside it. `CrowdCard` and `StartNight` also changed on the Live tab. Same API calls and messages. Rendered once at 390 px in dark with mocked data; afterwards Remove moved beside the buddy line and the invite link below its button, not rendered again. **To test on the dev preview:** light mode, tablet and desktop widths, Recompute, copying the link on a phone, removing a member, Start the night; `/hallmark audit` was not run. **Backend gap:** the crowd API returns totals only, so there are no 15-minute slot bars and no timing advice yet (types `CrowdSlot` and `CrowdPulse` already exist) | `src/components/PlanTab.tsx`, `src/components/CrowdCard.tsx`, `src/components/StartNight.tsx`, `src/components/ui/icons.tsx` |
| Winter theme, step 6 of 12 (Rides tab) | Phone order: Offer a ride or cab pool, Need a ride, Available rides. Tablet and desktop: the first two on the left, rides on the right. One submit button that follows Type (decided instead of the prototype's two buttons). Ride cards: car or cab icon, "2 seats free" / "Full" and per-head fare chips, a timeline from pickup through each rider (scarf-colour dot, exact fare share), total and seats taken, Join / Leave / Cancel. A failed Need a ride now shows its error in its own card. Same API calls and messages. Rendered once at 390 px in dark with mocked data (a full car and a cab pool). **To test on the dev preview:** light mode, tablet and desktop widths, offering a car (sober switch) and a cab, joining, leaving and cancelling, a safety-rule join error; `/hallmark audit` was not run. **Backend gaps:** (1) `drop_order` is only the joining order and `eta_by_member` is never filled (`rides/assign`, §8.3), so the card says "Drops in joining order" and shows no arrival times; (2) each rider's drop area, as in the prototype: homes are private, so this needs a decision | `src/components/RidesTab.tsx` |
| Winter theme, step 7 of 12 (Join) | `/join/:inviteToken`: moon and light snowfall, a card with the group name, "Invited by X (friend of Y)", member chips with scarf-colour avatars (seat order by user id), Join, "You're already in this group" + Open group, and a note that profile setup comes next. Same API calls and redirects. Rendered once at 390 px in dark with mocked data. **To test on the dev preview:** light mode, the already-member and error states, a new account going through profile setup and back. **Backend gap:** the invite has no venue or start time, so the card doesn't show them | `src/app/join/[inviteToken]/page.tsx` |
| Winter theme, step 8 of 12 (Planner) | `/plan`: map-pose penguin title row, quick-fill chat card, the form with the safety mode switch, and a preview with scarf-colour avatars, route mode as icon + label, the women's-coach hint with a shield icon, buddy-pair chips with colour dots and names, ride suggestions with icons, Create group from this plan. The page is **one centred 640 px column until a preview exists**, then two columns (no empty column). Same API calls and messages. Rendered once at 390 px in dark with mocked data (form, then preview). **To test on the dev preview:** light mode, 1024 px and wider (centred form, then two columns), the AI chat with Bedrock on and off, Create group | `src/app/plan/page.tsx`, `src/components/PlannerForm.tsx`, `src/components/PlannerChat.tsx` |
| Winter theme, step 9 of 12 (Profile) | `/profile`: avatar header, cards for About you, Emergency contact, Sharing (location, emergency SMS/call, Silent SOS hold 3 s, Appear in Night Wrapped), Safety mode in an info-tint card with a shield + "Private" chip, Appearance (light mode), Save with `role=status` "Saved ✓". Same validation messages, `?next=` redirect and `refreshShell()`. Rendered once at 390 px in dark with mocked data. **To test on the dev preview:** light mode, each validation error, saving and the redirect back from an invite, Silent SOS afterwards on the SOS pill | `src/app/profile/page.tsx` |
| Winter theme, step 10 of 12 (Login) | `/login`: moon and snowfall, the waving penguin, "AfterParty" with a tagline, the Sign in / Sign up tabs (Sign up adds Name), the signed-in-as card with Sign out, and "AfterParty supports, never replaces, 112." Same auth calls, `?next=` handling and error messages. Centred single column (max 384 px). Rendered once at 390 px in dark (signed-in state, mocked). **To test on the dev preview:** light mode, the Sign up tab, each error message, sign-in landing on `/profile` or the invite | `src/app/login/page.tsx` |
| Winter theme, step 11 of 12 (Home) | `/`: group cards with a status chip (icon + label: Planning, Live now, Done) and a string of lights ("2/5 home") on live and done groups, in scarf colours by user id order; the cards sit in two columns only when there is more than one group. Moon, snowfall, next-party countdown, empty state, Plan with agent and Create group unchanged. The groups query now also selects `members.status` (browser read, RLS as before). Rendered once at 390 px in dark with mocked data. **To test on the dev preview:** light mode, 1024 px and wider, that a non-creator member can read other members' status through RLS (the Live tab already does), the empty state | `src/app/page.tsx` |
| Winter theme, step 12 audit fixes | Share page keeps its last good data on 5xx; last-metro banner reads "Your leave-by is N min before the last metro"; call screen takes focus, makes the page behind inert and restores focus, countdown announced once; Live markup in phone order with desktop columns placed by grid; Plan tab shows action errors inline; visible labels (login, place search, emergency contact) and `role="alert"` on errors; Safety mode tint (`surface-tint`), status icons in the group header, `theme-color` follows the theme; crowd and Night Wrapped refresh every 60 s; "12 min overdue"; "location sharing stopped" only if it was on; `overflow-x: clip`. Checked with build, lint and tests only, no renders. | `src/components/LiveTab.tsx`, `FakeCall.tsx`, `PlanTab.tsx`, `src/lib/theme.ts` |
| Friendly Live messages | The Updates feed and every note after SOS, cab and Need a ride show plain text only ("Buddy alerted", "Emergency contact alerted for Riya", "Couldn't reach Aman. The group has been told.", "SOS sent by Riya"): no Twilio errors or codes, no SIDs, no "N failed" or `detail` text. `group_events.detail`, the stored errors and the server logs are unchanged. `RidesTab` never showed `detail`, only its "N failed" note changed. Checked with build, lint and tests only. | `src/lib/eventText.ts`, `src/components/LiveTab.tsx`, `SosButton.tsx`, `CabAndLocation.tsx`, `RidesTab.tsx` |

All core flows built; remaining work is live-testing on deployed Amplify (with the two migrations) and final UI/UX polish.

### Step 4 live test

1. Console → environment variables: `DEMO_MODE` = `true` on the environment being tested, then redeploy. `/dev` should show "DEMO_MODE: on".
2. Both accounts need a finished profile. Account A loads the demo data as **Riya**, then account B as **Aman**. Both are in the group, each is the other's buddy, and there are 8 members in total.
3. **Late +20** and **Reached ✓** on one account show on the other within about 5 s.
4. All-home banner: **Mark all fake members reached** on `/dev`, then tap Reached on both accounts.
5. Loading again resets everyone's status and timers, and both accounts keep their seats.

### Step 5 live test

**Setup**

1. Amplify console, on the environment being tested: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `CRON_SECRET` (secrets), `APP_URL` (the site's `https://` address, no path; without it SMS have no links) and `DEMO_MODE=true`. Then redeploy.
2. Twilio trial: verify both demo phones and the emergency contact's phone. Profiles of both accounts: phone filled in. Riya's account: emergency contact phone, and emergency SMS allowed.

**Full run (demo mode, about 6 minutes)**

3. Load the demo data as Riya (account A) and Aman (account B). Press **Start the night** on either one. Riya is due in 2 minutes.
4. Don't tap anything, and keep the Live tab open. About a minute apart (up to 30 s more with the fallback tick): A gets an SMS and the "Reached home?" banner; B gets the buddy SMS and Riya shows Late; B gets the group SMS (Aman drives); the emergency contact gets an SMS with an `/s/…` link and Riya shows Escalated. The link opens a placeholder until step 7.
5. Each step appears **once** in Updates and as one SMS, even with the board open on both phones. Fake members' steps say "in the app only".
6. The link in the nudge SMS opens the Live tab. Opening the group from the home page also lands on Live while the night is live, and on Plan before it starts.
7. Tap **Reached ✓** on A: no more alerts about Riya. Reload the demo data, start again, let the nudge arrive and tap **Late +20**: the banner goes away and the deadline moves.
8. A failed SMS shows in Updates as "had an alert SMS that failed" with Twilio's error code (21608 = number not verified on the trial). **"SMS sent" only means Twilio accepted it**: check delivery on the phone and in Twilio's logs, because of the DLT risk (§11).

**Scheduler**

9. Set up the Lambda and the schedule (§8.4). Test the Lambda first: it should log `{"liveGroups":…}`. A 401 means the two `CRON_SECRET` values differ.
10. Start a night, close every tab, and check that the nudge SMS still arrives. Without the scheduler, alerts only go out while someone has the Live tab open.

### Deploy flow

1. Work and commit on `dev`; `npm run build` must pass.
2. Merge `dev` into `main` and push. Amplify applies new migrations, then builds and deploys. Claude Code pushes only when asked.
3. Test the deployed site in an **incognito window**, so no old session or cookie affects the result. For two accounts, use two separate browsers or profiles: incognito windows of one browser share cookies.

**Skew protection is off.** It is an environment setting in Amplify, not in this repo. When on (the default), a page that is already open stays on the deployment that served it until it is reloaded, for up to 24 h. New environments start with it on.

`main` (production) and `dev` (preview) have **separate databases and users**: an account or group made on one doesn't exist on the other.

### Gotchas

**UI**

- **Token naming clash:** never name a spacing token `--spacing-xs…xl`. Tailwind v4 then resolves `max-w-md` to the spacing value instead of 28rem, and pages collapse into a thin column. Our keys are `--spacing-space-*` → `p-space-md`, `gap-space-sm`.
- `LiveTab` stays mounted but hidden behind the other tabs, so anything full-screen inside it must use a portal to `<body>` (as `FakeCall` does), or it won't show.
- The SOS pill's live groups come from `AppShell` (reloaded on navigation, when the page is shown again, and every 60 s). Call `useShell().refresh()` after anything that changes a group's status or the SOS switches.
- **The SOS pill ignores a live group 18 h after its `night_start`** (`src/lib/sos.ts`); it then only dials 112. The demo group starts 31 Dec 2026, 8 PM IST, so from 1 Jan 2027, 2 PM the pill no longer alerts it, even after a fresh seed (change `nightStart` in `data/seed_group.json` to demo later). The big SOS button on the Live tab still does.
- Scarf colours come from `memberSeats()` (user id order). Never use a list's index: the board is sorted by deadline.
- In `LiveTab`, `SosButton`, `CabAndLocation` and `FakeCall` must keep their place in the tree. Remounting one stops location sharing or cancels a call.
- Don't set a background on `<html>`: the body's sky would then cover the `-z-10` layers (stars, snow, aurora).
- A theme variable must not share its name with the raw token it points to (it would refer to itself). Raw radius tokens are therefore `--corner-*`.

**Auth**

- **Auth cookie:** on a deployed site the backend is on another host, so the SDK keeps the session in the browser and route handlers can't see it by default. `src/lib/backend.ts` sets `sessionStore: 'cookie'`, and `getUser()` in `src/lib/auth.ts` reads that cookie. Keep both on the same backend URL: the cookie name comes from it. Symptom when this breaks: the UI looks signed in, but API routes return 401 "Sign in first."
- That cookie is not HTTP-only, so never log request cookies.
- A `backend.auth` block in `amplify.jsonc` replaces the defaults, so keep `emailAndPassword.enabled: true`.

**Database**

- **Migrations naming:** `migrations/<14-digit UTC timestamp>_<description>.sql`. A new file must sort after every applied one. Never edit, rename or delete an applied file (the next deploy fails); add a new one. The first is `20261218000000_init_schema.sql`.
- User ids are `text` (`auth.uid()` returns text); group and ride ids are `uuid`. Comparing a `uuid` column with `auth.uid()` fails.
- A new table needs RLS on, policies **and** grants in the same migration. Missing policy → empty result with no error; missing grant → `permission denied`.
- `profiles` uses column-level grants: a new column the browser writes needs its own grant. `id` can't be updated, so save with update-then-insert, not `upsert`.
- A policy on `members` can't query `members` (infinite recursion); use `private.my_group_ids()`.

**Server and AWS**

- **`service_role` comes from the app's AWS role.** There is no secret key to set: `serverBackend()` signs requests with the environment's IAM role. It bypasses RLS, so check the user first.
- Keep AWS SDK imports in server-only files. Even a dynamic import in a file that browser code uses breaks the build (`node:fs`), which is why `backend.server.ts` is separate.
- The default **scoped** permission mode blocks AWS services that have no connected integration. Amazon Location then falls back to the offline list. Bedrock (step 11) needs its Amplify integration or full permissions.
- A git push never creates a backend; it is turned on once in the console.
- Don't set your own variables with the names Amplify sets (`AMPLIFY_BACKEND_URL`, `AMPLIFY_APP_URL`, …): the deploy fails.
- **Environment variables:** console variables reach route handlers at runtime through `process.env` (`environment-variables.md`), so no `.env.production` and no `amplify.jsonc` change. They are set per environment and a change needs a **redeploy**.

**Demo group**

- It has a fixed group id. Fake members have ids `demo-<seat>` and aren't auth users, so they can't have a `profiles` row (foreign key). Their profiles are in `demo_profiles`.
- The seed leaves the group in `planning`; `night/start` (step 5) makes it `live`.

**Escalation**

- Read members' phones, emergency contacts, consents and safety mode only with **`getProfile(db, userId)`** in `src/lib/profiles.server.ts`. It handles real and demo members. Never read `seed_group.json`.
- **If the phone is null, skip the SMS or call and log only the in-app event** (not `sms_failed`). Fake members and their emergency contacts always have null phones. A real account can also have no phone.
- A tick **claims** a step (an update conditional on the old `escalation_step` and on still being due) and only then sends. So nothing is sent twice, but if the server dies between the two, that step's SMS is lost and the next step follows on time.
- If the member hasn't allowed emergency messages, escalation stops after the group alert. The feed says nothing about it, because consent is private.
- A member with no deadline is never escalated. Outside demo mode deadlines come from `compute` (step 6), so **until then only demo mode escalates**.
- Twilio's error messages can contain the phone number: only its error code is stored or logged.
- **For step 7:** the emergency SMS already creates a `shares` row (12 h) and links to `/s/<token>`. The voice call is a TODO in `src/lib/escalation.ts`. The share page must not show a location without `consent_location`.

**Local work**

- **No local backend:** it needs the Amplify CLI, which we don't use. `npm run dev` shows "Backend not configured", and signed-in pages don't render. Test anything with data on the deployed site.
- Headless Chrome doesn't go below about 500 px wide, so phone screenshots come out cropped. Load the page in a 390 px iframe instead.
