import { ActivityCategory, ActivityLog, WorkoutRoutine } from "../types";

export const MET_VALUES: Record<ActivityCategory, number> = {
  walk: 3.5,
  run: 9.8,
  cycle: 7.5,
  hiit: 8.0,
  strength: 5.0,
  yoga: 3.0,
  stretch: 2.5
};

export function estimateCaloriesBurned(
  category: ActivityCategory,
  durationMinutes: number,
  weightKg: number = 70
): number {
  const met = MET_VALUES[category] ?? 4.0;
  // Formula: (MET * 3.5 * weightKg / 200) * durationMinutes
  const calories = Math.round(((met * 3.5 * weightKg) / 200) * durationMinutes);
  return Math.max(calories, 15);
}

export function estimateStepCalories(steps: number, weightKg: number = 70): number {
  // Approx 0.04 kcal per step for average adult
  return Math.round(steps * 0.04 * (weightKg / 70));
}

export function calculateDistanceKm(steps: number): string {
  // Average stride length approx 0.762 meters
  const km = (steps * 0.000762).toFixed(2);
  return km;
}

export const presetRoutines: WorkoutRoutine[] = [
  {
    id: "r-1",
    title: "10-Min Fat Burn HIIT",
    subtitle: "High intensity quick cardio blast",
    durationMinutes: 10,
    estimatedCalories: 95,
    intensity: "High",
    icon: "flame",
    exercises: [
      { name: "Jumping Jacks", repsOrTime: "45 sec" },
      { name: "High Knees", repsOrTime: "45 sec" },
      { name: "Bodyweight Squats", repsOrTime: "45 sec" },
      { name: "Mountain Climbers", repsOrTime: "45 sec" },
      { name: "Plank Hold", repsOrTime: "60 sec" }
    ]
  },
  {
    id: "r-2",
    title: "5-Min Post-Meal Walk",
    subtitle: "Aids digestion and lowers glucose spikes",
    durationMinutes: 5,
    estimatedCalories: 25,
    intensity: "Low",
    icon: "walk",
    exercises: [
      { name: "Brisk Pace Walk", repsOrTime: "3 min" },
      { name: "Light Arm Swings & Stretches", repsOrTime: "2 min" }
    ]
  },
  {
    id: "r-3",
    title: "15-Min Core & Abs Sculpt",
    subtitle: "Strengthen abs and stabilize lower back",
    durationMinutes: 15,
    estimatedCalories: 110,
    intensity: "Medium",
    icon: "fitness",
    exercises: [
      { name: "Crunches", repsOrTime: "20 reps" },
      { name: "Bicycle Crunches", repsOrTime: "30 reps" },
      { name: "Leg Raises", repsOrTime: "15 reps" },
      { name: "Russian Twists", repsOrTime: "30 reps" },
      { name: "Forearm Plank", repsOrTime: "60 sec" }
    ]
  },
  {
    id: "r-4",
    title: "7-Min Desk Stretch Routine",
    subtitle: "Relieve neck, shoulder, and posture tension",
    durationMinutes: 7,
    estimatedCalories: 20,
    intensity: "Low",
    icon: "leaf",
    exercises: [
      { name: "Neck Rolls & Side Stretches", repsOrTime: "60 sec" },
      { name: "Shoulder Blade Squeezes", repsOrTime: "60 sec" },
      { name: "Seated Torso Twists", repsOrTime: "60 sec" },
      { name: "Standing Hamstring Stretch", repsOrTime: "90 sec" },
      { name: "Deep Diaphragmatic Breathing", repsOrTime: "60 sec" }
    ]
  }
];
