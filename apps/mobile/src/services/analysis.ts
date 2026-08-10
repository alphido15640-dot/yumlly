import { getFunctions, httpsCallable } from "firebase/functions";
import { getFirebaseApp, hasLiveFirebaseConfig } from "./firebase";
import { FoodAnalysis } from "../types";

type AnalyzeFoodSnapInput = {
  imageUri: string;
  note?: string;
};

export async function analyzeFoodSnap(input: AnalyzeFoodSnapInput): Promise<FoodAnalysis> {
  const useDemo = process.env.EXPO_PUBLIC_USE_DEMO_AI !== "false" || !hasLiveFirebaseConfig();
  if (useDemo) {
    return createDemoAnalysis(input.note);
  }

  const functions = getFunctions(getFirebaseApp());
  const analyzeMealPhoto = httpsCallable<AnalyzeFoodSnapInput, FoodAnalysis>(functions, "analyzeMealPhoto");
  const result = await analyzeMealPhoto(input);
  return result.data;
}

function createDemoAnalysis(note?: string): FoodAnalysis {
  const lowerNote = note?.toLowerCase() ?? "";
  const isProteinHeavy = lowerNote.includes("chicken") || lowerNote.includes("paneer") || lowerNote.includes("egg");

  return {
    title: isProteinHeavy ? "Protein-forward meal" : "Balanced meal estimate",
    confidence: note ? 78 : 64,
    items: [
      {
        name: isProteinHeavy ? "Grilled protein serving" : "Main dish serving",
        estimatedQuantity: "1 medium plate",
        calories: isProteinHeavy ? 360 : 420,
        protein: isProteinHeavy ? 34 : 18,
        carbs: isProteinHeavy ? 22 : 58,
        fat: isProteinHeavy ? 14 : 12,
        vitamins: ["B12", "B6", "Iron"]
      },
      {
        name: "Vegetable side",
        estimatedQuantity: "1 small portion",
        calories: 90,
        protein: 4,
        carbs: 14,
        fat: 3,
        vitamins: ["Vitamin A", "Vitamin C", "Folate"]
      }
    ],
    totals: {
      calories: isProteinHeavy ? 450 : 510,
      protein: isProteinHeavy ? 38 : 22,
      carbs: isProteinHeavy ? 36 : 72,
      fat: isProteinHeavy ? 17 : 15,
      fiber: 8
    },
    micronutrients: ["Vitamin A", "Vitamin C", "Iron", "Folate"],
    notes: [
      "Photo-based nutrition is an estimate. Portion confirmation improves accuracy.",
      "Edit portions before using estimates for serious tracking."
    ]
  };
}
