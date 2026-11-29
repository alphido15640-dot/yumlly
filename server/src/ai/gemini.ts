import { config } from "../config.js";
import { HttpError } from "../util.js";
import { buildUserText, SYSTEM_PROMPT } from "./prompt.js";
import { ANALYSIS_JSON_SCHEMA, AnalysisSchema, type FoodAnalysis } from "./schema.js";
import type { AnalyzeInput } from "./types.js";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";

const PER_MODEL_MS = 30_000;
const TOTAL_BUDGET_MS = 60_000;

type Interaction = {
  steps?: Array<{ type: string; content?: Array<{ type: string; text?: string }> }>;
};

/** Google Gemini through the Interactions API. https://ai.google.dev/gemini-api/docs/interactions */
export async function analyzeWithGemini(
  input: AnalyzeInput,
  fetchImpl: typeof fetch = fetch,
  opts: { retryDelayMs?: number } = {}
): Promise<FoodAnalysis> {
  const content: Array<Record<string, string>> = [
    {
      type: "text",
      text: buildUserText({ note: input.note, mealType: input.mealType, ctx: input.ctx, hasImage: Boolean(input.image) })
    }
  ];
  if (input.image) content.push({ type: "image", data: input.image.base64, mime_type: input.image.mimeType });

  // Free-tier models are often "experiencing high demand", so try the next model rather than fail.
  const models = [...new Set([config.ai.geminiModel, ...config.ai.geminiFallbackModels])];
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  let res: Response | undefined;
  let lastStatus = 0;
  for (const [attempt, model] of models.entries()) {
    const remaining = deadline - Date.now();
    if (remaining < 2_000) break;
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, opts.retryDelayMs ?? 800));
    try {
      const reply = await fetchImpl(ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY ?? "",
          "api-revision": "2026-05-20"
        },
        body: JSON.stringify({
          model,
          system_instruction: SYSTEM_PROMPT,
          input: content,
          response_format: { type: "text", mime_type: "application/json", schema: ANALYSIS_JSON_SCHEMA },
          store: false
        }),
        signal: AbortSignal.timeout(Math.min(remaining, PER_MODEL_MS))
      });
      if (reply.ok) {
        res = reply;
        break;
      }
      lastStatus = reply.status;
      console.warn(`[gemini] ${model} HTTP ${reply.status}: ${(await reply.text().catch(() => "")).slice(0, 500)}`);
      if (reply.status === 401 || reply.status === 403) throw new HttpError(502, "Gemini rejected the API key. Check GEMINI_API_KEY.");
    } catch (error) {
      if (error instanceof HttpError) throw error;
      lastStatus = 0;
      console.warn(`[gemini] ${model} did not respond: ${(error as Error).message}`);
    }
  }

  if (!res) {
    if (lastStatus === 429) throw new HttpError(503, "The free AI limit may be used up for now. Try again later or search the food instead.");
    throw new HttpError(503, "The food AI is very busy right now. Try again in a minute, or search the food instead.");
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
