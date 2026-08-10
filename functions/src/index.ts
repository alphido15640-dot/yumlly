import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret, defineString } from "firebase-functions/params";
import * as admin from "firebase-admin";
import OpenAI from "openai";

admin.initializeApp();

const openAiKey = defineSecret("OPENAI_API_KEY");
const openAiAnalysisModel = defineString("OPENAI_ANALYSIS_MODEL", { default: "gpt-4.1-mini" });

const analysisSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: { type: "string" },
    confidence: { type: "number", minimum: 0, maximum: 100 },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          estimatedQuantity: { type: "string" },
          calories: { type: "number" },
          protein: { type: "number" },
          carbs: { type: "number" },
          fat: { type: "number" },
          vitamins: { type: "array", items: { type: "string" } }
        },
        required: ["name", "estimatedQuantity", "calories", "protein", "carbs", "fat", "vitamins"]
      }
    },
    totals: {
      type: "object",
      additionalProperties: false,
      properties: {
        calories: { type: "number" },
        protein: { type: "number" },
        carbs: { type: "number" },
        fat: { type: "number" },
        fiber: { type: "number" }
      },
      required: ["calories", "protein", "carbs", "fat"]
    },
    micronutrients: { type: "array", items: { type: "string" } },
    notes: { type: "array", items: { type: "string" } }
  },
  required: ["title", "confidence", "items", "totals", "micronutrients", "notes"]
} as const;

export const analyzeMealPhoto = onCall({ secrets: [openAiKey], region: "us-central1" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in before analyzing food snaps.");
  }

  const imageUri = typeof request.data?.imageUri === "string" ? request.data.imageUri : "";
  const note = typeof request.data?.note === "string" ? request.data.note : "";

  if (!imageUri) {
    throw new HttpsError("invalid-argument", "A food image is required.");
  }

  const client = new OpenAI({ apiKey: openAiKey.value() });
  const response = await client.responses.create({
    model: openAiAnalysisModel.value(),
    input: [
      {
        role: "system",
        content:
          "You estimate nutrition from food photos for a social food logging app. Return cautious approximations, never medical advice. Mention uncertainty when portions are unclear."
      },
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text: `Analyze this food snap. User note: ${note || "none"}. Estimate calories, macros, likely vitamins/minerals, and confidence.`
          },
          {
            type: "input_image",
            image_url: imageUri,
            detail: "auto"
          }
        ]
      }
    ],
    text: {
      format: {
        type: "json_schema",
        name: "food_analysis",
        schema: analysisSchema,
        strict: true
      }
    }
  });

  const raw = response.output_text;
  if (!raw) {
    throw new HttpsError("internal", "The model did not return an analysis.");
  }

  return JSON.parse(raw);
});
