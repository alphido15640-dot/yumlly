/**
 * Fills the local database with demo people, two weeks of meals, snaps, reactions and
 * streaks so every screen has something to show.
 *
 *   npm run seed            (adds demo data, keeps anything else)
 *   npm run seed -- --reset (wipes the database first)
 *
 * All demo accounts use the password in DEMO_PASSWORD below.
 */
import fs from "node:fs";
import { hashPassword } from "./auth.js";
import { config } from "./config.js";
import { Db } from "./db.js";
import { FOODS } from "./foods.js";
import { computePlan } from "./nutrition.js";
import { addDays, newId, pickAvatarColor } from "./util.js";

export const DEMO_PASSWORD = "yumlly-demo-123";

// Demo accounts have a published password, so they never go into a hosted database.
if (config.databaseUrl) {
  console.error("Refusing to seed: DATABASE_URL points at a real database. Unset it to seed the local one.");
  process.exit(1);
}
if (process.argv.includes("--reset")) fs.rmSync(config.localDatabaseDir, { recursive: true, force: true });

const db = new Db(config.localDatabaseDir);
const now = new Date();
const pad = (n: number) => String(n).padStart(2, "0");
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const food = new Map(FOODS.map((f) => [f.id, f]));

type Person = {
  username: string;
  name: string;
  email: string;
  bio: string;
  sex: "female" | "male";
  birthYear: number;
  heightCm: number;
  weightKg: number;
  goalWeightKg: number;
  goal: "lose" | "maintain" | "gain";
  diet: "classic" | "vegetarian" | "vegan" | "pescatarian";
};

const PEOPLE: Person[] = [
  { username: "demo", name: "Ananya", email: "demo@yumlly.app", bio: "Snacking smarter, one meal at a time", sex: "female", birthYear: 1997, heightCm: 163, weightKg: 68, goalWeightKg: 60, goal: "lose", diet: "vegetarian" },
  { username: "priya.eats", name: "Priya", email: "priya@yumlly.app", bio: "Strength training, 5 am club", sex: "female", birthYear: 1995, heightCm: 160, weightKg: 57, goalWeightKg: 57, goal: "maintain", diet: "classic" },
  { username: "rohan_lifts", name: "Rohan", email: "rohan@yumlly.app", bio: "Bulking season. Send biryani.", sex: "male", birthYear: 1994, heightCm: 178, weightKg: 72, goalWeightKg: 78, goal: "gain", diet: "classic" },
  { username: "sam.runs", name: "Sam", email: "sam@yumlly.app", bio: "Training for a half marathon", sex: "male", birthYear: 1999, heightCm: 182, weightKg: 80, goalWeightKg: 76, goal: "lose", diet: "pescatarian" },
  { username: "mia.green", name: "Mia", email: "mia@yumlly.app", bio: "Plant-based", sex: "female", birthYear: 2000, heightCm: 168, weightKg: 61, goalWeightKg: 61, goal: "maintain", diet: "vegan" }
];

async function ensureUser(p: Person): Promise<string> {
  const existing = (await db.one<{ id: string }>("SELECT id FROM users WHERE username = ?", p.username));
  if (existing) return existing.id;
  const id = newId();
  const plan = computePlan(
    { sex: p.sex, age: Number(today.slice(0, 4)) - p.birthYear, heightCm: p.heightCm, weightKg: p.weightKg, goalWeightKg: p.goalWeightKg, activityLevel: "moderate", goal: p.goal, weeklyRateKg: 0.5 },
    today
  );
  (await db.run(
    `INSERT INTO users (id, email, password_hash, username, display_name, avatar_color, bio, sex, birth_year, height_cm, weight_kg,
       goal_weight_kg, activity_level, goal, diet, weekly_rate_kg, streak_goal, calorie_goal, protein_goal, carbs_goal, fat_goal,
       water_goal_ml, step_goal, onboarded, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'moderate', ?, ?, 0.5, 30, ?, ?, ?, ?, ?, ?, 1, ?)`,
    id, p.email, hashPassword(DEMO_PASSWORD), p.username, p.name, pickAvatarColor(p.username), p.bio, p.sex, p.birthYear,
    p.heightCm, p.weightKg, p.goalWeightKg, p.goal, p.diet, plan.calorieGoal, plan.proteinGoal, plan.carbsGoal, plan.fatGoal,
    plan.waterGoalMl, plan.stepGoal, new Date(Date.now() - 30 * 86_400_000).toISOString()
  ));
  return id;
}

/** Local wall-clock time on `day`, never later than a few minutes ago (so "today" items aren't in the future). */
function at(day: string, time: string) {
  const t = Date.parse(`${day}T${time}:00`);
  return new Date(Math.min(t, Date.now() - 5 * 60_000)).toISOString();
}

