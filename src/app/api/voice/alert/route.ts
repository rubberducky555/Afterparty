// POST /api/voice/alert?step=nudge|buddy_alert|group_alert&groupId=<uuid>&memberId=<id>
// Twilio webhook for escalation steps 1-3: <Say> TwiML, Hindi then Indian English.
// Verifies X-Twilio-Signature. After that it always answers 200 with something to say, because
// Twilio plays "application error" for a 5xx.
import { serverBackend } from "@/lib/backend.server";
import { appUrl } from "@/lib/shares.server";
import { formatTimeIst } from "@/lib/time";
import { verifyTwilioSignature } from "@/lib/twilio";
import { buildAlertCallTwiml, buildAllClearTwiml, type AlertCallStep } from "@/lib/voiceMessages";

const STEPS: readonly string[] = ["nudge", "buddy_alert", "group_alert"] satisfies AlertCallStep[];
const isStep = (s: string | null): s is AlertCallStep => s !== null && STEPS.includes(s);

function formToRecord(form: FormData): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (typeof v === "string") params[k] = v;
  }
  return params;
}

function twiml(xml: string) {
  return new Response(xml, {
    status: 200,
    headers: { "Content-Type": "text/xml; charset=utf-8", "Cache-Control": "no-store, max-age=0" },
  });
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

    const step = reqUrl.searchParams.get("step");
    const groupId = reqUrl.searchParams.get("groupId");
    const memberId = reqUrl.searchParams.get("memberId");
    if (!isStep(step) || !groupId || !memberId) throw new Error("bad step, groupId or memberId");

    const { data: member, error } = await serverBackend()
      .from("members")
      .select("name, status, deadline")
      .eq("group_id", groupId)
      .eq("user_id", memberId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!member) return twiml(buildAllClearTwiml(null)); // removed from the group since the call was placed

    const name = (member.name as string | null) ?? "";
    if (member.status === "reached") return twiml(buildAllClearTwiml(name || "Your friend"));
    return twiml(buildAlertCallTwiml(step, name, member.deadline ? formatTimeIst(member.deadline as string) : ""));
  } catch (e) {
    console.error("voice alert webhook failed:", e instanceof Error ? e.message : e);
    return twiml(buildAlertCallTwiml("group_alert", "", ""));
  }
}
