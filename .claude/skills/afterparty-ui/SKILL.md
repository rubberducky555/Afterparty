---
name: afterparty-ui
description: AfterParty's winter night UI theme, tokens, components, motion and safety rules. Use for any UI, styling, animation or component work in the AfterParty repo, and read it before running impeccable, Emil Kowalski's skills, transitions.dev, DialKit or Hallmark on AfterParty.
---

# AfterParty UI — winter night

AfterParty gets a friend group home safely after New Year's Eve in Delhi. The UI should feel like a calm, clear winter night: minimal and grown-up, with a few small moments of delight. It must never look childish, cluttered or alarming.

## Order of authority

When rules disagree, the first one wins:

1. **Safety rules** in `SPEC.md` and `docs/DESIGN.md`: SOS on every signed-in screen (including silent SOS), safety mode never shown to others, status never shown by colour alone, location only with consent, Night Wrapped shows opted-in first names only.
2. **Repo rules** in `CLAUDE.md`: tokens and `src/components/ui/` only, no hard-coded colours, smallest text 13 px.
3. **This skill**: the look, tokens, components and motion.
4. **Third-party design skills** (impeccable, Emil Kowalski's skills, transitions.dev, DialKit, Hallmark's audit). They advise. They never replace a token, a safety rule or this skill's winter set. See `references/third-party-skills.md`, which also lists the tools AfterParty deliberately doesn't use.

## Before you change UI

**The look is replaced, the behaviour is not.** Every control and feature on `main` stays (see `references/feature-inventory.md`); only its styling changes.

1. Read `docs/DESIGN.md`, then this file, then the screen's section in `references/build-plan.md` and in `references/feature-inventory.md`.
2. Open `assets/prototype-dark.html` (and `-light`) in a browser. They are the visual reference for every screen: Login, Join, Home, Profile, Planner, Group Plan / Rides / Live, Fake call, Everyone home and Emergency share.
3. Make sure the tokens in `references/tokens.css` are in `src/app/globals.css`. If a token you need is missing, add it there first, then use its class.

## Look

- **Dark is the main theme. Light must also work.** Dark is a winter night sky: navy fading to violet (`--sky`), with faint static stars. Light is a frosty morning: `#F3F6FA` ground with white cards.
- **Type:** Space Grotesk for headings and big numbers (500–700), Inter for everything else (400–600). Use tabular numbers for every time and countdown. The smallest text is 13 px (repo rule), even when the prototype shows 11–12 px.
- **Cards:** solid `--surface`, 1 px `--border`, 16 px radius, 16 px padding. Cards stay solid, even on the sky, so text keeps its contrast.
- **Buttons:**
  - Primary: frost `--primary` with `--on-primary` text, 12 px radius, at least 48 px tall.
  - Secondary: an outline in `--control`.
  - SOS is the only red button.
- **Accent colours:** at most two per screen, plus the member scarf colours.
- **Spacing:** 16 px page gutter, 12 px between cards, 8 px inside groups.

## Member scarf colours

Each member keeps one colour everywhere: avatar ring (2 px), buddy-pair dots, ride-timeline dots, map pins, the penguin's scarf and lights on the progress string. Assign by seat order: `--member-1` … `--member-5`, then repeat. A colour always comes with a name or initial. Never rely on colour alone.

## Components (all in `src/components/ui/`)

- **StatusChip:** icon plus label, never colour alone.
  - Out: snowflake, muted colour.
  - On the way: footprints, info colour.
  - Late: hourglass, warning colour.
  - Home: house, success colour.
  - Not home yet: bell, danger colour with a border. Keep this one plain.
- **Avatar:** initial in the member colour on `--raised`, with a 2 px ring in the member colour.
- **PenguinMark:** a geometric penguin, never cartoonish. It has no blush and no wide grin. Its body is `--penguin-body` (slate in dark mode, navy in light), its belly `--penguin-belly`, its beak amber, its scarf `--scarf` or a member colour. Poses, one per screen at most:
  - wave on Login
  - map on Planner
  - lantern on the Live check-in card
  - plain mark in the header and empty states
- **Toast:** `--raised` card, `role="status"`, an icon in a tinted circle, a title and one muted line. It stays pinned to the top of the screen, below the header.
- **Switch:** a real checkbox with `role="switch"`, 46×28, and a knob that slides in 180 ms.
- **Top bar:** sticky and frosted (`--header` with a 14 px backdrop blur). It gains a soft shadow after you scroll 8 px. It holds the logo, the SOS pill and the profile button.

