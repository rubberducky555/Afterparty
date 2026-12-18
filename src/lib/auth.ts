// The signed-in user in route handlers (docs: backend-auth-server-side.md).
// The browser client keeps its session in the `__Host-<storageKey>.session` cookie on the app's
// host (`sessionStore: 'cookie'` in backend.ts), and createServerAuth reads it from the request.
import "server-only";
import { cookies } from "next/headers";
import { createServerAuth } from "@aws-amplifygen3/auth-js/server";

export type ApiUser = { id: string; email: string; name: string };

/** The server-validated user for this request, or null if signed out. */
export async function getUser(): Promise<ApiUser | null> {
  const url = process.env.AMPLIFY_BACKEND_URL;
  const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return null;
  const auth = createServerAuth({ baseUrl: `${url}/auth`, publishableKey, cookies: await cookies() });
  const { data } = await auth.getUser();
  const u = data?.user;
  return u ? { id: u.id, email: u.email ?? "", name: u.name ?? "" } : null;
}

/** SPEC §7 error shape: `{ error: { code, message } }`. */
export function apiError(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}
