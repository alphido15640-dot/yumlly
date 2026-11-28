# Yumlly setup

Everything (Node.js, npm cache, Expo settings, database, uploads) lives inside this folder. Nothing is installed system-wide.

## 1. Toolchain

A portable Node.js 22 LTS is unpacked in `.tools/node`. Before running any npm/node command in a new PowerShell window, load the environment:

```powershell
. C:\Claude\Yumlly\.tools\env.ps1
```

That puts `node`/`npm`/`npx` on PATH for that window and keeps npm's cache, temp files and Expo's settings in `.tools/`.

If `.tools/node` is missing (fresh clone), download the Windows x64 zip of Node 22 from nodejs.org, unpack it to `.tools/node`, and re-run the line above.

## 2. Install

```powershell
cd C:\Claude\Yumlly
npm run setup        # installs server/ and apps/mobile/
```

## 3. Run the API

```powershell
npm run seed         # optional: wipes the local DB and creates demo friends, meals and streaks
npm run api          # http://localhost:4000
```

The seed script prints the demo login (username `demo`).

### Food AI

The server picks a provider automatically:

| Set in `server/.env` | Provider |
|---|---|
| `ANTHROPIC_API_KEY=...` | Claude (`claude-opus-5-5`, structured JSON output) |
| `OPENAI_API_KEY=...` | OpenAI (`gpt-4.1-mini`, Responses API) |
| neither | **Demo**: realistic offline estimates so the app still works |

Copy `server/.env.example` to `server/.env` and set one key. Force a provider with `AI_PROVIDER=claude|openai|demo`. `GET /health` shows which one is active.

## 4. Run the app

```powershell
npm run web          # opens the Expo web build at http://localhost:8081
npm run mobile       # Expo dev server: scan the QR code with Expo Go on your phone
```

On a phone, the app talks to the API at your computer's LAN IP on port 4000 (derived from the Expo dev server address). The phone and computer must be on the same Wi-Fi, and Windows Firewall must allow Node on port 4000. To point at a hosted API, set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env`.

Camera snapping works on phones (Expo Go) and in browsers that allow camera access. Otherwise, use the gallery button or "describe your meal".

### Barcode scanning
Switch the Snap camera to **Barcode** (or tap **Scan a barcode** under any meal's +). It reads EAN-13/EAN-8/UPC codes live, from a gallery photo (phones only), or from a typed number. Products come from [Open Food Facts](https://world.openfoodfacts.org) and are cached in the local database (found: 30 days, not found: 1 day). Open Food Facts asks apps to identify themselves, so set `OFF_USER_AGENT` in `server/.env` before launch (e.g. `Yumlly/1.0 (you@example.com)`).

### Push notifications
What gets pushed: reactions, comments, friend requests and accepts, nudges, and an evening **"⏳ streak ending soon"** reminder (default 20:00 in each user's own time zone, once a day, only if a personal or duo streak would break). Users can switch each category off in Settings → Notifications.

Where it works:
| Where | Push |
|---|---|
| iPhone in Expo Go | ✅ |
| Android in Expo Go | ❌ removed by Expo in SDK 53. Use a development build: `npx eas build -p android --profile development` |
| iOS/Android dev or store builds | ✅ |
| Web, simulators | ❌ (the app explains this in Settings) |

The app gets an Expo push token using the EAS `projectId` in `apps/mobile/app.json` (`extra.eas.projectId`). If you fork the project to another Expo account, run `npx eas init` to get your own ID. The server sends through Expo's push service; set `PUSH_PROVIDER=off` to disable sending, and `EXPO_ACCESS_TOKEN` only if you enable "enhanced push security" in Expo. Store builds also need APNs/FCM credentials, which `eas build` sets up interactively.

## 5. Tests

```powershell
npm test             # server: 22 tests: logic, full API flow, barcode parsing/caching, push delivery, preferences, reminders
npm run typecheck    # server + app
```

## 6. Building store apps

`apps/mobile/eas.json` is ready for EAS Build (`npx eas build -p android --profile preview`). Set `EXPO_PUBLIC_API_URL` to your hosted API in the build profile's `env` first.

## 7. Deploying the API

The API is a plain Node service (`npm --prefix server run build && npm --prefix server start`). For production:
- Run it behind HTTPS (Render, Fly.io, Railway or a VM with Caddy).
- Set `JWT_SECRET` and your AI key as secrets.
- Run exactly one API instance (or move the streak-reminder job to a single worker), because the reminder timer runs inside the API process.
- Mount `DATA_DIR` on a persistent volume, or move to Postgres and S3-style storage (see `docs/ARCHITECTURE.md`).
