# AfterParty — Design brief (frontend / UI polish, step 13)

## Feeling
Calm, warm, practical, built for a phone at 1:30 AM. Never alarmist, never "danger app" red everywhere. The hero is Riya getting home safely across Delhi after NYE. Mobile-first at 390 px, one-handed use, big tap targets (min 44 px), high contrast, readable in a dark cab. Dark theme is the main one; light must still work.

## Inspiration — take the pattern, never copy brands
Use these as UX patterns only. No logos, names, brand colours, icons or exact layouts from any of them.

- bSafe → FakeCall: discreet trigger, 10 s delay, OS-style full-screen incoming call. Remove the "Simulated local call" text: nothing on the call screen may reveal it's fake. Thumb-friendly safety drawer on LiveTab.
- Apple Check In → calm consent copy on /profile; progressive, non-alarmist escalation states on LiveTab (each step clearly worded, no panic).
- Noonlight → SosButton: persistent, calm, clearly the most important control; pairs tel:112 with app alerts without panic framing.
- 112 India (ERSS) → grounded emergency framing; disclaimer "AfterParty supports, never replaces, 112". Do NOT use any government logo, emblem or styling.
- Safecity → practical, non-fear-mongering tone for any safety notes.
- Life360 → LiveTab member rows: scannable, status chip, deadline countdown, inline "With me" action.
- Find My → clear "sharing location" indicator: who can see it, and that it stops on Reached ✓.
- Uber Share Trip Status → /s/:token: single-purpose layout, cab details, a resolved "Reached home ✓" state.
- Citymapper → PlanTab: compact multi-leg route pills, bold "Leave by" header, women's-coach hint (private, only for the member's own safety mode).
- Google Maps Popular Times → CrowdCard: 15-min slot bars (quiet / busy / packed), one-line timing advice, anonymous counts only.
- BlaBlaCar → RidesTab: driver/cab cards with seat counts and a vertical drop-order / ETA timeline.
- Splitwise → small per-head fare badge on ride cards, no clutter.
- Partiful → /join/:inviteToken: low-friction card, member previews, "Invited by …" context.
- Wanderlog → /plan: structured plan draft card; RidesTab route-map + drop-order pairing.

## Rules that must not break
- All §13 Gotchas in SPEC.md (spacing tokens --spacing-space-*, raw radius tokens --corner-*, no AWS SDK in browser code).
- CLAUDE.md: token classes only, no hard-coded colours, add a token or ui/ component before using something new.
- Safety mode is never shown to other members. No gender anywhere.
- Never show a location without consent_location. Never reveal someone's consent settings in the feed.
- SOS (tel:112) reachable from every signed-in screen, not just Live.
- Don't unmount LiveTab casually (it stops location sharing and cancels a fake call).
- Status must not rely on colour alone: chips also have a label and/or icon.

## Order of work (one phase per session, npm run build must pass, then stop)
1. Palette + type + tokens in globals.css (dark + light), then ui/ components (Button, Card, Input, Select, Switch, StatusChip, add Tabs). Replace raw <button>s in login, GroupTabs, PlaceSearch.
2. App shell: max width + group header with name on every tab; SOS on every signed-in screen.
3. LiveTab (the demo screen): member rows, escalation states, safety drawer, location-sharing indicator, FakeCall fix.
4. /s/:token share page.
5. PlanTab + CrowdCard, then RidesTab.
6. /join, /profile, /plan, /login, home.
Anything that needs backend changes (e.g. buddy details or a map on the share page): list it for rubberducky instead of building it.
