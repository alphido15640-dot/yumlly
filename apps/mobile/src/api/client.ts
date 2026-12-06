import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { localDateTime } from "../lib/date";
import { emitRewards } from "../lib/rewards";
import type * as T from "./types";

const TOKEN_KEY = "yumlly.token";
const SERVER_KEY = "yumlly.serverUrl";

/**
 * Default API address:
 *  - EXPO_PUBLIC_API_URL if set at build time (the APK build script bakes in this PC's LAN address)
 *  - web: same host as the page, port 4000
 *  - Expo Go on a phone: the dev machine's LAN IP (from the Metro host), port 4000
 * People can override it in the app (Log in / Settings → Server), which is saved on the device.
 */
function defaultApiUrl() {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/$/, "");
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:4000`;
  }
  const hostUri = Constants.expoConfig?.hostUri ?? "";
  const host = hostUri.split(":")[0];
  if (host) return `http://${host}:4000`;
  return Platform.OS === "android" ? "http://10.0.2.2:4000" : "http://localhost:4000";
}

export const DEFAULT_API_URL = defaultApiUrl();
export let API_URL = DEFAULT_API_URL;

export function normalizeServerUrl(input: string) {
  let url = input.trim().replace(/\/+$/, "");
  if (!url) return DEFAULT_API_URL;
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  if (!/:\d+$/.test(url.replace(/^https?:\/\//i, "")) && url.startsWith("http://")) url = `${url}:4000`;
  return url;
}

/** Loads a saved server address (call once at startup, before any request). */
export async function loadServerUrl() {
  try {
    const saved = await AsyncStorage.getItem(SERVER_KEY);
    if (saved) API_URL = saved;
  } catch {
    // keep default
  }
  return API_URL;
}

/** Checks the server answers, then saves it. Throws a readable error otherwise. */
export async function setServerUrl(input: string) {
  const url = normalizeServerUrl(input);
  let ok = false;
  try {
    const res = await fetch(`${url}/health`, { headers: { accept: "application/json" } });
    ok = res.ok && (await res.json()).service === "yumlly-api";
  } catch {
    ok = false;
  }
  if (!ok) throw new ApiError(0, `No Yumlly server answered at ${url}.`);
  API_URL = url;
  try {
    if (url === DEFAULT_API_URL) await AsyncStorage.removeItem(SERVER_KEY);
    else await AsyncStorage.setItem(SERVER_KEY, url);
  } catch {
    // in-memory only
  }
  return url;
}

/** IANA zone (e.g. "Asia/Kolkata") so the server can send streak reminders at the user's evening. */
export const TIME_ZONE = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
})();

export function mediaUrl(path: string | null | undefined) {
  if (!path) return null;
  if (/^(https?:|data:|file:|blob:)/.test(path)) return path;
  return `${API_URL}${path}`;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export async function loadToken() {
  try {
    token = await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    token = null;
  }
  return token;
}

export async function setToken(next: string | null) {
  token = next;
  try {
    if (next) await AsyncStorage.setItem(TOKEN_KEY, next);
    else await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage unavailable (private mode); keep the in-memory token
  }
}

export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

async function request<R>(method: string, path: string, body?: unknown): Promise<R> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        "x-local-datetime": localDateTime(),
        "x-timezone": TIME_ZONE,
        ...(token ? { authorization: `Bearer ${token}` } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError(0, `Can't reach Yumlly's server at ${API_URL}. Is it running?`);
  }
  if (res.status === 204) return undefined as R;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token && onUnauthorized) onUnauthorized();
    throw new ApiError(res.status, (data as { error?: string }).error || `Request failed (${res.status})`);
  }
  const rewards = (data as { rewards?: T.Rewards }).rewards;
  if (rewards) emitRewards(rewards);
  return data as R;
}

const get = <R>(p: string) => request<R>("GET", p);
const post = <R>(p: string, b?: unknown) => request<R>("POST", p, b ?? {});
const patch = <R>(p: string, b: unknown) => request<R>("PATCH", p, b);
const put = <R>(p: string, b: unknown) => request<R>("PUT", p, b);
const del = <R>(p: string, b?: unknown) => request<R>("DELETE", p, b);

