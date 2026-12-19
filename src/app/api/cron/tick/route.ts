// POST /api/cron/tick (SPEC §7, §8.4): called every minute by the scheduler; runs all live groups.
import { createHash, timingSafeEqual } from "node:crypto";
import { runTick } from "@/lib/escalation";
import { errorResponse, HttpError } from "@/lib/groups.server";

const sha = (s: string) => createHash("sha256").update(s).digest();

export async function POST(req: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    const given = req.headers.get("x-cron-secret");
    if (!secret || !given || !timingSafeEqual(sha(secret), sha(given)))
      throw new HttpError(401, "unauthenticated", "Wrong or missing x-cron-secret.");
    return Response.json(await runTick());
  } catch (e) {
    return errorResponse(e);
  }
}