async function addMeal(userId: string, day: string, time: string, mealType: string, title: string, parts: Array<[string, number]>) {
  const items = parts.map(([fid, qty]) => {
    const f = food.get(fid)!;
    return { name: f.name, portion: qty === 1 ? f.serving : `${qty} x ${f.serving}`, grams: f.grams * qty, calories: Math.round(f.calories * qty), protein: f.protein * qty, carbs: f.carbs * qty, fat: f.fat * qty, fiber: f.fiber * qty };
  });
  const sum = (k: "calories" | "protein" | "carbs" | "fat" | "fiber" | "sugar" | "sodiumMg") =>
    Math.round(parts.reduce((s, [fid, qty]) => s + (food.get(fid)![k] as number) * qty, 0) * 10) / 10;
  const id = newId();
  const score = Math.max(1, Math.min(10, Math.round(4 + sum("protein") / 12 + sum("fiber") / 4 - sum("sugar") / 15)));
  (await db.run(
    `INSERT INTO meals (id, user_id, day, logged_time, meal_type, title, calories, protein, carbs, fat, fiber, sugar, sodium_mg,
       health_score, items_json, analysis_json, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ai', ?)`,
    id, userId, day, time, mealType, title, sum("calories"), sum("protein"), sum("carbs"), sum("fat"), sum("fiber"), sum("sugar"),
    sum("sodiumMg"), score, JSON.stringify(items),
    JSON.stringify({ insights: [], tags: score >= 7 ? ["balanced"] : ["treat"], micronutrients: [] }), at(day, time)
  ));
  return { id, title, calories: sum("calories"), protein: sum("protein"), carbs: sum("carbs"), fat: sum("fat"), healthScore: score };
}

