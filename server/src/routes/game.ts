import { Router } from "express";
import { uid } from "../auth.js";
import { buyFreeze, FREEZE_COST_XP, gameSummary, MAX_FREEZES, settle } from "../gamification.js";
import { HttpError, localNow } from "../util.js";
import type { Ctx } from "./context.js";

export function gameRoutes({ db, auth, notifier }: Ctx) {
  const r = Router();
  r.use("/game", auth.requireAuth);

  // Streak, level, today's three goals, badges and freeze history, in one call.
  r.get("/game", async (req, res) => {
    const { day } = localNow(req);
    await settle(db, notifier, uid(req), day);
    res.json(await gameSummary(db, uid(req), day));
  });

  r.post("/game/freeze", async (req, res) => {
    const outcome = await buyFreeze(db, uid(req));
    if (outcome === "full") throw new HttpError(409, `You already hold the most freezes you can (${MAX_FREEZES}).`);
    if (outcome === "poor") throw new HttpError(402, `A freeze costs ${FREEZE_COST_XP} XP. Keep logging to earn it.`);
    res.status(201).json(await gameSummary(db, uid(req), localNow(req).day));
  });

  return r;
}
