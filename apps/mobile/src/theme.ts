import type { Ionicons } from "@expo/vector-icons";

/**
 * Yumlly design tokens: monochrome, quiet and formal.
 * One accent (ink), greys for data, a single functional red for "over / error".
 */
export const colors = {
  bg: "#FFFFFF",
  surface: "#F5F5F6",
  surface2: "#EDEDEF",
  card: "#FFFFFF",
  ink: "#0B0B0C",
  ink2: "#3A3A3F",
  muted: "#86868B",
  faint: "#C7C7CC",
  line: "#E6E6E8",
  white: "#FFFFFF",
  black: "#000000",
  danger: "#B42318",
  dangerSoft: "#FBEAE8",
  overlay: "rgba(0,0,0,0.42)"
};

/** Greys used to tell data series apart without colour. */
export const series = {
  protein: "#0B0B0C",
  carbs: "#6E6E73",
  fat: "#AEAEB2",
  fiber: "#3A3A3F"
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 };

export const font = {
  display: { fontSize: 34, fontWeight: "700" as const, letterSpacing: -1, color: colors.ink },
  h1: { fontSize: 28, fontWeight: "700" as const, letterSpacing: -0.6, color: colors.ink },
  h2: { fontSize: 20, fontWeight: "600" as const, letterSpacing: -0.3, color: colors.ink },
  h3: { fontSize: 16, fontWeight: "600" as const, letterSpacing: -0.1, color: colors.ink },
  body: { fontSize: 15, fontWeight: "400" as const, lineHeight: 21, color: colors.ink2 },
  small: { fontSize: 13, fontWeight: "400" as const, color: colors.muted },
  label: { fontSize: 11, fontWeight: "600" as const, letterSpacing: 0.8, color: colors.muted, textTransform: "uppercase" as const },
  number: { fontWeight: "600" as const, letterSpacing: -0.5, color: colors.ink, fontVariant: ["tabular-nums" as const] }
};

export const motion = { fast: 160, base: 220, slow: 320 };

type IconName = keyof typeof Ionicons.glyphMap;

export const MEAL_META: Record<string, { label: string; icon: IconName }> = {
  breakfast: { label: "Breakfast", icon: "sunny-outline" },
  lunch: { label: "Lunch", icon: "partly-sunny-outline" },
  dinner: { label: "Dinner", icon: "moon-outline" },
  snack: { label: "Snacks", icon: "cafe-outline" }
};

/** Reactions are stored server-side by key; the app always renders them as line icons. */
export const REACTIONS: Array<{ key: string; label: string; icon: IconName; active: IconName }> = [
  { key: "🔥", label: "Fire", icon: "flame-outline", active: "flame" },
  { key: "💪", label: "Strong", icon: "barbell-outline", active: "barbell" },
  { key: "😋", label: "Tasty", icon: "restaurant-outline", active: "restaurant" },
  { key: "👏", label: "Applause", icon: "thumbs-up-outline", active: "thumbs-up" },
  { key: "😍", label: "Love", icon: "heart-outline", active: "heart" },
  { key: "🥗", label: "Healthy", icon: "leaf-outline", active: "leaf" }
];
export const reactionFor = (key: string | null | undefined) => REACTIONS.find((r) => r.key === key);

export const SNAP_KIND: Record<string, { label: string; icon: IconName }> = {
  meal: { label: "Meal", icon: "restaurant-outline" },
  workout: { label: "Workout", icon: "barbell-outline" },
  progress: { label: "Progress", icon: "trending-up-outline" },
  moment: { label: "Moment", icon: "chatbubble-outline" }
};
