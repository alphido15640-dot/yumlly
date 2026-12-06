import type { Db } from "./db.js";
import { isTimeZone, localPartsIn, type Notifier } from "./push.js";
import type { UserRow } from "./services.js";
import { frozenDays, mealDays, personalStreak, streakFromDays } from "./streaks.js";
import { addDays, newId, nowIso } from "./util.js";

// ---- The rules ---------------------------------------------------------------
// The streak is a meal streak: a day counts when at least one meal is logged. Everything else
// (water, movement, sharing) earns XP and daily goals, but never keeps the streak alive.

export const MAX_FREEZES = 2;
export const FREEZE_COST_XP = 150;
export const MEALS_FOR_QUEST = 3;
export const MOVE_MINUTES = 20;
const MEAL_XP_CAP_PER_DAY = 5;

export const XP = { meal: 10, photoMeal: 5, scannedMeal: 3, questMeals: 15, questWater: 15, questMove: 15, perfectDay: 25, weighIn: 5, share: 5 };

/** XP for reaching a streak length for the first time in a run. Every 7th day also earns a freeze. */
export const MILESTONES: Record<number, number> = { 3: 15, 7: 30, 14: 50, 30: 100, 60: 150, 100: 250, 365: 500 };

/** The apple grows with the streak. */
export const TIERS = [
  { at: 1, name: "Seed" },
  { at: 3, name: "Sprout" },
  { at: 7, name: "Sapling" },
  { at: 14, name: "Tree" },
  { at: 30, name: "Orchard" },
  { at: 60, name: "Grove" },
  { at: 100, name: "Forest" },
  { at: 365, name: "Legend" }
];

export function tierFor(streak: number) {
  let index = -1;
  TIERS.forEach((t, i) => {
    if (streak >= t.at) index = i;
  });
  const next = TIERS[index + 1] ?? null;
  return { index, name: index >= 0 ? TIERS[index].name : null, next };
}

/** Level n starts at 50 * (n - 1)^2 XP: level 2 at 50, level 5 at 800, level 10 at 4,050. */
export function levelFor(xp: number) {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
  return { level, floor: 50 * (level - 1) ** 2, next: 50 * level ** 2 };
}

export const BADGES: Array<{ id: string; name: string; description: string; icon: string; target: number }> = [
  { id: "first_meal", name: "First bite", description: "Log your first meal", icon: "restaurant-outline", target: 1 },
  { id: "photo_meal", name: "Say cheese", description: "Log a meal from a photo", icon: "camera-outline", target: 1 },
  { id: "scanner", name: "Label reader", description: "Log a food by barcode", icon: "barcode-outline", target: 1 },
  { id: "streak_3", name: "Sprout", description: "3-day streak", icon: "leaf-outline", target: 3 },
  { id: "streak_7", name: "Sapling", description: "7-day streak", icon: "leaf", target: 7 },
  { id: "streak_14", name: "Tree", description: "14-day streak", icon: "flame-outline", target: 14 },
  { id: "streak_30", name: "Orchard", description: "30-day streak", icon: "flame", target: 30 },
  { id: "streak_100", name: "Forest", description: "100-day streak", icon: "trophy", target: 100 },
  { id: "hydro_7", name: "Well watered", description: "Reach your water goal on 7 days", icon: "water-outline", target: 7 },
  { id: "mover_5", name: "On the move", description: "Log 5 workouts", icon: "barbell-outline", target: 5 },
  { id: "perfect_1", name: "Perfect day", description: "Finish all three daily goals", icon: "ribbon-outline", target: 1 },
  { id: "perfect_7", name: "Perfect week", description: "Finish all daily goals on 7 days", icon: "ribbon", target: 7 },
  { id: "friends_3", name: "Squad", description: "Make 3 friends", icon: "people-outline", target: 3 },
  { id: "sharer", name: "Show and tell", description: "Share a post", icon: "share-outline", target: 1 },
  { id: "freeze_saved", name: "Saved by the freeze", description: "A freeze kept your streak alive", icon: "snow-outline", target: 1 }
];

