export type TabKey = "snap" | "fitness" | "today" | "feed" | "friends";

export type NutritionTotals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
};

export type FoodItem = {
  name: string;
  estimatedQuantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  vitamins: string[];
};

export type FoodAnalysis = {
  title: string;
  confidence: number;
  items: FoodItem[];
  totals: NutritionTotals;
  micronutrients: string[];
  notes: string[];
};

export type FoodLog = {
  id: string;
  imageUri: string;
  note?: string;
  createdAt: string;
  analysis: FoodAnalysis;
  shared: boolean;
};

export type ActivityCategory = "walk" | "run" | "cycle" | "hiit" | "strength" | "yoga" | "stretch";

export type ActivityLog = {
  id: string;
  type: "steps" | "workout" | "routine";
  title: string;
  category: ActivityCategory;
  durationMinutes: number;
  caloriesBurned: number;
  steps?: number;
  createdAt: string;
  shared: boolean;
};

export type WorkoutRoutine = {
  id: string;
  title: string;
  subtitle: string;
  durationMinutes: number;
  estimatedCalories: number;
  intensity: "Low" | "Medium" | "High";
  icon: string;
  exercises: Array<{ name: string; repsOrTime: string }>;
};

export type FriendChallenge = {
  id: string;
  title: string;
  description: string;
  targetType: "steps" | "workouts" | "protein_streak";
  targetGoal: number;
  daysLeft: number;
  participants: Array<{ name: string; avatar: string; progress: number }>;
};

export type SharedSnap = {
  id: string;
  postType?: "food" | "fitness";
  authorName: string;
  authorInitials: string;
  imageUri: string;
  caption: string;
  protein?: number;
  carbs?: number;
  vitamin?: string;
  steps?: number;
  workoutType?: string;
  durationMinutes?: number;
  caloriesBurned?: number;
  streakLabel: string;
  reactions: number;
  reactionCounts?: {
    fire?: number;
    muscle?: number;
    highFive?: number;
    kudos?: number;
  };
  createdLabel: string;
};

export type Friend = {
  id: string;
  name: string;
  username: string;
  initials: string;
  proteinStreak: number;
  stepsToday: number;
  activeMinutes: number;
  dailyScore: number;
  duoStreak?: number;
  rescueNeeded?: boolean;
};

export type UserProfile = {
  uid: string;
  email: string | null;
  displayName: string;
  username: string;
  createdAt: string;
  isAnonymous: boolean;
  dailyStepGoal?: number;
  fitnessStreak?: number;
};
