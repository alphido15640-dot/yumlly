import { FirebaseApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectStorageEmulator, getStorage } from "firebase/storage";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";

export function hasLiveFirebaseConfig(): boolean {
  return Boolean(
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY &&
      process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET &&
      process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID &&
      process.env.EXPO_PUBLIC_FIREBASE_APP_ID
  );
}

let emulatorsConnected = false;

export function getFirebaseApp(): FirebaseApp {
  const existingApp = getApps()[0];
  if (existingApp) {
    return existingApp;
  }

  if (!hasLiveFirebaseConfig()) {
    throw new Error("Firebase config missing — running in local mode");
  }

  return initializeApp({
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY!,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN!,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID!,
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET!,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID!
  });
}

export function getFirebaseServices() {
  const app = getFirebaseApp();
  const auth = getAuth(app);
  const db = getFirestore(app);
  const storage = getStorage(app);
  const functions = getFunctions(app);

  const useEmulators = process.env.EXPO_PUBLIC_USE_EMULATORS === "true";

  if (useEmulators && !emulatorsConnected) {
    const host = process.env.EXPO_PUBLIC_EMULATOR_HOST || "127.0.0.1";
    try {
      connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
      connectFirestoreEmulator(db, host, 8080);
      connectStorageEmulator(storage, host, 9199);
      connectFunctionsEmulator(functions, host, 5001);
      emulatorsConnected = true;
    } catch {
      // ignore emulator connection errors
    }
  }

  return { app, auth, db, storage, functions };
}
