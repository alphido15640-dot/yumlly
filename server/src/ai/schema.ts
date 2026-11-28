import { z } from "zod";

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const FoodItemSchema = z.object({
  name: z.string(),
  portion: z.string(),
  grams: z.number(),
  calories: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
  fiber: z.number()
});
export type FoodItem = z.infer<typeof FoodItemSchema>;

export const AnalysisSchema = z.object({
  isFood: z.boolean(),
  title: z.string(),
  mealTypeGuess: z.enum(MEAL_TYPES),
  confidence: z.number(),
  items: z.array(FoodItemSchema),
  totals: z.object({
    calories: z.number(),
    protein: z.number(),
    carbs: z.number(),
    fat: z.number(),
    fiber: z.number(),
    sugar: z.number(),
    sodiumMg: z.number()
  }),
  micronutrients: z.array(z.string()),
  healthScore: z.number(),
  tags: z.array(z.string()),
  insights: z.array(z.string()),
  swaps: z.array(z.string())
});
export type FoodAnalysis = z.infer<typeof AnalysisSchema>;

const num = { type: "number" } as const;
const str = { type: "string" } as const;
const strArr = { type: "array", items: str } as const;

/**
 * Hand-written JSON Schema shared by the Claude and OpenAI providers. Both run in strict
 * structured-output mode, so every property is required and extra keys are forbidden.
 * Numeric ranges are described in the prompt and clamped after parsing.
 */
export const ANALYSIS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    isFood: { type: "boolean", description: "false if the photo/description is not food or drink" },
    title: { ...str, description: "Short, friendly name for the whole meal, e.g. 'Paneer tikka bowl'" },
    mealTypeGuess: { type: "string", enum: [...MEAL_TYPES] },
    confidence: { ...num, description: "0-100: how sure you are about items and portions" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: str,
          portion: { ...str, description: "Human portion, e.g. '1 cup', '2 slices'" },
          grams: num,
          calories: num,
          protein: num,
          carbs: num,
          fat: num,
          fiber: num
        },
        required: ["name", "portion", "grams", "calories", "protein", "carbs", "fat", "fiber"]
      }
    },
    totals: {
      type: "object",
      additionalProperties: false,
      properties: { calories: num, protein: num, carbs: num, fat: num, fiber: num, sugar: num, sodiumMg: num },
      required: ["calories", "protein", "carbs", "fat", "fiber", "sugar", "sodiumMg"]
    },
    micronutrients: { ...strArr, description: "Notable vitamins/minerals, e.g. 'Vitamin C', 'Iron'" },
    healthScore: { ...num, description: "1-10: how well this meal fuels the user's goal" },
    tags: { ...strArr, description: "2-5 short tags like 'high-protein', 'veggie-rich', 'fried', 'sugary'" },
    insights: { ...strArr, description: "2-4 short, specific, encouraging coaching insights" },
    swaps: { ...strArr, description: "0-3 concrete healthier swaps or add-ons" }
  },
  required: [
    "isFood",
    "title",
    "mealTypeGuess",
    "confidence",
    "items",
    "totals",
    "micronutrients",
    "healthScore",
    "tags",
    "insights",
    "swaps"
  ]
} as const;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Clamp model output into sane ranges so one bad estimate can't wreck a diary. */
export function sanitizeAnalysis(a: FoodAnalysis): FoodAnalysis {
  const items = a.items.slice(0, 12).map((it) => ({
    ...it,
    name: it.name.slice(0, 80),
    portion: it.portion.slice(0, 40),
    grams: Math.round(clamp(it.grams, 0, 3000)),
    calories: Math.round(clamp(it.calories, 0, 4000)),
    protein: r1(clamp(it.protein, 0, 300)),
    carbs: r1(clamp(it.carbs, 0, 500)),
    fat: r1(clamp(it.fat, 0, 300)),
    fiber: r1(clamp(it.fiber, 0, 100))
  }));
  return {
    ...a,
    title: a.title.slice(0, 80) || "Meal",
    confidence: Math.round(clamp(a.confidence, 0, 100)),
    items,
    totals: {
      calories: Math.round(clamp(a.totals.calories, 0, 6000)),
      protein: r1(clamp(a.totals.protein, 0, 400)),
      carbs: r1(clamp(a.totals.carbs, 0, 800)),
      fat: r1(clamp(a.totals.fat, 0, 400)),
      fiber: r1(clamp(a.totals.fiber, 0, 150)),
      sugar: r1(clamp(a.totals.sugar, 0, 400)),
      sodiumMg: Math.round(clamp(a.totals.sodiumMg, 0, 10000))
    },
    healthScore: Math.round(clamp(a.healthScore, 1, 10)),
    micronutrients: a.micronutrients.slice(0, 8),
    tags: a.tags.slice(0, 6),
    insights: a.insights.slice(0, 4),
    swaps: a.swaps.slice(0, 3)
  };
}
