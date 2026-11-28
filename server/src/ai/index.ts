import { resolveAiProvider, type AiProviderName } from "../config.js";
import { analyzeWithClaude } from "./claude.js";
import { analyzeWithDemo } from "./demo.js";
import { analyzeWithGemini } from "./gemini.js";
import { analyzeWithOpenAI } from "./openai.js";
import { sanitizeAnalysis, type FoodAnalysis } from "./schema.js";
import type { AnalyzeInput } from "./types.js";

export type { AnalyzeInput } from "./types.js";

export async function analyzeMeal(
  input: AnalyzeInput,
  opts: { localTime?: string; provider?: AiProviderName } = {}
): Promise<{ analysis: FoodAnalysis; provider: AiProviderName }> {
  const provider = opts.provider ?? resolveAiProvider();
  let analysis: FoodAnalysis;
  if (provider === "claude") analysis = await analyzeWithClaude(input);
  else if (provider === "openai") analysis = await analyzeWithOpenAI(input);
  else if (provider === "gemini") analysis = await analyzeWithGemini(input);
  else analysis = analyzeWithDemo(input, opts.localTime);
  return { analysis: sanitizeAnalysis(analysis), provider };
}
