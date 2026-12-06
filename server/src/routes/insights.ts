import { Router } from "express";
import { uid } from "../auth.js";
import { getUser, type MealRow } from "../services.js";
import { activeDays, frozenDays, mealDays, streakFromDays } from "../streaks.js";
import { addDays, HttpError, isDay, json, localNow } from "../util.js";
import type { Ctx } from "./context.js";

type DayStat = {
  day: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  meals: number;
  burned: number;
  waterMl: number;
  avgHealthScore: number | null;
};

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

export function insightRoutes({ db, auth }: Ctx) {
  const r = Router();
  r.use(["/insights", "/streak"], auth.requireAuth);

  /** Streak + a 5-week activity calendar, like the flame grid in Snapchat / Duolingo. */
  r.get("/streak", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const today = localNow(req).day;
    const days = (await activeDays(db, me.id, today));
    const meals = new Set(await mealDays(db, me.id, today));
    const frozen = new Set(await frozenDays(db, me.id, today));
    const calendar = Array.from({ length: 35 }, (_, i) => {
      const day = addDays(today, i - 34);
      // A day with a meal is logged; a day only a freeze covered is frozen.
      return { day, active: meals.has(day), frozen: !meals.has(day) && frozen.has(day) };
    });
    res.json({ streak: streakFromDays(days, today), goal: me.streak_goal ?? 14, calendar, totalActiveDays: meals.size });
  });

  r.get("/insights/week", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const end = typeof req.query.end === "string" ? req.query.end : localNow(req).day;
    if (!isDay(end)) throw new HttpError(400, "Use a YYYY-MM-DD end day.");
    const start = addDays(end, -6);

    const meals = (await db.all<MealRow>("SELECT * FROM meals WHERE user_id = ? AND day BETWEEN ? AND ? ORDER BY day, logged_time", me.id, start, end));
    const burnedRows = (await db.all<{ day: string; burned: number }>(
      "SELECT day, SUM(calories) burned FROM activities WHERE user_id = ? AND day BETWEEN ? AND ? GROUP BY day", me.id, start, end
    ));
    const waterRows = (await db.all<{ day: string; ml: number }>("SELECT day, ml FROM water WHERE user_id = ? AND day BETWEEN ? AND ?", me.id, start, end));

    const days: DayStat[] = Array.from({ length: 7 }, (_, i) => {
      const day = addDays(start, i);
      const dm = meals.filter((m) => m.day === day);
      const scored = dm.filter((m) => m.health_score != null);
      return {
        day,
        calories: Math.round(dm.reduce((s, m) => s + m.calories, 0)),
        protein: Math.round(dm.reduce((s, m) => s + m.protein, 0)),
        carbs: Math.round(dm.reduce((s, m) => s + m.carbs, 0)),
        fat: Math.round(dm.reduce((s, m) => s + m.fat, 0)),
        fiber: Math.round(dm.reduce((s, m) => s + m.fiber, 0)),
        meals: dm.length,
        burned: Math.round(burnedRows.find((b) => b.day === day)?.burned ?? 0),
        waterMl: waterRows.find((w) => w.day === day)?.ml ?? 0,
        avgHealthScore: scored.length ? Math.round((scored.reduce((s, m) => s + (m.health_score ?? 0), 0) / scored.length) * 10) / 10 : null
      };
    });

    const logged = days.filter((d) => d.meals > 0);
    const avg = (key: keyof DayStat) =>
      logged.length ? Math.round(logged.reduce((s, d) => s + Number(d[key] ?? 0), 0) / logged.length) : 0;
    const onTarget = logged.filter((d) => Math.abs(d.calories - (me.calorie_goal + d.burned)) <= (me.calorie_goal + d.burned) * 0.1).length;
    const proteinHit = logged.filter((d) => d.protein >= me.protein_goal * 0.9).length;
    const waterHit = days.filter((d) => d.waterMl >= me.water_goal_ml).length;

    // Which meal slot carries the most calories, and which foods keep showing up.
    const bySlot: Record<string, number> = {};
    const foodCount = new Map<string, number>();
    let lateNight = 0;
    let best: MealRow | null = null;
    for (const m of meals) {
      bySlot[m.meal_type] = (bySlot[m.meal_type] ?? 0) + m.calories;
      if (m.logged_time >= "21:30") lateNight += 1;
      if (m.health_score != null && (!best || m.health_score > (best.health_score ?? 0))) best = m;
      const items = json<Array<{ name?: string }>>(m.items_json, []);
      const names = items.length ? items.map((it) => it.name ?? "") : [m.title];
      for (const n of names) if (n) foodCount.set(n, (foodCount.get(n) ?? 0) + 1);
    }
    const totalCal = meals.reduce((s, m) => s + m.calories, 0);
    const topSlot = Object.entries(bySlot).sort((a, b) => b[1] - a[1])[0];
    const topFoods = [...foodCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }));
    const scores = meals.filter((m) => m.health_score != null).map((m) => m.health_score as number);
    const avgScore = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;

    const insights: Array<{ icon: string; text: string; tone: "good" | "tip" | "info" }> = [];
    if (logged.length === 0) {
      insights.push({ icon: "camera-outline", text: "Snap your first meal to unlock weekly insights.", tone: "info" });
    } else {
      insights.push({
        icon: "locate-outline",
        text: `You stayed within 10% of your calorie target on ${onTarget} of ${logged.length} logged days.`,
        tone: onTarget >= Math.ceil(logged.length / 2) ? "good" : "tip"
      });
      insights.push({
        icon: "barbell-outline",
        text: `Protein goal hit on ${proteinHit}/${logged.length} days (avg ${avg("protein")} g vs ${me.protein_goal} g).`,
        tone: proteinHit >= Math.ceil(logged.length / 2) ? "good" : "tip"
      });
      if (topSlot && totalCal > 0) {
        insights.push({ icon: "restaurant-outline", text: `${pct(topSlot[1], totalCal)}% of your calories came at ${topSlot[0]}.`, tone: "info" });
      }
      if (avg("fiber") < 20) insights.push({ icon: "leaf-outline", text: `Fiber averaged ${avg("fiber")} g/day. Aim for 25 g+ with veggies, fruit and legumes.`, tone: "tip" });
      if (lateNight >= 2) insights.push({ icon: "moon-outline", text: `${lateNight} meals logged after 9:30 pm this week. Earlier dinners can help sleep and hunger.`, tone: "tip" });
      if (best) insights.push({ icon: "star-outline", text: `Best-scoring meal: ${best.title} (${best.health_score}/10).`, tone: "good" });
      if (waterHit > 0) insights.push({ icon: "water-outline", text: `Water goal reached on ${waterHit} day${waterHit === 1 ? "" : "s"}.`, tone: waterHit >= 4 ? "good" : "info" });
    }

    res.json({
      start,
      end,
      goals: { calories: me.calorie_goal, protein: me.protein_goal, waterMl: me.water_goal_ml },
      days,
      summary: {
        loggedDays: logged.length,
        avgCalories: avg("calories"),
        avgProtein: avg("protein"),
        avgFiber: avg("fiber"),
        onTargetDays: onTarget,
        proteinHitDays: proteinHit,
        waterHitDays: waterHit,
        avgHealthScore: avgScore,
        totalBurned: days.reduce((s, d) => s + d.burned, 0)
      },
      topFoods,
      insights
    });
  });

  return r;
}
