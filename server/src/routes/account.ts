import { Router } from "express";
import { z } from "zod";
import { hashPassword, uid, verifyPassword } from "../auth.js";
import { computePlan, type PlanInput } from "../nutrition.js";
import { EXPO_TOKEN_RE, isTimeZone } from "../push.js";
import { decodeImage, getUser, saveImage, toMe, type UserRow } from "../services.js";
import { settle } from "../gamification.js";
import { personalStreak } from "../streaks.js";
import { HttpError, localNow, newId, nowIso, parseBody, pickAvatarColor } from "../util.js";
import type { Ctx } from "./context.js";

export const ProfileInput = z.object({
  sex: z.enum(["female", "male"]),
  birthYear: z.number().int().min(1920).max(2016),
  heightCm: z.number().min(100).max(250),
  weightKg: z.number().min(30).max(350),
  goalWeightKg: z.number().min(30).max(350),
  activityLevel: z.enum(["light", "moderate", "active", "very_active"]),
  goal: z.enum(["lose", "maintain", "gain"]),
  diet: z.enum(["classic", "pescatarian", "vegetarian", "vegan"]).default("classic"),
  weeklyRateKg: z.number().min(0.1).max(1).default(0.5),
  streakGoal: z.number().int().min(1).max(365).default(14)
});
type ProfileInput = z.infer<typeof ProfileInput>;

const USERNAME = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.]{3,20}$/, "Usernames are 3-20 letters, numbers, dots or underscores.");

const SignupInput = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  password: z.string().min(8, "Passwords need at least 8 characters.").max(200),
  username: USERNAME,
  displayName: z.string().trim().min(1).max(40),
  profile: ProfileInput.optional()
});

const LoginInput = z.object({
  login: z.string().trim().min(1, "Enter your email or username."),
  password: z.string().min(1, "Enter your password.")
});

const PatchMeInput = z.object({
  displayName: z.string().trim().min(1).max(40).optional(),
  bio: z.string().trim().max(160).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  profile: ProfileInput.optional(),
  notifications: z
    .object({ social: z.boolean().optional(), nudges: z.boolean().optional(), streaks: z.boolean().optional(), reminders: z.boolean().optional() })
    .optional(),
  goals: z
    .object({
      calories: z.number().int().min(800).max(6000).optional(),
      protein: z.number().int().min(20).max(400).optional(),
      carbs: z.number().int().min(20).max(900).optional(),
      fat: z.number().int().min(10).max(400).optional(),
      waterMl: z.number().int().min(500).max(6000).optional(),
      steps: z.number().int().min(1000).max(50000).optional()
    })
    .optional()
});

export function planFor(profile: ProfileInput, today: string) {
  const age = Number(today.slice(0, 4)) - profile.birthYear;
  const input: PlanInput = { ...profile, age };
  return computePlan(input, today);
}

function profileColumns(profile: ProfileInput, today: string) {
  const plan = planFor(profile, today);
  return {
    plan,
    sql: `sex = ?, birth_year = ?, height_cm = ?, weight_kg = ?, goal_weight_kg = ?, activity_level = ?, goal = ?, diet = ?,
          weekly_rate_kg = ?, streak_goal = ?, calorie_goal = ?, protein_goal = ?, carbs_goal = ?, fat_goal = ?,
          water_goal_ml = ?, step_goal = ?, onboarded = 1`,
    params: [
      profile.sex, profile.birthYear, profile.heightCm, profile.weightKg, profile.goalWeightKg, profile.activityLevel,
      profile.goal, profile.diet, profile.weeklyRateKg, profile.streakGoal, plan.calorieGoal, plan.proteinGoal,
      plan.carbsGoal, plan.fatGoal, plan.waterGoalMl, plan.stepGoal
    ]
  };
}

