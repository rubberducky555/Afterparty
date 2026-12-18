// Server-side group + invite logic (SPEC §7 Plan module, §8.6 friends-of-friends).
// All of this runs with the service_role client: callers must have checked the user first.
import "server-only";
import { getUser, type ApiUser } from "./auth";
import { serverBackend } from "./backend.server";
import type { GroupRow, MemberRow } from "./backend";

type Db = ReturnType<typeof serverBackend>;

/** Max invite depth: 0 creator, 1 friend, 2 friend of friend. Depth 2 can't invite. */
export const MAX_DEPTH = 2;

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The signed-in user, or throw 401. */
export async function requireUser(): Promise<ApiUser> {
  const user = await getUser();
  if (!user) throw new HttpError(401, "unauthenticated", "Sign in first.");
  return user;
}

export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Buffer.from(bytes).toString("base64url");
}

export async function getGroup(db: Db, groupId: string): Promise<GroupRow> {
  const { data, error } = await db.from("groups").select("*").eq("id", groupId).maybeSingle();
  if (error) throw new HttpError(500, "db_error", error.message);
  if (!data) throw new HttpError(404, "not_found", "Group not found.");
  return data as GroupRow;
}

export async function getMember(db: Db, groupId: string, userId: string): Promise<MemberRow | null> {
  const { data, error } = await db
    .from("members")
    .select("*")
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new HttpError(500, "db_error", error.message);
  return (data as MemberRow) ?? null;
}

export async function requireMember(db: Db, groupId: string, userId: string): Promise<MemberRow> {
  const m = await getMember(db, groupId, userId);
  if (!m) throw new HttpError(403, "not_member", "You're not a member of this group.");
  return m;
}

export function requireCreator(group: GroupRow, userId: string): void {
  if (group.created_by !== userId) throw new HttpError(403, "not_creator", "Only the group creator can do this.");
}

/** Why this member may not invite, or null if they may. */
export function inviteBlockedReason(group: GroupRow, member: MemberRow): string | null {
  if (member.invite_depth >= MAX_DEPTH) return "Friends of friends can't invite more people.";
  if (member.invite_depth > 0 && !group.allow_member_invites) return "The group creator has turned off member invites.";
  if (group.status === "done") return "This night is over.";
  return null;
}

/** The member's active invite token, creating one if needed. `invites.depth` = depth a joiner gets. */
export async function ensureInvite(db: Db, group: GroupRow, member: MemberRow): Promise<string> {
  const { data: existing, error } = await db
    .from("invites")
    .select("token")
    .eq("group_id", group.id)
    .eq("inviter_id", member.user_id)
    .eq("active", true)
    .limit(1);
  if (error) throw new HttpError(500, "db_error", error.message);
  if (existing && existing.length > 0) return existing[0].token as string;

  const token = newToken();
  const { error: insertError } = await db.from("invites").insert({
    token,
    group_id: group.id,
    inviter_id: member.user_id,
    depth: member.invite_depth + 1,
    active: true,
  });
  if (insertError) throw new HttpError(500, "db_error", insertError.message);
  return token;
}

/** Display name for a user: their profile name, else the auth name/email. */
export async function displayName(db: Db, userId: string, fallback: string): Promise<string> {
  const { data } = await db.from("profiles").select("name").eq("id", userId).maybeSingle();
  return ((data?.name as string | null) ?? "").trim() || fallback;
}

/** Whether the user has finished profile setup (name + home), read with service_role. */
export async function hasCompleteProfile(db: Db, userId: string): Promise<boolean> {
  const { data } = await db.from("profiles").select("name, home_lat, home_lng").eq("id", userId).maybeSingle();
  return !!data && !!(data.name as string | null)?.trim() && data.home_lat != null && data.home_lng != null;
}

/** Turn a thrown error into the SPEC §7 error response. */
export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) {
    return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
  }
  console.error(e);
  return Response.json({ error: { code: "server_error", message: "Something went wrong." } }, { status: 500 });
}

/** Parse a JSON body, or throw 400. */
export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "bad_request", "Expected a JSON body.");
  }
}
