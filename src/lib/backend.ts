// SDK clients for the Amplify backend (SPEC §3, docs: backend-server-code.md, backend-keys.md,
// ssr-amplify-support.md, backend-auth-server-side.md).
//
//  - backend()        browser only. Publishable key + the signed-in user's token → RLS applies.
//  - serverBackend()  route handlers only: see ./backend.server.ts (kept in its own file so the AWS
//                     credential chain never gets bundled into browser code).
import { createClient } from "@aws-amplifygen3/backend-client-js";

type BackendClient = ReturnType<typeof createClient>;

let browserClient: BackendClient | undefined;

/**
 * The browser client, acting as the signed-in user (or `anon` before sign-in).
 * Call only from browser code (effects, event handlers), never while a page renders on the server.
 */
export function backend(): BackendClient {
  if (typeof window === "undefined") {
    throw new Error("backend() is browser-only; use serverBackend() from '@/lib/backend.server' in server code.");
  }
  if (!browserClient) {
    const url = process.env.AMPLIFY_BACKEND_URL;
    const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
    if (!url || !key) {
      throw new Error(
        "Backend not configured: AMPLIFY_BACKEND_URL / AMPLIFY_BACKEND_PUBLISHABLE_KEY were not set at build time.",
      );
    }
    browserClient = createClient(url, key, {
      // Keep the session in a cookie on the app's own host so route handlers can read it later
      // (backend-auth-server-side.md). A deployed app runs in token mode: the backend is on another host.
      auth: { sessionStore: "cookie" },
    });
  }
  return browserClient;
}