export function accountRoutes({ db, auth, notifier }: Ctx) {
  const r = Router();

  // Public: lets onboarding show the personalised plan before the account exists.
  r.post("/plan", (req, res) => {
    const profile = parseBody(ProfileInput, req.body);
    res.json({ plan: planFor(profile, localNow(req).day) });
  });

  r.post("/auth/signup", async (req, res) => {
    const body = parseBody(SignupInput, req.body);
    if ((await db.one("SELECT 1 FROM users WHERE email = ?", body.email))) throw new HttpError(409, "An account with that email already exists.");
    if ((await db.one("SELECT 1 FROM users WHERE username = ?", body.username))) throw new HttpError(409, "That username is taken.");

    const id = newId();
    const { day } = localNow(req);
    (await db.tx(async () => {
      (await db.run(
        `INSERT INTO users (id, email, password_hash, username, display_name, avatar_color, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id, body.email, hashPassword(body.password), body.username, body.displayName, pickAvatarColor(body.username), nowIso()
      ));
      if (body.profile) {
        const cols = profileColumns(body.profile, day);
        (await db.run(`UPDATE users SET ${cols.sql} WHERE id = ?`, ...cols.params, id));
        (await db.run("INSERT INTO weights (id, user_id, day, kg, created_at) VALUES (?, ?, ?, ?, ?)", newId(), id, day, body.profile.weightKg, nowIso()));
      }
    }));
    res.status(201).json({ token: auth.signToken(id), user: toMe((await getUser(db, id))) });
  });

  r.post("/auth/login", async (req, res) => {
    const body = parseBody(LoginInput, req.body);
    const user = (await db.one<UserRow>("SELECT * FROM users WHERE email = ? OR username = ?", body.login.toLowerCase(), body.login.toLowerCase()));
    if (!user || !verifyPassword(body.password, user.password_hash)) throw new HttpError(401, "Wrong email/username or password.");
    res.json({ token: auth.signToken(user.id), user: toMe(user) });
  });

  r.get("/me", auth.requireAuth, async (req, res) => {
    // The app sends its IANA time zone so evening streak reminders arrive at the user's 8 pm.
    const tz = req.header("x-timezone");
    if (isTimeZone(tz)) (await db.run("UPDATE users SET timezone = ? WHERE id = ? AND COALESCE(timezone, '') != ?", tz, uid(req), tz));
    const today = localNow(req).day;
    // Opening the app is when a missed day is dealt with (a freeze is used, or the streak ends).
    await settle(db, notifier, uid(req), today);
    const me = (await getUser(db, uid(req)));
    res.json({ user: toMe(me), streak: (await personalStreak(db, me.id, today)) });
  });

  r.patch("/me", auth.requireAuth, async (req, res) => {
    const id = uid(req);
    const body = parseBody(PatchMeInput, req.body);
    const { day } = localNow(req);
    (await db.tx(async () => {
      if (body.displayName !== undefined) (await db.run("UPDATE users SET display_name = ? WHERE id = ?", body.displayName, id));
      if (body.bio !== undefined) (await db.run("UPDATE users SET bio = ? WHERE id = ?", body.bio, id));
      if (body.avatarColor !== undefined) (await db.run("UPDATE users SET avatar_color = ? WHERE id = ?", body.avatarColor, id));
      if (body.profile) {
        const cols = profileColumns(body.profile, day);
        (await db.run(`UPDATE users SET ${cols.sql} WHERE id = ?`, ...cols.params, id));
      }
      const g = body.goals;
      if (g) {
        const map: Array<[number | undefined, string]> = [
          [g.calories, "calorie_goal"],
          [g.protein, "protein_goal"],
          [g.carbs, "carbs_goal"],
          [g.fat, "fat_goal"],
          [g.waterMl, "water_goal_ml"],
          [g.steps, "step_goal"]
        ];
        for (const [value, column] of map) {
          if (value !== undefined) (await db.run(`UPDATE users SET ${column} = ? WHERE id = ?`, value, id));
        }
      }
      const n = body.notifications;
      if (n) {
        if (n.social !== undefined) (await db.run("UPDATE users SET notify_social = ? WHERE id = ?", n.social, id));
        if (n.nudges !== undefined) (await db.run("UPDATE users SET notify_nudges = ? WHERE id = ?", n.nudges, id));
        if (n.streaks !== undefined) (await db.run("UPDATE users SET notify_streaks = ? WHERE id = ?", n.streaks, id));
        if (n.reminders !== undefined) (await db.run("UPDATE users SET notify_reminders = ? WHERE id = ?", n.reminders, id));
      }
    }));
    res.json({ user: toMe((await getUser(db, id))) });
  });

  // ---- Push notifications ----------------------------------------------------
  r.post("/me/push-tokens", auth.requireAuth, async (req, res) => {
    const id = uid(req);
    const body = parseBody(
      z.object({
        token: z.string().regex(EXPO_TOKEN_RE, "That isn't an Expo push token."),
        platform: z.enum(["ios", "android"]),
        timezone: z.string().max(64).optional()
      }),
      req.body
    );
    const now = nowIso();
    (await db.run(
      `INSERT INTO push_tokens (token, user_id, platform, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, platform = excluded.platform, last_seen_at = excluded.last_seen_at`,
      body.token, id, body.platform, now, now
    ));
    if (isTimeZone(body.timezone)) (await db.run("UPDATE users SET timezone = ? WHERE id = ?", body.timezone, id));
    res.status(201).json({ ok: true });
  });

  r.delete("/me/push-tokens", auth.requireAuth, async (req, res) => {
    const { token } = parseBody(z.object({ token: z.string().min(1) }), req.body);
    (await db.run("DELETE FROM push_tokens WHERE token = ? AND user_id = ?", token, uid(req)));
    res.status(204).end();
  });

  r.post("/me/avatar", auth.requireAuth, async (req, res) => {
    const { image } = parseBody(z.object({ image: z.string().min(20) }), req.body);
    const url = await saveImage(db, uid(req), decodeImage(image));
    (await db.run("UPDATE users SET avatar_url = ? WHERE id = ?", url, uid(req)));
    res.json({ user: toMe((await getUser(db, uid(req)))) });
  });

  // Account deletion (required by the App Store / Play Store for apps with sign-up).
  r.delete("/me", auth.requireAuth, async (req, res) => {
    const { password } = parseBody(z.object({ password: z.string().min(1) }), req.body);
    const me = (await getUser(db, uid(req)));
    if (!verifyPassword(password, me.password_hash)) throw new HttpError(401, "Wrong password.");
    (await db.run("DELETE FROM users WHERE id = ?", me.id));
    res.status(204).end();
  });

  return r;
}
