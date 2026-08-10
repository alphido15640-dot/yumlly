# Yumlly Setup

Yumlly is an Expo React Native app with Firebase Auth, Firestore, Storage, Cloud Functions, and an OpenAI-powered food photo analysis function.

## Run the mobile app

```powershell
npm install
npm run mobile
```

The mobile app starts in demo AI mode by default. It can analyze photos with a local mock response so the app is usable before Firebase and OpenAI keys are configured.

## Configure Firebase

1. Create a Firebase project.
2. Enable Authentication, Firestore, Storage, and Functions.
3. Copy `apps/mobile/.env.example` to `apps/mobile/.env`.
4. Fill in the `EXPO_PUBLIC_FIREBASE_*` values from the Firebase web app settings.
5. Set `EXPO_PUBLIC_USE_DEMO_AI=false` when the deployed function is ready.

## Configure OpenAI analysis

Set the Cloud Functions secret:

```powershell
firebase functions:secrets:set OPENAI_API_KEY
```

Optionally create `functions/.env` from `functions/.env.example` and set the analysis model:

```powershell
OPENAI_ANALYSIS_MODEL=gpt-4.1-mini
```

Deploy:

```powershell
firebase deploy --only functions,firestore:rules,storage
```

## MVP data model

- `users/{userId}` stores profile, username, streak settings, and privacy defaults.
- `users/{userId}/foodLogs/{logId}` stores private meal photos and analysis.
- `users/{userId}/dailySummaries/{date}` stores daily calories, macros, micros, and streak state.
- `friendships/{friendshipId}` stores accepted and pending friend relationships.
- `sharedSnaps/{snapId}` stores selected friend-feed posts with viewer IDs.

## Important product note

Photo-based nutrition is approximate. Yumlly should always let users correct food items and serving sizes before using the result for daily totals or category streaks.
