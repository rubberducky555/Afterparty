// Server-only Amazon Bedrock Converse helper (SPEC §8.5).
// Model ID and region come strictly from env vars (`BEDROCK_MODEL_ID`, `BEDROCK_REGION`) — never hardcoded.
import "server-only";
import { BedrockRuntimeClient, ConverseCommand, type Message } from "@aws-sdk/client-bedrock-runtime";
import type { serverBackend } from "./backend.server";
import { HttpError } from "./groups.server";

type Db = ReturnType<typeof serverBackend>;

export type ChatTurn = { role: "user" | "assistant"; text: string };

const DEFAULT_MAX_TOKENS = 500;
const DEFAULT_TEMPERATURE = 0.3;
const DEFAULT_DAILY_CAP_USD = 40;
const DEFAULT_EST_USD_PER_CALL = 0.005;
const DEFAULT_TIMEOUT_MS = 12_000;

function positiveNum(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

const SYSTEM_PROMPT = [
  "You are the AfterParty form-filling assistant for friend-group nights out in Delhi.",
  "Your ONLY job is to update the planner form fields based on what the user explicitly says.",
  "Respond with ONLY a single valid JSON object matching this exact schema (no markdown, no extra text):",
  '{ "groupName": string|null, "venueQuery": string|null, "nightStartLocal": string|null, "homeByLocal": string|null, "groupSize": number|null, "safetyMode": boolean|null, "reply": string }',
  "Rules:",
  "- NEVER invent places, coordinates, dates, or times. If the user did not state a field, set it to null.",
  "- For nightStartLocal and homeByLocal, use YYYY-MM-DDTHH:mm in IST ONLY when the user explicitly provides date and time (or asks to change time relative to an already-set current form value).",
  "- For venueQuery, put only the venue or locality name the user typed so the server can look it up against real Delhi places.",
  "- For groupSize, return an integer between 2 and 12 only when stated.",
  "- Never suggest driving after drinking. Never suggest a safety-mode member travel alone.",
  "- Keep reply short (1–2 sentences) confirming what you updated or asking for missing details.",
].join("\n");

async function checkAndTrackUsage(db: Db, increment: boolean): Promise<void> {
  const day = todayUtc();
  const cap = positiveNum("BEDROCK_DAILY_CAP_USD", DEFAULT_DAILY_CAP_USD);
  const cost = positiveNum("BEDROCK_EST_USD_PER_CALL", DEFAULT_EST_USD_PER_CALL);

  const { data, error } = await db.from("bedrock_usage").select("calls, est_usd").eq("day", day).maybeSingle();
  if (error) {
    console.warn(`bedrock_usage read failed: ${error.message}`);
    return;
  }
  const currentCalls = Number(data?.calls ?? 0);
  const currentUsd = Number(data?.est_usd ?? 0);
  if (!increment && currentUsd >= cap) {
    throw new HttpError(429, "budget_exceeded", "Daily AI planner budget reached. Use the form below directly.");
  }
  if (increment) {
    const { error: upErr } = await db.from("bedrock_usage").upsert({
      day,
      calls: currentCalls + 1,
      est_usd: Math.round((currentUsd + cost) * 10_000) / 10_000,
    });
    if (upErr) console.warn(`bedrock_usage update failed: ${upErr.message}`);
  }
}

function mapBedrockError(err: unknown): HttpError {
  const name = err instanceof Error ? err.name : "";
  if (name === "AccessDeniedException" || name === "UnrecognizedClientException") {
    return new HttpError(
      503,
      "model_unavailable",
      "Bedrock model access is not enabled for this environment. Use the form below directly.",
    );
  }
  if (name === "ResourceNotFoundException" || name === "ValidationException") {
    return new HttpError(
      503,
      "model_unavailable",
      "The configured BEDROCK_MODEL_ID is unavailable in BEDROCK_REGION. Use the form below directly.",
    );
  }
  if (name === "ThrottlingException") {
    return new HttpError(429, "throttled", "Bedrock is busy right now. Try again shortly or use the form below.");
  }
  if (name === "TimeoutError" || name === "AbortError") {
    return new HttpError(504, "model_timeout", "AI planner timed out. Use the form below directly.");
  }
  return new HttpError(
    503,
    "model_unavailable",
    "AI planner couldn't reach Bedrock. Use the form below directly.",
  );
}

/** Call Amazon Bedrock Converse once and return the model's raw text output. */
export async function callPlannerModel(
  db: Db,
  userMessage: string,
  history: ChatTurn[],
  currentFormSummary: string,
): Promise<string> {
  const modelId = process.env.BEDROCK_MODEL_ID?.trim();
  const region = process.env.BEDROCK_REGION?.trim();
  if (!modelId || !region) {
    throw new HttpError(
      503,
      "model_unavailable",
      "AI planner isn't configured yet (set BEDROCK_MODEL_ID and BEDROCK_REGION). Use the form below directly.",
    );
  }

  await checkAndTrackUsage(db, false);

  const client = new BedrockRuntimeClient({ region });
  const maxTokens = Math.round(positiveNum("BEDROCK_MAX_TOKENS", DEFAULT_MAX_TOKENS));
  const temperature = Math.min(1, Math.max(0, Number(process.env.BEDROCK_TEMPERATURE ?? DEFAULT_TEMPERATURE)));
  const timeoutMs = Math.round(positiveNum("BEDROCK_TIMEOUT_MS", DEFAULT_TIMEOUT_MS));

  const messages: Message[] = [
    ...history.map((turn): Message => ({
      role: turn.role,
      content: [{ text: turn.text }],
    })),
    {
      role: "user",
      content: [{ text: `Current form values: ${currentFormSummary}\n\nUser message: ${userMessage}` }],
    },
  ];

  try {
    const out = await client.send(
      new ConverseCommand({
        modelId,
        system: [{ text: SYSTEM_PROMPT }],
        messages,
        inferenceConfig: {
          maxTokens,
          temperature: Number.isFinite(temperature) ? temperature : DEFAULT_TEMPERATURE,
        },
      }),
      { abortSignal: AbortSignal.timeout(timeoutMs) },
    );
    await checkAndTrackUsage(db, true);
    const text = (out.output?.message?.content ?? [])
      .map((block) => ("text" in block && typeof block.text === "string" ? block.text : ""))
      .join("")
      .trim();
    if (!text) {
      throw new HttpError(503, "model_unavailable", "AI planner returned an empty reply. Use the form below directly.");
    }
    return text;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.warn("Bedrock Converse call failed:", e instanceof Error ? e.name : e);
    throw mapBedrockError(e);
  }
}
