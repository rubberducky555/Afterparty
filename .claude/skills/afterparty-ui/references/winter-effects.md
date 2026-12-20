# Winter effects: exact specs

Every effect is decorative. Give it `aria-hidden="true"` and `pointer-events: none` (except the globe, which is a button), and stop it under `prefers-reduced-motion: reduce`. Build each one as a component in `src/components/` (the `midnight-countdown` branch already has `FestiveEffects.tsx` with `SnowBackdrop`, `StringLights` and `MidnightCountdown`: reuse and restyle those instead of starting over).

## Night sky (dark only)
- The background is `--sky`. Draw stars as one absolutely positioned SVG behind the content (`z-index: -1` inside an `isolation: isolate` root).
- Use about one star per 22 px of page height (30 at least): radius 0.6–1.2 px, white, opacity 0.35–0.7. The stars don't move.
- Light mode has no stars.

## Moon
- A crescent made of two circles: a 13 px circle in `--moon`, covered by an 11.5 px circle in the sky colour, offset by (+6, −5) px.
- It sits at the top right, clear of every control. It appears on Login, Join and My groups only.

## Aurora (dark only; Live and Everyone home only)
- Two wavy SVG bands behind the group header, filled with a horizontal gradient: `--aurora-a` at 22% opacity, then `--aurora-b` at 20%, fading to 0% at both ends. The second band is at 60% opacity.
- There's no blur and no animation.

## Snowfall
- Use 10–22 flakes per screen (a 140 px header strip gets 10). Each flake is a circle of 2–3.5 px in `--snow`, at opacity 0.35–0.7.
- Each flake falls straight down with linear `transform: translateY`. A loop takes 9–18 s, with a random negative delay so the snow doesn't all start together.
- Under reduce motion the flakes stay where they are.
- It appears on Login, Join, the My groups header and inside the snow globe. It never appears on Live, Plan, Rides, Profile, Planner, the Fake call screen or the share page.

## Countdown (My groups and the group header)
- **Target:** the next scheduled party, not New Year (see "Countdown fix" in `feature-inventory.md`).
  - On Home: the soonest upcoming `night_start` among your groups, labelled "<group name> starts in".
  - In a group: that group's `night_start`, labelled "Starts in", until the night begins. Then it becomes a "Night is on" chip, with your Leave by time.
  - With no upcoming party: New Year (`2027-01-01T00:00:00+05:30`), labelled "COUNTDOWN TO 2027 · IST", then "Welcome, 2027 · Stay safe". Hide it after 1 Jan.
- The label is 13 px with letter-spacing 0.14em, in `--warning`. It updates every second, and renders "--" until mounted (to avoid hydration mismatches).
- Four cells show days, hours, min and sec; drop the days cell when it's 0. The numbers are Space Grotesk at 30 px with tabular numbers. The seconds number is in `--warning`, the rest in `--text`.
- Along the top edge runs a 3 px dashed line of lights: dashes of 6 px every 22 px, in `--warning` at 80% opacity.
- On Home, the whole card is a link to that group.

## String of lights (group card on My groups)
- One 10 px bulb per member, spread along a 1 px `--border` wire, followed by the "2/5 home" count.
- A member who is home gets a bulb filled with their colour, a 6 px glow in the same colour and a 2.4 s twinkle (opacity 1 → 0.45 → 1, offset per member). A member who isn't home gets a hollow 1.5 px `--control` ring.

## Growing huddle (Live board header)
- One slot per member, 34 px each.
- A member who is home shows as a PenguinMark wearing their scarf colour. A member who isn't shows as a dashed `--control` outline with their initial.
- When someone taps Reached, their penguin replaces the outline with the `--motion-pop` animation (start 12 px lower at 60% size, after a 350 ms delay).
- On the right: "The huddle grows as friends get home", 13 px, muted.

## Reached: burst and toast (Live)
- Tapping Reached sets your status to home, adds your penguin to the huddle and shows the toast.
- Burst: 12 snowflake icons of 12–18 px in `--snow`. They fly out in a ring 70–114 px wide (squashed to 70% height) over 1.2 s, fading out. They are staggered in steps of 40 ms.
- Toast: "You're home, stay warm" with "Checked in at 1:31 AM · location sharing stopped" under it. It includes a "Board" link and a dismiss button. It enters over `--motion-toast`, and has no confetti and no sound.

## Snow globe (Everyone home)
- A button, labelled "Shake the snow globe", holding a 214 px circle with a 2 px `--info` border at 45% opacity and a `--tint` fill. Inside are:
  - a snow mound: an ellipse in `--penguin-belly` at 90% opacity
  - five penguins (30/38/46/38/30 px) in their scarf colours, each swaying 3 px over 2.8 s, staggered by 0.35 s
  - 16 slow flakes
  - a glass shine: a 3 px white arc at 35% opacity
- The base is 156×26 px in `--raised`, rounded at 6/6/14/14 px.
- Tap: the globe rocks (−7°, 6°, −4°, 2°, 0° over 0.75 s, turning around a point at 50% across and 90% down), and the flakes change to 46 fast ones (2–5 s loops).
- Under it: "Everyone's home", "5/5 home safe by 1:52 AM", then "Tap the globe to shake it" in 13 px muted text.

## Penguin mark
- It's drawn on a 32×32 viewBox: a body ellipse (rx 10, ry 12.5), a belly ellipse, a face with a heart-shaped top, two eyes (r 1.25) that blink every 5.5 s, a triangle beak, and a scarf band with a tail.
- Pose extras are drawn on a −3 −3 40 36 viewBox:
  - **wave:** a raised flipper at 32°
  - **map:** a folded map held across the belly, with a dashed coral route
  - **lantern:** a flipper reaching out to a lantern with a `--lantern` window and a soft 18% halo
