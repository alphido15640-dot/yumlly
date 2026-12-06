import { dailyGoals } from "./gamification.js";
import type { Db } from "./db.js";
import { isTimeZone, localPartsIn, type Notifier } from "./push.js";
import type { UserRow } from "./services.js";
import { personalStreak } from "./streaks.js";
import { addDays } from "./util.js";

// Gentle, rare and useful. The rules, in the order they matter:
//  - nothing before 08:00 or after 21:30 in the user's own time zone
//  - at most three reminders a day, one of each kind, at least 90 minutes apart
//  - only about things the user actually uses (someone who never logs water gets no water reminders)
//  - never when the goal is already on its way (water over half, movement over a third)
//  - one switch in Settings turns them all off

export const REMINDER_RULES = { quietBefore: 8 * 60, quietFrom: 21 * 60 + 30, maxPerDay: 3, spacingMinutes: 90 };

type Kind = "meals" | "water" | "move";
const WINDOWS: Array<{ kind: Kind; from: number; until: number }> = [
  { kind: "meals", from: 13 * 60 + 30, until: 16 * 60 + 30 },
  { kind: "water", from: 16 * 60, until: 19 * 60 + 30 },
  { kind: "move", from: 18 * 60, until: 20 * 60 + 30 }
];

const TITLE: Record<Kind, string> = { meals: "Lunch and dinner count too", water: "Time for some water", move: "A short walk helps" };

async function engaged(db: Db, kind: Kind, userId: string, today: string) {
  const sql = {
    meals: "SELECT 1 FROM meals WHERE user_id = ? AND day >= ? LIMIT 1",
    water: "SELECT 1 FROM water WHERE user_id = ? AND day >= ? AND ml > 0 LIMIT 1",
    move: "SELECT 1 FROM activities WHERE user_id = ? AND day >= ? LIMIT 1"
  }[kind];
  return Boolean(await db.one(sql, userId, addDays(today, kind === "meals" ? -3 : -7)));
}

/** The message for `kind`, or null when the user does not need one right now. */
async function messageFor(db: Db, kind: Kind, user: UserRow, today: string): Promise<string | null> {
  if (!(await engaged(db, kind, user.id, today))) return null;
  const goals = await dailyGoals(db, user, today);

  if (kind === "meals") {
    const meals = goals.find((g) => g.id === "meals")!;
    if (meals.progress > 0) return null;
    const streak = await personalStreak(db, user.id, today);
    return streak.current > 0
      ? `No meal logged yet today. A quick photo keeps your ${streak.current}-day streak going.`
      : "No meal logged yet today. A quick photo starts a new streak.";
  }

  if (kind === "water") {
    const water = goals.find((g) => g.id === "water")!;
    if (water.progress >= 0.5) return null;
    return `You're at ${water.detail}. A couple of glasses gets you closer, and the water goal is worth 15 XP.`;
  }

  const move = goals.find((g) => g.id === "move")!;
  if (move.progress >= 0.34) return null;
  const syncedToday = await db.one("SELECT 1 FROM activities WHERE user_id = ? AND day = ?", user.id, today);
  return syncedToday
    ? "You haven't moved much today. A 10-minute walk is a good start, and the movement goal is worth 15 XP."
    : "No steps yet today. Open Yumlly to sync them, or log a short walk. The movement goal is worth 15 XP.";
}

/**
 * Sends the day's water, movement and meal reminders. Runs every few minutes; each user is
 * looked at in their own local time.
 */
export async function runReminders(db: Db, notifier: Notifier, opts: { now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const users = await db.all<UserRow & { timezone: string }>(
    `SELECT u.* FROM users u
     WHERE u.notify_reminders = 1 AND u.timezone IS NOT NULL
       AND EXISTS (SELECT 1 FROM push_tokens t WHERE t.user_id = u.id)`
  );
  let sent = 0;
  for (const user of users) {
    if (!isTimeZone(user.timezone)) continue;
    const { day, hour, minute } = localPartsIn(user.timezone, now);
    const minutes = hour * 60 + minute;
    if (minutes < REMINDER_RULES.quietBefore || minutes >= REMINDER_RULES.quietFrom) continue;

    const today = await db.all<{ kind: string; created_at: string }>("SELECT kind, created_at FROM reminder_log WHERE user_id = ? AND day = ?", user.id, day);
    if (today.length >= REMINDER_RULES.maxPerDay) continue;
    const last = today.map((r) => Date.parse(r.created_at)).sort((a, b) => b - a)[0];
    if (last && now.getTime() - last < REMINDER_RULES.spacingMinutes * 60_000) continue;

    for (const window of WINDOWS) {
      if (minutes < window.from || minutes >= window.until || today.some((r) => r.kind === window.kind)) continue;
      const body = await messageFor(db, window.kind, user, day);
      if (!body) continue;
      // Claiming the row first means two servers (or two ticks) can never send the same reminder twice.
      const claim = await db.run("INSERT INTO reminder_log (user_id, day, kind, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING", user.id, day, window.kind, now.toISOString());
      if (!claim.changes) continue;
      await notifier.notify({ userId: user.id, type: `reminder_${window.kind}`, day, title: TITLE[window.kind], body });
      sent += 1;
      break; // one reminder per visit; the next kind waits for the spacing
    }
  }
  return sent;
}
