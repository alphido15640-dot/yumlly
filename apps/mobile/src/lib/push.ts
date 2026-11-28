import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";
import { api } from "../api/client";

type NotificationsModule = typeof import("expo-notifications");

const TOKEN_KEY = "yumlly.pushToken";

/**
 * Remote push only works on a real phone, and since Expo SDK 53 not inside Expo Go on
 * Android (it needs a development or store build there). Checked before touching the module.
 */
export function pushSupport(): { ok: true } | { ok: false; reason: string } {
  if (Platform.OS === "web") return { ok: false, reason: "Push notifications are available in the iPhone and Android app." };
  if (!Device.isDevice) return { ok: false, reason: "Push notifications need a real phone, not a simulator." };
  if (Platform.OS === "android" && Constants.executionEnvironment === "storeClient") {
    return { ok: false, reason: "On Android, push needs a development build (Expo Go doesn't support it). See docs/SETUP.md." };
  }
  return { ok: true };
}

let mod: NotificationsModule | null = null;
function notifications(): NotificationsModule | null {
  if (!pushSupport().ok) return null;
  if (!mod) {
    // Loaded lazily so unsupported environments never initialise the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require("expo-notifications") as NotificationsModule;
    mod.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true })
    });
  }
  return mod;
}

export type PushPermission = "granted" | "denied" | "undetermined" | "unsupported";

export async function getPushPermission(): Promise<PushPermission> {
  const N = notifications();
  if (!N) return "unsupported";
  const { status } = await N.getPermissionsAsync();
  return status === "granted" ? "granted" : status === "denied" ? "denied" : "undetermined";
}

/**
 * Asks for permission (if `prompt`), gets this device's Expo push token and sends it to the API.
 * Returns the token, or null if push isn't available or allowed.
 */
export async function registerForPush(prompt: boolean): Promise<string | null> {
  const N = notifications();
  if (!N) return null;
  if (Platform.OS === "android") {
    await N.setNotificationChannelAsync("default", {
      name: "Streaks & friends",
      importance: N.AndroidImportance.HIGH,
      lightColor: "#FFFC00",
      vibrationPattern: [0, 200, 120, 200]
    });
  }
  let { status } = await N.getPermissionsAsync();
  if (status !== "granted" && prompt) status = (await N.requestPermissionsAsync()).status;
  if (status !== "granted") return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  let token: string;
  try {
    token = (await N.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
  } catch {
    // Android builds need a Firebase (FCM) config to issue push tokens.
    throw new Error("Push notifications aren't configured in this build yet.");
  }
  await api.registerPushToken(token, Platform.OS === "ios" ? "ios" : "android");
  try {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore
  }
  return token;
}

/** Call before signing out so this phone stops receiving the old account's notifications. */
export async function unregisterPush() {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (token) {
      await api.unregisterPushToken(token).catch(() => undefined);
      await AsyncStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

export type PushData = { type?: string; snapId?: string | null; username?: string | null };

/** Calls `onOpen` when the user taps a notification (including the one that launched the app). */
export function onNotificationOpened(onOpen: (data: PushData) => void): () => void {
  const N = notifications();
  if (!N) return () => undefined;
  N.getLastNotificationResponseAsync()
    .then((r) => r && onOpen((r.notification.request.content.data ?? {}) as PushData))
    .catch(() => undefined);
  const sub = N.addNotificationResponseReceivedListener((r) => onOpen((r.notification.request.content.data ?? {}) as PushData));
  return () => sub.remove();
}
