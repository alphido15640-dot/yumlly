"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeMealPhoto = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const admin = __importStar(require("firebase-admin"));
const openai_1 = __importDefault(require("openai"));
admin.initializeApp();
const openAiKey = (0, params_1.defineSecret)("OPENAI_API_KEY");
const openAiAnalysisModel = (0, params_1.defineString)("OPENAI_ANALYSIS_MODEL", { default: "gpt-4.1-mini" });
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
};
exports.analyzeMealPhoto = (0, https_1.onCall)({ secrets: [openAiKey], region: "us-central1" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Sign in before analyzing food snaps.");
    }
    const imageUri = typeof request.data?.imageUri === "string" ? request.data.imageUri : "";
    const note = typeof request.data?.note === "string" ? request.data.note : "";
    if (!imageUri) {
        throw new https_1.HttpsError("invalid-argument", "A food image is required.");
    }
    const client = new openai_1.default({ apiKey: openAiKey.value() });
    const response = await client.responses.create({
        model: openAiAnalysisModel.value(),
        input: [
            {
                role: "system",
                content: "You estimate nutrition from food photos for a social food logging app. Return cautious approximations, never medical advice. Mention uncertainty when portions are unclear."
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
        throw new https_1.HttpsError("internal", "The model did not return an analysis.");
    }
    return JSON.parse(raw);
});
