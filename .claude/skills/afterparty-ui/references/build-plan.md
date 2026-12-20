# AfterParty frontend build plan

Build on a branch made from `main`: it has every feature, including Vagisha's safe spots, last-metro warning, silent SOS and Night Wrapped. Build one step per Claude Code session, in this order. It follows the order in `docs/DESIGN.md`, with the winter theme added. The visual reference for each screen is `assets/prototype-dark.html` (and `-light`): open the screen named in brackets. Keep every existing behaviour, API call and safety rule: `references/feature-inventory.md` lists every control on main that must survive. This plan changes the look and adds frontend-only touches, nothing else.

## Step 1: foundation
- Put `references/tokens.css` into `src/app/globals.css`: the dark `:root`, the light `:root[data-theme="light"]`, the new `@theme inline` lines, and the body background set to `var(--sky)`.
- In `src/app/layout.tsx`, load Inter (`--font-inter`) and Space Grotesk (`--font-space-grotesk`) from `next/font/google` with the `latin` and `latin-ext` subsets, replacing Figtree and Bricolage. Check that ₹ still renders.
- Restyle `src/components/ui/` to this skill: Button (press scale), Card (16 px radius), Input, Select, Switch (`role="switch"`, sliding knob), Tabs (underline on the active tab) and StatusChip (the winter icons: snowflake, footprints, hourglass, house, bell).
- Add the new snowflake, footprints, hourglass and house icons to `ui/icons.tsx`.
- Add these new `ui/` components:
  - `Avatar`: an initial with a ring in the member colour, from seat order.
  - `PenguinMark`: with `pose` (none, wave, map or lantern) and `scarf` props.
  - `Toast`: `role="status"`.
  - `MemberLights`: the string of lights.
- Restyle `src/components/FestiveEffects.tsx` (already on main) and add what's missing, so you have `NightSky`, `Moon`, `Aurora`, `Snowfall`, `MidnightCountdown`, `StringLights`/`MemberLights`, `Huddle` and `SnowGlobe`, built to `references/winter-effects.md`. Remove the uses of `ConfettiBurst` and `FireworksLayer`, and replace `EmptyRidesIllustration` and `EmptyGroupsIllustration` with the penguin mark.
- Main has no light theme yet: add the `:root[data-theme="light"]` block from `references/tokens.css`.
- Main has no `Tabs` or `icons` in `ui/`: add them (the group tabs and status icons need them).
- Add a line to the UI section of `CLAUDE.md`: "For any UI work, use the afterparty-ui skill in .claude/skills/afterparty-ui."

## Step 2: app shell [any group screen]
- A sticky, frosted top bar on every signed-in screen: the penguin mark and "AfterParty" (linking home), the SOS pill (the existing `SosButton` logic: alert, then `tel:112`) and a profile button. **SOS must be on every signed-in screen.**
- A group header on `/g/:groupId`: the group name, venue, date and time, and the member count, with the countdown to this group's `night_start` (or a "Night is on" chip once it starts) and the Plan / Rides / Live tabs below.
- Keep main's nav links (My groups, Planner, Profile) in the top bar: the logo, a planner button and the profile button. Keep `LiveTab` mounted when switching tabs (see `docs/DESIGN.md`).
- Screens enter with `--motion-page`. Scroll areas get `overscroll-behavior: contain`. The top bar gains a shadow after you scroll 8 px.
- An appearance setting: dark by default; light sets `data-theme="light"` on `<html>`. Store it in `localStorage` and put the control on `/profile` (see step 9). Set it before the page paints (a small inline script in `layout.tsx`) so there's no flash of the wrong theme.
- Keep main's responsive layout: phone first at 390 px, and the wider tablet and desktop layout Vagisha added still works.

## Step 3: Live tab [Group · Live, Live · everyone home, Fake call]
- The "Reached home?" card (shown when `escalation_step > 0`) holds the lantern penguin, Reached and Late +20.
- A "Sharing live location" strip: who can see it, and that it stops on Reached.
- The board: an "N/M home safe" title, the growing huddle, then one row per member with avatar, name, countdown or overdue time, buddy and StatusChip. A buddy sees "With me".
- Buttons: Reached, Late +20, Need a ride and SOS. A "Getting home" card with I'm in a cab (highlighted when safety mode is on) and Fake call, the caller name, the Cab & live location card, a compact CrowdCard, and Updates.
- Reached: the snowflake burst, the "You're home, stay warm" toast and the huddle pop.
- When everyone is home: the Everyone home state with the snow globe (tap to shake) and the list of home times. The aurora shows behind the header on this tab only.
- **Silent SOS (main):** when it's on in Profile, press-and-hold on SOS for 3 s sends the alert without dialling. Show the hold as a ring filling around the SOS button, with no sound and no vibration text. Keep the normal tap working. It's a calm zone, so no winter decoration.
- **Safe spots (main, `SafeSpotsCard`):** a card listing nearby metro, pharmacy and police, with Open now / Closed chips and Refresh. Style it like the other Live cards: icons per type, no decoration.
- **Last metro warning (main, `LastMetroBanner`):** a warning-tint banner, with no animation, shown where main shows it (Plan and Live).
- **Night Wrapped (main, `NightWrappedCard`):** in the Everyone home state, below the snow globe. Stat tiles (Home safe, Check-ins, Rides shared, Est. saved) in Space Grotesk, buddy pairs with member-colour dots, the "Show my first name in Night Wrapped" switch and Share Night Wrapped link. This is a celebration surface: the moon and light snowfall are allowed here.
- FakeCall: a plain screen that looks like the phone's own call screen, with nothing that reveals it's simulated. Accept shows a call timer. Calm zone: no winter decoration.

