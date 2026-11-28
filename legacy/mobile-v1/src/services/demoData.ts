import { ActivityLog, FoodAnalysis, FoodLog, Friend, FriendChallenge, SharedSnap } from "../types";

export const demoFriends: Friend[] = [
  { id: "1", name: "Aarav Mehta", username: "@aaravfuels", initials: "AM", proteinStreak: 5, stepsToday: 10420, activeMinutes: 45, dailyScore: 88, duoStreak: 12, rescueNeeded: false },
  { id: "2", name: "Kiara Shah", username: "@kiarayum", initials: "KS", proteinStreak: 3, stepsToday: 8350, activeMinutes: 30, dailyScore: 82, duoStreak: 7, rescueNeeded: false },
  { id: "3", name: "Dev Rao", username: "@devplates", initials: "DR", proteinStreak: 7, stepsToday: 12100, activeMinutes: 60, dailyScore: 94, duoStreak: 18, rescueNeeded: false },
  { id: "4", name: "Naina Kapoor", username: "@nainasnaps", initials: "NK", proteinStreak: 2, stepsToday: 3200, activeMinutes: 15, dailyScore: 65, duoStreak: 4, rescueNeeded: true }
];

export const demoChallenges: FriendChallenge[] = [
  {
    id: "c-1",
    title: "10k Steps Weekend Clash",
    description: "Hit 10,000 steps 2 days in a row with your squad!",
    targetType: "steps",
    targetGoal: 10000,
    daysLeft: 2,
    participants: [
      { name: "Dev Rao", avatar: "DR", progress: 12100 },
      { name: "Aarav Mehta", avatar: "AM", progress: 10420 },
      { name: "You", avatar: "YU", progress: 8450 }
    ]
  },
  {
    id: "c-2",
    title: "5-Day Move & Fuel Combo",
    description: "Log 30+ active mins AND 30g+ protein daily for 5 days.",
    targetType: "workouts",
    targetGoal: 5,
    daysLeft: 4,
    participants: [
      { name: "Kiara Shah", avatar: "KS", progress: 3 },
      { name: "Dev Rao", avatar: "DR", progress: 4 },
      { name: "You", avatar: "YU", progress: 2 }
    ]
  }
];

export const demoActivities: ActivityLog[] = [
  {
    id: "act-1",
    type: "steps",
    title: "Morning Neighborhood Walk",
    category: "walk",
    durationMinutes: 35,
    caloriesBurned: 140,
    steps: 4200,
    createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    shared: true
  },
  {
    id: "act-2",
    type: "workout",
    title: "Evening Interval Run",
    category: "run",
    durationMinutes: 25,
    caloriesBurned: 245,
    steps: 3800,
    createdAt: new Date(Date.now() - 3600000 * 18).toISOString(),
    shared: false
  }
];

export const demoSnaps: SharedSnap[] = [
  {
    id: "demo-activity-1",
    postType: "fitness",
    authorName: "Dev Rao",
    authorInitials: "DR",
    imageUri: "https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?w=900",
    caption: "12,100 steps completed! Weekend clash progress ++",
    steps: 12100,
    workoutType: "Outdoor Run & Walk",
    durationMinutes: 50,
    caloriesBurned: 410,
    streakLabel: "12k Step Master 🔥",
    reactions: 14,
    reactionCounts: { fire: 6, muscle: 5, highFive: 3, kudos: 0 },
    createdLabel: "25 min ago"
  },
  {
    id: "demo-1",
    postType: "food",
    authorName: "Kiara Shah",
    authorInitials: "KS",
    imageUri: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=900",
    caption: "Lunch logged. Vitamin streak saved.",
    protein: 24,
    carbs: 48,
    vitamin: "Vitamin C",
    streakLabel: "3 day vitamin streak",
    reactions: 6,
    reactionCounts: { fire: 2, muscle: 1, highFive: 3, kudos: 0 },
    createdLabel: "1 hr ago"
  },
  {
    id: "demo-2",
    postType: "food",
    authorName: "Aarav Mehta",
    authorInitials: "AM",
    imageUri: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=900",
    caption: "Protein target almost there.",
    protein: 36,
    carbs: 32,
    vitamin: "Iron",
    streakLabel: "5 day protein streak",
    reactions: 9,
    reactionCounts: { fire: 4, muscle: 3, highFive: 2, kudos: 0 },
    createdLabel: "2 hrs ago"
  }
];

