export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export type Totals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
};

export type Goals = { calories: number; protein: number; carbs: number; fat: number; waterMl: number; steps: number };

export type PublicUser = {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarUrl: string | null;
  bio: string;
};

export type Profile = {
  sex: "female" | "male";
  birthYear: number;
  heightCm: number;
  weightKg: number;
  goalWeightKg: number;
  activityLevel: "light" | "moderate" | "active" | "very_active";
  goal: "lose" | "maintain" | "gain";
  diet: "classic" | "pescatarian" | "vegetarian" | "vegan";
  weeklyRateKg: number;
  streakGoal: number;
};

export type NotificationPrefs = { social: boolean; nudges: boolean; streaks: boolean; reminders: boolean };

export type Me = PublicUser & {
  email: string;
  onboarded: boolean;
  createdAt: string;
  profile: Partial<Profile>;
  goals: Goals;
  timezone: string | null;
  notifications: NotificationPrefs;
};

export type Nutrients = Omit<Totals, never>;

export type Product = {
  code: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  quantity: string | null;
  servingLabel: string | null;
  servingGrams: number | null;
  per100g: Nutrients;
  perServing: Nutrients | null;
  nutriScore: "a" | "b" | "c" | "d" | "e" | null;
  novaGroup: 1 | 2 | 3 | 4 | null;
  source: "openfoodfacts";
};

export type BarcodeResult = { product: Product; healthScore: number; insights: string[] };

export type Plan = {
  bmr: number;
  tdee: number;
  calorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  waterGoalMl: number;
  stepGoal: number;
  weeksToGoal: number | null;
  targetDay: string | null;
  bmi: number;
};

export type Streak = { current: number; longest: number; activeToday: boolean; atRisk: boolean };

export type FoodItem = {
  name: string;
  portion: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
};

export type Analysis = {
  isFood: boolean;
  title: string;
  mealTypeGuess: MealType;
  confidence: number;
  items: FoodItem[];
  totals: Totals;
  micronutrients: string[];
  healthScore: number;
  tags: string[];
  insights: string[];
  swaps: string[];
};

export type Meal = {
  id: string;
  day: string;
  time: string;
  mealType: MealType;
  title: string;
  imageUrl: string | null;
  totals: Totals;
  healthScore: number | null;
  items: FoodItem[];
  insights: string[];
  tags: string[];
  micronutrients: string[];
  source: string;
  createdAt: string;
};

export type Activity = { id: string; kind: string; title: string; minutes: number; calories: number; steps: number };

export type Diary = {
  day: string;
  goals: Goals;
  totals: Totals;
  burned: number;
  steps: number;
  remaining: number;
  waterMl: number;
  meals: Meal[];
  activities: Activity[];
  streak: Streak;
};

export type Food = {
  id: string;
  name: string;
  serving: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodiumMg: number;
  micros: string[];
};

export type SnapKind = "meal" | "workout" | "progress" | "moment";

export type Snap = {
  id: string;
  kind: SnapKind;
  imageUrl: string | null;
  caption: string;
  stats: Record<string, any>;
  mealId: string | null;
  inFeed: boolean;
  inStory: boolean;
  expiresAt: string | null;
  day: string;
  createdAt: string;
  author: PublicUser & { streak: number };
  reactions: Record<string, number>;
  myReaction: string | null;
  commentCount: number;
  viewed: boolean;
  isMine: boolean;
};

export type StoryGroup = { user: PublicUser & { streak: number }; isMine: boolean; hasUnseen: boolean; latestAt: string; snaps: Snap[] };

export type DuoStreak = Streak & { meToday: boolean; themToday: boolean };
export type Friend = PublicUser & { streak: Streak; duo: DuoStreak };

export type FriendRequest = { id: string; user: PublicUser; createdAt: string };
export type SearchUser = PublicUser & { relation: "none" | "friends" | "requested" | "incoming"; requestId: string | null };

export type Comment = { id: string; text: string; createdAt: string; author: PublicUser; isMine: boolean };

export type Notification = {
  id: string;
  type: string;
  body: string;
  snapId: string | null;
  read: boolean;
  createdAt: string;
  actor: PublicUser | null;
};

export type LeaderRow = {
  rank: number;
  user: PublicUser;
  isMe: boolean;
  streak: number;
  longest: number;
  meals: number;
  snaps: number;
  activeMinutes: number;
  points: number;
};

export type WeekInsights = {
  start: string;
  end: string;
  goals: { calories: number; protein: number; waterMl: number };
  days: Array<{ day: string; calories: number; protein: number; carbs: number; fat: number; fiber: number; meals: number; burned: number; waterMl: number; avgHealthScore: number | null }>;
  summary: {
    loggedDays: number;
    avgCalories: number;
    avgProtein: number;
    avgFiber: number;
    onTargetDays: number;
    proteinHitDays: number;
    waterHitDays: number;
    avgHealthScore: number | null;
    totalBurned: number;
  };
  topFoods: Array<{ name: string; count: number }>;
  /** `icon` is an Ionicons name, e.g. "leaf-outline". */
  insights: Array<{ icon: string; text: string; tone: "good" | "tip" | "info" }>;
};

export type StreakCalendar = { streak: Streak; goal: number; calendar: Array<{ day: string; active: boolean; frozen: boolean }>; totalActiveDays: number };

/** What the server says someone just earned. Arrives alongside a saved meal, glass of water and so on. */
export type Rewards = {
  xp: number;
  items: Array<{ label: string; xp: number }>;
  level: number | null;
  badges: Array<{ id: string; name: string }>;
  milestone: { days: number; tier: string | null } | null;
  freezeEarned: boolean;
};

export type Game = {
  xp: { total: number; level: number; levelFloor: number; nextLevelAt: number; balance: number; week: number; today: number };
  streak: Streak & {
    tier: string | null;
    tierIndex: number;
    nextTier: { at: number; name: string } | null;
    freezes: number;
    maxFreezes: number;
    freezeCost: number;
  };
  goals: { day: string; perfect: boolean; items: Array<{ id: "meals" | "water" | "move"; label: string; detail: string; progress: number; done: boolean; xp: number }> };
  badges: Array<{ id: string; name: string; description: string; icon: string; target: number; value: number; earned: boolean; earnedAt: string | null }>;
  freezeHistory: Array<{ day: string; createdAt: string }>;
  tiers: Array<{ at: number; name: string }>;
};

export type UserPage = {
  user: PublicUser;
  relation: "self" | "friends" | "none" | "requested" | "incoming";
  requestId: string | null;
  streak: Streak;
  duo: DuoStreak | null;
  friendCount: number;
  snaps: Snap[];
};
