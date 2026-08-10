# Yumlly

Yumlly is a mobile-first social food logging app: users snap meals, get approximate AI nutrition estimates, track daily macro and vitamin streaks, and share selected food snaps with friends.

## What is implemented

- Expo React Native mobile app.
- Playful premium UI/UX using Snapchat yellow and teal.
- Camera/gallery food snap flow.
- Meal review screen with macros, vitamins, confidence, edit, save, and share actions.
- Demo AI food analysis mode.
- Daily calories, protein, carbs, and fat dashboard.
- Friend-feed sharing flow.
- Friends, goals, score, and streak UI.
- Firebase project structure, Firestore rules, Storage rules, and Cloud Function scaffold.
- OpenAI Responses API food analysis function with structured JSON output.

## Project layout

```text
apps/mobile      Expo app
functions        Firebase Cloud Functions
docs             Setup and product notes
firestore.rules  Firestore security rules
storage.rules    Storage security rules
```

See `docs/UI_UX.md` for the first product design direction.

## Start

```powershell
npm install
npm run mobile
```

See `docs/SETUP.md` for Firebase and OpenAI configuration.
