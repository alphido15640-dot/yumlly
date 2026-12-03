import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// src/ (tsx) or dist/src/ (built) -> server root
export const SERVER_ROOT = here.includes(`${path.sep}dist${path.sep}`)
  ? path.resolve(here, "..", "..")
  : path.resolve(here, "..");

const envPath = path.join(SERVER_ROOT, ".env");
if (fs.existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

export type AiProviderName = "claude" | "openai" | "gemini" | "demo";

function resolveDataDir() {
  const configured = process.env.DATA_DIR || "data";
  return path.isAbsolute(configured) ? configured : path.join(SERVER_ROOT, configured);
}

export function resolveAiProvider(): AiProviderName {
  const wanted = (process.env.AI_PROVIDER || "auto").toLowerCase();
  if (wanted === "claude" || wanted === "anthropic") return "claude";
  if (wanted === "openai") return "openai";
  if (wanted === "gemini" || wanted === "google") return "gemini";
  if (wanted === "demo") return "demo";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.GEMINI_API_KEY) return "gemini";
  return "demo";
}

const dataDir = resolveDataDir();

export const config = {
  port: Number(process.env.PORT || 4000),
  /** Postgres connection string (Supabase in production). */
  databaseUrl: process.env.DATABASE_URL || undefined,
  /** Embedded Postgres used when DATABASE_URL is unset. */
  localDatabaseDir: path.join(dataDir, "postgres"),
  /** Optional. When unset, a secret is generated once and kept in the database. */
  jwtSecret: process.env.JWT_SECRET || undefined,
  push: {
    /** expo = send through Expo Push Service; off = keep in memory only */
    provider: (process.env.PUSH_PROVIDER || "expo").toLowerCase() === "off" ? ("off" as const) : ("expo" as const),
    expoAccessToken: process.env.EXPO_ACCESS_TOKEN || undefined,
    streakReminderHour: Math.min(22, Math.max(12, Number(process.env.STREAK_REMINDER_HOUR || 20)))
  },
  barcode: {
    baseUrl: process.env.OFF_BASE_URL || "https://world.openfoodfacts.org",
    userAgent: process.env.OFF_USER_AGENT || undefined
  },
  ai: {
    anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
    anthropicEffort: (process.env.ANTHROPIC_EFFORT || "low") as "low" | "medium" | "high",
    openaiModel: process.env.OPENAI_MODEL || "gpt-4.1-mini",
    geminiModel: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    /** Used only when Google refuses this server's address for its location. */
    geminiRelayUrl: process.env.GEMINI_RELAY_URL || undefined,
    /** Tried in order when the main model is overloaded or rate limited. */
    geminiFallbackModels: (process.env.GEMINI_FALLBACK_MODELS || "gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite")
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean)
  }
};
