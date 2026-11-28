import type { InsightContext } from "../nutrition.js";
import type { MealType } from "./schema.js";

export type AnalyzeInput = {
  image?: { base64: string; mimeType: string; sizeBytes: number };
  note?: string;
  mealType?: MealType;
  ctx: InsightContext;
};
