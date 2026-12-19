# CLAUDE.md — AfterParty

## Before anything
- **Read SPEC.md first**, every session. It is the source of truth; update it first when a decision changes. Build steps are in SPEC §12; do one step per session unless told otherwise.

## Never run
- `aws`, `aws amplifygen3`, `amplifygen3`, `ampx`, or any `npm create` / `npx create-*` scaffolder. There are no CLI credentials, and nothing may wait for input.
- Write config files by hand instead. Docs: https://docs.aws.amazon.com/amplify/latest/userguide/ (the **new** AWS Amplify, not Gen 2).

## Deploy
- Deploy = **merge `dev` into `main` and push**. Amplify builds both branches on push (`dev` → preview, `main` → production).
- Day-to-day work happens on `dev`. Merge to `main` only when a full flow works (SPEC §3a).

## UI
- Use the **design tokens** (`src/app/globals.css`) and the shared components in **`src/components/ui/`** (Button, Card, Input, Switch, StatusChip) only.
- No hard-coded colours: no `gray-*`, `black`, `white`, `red-*`, hex values, etc. Use token classes: `bg-background`, `bg-surface`, `text-text`, `text-muted`, `bg-primary` / `text-on-primary`, `text-success`, `text-warning`, `text-danger`, `border-border`, radius `rounded-sm|md|lg`, spacing `p-space-xs|sm|md|lg|xl` (and `gap-space-*`, `mt-space-*` etc.). Never name a token `--spacing-sm|md|…`: it collides with container widths (`max-w-md` must stay 28rem).
- Need something new? Add a token or a `ui/` component first, then use it.

## Workflow
- **Commit after each step** with a clear message. Run `npm run build` and fix errors before committing.
- Commit messages: no Co-Authored-By trailers.
- Browser code reads data with `backend()` from `src/lib/backend.ts` (RLS applies); route handlers write with `serverBackend()` from `src/lib/backend.server.ts` after checking the user with `getUser()` from `src/lib/auth.ts`.
- Anything that touches the backend is tested on the deployed `dev` preview, not locally.