// ---- Dealing with missed days -------------------------------------------------

/**
 * Looks at the days that have ended since we last checked. A missed day is covered by a
 * streak freeze if the user has one; otherwise the streak ends. Safe to call as often as
 * you like: each stretch of days is dealt with once.
 */
export async function settle(db: Db, notifier: Notifier | undefined, userId: string, today: string) {
  const out = { frozen: [] as string[], lostAt: null as number | null };
  const yesterday = addDays(today, -1);
  const user = await db.one<{ settled_through: string | null }>("SELECT settled_through FROM users WHERE id = ?", userId);
  if (!user) return out;
  const claim = await db.run("UPDATE users SET settled_through = ? WHERE id = ? AND (settled_through IS NULL OR settled_through < ?)", yesterday, userId, yesterday);
  if (!claim.changes || !user.settled_through) return out; // first look at this account, or someone else already did it

  const meals = new Set(await mealDays(db, userId, today));
  const covered = new Set([...meals, ...(await frozenDays(db, userId, today))]);
  let stock = (await db.one<{ freezes: number }>("SELECT freezes FROM users WHERE id = ?", userId))?.freezes ?? 0;
  let carrying = covered.has(user.settled_through);

  for (let day = addDays(user.settled_through, 1); day <= yesterday; day = addDays(day, 1)) {
    if (meals.has(day)) {
      carrying = true;
    } else if (carrying && stock > 0) {
      await db.run("INSERT INTO streak_freezes (user_id, day, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", userId, day, nowIso());
      covered.add(day);
      stock -= 1;
      out.frozen.push(day);
    } else if (carrying) {
      out.lostAt = streakFromDays(covered, addDays(day, -1)).current;
      carrying = false;
    }
  }

  if (out.frozen.length) await db.run("UPDATE users SET freezes = ? WHERE id = ?", stock, userId);
  if (notifier) {
    if (out.frozen.length) {
      const streak = (await personalStreak(db, userId, today)).current;
      const left = stock === 0 ? "That was your last freeze." : `You have ${stock} freeze${stock === 1 ? "" : "es"} left.`;
      await notifier.notify({
        userId, type: "streak_freeze", day: today, title: "Streak freeze used",
        body: `A freeze covered ${out.frozen.length === 1 ? "yesterday" : `${out.frozen.length} missed days`} and kept your ${streak}-day streak alive. ${left} Log a meal today.`
      });
    }
    if (out.lostAt) {
      await notifier.notify({
        userId, type: "streak_lost", day: today, title: "Your streak ended",
        body: `Your ${out.lostAt}-day streak ended. It happens to everyone. Log a meal today and start a new one.`
      });
    }
  }
  return out;
}

/** Settles everyone once their local morning has started, so the news arrives when they are awake. */
export async function runSettlements(db: Db, notifier: Notifier, opts: { now?: Date; fromHour?: number } = {}) {
  const now = opts.now ?? new Date();
  const users = await db.all<UserRow & { timezone: string }>("SELECT * FROM users WHERE timezone IS NOT NULL AND settled_through IS NOT NULL");
  let settled = 0;
  for (const u of users) {
    if (!isTimeZone(u.timezone)) continue;
    const { day, hour } = localPartsIn(u.timezone, now);
    if (hour < (opts.fromHour ?? 7) || (u.settled_through ?? "") >= addDays(day, -1)) continue;
    const result = await settle(db, notifier, u.id, day);
    if (result.frozen.length || result.lostAt) settled += 1;
  }
  return settled;
}

// ---- Rewards ------------------------------------------------------------------

export type Rewards = {
  xp: number;
  items: Array<{ label: string; xp: number }>;
  level: number | null;
  badges: Array<{ id: string; name: string }>;
  milestone: { days: number; tier: string | null } | null;
  freezeEarned: boolean;
};

