import { Router, type Request } from "express";
import { z } from "zod";
import { analyzeMeal } from "../ai/index.js";
import { FoodItemSchema, MEAL_TYPES } from "../ai/schema.js";
import { uid } from "../auth.js";
import { searchFoods } from "../foods.js";
import { lookupBarcode } from "../barcode.js";
import { mealInsights, roundTotals, scoreMeal } from "../nutrition.js";
import {
  dayTotals,
  decodeImage,
  getUser,
  saveImage,
  toMeal,
  type MealRow
} from "../services.js";
import { awardProgress, worthShowing } from "../gamification.js";
import { personalStreak, PHONE_STEPS_TITLE } from "../streaks.js";
import { addDays, HttpError, isDay, localNow, newId, nowIso, parseBody } from "../util.js";
import type { Ctx } from "./context.js";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const TotalsInput = z.object({
  calories: z.number().min(0).max(6000),
  protein: z.number().min(0).max(400),
  carbs: z.number().min(0).max(800),
  fat: z.number().min(0).max(400),
  fiber: z.number().min(0).max(150).default(0),
  sugar: z.number().min(0).max(400).default(0),
  sodiumMg: z.number().min(0).max(10000).default(0)
});

const MealInput = z.object({
  day: Day.optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  mealType: z.enum(MEAL_TYPES),
  title: z.string().trim().min(1).max(80),
  imageUrl: z.string().regex(/^\/uploads\/[\w-]+\.(jpg|png|webp|gif)$/).optional(),
  items: z.array(FoodItemSchema).max(20).default([]),
  totals: TotalsInput,
  healthScore: z.number().min(1).max(10).optional(),
  analysis: z
    .object({
      insights: z.array(z.string().max(200)).max(6).default([]),
      tags: z.array(z.string().max(30)).max(8).default([]),
      micronutrients: z.array(z.string().max(30)).max(10).default([]),
      swaps: z.array(z.string().max(200)).max(4).default([]),
      confidence: z.number().min(0).max(100).optional(),
      provider: z.string().max(20).optional()
    })
    .optional(),
  source: z.enum(["ai", "manual", "quick", "barcode"]).default("manual")
});

const MealPatch = z.object({
  mealType: z.enum(MEAL_TYPES).optional(),
  title: z.string().trim().min(1).max(80).optional(),
  /** Scale every number by this factor ("I ate half"). */
  portionFactor: z.number().min(0.1).max(5).optional(),
  totals: TotalsInput.optional()
});

const MET: Record<string, number> = {
  walk: 3.5, run: 9.8, cycle: 7.5, hiit: 8, strength: 5, yoga: 3, swim: 7, sport: 7, dance: 5.5, other: 4
};

const stepCalories = (steps: number, weightKg: number) => Math.round(steps * 0.04 * (weightKg / 70));

const ActivityInput = z.object({
  day: Day.optional(),
  kind: z.enum(["walk", "run", "cycle", "hiit", "strength", "yoga", "swim", "sport", "dance", "other", "steps"]),
  title: z.string().trim().max(60).optional(),
  minutes: z.number().int().min(0).max(600).default(0),
  steps: z.number().int().min(0).max(100000).default(0),
  calories: z.number().int().min(0).max(5000).optional()
});

