import { setGeminiRelay } from "./ai/gemini.js";
import { createApp } from "./app.js";
import { runSettlements } from "./gamification.js";
import { runReminders } from "./reminders.js";
import { openFoodFactsFetcher } from "./barcode.js";
import { config, resolveAiProvider } from "./config.js";
import { Db } from "./db.js";
import { createNotifier, ExpoPushSender, MemoryPushSender, runStreakReminders } from "./push.js";

// On a hosted server the local disk is wiped on every restart, so a real database is required.
if (process.env.RENDER && !config.databaseUrl) {
  console.error("DATABASE_URL is not set. Add your Supabase connection string in the service's Environment settings.");
  process.exit(1);
}

const db = new Db(config.databaseUrl ?? config.localDatabaseDir);
await db.ready;
const jwtSecret = config.jwtSecret ?? (await db.secret("jwt"));
// The relay reads the same token from the database, so nobody has to copy a secret around.
if (config.ai.geminiRelayUrl) setGeminiRelay({ url: config.ai.geminiRelayUrl, token: await db.secret("gemini_relay") });
const sender = config.push.provider === "expo" ? new ExpoPushSender({ accessToken: config.push.expoAccessToken }) : new MemoryPushSender();
const notifier = createNotifier(db, sender);
const productFetcher = openFoodFactsFetcher({ baseUrl: config.barcode.baseUrl, userAgent: config.barcode.userAgent });
const app = createApp({ db, jwtSecret, notifier, productFetcher });

const server = app.listen(config.port, "0.0.0.0", () => {
  console.log(`Yumlly API listening on http://localhost:${config.port}`);
  console.log(`  database: ${config.databaseUrl ? "Postgres (DATABASE_URL)" : config.localDatabaseDir}`);
  console.log(`  food AI:  ${resolveAiProvider()}`);
  console.log(`  push:     ${config.push.provider}, streak reminders from ${config.push.streakReminderHour}:00 local time`);
});

// Evening streak reminders: check every 10 minutes; each user gets at most one per day.
const REMINDER_EVERY_MS = 10 * 60_000;
const reminderTimer = setInterval(() => {
  runStreakReminders(db, notifier, { fromHour: config.push.streakReminderHour })
    .then((n) => n && console.log(`[push] sent ${n} streak reminder(s)`))
    .catch((err) => console.warn("[push] reminder job failed:", (err as Error).message));
  runReminders(db, notifier)
    .then((n) => n && console.log(`[push] sent ${n} reminder(s)`))
    .catch((err) => console.warn("[push] reminders failed:", (err as Error).message));
  runSettlements(db, notifier)
    .then((n) => n && console.log(`[game] settled ${n} streak(s)`))
    .catch((err) => console.warn("[game] settlement failed:", (err as Error).message));
}, REMINDER_EVERY_MS);

function shutdown() {
  clearInterval(reminderTimer);
  server.close(async () => {
    await notifier.idle();
    await db.close();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