const empty = (): Rewards => ({ xp: 0, items: [], level: null, badges: [], milestone: null, freezeEarned: false });

async function grant(db: Db, userId: string, key: string, kind: string, amount: number, day: string) {
  const res = await db.run(
    "INSERT INTO xp_events (id, user_id, key, kind, amount, day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, key) DO NOTHING",
    newId(), userId, key, kind, amount, day, nowIso()
  );
  return res.changes > 0;
}

export const earnedXp = async (db: Db, userId: string) =>
  Number((await db.one<{ n: number | null }>("SELECT SUM(amount) n FROM xp_events WHERE user_id = ? AND amount > 0", userId))?.n ?? 0);

export const xpBalance = async (db: Db, userId: string) =>
  Number((await db.one<{ n: number | null }>("SELECT SUM(amount) n FROM xp_events WHERE user_id = ?", userId))?.n ?? 0);

export const weeklyXp = async (db: Db, userId: string, sinceDay: string) =>
  Number((await db.one<{ n: number | null }>("SELECT SUM(amount) n FROM xp_events WHERE user_id = ? AND amount > 0 AND day >= ?", userId, sinceDay))?.n ?? 0);

/** How far along each of today's three goals is. */
export async function dailyGoals(db: Db, user: UserRow, day: string) {
  const meals = Number((await db.one<{ n: number }>("SELECT COUNT(*) n FROM meals WHERE user_id = ? AND day = ?", user.id, day))?.n ?? 0);
  const water = Number((await db.one<{ ml: number }>("SELECT ml FROM water WHERE user_id = ? AND day = ?", user.id, day))?.ml ?? 0);
  const move = await db.one<{ steps: number | null; minutes: number | null }>("SELECT SUM(steps) steps, SUM(minutes) minutes FROM activities WHERE user_id = ? AND day = ?", user.id, day);
  const steps = Number(move?.steps ?? 0);
  const minutes = Number(move?.minutes ?? 0);
  const moveProgress = Math.min(1, Math.max(steps / Math.max(1, user.step_goal), minutes / MOVE_MINUTES));
  return [
    {
      id: "meals", label: "Log your meals", detail: `${Math.min(meals, MEALS_FOR_QUEST)} of ${MEALS_FOR_QUEST} meals`,
      progress: Math.min(1, meals / MEALS_FOR_QUEST), done: meals >= MEALS_FOR_QUEST, xp: XP.questMeals
    },
    {
      id: "water", label: "Drink enough water", detail: `${(water / 1000).toFixed(1)} of ${(user.water_goal_ml / 1000).toFixed(1)} L`,
      progress: Math.min(1, water / Math.max(1, user.water_goal_ml)), done: water >= user.water_goal_ml, xp: XP.questWater
    },
    {
      id: "move", label: "Get moving", detail: `${steps.toLocaleString("en-US")} of ${user.step_goal.toLocaleString("en-US")} steps, or a ${MOVE_MINUTES}-minute workout`,
      progress: moveProgress, done: moveProgress >= 1, xp: XP.questMove
    }
  ];
}

