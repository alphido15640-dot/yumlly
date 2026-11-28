import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.js";
import { HttpError } from "../util.js";
import { buildUserText, SYSTEM_PROMPT } from "./prompt.js";
import { ANALYSIS_JSON_SCHEMA, AnalysisSchema, type FoodAnalysis } from "./schema.js";
import type { AnalyzeInput } from "./types.js";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

type ImageMedia = "image/jpeg" | "image/png" | "image/gif" | "image/webp";

export async function analyzeWithClaude(input: AnalyzeInput): Promise<FoodAnalysis> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.image) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: input.image.mimeType as ImageMedia, data: input.image.base64 }
    });
  }
  content.push({
    type: "text",
    text: buildUserText({ note: input.note, mealType: input.mealType, ctx: input.ctx, hasImage: Boolean(input.image) })
  });

  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await getClient().beta.messages.create({
      model: config.ai.anthropicModel,
      max_tokens: 16000,
      // If the model declines for policy reasons, let the API retry on its default fallback.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: config.ai.anthropicEffort,
        format: { type: "json_schema", schema: ANALYSIS_JSON_SCHEMA as unknown as Record<string, unknown> }
      },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content }]
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new HttpError(502, "Claude rejected the API key. Check ANTHROPIC_API_KEY.");
    if (error instanceof Anthropic.RateLimitError) throw new HttpError(503, "The food AI is busy right now. Try again in a moment.");
    if (error instanceof Anthropic.BadRequestError) throw new HttpError(400, `Claude couldn't read that snap: ${error.message}`);
    if (error instanceof Anthropic.APIError) throw new HttpError(502, `Food AI error (${error.status ?? "network"}).`);
    throw error;
  }

  if (response.stop_reason === "refusal") {
    throw new HttpError(422, "The AI couldn't analyze this snap. Try another photo or describe the meal.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new HttpError(502, "The AI response was cut off. Try again.");
  }

  const text = response.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
    .map((block) => block.text)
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
