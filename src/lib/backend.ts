// SDK clients for the Amplify backend (SPEC §3, docs: backend-server-code.md, backend-keys.md,
// ssr-amplify-support.md, backend-auth-server-side.md).
//
//  - backend()        browser only. Publishable key + the signed-in user's token → RLS applies.
//  - serverBackend()  route handlers only: see ./backend.server.ts (kept in its own file so the AWS
//                     credential chain never gets bundled into browser code).
import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { Profile } from "./types";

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

// ---------------------------------------------------------------- profiles (own row, RLS)

/** The `profiles` columns (SPEC §6). */
export interface ProfileRow {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  home_label: string | null;
  home_lat: number | null;
  home_lng: number | null;
  emergency_name: string | null;
  emergency_phone: string | null;
  consent_location: boolean;
  consent_emergency: boolean;
  safety_mode: boolean;
  created_at: string;
}

export function toProfile(row: ProfileRow): Profile {
  return {
    userId: row.id,
    name: row.name ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    home:
      row.home_lat != null && row.home_lng != null
        ? { label: row.home_label ?? "", lat: row.home_lat, lng: row.home_lng }
        : undefined,
    emergencyContact:
      row.emergency_name || row.emergency_phone
        ? { name: row.emergency_name ?? "", phone: row.emergency_phone ?? "" }
        : undefined,
    consentLocation: row.consent_location,
    consentEmergencySms: row.consent_emergency,
    safetyMode: row.safety_mode,
  };
}

/** The columns a user may write on their own row (matches the column grants in the migration). */
function toProfileColumns(p: Profile) {
  return {
    name: p.name || null,
    email: p.email || null,
    phone: p.phone || null,
    home_label: p.home?.label ?? null,
    home_lat: p.home?.lat ?? null,
    home_lng: p.home?.lng ?? null,
    emergency_name: p.emergencyContact?.name || null,
    emergency_phone: p.emergencyContact?.phone || null,
    consent_location: p.consentLocation,
    consent_emergency: p.consentEmergencySms,
    safety_mode: p.safetyMode,
  };
}

/** Profile setup is done once the user has a name and a home. */
export function needsProfileSetup(p: Profile | null): boolean {
  return !p || !p.name.trim() || !p.home;
}

/** The signed-in user (null if signed out) and their profile row (null if none yet). */
export async function getMyProfile(): Promise<{
  user: { id: string; email: string; name: string } | null;
  profile: Profile | null;
}> {
  const client = backend();
  const { data } = await client.auth.getSession();
  const u = data?.session?.user;
  if (!u) return { user: null, profile: null };
  const { data: row, error } = await client.from("profiles").select("*").eq("id", u.id).maybeSingle();
  if (error) throw new Error(error.message);
  return {
    user: { id: u.id, email: u.email ?? "", name: u.name ?? "" },
    profile: row ? toProfile(row as ProfileRow) : null,
  };
}

/** Update the user's own row, or insert it if it doesn't exist yet. */
export async function saveMyProfile(p: Profile): Promise<void> {
  const client = backend();
  const cols = toProfileColumns(p);
  const { data, error } = await client.from("profiles").update(cols).eq("id", p.userId).select("id");
  if (error) throw new Error(error.message);
  if (data && data.length > 0) return;
  const { error: insertError } = await client.from("profiles").insert({ id: p.userId, ...cols });
  if (insertError) throw new Error(insertError.message);
}
