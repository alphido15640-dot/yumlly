# Yumlly

**Snap what you eat. Glow up together.**

Yumlly is a social fitness and food app. Snap a meal like you'd snap a friend: AI recognises the food and gives you calories, macros, a health score and personal insights. Then share it to your story, keep 🔥 streaks with friends, and track your progress.

## What's in the MVP

| | |
|---|---|
| 📸 **Snap camera** | Food AI / Workout / Moment modes, gallery, or "describe your meal" |
| 🤖 **Food AI** | Claude or OpenAI vision → items, portions, kcal, protein/carbs/fat/fiber, vitamins, 1–10 score, insights tailored to what you've eaten today, healthier swaps. Editable before logging. Works offline in demo mode. |
| 🏷️ **Barcode scanner** | Packaged food from Open Food Facts (4M+ products): Nutri-Score, NOVA, portion picker, insights |
| 🔔 **Push notifications** | Reactions, comments, friend requests, nudges, and an 8 pm "⏳ streak ending soon" reminder in your time zone |
| 📒 **Diary** | Breakfast/lunch/dinner/snacks, calorie ring (workouts add budget), macros, water, steps and workouts, weight chart |
| 🧭 **Onboarding** | Yazio-inspired quiz → personal calorie and macro plan (Mifflin-St Jeor) → account |
| 👯 **Social** | Friends, feed, 24 h stories with viewers, reactions, comments, notifications |
| 🔥 **Streaks** | Personal streak and calendar, plus Snapchat-style **duo streaks** with each friend and ⏳ nudges |
| 🏆 **Insights** | Weekly report (target days, protein hits, top foods, meal timing) and a friends leaderboard |

## Project layout

```
apps/mobile   Expo (iOS, Android, web) app
server        Node + Express + SQLite API, food AI providers, tests, seed data
docs          SETUP, ARCHITECTURE, YAZIO_TEARDOWN, ROADMAP
scripts       make-logo.mjs (pixel logo, app icons and splash)
legacy        The previous Firebase scaffold and single-file app, kept for reference
.tools        Portable Node.js and caches (not committed)
```

## Quick start (Windows PowerShell)

```powershell
. C:\Claude\Yumlly\.tools\env.ps1   # portable Node on PATH for this window
npm run setup                        # install server + app
npm run seed                         # demo friends, meals and streaks
npm run api                          # API on :4000
npm run web                          # app on :8081 (or `npm run mobile` for Expo Go)
```

Log in as `demo` (the password is printed by `npm run seed`), or tap **Get started** to go through onboarding.

Add `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` to `server/.env` for real photo recognition. See [docs/SETUP.md](docs/SETUP.md).

## Android testing APK

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1   # → dist\Yumlly-<version>.apk
```

See [docs/TESTING_ON_PHONE.md](docs/TESTING_ON_PHONE.md) for installing it and connecting it to the server on your PC.

## Docs
- [Testing on a phone](docs/TESTING_ON_PHONE.md)
- [Setup](docs/SETUP.md)
- [Architecture and API](docs/ARCHITECTURE.md)
- [Yazio teardown](docs/YAZIO_TEARDOWN.md)
- [Roadmap](docs/ROADMAP.md)
- [UI/UX direction](docs/UI_UX.md)

> Nutrition from photos is an estimate. Yumlly always lets people correct items and portions, and never gives medical advice.
