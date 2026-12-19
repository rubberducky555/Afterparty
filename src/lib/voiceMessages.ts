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
  const hi = escapeXml(buildHindiMessage(ctx));
  const en = escapeXml(buildEnglishMessage(ctx));
  const hiVoice = escapeXml(voiceHi());
  const enVoice = escapeXml(voiceEn());
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<Response>",
    `  <Say voice="${hiVoice}" language="hi-IN">${hi}</Say>`,
    `  <Say voice="${enVoice}" language="en-IN">${en}</Say>`,
    "</Response>",
  ].join("\n");
}
