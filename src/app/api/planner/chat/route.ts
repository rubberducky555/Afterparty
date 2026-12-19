// POST /api/planner/chat — Phase 2 Bedrock assistant that ONLY fills/patches the planner form.
// Never invents places or times: venueQuery is matched against real Delhi places, and times must be valid YYYY-MM-DDTHH:mm.
import { GeoPlacesClient, SearchTextCommand } from "@aws-sdk/client-geo-places";
import fallbackPlaces from "../../../../../data/places_delhi.json";
import { serverBackend } from "@/lib/backend.server";
import { callPlannerModel, type ChatTurn } from "@/lib/bedrock.server";
import { errorResponse, HttpError, readJson, requireUser } from "@/lib/groups.server";
import type { Place } from "@/lib/types";

const MAX_MESSAGE_LEN = 600;
const MAX_HISTORY_TURNS = 8;
const DELHI: [number, number] = [77.209, 28.6139];
const LOCAL_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

type ModelPatch = {
  groupName?: unknown;
  venueQuery?: unknown;
  nightStartLocal?: unknown;
  homeByLocal?: unknown;
  groupSize?: unknown;
  safetyMode?: unknown;
  reply?: unknown;
};

function isValidLocalDateTime(value: unknown): value is string {
  if (typeof value !== "string" || !LOCAL_DATETIME_RE.test(value)) return false;
  return Number.isFinite(Date.parse(`${value}:00+05:30`));
}

function parseJsonObject(raw: string): ModelPatch {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as ModelPatch;
  } catch {
    /* fall through */
  }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(cleaned.slice(start, end + 1));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as ModelPatch;
    } catch {
      /* fall through */
    }
  }
  throw new HttpError(502, "bad_model_output", "AI reply wasn't valid form data. Please rephrase or use the form below.");
}

async function resolveVenueQuery(query: string): Promise<{ place: Place | null; source: "location" | "fallback" | null }> {
  const q = query.trim().slice(0, 100);
  if (q.length < 2) return { place: null, source: null };

  // Try Amazon Location Places v2 first when permitted.
  try {
    const region = process.env.AWS_GEO_REGION?.trim() || "ap-southeast-2";
    const client = new GeoPlacesClient({ region });
    const out = await client.send(
      new SearchTextCommand({
        QueryText: q,
        BiasPosition: DELHI,
        Filter: { IncludeCountries: ["IND"] },
        MaxResults: 1,
        Language: "en",
      }),
      { abortSignal: AbortSignal.timeout(3000) },
    );
    const first = out.ResultItems?.[0];
    if (first?.Position && first.Position.length >= 2) {
      return {
        place: {
          label: first.Address?.Label ?? first.Title ?? q,
          lng: first.Position[0],
          lat: first.Position[1],
        },
        source: "location",
      };
    }
  } catch {
    /* fall through to offline Delhi list */
  }

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = fallbackPlaces.find((p) => words.every((w) => p.label.toLowerCase().includes(w)));
  if (match) {
    return {
      place: { label: match.label, lat: match.lat, lng: match.lng },
      source: "fallback",
    };
  }
  return { place: null, source: null };
}

export async function POST(req: Request) {
  try {
    await requireUser();
    const body = await readJson<{
      message?: unknown;
      history?: unknown;
      currentForm?: unknown;
    } | null>(req);

    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!message || message.length > MAX_MESSAGE_LEN) {
      throw new HttpError(400, "bad_request", `Message must be 1–${MAX_MESSAGE_LEN} characters.`);
    }

    const rawHistory = Array.isArray(body?.history) ? body.history : [];
    const history: ChatTurn[] = rawHistory
      .slice(-MAX_HISTORY_TURNS)
      .filter(
        (t): t is ChatTurn =>
          Boolean(t) &&
          typeof t === "object" &&
          ((t as ChatTurn).role === "user" || (t as ChatTurn).role === "assistant") &&
          typeof (t as ChatTurn).text === "string",
      )
      .map((t) => ({ role: t.role, text: t.text.slice(0, MAX_MESSAGE_LEN) }));

    const currentFormSummary = JSON.stringify(body?.currentForm ?? {}).slice(0, 600);
    const db = serverBackend();
    const rawText = await callPlannerModel(db, message, history, currentFormSummary);
    const parsed = parseJsonObject(rawText);

    const patch: {
      groupName?: string;
      venue?: Place;
      nightStartLocal?: string;
      homeByLocal?: string;
      groupSize?: string;
      safetyMode?: boolean;
    } = {};
    const appliedFields: string[] = [];
    const notes: string[] = [];
    let venueSource: "location" | "fallback" | null = null;

    if (typeof parsed.groupName === "string" && parsed.groupName.trim()) {
      patch.groupName = parsed.groupName.trim().slice(0, 80);
      appliedFields.push("group name");
    }

    if (typeof parsed.venueQuery === "string" && parsed.venueQuery.trim()) {
      const resolved = await resolveVenueQuery(parsed.venueQuery);
      if (resolved.place) {
        patch.venue = resolved.place;
        venueSource = resolved.source;
        appliedFields.push("venue");
      } else {
        notes.push(`Couldn't match "${parsed.venueQuery.trim()}" to a known Delhi place — pick one in Venue search.`);
      }
    }

    if (parsed.nightStartLocal != null) {
      if (isValidLocalDateTime(parsed.nightStartLocal)) {
        patch.nightStartLocal = parsed.nightStartLocal;
        appliedFields.push("night start");
      } else {
        notes.push("Ignored invalid night start time; set it manually in the form.");
      }
    }

    if (parsed.homeByLocal != null) {
      if (isValidLocalDateTime(parsed.homeByLocal)) {
        patch.homeByLocal = parsed.homeByLocal;
        appliedFields.push("target home by");
      } else {
        notes.push("Ignored invalid home-by time; set it manually in the form.");
      }
    }

    if (typeof parsed.groupSize === "number" && Number.isInteger(parsed.groupSize) && parsed.groupSize >= 2 && parsed.groupSize <= 12) {
      patch.groupSize = String(parsed.groupSize);
      appliedFields.push("group size");
    }

    if (typeof parsed.safetyMode === "boolean") {
      patch.safetyMode = parsed.safetyMode;
      appliedFields.push("safety mode");
    }

    const reply =
      typeof parsed.reply === "string" && parsed.reply.trim()
        ? parsed.reply.trim().slice(0, 300)
        : appliedFields.length > 0
          ? `Updated ${appliedFields.join(", ")} in the form below.`
          : "No form fields were changed. Mention a venue, time, group size, or safety mode.";

    return Response.json({ reply, patch, appliedFields, notes, venueSource });
  } catch (e) {
    return errorResponse(e);
  }
}
