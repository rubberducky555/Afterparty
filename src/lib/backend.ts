// SDK clients for the Amplify backend (SPEC §3, docs: backend-server-code.md, backend-keys.md,
// ssr-amplify-support.md, backend-auth-server-side.md).
//
//  - backend()        browser only. Publishable key + the signed-in user's token → RLS applies.
//  - serverBackend()  route handlers only: see ./backend.server.ts (kept in its own file so the AWS
//                     credential chain never gets bundled into browser code).
import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { Group, Member, MemberStatus, Profile } from "./types";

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
  silent_sos_enabled?: boolean;
  wrapped_opt_in?: boolean;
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
    silentSosEnabled: Boolean(row.silent_sos_enabled),
    wrappedOptIn: Boolean(row.wrapped_opt_in),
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
    silent_sos_enabled: Boolean(p.silentSosEnabled),
    wrapped_opt_in: Boolean(p.wrappedOptIn),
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

// ---------------------------------------------------------------- groups + members (read via RLS)

/** The `groups` columns (SPEC §6). */
export interface GroupRow {
  id: string;
  name: string;
  venue_label: string | null;
  venue_lat: number | null;
  venue_lng: number | null;
  venue_station: string | null;
  venue_area: string | null;
  night_date: string | null;
  night_start: string | null;
  created_by: string;
  status: "planning" | "live" | "done";
  allow_member_invites: boolean;
  created_at: string;
}

/** The `members` columns (SPEC §6). */
export interface MemberRow {
  group_id: string;
  user_id: string;
  name: string | null;
  invited_by: string | null;
  invite_depth: number;
  role: "driver" | "passenger";
  seats: number | null;
  route: Member["route"] | null;
  leave_by: string | null;
  expected_home: string | null;
  deadline: string | null;
  buddy_id: string | null;
  ride_id: string | null;
  status: MemberStatus;
  last_lat: number | null;
  last_lng: number | null;
  last_location_at: string | null;
  cab: { plate: string; driverName?: string; at: string } | null;
  reached_at: string | null;
  escalation_step: number;
  next_action_at: string | null;
  share_token: string | null;
}

/** The `rides` columns (SPEC §6 + rides_details migration). */
export interface RideRow {
  id: string;
  group_id: string;
  type: "car" | "cab";
  driver_id: string | null;
  passenger_ids: string[] | null;
  drop_order: string[] | null;
  eta_by_member: Record<string, string> | null;
  fare_per_head: number | null;
  seats: number;
  depart_at: string | null;
  area: string | null;
  total_fare: number | null;
  fare_shares: Record<string, number> | null;
  created_by: string | null;
}

/** The `group_events` columns (SPEC §6). */
export interface GroupEventRow {
  id: number;
  group_id: string;
  type: string;
  member_id: string | null;
  at: string;
  detail: string | null;
}

const opt = <T,>(v: T | null): T | undefined => (v === null ? undefined : v);

export function toMember(r: MemberRow): Member {
  return {
    userId: r.user_id,
    name: r.name ?? "",
    invitedBy: opt(r.invited_by),
    inviteDepth: Math.min(2, Math.max(0, r.invite_depth)) as 0 | 1 | 2,
    role: r.role,
    seats: opt(r.seats),
    route: opt(r.route),
    leaveBy: opt(r.leave_by),
    expectedHome: opt(r.expected_home),
    deadline: opt(r.deadline),
    buddyId: opt(r.buddy_id),
    rideId: opt(r.ride_id),
    status: r.status,
    reachedAt: opt(r.reached_at),
    lastLocation:
      r.last_lat != null && r.last_lng != null && r.last_location_at
        ? { lat: r.last_lat, lng: r.last_lng, at: r.last_location_at }
        : undefined,
    cab: opt(r.cab),
  };
}

export function toGroup(r: GroupRow, members: MemberRow[] = []): Group & { createdBy: string } {
  return {
    groupId: r.id,
    name: r.name,
    venue: {
      label: r.venue_label ?? "",
      lat: r.venue_lat ?? 0,
      lng: r.venue_lng ?? 0,
      nearestStation: opt(r.venue_station),
    },
    nightStart: r.night_start ?? "",
    status: r.status,
    allowMemberInvites: r.allow_member_invites,
    members: members.map(toMember),
    createdBy: r.created_by,
  };
}

/** The signed-in user's id, or null (browser). */
export async function myUserId(): Promise<string | null> {
  const { data } = await backend().auth.getSession();
  return data?.session?.user?.id ?? null;
}
