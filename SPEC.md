# AfterParty — SPEC

> "Every NYE plan ends at midnight. Ours ends when the last friend reaches home."

Winter Hacks (WeMakeDevs × AWS Builder Center), Dec 17–20, 2026. Team of 2.

|                         |                                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| Repo                    | https://github.com/rubberducky555/Afterparty                                                  |
| Team                    | [@rubberducky555](https://github.com/rubberducky555) · [@kodes15](https://github.com/kodes15) |
| P1 — "Before the night" | [@kodes15](https://github.com/kodes15)                                                        |
| P2 — "During the night" | [@rubberducky555](https://github.com/rubberducky555)                                          |

Git: three long-lived branches, each connected to Amplify and deployed automatically on push: `main` (integration + demo), `dev-p1` (@kodes15), `dev-p2` (@rubberducky555). Work on your own dev branch, merge into `main` with small PRs the other person glances at. Shared files (§4) only change in a PR both have seen.
**AWS:** no CLI, no IAM users, no CloudShell. Everything deploys from GitHub through the **Amplify console** (§3a), in **ap-south-1 (Mumbai)**. SMS and calls go through **Twilio**. Bedrock spend is capped at **$50** (§8.5).
**Every coding-agent session starts with:** "Read SPEC.md. You are building the **[Before the night | During the night]** journey only. Do not edit files owned by the other journey."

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

## 3. Tech stack — Amplify Gen 2, deployed from GitHub

| Concern            | Choice                                                                                                                                                                                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend           | React + Vite + TypeScript + Tailwind, at the **repo root** (Amplify's standard layout), hosted by **Amplify Hosting**                                                                                                                                                                   |
| Backend definition | **Amplify Gen 2** — TypeScript in `/amplify`, deployed by the Amplify console on every push                                                                                                                                                                                             |
| Auth               | `defineAuth` → **Cognito**, **email + password** (see §11: phone OTP needs Indian SMS registration)                                                                                                                                                                                     |
| Data + API         | `defineData` → **AppSync GraphQL + DynamoDB** (one table per model). Reads straight from models; every write that needs rules goes through a **custom mutation backed by a Lambda**                                                                                                     |
| Live updates       | **Real-time subscriptions** (`observeQuery`) on Member and GroupEvent — no polling                                                                                                                                                                                                      |
| Compute            | `defineFunction` → **Lambda, Node.js/TypeScript**                                                                                                                                                                                                                                       |
| File upload        | `defineStorage` → **S3** (cab plate photos)                                                                                                                                                                                                                                             |
| Maps / routes      | **Amazon Location Service** place index + route calculator, created with CDK in `backend.ts`                                                                                                                                                                                            |
| Transit            | Hand-made JSON of last metro departures for chosen Delhi stations (`data/metro_last_trains.json`, bundled into P1 functions)                                                                                                                                                            |
| Agent              | **Amplify AI kit**: `a.conversation` on **Amazon Bedrock**, with our queries as tools; chat UI from `@aws-amplify/ui-react-ai`                                                                                                                                                          |
| Timers             | **EventBridge Scheduler** one-time schedules, created at runtime by a Lambda; schedule group + role via CDK                                                                                                                                                                             |
| Escalation         | **Step Functions** state machine via CDK, steps run a night Lambda                                                                                                                                                                                                                      |
| SMS + voice        | **Twilio** REST API, called from night Lambdas with `fetch`. Trial account: only verified numbers (max 5). Credentials are **Amplify secrets** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (Amplify console → app → Secrets; read with `secret('…')`), never in git |
| Backup alerts      | Real-time in-app alerts (subscriptions) + browser notifications (Notification API) while the app is open                                                                                                                                                                                |
| Account / Region   | **`ap-south-1` (Mumbai)** for every resource, branch and Bedrock call. The account must allow Mumbai: AWS's new Free plan assigns Indian accounts to Sydney and doesn't support other Regions, so use an account where Mumbai is selectable (see §11)                                   |

### 3a. How deploying works

1. Amplify console → **Create app** → GitHub → `rubberducky555/Afterparty` → branch `main`. Then **Add branch** `dev-p1` and `dev-p2`. Each branch gets its **own backend** (its own Cognito, tables, functions).
2. `git push` to a branch → Amplify builds frontend + backend for that branch (~5–10 min). Watch the build log in the console.
3. **Local frontend:** in the Amplify console, open your branch → _Deployed backend resources_ → **Download `amplify_outputs.json`** → put it at the repo root (gitignored) → `npm run dev`. Your local UI then talks to your branch's backend.
4. No `npx ampx sandbox` — it needs CLI credentials. Backend changes are tested by pushing to your dev branch.
5. Batch backend changes; iterate on UI locally. Never push untested schema changes to `main`.

## 4. Repo layout and ownership

```
/SPEC.md, /CLAUDE.md, /README.md   SHARED — change only together
/data/
  metro_last_trains.json           P1
  seed_group.json                  SHARED (demo group, 8 members, Delhi)
  seed_venue_groups.json           P2 (synthetic other groups at Hauz Khas for the crowd pulse)
/amplify/
  backend.ts                       SHARED — defineBackend(...) + calls addPlanResources(backend) and addNightResources(backend). Nothing else.
  auth/resource.ts                 SHARED (frozen after setup)
  data/resource.ts                 SHARED — models + custom types frozen after setup; custom queries/mutations live in
                                   the marked "// ---- P1 ops ----" and "// ---- P2 ops ----" sections, each person edits only theirs
  storage/resource.ts              P2 (cab photos)
  shared/                          SHARED — geo.ts (geohash, bearing, distance), time.ts (IST helpers), demo.ts
  plan/
    custom-resources.ts            P1 — export addPlanResources(backend): Location place index + route calculator, Location permissions + Bedrock usage guard (§8.5)
    functions/<name>/resource.ts   P1 — plan-places, plan-groups, plan-invites, plan-compute, plan-rides
    functions/<name>/handler.ts    P1
  night/
    custom-resources.ts            P2 — export addNightResources(backend): Step Functions, Scheduler group + role, Scheduler permissions; night functions get the Twilio secrets
    functions/<name>/resource.ts   P2 — night-control, night-actions, night-escalate, night-crowd, night-share, night-seed
    functions/<name>/handler.ts    P2
/src/                              frontend (repo root)
  types.ts                         SHARED — UI shapes from §6 (model types come from `Schema`)
  api/client.ts                    SHARED — `export const client = generateClient<Schema>()` + small helpers
  App.tsx, routes                  SHARED (set up first, then frozen)
  pages/login/, profile/, home/, planner/, invite/        P1
  pages/group/PlanTab.tsx, RidesTab.tsx                    P1
  pages/group/LiveTab.tsx                                  P2
  pages/group/GroupPage.tsx                                SHARED shell (tabs only)
  pages/share/                                             P2
  pages/dev/                                               P2 (hidden page: "Load demo data" button → seedDemo)
  components/CrowdCard.tsx                                 P2 (P1 places it in PlanTab; P2 places it in LiveTab)
amplify_outputs.json               gitignored — downloaded per branch from the Amplify console
```

**P1 = "Before the night" (@kodes15). P2 = "During the night" (@rubberducky555).**

---

## 5. Screens (7)

| #   | Route                | Screen          | Contents                                                                                                                                                                                                                                                                                                | Owner        |
| --- | -------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 1   | `/login`             | Login           | Email + password sign up / sign in (Cognito)                                                                                                                                                                                                                                                            | P1           |
| 2   | `/profile`           | Profile setup   | Name, phone, home (place search → lat/lng), emergency contact name + phone, toggles: share live location with group, allow emergency SMS/call, **Safety mode** ("Extra protection when I travel home: never alone, faster alerts, share my cab details") — private, never shown to the group as a label | P1           |
| 3   | `/`                  | Home            | My groups (cards with status), "Plan with agent" button                                                                                                                                                                                                                                                 | P1           |
| 4   | `/plan`              | Planner chat    | Chat with agent → Plan card (venue, time, members, leave-by summary) → Approve / Edit                                                                                                                                                                                                                   | P1           |
| 5   | `/g/:groupId`        | Group           | Tabs: **Plan** (P1), **Rides** (P1), **Live** (P2)                                                                                                                                                                                                                                                      | shell SHARED |
| 6   | `/s/:token`          | Emergency share | Public, no login: name, last location map, last seen time, buddy name + phone, status. Shows "Reached home ✓" and stops sharing once checked in                                                                                                                                                         | P2           |
| 7   | `/join/:inviteToken` | Join            | Group name, members, **"Invited by Aman (friend of Riya)"** → Join (→ profile setup if new user)                                                                                                                                                                                                        | P1           |

### Group → Plan tab (P1)

Venue, night start, each member: route home (metro/cab), **leave by** time, expected home time, buddy, and "invited by" (for friends of friends). **CrowdCard** (venue crowd pulse) with advice such as "Leave by 12:10 to beat the rush". Buttons: "Recompute", "Copy my invite link", "Start the night" (calls P2's `startNight`). Group creator sees a switch "Members can invite friends" and can remove any member.

### Group → Rides tab (P1)

Toggle "I'm driving tonight and not drinking" + seats. List of drivers with seats. "Assign rides" → cards per car/cab with drop order, ETA, fare split; routes on a map.

### Group → Live tab (P2)

Board: one row per member — status chip (out / on the way / late / reached / escalated), deadline countdown, buddy.
My buttons: **Reached ✓**, **Late +20**, **Need a ride**, **SOS** (dials 112 via `tel:112` and calls `sos`).
Buddy action on a late member: **"With me"** (vouch).
Safety-mode buttons (shown to everyone, highlighted when Safety mode is on):

- **"I'm in a cab"** → enter cab number (and optional photo of the plate) + driver name → sent to buddy and, if consented, emergency contact; live location sharing turns on until Reached.
- **"Fake call"** → after 10 s the phone shows a full-screen incoming call ("Mummy calling…") with ringtone, to get out of an uncomfortable situation. Frontend only.
- **SOS** stays one tap away on every screen.
  **CrowdCard** at the top (refreshes with the board): busiest slots in the venue area and "leave now / wait 20 min" advice.
  When everyone has reached: morning summary banner.

---

## 6. Data model — Amplify schema (`amplify/data/resource.ts`)

Timestamps ISO 8601 with +05:30. Coordinates `{lat, lng}`. `viewers` = Cognito `sub` of every member of the group, kept up to date by the plan functions on create/join/remove; it's what lets members — and only members — read and subscribe to their group's data.

```ts
const schema = a
  .schema({
    // ---------- custom types ----------
    LatLng: a.customType({
      lat: a.float().required(),
      lng: a.float().required(),
    }),
    Place: a.customType({
      lat: a.float().required(),
      lng: a.float().required(),
      label: a.string().required(),
      nearestStation: a.string(),
    }),
    EmergencyContact: a.customType({ name: a.string(), phone: a.string() }),
    CabInfo: a.customType({
      plate: a.string().required(),
      driverName: a.string(),
      photoKey: a.string(),
      at: a.datetime(),
    }),
    InviteInfo: a.customType({
      token: a.string(),
      groupId: a.id(),
      groupName: a.string(),
      inviterName: a.string(),
      viaName: a.string(),
      memberNames: a.string().array(),
    }),
    CrowdSlot: a.customType({
      from: a.string(),
      to: a.string(),
      groups: a.integer(),
      people: a.integer(),
      level: a.enum(["quiet", "busy", "packed"]),
    }),
    CrowdPulse: a.customType({
      venueLabel: a.string(),
      enoughData: a.boolean(),
      slots: a.ref("CrowdSlot").array(),
      advice: a.string(),
      updatedAt: a.datetime(),
    }),
    ShareView: a.customType({
      name: a.string(),
      status: a.string(),
      lastLocation: a.ref("LatLng"),
      cab: a.ref("CabInfo"),
      buddyName: a.string(),
      buddyPhone: a.string(),
      updatedAt: a.datetime(),
      active: a.boolean(),
    }),

    // ---------- models ----------
    Profile: a
      .model({
        // id = Cognito sub; private to its owner (safetyMode never leaves this model)
        name: a.string(),
        email: a.email(),
        phone: a.phone(),
        home: a.ref("Place"),
        emergencyContact: a.ref("EmergencyContact"),
        consentLocation: a.boolean(),
        consentEmergencySms: a.boolean(),
        safetyMode: a.boolean(),
        owner: a.string(),
      })
      .authorization((allow) => [allow.owner().identityClaim("sub")]),

    Group: a
      .model({
        name: a.string().required(),
        venue: a.ref("Place"),
        venueArea: a.string(),
        nightDate: a.date(),
        nightStart: a.datetime(),
        createdBy: a.id(),
        status: a.enum(["planning", "live", "done"]),
        allowMemberInvites: a.boolean(),
        viewers: a.string().array(),
        members: a.hasMany("Member", "groupId"),
        rides: a.hasMany("Ride", "groupId"),
        events: a.hasMany("GroupEvent", "groupId"),
      })
      .secondaryIndexes((i) => [i("venueArea").sortKeys(["nightDate"])])
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),

    Member: a
      .model({
        // id = `${groupId}#${userId}`
        groupId: a.id().required(),
        group: a.belongsTo("Group", "groupId"),
        userId: a.id().required(),
        name: a.string(),
        invitedBy: a.id(),
        inviteDepth: a.integer(), // 0 creator, 1 friend, 2 friend of friend
        role: a.enum(["driver", "passenger"]),
        seats: a.integer(),
        route: a.json(), // { mode, legs[], durationMin }
        leaveBy: a.datetime(),
        expectedHome: a.datetime(),
        deadline: a.datetime(),
        buddyId: a.id(),
        rideId: a.id(),
        status: a.enum(["out", "on_the_way", "late", "reached", "escalated"]),
        lastLocation: a.ref("LatLng"),
        lastLocationAt: a.datetime(),
        cab: a.ref("CabInfo"),
        reachedAt: a.datetime(),
        scheduleName: a.string(),
        executionArn: a.string(),
        shareToken: a.string(),
        viewers: a.string().array(),
      })
      .secondaryIndexes((i) => [i("userId")])
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),

    Ride: a
      .model({
        groupId: a.id().required(),
        group: a.belongsTo("Group", "groupId"),
        type: a.enum(["car", "cab"]),
        driverId: a.id(),
        passengerIds: a.id().array(),
        dropOrder: a.id().array(),
        etaByMember: a.json(),
        farePerHead: a.float(),
        viewers: a.string().array(),
      })
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),

    GroupEvent: a
      .model({
        groupId: a.id().required(),
        group: a.belongsTo("Group", "groupId"),
        type: a.enum([
          "nudge",
          "buddy_alert",
          "group_alert",
          "emergency_sms",
          "reached",
          "late",
          "sos",
          "vouch",
          "cab",
          "need_ride",
        ]),
        memberId: a.id(),
        at: a.datetime(),
        detail: a.string(),
        viewers: a.string().array(),
      })
      .authorization((allow) => [
        allow.ownersDefinedIn("viewers").identityClaim("sub").to(["read"]),
      ]),

    Invite: a.model({
      // id = token; functions only
      groupId: a.id(),
      inviterId: a.id(),
      depth: a.integer(),
      active: a.boolean(),
    }),
    Share: a.model({
      // id = token; functions only
      groupId: a.id(),
      userId: a.id(),
      expiresAt: a.datetime(),
      active: a.boolean(),
    }),

    // ---- P1 ops ----   (see §7)
    // ---- P2 ops ----   (see §7)
    // ---- planner conversation (P1) ----
  })
  .authorization((allow) => [
    /* allow.resource(fn) for every plan-* and night-* function */
  ]);

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
    apiKeyAuthorizationMode: { expiresInDays: 30 },
  }, // API key only for getShare
});
```

Notes:

- Clients never write models directly except **Profile** (their own). Everything else is written by functions.
- `Invite` and `Share` have no client rules — only functions (schema-level `allow.resource`) can touch them. If Amplify refuses a model with no client rule, give it `allow.ownersDefinedIn('viewers').to(['read'])` with `viewers` never set.
- Emergency contacts, phones and safetyMode live only on Profile; functions read them, members never can.

### Shared TypeScript types (`frontend/src/types.ts`)

```ts
export type LatLng = { lat: number; lng: number };
export type Place = LatLng & { label: string };
export type MemberStatus =
  | "out"
  | "on_the_way"
  | "late"
  | "reached"
  | "escalated";