const proteinBowlAnalysis: FoodAnalysis = {
  title: "Power bowl estimate",
  confidence: 82,
  items: [
    {
      name: "Rice bowl",
      estimatedQuantity: "1 medium bowl",
      calories: 360,
      protein: 12,
      carbs: 58,
      fat: 8,
      vitamins: ["B1", "Manganese"]
    },
    {
      name: "Paneer and vegetables",
      estimatedQuantity: "1 serving",
      calories: 310,
      protein: 28,
      carbs: 16,
      fat: 15,
      vitamins: ["Vitamin A", "Calcium"]
    }
  ],
  totals: {
    calories: 670,
    protein: 40,
    carbs: 74,
    fat: 23,
    fiber: 9
  },
  micronutrients: ["Vitamin A", "Calcium", "B1", "Manganese"],
  notes: ["Estimate based on visible bowl size.", "Confirm paneer quantity for tighter protein accuracy."]
};

const breakfastAnalysis: FoodAnalysis = {
  title: "Bright breakfast estimate",
  confidence: 75,
  items: [
    {
      name: "Fruit yogurt bowl",
      estimatedQuantity: "1 bowl",
      calories: 280,
      protein: 16,
      carbs: 42,
      fat: 7,
      vitamins: ["Vitamin C", "Calcium"]
    },
    {
      name: "Granola topping",
      estimatedQuantity: "small handful",
      calories: 130,
      protein: 4,
      carbs: 22,
      fat: 4,
      vitamins: ["Iron", "Magnesium"]
    }
  ],
  totals: {
    calories: 410,
    protein: 20,
    carbs: 64,
    fat: 11,
    fiber: 7
  },
  micronutrients: ["Vitamin C", "Calcium", "Iron", "Magnesium"],
  notes: ["Looks balanced for a morning meal.", "Granola serving can change calories quickly."]
};

export const demoFoodLogs: FoodLog[] = [
  {
    id: "log-demo-1",
    imageUri: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=900",
    note: "Lunch bowl",
    createdAt: new Date().toISOString(),
    analysis: proteinBowlAnalysis,
    shared: false
  },
  {
    id: "log-demo-2",
    imageUri: "https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=900",
    note: "Breakfast",
    createdAt: new Date().toISOString(),
    analysis: breakfastAnalysis,
    shared: true
  }
];

export function createSharedSnap(log: FoodLog): SharedSnap {
  return {
    id: `shared-${log.id}`,
    postType: "food",
    authorName: "You",
    authorInitials: "YU",
    imageUri: log.imageUri,
    caption: log.analysis.title,
    protein: Math.round(log.analysis.totals.protein),
    carbs: Math.round(log.analysis.totals.carbs),
    vitamin: log.analysis.micronutrients[0] ?? "Vitamins",
    streakLabel: "Fresh streak boost",
    reactions: 0,
    reactionCounts: { fire: 0, muscle: 0, highFive: 0, kudos: 0 },
    createdLabel: "Just now"
  };
}

export function createSharedActivitySnap(activity: ActivityLog): SharedSnap {
  const categoryImages: Record<string, string> = {
    walk: "https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?w=900",
    run: "https://images.unsplash.com/photo-1530549387789-4c1017266635?w=900",
    cycle: "https://images.unsplash.com/photo-1517649763962-0c623266010b?w=900",
    hiit: "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=900",
    strength: "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=900",
    yoga: "https://images.unsplash.com/photo-1545205597-3d9d02c29597?w=900",
    stretch: "https://images.unsplash.com/photo-1518611012118-696072aa579a?w=900"
  };

  return {
    id: `shared-act-${activity.id}`,
    postType: "fitness",
    authorName: "You",
    authorInitials: "YU",
    imageUri: categoryImages[activity.category] || categoryImages.walk,
    caption: `${activity.title} (${activity.durationMinutes} mins)`,
    workoutType: activity.category.toUpperCase(),
    durationMinutes: activity.durationMinutes,
    caloriesBurned: activity.caloriesBurned,
    steps: activity.steps,
    streakLabel: `${activity.caloriesBurned} kcal Burn 🔥`,
    reactions: 0,
    reactionCounts: { fire: 0, muscle: 0, highFive: 0, kudos: 0 },
    createdLabel: "Just now"
  };
}

export function createCustomChallenge(
  title: string,
  description: string,
  targetType: "steps" | "workouts" | "protein_streak",
  targetGoal: number,
  daysLeft: number
): FriendChallenge {
  return {
    id: `challenge-${Date.now()}`,
    title,
    description,
    targetType,
    targetGoal,
    daysLeft,
    participants: [
      { name: "You", avatar: "YU", progress: 0 },
      { name: "Dev Rao", avatar: "DR", progress: 0 },
      { name: "Aarav Mehta", avatar: "AM", progress: 0 }
    ]
  };
}
