// POST /api/groups/[id]/night/start  { demoMinutes? } → { status: "live" }   (SPEC §7, §8.4, §10)
// The creator starts the night; in demo mode any member can, and deadlines are set a few minutes ahead.
import type { MemberRow } from "@/lib/backend";
import { serverBackend } from "@/lib/backend.server";
import { demoHeroId, isDemoMode } from "@/lib/demo.server";
import { deadlineFor } from "@/lib/escalation";
import {
  errorResponse,
  getGroup,
  HttpError,
  readJson,
  requireCreator,
  requireMember,
  requireUser,
} from "@/lib/groups.server";
import { getProfile } from "@/lib/profiles.server";

function defaultDemoMinutes(): number {
  const raw = Number(process.env.DEMO_DEADLINE_MINUTES);
  return Number.isInteger(raw) && raw >= 1 && raw <= 30 ? raw : 2;
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const demoMinutes = (await readJson<{ demoMinutes?: unknown } | null>(req))?.demoMinutes ?? defaultDemoMinutes();
    if (typeof demoMinutes !== "number" || !Number.isInteger(demoMinutes) || demoMinutes < 1 || demoMinutes > 30)
      throw new HttpError(400, "bad_request", "demoMinutes must be a whole number from 1 to 30.");

    const db = serverBackend();
    await requireMember(db, id, user.id);
    const group = await getGroup(db, id);
    const demo = isDemoMode();
    if (!demo) requireCreator(group, user.id);
    if (group.status !== "planning") throw new HttpError(409, "already_started", "The night has already started.");

    const { data, error } = await db
      .from("members")
      .select("*")
      .eq("group_id", id)
      .order("deadline", { ascending: true, nullsFirst: false })
      .order("user_id");
    if (error) throw new HttpError(500, "db_error", error.message);
    const members = (data ?? []) as MemberRow[];
    if (demo) {
      const hero = await demoHeroId(db, id);
      members.sort((a, b) => Number(b.user_id === hero) - Number(a.user_id === hero)); // stable: the rest keep their order
    }

    // Everyone's timers first, then `live`, so a tick never sees old ones.
    const now = Date.now();
    await Promise.all(
      members.map(async (m, i) => {
        let deadline = m.deadline; // still null until compute (step 6) fills expected_home
        if (demo) deadline = new Date(now + (i + 1) * demoMinutes * 60_000).toISOString();
        else if (m.expected_home)
          deadline = deadlineFor(m.expected_home, (await getProfile(db, m.user_id))?.safety_mode ?? false);
        const { error } = await db
          .from("members")
          .update({
            deadline,
            status: m.status === "on_the_way" ? "on_the_way" : "out",
            reached_at: null,
            escalation_step: 0,
            next_action_at: null,
          })
          .eq("group_id", id)
          .eq("user_id", m.user_id);
        if (error) throw new HttpError(500, "db_error", error.message);
      }),
    );

    const { error: groupErr } = await db.from("groups").update({ status: "live" }).eq("id", id).eq("status", "planning");
    if (groupErr) throw new HttpError(500, "db_error", groupErr.message);
    return Response.json({ status: "live" });
  } catch (e) {
    return errorResponse(e);
  }
}
