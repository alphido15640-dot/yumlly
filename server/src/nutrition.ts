import { addDays, round1 } from "./util.js";

export type Sex = "female" | "male";
export type ActivityLevel = "light" | "moderate" | "active" | "very_active";
export type Goal = "lose" | "maintain" | "gain";
export type Diet = "classic" | "pescatarian" | "vegetarian" | "vegan";

export type PlanInput = {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  goalWeightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  weeklyRateKg: number;
};

export type Plan = {
  bmr: number;
  tdee: number;
  calorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  waterGoalMl: number;
  stepGoal: number;
  weeksToGoal: number | null;
  targetDay: string | null;
  bmi: number;
};

/**
 * Occupational activity factors. Logged workouts are added on top of the goal each day
 * (like Yazio does), so these deliberately exclude exercise.
 */
const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  light: 1.3,
  moderate: 1.45,
  active: 1.6,
  very_active: 1.8
};

const KCAL_PER_KG = 7700;

export function computePlan(input: PlanInput, today: string): Plan {
  const { sex, age, heightCm, weightKg, goalWeightKg, activityLevel } = input;
  // Mifflin-St Jeor
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
  const tdee = bmr * ACTIVITY_FACTOR[activityLevel];

  let goal = input.goal;
  if (goal === "lose" && goalWeightKg >= weightKg) goal = "maintain";
  if (goal === "gain" && goalWeightKg <= weightKg) goal = "maintain";

  const rate = Math.min(Math.max(input.weeklyRateKg || 0.5, 0.1), goal === "gain" ? 0.5 : 1);
  const dailyDelta = goal === "maintain" ? 0 : (rate * KCAL_PER_KG) / 7;
  const floor = sex === "male" ? 1500 : 1200;
  let calorieGoal = goal === "lose" ? tdee - dailyDelta : goal === "gain" ? tdee + dailyDelta : tdee;
  calorieGoal = Math.max(floor, Math.round(calorieGoal / 10) * 10);

  const proteinPerKg = goal === "maintain" ? 1.4 : 1.8;
  const proteinBasisKg = goal === "lose" ? Math.min(weightKg, goalWeightKg + 10) : weightKg;
  const proteinGoal = clamp(Math.round(proteinPerKg * proteinBasisKg), 50, 220);
  const fatGoal = Math.round((calorieGoal * 0.3) / 9);
  const carbsGoal = Math.max(50, Math.round((calorieGoal - proteinGoal * 4 - fatGoal * 9) / 4));
  const waterGoalMl = clamp(Math.round((weightKg * 33) / 250) * 250, 1500, 4000);
  const stepGoal = activityLevel === "light" ? 8000 : 10000;

  let weeksToGoal: number | null = null;
  let targetDay: string | null = null;
  if (goal !== "maintain") {
    weeksToGoal = Math.ceil(Math.abs(weightKg - goalWeightKg) / rate);
    targetDay = addDays(today, weeksToGoal * 7);
  }

  const heightM = heightCm / 100;
  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    calorieGoal,
    proteinGoal,
    carbsGoal,
    fatGoal,
    waterGoalMl,
    stepGoal,
    weeksToGoal,
    targetDay,
    bmi: round1(weightKg / (heightM * heightM))
  };
}

export type Totals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
};

export const emptyTotals = (): Totals => ({ calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodiumMg: 0 });

export function addTotals(a: Totals, b: Partial<Totals>): Totals {
  return {
    calories: a.calories + (b.calories ?? 0),
    protein: a.protein + (b.protein ?? 0),
    carbs: a.carbs + (b.carbs ?? 0),
    fat: a.fat + (b.fat ?? 0),
    fiber: a.fiber + (b.fiber ?? 0),
    sugar: a.sugar + (b.sugar ?? 0),
    sodiumMg: a.sodiumMg + (b.sodiumMg ?? 0)
  };
}

export function roundTotals(t: Totals): Totals {
  return {
    calories: Math.round(t.calories),
    protein: round1(t.protein),
    carbs: round1(t.carbs),
    fat: round1(t.fat),
    fiber: round1(t.fiber),
    sugar: round1(t.sugar),
    sodiumMg: Math.round(t.sodiumMg)
  };
}

/** A 1-10 "how well does this meal fuel you" score used when the AI doesn't provide one. */
export function scoreMeal(t: Totals): number {
  if (t.calories <= 0) return 5;
  let score = 5;
  const proteinPer100 = (t.protein / t.calories) * 100;
  if (proteinPer100 >= 6) score += 2;
  else if (proteinPer100 >= 3.5) score += 1;
  if (t.fiber >= 8) score += 2;
  else if (t.fiber >= 4) score += 1;
  if (t.sugar > 30) score -= 2;
  else if (t.sugar > 18) score -= 1;
  if (t.sodiumMg > 1600) score -= 2;
  else if (t.sodiumMg > 1000) score -= 1;
  if ((t.fat * 9) / t.calories > 0.45) score -= 1;
  if (t.calories > 1200) score -= 1;
  return clamp(score, 1, 10);
}

export type InsightContext = {
  calorieGoal: number;
  proteinGoal: number;
  eatenToday: Totals;
  goal?: Goal | null;
  diet?: Diet | null;
};

/** Deterministic coaching lines. Used by the demo AI and to top up model output. */
export function mealInsights(t: Totals, ctx: InsightContext): string[] {
  const out: string[] = [];
  const proteinShare = ctx.proteinGoal ? Math.round((t.protein / ctx.proteinGoal) * 100) : 0;
  if (proteinShare >= 30) out.push(`Strong protein hit: ${Math.round(t.protein)} g covers ${proteinShare}% of your daily goal.`);
  else if (t.calories > 250 && proteinShare < 15)
    out.push(`Light on protein (${Math.round(t.protein)} g). Add eggs, paneer, Greek yogurt or lean meat to stay full longer.`);

  const after = ctx.eatenToday.calories + t.calories;
  const remaining = ctx.calorieGoal - after;
  if (remaining < -150) out.push(`This puts you about ${Math.abs(Math.round(remaining))} kcal over today's goal. A lighter next meal or a walk balances it out.`);
  else if (remaining >= 0) out.push(`You'll still have ${Math.round(remaining)} kcal left for today after this.`);

  if (t.fiber < 4 && t.calories > 300) out.push("Low in fiber. A side of veggies, fruit or legumes would make this more filling.");
  else if (t.fiber >= 8) out.push(`Great fiber (${Math.round(t.fiber)} g), good for digestion and steady energy.`);
  if (t.sugar > 25) out.push(`About ${Math.round(t.sugar)} g of sugar. Pair sweet foods with protein to soften the energy crash.`);
  if (t.sodiumMg > 1200) out.push("High in sodium. Drink an extra glass of water today.");
  return out.slice(0, 4);
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}
