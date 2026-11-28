# Architecture

```
apps/mobile  (Expo SDK 53, React Native + web)
   │  REST + JSON, Bearer JWT, x-local-datetime header
   ▼
server  (Node 22, Express 5, TypeScript)
   ├─ SQLite (node:sqlite) ── data/yumlly.db
   ├─ data/uploads/        ── meal + snap photos
   └─ food AI provider     ── Claude | OpenAI | demo
```

## Why these choices
- **Expo / React Native**: one codebase for iOS, Android and web, with camera, image picker and pedometer built in. Builds through EAS.
- **Own API instead of Firebase**: social features (friend graph, duo streaks, privacy between strangers) are easier to get right and test in SQL than in Firestore security rules. Runs fully offline in dev.
- **SQLite via `node:sqlite`**: zero native builds, a single file. The SQL is portable to Postgres when you need horizontal scale.
- **Local day header**: the app sends its wall-clock time (`x-local-datetime`) so "today", streaks and meal slots follow the user's own midnight.

## Server layout

| File | Responsibility |
|---|---|
| `src/app.ts` | Express app, CORS, static uploads, error handling |
| `src/db.ts` | Schema and query helpers |
| `src/auth.ts` | scrypt password hashing, JWT |
| `src/nutrition.ts` | Plan calculator (Mifflin-St Jeor), meal score, deterministic insights |
| `src/streaks.ts` | Personal and duo streak maths |
| `src/foods.ts` | Starter food DB and text matcher |
| `src/barcode.ts` | Open Food Facts client, nutrition parsing (kJ→kcal, salt→sodium, per serving), SQLite cache |
| `src/push.ts` | Expo push sender, notifier (in-app row + push, per-category preferences, dead-token cleanup), time-zone helpers, evening streak-reminder job |
| `src/ai/*` | Provider-agnostic food analysis: shared JSON schema and prompt; `claude.ts`, `openai.ts`, `demo.ts` |
| `src/routes/account.ts` | `/plan`, `/auth/*`, `/me` (incl. notification prefs), `/me/push-tokens` |
| `src/routes/diary.ts` | `/diary/:day`, `/meals`, `/water`, `/weights`, `/activities`, `/foods`, `/foods/barcode/:code`, `/ai/analyze` |
| `src/routes/social.ts` | `/users`, `/friends`, `/snaps`, `/feed`, `/stories`, `/leaderboard`, `/notifications` |
| `src/routes/insights.ts` | `/streak`, `/insights/week` |
| `src/seed.ts` | Demo data |
| `test/api.test.ts` | End-to-end API tests on an in-memory DB |

## Key rules
- **Privacy**: meals are private. Snaps are visible only to the author and accepted friends; strangers get 404, not 403, so they can't probe for snap IDs.
- **Personal streak**: consecutive days with *any* log (meal, workout, weigh-in or snap). If today isn't logged yet, the streak counts through yesterday and is flagged `atRisk`.
- **Duo streak** (Snapchat-style): consecutive days on which *both* friends shared a snap. The API reports `meToday` / `themToday` so the app can show "your turn" or offer a **nudge** (once per friend per day).
- **Stories** expire 24 hours after posting. Views are recorded and authors can see who viewed.
- **AI output is never trusted blindly**: structured outputs constrain the shape, Zod validates it, `sanitizeAnalysis` clamps numbers, uploads are sniffed by magic bytes, and users can edit portions before logging.

## Food AI pipeline
1. App resizes the photo to ≤1280 px JPEG (base64) and posts `/ai/analyze` with an optional note and meal slot.
2. Server builds context: today's eaten totals, calorie/protein targets, goal, diet.
3. The provider returns JSON matching `ANALYSIS_JSON_SCHEMA`: items with portions and grams, totals, micronutrients, a health score from 1 to 10, tags, 2–4 personalised insights, and swaps.
4. The server validates, clamps, stores the image, and returns `{analysis, imageUrl, provider}`.
5. The user adjusts portions or removes items, then logs it. Optionally they share it as a snap to the feed and/or story in one tap.

Claude specifics (`src/ai/claude.ts`): `claude-opus-5-5`, `output_config.format` JSON schema, `effort: low` for a fast snap-to-result, refusal and `max_tokens` handling, and server-side fallback (`fallbacks: "default"`) enabled.

## Push notifications
- The app registers an Expo push token (`POST /me/push-tokens`) only after the user taps **Turn on** in our own prompt, so the one-shot iOS permission dialog isn't wasted. Signing out unregisters the token.
- Every in-app notification goes through `notifier.notify()`: it stores the row, then pushes asynchronously (never blocking the request) if the user's category is on (`social`, `nudges`, `streaks`). The badge is the unread count. Tokens Expo reports as `DeviceNotRegistered` are deleted.
- Push `data` carries `{type, snapId, username}`; tapping a notification deep-links to comments, a profile, the Squad tab or the camera.
- `runStreakReminders` runs every 10 minutes in the API process. It uses each user's IANA time zone (sent by the app as `x-timezone`) and sends at most one reminder per local day, after `STREAK_REMINDER_HOUR`.

## Barcode pipeline
`GET /foods/barcode/:code` → cache hit? → else Open Food Facts v2 (`/api/v2/product/{code}`, 8 s timeout) → parse per-100 g and per-serving nutrition → cache → respond with product, a 1–10 score for the default portion, and insights (remaining calories, sugar, fiber, NOVA/Nutri-Score notes). The app scales nutrition for the chosen portion and logs it with `source: "barcode"`.

## Schema migrations
`Db` applies `MIGRATIONS` in order and records progress in `PRAGMA user_version`, so existing databases upgrade in place on startup. Never edit a shipped migration; append a new one.

## Scaling path
1. Postgres (same SQL, swap `Db` for `pg`) and S3/R2 for uploads with signed URLs.
2. Move the reminder timer to a dedicated worker/cron when running more than one API instance, and check Expo push *receipts* for delivery errors.
3. Story cleanup job (expired snaps that aren't in the feed).
4. Rate limiting and abuse reporting on snaps and comments before a public launch.
