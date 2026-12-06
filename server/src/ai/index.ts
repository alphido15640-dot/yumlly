import crypto from "node:crypto";
import { resolveAiProvider, type AiProviderName } from "../config.js";
import { analyzeWithClaude } from "./claude.js";
import { analyzeWithDemo } from "./demo.js";
import { analyzeWithGemini } from "./gemini.js";
import { analyzeWithOpenAI } from "./openai.js";
import { sanitizeAnalysis, type FoodAnalysis } from "./schema.js";
import type { AnalyzeInput } from "./types.js";

export type { AnalyzeInput } from "./types.js";

/**
 * The same snap sent again within a few minutes (a retry, or a double tap) gets the saved answer:
 * instant, and it costs none of the free AI quota.
 */
const REMEMBER_MS = 10 * 60_000;
const MAX_REMEMBERED = 200;
const remembered = new Map<string, { at: number; analysis: FoodAnalysis }>();

const keyFor = (provider: string, input: AnalyzeInput) =>
  crypto
    .createHash("sha1")
    .update(JSON.stringify([provider, input.note ?? "", input.mealType ?? "", input.image?.base64.length ?? 0]))
    .update(input.image?.base64.slice(0, 40_000) ?? "")
    .update(input.image?.base64.slice(-40_000) ?? "")
    .digest("hex");

export async function analyzeMeal(
  input: AnalyzeInput,
  opts: { localTime?: string; provider?: AiProviderName } = {}
): Promise<{ analysis: FoodAnalysis; provider: AiProviderName }> {
  const provider = opts.provider ?? resolveAiProvider();
  const key = provider === "demo" ? "" : keyFor(provider, input);
  const hit = key ? remembered.get(key) : undefined;
  if (hit && Date.now() - hit.at < REMEMBER_MS) return { analysis: hit.analysis, provider };

  let analysis: FoodAnalysis;
  if (provider === "claude") analysis = await analyzeWithClaude(input);
  else if (provider === "openai") analysis = await analyzeWithOpenAI(input);
  else if (provider === "gemini") analysis = await analyzeWithGemini(input);
  else analysis = analyzeWithDemo(input, opts.localTime);
  analysis = sanitizeAnalysis(analysis);

  if (key) {
    if (remembered.size >= MAX_REMEMBERED) remembered.delete(remembered.keys().next().value!);
    remembered.set(key, { at: Date.now(), analysis });
  }
  return { analysis, provider };
}
