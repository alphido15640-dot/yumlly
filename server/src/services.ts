import type { Db } from "./db.js";
import { emptyTotals, roundTotals, type Goal, type Diet, type Totals } from "./nutrition.js";
import { HttpError, json, newId, nowIso } from "./util.js";

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  username: string;
  display_name: string;
  avatar_color: string;
  avatar_url: string | null;
  bio: string;
  sex: string | null;
  birth_year: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  goal_weight_kg: number | null;
  activity_level: string | null;
  goal: string | null;
  diet: string | null;
  weekly_rate_kg: number | null;
  streak_goal: number | null;
  calorie_goal: number;
  protein_goal: number;
  carbs_goal: number;
  fat_goal: number;
  water_goal_ml: number;
  step_goal: number;
  onboarded: number;
  created_at: string;
  timezone: string | null;
  notify_social: number;
  notify_nudges: number;
  notify_streaks: number;
  notify_reminders: number;
  last_streak_reminder_day: string | null;
  /** Streak freezes in stock. */
  freezes: number;
  /** The last day whose missed meals have been dealt with. */
  settled_through: string | null;
};

export type PublicUser = {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarUrl: string | null;
  bio: string;
};

export function toPublicUser(u: Pick<UserRow, "id" | "username" | "display_name" | "avatar_color" | "avatar_url" | "bio">): PublicUser {
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    avatarColor: u.avatar_color,
    avatarUrl: u.avatar_url,
    bio: u.bio
  };
}

export function toMe(u: UserRow) {
  return {
    ...toPublicUser(u),
    email: u.email,
    onboarded: Boolean(u.onboarded),
    createdAt: u.created_at,
    profile: {
      sex: u.sex,
      birthYear: u.birth_year,
      heightCm: u.height_cm,
      weightKg: u.weight_kg,
      goalWeightKg: u.goal_weight_kg,
      activityLevel: u.activity_level,
      goal: u.goal as Goal | null,
      diet: u.diet as Diet | null,
      weeklyRateKg: u.weekly_rate_kg,
      streakGoal: u.streak_goal
    },
    goals: {
      calories: u.calorie_goal,
      protein: u.protein_goal,
      carbs: u.carbs_goal,
      fat: u.fat_goal,
      waterMl: u.water_goal_ml,
      steps: u.step_goal
    },
    timezone: u.timezone,
    notifications: {
      social: Boolean(u.notify_social),
      nudges: Boolean(u.notify_nudges),
      streaks: Boolean(u.notify_streaks),
      reminders: Boolean(u.notify_reminders)
    }
  };
}

export async function getUser(db: Db, id: string): Promise<UserRow> {
  const user = (await db.one<UserRow>("SELECT * FROM users WHERE id = ?", id));
  if (!user) throw new HttpError(404, "User not found.");
  return user;
}

export async function friendIds(db: Db, userId: string): Promise<string[]> {
  return (await db
    .all<{ id: string }>(
      `SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END AS id
       FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`,
      userId, userId, userId
    ))
    .map((r) => r.id);
}

export async function friendshipBetween(db: Db, a: string, b: string) {
  return (await db.one<{ id: string; requester_id: string; addressee_id: string; status: string }>(
    `SELECT * FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`,
    a, b, b, a
  ));
}

export async function areFriends(db: Db, a: string, b: string) {
  return (await friendshipBetween(db, a, b))?.status === "accepted";
}

export async function dayTotals(db: Db, userId: string, day: string): Promise<Totals> {
  const row = (await db.one<Record<string, number | null>>(
    `SELECT SUM(calories) calories, SUM(protein) protein, SUM(carbs) carbs, SUM(fat) fat,
            SUM(fiber) fiber, SUM(sugar) sugar, SUM(sodium_mg) AS "sodiumMg"
     FROM meals WHERE user_id = ? AND day = ?`,
    userId, day
  ));
  const t = emptyTotals();
  if (!row) return t;
  return roundTotals({
    calories: row.calories ?? 0,
    protein: row.protein ?? 0,
    carbs: row.carbs ?? 0,
    fat: row.fat ?? 0,
    fiber: row.fiber ?? 0,
    sugar: row.sugar ?? 0,
    sodiumMg: row.sodiumMg ?? 0
  });
}

export type MealRow = {
  id: string;
  user_id: string;
  day: string;
  logged_time: string;
  meal_type: string;
  title: string;
  image_url: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium_mg: number;
  health_score: number | null;
  items_json: string;
  analysis_json: string | null;
  source: string;
  created_at: string;
};

export function toMeal(m: MealRow) {
  const analysis = json<Record<string, unknown> | null>(m.analysis_json, null);
  return {
    id: m.id,
    day: m.day,
    time: m.logged_time,
    mealType: m.meal_type,
    title: m.title,
    imageUrl: m.image_url,
    totals: {
      calories: m.calories,
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
      fiber: m.fiber,
      sugar: m.sugar,
      sodiumMg: m.sodium_mg
    },
    healthScore: m.health_score,
    items: json<unknown[]>(m.items_json, []),
    insights: (analysis?.insights as string[] | undefined) ?? [],
    tags: (analysis?.tags as string[] | undefined) ?? [],
    micronutrients: (analysis?.micronutrients as string[] | undefined) ?? [],
    source: m.source,
    createdAt: m.created_at
  };
}

// ---- Images ----------------------------------------------------------------

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

function sniffMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return "image/png";
  if (buf.toString("ascii", 0, 3) === "GIF") return "image/gif";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Accepts raw base64 or a data: URL. Verifies the bytes really are an image. */
export function decodeImage(data: string): { base64: string; mimeType: string; buffer: Buffer } {
  const base64 = data.replace(/^data:[^;]+;base64,/, "").replace(/\s/g, "");
  const buffer = Buffer.from(base64, "base64");
  if (buffer.length > MAX_IMAGE_BYTES) throw new HttpError(413, "That photo is too large (max 8 MB).");
  const mimeType = sniffMime(buffer);
  if (!mimeType) throw new HttpError(400, "Unsupported image. Use JPEG, PNG, WebP or GIF.");
  return { base64, mimeType, buffer };
}

/** Stores a photo in the database (the host's disk isn't persistent) and returns its URL path. */
export async function saveImage(db: Db, userId: string, image: { buffer: Buffer; mimeType: string }): Promise<string> {
  const name = `${newId()}.${EXT[image.mimeType]}`;
  await db.run(
    "INSERT INTO uploads (name, user_id, mime, data, created_at) VALUES (?, ?, ?, ?, ?)",
    name, userId, image.mimeType, image.buffer, nowIso()
  );
  return `/uploads/${name}`;
}