export const api = {
  health: () => get<{ ok: boolean; aiProvider: string }>("/health"),

  plan: (profile: T.Profile) => post<{ plan: T.Plan }>("/plan", profile),
  signup: (b: { email: string; password: string; username: string; displayName: string; profile?: T.Profile }) =>
    post<{ token: string; user: T.Me }>("/auth/signup", b),
  login: (login: string, password: string) => post<{ token: string; user: T.Me }>("/auth/login", { login, password }),
  me: () => get<{ user: T.Me; streak: T.Streak }>("/me"),
  updateMe: (b: {
    displayName?: string;
    bio?: string;
    avatarColor?: string;
    profile?: T.Profile;
    goals?: Partial<T.Goals>;
    notifications?: Partial<T.NotificationPrefs>;
  }) => patch<{ user: T.Me }>("/me", b),
  registerPushToken: (token: string, platform: "ios" | "android") =>
    post<{ ok: boolean }>("/me/push-tokens", { token, platform, timezone: TIME_ZONE }),
  unregisterPushToken: (token: string) => del<void>("/me/push-tokens", { token }),
  uploadAvatar: (image: string) => post<{ user: T.Me }>("/me/avatar", { image }),
  deleteAccount: (password: string) => del<void>("/me", { password }),

  diary: (day: string) => get<T.Diary>(`/diary/${day}`),
  analyze: (b: { image?: string; note?: string; mealType?: T.MealType }) =>
    post<{ analysis: T.Analysis; imageUrl: string | null; provider: string }>("/ai/analyze", b),
  addMeal: (b: {
    day?: string;
    mealType: T.MealType;
    title: string;
    imageUrl?: string | null;
    items: T.FoodItem[];
    totals: T.Totals;
    healthScore?: number;
    analysis?: Partial<T.Analysis> & { provider?: string };
    source: "ai" | "manual" | "quick" | "barcode";
  }) => post<{ meal: T.Meal }>("/meals", { ...b, imageUrl: b.imageUrl ?? undefined }),
  updateMeal: (id: string, b: { mealType?: T.MealType; title?: string; portionFactor?: number }) => patch<{ meal: T.Meal }>(`/meals/${id}`, b),
  deleteMeal: (id: string) => del<void>(`/meals/${id}`),
  water: (deltaMl: number, day?: string) => post<{ day: string; waterMl: number }>("/water", { deltaMl, day }),
  weights: (days = 90) => get<{ entries: Array<{ day: string; kg: number }>; goalWeightKg: number | null; startWeightKg: number | null }>(`/weights?days=${days}`),
  logWeight: (kg: number) => post<{ day: string; kg: number }>("/weights", { kg }),
  logActivity: (b: { kind: string; minutes?: number; steps?: number; title?: string; day?: string }) =>
    post<{ activity: T.Activity }>("/activities", b),
  deleteActivity: (id: string) => del<void>(`/activities/${id}`),
  recentWorkouts: () => get<{ workouts: Array<{ kind: string; title: string; minutes: number }> }>("/activities/recent"),
  syncPhoneSteps: (day: string, steps: number) => put<{ day: string; steps: number }>("/activities/phone-steps", { day, steps }),
  foods: (q: string) => get<{ foods: T.Food[] }>(`/foods?q=${encodeURIComponent(q)}`),
  barcode: (code: string) => get<T.BarcodeResult>(`/foods/barcode/${encodeURIComponent(code)}`),

  report: (b: { type: "snap" | "comment" | "user"; id: string; reason: string; details?: string }) => post<{ ok: boolean; userId: string }>("/reports", b),
  block: (userId: string) => post<{ ok: boolean }>(`/blocks/${userId}`),
  unblock: (userId: string) => del<void>(`/blocks/${userId}`),
  blocks: () => get<{ users: Array<T.PublicUser & { blockedAt: string }> }>("/blocks"),

  searchUsers: (q: string) => get<{ users: T.SearchUser[] }>(`/users/search?q=${encodeURIComponent(q)}`),
  userPage: (username: string) => get<T.UserPage>(`/users/${encodeURIComponent(username)}`),
  friends: () => get<{ friends: T.Friend[] }>("/friends"),
  friendRequests: () => get<{ incoming: T.FriendRequest[]; outgoing: T.FriendRequest[] }>("/friends/requests"),
  addFriend: (username: string) => post<{ status: string; id: string }>("/friends/requests", { username }),
  acceptFriend: (requestId: string) => post<{ status: string }>(`/friends/requests/${requestId}/accept`),
  declineFriend: (requestId: string) => del<void>(`/friends/requests/${requestId}`),
  unfriend: (userId: string) => del<void>(`/friends/${userId}`),
  nudge: (userId: string) => post<{ ok: boolean }>(`/friends/${userId}/nudge`),

  createSnap: (b: {
    kind: T.SnapKind;
    image?: string;
    imageUrl?: string | null;
    caption: string;
    mealId?: string;
    stats?: Record<string, string | number | string[]>;
    toFeed: boolean;
    toStory: boolean;
  }) => post<{ snap: T.Snap }>("/snaps", { ...b, imageUrl: b.imageUrl ?? undefined }),
  feed: (before?: string) => get<{ snaps: T.Snap[]; nextBefore: string | null }>(`/feed${before ? `?before=${encodeURIComponent(before)}` : ""}`),
  stories: () => get<{ stories: T.StoryGroup[] }>("/stories"),
  viewSnap: (id: string) => post<{ ok: boolean }>(`/snaps/${id}/view`),
  viewers: (id: string) => get<{ viewers: Array<T.PublicUser & { viewedAt: string }> }>(`/snaps/${id}/viewers`),
  react: (id: string, emoji: string) => put<{ snap: T.Snap }>(`/snaps/${id}/reaction`, { emoji }),
  unreact: (id: string) => del<{ snap: T.Snap }>(`/snaps/${id}/reaction`),
  comments: (id: string) => get<{ comments: T.Comment[] }>(`/snaps/${id}/comments`),
  addComment: (id: string, text: string) => post<{ comment: T.Comment }>(`/snaps/${id}/comments`, { text }),
  deleteComment: (id: string) => del<void>(`/comments/${id}`),
  deleteSnap: (id: string) => del<void>(`/snaps/${id}`),

  leaderboard: () => get<{ board: T.LeaderRow[]; weekStart: string; weekEnd: string }>("/leaderboard"),
  notifications: () => get<{ notifications: T.Notification[]; unread: number }>("/notifications"),
  readNotifications: () => post<{ ok: boolean }>("/notifications/read"),
  streak: () => get<T.StreakCalendar>("/streak"),
  game: () => get<T.Game>("/game"),
  buyFreeze: () => post<T.Game>("/game/freeze"),
  week: () => get<T.WeekInsights>("/insights/week")
};
