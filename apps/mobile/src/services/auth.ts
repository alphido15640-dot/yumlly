import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User
} from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { getFirebaseServices, hasLiveFirebaseConfig } from "./firebase";
import { UserProfile } from "../types";

const LOCAL_PROFILE_KEY = "yumlly.localUserProfile";
const localSubscribers = new Set<(user: User | null) => void>();

function makeLocalProfile(input: {
  email: string | null;
  displayName?: string;
  username?: string;
  isAnonymous: boolean;
}): UserProfile {
  const fallbackName = input.isAnonymous ? "Guest Chef" : input.email?.split("@")[0] || "Yumlly User";
  const displayName = (input.displayName || fallbackName).trim();

  return {
    uid: input.email ? `local_${input.email.toLowerCase()}` : `guest_${Date.now()}`,
    email: input.email,
    displayName,
    username: (input.username || displayName).trim().replace(/^@/, "").toLowerCase().replace(/\s+/g, "_"),
    createdAt: new Date().toISOString(),
    isAnonymous: input.isAnonymous
  };
}

async function getLocalProfile(): Promise<UserProfile | null> {
  try {
    const stored = await AsyncStorage.getItem(LOCAL_PROFILE_KEY);
    return stored ? (JSON.parse(stored) as UserProfile) : null;
  } catch {
    return null;
  }
}

async function setLocalProfile(profile: UserProfile): Promise<UserProfile> {
  try {
    await AsyncStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // AsyncStorage unavailable — continue in-memory
  }
  localSubscribers.forEach((callback) => callback(profile as unknown as User));
  return profile;
}

export function subscribeToAuthState(callback: (user: User | null) => void) {
  if (!hasLiveFirebaseConfig()) {
    let active = true;
    localSubscribers.add(callback);
    getLocalProfile()
      .then((profile) => {
        if (active) {
          callback(profile as unknown as User | null);
        }
      })
      .catch(() => {
        if (active) callback(null);
      });
    return () => {
      active = false;
      localSubscribers.delete(callback);
    };
  }

  const { auth } = getFirebaseServices();
  return onAuthStateChanged(auth, callback);
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  if (!hasLiveFirebaseConfig()) {
    const profile = await getLocalProfile();
    return profile?.uid === uid ? profile : null;
  }

  const { db } = getFirebaseServices();
  const userRef = doc(db, "users", uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    return snap.data() as UserProfile;
  }
  return null;
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  if (!hasLiveFirebaseConfig()) {
    await setLocalProfile(profile);
    return;
  }

  const { db } = getFirebaseServices();
  const userRef = doc(db, "users", profile.uid);
  await setDoc(userRef, profile, { merge: true });
}

export async function signUpWithEmail(
  email: string,
  pass: string,
  displayName: string,
  username: string
): Promise<UserProfile> {
  if (!hasLiveFirebaseConfig()) {
    return setLocalProfile(makeLocalProfile({ email, displayName, username, isAnonymous: false }));
  }

  const { auth } = getFirebaseServices();
  const cred = await createUserWithEmailAndPassword(auth, email, pass);
  const user = cred.user;

  const cleanName = displayName.trim() || "Yumlly Chef";
  const cleanUsername = username.trim() || cleanName.toLowerCase().replace(/\s+/g, "_");

  await updateProfile(user, { displayName: cleanName });

  const profile: UserProfile = {
    uid: user.uid,
    email: user.email,
    displayName: cleanName,
    username: cleanUsername,
    createdAt: new Date().toISOString(),
    isAnonymous: false
  };

  await saveUserProfile(profile);
  return profile;
}

export async function signInWithEmail(email: string, pass: string): Promise<UserProfile> {
  if (!hasLiveFirebaseConfig()) {
    const existingProfile = await getLocalProfile();
    if (existingProfile?.email?.toLowerCase() === email.toLowerCase()) {
      return existingProfile;
    }
    return setLocalProfile(makeLocalProfile({ email, isAnonymous: false }));
  }

  const { auth } = getFirebaseServices();
  const cred = await signInWithEmailAndPassword(auth, email, pass);
  const user = cred.user;

  let profile = await fetchUserProfile(user.uid);
  if (!profile) {
    profile = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || email.split("@")[0] || "Yumlly User",
      username: (user.displayName || email.split("@")[0] || "user").toLowerCase().replace(/\s+/g, "_"),
      createdAt: new Date().toISOString(),
      isAnonymous: false
    };
    await saveUserProfile(profile);
  }
  return profile;
}

export async function signInAsGuest(): Promise<UserProfile> {
  if (!hasLiveFirebaseConfig()) {
    return setLocalProfile(makeLocalProfile({ email: null, isAnonymous: true }));
  }

  const { auth } = getFirebaseServices();
  const cred = await signInAnonymously(auth);
  const user = cred.user;

  const guestName = `Guest ${user.uid.slice(0, 5)}`;
  const profile: UserProfile = {
    uid: user.uid,
    email: null,
    displayName: guestName,
    username: guestName.toLowerCase().replace(/\s+/g, "_"),
    createdAt: new Date().toISOString(),
    isAnonymous: true
  };

  await saveUserProfile(profile);
  return profile;
}

export async function signOutUser(): Promise<void> {
  if (!hasLiveFirebaseConfig()) {
    try {
      await AsyncStorage.removeItem(LOCAL_PROFILE_KEY);
    } catch {
      // ignore
    }
    localSubscribers.forEach((callback) => callback(null));
    return;
  }

  const { auth } = getFirebaseServices();
  await signOut(auth);
}