export function diaryRoutes({ db, auth, productFetcher }: Ctx) {
  /** What the user just earned for `day`, or nothing. Sent along with the saved entry so the app can celebrate. */
  const rewardsFor = async (req: Request, userId: string, day: string) =>
    worthShowing(await awardProgress(db, userId, day, localNow(req).day));
  const r = Router();
  r.use(["/diary", "/meals", "/water", "/weights", "/activities", "/foods", "/ai"], auth.requireAuth);

  r.get("/diary/:day", async (req, res) => {
    const day = req.params.day;
    if (!isDay(day)) throw new HttpError(400, "Use a YYYY-MM-DD day.");
    const me = (await getUser(db, uid(req)));
    const meals = (await db.all<MealRow>("SELECT * FROM meals WHERE user_id = ? AND day = ? ORDER BY logged_time, created_at", me.id, day)).map(toMeal);
    const totals = (await dayTotals(db, me.id, day));
    const water = (await db.one<{ ml: number }>("SELECT ml FROM water WHERE user_id = ? AND day = ?", me.id, day))?.ml ?? 0;
    const activities = (await db.all<Record<string, unknown>>(
      "SELECT id, kind, title, minutes, calories, steps, created_at AS \"createdAt\" FROM activities WHERE user_id = ? AND day = ? ORDER BY created_at",
      me.id, day
    ));
    const burned = activities.reduce((s, a) => s + Number(a.calories), 0);
    const steps = activities.reduce((s, a) => s + Number(a.steps), 0);
    const goals = {
      calories: me.calorie_goal,
      protein: me.protein_goal,
      carbs: me.carbs_goal,
      fat: me.fat_goal,
      waterMl: me.water_goal_ml,
      steps: me.step_goal
    };
    res.json({
      day,
      goals,
      totals,
      burned,
      steps,
      // Like Yazio: exercise earns food. Remaining = goal - eaten + burned.
      remaining: Math.round(goals.calories - totals.calories + burned),
      waterMl: water,
      meals,
      activities,
      streak: (await personalStreak(db, me.id, localNow(req).day))
    });
  });

  r.post("/meals", async (req, res) => {
    const me = uid(req);
    const body = parseBody(MealInput, req.body);
    const now = localNow(req);
    const totals = roundTotals(body.totals);
    const id = newId();
    (await db.run(
      `INSERT INTO meals (id, user_id, day, logged_time, meal_type, title, image_url, calories, protein, carbs, fat, fiber, sugar,
                          sodium_mg, health_score, items_json, analysis_json, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, me, body.day ?? now.day, body.time ?? now.time, body.mealType, body.title, body.imageUrl,
      totals.calories, totals.protein, totals.carbs, totals.fat, totals.fiber, totals.sugar, totals.sodiumMg,
      body.healthScore ?? scoreMeal(totals), JSON.stringify(body.items), body.analysis ? JSON.stringify(body.analysis) : null,
      body.source, nowIso()
    ));
    const meal = (await db.one<MealRow>("SELECT * FROM meals WHERE id = ?", id))!;
    res.status(201).json({ meal: toMeal(meal), rewards: await rewardsFor(req, me, meal.day) });
  });

  r.patch("/meals/:id", async (req, res) => {
    const me = uid(req);
    const meal = (await db.one<MealRow>("SELECT * FROM meals WHERE id = ? AND user_id = ?", req.params.id, me));
    if (!meal) throw new HttpError(404, "Meal not found.");
    const body = parseBody(MealPatch, req.body);
    let totals = {
      calories: meal.calories, protein: meal.protein, carbs: meal.carbs, fat: meal.fat,
      fiber: meal.fiber, sugar: meal.sugar, sodiumMg: meal.sodium_mg
    };
    let items = JSON.parse(meal.items_json) as Array<Record<string, number | string>>;
    if (body.totals) totals = roundTotals(body.totals);
    if (body.portionFactor) {
      const f = body.portionFactor;
      totals = roundTotals({
        calories: totals.calories * f, protein: totals.protein * f, carbs: totals.carbs * f, fat: totals.fat * f,
        fiber: totals.fiber * f, sugar: totals.sugar * f, sodiumMg: totals.sodiumMg * f
      });
      items = items.map((it) => {
        const scaled: Record<string, number | string> = { ...it };
        for (const k of ["grams", "calories", "protein", "carbs", "fat", "fiber"]) {
          if (typeof it[k] === "number") scaled[k] = Math.round((it[k] as number) * f * 10) / 10;
        }
        return scaled;
      });
    }
    (await db.run(
      `UPDATE meals SET meal_type = ?, title = ?, calories = ?, protein = ?, carbs = ?, fat = ?, fiber = ?, sugar = ?,
              sodium_mg = ?, items_json = ? WHERE id = ?`,
      body.mealType ?? meal.meal_type, body.title ?? meal.title, totals.calories, totals.protein, totals.carbs, totals.fat,
      totals.fiber, totals.sugar, totals.sodiumMg, JSON.stringify(items), meal.id
    ));
    res.json({ meal: toMeal((await db.one<MealRow>("SELECT * FROM meals WHERE id = ?", meal.id))!) });
  });

  r.delete("/meals/:id", async (req, res) => {
    const result = (await db.run("DELETE FROM meals WHERE id = ? AND user_id = ?", req.params.id, uid(req)));
    if (!result.changes) throw new HttpError(404, "Meal not found.");
    res.status(204).end();
  });

  r.post("/water", async (req, res) => {
    const me = uid(req);
    const body = parseBody(z.object({ deltaMl: z.number().int().min(-2000).max(2000), day: Day.optional() }), req.body);
    const day = body.day ?? localNow(req).day;
    (await db.tx(async () => {
      (await db.run("INSERT INTO water (user_id, day, ml) VALUES (?, ?, 0) ON CONFLICT (user_id, day) DO NOTHING", me, day));
      (await db.run("UPDATE water SET ml = LEAST(10000, GREATEST(0, ml + ?)) WHERE user_id = ? AND day = ?", body.deltaMl, me, day));
    }));
    res.json({
      day,
      waterMl: (await db.one<{ ml: number }>("SELECT ml FROM water WHERE user_id = ? AND day = ?", me, day))?.ml ?? 0,
      rewards: body.deltaMl > 0 ? await rewardsFor(req, me, day) : undefined
    });
  });

  r.get("/weights", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const days = Math.min(Number(req.query.days) || 90, 730);
    const since = addDays(localNow(req).day, -days);
    const entries = (await db.all<{ day: string; kg: number }>(
      "SELECT day, kg FROM weights WHERE user_id = ? AND day >= ? ORDER BY day", me.id, since
    ));
    res.json({ entries, goalWeightKg: me.goal_weight_kg, startWeightKg: entries[0]?.kg ?? me.weight_kg });
  });

  r.post("/weights", async (req, res) => {
    const me = uid(req);
    const body = parseBody(z.object({ kg: z.number().min(30).max(350), day: Day.optional() }), req.body);
    const day = body.day ?? localNow(req).day;
    (await db.run(
      `INSERT INTO weights (id, user_id, day, kg, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, day) DO UPDATE SET kg = excluded.kg`,
      newId(), me, day, body.kg, nowIso()
    ));
    (await db.run("UPDATE users SET weight_kg = ? WHERE id = ? AND CAST(? AS TEXT) >= COALESCE((SELECT MAX(day) FROM weights WHERE user_id = ?), '')", body.kg, me, day, me));
    res.status(201).json({ day, kg: body.kg, rewards: await rewardsFor(req, me, day) });
  });

  r.post("/activities", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const body = parseBody(ActivityInput, req.body);
    const weight = me.weight_kg ?? 70;
    let calories = body.calories;
    if (calories === undefined) {
      calories =
        body.kind === "steps"
          ? stepCalories(body.steps, weight)
          : Math.round(((MET[body.kind] ?? 4) * 3.5 * weight) / 200 * body.minutes);
    }
    const id = newId();
    const title = body.title || (body.kind === "steps" ? `${body.steps.toLocaleString("en-US")} steps` : body.kind[0].toUpperCase() + body.kind.slice(1));
    (await db.run(
      "INSERT INTO activities (id, user_id, day, kind, title, minutes, calories, steps, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      id, me.id, body.day ?? localNow(req).day, body.kind, title, body.minutes, calories, body.steps, nowIso()
    ));
    res.status(201).json({
      activity: { id, kind: body.kind, title, minutes: body.minutes, calories, steps: body.steps },
      rewards: await rewardsFor(req, me.id, body.day ?? localNow(req).day)
    });
  });

  // The phone reports its running total for a day, so replace the entry instead of adding another.
  r.put("/activities/phone-steps", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const body = parseBody(z.object({ day: Day, steps: z.number().int().min(1).max(100000) }), req.body);
    const steps = await db.tx(async () => {
      const saved = await db.one<{ n: number | null }>(
        "SELECT MAX(steps) n FROM activities WHERE user_id = ? AND day = ? AND kind = 'steps' AND title = ?",
        me.id, body.day, PHONE_STEPS_TITLE
      );
      // Never go backwards: a reinstalled app starts counting again from zero.
      const total = Math.max(body.steps, Number(saved?.n ?? 0));
      await db.run("DELETE FROM activities WHERE user_id = ? AND day = ? AND kind = 'steps' AND title = ?", me.id, body.day, PHONE_STEPS_TITLE);
      await db.run(
        "INSERT INTO activities (id, user_id, day, kind, title, minutes, calories, steps, created_at) VALUES (?, ?, ?, 'steps', ?, 0, ?, ?, ?)",
        newId(), me.id, body.day, PHONE_STEPS_TITLE, stepCalories(total, me.weight_kg ?? 70), total, nowIso()
      );
      return total;
    });
    res.json({ day: body.day, steps, rewards: await rewardsFor(req, me.id, body.day) });
  });

  // The last few different workouts, so repeating one takes a single tap.
  r.get("/activities/recent", async (req, res) => {
    const workouts = await db.all<{ kind: string; title: string; minutes: number }>(
      `SELECT kind, title, minutes FROM activities
       WHERE user_id = ? AND kind <> 'steps' AND minutes > 0
       GROUP BY kind, title, minutes ORDER BY MAX(created_at) DESC LIMIT 5`,
      uid(req)
    );
    res.json({ workouts: workouts.map((w) => ({ kind: w.kind, title: w.title, minutes: Number(w.minutes) })) });
  });

  r.delete("/activities/:id", async (req, res) => {
    const result = (await db.run("DELETE FROM activities WHERE id = ? AND user_id = ?", req.params.id, uid(req)));
    if (!result.changes) throw new HttpError(404, "Activity not found.");
    res.status(204).end();
  });

  r.get("/foods", (req, res) => {
    res.json({ foods: searchFoods(String(req.query.q ?? ""), 30) });
  });

  // Packaged food by barcode (EAN-8/13, UPC-A/E) from Open Food Facts, cached locally.
  r.get("/foods/barcode/:code", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const code = String(req.params.code).replace(/\D/g, "");
    const product = await lookupBarcode(db, productFetcher, code);
    if (!product) throw new HttpError(404, "We couldn't find that barcode. Snap the food or describe it instead.");
    const portion = product.perServing ?? product.per100g;
    const ctx = {
      calorieGoal: me.calorie_goal,
      proteinGoal: me.protein_goal,
      eatenToday: (await dayTotals(db, me.id, localNow(req).day)),
      goal: me.goal as "lose" | "maintain" | "gain" | null,
      diet: me.diet as "classic" | "pescatarian" | "vegetarian" | "vegan" | null
    };
    const insights = mealInsights(portion, ctx);
    if (product.novaGroup === 4) insights.push("Ultra-processed (NOVA 4). Fine now and then; pair it with whole foods.");
    if (product.nutriScore === "a" || product.nutriScore === "b") insights.push(`Nutri-Score ${product.nutriScore.toUpperCase()}: a solid everyday choice.`);
    res.json({ product, healthScore: scoreMeal(portion), insights: insights.slice(0, 4) });
  });

  // ---- AI food snap --------------------------------------------------------
  const recent = new Map<string, number[]>();
  const LIMIT_PER_HOUR = 40;

  r.post("/ai/analyze", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const body = parseBody(
      z
        .object({
          image: z.string().min(20).optional(),
          note: z.string().trim().max(400).optional(),
          mealType: z.enum(MEAL_TYPES).optional()
        })
        .refine((b) => b.image || b.note, "Send a photo or describe the meal."),
      req.body
    );

    const now = Date.now();
    const hits = (recent.get(me.id) ?? []).filter((t) => now - t < 3_600_000);
    if (hits.length >= LIMIT_PER_HOUR) throw new HttpError(429, "That's a lot of snaps! Try again in a bit.");
    hits.push(now);
    recent.set(me.id, hits);

    const image = body.image ? decodeImage(body.image) : undefined;
    const local = localNow(req);
    const ctx = {
      calorieGoal: me.calorie_goal,
      proteinGoal: me.protein_goal,
      eatenToday: (await dayTotals(db, me.id, local.day)),
      goal: me.goal as "lose" | "maintain" | "gain" | null,
      diet: me.diet as "classic" | "pescatarian" | "vegetarian" | "vegan" | null
    };
    const { analysis, provider } = await analyzeMeal(
      {
        image: image ? { base64: image.base64, mimeType: image.mimeType, sizeBytes: image.buffer.length } : undefined,
        note: body.note,
        mealType: body.mealType,
        ctx
      },
      { localTime: local.time }
    );
    const imageUrl = image && analysis.isFood ? await saveImage(db, me.id, image) : null;
    res.json({ analysis, imageUrl, provider });
  });

  return r;
}
