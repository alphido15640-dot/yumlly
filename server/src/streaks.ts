import type { Db } from "./db.js";
import { addDays } from "./util.js";

export type StreakInfo = {
  /** Consecutive active days ending today (or yesterday, if today isn't done yet). */
  current: number;
  longest: number;
  activeToday: boolean;
  /** Streak exists but today hasn't been logged yet: it breaks at midnight. */
  atRisk: boolean;
};

export function streakFromDays(days: Iterable<string>, today: string): StreakInfo {
  const set = new Set(days);
  const activeToday = set.has(today);
  let cursor = activeToday ? today : addDays(today, -1);
  let current = 0;
  while (set.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  let longest = 0;
  for (const day of set) {
    if (set.has(addDays(day, -1))) continue; // not the start of a run
    let run = 1;
    let next = addDays(day, 1);
    while (set.has(next)) {
      run += 1;
      next = addDays(next, 1);
    }
    longest = Math.max(longest, run);
  }

  return { current, longest, activeToday, atRisk: !activeToday && current > 0 };
}

const LOOKBACK_DAYS = 400;

/** Title of the diary entry the phone's step counter keeps up to date. */
export const PHONE_STEPS_TITLE = "Phone steps";

/**
 * Days on which the user logged anything: a meal, a workout, a weigh-in or a snap.
 * Automatically synced steps don't count, or merely opening the app would keep a streak alive.
 */
export async function activeDays(db: Db, userId: string, today: string): Promise<string[]> {
  const since = addDays(today, -LOOKBACK_DAYS);
  return (await db
    .all<{ day: string }>(
      `SELECT day FROM meals WHERE user_id = ? AND day >= ?
       UNION SELECT day FROM activities WHERE user_id = ? AND day >= ? AND title <> '${PHONE_STEPS_TITLE}'
       UNION SELECT day FROM weights WHERE user_id = ? AND day >= ?
       UNION SELECT day FROM snaps WHERE user_id = ? AND day >= ?`,
      userId, since, userId, since, userId, since, userId, since
    ))
    .map((r) => r.day);
}

export async function snapDays(db: Db, userId: string, today: string): Promise<string[]> {
  return (await db
    .all<{ day: string }>("SELECT DISTINCT day FROM snaps WHERE user_id = ? AND day >= ?", userId, addDays(today, -LOOKBACK_DAYS)))
    .map((r) => r.day);
}

export async function personalStreak(db: Db, userId: string, today: string): Promise<StreakInfo> {
  return streakFromDays((await activeDays(db, userId, today)), today);
}

/**
 * Snapchat-style duo streak: consecutive days on which BOTH friends shared at least one snap.
 */
export async function duoStreak(db: Db, a: string, b: string, today: string): Promise<StreakInfo & { meToday: boolean; themToday: boolean }> {
  const aDays = new Set((await snapDays(db, a, today)));
  const bDays = (await snapDays(db, b, today));
  const both = bDays.filter((d) => aDays.has(d));
  const info = streakFromDays(both, today);
  return { ...info, meToday: aDays.has(today), themToday: bDays.includes(today) };
}
