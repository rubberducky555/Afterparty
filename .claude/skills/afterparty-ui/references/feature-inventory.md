# Feature inventory: everything on main that must survive the rebuild

The rule: **the look is replaced, the behaviour is not.** Every control, state and feature below stays, with the same API calls, permissions and safety logic. Only the styling changes to `afterparty-ui`. Before you finish a screen, check its section here and confirm that each item still exists and works.

If you find a control on `main` that isn't listed here, keep it too, and add it to this file.

## App shell (`GroupTabs.tsx` and the shared header)
- Logo linking to `/` (it becomes the penguin mark and "AfterParty").
- Links to My groups (`/`), Planner (`/plan`) and Profile (`/profile`). In the winter top bar these are the logo, a planner button (sparkle icon, `aria-label="Planner"`) and the profile button.
- The SOS button, on every signed-in screen.
- The Plan / Rides / Live tabs (`aria-label="Group sections"`, keyboard-friendly, at least 44 px tall).
- The group header: name, venue, `night_start` and status.
- The countdown (see "Countdown fix" below).

## Home `/`
- Group cards with Planning / Live now / Done status (`STATUS_LABEL`), sorted by `night_start`.
- The empty state (it becomes the penguin mark plus "No groups yet").
- The Create group form: Group name, Venue (PlaceSearch), "Night starts (Delhi time)" and Create group.
- Plan with agent.

## Login `/login`
- The Sign in / Sign up toggle (Sign up adds Name), with all existing error messages.

## Profile `/profile`
- Name, Phone, Home (PlaceSearch) and the emergency contact name and phone.
- The switches: Share live location with my group, Allow emergency SMS/call, Safety mode (private), **Silent SOS (hold 3 s)** and **Appear in Night Wrapped**.
- Save, with its "Saved" confirmation.
- New: the appearance setting (dark or light).

## Planner `/plan`
- PlannerChat: Describe your plan, Fill form, and the turn-limit message.
- PlannerForm: Group name (optional), Venue, Night start (IST), Group size (2–12), Target home by (IST, optional), Safety mode, Build plan, the preview (leave-by times, buddy pairs, ride suggestions, the source note) and Create group from this plan.

## Group · Plan tab
- **LastMetroBanner**, where main shows it.
- CrowdCard.
- Target home by (IST, optional), Recompute plan, and the update-source messages.
- Member rows: leave by, route legs, expected home, buddy, invited by, and the women's-coach hint (only for your own safety-mode metro legs). The creator can remove a member, after a confirmation.
- Invite link, Copy my invite link, and the Members can invite friends switch (creator only), with its help text.
- StartNight (creator only) and its "The night hasn't started yet" state.

## Group · Rides tab
- I'm driving tonight and not drinking, Type, Seats (1–max), Departure time (IST), Area / drop direction, Estimated total fare in ₹ (optional), Start cab pool and Offer car ride.
- Need a ride, and the open ride requests.
- Ride cards with Join ride, Leave ride, Cancel car ride, Free / Full, the fare split and the drop order.

## Group · Live tab
- "Reached home?" (when escalated), with Reached and Late +20.
- Reached, with its "Saving…" / "Reached ✓" states, plus Late +20 and Need a ride.
- **SOS**, with the tap behaviour (alert, then dial) and the **silent SOS press-and-hold (3 s)**: the hold progress, sending without dialling, and Revoke share link.
- The member board: status chips, deadline countdowns, buddies and "With me" (vouch).
- CabAndLocation: I'm in a cab, Cab number plate, Driver name (optional), Share cab details, the live location status and Revoke share link.
- FakeCall: Caller name and the trigger. The call screen itself stays free of anything that reveals it's simulated.
- **LastMetroBanner**.
- **SafeSpotsCard**: loading, error, the list (metro, pharmacy, police) with Open now / Closed, Walking directions ↗ links and Refresh.
- CrowdCard and Updates.
- The "Everyone's home" summary, and **NightWrappedCard** (when everyone is home, or the group is done): the stat tiles, buddy pairs, Show my first name in Night Wrapped, Share Night Wrapped link (with "Creating link…"), the share link field and **Save as image**.

## Public pages
- `/s/:token` (ShareView): every state, including loading, expired or revoked, reached, overdue and last location, with the Open in Maps link and Call 112.
- `/w/:token` (WrappedShareView): the Night Wrapped recap, loading, error and expired or revoked.
- `/join/:inviteToken`: invited by, Join, and "You're already in this group".

## Dev page `/dev`
- "Load demo data as…" and its seeding controls. It only needs to work; restyle it with the base components only.

## Visuals from main that are replaced
- These go: the Midnight Countdown palette and tokens (the old cranberry `--primary` and so on), the `aurora-hero` class, `AfterPartyLogo`, `SnowBackdrop`, `StringLights`, `EmptyGroupsIllustration`, `EmptyRidesIllustration`, `ConfettiBurst` and `FireworksLayer`.
- What replaces them: the winter theme in `afterparty-ui`. Where main fired confetti or fireworks (on Reached, on everyone home, in Night Wrapped), use the snowflake burst, the snow globe, and the moon with light snowfall instead.
- **Save as image** in Night Wrapped draws its own picture. Redraw that image in the winter palette too.

## Countdown fix (the bug on main)
- Main's `MidnightCountdown` always counts to midnight on 1 Jan 2027 IST. It should count to the scheduled party.
- **Inside a group** (the group header): count down to that group's `night_start` while it's in the future. Label: "Starts in · <time> IST". Once the night has started, swap the countdown for a "Night is on" chip (plus "Leave by HH:MM" for you, if you have a leave-by time).
- **On Home:** count down to the soonest upcoming `night_start` among your groups (those with status `planning` and a future start). Label: "<group name> starts in". Tapping it opens that group.
- **With no upcoming party:** fall back to the New Year countdown ("Countdown to 2027 · IST", then "Welcome, 2027 · Stay safe"). Hide it entirely after 1 Jan.
- It's frontend only: both screens already load `night_start`. Render "--" until mounted, to avoid the hydration mismatch Vagisha fixed. Show times in IST.
