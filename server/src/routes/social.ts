import { Router } from "express";
import { z } from "zod";
import { uid } from "../auth.js";
import type { Db } from "../db.js";
import {
  areFriends,
  decodeImage,
  friendIds,
  friendshipBetween,
  getUser,
  saveImage,
  toMeal,
  toPublicUser,
  type MealRow,
  type UserRow
} from "../services.js";
import { awardProgress, weeklyXp, worthShowing } from "../gamification.js";
import { blockedWith, isBlockedEitherWay, notHidden } from "../safety.js";
import { duoStreak, personalStreak, type StreakInfo } from "../streaks.js";
import { addDays, HttpError, json, localNow, newId, nowIso, parseBody } from "../util.js";
import type { Ctx } from "./context.js";

export const REACTIONS = ["🔥", "💪", "😋", "👏", "😍", "🥗"] as const;
const STORY_HOURS = 24;

type SnapRow = {
  id: string;
  user_id: string;
  kind: string;
  image_url: string | null;
  caption: string;
  meal_id: string | null;
  stats_json: string;
  in_feed: number;
  in_story: number;
  day: string;
  expires_at: string | null;
  created_at: string;
};

const SnapInput = z
  .object({
    kind: z.enum(["meal", "workout", "progress", "moment"]),
    image: z.string().min(20).optional(),
    imageUrl: z.string().regex(/^\/uploads\/[\w-]+\.(jpg|png|webp|gif)$/).optional(),
    caption: z.string().trim().max(300).default(""),
    mealId: z.string().uuid().optional(),
    stats: z.record(z.string(), z.union([z.string().max(80), z.number(), z.array(z.string().max(40)).max(8)])).optional(),
    toFeed: z.boolean().default(true),
    toStory: z.boolean().default(false)
  })
  .refine((s) => s.toFeed || s.toStory, "Share to your feed, your story, or both.")
  .refine((s) => s.image || s.imageUrl || s.caption, "Add a photo or a caption.");

function streakCache(db: Db, today: string) {
  const cache = new Map<string, Promise<StreakInfo>>();
  return (userId: string) => {
    let s = cache.get(userId);
    if (!s) {
      s = personalStreak(db, userId, today);
      cache.set(userId, s);
    }
    return s;
  };
}

async function snapDto(db: Db, snap: SnapRow, viewerId: string, streakOf: (id: string) => Promise<StreakInfo>) {
  const author = (await db.one<UserRow>("SELECT * FROM users WHERE id = ?", snap.user_id))!;
  const reactionRows = (await db.all<{ emoji: string; n: number }>(
    "SELECT emoji, COUNT(*) n FROM reactions WHERE snap_id = ? GROUP BY emoji", snap.id
  ));
  const reactions: Record<string, number> = {};
  for (const row of reactionRows) reactions[row.emoji] = row.n;
  const mine = (await db.one<{ emoji: string }>("SELECT emoji FROM reactions WHERE snap_id = ? AND user_id = ?", snap.id, viewerId));
  const commentCount = (await db.one<{ n: number }>("SELECT COUNT(*) n FROM comments WHERE snap_id = ?", snap.id))?.n ?? 0;
  const viewed = Boolean((await db.one("SELECT 1 FROM snap_views WHERE snap_id = ? AND user_id = ?", snap.id, viewerId)));
  return {
    id: snap.id,
    kind: snap.kind,
    imageUrl: snap.image_url,
    caption: snap.caption,
    stats: json<Record<string, unknown>>(snap.stats_json, {}),
    mealId: snap.meal_id,
    inFeed: Boolean(snap.in_feed),
    inStory: Boolean(snap.in_story),
    expiresAt: snap.expires_at,
    day: snap.day,
    createdAt: snap.created_at,
    author: { ...toPublicUser(author), streak: (await streakOf(author.id)).current },
    reactions,
    myReaction: mine?.emoji ?? null,
    commentCount,
    viewed: snap.user_id === viewerId || viewed,
    isMine: snap.user_id === viewerId
  };
}

