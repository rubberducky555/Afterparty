# Using the third-party design skills on AfterParty

These skills give general design and motion advice. `afterparty-ui` holds AfterParty's own decisions. Run them under it: read `afterparty-ui` first, then judge their output against it. If a suggestion conflicts with a token, a safety rule or the winter set, keep AfterParty's rule and say which suggestion you skipped and why.

## impeccable (pbakaus/impeccable): review and polish
- **First run:** `/impeccable init`. When it writes `PRODUCT.md`, base it on `SPEC.md` §0–1 (women's safety first; calm, practical tone) and don't invent features.
- **Never** let `/impeccable document` or `extract` overwrite `docs/DESIGN.md` or this skill. If it wants a `DESIGN.md`, point it at `docs/DESIGN.md` and add to it.
- **Good fits:**
  - `critique` and `audit` on one screen at a time
  - `polish` and `harden` (error, empty and loading states)
  - `clarify` (copy)
  - `adapt` (390 px and up)
  - `typeset` (inside Space Grotesk and Inter only)
- **Use with care:** `bolder`, `colorize`, `delight`, `overdrive` and `animate`. Never use them on SOS, the Fake call screen, `/s/:token` or the escalation card. Anywhere else, only within the winter set and the "Never do" list.
- If its slop detector flags something on the "Never do" list, fix it. If it flags the sky gradient or the aurora, those are intended: leave them.

## Emil Kowalski's skills (emilkowalski/skills): motion craft
- **Best fits for AfterParty:**
  - `review-animations` and `improve-animations`: check our motion against his rules. Keep our motion tokens unless he finds a real bug.
  - `find-animation-opportunities`: only add motion that clears the "Never do" list and isn't in a calm zone.
  - `remove-animations`: welcome, especially for motion on SOS, forms and tooltips.
  - `choreograph`: for the Reached burst and toast and the huddle pop.
  - `mobile-native`: AfterParty is a mobile web app (100vh bug, safe areas, tap highlight, input zoom).
  - `break-ui`: long Hindi or English names, 12 members, empty groups, no buddy.
  - `animation-performance`: check `transform` and `opacity` only.
- **`learn-taste`:** at the end of a session, add its rules to `docs/DESIGN.md` under a "Taste rules" heading, never to a new root `DESIGN.md`.
- **Skip:** `animate-expo` (we're not React Native) and `pick-ui-library` (don't add UI libraries; we use `src/components/ui/`). Use `ask-sonner` only if we decide to use Sonner, and then restyle it to match our Toast spec.

## transitions.dev (Jakubantalik/transitions.dev): ready-made transitions
- Use `transitions review` (read-only) to find hardcoded durations and ad-hoc keyframes.
- Use `transitions refine` (read-only) to suggest motion tokens. Map its suggestions onto our `--motion-*` tokens instead of adding a second scale. If one of its durations is clearly better, change the token in `globals.css` and in `afterparty-ui`, in the same commit.
- `transitions apply`: for tabs (Plan/Rides/Live), sheets, dropdowns and the page enter. Make sure each result respects reduce motion and uses our tokens.
- Never apply transitions to the SOS button or the Fake call screen.

## DialKit (dialkit.dev): live tuning in development only
- Use it to tune values by feel:
  - snowfall speed and count
  - aurora opacity
  - toast and pop timing
  - the globe's rock angle
  - huddle sway
- **Development only.** Import it and render `<DialRoot />` only when `process.env.NODE_ENV === "development"`. It must never ship to the `dev` or `main` builds.
- Once you have values you like, copy them into the tokens or this skill's specs and remove the dials. Never leave DialKit as the source of a value.
- Setup is from the package docs: `npm install dialkit`, `import 'dialkit/styles.css'`, and its Next.js plugin if you want edits saved to code. Follow dialkit.dev/agent for the current steps.

## Hallmark (nutlope/hallmark): the final check only
- Use `/hallmark audit <path>` as the last check on a finished screen. Fix every Floor issue. A Reflex issue may stay only if you give a reason from this skill (for example, the sky gradient and the aurora are intended).
- **Never** run `/hallmark redesign` on AfterParty, and never pick one of its themes. They would replace the winter theme.
- Its photo features aren't used: AfterParty has no photos.
- Its browser checks need `puppeteer-core` and Chrome. Without them, run the static checks anyway.

## Tools AfterParty deliberately doesn't use
- **unslop:** it does the same job as impeccable and proposes its own design direction. Use impeccable instead.
- **Astryx (Meta):** a full React design system on StyleX. It would replace `src/components/ui/` and the Tailwind tokens.
- **Hairline:** isometric line figures. A second illustration style would compete with the penguin mark.
- **21st.dev MCP:** don't install catalog components. They bring their own styles. Browsing it for ideas is fine, as long as you rebuild what you like with `src/components/ui/` and the tokens.
- **Any new UI library:** use `src/components/ui/` and add components there.

## Suggested order for one screen
1. `afterparty-ui`: build it to spec, from its section in `references/build-plan.md`.
2. `/impeccable critique <screen>`, then fix what's real.
3. Emil's `review-animations`, then `transitions review`.
4. DialKit, if the timing feels off. Then hard-code the values you settle on and remove the dials.
5. Emil's `break-ui`, then `/impeccable harden`.
6. `/hallmark audit <path>`, then the `afterparty-ui` done checklist.
7. At the end of the session: Emil's `learn-taste`, adding new rules to `docs/DESIGN.md`.
