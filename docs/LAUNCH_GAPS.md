# What stands between Yumlly and a sellable app

Written 6 December 2026, after version 0.4.4. "Now" means the app as it runs today; effort is a rough guide for one developer working with Claude.

## A. Launch blockers (the store or users will stop you)

| # | Gap | Why it matters | Effort |
|---|-----|----------------|--------|
| 1 | **Report and block** for snaps, comments and profiles | Google Play requires them for any app with user-generated content. Today a user cannot report anyone. | 1-2 days |
| 2 | **Privacy policy, terms, data-safety answers** | Required for the store listing. The app handles health data and photos. | 1 day (text needs your review) |
| 3 | **Password reset by email** | Anyone who forgets a password loses their account. Needs a free email service (for example Resend) and a sending address. | 1 day |
| 4 | **Push notifications on Android** | Expo push needs Firebase (FCM) credentials in the release build. Not set up, so streak reminders likely never arrive. | half a day, needs your Firebase |
| 5 | **A signed release build** | The APK is signed with a debug key. The store needs your own upload key (kept safe, never lost). | half a day |
| 6 | **HTTPS only** | The app still allows plain-http connections (used for testing on your Wi-Fi). Turn off for release. | 1 hour |
| 7 | **Server that is always awake** | Render's free plan sleeps after 15 minutes idle (first request takes up to a minute). Supabase's free plan pauses after a week without use. | free workaround: a ping every 10 minutes; proper fix: about $7 per month |
| 8 | **Crash and error reporting** | You cannot see crashes on users' phones. Sentry has a free tier. | half a day |
| 9 | **Store listing** | Developer account (one-time $25), icon and screenshots, a closed test with at least 12 testers for 14 days before public release. | 2 days plus the 14-day wait |

## B. Food AI you can rely on and afford

- Gemini's **free tier** has low limits (5 requests a minute per model) and Google may use free-tier content to improve its products. Fine for testing, not for paying customers. A paid key costs a fraction of a cent per scan.
- Before selling: set a **scan allowance** (for example 3 free a day, unlimited on premium), add a **second AI provider** as a fallback, and show an honest "estimate" label (already there).
- **Food database**: today a small built-in list plus barcodes. Add a large searchable database (Open Food Facts search, plus Indian foods), **favourites and recent foods**, **copy yesterday's meal**, and **custom foods and recipes**. Daily-use apps are won here.

## C. Why people stay (retention)

1. **Fasting timer** (a popular feature in competing apps, small to build).
2. **Streak freeze** and a gentle "save your streak" prompt, plus **badges** and weekly challenges with friends.
3. **Adaptive calorie target** that adjusts from your weight trend; weekly summary email or notification.
4. **Health Connect** sync (steps, workouts, weight from watches and other apps).
5. **Reminders** you can set: water, meals, weigh-in.
6. **Invite links** and a share sheet. Social apps grow by invitation, and today the only way to find a friend is their exact username.
7. **Privacy controls**: who sees your snaps, streaks and weight.
8. **Hindi and other languages**, pounds and feet, and a **dark mode**.
9. **Progress photos** (private) and body measurements.

## D. Making money

- **Subscription** through Google Play Billing, handled with RevenueCat (free until you earn real revenue). Typical split: free = manual logging, barcode, streaks, friends; premium = unlimited AI scans, deeper insights, meal plans, no ads.
- Price test first with a short list of testers, not a store launch.

## E. Engineering health

- **Photos are stored in the database.** Supabase's free 500 MB will fill within weeks of real use. Move to object storage and expire old story photos.
- **No backups** beyond Supabase's own. Schedule an export.
- **Automated tests for the app** (the server has 35; the phone app has none) and a staging copy of the server so changes are tried before users see them.
- **iOS** needs a Mac build service and $99 a year, but is most of the paying market in many countries. Plan it after Android is steady.

## Suggested order

1. Report and block, privacy policy, password reset, Firebase push (so a test group can use it safely).
2. Always-awake server, crash reporting, signed build, HTTPS only.
3. Closed test with 12 or more people while building the food database, favourites, fasting timer and invite links.
4. Paid AI key and scan allowance, then the subscription.