/** Numbers behind each badge, as { badge id: current value }. */
async function badgeValues(db: Db, userId: string, today: string): Promise<Record<string, number>> {
  const count = async (sql: string, ...params: unknown[]) => Number((await db.one<{ n: number }>(sql, ...(params as string[])))?.n ?? 0);
  const streak = await personalStreak(db, userId, today);
  return {
    first_meal: await count("SELECT COUNT(*) n FROM meals WHERE user_id = ?", userId),
    photo_meal: await count("SELECT COUNT(*) n FROM meals WHERE user_id = ? AND source = 'ai'", userId),
    scanner: await count("SELECT COUNT(*) n FROM meals WHERE user_id = ? AND source = 'barcode'", userId),
    streak_3: streak.longest, streak_7: streak.longest, streak_14: streak.longest, streak_30: streak.longest, streak_100: streak.longest,
    hydro_7: await count("SELECT COUNT(*) n FROM xp_events WHERE user_id = ? AND kind = 'quest_water'", userId),
    mover_5: await count("SELECT COUNT(*) n FROM activities WHERE user_id = ? AND minutes > 0", userId),
    perfect_1: await count("SELECT COUNT(*) n FROM xp_events WHERE user_id = ? AND kind = 'perfect_day'", userId),
    perfect_7: await count("SELECT COUNT(*) n FROM xp_events WHERE user_id = ? AND kind = 'perfect_day'", userId),
    friends_3: await count("SELECT COUNT(*) n FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)", userId, userId),
    sharer: await count("SELECT COUNT(*) n FROM snaps WHERE user_id = ?", userId),
    freeze_saved: await count("SELECT COUNT(*) n FROM streak_freezes WHERE user_id = ?", userId)
  };
}

/**
 * Hands out whatever the user has earned for `day`: XP for meals and goals, streak milestones,
 * badges. Every reward can be claimed once, so calling this after any change is safe. Only today
 * and yesterday earn, so old days cannot be farmed.
 */
export async function awardProgress(db: Db, userId: string, day: string, today: string): Promise<Rewards> {
  const rewards = empty();
  if (day > today || day < addDays(today, -1)) return rewards;
  const user = await db.one<UserRow>("SELECT * FROM users WHERE id = ?", userId);
  if (!user) return rewards;
  const before = levelFor(await earnedXp(db, userId)).level;

  const give = async (key: string, kind: string, amount: number, label: string) => {
    if (await grant(db, userId, key, kind, amount, day)) {
      rewards.xp += amount;
      rewards.items.push({ label, xp: amount });
    }
  };

  const meals = await db.all<{ id: string; source: string }>("SELECT id, source FROM meals WHERE user_id = ? AND day = ? ORDER BY created_at", userId, day);
  for (const meal of meals.slice(0, MEAL_XP_CAP_PER_DAY)) {
    const bonus = meal.source === "ai" ? XP.photoMeal : meal.source === "barcode" ? XP.scannedMeal : 0;
    await give(`meal:${meal.id}`, "meal", XP.meal + bonus, "Meal logged");
  }

  const goals = await dailyGoals(db, user, day);
  const done = Object.fromEntries(goals.map((g) => [g.id, g.done]));
  if (done.meals) await give(`quest_meals:${day}`, "quest_meals", XP.questMeals, "Meals goal");
  if (done.water) await give(`quest_water:${day}`, "quest_water", XP.questWater, "Water goal");
  if (done.move) await give(`quest_move:${day}`, "quest_move", XP.questMove, "Movement goal");
  if (done.meals && done.water && done.move) await give(`perfect:${day}`, "perfect_day", XP.perfectDay, "Perfect day");

  if (await db.one("SELECT 1 FROM weights WHERE user_id = ? AND day = ?", userId, day)) await give(`weigh:${day}`, "weigh_in", XP.weighIn, "Weigh-in");
  if (await db.one("SELECT 1 FROM snaps WHERE user_id = ? AND day = ?", userId, day)) await give(`share:${day}`, "share", XP.share, "Shared a post");

  // Streak milestones belong to a particular run of days, so a new run can earn them again.
  const streak = await personalStreak(db, userId, today);
  if (day === today && streak.activeToday) {
    const startDay = addDays(today, -(streak.current - 1));
    for (const [length, bonus] of Object.entries(MILESTONES)) {
      const days = Number(length);
      if (streak.current < days) continue;
      if (await grant(db, userId, `milestone:${days}:${startDay}`, "milestone", bonus, day)) {
        rewards.xp += bonus;
        rewards.items.push({ label: `${days}-day streak`, xp: bonus });
        rewards.milestone = { days, tier: tierFor(days).name };
        if (days % 7 === 0 && (await grant(db, userId, `freeze:${days}:${startDay}`, "freeze_gift", 0, day))) {
          const got = await db.run("UPDATE users SET freezes = freezes + 1 WHERE id = ? AND freezes < ?", userId, MAX_FREEZES);
          rewards.freezeEarned = got.changes > 0;
        }
      }
    }
  }

  const values = await badgeValues(db, userId, today);
  for (const badge of BADGES) {
    if ((values[badge.id] ?? 0) >= badge.target) {
      const res = await db.run("INSERT INTO badges_earned (user_id, badge, earned_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", userId, badge.id, nowIso());
      if (res.changes > 0) rewards.badges.push({ id: badge.id, name: badge.name });
    }
  }

  const after = levelFor(await earnedXp(db, userId)).level;
  if (after > before) rewards.level = after;
  return rewards;
}