## Step 4: emergency share page `/s/:token` [Emergency share]
- A calm zone. Show the name, a "Not home yet" chip, the deadline and overdue time, last seen, the last known location, cab details, the buddy with a Call button, and Call 112.
- A resolved "Reached home ✓" state. The line "Sharing stops once <name> taps Reached home". "AfterParty supports, never replaces, 112."
- The location pin is in the member's colour. The page has no snow or sky decoration beyond the plain dark background.

## Step 4b: Night Wrapped share page `/w/:token` (main)
- A public recap page: the night sky, the moon and light snowfall, the penguin huddle, the stat tiles and the buddy pairs. It shows first names of opted-in members only, never phones, locations or alerts. Include a "Link expired or revoked" state.

## Step 5: Plan tab and CrowdCard [Group · Plan]
- CrowdCard: one line of advice, plus 15-minute slot bars (quiet, busy, packed) with a legend. Tapping a slot shows its advice. Below that, the Reached / Late / Still out counts and the anonymous-totals line. **Backend gap:** the crowd API currently returns totals only. Until the backend owner adds per-slot counts, show the totals alone.
- The "Leave-by & buddies" heading, Target home by with Recompute plan (the icon spins), and the update-source line.
- Member cards: avatar, LEAVE BY time, route pills (walk, metro, cab, car), home time, buddy and "invited by". The women's-coach hint shows only for your own safety-mode metro legs.
- An Invite friends card: the link, a Copy button ("Copied" for 2 s) and the creator-only "Members can invite friends" switch.
- StartNight: the penguin mark, "The night hasn't started yet" and Start the night.

## Step 6: Rides tab [Group · Rides]
- An offer form: the sober-driver switch (it enables Offer car ride), Type, Seats, Departure time, Area and Fare. Then Start cab pool and Offer car ride.
- A Need a ride card.
- Ride cards: an icon, a title, the departure time, and a "1 free" or "Full" chip or a per-head fare. A drop-order timeline with dots in member colours. Join and Leave buttons.

## Step 7: Join `/join/:inviteToken` [Join]
- The moon and snowfall. A card with "Join group", the group name, venue and time, overlapping avatars, "Invited by X (friend of Y)" and Join. A note for new users that profile setup comes next.

## Step 8: Planner `/plan` [Planner]
- The title row with the map penguin. Quick-fill with AI (optional), the form (including the safety mode switch and its hint), and Build plan.
- The preview: leave-by times, buddy-pair chips with member-colour dots, ride suggestions, and Create group from this plan.

## Step 9: Profile `/profile` [Profile]
- Name, phone and home. An Emergency contact card. The two consent switches with their help text. The silent SOS switch from main (press-and-hold SOS), with its help text. A Safety mode card in the info tint, marked private. The appearance setting from step 2. Save.

## Step 10: Login `/login` [Login]
- The moon, snowfall and the waving penguin. The tagline. Sign in and Sign up tabs (Sign up adds Name). "AfterParty supports, never replaces, 112."

## Step 11: Home `/` [Home]
- "My groups", the countdown to the next scheduled party (see the countdown fix in `feature-inventory.md`), then group cards with Live now / Planning / Done chips, MemberLights for live groups, Plan with agent and Create group. The empty state is the penguin mark and "No groups yet".

## Step 12: whole-app pass
- Run `/impeccable audit` on the whole app, then Emil's `mobile-native` and `animation-performance`, then `/hallmark audit` on each route.
- Check reduce motion and light mode everywhere, at 390 px.
- Update SPEC.md §13 (progress) and `docs/DESIGN.md` (Emil's `learn-taste` rules).

## Backend gaps for the backend owner (don't build these in the frontend)
- Per-15-minute slot counts for CrowdCard (the slot bars).
- Buddy phone and a last-location map on `/s/:token`, if the share API doesn't already return them (`docs/DESIGN.md` says to list these rather than build them).
- Member seat order for scarf colours: use the order members are returned in. No backend change unless that order isn't stable.