export interface Profile {
  userId: string;
  name: string;
  email: string;
  phone: string;
  home: Place;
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
  cab?: { plate: string; driverName?: string; photoKey?: string; at: string };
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

## 7. API — GraphQL operations (`client.queries.*`, `client.mutations.*`, `client.models.*`)

All need a signed-in user except `getShare` (API key). Functions throw `Error("CODE: message")`; the UI shows the message.

### Read directly from models (both)

| Use                  | Call                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| My profile           | `client.models.Profile.get({ id: sub })` / `.create` / `.update` (owner only)                    |
| My groups            | `client.models.Member.listMemberByUserId({ userId: sub })` → then `Group.get`                    |
| A group with members | `client.models.Group.get({ id }, { selectionSet: [...] })`                                       |
| Live board           | `client.models.Member.observeQuery({ filter: { groupId: { eq: id } } })` + same for `GroupEvent` |
| Rides                | `client.models.Ride.list({ filter: { groupId: { eq: id } } })`                                   |

### P1 ops (`// ---- P1 ops ----`)

| Op                             | Args → Returns                                                                                        | Function       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- | -------------- |
| query `searchPlaces`           | `q` → `Place[]` (Location Service, biased to Delhi)                                                   | plan-places    |
| mutation `createGroup`         | `name, venue: Place, nightStart` → `Group` (creator as member depth 0, creator invite token, viewers) | plan-groups    |
| query `getMyInvite`            | `groupId` → `String` (my invite link; error if I may not invite)                                      | plan-invites   |
| query `getInviteInfo`          | `token` → `InviteInfo`                                                                                | plan-invites   |
| mutation `joinGroup`           | `token` → `Group` (sets invitedBy, inviteDepth, adds me to every `viewers` list in the group)         | plan-invites   |
| mutation `updateGroupSettings` | `groupId, allowMemberInvites` → `Group` (creator only)                                                | plan-groups    |
| mutation `removeMember`        | `groupId, userId` → `Boolean` (creator only; deactivates their invite, removes from viewers)          | plan-groups    |
| mutation `computePlan`         | `groupId` → `Group` (route, leaveBy, expectedHome, deadline, buddyId for every member)                | plan-compute   |
| query `estimateLeaveBy`        | `venue: Place, homeBy, userIds` → `AWSJSON` (preview, used by the agent)                              | plan-compute   |
| mutation `setDriving`          | `groupId, driving, seats` → `Member`                                                                  | plan-groups    |
| mutation `assignRides`         | `groupId` → `Ride[]`                                                                                  | plan-rides     |
| conversation `planner`         | chat; tools: `searchPlaces`, `estimateLeaveBy`, `getCrowd`                                            | Amplify AI kit |

### P2 ops (`// ---- P2 ops ----`)

| Op                        | Args → Returns                                                                                                                           | Function      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| mutation `startNight`     | `groupId, demoMinutes?` → `Group` (status `live`; one schedule per member at `deadline`, or at now + demoMinutes staggered in demo mode) | night-control |
| mutation `markReached`    | `groupId` → `Member` (delete schedule, stop execution, deactivate share)                                                                 | night-actions |
| mutation `markLate`       | `groupId, minutes` → `Member` (move deadline, recreate schedule, stop execution)                                                         | night-actions |
| mutation `needRide`       | `groupId` → `Member` (event + SMS to drivers with free seats)                                                                            | night-actions |
| mutation `sos`            | `groupId, location: LatLng` → `Boolean` (SMS buddy + emergency contact if consented, with share link)                                    | night-actions |
| mutation `updateLocation` | `groupId, location: LatLng` → `Boolean` (only if consentLocation and not reached)                                                        | night-actions |
| mutation `vouch`          | `groupId, memberId` → `Member` (buddy "with me": status `on_the_way`, deadline +30)                                                      | night-actions |
| mutation `setCab`         | `groupId, plate, driverName?, photoKey?` → `Member` (photo uploaded first with `uploadData` to `cab-photos/{entity_id}/…`)               | night-actions |
| query `getCrowd`          | `groupId` → `CrowdPulse` (members of the group only)                                                                                     | night-crowd   |
| query `getShare`          | `token` → `ShareView` — **API key, public**                                                                                              | night-share   |
| mutation `seedDemo`       | — → `Boolean` (loads `seed_group.json` + `seed_venue_groups.json`, adds the caller to the demo group)                                    | night-seed    |

Step Functions calls **night-escalate** with `{ step, groupId, memberId }`; it's not exposed in GraphQL.

**Contract between journeys:** P2 only reads Member fields `deadline`, `buddyId`, `rideId`, `status`, and Group fields. P1 must have filled `deadline` and `buddyId` before "Start the night". Until then P2 tests with `seedDemo`.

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

### 8.4 Escalation (P2, Step Functions)

Triggered by the member's EventBridge one-time schedule at `deadline`. Input `{groupId, memberId}`. Each step first reloads the member; if `status == reached` → **end**.

1. **Nudge** — in-app event + browser notification + Twilio SMS to the member. Wait 10 min.
2. **Buddy alert** — Twilio SMS + in-app to buddy. status=`late`. Wait 10 min.
3. **Group alert** — in-app to all + Twilio SMS to drivers. Wait 15 min.
4. **Emergency** — only if `consentEmergencySms`: create share token, Twilio SMS to the emergency contact with `/s/<token>` **and a Twilio voice call** reading a short message (`<Say>` TwiML, Hindi/English). status=`escalated`. End.

If a Twilio request fails (undelivered SMS, unverified number), log a GroupEvent `detail: 'sms_failed'` and carry on — in-app alerts still go out.

**Safety mode timings:** deadline = expectedHome + 10 min (not 15); waits are 5 / 5 / 10 min; the emergency SMS includes cab details if recorded.

`late +20` and `vouch` → stop the running execution, update deadline, recreate the schedule.
`reached` → delete schedule, stop execution, set share token inactive, log event.

### 8.5 Agent (P1, Amplify AI kit `a.conversation` + Bedrock)

Model: the **cheapest small model** the Amplify AI kit supports that runs **in ap-south-1** (chosen after the console test, §12). System prompt: plans NYE nights for a friend group in Delhi, always planning backwards from everyone getting home safely; never suggests anyone drive after drinking; returns a `PlanDraft` via the `draft_plan` tool.
Tools (as `a.ai.dataTool` pointing at our queries): `searchPlaces`, `estimateLeaveBy`, `getCrowd`.
The agent ends by writing a plan card (group name, venue, night start, home-by time, notes) in its reply; the Planner page shows **Approve** → calls `createGroup`, then shows the invite link.
**Bedrock budget — hard cap $50 for the whole hackathon:**

- Only the Planner chat uses Bedrock. Nothing else calls a model: no escalation, crowd pulse, seeding or tests.
- `inferenceConfiguration`: `maxTokens: 600`, `temperature: 0.3`; short system prompt; tools return compact JSON.
- Limit **8 messages per conversation** and **3 conversations per user per day**; after that the Planner switches to the form below.
- A **usage counter** (DynamoDB item `BedrockUsage`, updated by a guard function) stops all agent calls once estimated spend reaches **$40**, leaving a margin under $50.
- Develop the Planner UI against a stubbed reply; call the real model only for end-to-end checks and the video.
- Check Settings → Billing → Cost by project daily.

If Bedrock is blocked or the cap is hit: the Planner page becomes a form (venue search + time + home-by) that calls the same `estimateLeaveBy` and `createGroup`; mention the agent as future work.

The night-time "agent" behaviour is the escalation workflow (8.4) — no chat during the night; users only see one-tap buttons. The agent may also call `getCrowd` to suggest a departure slot that avoids the rush.

### 8.6 Friends-of-friends invites (P1)

- Group creator (depth 0) and directly invited friends (depth 1) each get their own invite link. Friends of friends (depth 2) **cannot** invite further — caps the chain at 2 hops.
- Only if the group's `allowMemberInvites` is on (creator can switch it off at any time; that deactivates all non-creator tokens).
- Join page always shows who invited you and through whom.
- Plan tab shows "invited by" for every member; the creator can remove anyone.
- A friend of a friend is a full member: gets leave-by, buddy, rides and escalation like everyone else. Buddy pairing (8.2) prefers pairing a depth-2 member with their inviter when routes allow.

### 8.7 Venue crowd pulse (P2)

- Each group's venue is reduced to `venueArea` (6-char geohash ≈ 1 km) — exact venue and identities are never shared.
- `getCrowd`: query the Group index `venueArea` + `nightDate`, read every group's members' `leaveBy`, count groups and people per 15-min slot from 22:00 to 03:00.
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

Group "NYE @ Hauz Khas", venue Hauz Khas Village, night start 2026-12-31T20:00+05:30. 8 members with homes spread across Delhi (Dwarka, Rajouri Garden, Lajpat Nagar, Saket, Noida Sec 18, Rohini, Mayur Vihar, Gurugram Cyber City). 2 drivers with 3 seats each. Phones = our 2 verified numbers + placeholders.
**Riya** (safety mode on, home in Dwarka, invited directly by the creator) is the demo hero: she takes a cab alone after a driver drops out, records the cab, misses her deadline, and the escalation reaches her buddy and her mother before she taps Reached.
**Demo mode:** `startNight(groupId, demoMinutes)` sets each deadline to a few minutes from now (staggered) so the whole night can be recorded in one go. Load demo data from the hidden `/dev` page (`seedDemo`).

---

## 11. Known risks

| Risk                                                                                            | Handling                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SMS to Indian numbers needs DLT sender registration; Twilio trial only reaches verified numbers | Verify our demo phones in Twilio (max 5). Send one test SMS to an Indian number first; if SMS isn't delivered, use the Twilio voice call + in-app alerts. Mention DLT in the writeup                                                                                                                                 |
| Twilio trial notice at the start of calls/SMS                                                   | Fine for a prototype; trim it from the video                                                                                                                                                                                                                                                                         |
| Mumbai not available on the AWS Free plan (Free plan assigns India to Sydney, no other Regions) | Use an account where `ap-south-1` is selectable (upgraded / advanced features, or an advanced sign-up). Confirm the Region selector shows Mumbai before creating the Amplify app                                                                                                                                     |
| Bedrock overspend                                                                               | Hard cap and usage guard in §8.5; budget alert in Billing if available                                                                                                                                                                                                                                               |
| Cognito phone OTP hits the same SMS rule                                                        | Email + password login in v1                                                                                                                                                                                                                                                                                         |
| Bedrock model access / region                                                                   | Check in the Bedrock console (Mumbai) first; pick a small model the AI kit supports there                                                                                                                                                                                                                            |
| A service is blocked on the Free plan                                                           | Test each in the console first (§12). Location blocked → hardcoded coordinates and travel times for the demo homes. Bedrock blocked → planner form instead of chat. Scheduler/Step Functions blocked → the Live tab checks deadlines in the browser while it's open and calls a `runEscalationStep` mutation instead |
| Slow backend iteration (push → 5–10 min deploy)                                                 | Batch backend changes, build UI locally against your branch backend, test logic in plain TS unit tests before pushing                                                                                                                                                                                                |
| CDK circular dependency between functions and the custom stacks                                 | Put functions that use data in `resourceGroupName: 'data'`; keep night CDK in its own `backend.createStack('night')`                                                                                                                                                                                                 |
| Two people editing `data/resource.ts` / `backend.ts`                                            | Freeze models + backend.ts at setup; only edit your marked section or your own `custom-resources.ts`                                                                                                                                                                                                                 |
| Location privacy                                                                                | Shared only with consent, only until reached, share tokens expire                                                                                                                                                                                                                                                    |
| Crowd pulse revealing who is where                                                              | Area-level geohash, counts only, minimum 3 groups, no names                                                                                                                                                                                                                                                          |
| Friends-of-friends chain growing too far                                                        | Max 2 hops, creator can switch off member invites and remove members                                                                                                                                                                                                                                                 |
| Safety mode outing someone or implying gender                                                   | Opt-in switch, private, no gender field; group only sees ride/buddy outcomes                                                                                                                                                                                                                                         |
| App giving false reassurance                                                                    | Every screen keeps SOS → 112; writeup states AfterParty supports, never replaces, emergency services                                                                                                                                                                                                                 |

---

## 12. Checkpoints

### Step 0 — account + service check (both, console only, ~15 min)

Region **Mumbai (ap-south-1)**:

- [ ] **Region**: the console's Region selector lets you pick Mumbai. If it doesn't, stop and fix the account first (§11)
- [ ] **Amplify**: Create app from the GitHub repo works
- [ ] **Twilio**: create a trial account, verify our demo phones, send one test SMS and make one test call to an Indian number from the Twilio console
- [ ] **Bedrock**: model access / playground chat works; note which models are available
- [ ] **Location Service**: create a place index, search "Hauz Khas Village, New Delhi"
- [ ] **Step Functions** + **EventBridge Scheduler**: consoles open and allow creating a resource
      Anything blocked → use the fallback in §11 and tell the other person.

### Tonight (Dec 17)

- [ ] **Both** — repo restructured to Amplify layout (§4), `auth` + `data` models frozen, Amplify app connected with `main`, `dev-p1`, `dev-p2`; first deploy green; `amplify_outputs.json` downloaded; routes + tab shell running locally
- [ ] **P1** — Profile page (direct model), `searchPlaces`, `createGroup`, invites (`getMyInvite`, `getInviteInfo`, `joinGroup`)
- [ ] **P2** — `seedDemo`, Live tab with `observeQuery`, `markReached` / `markLate`, one escalation step sending a Twilio SMS

### Dec 18

- [ ] **P1** — `computePlan` (leave-by + buddies), rides, safety-mode constraints, women's-coach hint, planner agent
- [ ] **P2** — full escalation (Scheduler → Step Functions → Twilio SMS + emergency call), share page, SOS, vouch, cab, fake call, crowd pulse + CrowdCard, morning summary
- [ ] **Both** — merge to `main`, full night test on both phones in demo mode

### Dec 19–20

UI/UX polish, writeup, demo video (<3 min). Submit before Dec 20 midnight.
