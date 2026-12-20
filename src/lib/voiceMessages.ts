// Editable emergency voice call messages (Hindi then Indian English) for Twilio <Say>.
// Only <Say> is used here so calls work on Twilio trial accounts without blocked verbs.
// Voices are configurable via env vars (defaults: Polly.Aditi for hi-IN, Polly.Raveena for en-IN).

export type EmergencyCallContext = {
  /** Member display name ("Riya"). */
  name: string;
  /** "sos" (manual SOS tap) or "escalation" (missed check-in deadline). */
  reason: "sos" | "escalation";
  /** Last known place string (only passed when consent_location is on), or null. */
  lastKnownPlace: string | null;
  /** Whether an SMS containing the live tracking link was sent. */
  smsLinkSent: boolean;
};

const DEFAULT_VOICE_HI = "Polly.Aditi";
const DEFAULT_VOICE_EN = "Polly.Raveena";

function voiceHi(): string {
  return process.env.TWILIO_VOICE_HI?.trim() || DEFAULT_VOICE_HI;
}

function voiceEn(): string {
  return process.env.TWILIO_VOICE_EN?.trim() || DEFAULT_VOICE_EN;
}

/** Escape user-supplied text for safe XML / TwiML output. */
export function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Build the Hindi (hi-IN) spoken script. */
export function buildHindiMessage(ctx: EmergencyCallContext): string {
  const who = ctx.name.trim() || "aapke dost";
  const reasonLine =
    ctx.reason === "sos"
      ? `AfterParty se emergency call hai. ${who} ne SOS alert bheja hai aur unhe turant madad chahiye.`
      : `AfterParty se emergency call hai. ${who} ne abhi tak ghar pahunchne ki pushti nahi ki hai.`;
  const placeLine = ctx.lastKnownPlace
    ? `Aakhiri jaani gayi jagah: ${ctx.lastKnownPlace}.`
    : "Aakhiri location abhi available nahi hai.";
  const smsLine = ctx.smsLinkSent
    ? "Live status aur link aapko SMS par bheja gaya hai. Kripya unhe turant call karein."
    : "Kripya unhe turant call karein aur unki suraksha ki jaanch karein.";
  return `${reasonLine} ${placeLine} ${smsLine}`;
}

/** Build the Indian English (en-IN) spoken script. */
export function buildEnglishMessage(ctx: EmergencyCallContext): string {
  const who = ctx.name.trim() || "your friend";
  const reasonLine =
    ctx.reason === "sos"
      ? `This is an emergency call from AfterParty. ${who} triggered an SOS alert and needs help now.`
      : `This is an emergency call from AfterParty. ${who} has not confirmed reaching home safely.`;
  const placeLine = ctx.lastKnownPlace
    ? `Last known place: ${ctx.lastKnownPlace}.`
    : "Their last location is not currently available.";
  const smsLine = ctx.smsLinkSent
    ? "A link with their live status has been sent to you by SMS. Please call them right away."
    : "Please call them right away to check that they are safe.";
  return `${reasonLine} ${placeLine} ${smsLine}`;
}

/** Return complete TwiML speaking Hindi first, then Indian English, using <Say> only. */
export function buildEmergencyCallTwiml(ctx: EmergencyCallContext): string {
  return sayTwiml(buildHindiMessage(ctx), buildEnglishMessage(ctx));
}

/** Buddy call for a silent SOS. Never suggests calling the member: a ringing phone could give them away. */
export function buildSilentSosTwiml(name: string): string {
  const who = name.trim();
  return sayTwiml(
    `${who || "Aapke dost"} ne AfterParty se silent SOS bheja hai. Unhe call mat kijiye. AfterParty app ya humara bheja hua link dekhein, aur unse savdhani se sampark karein, ya zaroorat ho to 112 par call karein.`,
    `${who || "Your friend"} sent a silent SOS from AfterParty. Do not call them. Check the AfterParty app or the link we sent, and contact them carefully or call 112 if needed.`,
  );
}

/** Wrap plain (unescaped) Hindi and English text in TwiML. */
function sayTwiml(hi: string, en: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<Response>",
    `  <Say voice="${escapeXml(voiceHi())}" language="hi-IN">${escapeXml(hi)}</Say>`,
    `  <Say voice="${escapeXml(voiceEn())}" language="en-IN">${escapeXml(en)}</Say>`,
    "</Response>",
  ].join("\n");
}

/** For a call answered after the alert ended. Pass a name only if that member has checked in as home. */
export function buildAllClearTwiml(name: string | null): string {
  const who = name?.trim();
  return who
    ? sayTwiml(
        `${who} ne ghar pahunchne ki pushti kar di hai. Aapko kuch karne ki zaroorat nahi hai.`,
        `${who} has checked in as home. No action is needed.`,
      )
    : sayTwiml("Yeh alert ab active nahi hai.", "This alert is no longer active.");
}

export type AlertCallStep = "nudge" | "buddy_alert" | "group_alert";

/** Escalation steps 1 to 3 as a call. `due` is a spoken time ("1:52 am"); if empty, it's left out. */
export function buildAlertCallTwiml(step: AlertCallStep, name: string, due: string): string {
  const at = due.replace(/[\u202f\u00a0]/g, " ").trim();
  const whoHi = name.trim() || "Aapke dost";
  const whoEn = name.trim() || "Your friend";
  const join = (...parts: string[]) => parts.filter(Boolean).join(" ");

  if (step === "nudge") {
    return sayTwiml(
      join(
        "AfterParty se call hai. Kya aap ghar par hain?",
        at && `Aapko ${at} tak ghar pahunchna tha.`,
        "Kripya app kholein aur Reached ya Late dabayein.",
      ),
      join(
        "This is AfterParty. Have you reached home?",
        at && `You were due at ${at}.`,
        "Please open the app and tap Reached or Late.",
      ),
    );
  }
  if (step === "buddy_alert") {
    return sayTwiml(
      join(
        `AfterParty se call hai. ${whoHi} ne abhi tak check in nahi kiya hai.`,
        at && `Unhe ${at} tak ghar pahunchna tha.`,
        "Kripya unhe abhi call karein.",
      ),
      join(
        `This is AfterParty. ${whoEn} has not checked in.`,
        at && `They were due home at ${at}.`,
        "Please call them now.",
      ),
    );
  }
  return sayTwiml(
    `AfterParty se call hai. ${whoHi} ne abhi tak ghar pahunchne ki pushti nahi ki hai. Kripya app mein group dekhein.`,
    `This is AfterParty. ${whoEn} still has not reached home. Please check the group in the app.`,
  );
}