async function addSnap(userId: string, day: string, time: string, s: { kind: string; caption: string; stats?: Record<string, unknown>; mealId?: string; story?: boolean }) {
  const id = newId();
  const created = at(day, time);
  const expires = s.story ? new Date(Date.parse(created) + 24 * 3_600_000).toISOString() : null;
  (await db.run(
    `INSERT INTO snaps (id, user_id, kind, caption, meal_id, stats_json, in_feed, in_story, day, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    id, userId, s.kind, s.caption, s.mealId, JSON.stringify(s.stats ?? {}), s.story ? 1 : 0, day, expires, created
  ));
  return id;
}

async function befriend(a: string, b: string, status: "accepted" | "pending" = "accepted") {
  const exists = (await db.one("SELECT 1 FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)", a, b, b, a));
  if (exists) return;
  (await db.run(
    "INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, accepted_at) VALUES (?, ?, ?, ?, ?, ?)",
    newId(), a, b, status, new Date(Date.now() - 20 * 86_400_000).toISOString(), status === "accepted" ? new Date(Date.now() - 19 * 86_400_000).toISOString() : null
  ));
}

const ids = Object.fromEntries((await Promise.all(PEOPLE.map(async (p) => [p.username, (await ensureUser(p))]))));
const alreadySeeded = await db.one("SELECT 1 FROM meals WHERE user_id = ?", ids.demo);

if (!alreadySeeded) {
  await db.tx(async () => {
    (await befriend(ids.demo, ids["priya.eats"]));
    (await befriend(ids["rohan_lifts"], ids.demo));
    (await befriend(ids.demo, ids["sam.runs"]));
    (await befriend(ids["priya.eats"], ids["rohan_lifts"]));
    (await befriend(ids["mia.green"], ids.demo, "pending"));

    const demoPlates: Array<[string, string, string, Array<[string, number]>]> = [
      ["08:30", "breakfast", "Poha & masala chai", [["poha", 1], ["chai", 1]]],
      ["13:15", "lunch", "Dal, rice & salad", [["dal", 1], ["rice", 1], ["salad", 1]]],
      ["17:00", "snack", "Greek yogurt", [["greek-yogurt", 1]]],
      ["20:30", "dinner", "Paneer tikka with roti", [["paneer", 1], ["roti", 1], ["salad", 1]]]
    ];

    // Ananya: logged every day for the last 8 days (+ an older run), so her streak is 8 incl. today.
    for (let back = 13; back >= 0; back--) {
      if (back === 8) continue; // the day the streak broke
      const day = addDays(today, -back);
      const plates = back === 0 ? demoPlates.slice(0, 2) : demoPlates;
      for (const [time, type, title, parts] of plates) (await addMeal(ids.demo, day, time, type, title, parts));
      (await db.run("INSERT INTO water (user_id, day, ml) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", ids.demo, day, back === 0 ? 1000 : 1750 + (back % 3) * 250));
      if (back % 2 === 0) {
        (await db.run(
          "INSERT INTO activities (id, user_id, day, kind, title, minutes, calories, steps, created_at) VALUES (?, ?, ?, 'walk', 'Evening walk', 35, 140, 4200, ?)",
          newId(), ids.demo, day, at(day, "19:00")
        ));
      }
      (await db.run("INSERT INTO weights (id, user_id, day, kg, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING", newId(), ids.demo, day, Math.round((68 - (13 - back) * 0.12) * 10) / 10, at(day, "07:30")));
      // Ananya and Priya both snapped every day since the break (7-day duo streak), but Ananya hasn't snapped yet today.
      if (back >= 1 && back <= 12) {
        (await addSnap(ids.demo, day, "13:30", { kind: "meal", caption: back % 3 === 0 ? "Comfort food done right" : "Lunch", stats: { title: "Dal, rice & salad", calories: 530, protein: 18, carbs: 84, fat: 10, healthScore: 8, tags: ["fiber-rich"] } }));
      }
    }

    for (let back = 12; back >= 0; back--) {
      const day = addDays(today, -back);
      const m = (await addMeal(ids["priya.eats"], day, "08:00", "breakfast", "Omelette & toast", [["omelette", 1], ["toast", 1]]));
      (await addSnap(ids["priya.eats"], day, "08:15", { kind: "meal", caption: back === 0 ? "Day 13 of hitting my protein target" : "Breakfast of champions", mealId: m.id, stats: { ...m, tags: ["high-protein"] }, story: back === 0 }));
    }
    for (let back = 5; back >= 0; back--) {
      const day = addDays(today, -back);
      (await addMeal(ids["rohan_lifts"], day, "14:00", "lunch", "Chicken biryani", [["biryani", 1], ["curd", 1]]));
      (await addSnap(ids["rohan_lifts"], day, "18:30", { kind: "workout", caption: back === 0 ? "Leg day" : "Push day", stats: { workout: back % 2 ? "Strength" : "HIIT", minutes: 55, calories: 380 }, story: back === 0 }));
      if (back >= 1) (await addSnap(ids.demo, day, "21:00", { kind: "moment", caption: "Evening walk", stats: { workout: "Walk", minutes: 35, calories: 140 } }));
    }
    for (let back = 3; back >= 1; back--) {
      const day = addDays(today, -back);
      (await addSnap(ids["sam.runs"], day, "07:00", { kind: "workout", caption: `${8 + back} km easy run, legs feel great`, stats: { workout: "Run", minutes: 50 + back * 4, calories: 520 + back * 30 } }));
    }
    const samStory = (await addSnap(ids["sam.runs"], today, "07:10", { kind: "progress", caption: "Down 3 kg since I started logging", stats: { metric: "Weight", from: 80, to: 77 }, story: true }));

    // Some reactions and comments so the feed feels alive.
    const recentDemo = (await db.all<{ id: string }>("SELECT id FROM snaps WHERE user_id = ? ORDER BY created_at DESC LIMIT 3", ids.demo));
    for (const s of recentDemo) {
      (await db.run("INSERT INTO reactions (snap_id, user_id, emoji, created_at) VALUES (?, ?, '🔥', ?) ON CONFLICT DO NOTHING", s.id, ids["priya.eats"], new Date().toISOString()));
      (await db.run("INSERT INTO reactions (snap_id, user_id, emoji, created_at) VALUES (?, ?, '😋', ?) ON CONFLICT DO NOTHING", s.id, ids["rohan_lifts"], new Date().toISOString()));
    }
    if (recentDemo[0]) {
      (await db.run("INSERT INTO comments (id, snap_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?)", newId(), recentDemo[0].id, ids["priya.eats"], "That looks so good, could you share the recipe?", new Date().toISOString()));
    }
    (await db.run("INSERT INTO reactions (snap_id, user_id, emoji, created_at) VALUES (?, ?, '👏', ?) ON CONFLICT DO NOTHING", samStory, ids["priya.eats"], new Date().toISOString()));
    (await db.run(
      "INSERT INTO notifications (id, user_id, actor_id, type, body, day, created_at) VALUES (?, ?, ?, 'nudge', ?, ?, ?)",
      newId(), ids.demo, ids["priya.eats"], "Priya nudged you: share something today to continue your 7-day streak.", today, new Date().toISOString()
    ));
    (await db.run(
      "INSERT INTO notifications (id, user_id, actor_id, type, body, day, created_at) VALUES (?, ?, ?, 'friend_request', ?, ?, ?)",
      newId(), ids.demo, ids["mia.green"], "Mia wants to be friends", today, new Date().toISOString()
    ));
  });
}

console.log(alreadySeeded ? "Demo data already present." : "Demo data created.");
console.log(`Log in as "demo" (or demo@yumlly.app) with password: ${DEMO_PASSWORD}`);
await db.close();
