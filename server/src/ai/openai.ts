import OpenAI from "openai";
import { config } from "../config.js";
import { HttpError } from "../util.js";
import { buildUserText, SYSTEM_PROMPT } from "./prompt.js";
import { ANALYSIS_JSON_SCHEMA, AnalysisSchema, type FoodAnalysis } from "./schema.js";
import type { AnalyzeInput } from "./types.js";

let client: OpenAI | null = null;
const getClient = () => (client ??= new OpenAI());

export async function analyzeWithOpenAI(input: AnalyzeInput): Promise<FoodAnalysis> {
  const userContent: OpenAI.Responses.ResponseInputContent[] = [
    {
      type: "input_text",
      text: buildUserText({ note: input.note, mealType: input.mealType, ctx: input.ctx, hasImage: Boolean(input.image) })
    }
  ];
  if (input.image) {
    userContent.push({
      type: "input_image",
      image_url: `data:${input.image.mimeType};base64,${input.image.base64}`,
      detail: "auto"
    });
  }

  let raw: string;
  try {
    const response = await getClient().responses.create({
      model: config.ai.openaiModel,
      input: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "food_analysis",
          schema: ANALYSIS_JSON_SCHEMA as unknown as Record<string, unknown>,
          strict: true
        }
      }
    });
    raw = response.output_text;
  } catch (error) {
    if (error instanceof OpenAI.AuthenticationError) throw new HttpError(502, "OpenAI rejected the API key. Check OPENAI_API_KEY.");
    if (error instanceof OpenAI.RateLimitError) throw new HttpError(503, "The food AI is busy right now. Try again in a moment.");
    if (error instanceof OpenAI.APIError) throw new HttpError(502, `Food AI error (${error.status ?? "network"}).`);
    throw error;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(502, "The AI returned an unreadable result. Try again.");
  }
  const result = AnalysisSchema.safeParse(parsed);
  if (!result.success) throw new HttpError(502, "The AI returned an incomplete result. Try again.");
  return result.data;
}
