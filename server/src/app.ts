import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { createAuth } from "./auth.js";
import { openFoodFactsFetcher, type ProductFetcher } from "./barcode.js";
import { createNotifier, MemoryPushSender, type Notifier } from "./push.js";
import { resolveAiProvider } from "./config.js";
import type { Db } from "./db.js";
import { accountRoutes } from "./routes/account.js";
import { diaryRoutes } from "./routes/diary.js";
import { insightRoutes } from "./routes/insights.js";
import { gameRoutes } from "./routes/game.js";
import { safetyRoutes } from "./routes/safety.js";
import { socialRoutes } from "./routes/social.js";
import { rateLimit } from "./rate-limit.js";
import { HttpError } from "./util.js";

export function createApp(opts: {
  db: Db;
  jwtSecret: string;
  notifier?: Notifier;
  productFetcher?: ProductFetcher;
}) {
  const app = express();
  const ctx = {
    db: opts.db,
    auth: createAuth(opts.jwtSecret),
    notifier: opts.notifier ?? createNotifier(opts.db, new MemoryPushSender()),
    productFetcher: opts.productFetcher ?? openFoodFactsFetcher()
  };

  app.disable("x-powered-by");
  app.set("trust proxy", 1); // client IPs come through the host load balancer
  app.use(cors({ origin: true }));
  app.use(express.json({ limit: "12mb" }));

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "yumlly-api", aiProvider: resolveAiProvider() });
  });

  // For an uptime monitor: keeps the server awake and the database active, and fails loudly if the database is down.
  app.get("/health/db", async (_req, res) => {
    try {
      await opts.db.one("SELECT 1 AS ok");
      res.json({ ok: true, database: true });
    } catch {
      res.status(503).json({ ok: false, database: false });
    }
  });

  // Photo URLs contain random UUIDs, so they act as unguessable links.
  app.get("/uploads/:name", async (req, res) => {
    const file = await opts.db.one<{ mime: string; data: Uint8Array }>("SELECT mime, data FROM uploads WHERE name = ?", req.params.name);
    if (!file) throw new HttpError(404, "Not found.");
    res.set({ "Content-Type": file.mime, "Cache-Control": "public, max-age=604800, immutable", "X-Content-Type-Options": "nosniff" });
    res.send(Buffer.from(file.data));
  });

  // Slow down password guessing and sign-up abuse on the public server.
  app.use("/auth", rateLimit({ windowMs: 15 * 60_000, max: 60 }));

  app.use(accountRoutes(ctx));
  app.use(diaryRoutes(ctx));
  app.use(socialRoutes(ctx));
  app.use(safetyRoutes(ctx));
  app.use(gameRoutes(ctx));
  app.use(insightRoutes(ctx));

  app.use((_req, _res, next) => next(new HttpError(404, "Not found.")));

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    const status = (err as { status?: number; statusCode?: number })?.status ?? (err as { statusCode?: number })?.statusCode;
    if (status === 413) return void res.status(413).json({ error: "That upload is too large." });
    if (status === 400 && (err as { type?: string }).type === "entity.parse.failed") {
      return void res.status(400).json({ error: "Malformed JSON." });
    }
    if (status === 404) return void res.status(404).json({ error: "Not found." });
    console.error(err);
    res.status(500).json({ error: "Something went wrong on our side." });
  });

  return app;
}
