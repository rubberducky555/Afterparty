// POST /api/groups/[id]/vouch/[userId] → { ok, minutes, updatedUserIds }
// A member marks they're with another member: counts as a check-in for both non-reached members,
// extending deadlines by VOUCH_MINUTES (default 30), resetting escalation, and logging a `vouch` event.
import type { MemberRow } from "@/lib/backend";
import { serverBackend } from "@/lib/backend.server";
import { errorResponse, getMember, HttpError, requireMember, requireUser } from "@/lib/groups.server";
import { logEvent } from "@/lib/night.server";

function vouchMinutes(): number {
  const raw = Number(process.env.VOUCH_MINUTES);
  return Number.isInteger(raw) && raw >= 1 && raw <= 120 ? raw : 30;
}

function nextDeadline(currentDeadline: string | null, minutes: number, nowMs: number): string {
  const from = Math.max(nowMs, currentDeadline ? Date.parse(currentDeadline) : 0);
  return new Date(from + minutes * 60_000).toISOString();
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  try {
    const user = await requireUser();
    const { id, userId } = await params;
    if (userId === user.id) {
      throw new HttpError(400, "bad_request", "You can't vouch for yourself.");
    }

    const db = serverBackend();
    const me = await requireMember(db, id, user.id);
    const other = await getMember(db, id, userId);
    if (!other) throw new HttpError(404, "not_found", "Member not found in this group.");

    const toUpdate: MemberRow[] = [me, other].filter((m) => m.status !== "reached");
    if (toUpdate.length === 0) {
      throw new HttpError(409, "already_reached", "Both members have already checked in as home.");
    }

    const minutes = vouchMinutes();
    const nowMs = Date.now();
    const updatedUserIds: string[] = [];

    for (const m of toUpdate) {
      const deadline = nextDeadline(m.deadline, minutes, nowMs);
      const { data, error } = await db
        .from("members")
        .update({
          status: "on_the_way",
          deadline,
          escalation_step: 0,
          next_action_at: null,
        })
        .eq("group_id", id)
        .eq("user_id", m.user_id)
        .neq("status", "reached")
        .select("user_id");
      if (error) throw new HttpError(500, "db_error", error.message);
      if (data && data.length > 0) updatedUserIds.push(m.user_id);
    }

    if (updatedUserIds.length === 0) {
      throw new HttpError(409, "already_reached", "Both members have already checked in as home.");
    }

    const meName = me.name || "A friend";
    await logEvent(db, {
      group_id: id,
      type: "vouch",
      member_id: other.user_id,
      detail: `with ${meName} · +${minutes} min`,
    });

    return Response.json({ ok: true, minutes, updatedUserIds });
  } catch (e) {
    return errorResponse(e);
  }
}
