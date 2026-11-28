import crypto from "node:crypto";
import { FOODS, matchFoodsInText, type Food } from "../foods.js";
import { addTotals, emptyTotals, mealInsights, roundTotals, scoreMeal, type Totals } from "../nutrition.js";
import type { FoodAnalysis, FoodItem, MealType } from "./schema.js";
import type { AnalyzeInput } from "./types.js";

/**
 * Offline stand-in for the vision model so the whole app works without API keys.
 * Photos map to one of a few realistic plates (chosen by image hash); text descriptions
 * are matched against the starter food database.
 */
const PLATES: Array<{ title: string; foods: Array<[string, number]> }> = [
  { title: "Grilled chicken rice bowl", foods: [["chicken-breast", 1], ["rice", 1], ["broccoli", 1]] },
  { title: "Paneer tikka with roti", foods: [["paneer", 1], ["roti", 2], ["salad", 1]] },
  { title: "Avocado toast & eggs", foods: [["avocado-toast", 1], ["egg", 2]] },
  { title: "Pasta bolognese", foods: [["pasta", 1], ["salad", 1]] },
  { title: "Masala dosa breakfast", foods: [["dosa", 1], ["chai", 1]] },
  { title: "Burger & fries", foods: [["burger", 1], ["fries", 1], ["cola", 1]] },
  { title: "Greek yogurt berry bowl", foods: [["greek-yogurt", 1], ["berries", 1], ["almonds", 1]] },
  { title: "Salmon quinoa plate", foods: [["salmon", 1], ["quinoa", 1], ["salad", 1]] },
  { title: "Dal, rice & salad", foods: [["dal", 1], ["rice", 1], ["salad", 1]] }
];

const byId = new Map(FOODS.map((f) => [f.id, f]));

function guessMealType(time?: string): MealType {
  const hour = time ? Number(time.slice(0, 2)) : 12;
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour < 18) return "snack";
  return "dinner";
}

function toItem(food: Food, qty: number): FoodItem {
  const portion = qty === 1 ? food.serving : `${qty} x ${food.serving}`;
  return {
    name: food.name,
    portion,
    grams: Math.round(food.grams * qty),
    calories: Math.round(food.calories * qty),
    protein: Math.round(food.protein * qty * 10) / 10,
    carbs: Math.round(food.carbs * qty * 10) / 10,
    fat: Math.round(food.fat * qty * 10) / 10,
    fiber: Math.round(food.fiber * qty * 10) / 10
  };
}

function tagsFor(t: Totals): string[] {
  const tags: string[] = [];
  if (t.calories > 0 && (t.protein * 4) / t.calories >= 0.25) tags.push("high-protein");
  if (t.fiber >= 8) tags.push("fiber-rich");
  if (t.sugar >= 25) tags.push("sugary");
  if (t.sodiumMg >= 1200) tags.push("salty");
  if (t.calories >= 800) tags.push("big-meal");
  if (t.calories > 0 && t.calories < 300) tags.push("light");
  if (tags.length === 0) tags.push("balanced");
  return tags;
}

function swapsFor(t: Totals, foods: Food[]): string[] {
  const swaps: string[] = [];
  if (foods.some((f) => f.id === "cola")) swaps.push("Swap the cola for sparkling water with lime (saves ~140 kcal).");
  if (foods.some((f) => f.id === "fries")) swaps.push("Try a side salad or roasted sweet potato instead of fries.");
  if (t.fiber < 4 && t.calories > 300) swaps.push("Add a handful of veggies or a fruit for fiber.");
  if (t.protein < 15 && t.calories > 300) swaps.push("Add a protein: eggs, Greek yogurt, paneer or chicken.");
  return swaps.slice(0, 3);
}

export function analyzeWithDemo(input: AnalyzeInput, localTime?: string): FoodAnalysis {
  let foods: Array<{ food: Food; qty: number }> = [];
  let title = "";

  if (input.note) {
    foods = matchFoodsInText(input.note);
    if (foods.length) title = foods.map((f) => f.food.name).slice(0, 3).join(" + ");
  }
  if (!foods.length && input.image) {
    const hash = crypto.createHash("sha1").update(input.image.base64.slice(0, 50_000)).digest();
    const plate = PLATES[hash[0] % PLATES.length];
    foods = plate.foods.map(([id, qty]) => ({ food: byId.get(id)!, qty }));
    title = plate.title;
  }
  if (!foods.length) {
    return {
      isFood: false,
      title: "Couldn't recognise a meal",
      mealTypeGuess: input.mealType ?? guessMealType(localTime),
      confidence: 0,
      items: [],
      totals: { ...emptyTotals() },
      micronutrients: [],
      healthScore: 1,
      tags: [],
      insights: ["Demo AI matches common foods by name. Try something like '2 eggs, toast and a latte'."],
      swaps: []
    };
  }

  const items = foods.map(({ food, qty }) => toItem(food, qty));
  let totals = emptyTotals();
  for (const { food, qty } of foods) {
    totals = addTotals(totals, {
      calories: food.calories * qty,
      protein: food.protein * qty,
      carbs: food.carbs * qty,
      fat: food.fat * qty,
      fiber: food.fiber * qty,
      sugar: food.sugar * qty,
      sodiumMg: food.sodiumMg * qty
    });
  }
  totals = roundTotals(totals);
  const micronutrients = [...new Set(foods.flatMap(({ food }) => food.micros))].slice(0, 6);
  const insights = mealInsights(totals, input.ctx);
  insights.push("Demo estimate. Add an AI key on the server for real photo recognition.");

  return {
    isFood: true,
    title,
    mealTypeGuess: input.mealType ?? guessMealType(localTime),
    confidence: input.note ? 70 : 55,
    items,
    totals,
    micronutrients,
    healthScore: scoreMeal(totals),
    tags: tagsFor(totals),
    insights: insights.slice(0, 4),
    swaps: swapsFor(totals, foods.map((f) => f.food))
  };
}
