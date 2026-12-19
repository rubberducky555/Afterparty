// POST /api/groups/[id]/late  { minutes } → { status, deadline }   (SPEC §7, §8.4)
// Moves my deadline and resets the escalation.
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, HttpError, readJson, requireMember, requireUser } from "@/lib/groups.server";
import { logEvent } from "@/lib/night.server";

const MAX_MINUTES = 120;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const minutes = (await readJson<{ minutes?: unknown } | null>(req))?.minutes;
    if (typeof minutes !== "number" || !Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES)
      throw new HttpError(400, "bad_request", `minutes must be a whole number from 1 to ${MAX_MINUTES}.`);

    const db = serverBackend();
    const member = await requireMember(db, id, user.id);

    // From now if the deadline has already passed, so the new one is always ahead.
    const from = Math.max(Date.now(), member.deadline ? new Date(member.deadline).getTime() : 0);
    const deadline = new Date(from + minutes * 60_000).toISOString();
    const { data, error } = await db
      .from("members")
      .update({ status: "late", deadline, escalation_step: 0, next_action_at: null })
      .eq("group_id", id)
      .eq("user_id", user.id)
      .neq("status", "reached")
      .select("user_id");
    if (error) throw new HttpError(500, "db_error", error.message);
    if (!data || data.length === 0) throw new HttpError(409, "already_reached", "You've already checked in as home.");

    await logEvent(db, { group_id: id, type: "late", member_id: user.id, detail: `+${minutes} min` });
    return Response.json({ status: "late", deadline });
  } catch (e) {
    return errorResponse(e);
  }
}
