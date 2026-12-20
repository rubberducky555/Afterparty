# CLAUDE.md — AfterParty

## Before anything
- **Read SPEC.md first**, every session. It is the source of truth; update it first when a decision changes. Build steps are in SPEC §12; do one step per session unless told otherwise. **Progress, deploy flow and known gotchas are in SPEC §13**: read it before coding and update it at the end of each step.

## Never run
- `aws`, `aws amplifygen3`, `amplifygen3`, `ampx`, or any `npm create` / `npx create-*` scaffolder. There are no CLI credentials, and nothing may wait for input.
- Write config files by hand instead. Docs: https://docs.aws.amazon.com/amplify/latest/userguide/ (the **new** AWS Amplify, not Gen 2).

## Deploy
- Deploy = **merge `dev` into `main` and push**. Amplify builds both branches on push (`dev` → preview, `main` → production).
- Day-to-day work happens on `dev`. Merge to `main` after each step once the build passes (SPEC §13).
- Never push or merge unless asked.
- Test on the deployed site in an incognito window. `dev` and `main` have separate databases and users.

## UI
- For any UI work, read docs/DESIGN.md first and use the afterparty-ui skill.
- Use the **design tokens** (`src/app/globals.css`) and the shared components in **`src/components/ui/`** (Button, Card, Input, Switch, StatusChip) only.
- No hard-coded colours: no `gray-*`, `black`, `white`, `red-*`, hex values, etc. Use token classes: `bg-background`, `bg-surface`, `text-text`, `text-muted`, `bg-primary` / `text-on-primary`, `text-success`, `text-warning`, `text-danger`, `border-border`, radius `rounded-sm|md|lg`, spacing `p-space-xs|sm|md|lg|xl` (and `gap-space-*`, `mt-space-*` etc.). Never name a token `--spacing-sm|md|…`: it collides with container widths (`max-w-md` must stay 28rem).
- Need something new? Add a token or a `ui/` component first, then use it.

## Workflow
- **Commit after each step** with a clear message. Run `npm run build` and fix errors before committing.
- Commit messages: no Co-Authored-By trailers.
- Browser code reads data with `backend()` from `src/lib/backend.ts` (RLS applies); route handlers write with `serverBackend()` from `src/lib/backend.server.ts` after checking the user with `getUser()` from `src/lib/auth.ts`.
- Anything that touches the backend is tested on a deployed site, not locally: there is no local backend.
- Keep AWS SDK imports in server-only files (`import "server-only"`), never in a file that browser code imports.
- Never log request cookies: they hold the user's session.

## Database
- Schema changes = a **new** file `migrations/<14-digit UTC timestamp>_<description>.sql` that sorts after the existing ones. Never edit, rename or delete an applied migration.
- Every new table: RLS on, policies and grants in the same migration. User ids are `text`, compared with `(select auth.uid())`.