async function visibleSnap(db: Db, snapId: string, viewerId: string): Promise<SnapRow> {
  const snap = (await db.one<SnapRow>("SELECT * FROM snaps WHERE id = ?", snapId));
  if (!snap) throw new HttpError(404, "Snap not found.");
  if (snap.user_id !== viewerId && !(await areFriends(db, snap.user_id, viewerId))) throw new HttpError(404, "Snap not found.");
  return snap;
}

export function socialRoutes({ db, auth, notifier }: Ctx) {
  const r = Router();
  r.use(["/users", "/friends", "/snaps", "/feed", "/stories", "/comments", "/leaderboard", "/notifications"], auth.requireAuth);

  // ---- People ----------------------------------------------------------------
  r.get("/users/search", async (req, res) => {
    const me = uid(req);
    const q = String(req.query.q ?? "").trim().toLowerCase().replace(/^@/, "");
    if (q.length < 2) return void res.json({ users: [] });
    const like = `%${q.replace(/[%_]/g, "")}%`;
    const blocked = await blockedWith(db, me);
    const users = (await Promise.all((await db
      .all<UserRow>(
        "SELECT * FROM users WHERE id != ? AND (username LIKE ? OR LOWER(display_name) LIKE ?) ORDER BY username LIMIT 20",
        me, like, like
      ))
      .filter((u) => !blocked.has(u.id))
      .map(async (u) => {
        const f = (await friendshipBetween(db, me, u.id));
        const relation = !f ? "none" : f.status === "accepted" ? "friends" : f.requester_id === me ? "requested" : "incoming";
        return { ...toPublicUser(u), relation, requestId: f && f.status === "pending" ? f.id : null };
      })));
    res.json({ users });
  });

  r.get("/users/:username", async (req, res) => {
    const me = uid(req);
    const user = (await db.one<UserRow>("SELECT * FROM users WHERE username = ?", req.params.username.toLowerCase()));
    if (!user || (user.id !== me && (await isBlockedEitherWay(db, me, user.id)))) throw new HttpError(404, "User not found.");
    const today = localNow(req).day;
    const f = (await friendshipBetween(db, me, user.id));
    const relation = user.id === me ? "self" : !f ? "none" : f.status === "accepted" ? "friends" : f.requester_id === me ? "requested" : "incoming";
    const canSee = relation === "self" || relation === "friends";
    const streakOf = streakCache(db, today);
    const snaps = canSee
      ? (await Promise.all((await db
          .all<SnapRow>(
            `SELECT * FROM snaps WHERE user_id = ? AND in_feed = 1 AND (user_id = ? OR ${notHidden("snaps", "snap")}) ORDER BY created_at DESC LIMIT 24`,
            user.id, me
          ))
          .map(async (s) => (await snapDto(db, s, me, streakOf)))))
      : [];
    res.json({
      user: toPublicUser(user),
      relation,
      requestId: f && f.status === "pending" ? f.id : null,
      streak: (await personalStreak(db, user.id, today)),
      duo: relation === "friends" ? (await duoStreak(db, me, user.id, today)) : null,
      friendCount: (await friendIds(db, user.id)).length,
      snaps
    });
  });

  // ---- Friends ---------------------------------------------------------------
  r.get("/friends", async (req, res) => {
    const me = uid(req);
    const today = localNow(req).day;
    const friends = (await Promise.all((await friendIds(db, me))
      .map(async (id) => {
        const u = (await getUser(db, id));
        return {
          ...toPublicUser(u),
          streak: (await personalStreak(db, id, today)),
          duo: (await duoStreak(db, me, id, today))
        };
      })))
      .sort((a, b) => b.duo.current - a.duo.current || b.streak.current - a.streak.current);
    res.json({ friends });
  });

  r.get("/friends/requests", async (req, res) => {
    const me = uid(req);
    const rows = (await db.all<{ id: string; requester_id: string; addressee_id: string; created_at: string }>(
      "SELECT * FROM friendships WHERE status = 'pending' AND (requester_id = ? OR addressee_id = ?) ORDER BY created_at DESC",
      me, me
    ));
    const incoming = (await Promise.all(rows
      .filter((f) => f.addressee_id === me)
      .map(async (f) => ({ id: f.id, user: toPublicUser((await getUser(db, f.requester_id))), createdAt: f.created_at }))));
    const outgoing = (await Promise.all(rows
      .filter((f) => f.requester_id === me)
      .map(async (f) => ({ id: f.id, user: toPublicUser((await getUser(db, f.addressee_id))), createdAt: f.created_at }))));
    res.json({ incoming, outgoing });
  });

  r.post("/friends/requests", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const { username } = parseBody(z.object({ username: z.string().trim().min(1) }), req.body);
    const target = (await db.one<UserRow>("SELECT * FROM users WHERE username = ?", username.toLowerCase().replace(/^@/, "")));
    if (!target) throw new HttpError(404, "No Yumlly user with that username.");
    if (target.id === me.id) throw new HttpError(400, "You can't add yourself.");
    // Same answer as an unknown name, so a blocked person cannot tell they were blocked.
    if (await isBlockedEitherWay(db, me.id, target.id)) throw new HttpError(404, "No Yumlly user with that username.");
    const existing = (await friendshipBetween(db, me.id, target.id));
    const day = localNow(req).day;
    if (existing?.status === "accepted") throw new HttpError(409, "You're already friends.");
    if (existing && existing.requester_id === me.id) throw new HttpError(409, "Request already sent.");
    if (existing) {
      // They already asked us: adding back accepts.
      (await db.run("UPDATE friendships SET status = 'accepted', accepted_at = ? WHERE id = ?", nowIso(), existing.id));
      (await notifier.notify({ userId: target.id, actorId: me.id, type: "friend_accepted", body: `${me.display_name} accepted your friend request`, day }));
      return void res.status(200).json({ status: "accepted", id: existing.id });
    }
    const id = newId();
    (await db.run(
      "INSERT INTO friendships (id, requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
      id, me.id, target.id, nowIso()
    ));
    (await notifier.notify({ userId: target.id, actorId: me.id, type: "friend_request", body: `${me.display_name} wants to be friends`, day }));
    res.status(201).json({ status: "pending", id });
  });

  r.post("/friends/requests/:id/accept", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const f = (await db.one<{ id: string; requester_id: string }>(
      "SELECT * FROM friendships WHERE id = ? AND addressee_id = ? AND status = 'pending'", req.params.id, me.id
    ));
    if (!f) throw new HttpError(404, "Request not found.");
    (await db.run("UPDATE friendships SET status = 'accepted', accepted_at = ? WHERE id = ?", nowIso(), f.id));
    (await notifier.notify({ userId: f.requester_id, actorId: me.id, type: "friend_accepted", body: `${me.display_name} accepted your friend request`, day: localNow(req).day }));
    res.json({ status: "accepted" });
  });

  r.delete("/friends/requests/:id", async (req, res) => {
    const me = uid(req);
    const result = (await db.run(
      "DELETE FROM friendships WHERE id = ? AND status = 'pending' AND (requester_id = ? OR addressee_id = ?)", req.params.id, me, me
    ));
    if (!result.changes) throw new HttpError(404, "Request not found.");
    res.status(204).end();
  });

  r.delete("/friends/:userId", async (req, res) => {
    const me = uid(req);
    const result = (await db.run(
      `DELETE FROM friendships WHERE status = 'accepted' AND
       ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))`,
      me, req.params.userId, req.params.userId, me
    ));
    if (!result.changes) throw new HttpError(404, "Not friends.");
    res.status(204).end();
  });

  // Snapchat-style "keep our streak alive" poke. Once per friend per day.
  r.post("/friends/:userId/nudge", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const friendId = String(req.params.userId);
    if (!(await areFriends(db, me.id, friendId))) throw new HttpError(404, "Not friends.");
    const day = localNow(req).day;
    const already = (await db.one(
      "SELECT 1 FROM notifications WHERE user_id = ? AND actor_id = ? AND type = 'nudge' AND day = ?", friendId, me.id, day
    ));
    if (already) throw new HttpError(429, "You already nudged them today.");
    const duo = (await duoStreak(db, me.id, friendId, day));
    const body = duo.current > 0
      ? `${me.display_name} nudged you: share something today to continue your ${duo.current}-day streak.`
      : `${me.display_name} invited you to start a shared streak today.`;
    (await notifier.notify({ userId: friendId, actorId: me.id, type: "nudge", title: "Streak reminder", body, day }));
    res.status(201).json({ ok: true });
  });

  // ---- Snaps -----------------------------------------------------------------
  r.post("/snaps", async (req, res) => {
    const me = uid(req);
    const body = parseBody(SnapInput, req.body);
    const now = localNow(req);
    let imageUrl = body.imageUrl ?? null;
    if (body.image) imageUrl = await saveImage(db, me, decodeImage(body.image));

    let stats: Record<string, unknown> = body.stats ?? {};
    if (body.mealId) {
      const meal = (await db.one<MealRow>("SELECT * FROM meals WHERE id = ? AND user_id = ?", body.mealId, me));
      if (!meal) throw new HttpError(404, "Meal not found.");
      const m = toMeal(meal);
      imageUrl = imageUrl ?? m.imageUrl;
      stats = {
        title: m.title,
        calories: m.totals.calories,
        protein: m.totals.protein,
        carbs: m.totals.carbs,
        fat: m.totals.fat,
        healthScore: m.healthScore ?? 0,
        tags: m.tags.slice(0, 4),
        ...stats
      };
    }

    const id = newId();
    const createdAt = nowIso();
    const expiresAt = body.toStory ? new Date(Date.now() + STORY_HOURS * 3_600_000).toISOString() : null;
    (await db.run(
      `INSERT INTO snaps (id, user_id, kind, image_url, caption, meal_id, stats_json, in_feed, in_story, day, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, me, body.kind, imageUrl, body.caption, body.mealId, JSON.stringify(stats), body.toFeed, body.toStory, now.day, expiresAt, createdAt
    ));
    const snap = (await db.one<SnapRow>("SELECT * FROM snaps WHERE id = ?", id))!;
    res.status(201).json({ snap: (await snapDto(db, snap, me, streakCache(db, now.day))), rewards: worthShowing(await awardProgress(db, me, now.day, now.day)) });
  });

  r.get("/feed", async (req, res) => {
    const me = uid(req);
    const before = typeof req.query.before === "string" ? req.query.before : "9999";
    const ids = [me, ...(await friendIds(db, me))];
    const placeholders = ids.map(() => "?").join(",");
    const rows = (await db.all<SnapRow>(
      `SELECT * FROM snaps WHERE in_feed = 1 AND user_id IN (${placeholders}) AND created_at < ?
       AND (user_id = ? OR ${notHidden("snaps", "snap")})
       ORDER BY created_at DESC LIMIT 20`,
      ...ids, before, me
    ));
    const streakOf = streakCache(db, localNow(req).day);
    const snaps = (await Promise.all(rows.map(async (s) => (await snapDto(db, s, me, streakOf)))));
    res.json({ snaps, nextBefore: rows.length === 20 ? rows[rows.length - 1].created_at : null });
  });

  r.get("/stories", async (req, res) => {
    const me = uid(req);
    const ids = [me, ...(await friendIds(db, me))];
    const placeholders = ids.map(() => "?").join(",");
    const rows = (await db.all<SnapRow>(
      `SELECT * FROM snaps WHERE in_story = 1 AND expires_at > ? AND user_id IN (${placeholders})
       AND (user_id = ? OR ${notHidden("snaps", "snap")}) ORDER BY created_at ASC`,
      nowIso(), ...ids, me
    ));
    const streakOf = streakCache(db, localNow(req).day);
    const groups = new Map<string, Awaited<ReturnType<typeof snapDto>>[]>();
    for (const row of rows) {
      const dto = (await snapDto(db, row, me, streakOf));
      groups.set(row.user_id, [...(groups.get(row.user_id) ?? []), dto]);
    }
    const stories = [...groups.entries()]
      .map(([userId, snaps]) => ({
        user: snaps[0].author,
        isMine: userId === me,
        hasUnseen: snaps.some((s) => !s.viewed),
        latestAt: snaps[snaps.length - 1].createdAt,
        snaps
      }))
      .sort((a, b) => Number(b.isMine) - Number(a.isMine) || Number(b.hasUnseen) - Number(a.hasUnseen) || b.latestAt.localeCompare(a.latestAt));
    res.json({ stories });
  });

  r.post("/snaps/:id/view", async (req, res) => {
    const me = uid(req);
    const snap = (await visibleSnap(db, req.params.id, me));
    if (snap.user_id !== me) {
      (await db.run("INSERT INTO snap_views (snap_id, user_id, viewed_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", snap.id, me, nowIso()));
    }
    res.json({ ok: true });
  });

  r.get("/snaps/:id/viewers", async (req, res) => {
    const me = uid(req);
    const snap = (await visibleSnap(db, req.params.id, me));
    if (snap.user_id !== me) throw new HttpError(403, "Only the author can see viewers.");
    const viewers = (await db
      .all<UserRow & { viewed_at: string }>(
        "SELECT u.*, v.viewed_at FROM snap_views v JOIN users u ON u.id = v.user_id WHERE v.snap_id = ? ORDER BY v.viewed_at DESC",
        snap.id
      ))
      .map((u) => ({ ...toPublicUser(u), viewedAt: u.viewed_at }));
    res.json({ viewers });
  });

  r.put("/snaps/:id/reaction", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const { emoji } = parseBody(z.object({ emoji: z.enum(REACTIONS) }), req.body);
    const snap = (await visibleSnap(db, req.params.id, me.id));
    const had = (await db.one("SELECT 1 FROM reactions WHERE snap_id = ? AND user_id = ?", snap.id, me.id));
    (await db.run(
      `INSERT INTO reactions (snap_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (snap_id, user_id) DO UPDATE SET emoji = excluded.emoji`,
      snap.id, me.id, emoji, nowIso()
    ));
    if (!had) {
      (await notifier.notify({ userId: snap.user_id, actorId: me.id, type: "reaction", snapId: snap.id, body: `${me.display_name} reacted to your post`, day: localNow(req).day }));
    }
    res.json({ snap: (await snapDto(db, snap, me.id, streakCache(db, localNow(req).day))) });
  });

  r.delete("/snaps/:id/reaction", async (req, res) => {
    const me = uid(req);
    const snap = (await visibleSnap(db, req.params.id, me));
    (await db.run("DELETE FROM reactions WHERE snap_id = ? AND user_id = ?", snap.id, me));
    res.json({ snap: (await snapDto(db, snap, me, streakCache(db, localNow(req).day))) });
  });

  r.get("/snaps/:id/comments", async (req, res) => {
    const me = uid(req);
    const snap = (await visibleSnap(db, req.params.id, me));
    const blocked = await blockedWith(db, me);
    const comments = (await db
      .all<UserRow & { comment_id: string; text: string; comment_at: string }>(
        `SELECT u.*, c.id comment_id, c.text, c.created_at comment_at FROM comments c JOIN users u ON u.id = c.user_id
         WHERE c.snap_id = ? AND (c.user_id = ? OR ${notHidden("comments", "comment").replace("comments.id", "c.id")})
         ORDER BY c.created_at ASC`,
        snap.id, me
      ))
      .filter((row) => !blocked.has(row.id))
      .map((row) => ({ id: row.comment_id, text: row.text, createdAt: row.comment_at, author: toPublicUser(row), isMine: row.id === me }));
    res.json({ comments });
  });

  r.post("/snaps/:id/comments", async (req, res) => {
    const me = (await getUser(db, uid(req)));
    const { text } = parseBody(z.object({ text: z.string().trim().min(1).max(300) }), req.body);
    const snap = (await visibleSnap(db, req.params.id, me.id));
    const id = newId();
    const createdAt = nowIso();
    (await db.run("INSERT INTO comments (id, snap_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?)", id, snap.id, me.id, text, createdAt));
    (await notifier.notify({ userId: snap.user_id, actorId: me.id, type: "comment", snapId: snap.id, body: `${me.display_name} commented: ${text.slice(0, 60)}`, day: localNow(req).day }));
    res.status(201).json({ comment: { id, text, createdAt, author: toPublicUser(me), isMine: true } });
  });

  r.delete("/comments/:id", async (req, res) => {
    const me = uid(req);
    const result = (await db.run(
      `DELETE FROM comments WHERE id = ? AND (user_id = ? OR snap_id IN (SELECT id FROM snaps WHERE user_id = ?))`,
      req.params.id, me, me
    ));
    if (!result.changes) throw new HttpError(404, "Comment not found.");
    res.status(204).end();
  });

  r.delete("/snaps/:id", async (req, res) => {
    const result = (await db.run("DELETE FROM snaps WHERE id = ? AND user_id = ?", req.params.id, uid(req)));
    if (!result.changes) throw new HttpError(404, "Snap not found.");
    res.status(204).end();
  });

  // ---- Leaderboard & notifications ------------------------------------------
  r.get("/leaderboard", async (req, res) => {
    const me = uid(req);
    const today = localNow(req).day;
    const weekStart = addDays(today, -6);
    const board = (await Promise.all([me, ...(await friendIds(db, me))]
      .map(async (id) => {
        const u = (await getUser(db, id));
        const streak = (await personalStreak(db, id, today));
        const meals = (await db.one<{ n: number }>("SELECT COUNT(*) n FROM meals WHERE user_id = ? AND day >= ?", id, weekStart))?.n ?? 0;
        const snaps = (await db.one<{ n: number }>("SELECT COUNT(*) n FROM snaps WHERE user_id = ? AND day >= ?", id, weekStart))?.n ?? 0;
        const activeMinutes = (await db.one<{ n: number | null }>("SELECT SUM(minutes) n FROM activities WHERE user_id = ? AND day >= ?", id, weekStart))?.n ?? 0;
        // Weekly points are the XP earned this week: logging meals and finishing daily goals is what scores.
        const points = await weeklyXp(db, id, weekStart);
        return { user: toPublicUser(u), isMe: id === me, streak: streak.current, longest: streak.longest, meals, snaps, activeMinutes, points };
      })))
      .sort((a, b) => b.points - a.points)
      .map((row, i) => ({ rank: i + 1, ...row }));
    res.json({ board, weekStart, weekEnd: today });
  });

  r.get("/notifications", async (req, res) => {
    const me = uid(req);
    const rows = (await db.all<{ id: string; actor_id: string | null; type: string; snap_id: string | null; body: string; read: number; created_at: string }>(
      "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", me
    ));
    const blocked = await blockedWith(db, me);
    const notifications = (await Promise.all(rows.filter((n) => !n.actor_id || !blocked.has(n.actor_id)).map(async (n) => ({
      id: n.id,
      type: n.type,
      body: n.body,
      snapId: n.snap_id,
      read: Boolean(n.read),
      createdAt: n.created_at,
      actor: n.actor_id ? toPublicUser((await getUser(db, n.actor_id))) : null
    }))));
    res.json({ notifications, unread: notifications.filter((n) => !n.read).length });
  });

  r.post("/notifications/read", async (req, res) => {
    (await db.run("UPDATE notifications SET read = 1 WHERE user_id = ?", uid(req)));
    res.json({ ok: true });
  });

  return r;
}
