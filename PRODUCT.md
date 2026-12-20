# Product

<!-- impeccable:product-schema 1 -->

Product truth for design work. `SPEC.md` is the source of truth for behaviour and wins if the two disagree. The look lives in `docs/DESIGN.md` and the `afterparty-ui` skill.

## Platform

web

## Users

**Primary: the friend travelling home alone.** Told through Riya, crossing Delhi after New Year's Eve: 1:30 AM, in a cab or past the last metro, tired, one-handed, low battery, in a dark car. Her job is to get home and let people know, with as little effort as possible. When design choices conflict, she wins.

**Secondary:**

- **Group creator:** plans the night, invites people, starts the night, watches that everyone gets home.
- **Buddy:** gets the alert when their friend misses a check-in, and calls them or marks "With me".
- **Sober driver or cab-pool member:** offers or joins seats, and needs the drop order and fare split.
- **Emergency contact:** usually family and not a user of the app. Opens a public link from an SMS, worried, with no account and no context.
- **Hackathon judges:** see the product through a short demo and the writeup.

## Product Purpose

Every NYE plan ends at midnight. AfterParty ends when the last friend reaches home.

It plans a friend group's night backwards from getting home (leave-by times, buddies, shared rides), then watches each person's deadline. If someone doesn't check in, it alerts people in order without anyone having to notice: the member, their buddy, the group, then their emergency contact if they consented.

**Success:**

1. Now: a convincing two-phone demo of Riya's night for Winter Hacks (submission Dec 20, 2026).
2. Next: real friend groups using it on New Year's Eve and on nights out after that. A hackathon shortcut must not block real use.

## Positioning

> "She shouldn't have to text 'reached' to five people and hope someone notices if she doesn't. AfterParty notices for her."

Group planners stop at the venue, and location sharing needs someone to be watching. AfterParty treats a *missed* check-in as the signal and escalates by itself, even with every tab closed (this needs the once-a-minute scheduler to be running).

## Operating Context

- A mobile website, opened from an invite link, an SMS link or the home page. No install and no push notifications.
- **Before the night:** create a group or use the planner, invite friends, compute leave-by times and buddies, arrange rides.
- **During the night:** the Live tab. Reached ✓, Late +20, Need a ride, I'm in a cab, With me, Fake call, SOS.
- **After:** the "Everyone's home" summary and the opt-in Night Wrapped recap.
- **Outside the app:** SMS and a Hindi-then-English voice call through Twilio, and the public `/s/:token` page.
- Delhi NCR only: IST times, Delhi Metro stations, rupee fares, emergency number 112.

## Capabilities and Constraints

**Escalation:** nudge → buddy alert → group alert → emergency SMS and call. The emergency step runs only with consent. Safety mode shortens the waits. Reached ✓ stops everything.

**SOS:** a tap alerts the buddy and the consented emergency contact, then dials 112. Silent SOS (opt-in, hold 3 s) sends the alert without dialling and stays hidden from the sender's own feed.

**Privacy and safety rules that can't be traded for design:**

- SOS is reachable on every signed-in screen.
- Safety mode is private. Others see only its effects, such as who rides with whom, never the label.
- No gender is asked for, stored or implied.
- Location is shown only with consent. Only the latest point is kept, it expires, and sharing stops on Stop or Reached ✓.
- A member's consent choices are never revealed to the group.
- The public share page shows name, status, deadline and consented location. No phone numbers.
- Crowd pulse shows area-level counts only, never names, groups or exact venues, and never connects strangers.
- Night Wrapped names only people who opted in, by first name.
- Nothing on the Fake call screen may reveal that it is simulated.
- Invites stop at two hops: creator, friend, friend of a friend.
- Estimated routes, sample homes and demo data are labelled as such.
- Never suggest driving after drinking. Drivers confirm they are not drinking.

**Technical constraints:**

- Next.js on the new AWS Amplify, with a Postgres backend. There is no local backend, so anything with data is tested on a deployed site.
- The Live tab polls every 5 s. Unmounting it stops location sharing and cancels a fake call.
- Amazon Location and Bedrock may be unavailable, so the offline place list, estimated routes and planner form must be complete paths of their own.
- On the Twilio trial, SMS and calls reach verified numbers only. Production SMS in India needs DLT sender registration.

**Terms, used consistently:** Reached, Late +20, Need a ride, With me, I'm in a cab, Leave by, Buddy, Safety mode, Silent SOS, Fake call, Night Wrapped, Start the night.

**Out of scope:** matching strangers, voting, general cost splitting, judging how drunk anyone is, native apps, web push.

**Undecided:** which cities come after Delhi, and how the product is positioned outside New Year's Eve.

## Brand Commitments

- **Name:** AfterParty.
- **Line:** "Every NYE plan ends at midnight. Ours ends when the last friend reaches home."
- **Voice:** calm, warm and practical. Plain words and clear next steps. Never fearful, scolding or alarmist, including during escalation.
- Women's safety leads the story, and the features work for everyone.
- AfterParty supports 112 and never replaces it. Don't use government logos, emblems or styling.
- No logos, names or copied layouts from other products.

## Evidence on Hand

- `data/seed_group.json`: the 8-member Delhi demo group, including Riya and Aman. Fictional.
- `data/seed_venue_groups.json`: synthetic crowd data, always labelled "Demo data".
- `data/metro_last_trains.json` and `data/places_delhi.json`: hand-made Delhi data, used for estimates.
- `WRITEUP.md`: architecture, privacy decisions, limits and the demo script.
- `TWO_PHONE_TEST.md`: the two-phone test script.

**We don't have, so never invent:** user numbers, testimonials, press, partners, safety outcomes or crime statistics. Use a statistic only with a cited source.

## Product Principles

1. **Silence is the signal.** The app does the noticing. Don't design flows that depend on a tired person remembering something, or on a friend watching a screen.
2. **One tap at 1:30 AM.** The next safe action must be obvious and reachable one-handed, half-asleep, in a dark cab.
3. **Calm gets people home.** Say what happened, who knows and what to do next. Alarm is reserved for real danger.
4. **Protect without exposing.** Safety features must not reveal who uses them, what they consented to, or where they are beyond what they agreed to share.
5. **Never reassure falsely.** Show stale locations, estimates, failed messages and missing data as what they are.

## Accessibility & Inclusion

- **Standard:** WCAG 2.2 AA.
- **Project rules on top:** tap targets at least 44 px, text at least 13 px, status never shown by colour alone, every animation stops under reduced motion.
- Must work one-handed at 390 px, in dark and light.
- **Language:** the UI is in English. Hindi and Hinglish appear only in emergency messages and calls.
