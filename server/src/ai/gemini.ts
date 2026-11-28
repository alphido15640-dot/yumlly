import { config } from "../config.js";
import { HttpError } from "../util.js";
import { buildUserText, SYSTEM_PROMPT } from "./prompt.js";
import { ANALYSIS_JSON_SCHEMA, AnalysisSchema, type FoodAnalysis } from "./schema.js";
import type { AnalyzeInput } from "./types.js";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";

type Interaction = {
  steps?: Array<{ type: string; content?: Array<{ type: string; text?: string }> }>;
};

/** Google Gemini through the Interactions API. https://ai.google.dev/gemini-api/docs/interactions */
export async function analyzeWithGemini(input: AnalyzeInput, fetchImpl: typeof fetch = fetch): Promise<FoodAnalysis> {
  const content: Array<Record<string, string>> = [
    {
      type: "text",
      text: buildUserText({ note: input.note, mealType: input.mealType, ctx: input.ctx, hasImage: Boolean(input.image) })
    }
  ];
  if (input.image) content.push({ type: "image", data: input.image.base64, mime_type: input.image.mimeType });

  let res: Response;
  try {
    res = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY ?? "",
        "api-revision": "2026-05-20"
      },
      body: JSON.stringify({
        model: config.ai.geminiModel,
        system_instruction: SYSTEM_PROMPT,
        input: content,
        response_format: { type: "text", mime_type: "application/json", schema: ANALYSIS_JSON_SCHEMA },
        store: false
      }),
      signal: AbortSignal.timeout(60_000)
    });
  } catch {
    throw new HttpError(503, "The food AI didn't respond. Try again in a moment.");
  }

  if (!res.ok) {
    console.warn(`[gemini] HTTP ${res.status}: ${(await res.text().catch(() => "")).slice(0, 500)}`);
    if (res.status === 429) throw new HttpError(503, "The free AI limit may be used up for now. Try again later or search the food instead.");
    if (res.status === 401 || res.status === 403) throw new HttpError(502, "Gemini rejected the API key. Check GEMINI_API_KEY.");
    throw new HttpError(502, `Food AI error (${res.status}).`);
  }

  const body = (await res.json()) as Interaction;
  const text = (body.steps ?? [])
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
    .join("");

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(502, "The AI returned an unreadable result. Try again.");
  }
  const result = AnalysisSchema.safeParse(parsed);
  if (!result.success) throw new HttpError(502, "The AI returned an incomplete result. Try again.");
  return result.data;
}
