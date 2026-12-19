// Reading any member's profile on the server (service_role): phone, emergency contact, consents,
// safety mode. Private: use it to act for the member, never return it to other members.
import "server-only";
import type { ProfileRow } from "./backend";
import type { serverBackend } from "./backend.server";
import { HttpError } from "./groups.server";

/** Fake demo members have ids with this prefix, and their profile is in `demo_profiles`. */
export const DEMO_PREFIX = "demo-";

const COLUMNS =
  "id, name, email, phone, home_label, home_lat, home_lng, emergency_name, emergency_phone, " +
  "consent_location, consent_emergency, safety_mode, silent_sos_enabled, wrapped_opt_in, created_at";

/** A member's profile, real or demo; null if they have none. `phone` can be null: then don't SMS or call. */
export async function getProfile(db: ReturnType<typeof serverBackend>, userId: string): Promise<ProfileRow | null> {
  const table = userId.startsWith(DEMO_PREFIX) ? "demo_profiles" : "profiles";
  const { data, error } = await db.from(table).select(COLUMNS).eq("id", userId).maybeSingle();
  if (error) throw new HttpError(500, "db_error", error.message);
  return (data as unknown as ProfileRow) ?? null;
}
