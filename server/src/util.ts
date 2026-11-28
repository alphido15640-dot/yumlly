import crypto from "node:crypto";
import type { Request } from "express";
import { z } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

export const newId = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_RE = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;

export function isDay(value: unknown): value is string {
  return typeof value === "string" && DAY_RE.test(value);
}

/** YYYY-MM-DD arithmetic that ignores time zones entirely. */
export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + delta));
  return date.toISOString().slice(0, 10);
}

export function dayDiff(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/**
 * The app sends its local wall-clock time in `x-local-datetime` (YYYY-MM-DDTHH:MM) so
 * diary days and streaks follow the user's own midnight, not the server's.
 */
export function localNow(req: Request): { day: string; time: string } {
  const header = req.header("x-local-datetime");
  const match = header ? LOCAL_RE.exec(header) : null;
  if (match) return { day: match[1], time: match[2] };
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    day: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`
  };
}

export function parseBody<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    throw new HttpError(400, `${where}${issue?.message ?? "Invalid request"}`);
  }
  return result.data;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function json<T>(text: unknown, fallback: T): T {
  if (typeof text !== "string" || !text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

const AVATAR_COLORS = ["#FFB703", "#FB8500", "#00A7A5", "#8E7DFF", "#FF5D73", "#2EC4B6", "#3A86FF", "#06D6A0"];
export function pickAvatarColor(seed: string) {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
