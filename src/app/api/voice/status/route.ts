// POST /api/voice/status?groupId=<uuid>&memberId=<id>
// Twilio StatusCallback webhook: verifies X-Twilio-Signature and records terminal call outcome + Call SID.
import { serverBackend } from "@/lib/backend.server";
import { logEvent } from "@/lib/night.server";
import { appUrl } from "@/lib/shares.server";
import { verifyTwilioSignature } from "@/lib/twilio";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TERMINAL_STATUSES = new Set(["completed", "no-answer", "busy", "failed", "canceled"]);

function formToRecord(form: FormData): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (typeof v === "string") params[k] = v;
  }
  return params;
}

export async function POST(req: Request) {
  try {
    const reqUrl = new URL(req.url);
    const publicUrl = appUrl(reqUrl.pathname + reqUrl.search);
    const formParams = formToRecord(await req.formData().catch(() => new FormData()));
    const sig = req.headers.get("x-twilio-signature");
    if (!publicUrl || !verifyTwilioSignature(publicUrl, formParams, sig)) {
      return new Response("Forbidden", { status: 403 });
    }

    const groupId = reqUrl.searchParams.get("groupId") ?? "";
    const memberId = reqUrl.searchParams.get("memberId") ?? "";
    if (!UUID_RE.test(groupId) || !memberId) {
      return new Response("Bad request", { status: 400 });
    }

    const callStatus = (formParams.CallStatus ?? "").toLowerCase();
    if (!TERMINAL_STATUSES.has(callStatus)) return new Response("OK", { status: 200 });

    const callSid = formParams.CallSid?.trim() || "";
    const db = serverBackend();
    const { data: member } = await db
      .from("members")
      .select("user_id")
      .eq("group_id", groupId)
      .eq("user_id", memberId)
      .maybeSingle();
    if (!member) return new Response("OK", { status: 200 });

    const type = callStatus === "completed" ? "emergency_call" : "call_failed";
    const detail = callSid ? `call ${callStatus}: ${callSid}` : `call ${callStatus}`;
    await logEvent(db, { group_id: groupId, type, member_id: memberId, detail });
    return new Response("OK", { status: 200 });
  } catch (e) {
    console.error("voice status webhook failed:", e instanceof Error ? e.message : e);
    return new Response("Server error", { status: 500 });
  }
}
