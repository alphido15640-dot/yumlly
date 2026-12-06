import { Router } from "express";
import { z } from "zod";
import { uid } from "../auth.js";
import { REPORT_REASONS } from "../safety.js";
import { areFriends, toPublicUser, type UserRow } from "../services.js";
import { HttpError, newId, nowIso, parseBody } from "../util.js";
import type { Ctx } from "./context.js";

const REPORTS_PER_DAY = 20;

const ReportInput = z.object({
  type: z.enum(["snap", "comment", "user"]),
  id: z.string().min(1).max(64),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(300).default("")
});

export function safetyRoutes({ db, auth }: Ctx) {
  const r = Router();
  r.use(["/reports", "/blocks"], auth.requireAuth);

  // Report a post, a comment or a person. A report is stored for review; enough of them hide the content.
  r.post("/reports", async (req, res) => {
    const me = uid(req);
    const body = parseBody(ReportInput, req.body);

    let ownerId: string | undefined;
    if (body.type === "snap") {
      const snap = await db.one<{ user_id: string }>("SELECT user_id FROM snaps WHERE id = ?", body.id);
      ownerId = snap?.user_id;
    } else if (body.type === "comment") {
      const comment = await db.one<{ user_id: string; snap_owner: string }>(
        "SELECT c.user_id, s.user_id AS snap_owner FROM comments c JOIN snaps s ON s.id = c.snap_id WHERE c.id = ?",
        body.id
      );
      ownerId = comment?.user_id;
      // Only people who can see the post can report what is on it.
      if (comment && comment.snap_owner !== me && !(await areFriends(db, comment.snap_owner, me))) ownerId = undefined;
    } else {
      ownerId = (await db.one<{ id: string }>("SELECT id FROM users WHERE id = ?", body.id))?.id;
    }
    if (body.type === "snap" && ownerId && ownerId !== me && !(await areFriends(db, ownerId, me))) ownerId = undefined;
    if (!ownerId) throw new HttpError(404, "That is no longer available.");
    if (ownerId === me) throw new HttpError(400, "You can't report yourself.");

    const today = await db.one<{ n: number }>(
      "SELECT COUNT(*) n FROM reports WHERE reporter_id = ? AND created_at > ?",
      me, new Date(Date.now() - 86_400_000).toISOString()
    );
    if (Number(today?.n ?? 0) >= REPORTS_PER_DAY) throw new HttpError(429, "You've sent a lot of reports today. Please try again tomorrow.");

    await db.run(
      `INSERT INTO reports (id, reporter_id, target_type, target_id, target_user_id, reason, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (reporter_id, target_type, target_id) DO NOTHING`,
      newId(), me, body.type, body.id, ownerId, body.reason, body.details, nowIso()
    );
    res.status(201).json({ ok: true, userId: ownerId });
  });

  r.get("/blocks", async (req, res) => {
    const rows = await db.all<UserRow & { blocked_at: string }>(
      "SELECT u.*, b.created_at AS blocked_at FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ? ORDER BY b.created_at DESC",
      uid(req)
    );
    res.json({ users: rows.map((u) => ({ ...toPublicUser(u), blockedAt: u.blocked_at })) });
  });

  // Blocking ends any friendship or pending request, and hides each person from the other.
  r.post("/blocks/:userId", async (req, res) => {
    const me = uid(req);
    const target = String(req.params.userId);
    if (target === me) throw new HttpError(400, "You can't block yourself.");
    if (!(await db.one("SELECT 1 FROM users WHERE id = ?", target))) throw new HttpError(404, "User not found.");
    await db.tx(async () => {
      await db.run("INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", me, target, nowIso());
      await db.run(
        "DELETE FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)",
        me, target, target, me
      );
    });
    res.status(201).json({ ok: true });
  });

  r.delete("/blocks/:userId", async (req, res) => {
    await db.run("DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?", uid(req), req.params.userId);
    res.status(204).end();
  });

  return r;
}
