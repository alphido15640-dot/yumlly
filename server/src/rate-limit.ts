import type { NextFunction, Request, Response } from "express";
import { HttpError } from "./util.js";

/** Small in-memory limiter per client IP (one API instance). */
export function rateLimit({ windowMs, max }: { windowMs: number; max: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, _res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip ?? "unknown";
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      if (hits.size > 10_000) hits.clear();
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    next(entry.count > max ? new HttpError(429, "Too many attempts. Wait a few minutes and try again.") : undefined);
  };
}