## Winter set: where each piece goes

The full specs are in `references/winter-effects.md`. Use each piece only where it's listed.

| Piece | Where |
|---|---|
| Night sky, stars | Every dark screen (the background only) |
| Moon | Login, Join, My groups |
| Aurora band | Behind the header on Live and Everyone home only |
| Snowfall | Login, Join, the top of My groups, inside the snow globe |
| Countdown to the next scheduled party (New Year as the fallback) | Top of My groups, and the group header before the night starts |
| String of lights ("2/5 home") | Group cards on My groups |
| Growing huddle | Live board header |
| Reached: snowflake burst and "You're home, stay warm" toast | Live, on tapping Reached |
| Snow globe (tap to shake) | Everyone home |
| Moon, light snowfall, huddle | Night Wrapped card and the `/w/:token` page |

**Calm zones get no winter decoration and no playful motion:** the SOS flow (including the silent SOS hold), the Fake call screen (it must look exactly like the phone's own call screen), the `/s/:token` emergency share page and the escalation warning card.

## Motion

| Token | Value | Use |
|---|---|---|
| `--motion-press` | 120 ms ease | button scale to 0.97 |
| `--motion-switch` | 180 ms ease | switch knob |
| `--motion-toast` | 350 ms ease-out | toast entering |
| `--motion-page` | 380 ms cubic-bezier(.2,.8,.2,1) | screen entering: fade plus 18 px slide |
| `--motion-pop` | 550 ms cubic-bezier(.2,1.4,.4,1) | a penguin joining the huddle |
| burst | 1.2 s ease-out | Reached snowflakes (12 flakes) |
| ambient | 2.4–18 s loops | blink, twinkle, sway, snowfall |

- Animate only `transform` and `opacity`.
- Ambient loops must be slow and small: a sway of 3 px at most, a blink every 5 s or more.
- Every animation stops under `prefers-reduced-motion: reduce`. Give each element its finished look in its own style. Nothing starts hidden and waits for an animation to show it.
- Scrolling: native touch scrolling. Use `overscroll-behavior: contain` on scroll areas, a sticky header, and no scroll-jacking on phones.

## Never do

- Purple-to-blue gradient washes on cards or buttons. The only gradients are the sky and the aurora.
- Emoji used as icons or decoration.
- Glows, neon, heavy shadows or glassmorphism on cards. The frosted header is the only blur.
- A coloured strip down the left edge of a card.
- Three identical cards in a row as a layout crutch.
- Cartoon mascots, blush cheeks, bouncing text or confetti.
- Red anywhere except SOS, danger states and the Not home yet chip.
- Raw hex colours or Tailwind palette classes in components.
- Text under 13 px, tap targets under 44 px, or text contrast under 4.5:1.
- A fake phone status bar, or anything on the Fake call screen that shows it's simulated.
- Motion on keyboard shortcuts, tooltips, form typing or the SOS flow.

## Done checklist

- [ ] Every item for this screen in `references/feature-inventory.md` still exists and works.
- [ ] `npm run build` passes and `npm run lint` is clean.
- [ ] Checked at 390 px wide, in dark and light.
- [ ] Only token classes are used. Any new token went into `globals.css` first.
- [ ] Every status shows an icon and a label.
- [ ] SOS is reachable on every signed-in screen.
- [ ] Reduce motion stops all animation, and the screen still looks complete.
- [ ] Contrast is 4.5:1 for text and 3:1 for control outlines.
- [ ] No winter decoration in the calm zones.
- [ ] `/hallmark audit` passes for the screen: no Floor issues, and any Reflex issue you kept has a stated reason.
- [ ] If a third-party skill was used: its suggestions were checked against this file, and any conflicts were resolved in this file's favour.

## Files

- `references/tokens.css`: dark and light tokens using the repo's names, ready for `globals.css`.
- `references/winter-effects.md`: exact specs for each winter piece.
- `references/third-party-skills.md`: when and how to use impeccable, Emil's skills, transitions.dev, DialKit and Hallmark on AfterParty, and which tools not to use.
- `references/feature-inventory.md`: every control and feature on `main` that must survive, the visuals that are replaced, and the countdown fix.
- `references/build-plan.md`: the order to build the screens in, what each screen needs, and the backend gaps to hand to the backend owner.
- `assets/prototype-dark.html`, `assets/prototype-light.html`: the click-through visual reference.