/** Only send the app a reward when there is something to celebrate. */
export const worthShowing = (r: Rewards) => (r.xp > 0 || r.badges.length > 0 || r.freezeEarned ? r : undefined);

// ---- The Game screen ------------------------------------------------------------

export async function gameSummary(db: Db, userId: string, today: string) {
  const user = (await db.one<UserRow & { freezes: number }>("SELECT * FROM users WHERE id = ?", userId))!;
  const streak = await personalStreak(db, userId, today);
  const total = await earnedXp(db, userId);
  const level = levelFor(total);
  const values = await badgeValues(db, userId, today);
  const earned = new Map((await db.all<{ badge: string; earned_at: string }>("SELECT badge, earned_at FROM badges_earned WHERE user_id = ?", userId)).map((b) => [b.badge, b.earned_at]));
  const tier = tierFor(streak.current);
  const goals = await dailyGoals(db, user, today);

  return {
    xp: {
      total, level: level.level, levelFloor: level.floor, nextLevelAt: level.next,
      balance: await xpBalance(db, userId), week: await weeklyXp(db, userId, addDays(today, -6)), today: await weeklyXp(db, userId, today)
    },
    streak: {
      ...streak,
      tier: tier.name, tierIndex: tier.index, nextTier: tier.next,
      freezes: user.freezes, maxFreezes: MAX_FREEZES, freezeCost: FREEZE_COST_XP
    },
    goals: { day: today, items: goals, perfect: goals.every((g) => g.done) },
    badges: BADGES.map((b) => ({
      id: b.id, name: b.name, description: b.description, icon: b.icon, target: b.target,
      value: Math.min(b.target, values[b.id] ?? 0), earned: earned.has(b.id), earnedAt: earned.get(b.id) ?? null
    })),
    freezeHistory: await db.all<{ day: string; createdAt: string }>(
      "SELECT day, created_at AS \"createdAt\" FROM streak_freezes WHERE user_id = ? ORDER BY day DESC LIMIT 10", userId
    ),
    tiers: TIERS
  };
}

/** Spend XP on one more streak freeze. */
export async function buyFreeze(db: Db, userId: string): Promise<"ok" | "full" | "poor"> {
  return db.tx(async () => {
    const user = await db.one<{ freezes: number }>("SELECT freezes FROM users WHERE id = ?", userId);
    if (!user || user.freezes >= MAX_FREEZES) return "full";
    if ((await xpBalance(db, userId)) < FREEZE_COST_XP) return "poor";
    await db.run(
      "INSERT INTO xp_events (id, user_id, key, kind, amount, day, created_at) VALUES (?, ?, ?, 'spend_freeze', ?, ?, ?)",
      newId(), userId, `spend:${newId()}`, -FREEZE_COST_XP, nowIso().slice(0, 10), nowIso()
    );
    await db.run("UPDATE users SET freezes = freezes + 1 WHERE id = ?", userId);
    return "ok";
  });
}
