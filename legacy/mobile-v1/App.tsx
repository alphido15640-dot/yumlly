import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { analyzeFoodSnap } from "./src/services/analysis";
import {
  createCustomChallenge,
  createSharedActivitySnap,
  createSharedSnap,
  demoActivities,
  demoChallenges,
  demoFoodLogs,
  demoFriends,
  demoSnaps
} from "./src/services/demoData";
import {
  calculateDistanceKm,
  estimateCaloriesBurned,
  estimateStepCalories,
  presetRoutines
} from "./src/services/fitness";
import {
  ActivityCategory,
  ActivityLog,
  FoodAnalysis,
  FoodLog,
  Friend,
  FriendChallenge,
  SharedSnap,
  TabKey,
  UserProfile,
  WorkoutRoutine
} from "./src/types";
import {
  fetchUserProfile,
  signInAsGuest,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
  subscribeToAuthState
} from "./src/services/auth";

const colors = {
  yellow: "#FFFC00",
  teal: "#00A7A5",
  ink: "#111827",
  muted: "#68707D",
  surface: "#FFFFFF",
  canvas: "#F7F9FB",
  line: "#DDE4EA",
  coral: "#FF6B4A",
  mint: "#E7FAF7",
  charcoal: "#202124",
  purple: "#8B5CF6",
  green: "#10B981"
};

const tabs: Array<{ key: TabKey; icon: keyof typeof Ionicons.glyphMap; label: string }> = [
  { key: "snap", icon: "camera", label: "Snap" },
  { key: "fitness", icon: "walk", label: "Fitness" },
  { key: "today", icon: "analytics", label: "Today" },
  { key: "feed", icon: "people", label: "Feed" },
  { key: "friends", icon: "trophy", label: "Squad" }
];

const dailyGoals = {
  calories: 2100,
  protein: 100,
  carbs: 250,
  fat: 70
};

export default function App() {
  const [hasEntered, setHasEntered] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("snap");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  // App Core State & Goal Engine
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [stepCount, setStepCount] = useState<number>(8450);
  const [stepGoal, setStepGoal] = useState<number>(10000);
  const [calorieGoal, setCalorieGoal] = useState<number>(2000);
  const [proteinGoal, setProteinGoal] = useState<number>(110);
  const [waterGoal, setWaterGoal] = useState<number>(2500);
  const [waterIntake, setWaterIntake] = useState<number>(1750);

  const [activities, setActivities] = useState<ActivityLog[]>(demoActivities);
  const [challenges, setChallenges] = useState<FriendChallenge[]>(demoChallenges);
  const [logs, setLogs] = useState<FoodLog[]>(demoFoodLogs);
  const [feed, setFeed] = useState<SharedSnap[]>(demoSnaps);
  const [friends, setFriends] = useState<Friend[]>(demoFriends);
  const [reviewLog, setReviewLog] = useState<FoodLog | null>(null);

  // Modals & Active Workout State
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [workoutModalVisible, setWorkoutModalVisible] = useState(false);
  const [stepGoalModalVisible, setStepGoalModalVisible] = useState(false);
  const [customChallengeModalVisible, setCustomChallengeModalVisible] = useState(false);
  const [goalSetupModalVisible, setGoalSetupModalVisible] = useState(false);
  
  const [activeRoutine, setActiveRoutine] = useState<WorkoutRoutine | null>(null);
  const [routineTimer, setRoutineTimer] = useState<number>(0);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [completedExercises, setCompletedExercises] = useState<Record<string, boolean>>({});

  // Auth State Listener
  useEffect(() => {
    const unsubscribe = subscribeToAuthState(async (user) => {
      if (user) {
        const profile = await fetchUserProfile(user.uid);
        setUserProfile(profile || {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || "Yumlly User",
          username: (user.displayName || "user").toLowerCase().replace(/\s+/g, "_"),
          createdAt: new Date().toISOString(),
          isAnonymous: user.isAnonymous
        });
      } else {
        setUserProfile(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Routine Timer Effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isTimerRunning && activeRoutine) {
      interval = setInterval(() => {
        setRoutineTimer((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, activeRoutine]);

  // Combined Calculations
  const todayTotals = useMemo(() => {
    return logs.reduce(
      (total, log) => ({
        calories: total.calories + log.analysis.totals.calories,
        protein: total.protein + log.analysis.totals.protein,
        carbs: total.carbs + log.analysis.totals.carbs,
        fat: total.fat + log.analysis.totals.fat
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [logs]);

  const activeWorkoutBurn = useMemo(() => {
    return activities.reduce((sum, act) => sum + act.caloriesBurned, 0);
  }, [activities]);

  const stepBurn = useMemo(() => estimateStepCalories(stepCount), [stepCount]);
  const totalBurnedCalories = useMemo(() => activeWorkoutBurn + stepBurn, [activeWorkoutBurn, stepBurn]);
  const netCalories = useMemo(() => todayTotals.calories - totalBurnedCalories, [todayTotals.calories, totalBurnedCalories]);

  const totalActiveMinutes = useMemo(() => {
    const workoutMins = activities.reduce((sum, act) => sum + act.durationMinutes, 0);
    const stepMins = Math.round(stepCount / 100);
    return workoutMins + stepMins;
  }, [activities, stepCount]);

  const dailyScore = useMemo(() => {
    const proteinScore = Math.min(todayTotals.protein / proteinGoal, 1) * 30;
    const stepScore = Math.min(stepCount / stepGoal, 1) * 30;
    const waterScore = Math.min(waterIntake / waterGoal, 1) * 15;
    const activeMinScore = Math.min(totalActiveMinutes / 30, 1) * 15;
    const varietyScore = uniqueMicros(logs).length >= 4 ? 10 : uniqueMicros(logs).length * 2.5;
    return Math.round(proteinScore + stepScore + waterScore + activeMinScore + varietyScore);
  }, [logs, todayTotals.protein, proteinGoal, stepCount, stepGoal, waterIntake, waterGoal, totalActiveMinutes]);

  const pickImage = async (source: "camera" | "library") => {
    const permission =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert("Permission needed", "Yumlly needs photo access to analyze your meals.");
      return;
    }

    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 0.82 })
        : await ImagePicker.launchImageLibraryAsync({
            allowsEditing: true,
            quality: 0.82,
            mediaTypes: ImagePicker.MediaTypeOptions.Images
          });

    if (!result.canceled) {
      setSelectedImage(result.assets[0].uri);
    }
  };

  const analyze = async () => {
    if (!selectedImage) {
      Alert.alert("Add a food photo", "Take or choose a food snap first.");
      return;
    }

    setIsAnalyzing(true);
    try {
      const analysis = await analyzeFoodSnap({ imageUri: selectedImage, note });
      const log: FoodLog = {
        id: Date.now().toString(),
        imageUri: selectedImage,
        note,
        createdAt: new Date().toISOString(),
        analysis,
        shared: false
      };

      setLogs((current) => [log, ...current]);
      setReviewLog(log);
      setSelectedImage(null);
      setNote("");
    } catch (error) {
      Alert.alert("Analysis failed", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const shareLog = (log: FoodLog) => {
    if (log.shared) return;
    setFeed((current) => [createSharedSnap(log), ...current]);
    setLogs((current) => current.map((item) => (item.id === log.id ? { ...item, shared: true } : item)));
    setReviewLog((current) => (current?.id === log.id ? { ...current, shared: true } : current));
  };

  const shareActivity = (activity: ActivityLog) => {
    if (activity.shared) return;
    setFeed((current) => [createSharedActivitySnap(activity), ...current]);
    setActivities((current) => current.map((item) => (item.id === activity.id ? { ...item, shared: true } : item)));
    Alert.alert("Activity Shared!", "Your workout is now live on the friend feed.");
  };

  const handleAddCustomWorkout = (title: string, category: ActivityCategory, duration: number) => {
    const calories = estimateCaloriesBurned(category, duration);
    const newActivity: ActivityLog = {
      id: `workout-${Date.now()}`,
      type: "workout",
      title,
      category,
      durationMinutes: duration,
      caloriesBurned: calories,
      createdAt: new Date().toISOString(),
      shared: false
    };
    setActivities((prev) => [newActivity, ...prev]);
    setWorkoutModalVisible(false);
    Alert.alert("Workout Logged! 💪", `Added ${duration} mins of ${title} (${calories} kcal burned).`);
  };

  const startRoutine = (routine: WorkoutRoutine) => {
    setActiveRoutine(routine);
    setRoutineTimer(0);
    setIsTimerRunning(true);
    setCompletedExercises({});
  };

  const finishRoutine = () => {
    if (!activeRoutine) return;
    const durationMins = Math.max(Math.round(routineTimer / 60), 1);
    const newActivity: ActivityLog = {
      id: `routine-${Date.now()}`,
      type: "routine",
      title: activeRoutine.title,
      category: "hiit",
      durationMinutes: durationMins,
      caloriesBurned: activeRoutine.estimatedCalories,
      createdAt: new Date().toISOString(),
      shared: false
    };
    setActivities((prev) => [newActivity, ...prev]);
    setActiveRoutine(null);
    setIsTimerRunning(false);
    Alert.alert("Routine Completed! 🔥", `Awesome job! Logged ${activeRoutine.title}.`);
  };

  const handleReactToPost = (postId: string, reactionType: "fire" | "muscle" | "highFive" | "kudos") => {
    setFeed((current) =>
      current.map((post) => {
        if (post.id === postId) {
          const prevCounts = post.reactionCounts || { fire: 0, muscle: 0, highFive: 0, kudos: 0 };
          return {
            ...post,
            reactions: post.reactions + 1,
            reactionCounts: {
              ...prevCounts,
              [reactionType]: (prevCounts[reactionType] || 0) + 1
            }
          };
        }
        return post;
      })
    );
  };

  const handleCreateChallenge = (title: string, desc: string, targetType: "steps" | "workouts" | "protein_streak", goal: number, days: number) => {
    const newChallenge = createCustomChallenge(title, desc, targetType, goal, days);
    setChallenges((prev) => [newChallenge, ...prev]);
    setCustomChallengeModalVisible(false);
    Alert.alert("Challenge Launched! 🏆", `Created "${title}". Friends can now compete!`);
  };

  const handleShareFitnessSnap = (caption: string) => {
    const newSnap: SharedSnap = {
      id: `fit_snap_${Date.now()}`,
      authorName: userProfile?.displayName || "Chef Yumlly",
      authorInitials: userProfile?.displayName ? userProfile.displayName[0].toUpperCase() : "YU",
      imageUri: selectedImage || "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=900",
      caption: caption || "Hit today's gym session & steps! 💪🔥",
      postType: "fitness",
      steps: stepCount,
      caloriesBurned: estimateStepCalories(stepCount) + 200,
      streakLabel: "Fitness Snap 👟",
      reactions: 0,
      createdLabel: "Just now",
      reactionCounts: { fire: 1, muscle: 1, highFive: 0, kudos: 0 }
    };
    setFeed((prev) => [newSnap, ...prev]);
    setSelectedImage(null);
    Alert.alert("Posted to Feed! 🎉", "Your fitness snap has been shared to the friend feed.");
    setActiveTab("feed");
  };

  if (!hasEntered) {
    return (
      <SafeAreaProvider>
        <WelcomeScreen onEnter={() => setHasEntered(true)} />
      </SafeAreaProvider>
    );
  }

  const screenTitle = reviewLog ? "Meal review" : getScreenTitle(activeTab);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.shell}>
        <StatusBar style="dark" />
        <AppHeader
          title={screenTitle}
          dailyScore={dailyScore}
          userProfile={userProfile}
          onOpenAuth={() => setAuthModalVisible(true)}
        />

        {reviewLog ? (
          <AnalysisReviewScreen
            log={reviewLog}
            onDone={() => {
              setReviewLog(null);
              setActiveTab("today");
            }}
            onEdit={() => Alert.alert("Edit portions", "You can adjust portion sizes before saving.")}
            onShare={() => shareLog(reviewLog)}
          />
        ) : (
          <>
            {activeTab === "snap" && (
              <CameraScreen
                imageUri={selectedImage}
                note={note}
                isAnalyzing={isAnalyzing}
                onChangeNote={setNote}
                onPickCamera={() => pickImage("camera")}
                onPickLibrary={() => pickImage("library")}
                onAnalyze={analyze}
                onShareFitnessSnap={handleShareFitnessSnap}
              />
            )}
            {activeTab === "fitness" && (
              <FitnessScreen
                stepCount={stepCount}
                stepGoal={stepGoal}
                activities={activities}
                onAddSteps={(inc) => setStepCount((prev) => prev + inc)}
                onChangeStepGoal={() => setStepGoalModalVisible(true)}
                onOpenWorkoutModal={() => setWorkoutModalVisible(true)}
                onStartRoutine={startRoutine}
                onShareActivity={shareActivity}
              />
            )}
            {activeTab === "today" && (
              <TodayScreen
                logs={logs}
                activities={activities}
                stepCount={stepCount}
                stepGoal={stepGoal}
                consumedCalories={todayTotals.calories}
                burnedCalories={totalBurnedCalories}
                netCalories={netCalories}
                totals={todayTotals}
                dailyScore={dailyScore}
                waterIntake={waterIntake}
                waterGoal={waterGoal}
                onAddWater={(inc) => setWaterIntake((prev) => Math.max(0, prev + inc))}
                onOpenGoalSetup={() => setGoalSetupModalVisible(true)}
                onShare={shareLog}
              />
            )}
            {activeTab === "feed" && (
              <FeedScreen snaps={feed} friends={friends} onReact={handleReactToPost} />
            )}
            {activeTab === "friends" && (
              <FriendsScreen
                friends={friends}
                challenges={challenges}
                userStepCount={stepCount}
                userDailyScore={dailyScore}
                onOpenCreateChallenge={() => setCustomChallengeModalVisible(true)}
                onNudgeFriend={(name) => Alert.alert("High Five Sent! 🙌", `You gave ${name} a high five.`)}
              />
            )}
          </>
        )}

        {!reviewLog && <TabBar activeTab={activeTab} onChange={setActiveTab} />}

        {/* Auth Modal */}
        <AuthModal
          visible={authModalVisible}
          userProfile={userProfile}
          onClose={() => setAuthModalVisible(false)}
          onSignOut={async () => {
            await signOutUser();
            setUserProfile(null);
            setAuthModalVisible(false);
          }}
        />

        {/* Goal Engine Setup Modal */}
        <GoalSetupModal
          visible={goalSetupModalVisible}
          currentGoals={{ calorieGoal, proteinGoal, stepGoal, waterGoal }}
          onClose={() => setGoalSetupModalVisible(false)}
          onSaveGoals={(goals) => {
            setCalorieGoal(goals.calorieGoal);
            setProteinGoal(goals.proteinGoal);
            setStepGoal(goals.stepGoal);
            setWaterGoal(goals.waterGoal);
          }}
        />

        {/* Quick Workout Logger Modal */}
        <WorkoutLoggerModal
          visible={workoutModalVisible}
          onClose={() => setWorkoutModalVisible(false)}
          onLogWorkout={handleAddCustomWorkout}
        />

        {/* Step Goal Customizer Modal */}
        <StepGoalModal
          visible={stepGoalModalVisible}
          currentGoal={stepGoal}
          onClose={() => setStepGoalModalVisible(false)}
          onSaveGoal={(newGoal) => {
            setStepGoal(newGoal);
            setStepGoalModalVisible(false);
            Alert.alert("Step Goal Updated! 👟", `Daily goal set to ${newGoal.toLocaleString()} steps.`);
          }}
        />

        {/* Active Routine Workout Runner Modal */}
        {activeRoutine && (
          <RoutineRunnerModal
            routine={activeRoutine}
            timerSeconds={routineTimer}
            isTimerRunning={isTimerRunning}
            completedExercises={completedExercises}
            onToggleTimer={() => setIsTimerRunning((prev) => !prev)}
            onToggleExercise={(exName) =>
              setCompletedExercises((prev) => ({ ...prev, [exName]: !prev[exName] }))
            }
            onFinish={finishRoutine}
            onCancel={() => setActiveRoutine(null)}
          />
        )}

        {/* Create Challenge Modal */}
        <CreateChallengeModal
          visible={customChallengeModalVisible}
          onClose={() => setCustomChallengeModalVisible(false)}
          onCreate={handleCreateChallenge}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

// -----------------------------------------------------------------------------
// Welcome Screen
// -----------------------------------------------------------------------------
function WelcomeScreen({ onEnter }: { onEnter: () => void }) {
  return (
    <SafeAreaView style={styles.welcomeShell}>
      <StatusBar style="dark" />
      <View style={styles.welcomeTop}>
        <Text style={styles.welcomeLogo}>Yumlly</Text>
        <View style={styles.welcomeBadge}>
          <Ionicons name="flash" size={15} color={colors.ink} />
          <Text style={styles.welcomeBadgeText}>Snaps & Movements</Text>
        </View>
      </View>

      <View style={styles.welcomeVisual}>
        <View style={styles.welcomeImagePlaceholder}>
          <View style={styles.welcomeIconGrid}>
            <View style={[styles.welcomeIconTile, { backgroundColor: colors.teal }]}>
              <Ionicons name="camera" size={32} color={colors.surface} />
              <Text style={styles.welcomeIconLabel}>Snap</Text>
            </View>
            <View style={[styles.welcomeIconTile, { backgroundColor: colors.coral }]}>
              <Ionicons name="flame" size={32} color={colors.surface} />
              <Text style={styles.welcomeIconLabel}>Burn</Text>
            </View>
            <View style={[styles.welcomeIconTile, { backgroundColor: colors.purple }]}>
              <Ionicons name="people" size={32} color={colors.surface} />
              <Text style={styles.welcomeIconLabel}>Squad</Text>
            </View>
            <View style={[styles.welcomeIconTile, { backgroundColor: colors.ink }]}>
              <Ionicons name="analytics" size={32} color={colors.yellow} />
              <Text style={[styles.welcomeIconLabel, { color: colors.yellow }]}>Track</Text>
            </View>
          </View>
        </View>
        <View style={styles.floatingScore}>
          <Text style={styles.floatingScoreLabel}>Daily score</Text>
          <Text style={styles.floatingScoreValue}>92</Text>
        </View>
        <View style={styles.floatingMacro}>
          <Ionicons name="footsteps" size={17} color={colors.teal} />
          <Text style={styles.floatingMacroText}>8,450 steps</Text>
        </View>
      </View>

      <View style={styles.welcomeCopy}>
        <Text style={styles.welcomeTitle}>Snap meals. Track steps. Build streaks.</Text>
        <Text style={styles.welcomeText}>
          A social food & fitness hub for AI nutrition estimates, workout routines, net calories, and friend momentum.
        </Text>
      </View>

      <Pressable style={styles.startButton} onPress={onEnter}>
        <Ionicons name="arrow-forward" size={20} color={colors.ink} />
        <Text style={styles.startButtonText}>Enter Yumlly Ecosystem</Text>
      </Pressable>
    </SafeAreaView>
  );
}

// -----------------------------------------------------------------------------
// App Header
// -----------------------------------------------------------------------------
function AppHeader({
  title,
  dailyScore,
  userProfile,
  onOpenAuth
}: {
  title: string;
  dailyScore: number;
  userProfile: UserProfile | null;
  onOpenAuth: () => void;
}) {
  const initials = userProfile?.displayName
    ? userProfile.displayName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : "YU";

  return (
    <View style={styles.header}>
      <View>
        <Text style={styles.logo}>Yumlly</Text>
        <Text style={styles.pageTitle}>{title}</Text>
      </View>
      <View style={styles.headerActions}>
        <View style={styles.scorePill}>
          <Ionicons name="pulse" size={16} color={colors.teal} />
          <Text style={styles.scorePillText}>{dailyScore}</Text>
        </View>
        <Pressable style={styles.profileDot} onPress={onOpenAuth}>
          <Text style={styles.profileDotText}>{initials}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// -----------------------------------------------------------------------------
// Smooth ScrollView Wrappers (60fps/120fps Smooth Scrolling & Transitions)
// -----------------------------------------------------------------------------
function SmoothScrollView(props: React.ComponentProps<typeof ScrollView>) {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      decelerationRate="normal"
      overScrollMode="never"
      keyboardShouldPersistTaps="handled"
      removeClippedSubviews={true}
      {...props}
    />
  );
}

function SmoothHorizontalScrollView(props: React.ComponentProps<typeof ScrollView>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      decelerationRate="fast"
      snapToAlignment="center"
      overScrollMode="never"
      {...props}
    />
  );
}

// -----------------------------------------------------------------------------
// Camera Screen (Snap Food)
// -----------------------------------------------------------------------------
function CameraScreen(props: {
  imageUri: string | null;
  note: string;
  isAnalyzing: boolean;
  onChangeNote: (value: string) => void;
  onPickCamera: () => void;
  onPickLibrary: () => void;
  onAnalyze: () => void;
  onShareFitnessSnap: (caption: string) => void;
}) {
  const [snapMode, setSnapMode] = useState<"food" | "fitness">("food");
  const [fitnessCaption, setFitnessCaption] = useState("");

  const handlePostFitness = () => {
    props.onShareFitnessSnap(fitnessCaption);
    setFitnessCaption("");
  };

  return (
    <SmoothScrollView contentContainerStyle={styles.content}>
      {/* Mode Segment Switcher (Food Snap vs Fitness Snap) */}
      <View style={styles.authTabRow}>
        <Pressable
          style={[styles.authTabBtn, snapMode === "food" && styles.authTabBtnActive]}
          onPress={() => setSnapMode("food")}
        >
          <Ionicons name="nutrition-outline" size={16} color={snapMode === "food" ? colors.ink : colors.muted} />
          <Text style={[styles.authTabText, snapMode === "food" && styles.authTabTextActive]}>
            Food Analysis (AI)
          </Text>
        </Pressable>
        <Pressable
          style={[styles.authTabBtn, snapMode === "fitness" && styles.authTabBtnActive]}
          onPress={() => setSnapMode("fitness")}
        >
          <Ionicons name="fitness-outline" size={16} color={snapMode === "fitness" ? colors.ink : colors.muted} />
          <Text style={[styles.authTabText, snapMode === "fitness" && styles.authTabTextActive]}>
            Fitness Post (Feed)
          </Text>
        </Pressable>
      </View>

      <View style={styles.snapStage}>
        {props.imageUri ? (
          <Image source={{ uri: props.imageUri }} style={styles.previewImage} />
        ) : (
          <View style={styles.emptyPreview}>
            <View style={styles.lensRing}>
              <Ionicons name={snapMode === "food" ? "camera" : "barbell"} size={44} color={colors.ink} />
            </View>
            <Text style={styles.emptyTitle}>
              {snapMode === "food" ? "Today's plate" : "Gym & Fitness Flex"}
            </Text>
            <Text style={styles.emptyCopy}>
              {snapMode === "food"
                ? "Add a food snap to unlock your AI macro and vitamin estimate."
                : "Snap your workout, gym flex, or steps milestone to share to the Feed!"}
            </Text>
          </View>
        )}
        <View style={styles.cameraTopStrip}>
          <View style={styles.liveChip}>
            <Ionicons name={snapMode === "food" ? "sparkles" : "flame"} size={14} color={colors.ink} />
            <Text style={styles.liveChipText}>
              {snapMode === "food" ? "AI Vision Scanner" : "Gym & Fitness Snap"}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.actionCard}>
        {snapMode === "food" ? (
          <>
            <Text style={styles.inputLabel}>Meal Note (optional)</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. Grilled chicken salad with olive oil..."
              placeholderTextColor={colors.muted}
              value={props.note}
              onChangeText={props.onChangeNote}
            />

            <View style={styles.pickRow}>
              <Pressable style={styles.secondaryPickButton} onPress={props.onPickCamera}>
                <Ionicons name="camera-outline" size={20} color={colors.ink} />
                <Text style={styles.pickButtonText}>Camera</Text>
              </Pressable>

              <Pressable style={styles.secondaryPickButton} onPress={props.onPickLibrary}>
                <Ionicons name="images-outline" size={20} color={colors.ink} />
                <Text style={styles.pickButtonText}>Gallery</Text>
              </Pressable>
            </View>

            <Pressable
              style={[styles.primaryAnalyzeButton, props.isAnalyzing && styles.disabledButton]}
              onPress={props.onAnalyze}
              disabled={props.isAnalyzing}
            >
              <Ionicons name="flash" size={20} color={colors.ink} />
              <Text style={styles.analyzeButtonText}>
                {props.isAnalyzing ? "Analyzing photo..." : "Analyze Snap"}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.inputLabel}>Workout & Gym Caption</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. Hit 10k steps + heavy leg press today! 💪🔥"
              placeholderTextColor={colors.muted}
              value={fitnessCaption}
              onChangeText={setFitnessCaption}
            />

            <View style={styles.pickRow}>
              <Pressable style={styles.secondaryPickButton} onPress={props.onPickCamera}>
                <Ionicons name="camera-outline" size={20} color={colors.ink} />
                <Text style={styles.pickButtonText}>Camera</Text>
              </Pressable>

              <Pressable style={styles.secondaryPickButton} onPress={props.onPickLibrary}>
                <Ionicons name="images-outline" size={20} color={colors.ink} />
                <Text style={styles.pickButtonText}>Gallery</Text>
              </Pressable>
            </View>

            <Pressable style={styles.primaryAnalyzeButton} onPress={handlePostFitness}>
              <Ionicons name="paper-plane-outline" size={20} color={colors.ink} />
              <Text style={styles.analyzeButtonText}>Share Fitness Activity to Feed</Text>
            </Pressable>
          </>
        )}
      </View>
    </SmoothScrollView>
  );
}

// -----------------------------------------------------------------------------
// Fitness Screen (Steps, Workouts & Routines Hub)
// -----------------------------------------------------------------------------
function FitnessScreen(props: {
  stepCount: number;
  stepGoal: number;
  activities: ActivityLog[];
  onAddSteps: (increment: number) => void;
  onChangeStepGoal: () => void;
  onOpenWorkoutModal: () => void;
  onStartRoutine: (routine: WorkoutRoutine) => void;
  onShareActivity: (activity: ActivityLog) => void;
}) {
  const stepPercentage = Math.min(Math.round((props.stepCount / props.stepGoal) * 100), 100);
  const distanceKm = calculateDistanceKm(props.stepCount);
  const stepCalories = estimateStepCalories(props.stepCount);

  return (
    <SmoothScrollView contentContainerStyle={styles.content}>
      {/* Live Step Progress Card */}
      <View style={styles.stepHeroCard}>
        <View style={styles.stepHeroTop}>
          <View>
            <Text style={styles.stepHeroTag}>Daily Footwork</Text>
            <View style={styles.stepCountRow}>
              <Text style={styles.stepCountBig}>{props.stepCount.toLocaleString()}</Text>
              <Text style={styles.stepGoalSub}>/ {props.stepGoal.toLocaleString()} steps</Text>
            </View>
          </View>

          <Pressable style={styles.goalEditPill} onPress={props.onChangeStepGoal}>
            <Ionicons name="settings-outline" size={14} color={colors.ink} />
            <Text style={styles.goalEditPillText}>Goal</Text>
          </Pressable>
        </View>

        {/* Progress Bar */}
        <View style={styles.progressBarTrack}>
          <View style={[styles.progressBarFill, { width: `${stepPercentage}%` }]} />
        </View>

        <View style={styles.stepStatsRow}>
          <View style={styles.stepStatItem}>
            <Ionicons name="navigate-outline" size={16} color={colors.teal} />
            <Text style={styles.stepStatValue}>{distanceKm} km</Text>
            <Text style={styles.stepStatLabel}>Distance</Text>
          </View>
          <View style={styles.stepStatDivider} />
          <View style={styles.stepStatItem}>
            <Ionicons name="flame-outline" size={16} color={colors.coral} />
            <Text style={styles.stepStatValue}>{stepCalories} kcal</Text>
            <Text style={styles.stepStatLabel}>Step Burn</Text>
          </View>
          <View style={styles.stepStatDivider} />
          <View style={styles.stepStatItem}>
            <Ionicons name="trophy-outline" size={16} color={colors.yellow} />
            <Text style={styles.stepStatValue}>{stepPercentage}%</Text>
            <Text style={styles.stepStatLabel}>Completed</Text>
          </View>
        </View>

        {/* Step Simulator Controls */}
        <View style={styles.simRow}>
          <Text style={styles.simLabel}>Step Simulator:</Text>
          <Pressable style={styles.simPill} onPress={() => props.onAddSteps(500)}>
            <Text style={styles.simPillText}>+500 steps</Text>
          </Pressable>
          <Pressable style={styles.simPill} onPress={() => props.onAddSteps(1000)}>
            <Text style={styles.simPillText}>+1,000 steps</Text>
          </Pressable>
        </View>
      </View>

      {/* Quick Action Button: Log Custom Workout */}
      <Pressable style={styles.logWorkoutHeroButton} onPress={props.onOpenWorkoutModal}>
        <View style={styles.logWorkoutIconBg}>
          <Ionicons name="add" size={22} color={colors.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.logWorkoutTitle}>Log Custom Workout</Text>
          <Text style={styles.logWorkoutSub}>Walk, Run, Gym, HIIT, Yoga & Strength</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.ink} />
      </Pressable>

      {/* Guided Workout Routines Section */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Guided Exercises & Routines</Text>
        <Text style={styles.sectionBadge}>{presetRoutines.length} Available</Text>
      </View>

      <SmoothHorizontalScrollView contentContainerStyle={styles.horizontalScroll}>
        {presetRoutines.map((routine) => (
          <View key={routine.id} style={styles.routineCard}>
            <View style={styles.routineCardTop}>
              <View style={styles.routineIconCircle}>
                <Ionicons name={routine.icon as any} size={22} color={colors.teal} />
              </View>
              <View style={styles.intensityBadge}>
                <Text style={styles.intensityBadgeText}>{routine.intensity}</Text>
              </View>
            </View>

            <Text style={styles.routineCardTitle}>{routine.title}</Text>
            <Text style={styles.routineCardSub}>{routine.subtitle}</Text>

            <View style={styles.routineCardFooter}>
              <View style={styles.routineMeta}>
                <Ionicons name="time-outline" size={14} color={colors.muted} />
                <Text style={styles.routineMetaText}>{routine.durationMinutes} mins</Text>
              </View>
              <Pressable style={styles.routineStartButton} onPress={() => props.onStartRoutine(routine)}>
                <Text style={styles.routineStartText}>Start</Text>
                <Ionicons name="play" size={12} color={colors.ink} />
              </Pressable>
            </View>
          </View>
        ))}
      </SmoothHorizontalScrollView>

      {/* Today's Logged Activities */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Today's Workouts & Movement</Text>
      </View>

      {props.activities.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="fitness-outline" size={32} color={colors.muted} />
          <Text style={styles.emptyCardText}>No custom workouts logged today yet.</Text>
        </View>
      ) : (
        props.activities.map((act) => (
          <View key={act.id} style={styles.activityRowCard}>
            <View style={styles.activityIconBox}>
              <Ionicons
                name={
                  act.category === "run"
                    ? "walk-outline"
                    : act.category === "hiit"
                    ? "flame-outline"
                    : "fitness-outline"
                }
                size={20}
                color={colors.ink}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.activityRowTitle}>{act.title}</Text>
              <Text style={styles.activityRowSub}>
                {act.durationMinutes} mins • {act.caloriesBurned} kcal burned
              </Text>
            </View>

            <Pressable
              style={[styles.shareActivityPill, act.shared && styles.sharedActivityPill]}
              onPress={() => props.onShareActivity(act)}
            >
              <Ionicons
                name={act.shared ? "checkmark-circle" : "share-social-outline"}
                size={14}
                color={act.shared ? colors.teal : colors.ink}
              />
              <Text style={[styles.shareActivityPillText, act.shared && { color: colors.teal }]}>
                {act.shared ? "Shared" : "Share"}
              </Text>
            </Pressable>
          </View>
        ))
      )}
    </SmoothScrollView>
  );
}

// -----------------------------------------------------------------------------
// Hydration Card Component
// -----------------------------------------------------------------------------
function HydrationCard(props: {
  waterIntake: number;
  waterGoal: number;
  onAddWater: (amount: number) => void;
}) {
  const percentage = Math.min(Math.round((props.waterIntake / props.waterGoal) * 100), 100);

  return (
    <View style={styles.hydrationCard}>
      <View style={styles.hydrationHeader}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={styles.waterIconCircle}>
            <Ionicons name="water" size={20} color={colors.teal} />
          </View>
          <View>
            <Text style={styles.hydrationTitle}>Smart Hydration Tracker</Text>
            <Text style={styles.hydrationSub}>
              {props.waterIntake.toLocaleString()} / {props.waterGoal.toLocaleString()} ml ({percentage}%)
            </Text>
          </View>
        </View>
        <View style={styles.waterPctPill}>
          <Text style={styles.waterPctText}>{percentage}%</Text>
        </View>
      </View>

      <View style={styles.progressBarTrack}>
        <View style={[styles.progressBarFill, { width: `${percentage}%`, backgroundColor: colors.teal }]} />
      </View>

      <View style={styles.waterQuickRow}>
        <Pressable style={styles.waterAddBtn} onPress={() => props.onAddWater(250)}>
          <Text style={styles.waterAddBtnText}>+250 mL</Text>
        </Pressable>
        <Pressable style={styles.waterAddBtn} onPress={() => props.onAddWater(500)}>
          <Text style={styles.waterAddBtnText}>+500 mL</Text>
        </Pressable>
        <Pressable style={styles.waterAddBtn} onPress={() => props.onAddWater(750)}>
          <Text style={styles.waterAddBtnText}>+750 mL</Text>
        </Pressable>
        <Pressable style={styles.waterSubBtn} onPress={() => props.onAddWater(-250)}>
          <Ionicons name="remove-circle-outline" size={20} color={colors.muted} />
        </Pressable>
      </View>
    </View>
  );
}

// -----------------------------------------------------------------------------
// Today Screen (Combined Dashboard: Net Energy & Health Score)
// -----------------------------------------------------------------------------
function TodayScreen(props: {
  logs: FoodLog[];
  activities: ActivityLog[];
  stepCount: number;
  stepGoal: number;
  consumedCalories: number;
  burnedCalories: number;
  netCalories: number;
  totals: { calories: number; protein: number; carbs: number; fat: number };
  dailyScore: number;
  waterIntake: number;
  waterGoal: number;
  onAddWater: (amount: number) => void;
  onOpenGoalSetup: () => void;
  onShare: (log: FoodLog) => void;
}) {
  return (
    <SmoothScrollView contentContainerStyle={styles.content}>
      {/* Energy Balance Net Calorie Card */}
      <View style={styles.netEnergyCard}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <Text style={styles.netEnergyTitle}>Today's Net Energy Balance</Text>
          <Pressable style={styles.goalEditPill} onPress={props.onOpenGoalSetup}>
            <Ionicons name="options-outline" size={14} color={colors.ink} />
            <Text style={styles.goalEditPillText}>Goals</Text>
          </Pressable>
        </View>

        <View style={styles.netEnergyMainRow}>
          <View style={styles.netEnergyStat}>
            <Text style={styles.netStatLabel}>Consumed</Text>
            <Text style={styles.netStatValueCons}>{props.consumedCalories}</Text>
            <Text style={styles.netStatSub}>Food snaps</Text>
          </View>

          <Text style={styles.netMinusSign}>-</Text>

          <View style={styles.netEnergyStat}>
            <Text style={styles.netStatLabel}>Active Burn</Text>
            <Text style={styles.netStatValueBurn}>{props.burnedCalories}</Text>
            <Text style={styles.netStatSub}>Steps + Workouts</Text>
          </View>

          <Text style={styles.netEqualsSign}>=</Text>

          <View style={styles.netEnergyStatHighlight}>
            <Text style={styles.netStatLabelHighlight}>Net Cal</Text>
            <Text style={styles.netStatValueNet}>{props.netCalories}</Text>
            <Text style={styles.netStatSubHighlight}>kcal</Text>
          </View>
        </View>

        {/* Daily Score Pill */}
        <View style={styles.dailyScoreBanner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.dailyScoreBannerTitle}>Daily Health Score</Text>
            <Text style={styles.dailyScoreBannerSub}>Based on protein, steps, water, active mins & micros</Text>
          </View>
          <View style={styles.dailyScorePillBig}>
            <Text style={styles.dailyScorePillBigText}>{props.dailyScore}</Text>
          </View>
        </View>
      </View>

      {/* Smart Hydration Card */}
      <HydrationCard
        waterIntake={props.waterIntake}
        waterGoal={props.waterGoal}
        onAddWater={props.onAddWater}
      />

      {/* Macros & Footwork Breakdown */}
      <View style={styles.summaryGrid}>
        <View style={styles.summaryTile}>
          <Ionicons name="barbell" size={18} color={colors.teal} />
          <Text style={styles.tileValue}>{props.totals.protein}g</Text>
          <Text style={styles.tileLabel}>Protein (Goal 100g)</Text>
        </View>
        <View style={styles.summaryTile}>
          <Ionicons name="footsteps" size={18} color={colors.coral} />
          <Text style={styles.tileValue}>{props.stepCount.toLocaleString()}</Text>
          <Text style={styles.tileLabel}>Steps ({Math.round((props.stepCount / props.stepGoal) * 100)}%)</Text>
        </View>
        <View style={styles.summaryTile}>
          <Ionicons name="nutrition" size={18} color={colors.yellow} />
          <Text style={styles.tileValue}>{props.totals.carbs}g</Text>
          <Text style={styles.tileLabel}>Carbs (Goal 250g)</Text>
        </View>
        <View style={styles.summaryTile}>
          <Ionicons name="flame" size={18} color={colors.purple} />
          <Text style={styles.tileValue}>{props.burnedCalories} kcal</Text>
          <Text style={styles.tileLabel}>Burned Calories</Text>
        </View>
      </View>

      {/* Meal & Food Logs List */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Logged Food Snaps</Text>
      </View>

      {props.logs.map((log) => (
        <View key={log.id} style={styles.logCard}>
          <Image source={{ uri: log.imageUri }} style={styles.logThumb} />
          <View style={styles.logCopy}>
            <Text style={styles.logTitle}>{log.analysis.title}</Text>
            <Text style={styles.logSub}>{log.analysis.totals.calories} kcal • {log.analysis.totals.protein}g protein</Text>
            {log.note ? <Text style={styles.logNote}>"{log.note}"</Text> : null}
          </View>
          <Pressable
            style={[styles.sharePill, log.shared && styles.sharedPill]}
            onPress={() => props.onShare(log)}
          >
            <Ionicons name={log.shared ? "checkmark-circle" : "share-social-outline"} size={16} color={colors.ink} />
            <Text style={styles.sharePillText}>{log.shared ? "Shared" : "Share"}</Text>
          </Pressable>
        </View>
      ))}
    </SmoothScrollView>
  );
}

// -----------------------------------------------------------------------------
// Feed Screen (Social Hub: Meals & Workouts with Reactions)
// -----------------------------------------------------------------------------
function FeedScreen(props: {
  snaps: SharedSnap[];
  friends: Friend[];
  onReact: (postId: string, reactionType: "fire" | "muscle" | "highFive" | "kudos") => void;
}) {
  return (
    <SmoothScrollView contentContainerStyle={styles.content}>
      {props.snaps.map((snap) => (
        <View key={snap.id} style={styles.feedCard}>
          <View style={styles.feedHeader}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{snap.authorInitials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.feedAuthor}>{snap.authorName}</Text>
              <Text style={styles.feedTime}>{snap.createdLabel}</Text>
            </View>
            <View style={styles.streakBadge}>
              <Text style={styles.streakBadgeText}>{snap.streakLabel}</Text>
            </View>
          </View>

          <Image source={{ uri: snap.imageUri }} style={styles.feedImage} />

          <View style={styles.feedBody}>
            <Text style={styles.feedCaption}>{snap.caption}</Text>

            {/* Post Data Pills */}
            <View style={styles.feedMetaRow}>
              {snap.postType === "fitness" ? (
                <>
                  {snap.steps ? (
                    <View style={styles.feedMetaChip}>
                      <Ionicons name="footsteps" size={14} color={colors.coral} />
                      <Text style={styles.feedMetaText}>{snap.steps.toLocaleString()} steps</Text>
                    </View>
                  ) : null}
                  {snap.caloriesBurned ? (
                    <View style={styles.feedMetaChip}>
                      <Ionicons name="flame" size={14} color={colors.yellow} />
                      <Text style={styles.feedMetaText}>{snap.caloriesBurned} kcal burn</Text>
                    </View>
                  ) : null}
                </>
              ) : (
                <>
                  <View style={styles.feedMetaChip}>
                    <Ionicons name="barbell" size={14} color={colors.teal} />
                    <Text style={styles.feedMetaText}>{snap.protein}g protein</Text>
                  </View>
                  <View style={styles.feedMetaChip}>
                    <Ionicons name="leaf" size={14} color={colors.mint} />
                    <Text style={styles.feedMetaText}>{snap.vitamin || "Vitamins"}</Text>
                  </View>
                </>
              )}
            </View>

            {/* Interactive Reactions Bar */}
            <View style={styles.reactionsBar}>
              <Pressable style={styles.reactionBtn} onPress={() => props.onReact(snap.id, "fire")}>
                <Text style={styles.reactionEmoji}>🔥</Text>
                <Text style={styles.reactionCount}>{snap.reactionCounts?.fire || 0}</Text>
              </Pressable>

              <Pressable style={styles.reactionBtn} onPress={() => props.onReact(snap.id, "muscle")}>
                <Text style={styles.reactionEmoji}>💪</Text>
                <Text style={styles.reactionCount}>{snap.reactionCounts?.muscle || 0}</Text>
              </Pressable>

              <Pressable style={styles.reactionBtn} onPress={() => props.onReact(snap.id, "highFive")}>
                <Text style={styles.reactionEmoji}>🙌</Text>
                <Text style={styles.reactionCount}>{snap.reactionCounts?.highFive || 0}</Text>
              </Pressable>

              <Pressable style={styles.reactionBtn} onPress={() => props.onReact(snap.id, "kudos")}>
                <Text style={styles.reactionEmoji}>👏</Text>
                <Text style={styles.reactionCount}>{snap.reactionCounts?.kudos || 0}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ))}
    </SmoothScrollView>
  );
}

// -----------------------------------------------------------------------------
// Friends & Squad Screen (Filterable Leaderboards & Squad Challenges)
// -----------------------------------------------------------------------------
function FriendsScreen(props: {
  friends: Friend[];
  challenges: FriendChallenge[];
  userStepCount: number;
  userDailyScore: number;
  onOpenCreateChallenge: () => void;
  onNudgeFriend: (name: string) => void;
}) {
  const [leaderboardFilter, setLeaderboardFilter] = useState<"steps" | "score" | "streak">("steps");

  // Combine user with friends for leaderboard
  const combinedList = useMemo(() => {
    const userAsFriend: Friend = {
      id: "you",
      name: "You",
      username: "@you",
      initials: "YU",
      proteinStreak: 4,
      stepsToday: props.userStepCount,
      activeMinutes: 35,
      dailyScore: props.userDailyScore
    };

    const list = [userAsFriend, ...props.friends];
    if (leaderboardFilter === "steps") {
      return list.sort((a, b) => b.stepsToday - a.stepsToday);
    } else if (leaderboardFilter === "score") {
      return list.sort((a, b) => b.dailyScore - a.dailyScore);
    } else {
      return list.sort((a, b) => b.proteinStreak - a.proteinStreak);
    }
  }, [props.friends, props.userStepCount, props.userDailyScore, leaderboardFilter]);

  return (
    <SmoothScrollView contentContainerStyle={styles.content}>
      {/* Viral Invite & Squad Power-Up Hook Card */}
      <View style={styles.inviteHeroCard}>
        <View style={styles.inviteHeroHeader}>
          <View style={styles.inviteBadgeIcon}>
            <Ionicons name="people" size={20} color={colors.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.inviteHeroTitle}>Invite Friends & Unlock 1.5x Multiplier</Text>
            <Text style={styles.inviteHeroSub}>Your Referral Code: YUML-8842 (+100 Squad XP)</Text>
          </View>
        </View>

        <View style={styles.inviteActionRow}>
          <Pressable
            style={styles.invitePrimaryBtn}
            onPress={() =>
              Alert.alert(
                "Invite Link Copied!",
                "Share http://yumlly.app/invite/YUML-8842 with your friends to unlock the 1.5x Daily Score multiplier & Cyber Squad Badge!"
              )
            }
          >
            <Ionicons name="share-social" size={16} color={colors.ink} />
            <Text style={styles.invitePrimaryBtnText}>Share Invite Link</Text>
          </Pressable>

          <Pressable
            style={styles.inviteSecondaryBtn}
            onPress={() => Alert.alert("Referral Code Copied!", "Code: YUML-8842 copied to clipboard.")}
          >
            <Ionicons name="copy-outline" size={16} color={colors.teal} />
            <Text style={styles.inviteSecondaryBtnText}>Copy Code</Text>
          </Pressable>
        </View>
      </View>

      {/* Duo Flames & Streak Rescue Section */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Joint Duo Streaks & Rescue</Text>
      </View>

      <SmoothHorizontalScrollView contentContainerStyle={styles.horizontalScroll}>
        {props.friends.map((f) => (
          <View key={f.id} style={[styles.duoCard, f.rescueNeeded && styles.duoCardRescue]}>
            <View style={styles.duoCardTop}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>{f.initials}</Text>
              </View>
              <View style={styles.duoFlameTag}>
                <Ionicons name="flame" size={14} color={colors.coral} />
                <Text style={styles.duoFlameText}>{f.duoStreak || 5}d Duo</Text>
              </View>
            </View>

            <Text style={styles.duoName}>{f.name}</Text>
            <Text style={styles.duoStatus}>
              {f.rescueNeeded ? "Hasn't logged steps yet!" : `${f.stepsToday.toLocaleString()} steps today`}
            </Text>

            {f.rescueNeeded ? (
              <Pressable style={styles.rescueBtn} onPress={() => props.onNudgeFriend(f.name)}>
                <Ionicons name="flash" size={14} color={colors.ink} />
                <Text style={styles.rescueBtnText}>Rescue Duo Streak!</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.nudgeBtn} onPress={() => props.onNudgeFriend(f.name)}>
                <Ionicons name="hand-left-outline" size={14} color={colors.teal} />
                <Text style={styles.nudgeBtnText}>High Five</Text>
              </Pressable>
            )}
          </View>
        ))}
      </SmoothHorizontalScrollView>

      {/* Squad Challenges Section */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Active Squad Challenges</Text>
        <Pressable style={styles.createChallengeHeaderBtn} onPress={props.onOpenCreateChallenge}>
          <Ionicons name="add-circle" size={16} color={colors.ink} />
          <Text style={styles.createChallengeHeaderBtnText}>Create Challenge</Text>
        </Pressable>
      </View>

      <SmoothHorizontalScrollView contentContainerStyle={styles.horizontalScroll}>
        {props.challenges.map((challenge) => (
          <View key={challenge.id} style={styles.challengeCard}>
            <View style={styles.challengeCardTop}>
              <Ionicons name="trophy" size={20} color={colors.yellow} />
              <Text style={styles.daysLeftPill}>{challenge.daysLeft} days left</Text>
            </View>

            <Text style={styles.challengeTitle}>{challenge.title}</Text>
            <Text style={styles.challengeDesc}>{challenge.description}</Text>

            <View style={styles.challengeParticipants}>
              {challenge.participants.map((p, idx) => (
                <View key={idx} style={styles.participantPill}>
                  <Text style={styles.participantAvatar}>{p.avatar}</Text>
                  <Text style={styles.participantProgress}>
                    {p.progress > 100 ? `${(p.progress / 1000).toFixed(1)}k` : p.progress}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </SmoothHorizontalScrollView>

      {/* Squad Leaderboards */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Squad Leaderboard</Text>
      </View>

      {/* Leaderboard Filters */}
      <View style={styles.filterRow}>
        <Pressable
          style={[styles.filterChip, leaderboardFilter === "steps" && styles.filterChipActive]}
          onPress={() => setLeaderboardFilter("steps")}
        >
          <Ionicons name="footsteps" size={14} color={colors.ink} />
          <Text style={[styles.filterChipText, leaderboardFilter === "steps" && styles.filterChipTextActive]}>
            Steps Today
          </Text>
        </Pressable>

        <Pressable
          style={[styles.filterChip, leaderboardFilter === "score" && styles.filterChipActive]}
          onPress={() => setLeaderboardFilter("score")}
        >
          <Ionicons name="pulse" size={14} color={colors.ink} />
          <Text style={[styles.filterChipText, leaderboardFilter === "score" && styles.filterChipTextActive]}>
            Daily Score
          </Text>
        </Pressable>

        <Pressable
          style={[styles.filterChip, leaderboardFilter === "streak" && styles.filterChipActive]}
          onPress={() => setLeaderboardFilter("streak")}
        >
          <Ionicons name="flame" size={14} color={colors.ink} />
          <Text style={[styles.filterChipText, leaderboardFilter === "streak" && styles.filterChipTextActive]}>
            Protein Streak
          </Text>
        </Pressable>
      </View>

      {/* Leaderboard Ranks */}
      {combinedList.map((item, index) => {
        const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `#${index + 1}`;
        const isUser = item.id === "you";

        return (
          <View key={item.id} style={[styles.friendCard, isUser && styles.userFriendCard]}>
            <Text style={styles.rankMedal}>{medal}</Text>

            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{item.initials}</Text>
            </View>

            <View style={styles.friendInfo}>
              <Text style={styles.friendName}>{item.name} {isUser ? "(You)" : ""}</Text>
              <Text style={styles.friendUser}>{item.username}</Text>
            </View>

            <View style={styles.friendScore}>
              {leaderboardFilter === "steps" && (
                <>
                  <Text style={styles.friendScoreValue}>{item.stepsToday.toLocaleString()}</Text>
                  <Text style={styles.friendScoreLabel}>steps</Text>
                </>
              )}
              {leaderboardFilter === "score" && (
                <>
                  <Text style={styles.friendScoreValue}>{item.dailyScore}</Text>
                  <Text style={styles.friendScoreLabel}>pts</Text>
                </>
              )}
              {leaderboardFilter === "streak" && (
                <>
                  <Text style={styles.friendScoreValue}>{item.proteinStreak} days</Text>
                  <Text style={styles.friendScoreLabel}>streak 🔥</Text>
                </>
              )}
            </View>

            {!isUser && (
              <Pressable style={styles.nudgeBtn} onPress={() => props.onNudgeFriend(item.name)}>
                <Text style={styles.nudgeBtnText}>🙌</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </SmoothScrollView>
  );
}

// -----------------------------------------------------------------------------
// Auth Modal
// -----------------------------------------------------------------------------
function AuthModal({
  visible,
  userProfile,
  onClose,
  onSignOut
}: {
  visible: boolean;
  userProfile: UserProfile | null;
  onClose: () => void;
  onSignOut: () => void;
}) {
  const [authMode, setAuthMode] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAuthAction = async () => {
    setLoading(true);
    try {
      if (authMode === "signUp") {
        if (!email || !password || !name) {
          Alert.alert("Missing details", "Please enter your name, email, and password.");
          setLoading(false);
          return;
        }
        await signUpWithEmail(email, password, name, username);
        Alert.alert("Welcome to Yumlly!", "Account registered successfully.");
      } else {
        if (!email || !password) {
          Alert.alert("Missing details", "Please enter your email and password.");
          setLoading(false);
          return;
        }
        await signInWithEmail(email, password);
        Alert.alert("Signed In", "Welcome back!");
      }
      onClose();
    } catch (err: any) {
      Alert.alert("Authentication Failed", err.message || "Please check credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    setLoading(true);
    try {
      await signInAsGuest();
      onClose();
    } catch (err: any) {
      Alert.alert("Guest Sign-In Failed", err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ justifyContent: "flex-end", flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalTopHeader}>
              <Text style={styles.modalTitle}>User Account & Sync</Text>
              <Pressable onPress={onClose}>
                <Ionicons name="close" size={24} color={colors.ink} />
              </Pressable>
            </View>

            {userProfile ? (
              <View style={styles.profileBox}>
                <View style={styles.profileAvatarBig}>
                  <Text style={styles.profileAvatarBigText}>
                    {userProfile.displayName ? userProfile.displayName[0].toUpperCase() : "Y"}
                  </Text>
                </View>
                <Text style={styles.profileBoxName}>{userProfile.displayName}</Text>
                <Text style={styles.profileBoxEmail}>{userProfile.email || "Guest User Account"}</Text>

                <Pressable style={styles.signOutBtn} onPress={onSignOut}>
                  <Ionicons name="log-out-outline" size={18} color={colors.coral} />
                  <Text style={styles.signOutBtnText}>Sign Out</Text>
                </Pressable>
              </View>
            ) : (
              <View>
                <View style={styles.authTabRow}>
                  <Pressable
                    style={[styles.authTabBtn, authMode === "signIn" && styles.authTabBtnActive]}
                    onPress={() => setAuthMode("signIn")}
                  >
                    <Text style={[styles.authTabText, authMode === "signIn" && styles.authTabTextActive]}>Sign In</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.authTabBtn, authMode === "signUp" && styles.authTabBtnActive]}
                    onPress={() => setAuthMode("signUp")}
                  >
                    <Text style={[styles.authTabText, authMode === "signUp" && styles.authTabTextActive]}>Sign Up</Text>
                  </Pressable>
                </View>

                {authMode === "signUp" && (
                  <>
                    <Text style={styles.inputLabel}>Full Name</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Chef Yumlly"
                      placeholderTextColor={colors.muted}
                      value={name}
                      onChangeText={setName}
                    />

                    <Text style={styles.inputLabel}>Username</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="@chefyumlly"
                      placeholderTextColor={colors.muted}
                      value={username}
                      onChangeText={setUsername}
                    />
                  </>
                )}

                <Text style={styles.inputLabel}>Email Address</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="chef@yumlly.app"
                  placeholderTextColor={colors.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                />

                <Text style={styles.inputLabel}>Password</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="••••••••"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />

                <Pressable style={styles.primaryAuthBtn} onPress={handleAuthAction} disabled={loading}>
                  <Text style={styles.primaryAuthBtnText}>
                    {loading ? "Processing..." : authMode === "signIn" ? "Sign In" : "Register Account"}
                  </Text>
                </Pressable>

                <Pressable style={styles.guestAuthBtn} onPress={handleGuestLogin} disabled={loading}>
                  <Text style={styles.guestAuthBtnText}>Continue as Guest</Text>
                </Pressable>
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

// -----------------------------------------------------------------------------
// Workout Logger Modal
// -----------------------------------------------------------------------------
function WorkoutLoggerModal({
  visible,
  onClose,
  onLogWorkout
}: {
  visible: boolean;
  onClose: () => void;
  onLogWorkout: (title: string, category: ActivityCategory, duration: number) => void;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ActivityCategory>("walk");
  const [duration, setDuration] = useState("20");

  const categories: Array<{ id: ActivityCategory; label: string; icon: string }> = [
    { id: "walk", label: "Walk", icon: "walk-outline" },
    { id: "run", label: "Run", icon: "fitness-outline" },
    { id: "cycle", label: "Cycle", icon: "bicycle-outline" },
    { id: "hiit", label: "HIIT", icon: "flame-outline" },
    { id: "strength", label: "Gym", icon: "barbell-outline" },
    { id: "yoga", label: "Yoga", icon: "body-outline" }
  ];

  const handleSave = () => {
    const mins = parseInt(duration, 10) || 15;
    const finalTitle = title.trim() || `${category.toUpperCase()} Session`;
    onLogWorkout(finalTitle, category, mins);
    setTitle("");
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.modalSheet}>
          <View style={styles.modalTopHeader}>
            <Text style={styles.modalTitle}>Log Physical Activity</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
          </View>

          <Text style={styles.inputLabel}>Activity Type</Text>
          <View style={styles.catGrid}>
            {categories.map((c) => (
              <Pressable
                key={c.id}
                style={[styles.catChip, category === c.id && styles.catChipActive]}
                onPress={() => setCategory(c.id)}
              >
                <Ionicons name={c.icon as any} size={18} color={category === c.id ? colors.ink : colors.muted} />
                <Text style={[styles.catChipText, category === c.id && styles.catChipTextActive]}>{c.label}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.inputLabel}>Workout Name (optional)</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Afternoon Park Jog"
            placeholderTextColor={colors.muted}
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.inputLabel}>Duration (Minutes)</Text>
          <TextInput
            style={styles.textInput}
            keyboardType="number-pad"
            value={duration}
            onChangeText={setDuration}
          />

          <Pressable style={styles.primaryAuthBtn} onPress={handleSave}>
            <Ionicons name="checkmark-circle" size={20} color={colors.ink} />
            <Text style={styles.primaryAuthBtnText}>Log Activity & Calorie Burn</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// -----------------------------------------------------------------------------
// Step Goal Customizer Modal
// -----------------------------------------------------------------------------
function StepGoalModal({
  visible,
  currentGoal,
  onClose,
  onSaveGoal
}: {
  visible: boolean;
  currentGoal: number;
  onClose: () => void;
  onSaveGoal: (newGoal: number) => void;
}) {
  const [goalText, setGoalText] = useState(currentGoal.toString());

  const presetGoals = [8000, 10000, 12000, 15000];

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.modalSheet}>
          <View style={styles.modalTopHeader}>
            <Text style={styles.modalTitle}>Set Daily Step Goal</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
          </View>

          <Text style={styles.inputLabel}>Quick Presets</Text>
          <View style={styles.presetGoalRow}>
            {presetGoals.map((g) => (
              <Pressable
                key={g}
                style={[styles.presetGoalChip, parseInt(goalText, 10) === g && styles.presetGoalChipActive]}
                onPress={() => setGoalText(g.toString())}
              >
                <Text style={[styles.presetGoalText, parseInt(goalText, 10) === g && styles.presetGoalTextActive]}>
                  {g.toLocaleString()}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.inputLabel}>Custom Daily Goal (Steps)</Text>
          <TextInput
            style={styles.textInput}
            keyboardType="number-pad"
            value={goalText}
            onChangeText={setGoalText}
          />

          <Pressable
            style={styles.primaryAuthBtn}
            onPress={() => {
              const val = parseInt(goalText, 10);
              if (val && val >= 1000) {
                onSaveGoal(val);
              } else {
                Alert.alert("Invalid Goal", "Please enter a step goal of at least 1,000 steps.");
              }
            }}
          >
            <Text style={styles.primaryAuthBtnText}>Save Step Goal</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// -----------------------------------------------------------------------------
// Goal Setup Modal (Personalized Goal Engine)
// -----------------------------------------------------------------------------
function GoalSetupModal({
  visible,
  currentGoals,
  onClose,
  onSaveGoals
}: {
  visible: boolean;
  currentGoals: { calorieGoal: number; proteinGoal: number; stepGoal: number; waterGoal: number };
  onClose: () => void;
  onSaveGoals: (goals: { calorieGoal: number; proteinGoal: number; stepGoal: number; waterGoal: number }) => void;
}) {
  const [goalPreset, setGoalPreset] = useState<"muscle" | "fat_loss" | "maintain" | "endurance">("muscle");
  const [calorie, setCalorie] = useState(currentGoals.calorieGoal.toString());
  const [protein, setProtein] = useState(currentGoals.proteinGoal.toString());
  const [step, setStep] = useState(currentGoals.stepGoal.toString());
  const [water, setWater] = useState(currentGoals.waterGoal.toString());

  const applyPreset = (preset: "muscle" | "fat_loss" | "maintain" | "endurance") => {
    setGoalPreset(preset);
    if (preset === "muscle") {
      setCalorie("2600");
      setProtein("150");
      setStep("10000");
      setWater("3000");
    } else if (preset === "fat_loss") {
      setCalorie("1800");
      setProtein("120");
      setStep("12000");
      setWater("2500");
    } else if (preset === "maintain") {
      setCalorie("2100");
      setProtein("100");
      setStep("10000");
      setWater("2500");
    } else {
      setCalorie("2400");
      setProtein("130");
      setStep("15000");
      setWater("3200");
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ justifyContent: "flex-end", flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
        >
        <View style={styles.modalSheet}>
          <View style={styles.modalTopHeader}>
            <Text style={styles.modalTitle}>Personalized Goals Engine</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
          </View>

          <Text style={styles.inputLabel}>Select Your Primary Target</Text>
          <View style={styles.catGrid}>
            <Pressable
              style={[styles.catChip, goalPreset === "muscle" && styles.catChipActive]}
              onPress={() => applyPreset("muscle")}
            >
              <Ionicons name="barbell-outline" size={16} color={goalPreset === "muscle" ? colors.ink : colors.muted} />
              <Text style={[styles.catChipText, goalPreset === "muscle" && styles.catChipTextActive]}>Build Muscle</Text>
            </Pressable>

            <Pressable
              style={[styles.catChip, goalPreset === "fat_loss" && styles.catChipActive]}
              onPress={() => applyPreset("fat_loss")}
            >
              <Ionicons name="flame-outline" size={16} color={goalPreset === "fat_loss" ? colors.ink : colors.muted} />
              <Text style={[styles.catChipText, goalPreset === "fat_loss" && styles.catChipTextActive]}>Fat Loss</Text>
            </Pressable>

            <Pressable
              style={[styles.catChip, goalPreset === "maintain" && styles.catChipActive]}
              onPress={() => applyPreset("maintain")}
            >
              <Ionicons name="scale-outline" size={16} color={goalPreset === "maintain" ? colors.ink : colors.muted} />
              <Text style={[styles.catChipText, goalPreset === "maintain" && styles.catChipTextActive]}>Maintain</Text>
            </Pressable>

            <Pressable
              style={[styles.catChip, goalPreset === "endurance" && styles.catChipActive]}
              onPress={() => applyPreset("endurance")}
            >
              <Ionicons name="walk-outline" size={16} color={goalPreset === "endurance" ? colors.ink : colors.muted} />
              <Text style={[styles.catChipText, goalPreset === "endurance" && styles.catChipTextActive]}>Endurance</Text>
            </Pressable>
          </View>

          <Text style={styles.inputLabel}>Daily Calorie Target (kcal)</Text>
          <TextInput style={styles.textInput} keyboardType="number-pad" value={calorie} onChangeText={setCalorie} />

          <Text style={styles.inputLabel}>Daily Protein Goal (grams)</Text>
          <TextInput style={styles.textInput} keyboardType="number-pad" value={protein} onChangeText={setProtein} />

          <Text style={styles.inputLabel}>Daily Step Goal</Text>
          <TextInput style={styles.textInput} keyboardType="number-pad" value={step} onChangeText={setStep} />

          <Text style={styles.inputLabel}>Daily Water Goal (ml)</Text>
          <TextInput style={styles.textInput} keyboardType="number-pad" value={water} onChangeText={setWater} />

          <Pressable
            style={styles.primaryAuthBtn}
            onPress={() => {
              onSaveGoals({
                calorieGoal: parseInt(calorie, 10) || 2000,
                proteinGoal: parseInt(protein, 10) || 110,
                stepGoal: parseInt(step, 10) || 10000,
                waterGoal: parseInt(water, 10) || 2500
              });
              Alert.alert("Goals Updated! 🎯", "Your personalized nutrition and hydration targets are live.");
              onClose();
            }}
          >
            <Ionicons name="checkmark-circle" size={20} color={colors.ink} />
            <Text style={styles.primaryAuthBtnText}>Save Targets</Text>
          </Pressable>
        </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

// -----------------------------------------------------------------------------
// Routine Runner Modal
// -----------------------------------------------------------------------------
function RoutineRunnerModal({
  routine,
  timerSeconds,
  isTimerRunning,
  completedExercises,
  onToggleTimer,
  onToggleExercise,
  onFinish,
  onCancel
}: {
  routine: WorkoutRoutine;
  timerSeconds: number;
  isTimerRunning: boolean;
  completedExercises: Record<string, boolean>;
  onToggleTimer: () => void;
  onToggleExercise: (name: string) => void;
  onFinish: () => void;
  onCancel: () => void;
}) {
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  return (
    <Modal visible animationType="slide">
      <SafeAreaView style={styles.routineRunnerShell}>
        <View style={styles.routineRunnerHeader}>
          <Pressable onPress={onCancel}>
            <Ionicons name="close" size={24} color={colors.ink} />
          </Pressable>
          <Text style={styles.routineRunnerTitle}>{routine.title}</Text>
          <Pressable style={styles.finishRoutinePill} onPress={onFinish}>
            <Text style={styles.finishRoutinePillText}>Finish</Text>
          </Pressable>
        </View>

        <View style={styles.timerDisplayCard}>
          <Text style={styles.timerSubLabel}>Elapsed Workout Time</Text>
          <Text style={styles.timerBigText}>{formatTime(timerSeconds)}</Text>
          <Pressable style={styles.timerControlBtn} onPress={onToggleTimer}>
            <Ionicons name={isTimerRunning ? "pause" : "play"} size={20} color={colors.ink} />
            <Text style={styles.timerControlBtnText}>{isTimerRunning ? "Pause Timer" : "Resume Timer"}</Text>
          </Pressable>
        </View>

        <Text style={styles.exerciseListHeader}>Exercise Checklist</Text>
        <SmoothScrollView style={{ flex: 1 }}>
          {routine.exercises.map((ex, idx) => {
            const isDone = Boolean(completedExercises[ex.name]);
            return (
              <Pressable
                key={idx}
                style={[styles.exerciseRow, isDone && styles.exerciseRowDone]}
                onPress={() => onToggleExercise(ex.name)}
              >
                <Ionicons
                  name={isDone ? "checkbox" : "square-outline"}
                  size={22}
                  color={isDone ? colors.teal : colors.muted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.exerciseName, isDone && styles.exerciseNameDone]}>{ex.name}</Text>
                  <Text style={styles.exerciseTarget}>{ex.repsOrTime}</Text>
                </View>
              </Pressable>
            );
          })}
        </SmoothScrollView>
      </SafeAreaView>
    </Modal>
  );
}

// -----------------------------------------------------------------------------
// Create Challenge Modal
// -----------------------------------------------------------------------------
function CreateChallengeModal({
  visible,
  onClose,
  onCreate
}: {
  visible: boolean;
  onClose: () => void;
  onCreate: (title: string, desc: string, targetType: "steps" | "workouts" | "protein_streak", goal: number, days: number) => void;
}) {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [targetType, setTargetType] = useState<"steps" | "workouts" | "protein_streak">("steps");
  const [goal, setGoal] = useState("10000");
  const [days, setDays] = useState("3");

  const handleCreate = () => {
    if (!title) {
      Alert.alert("Missing Title", "Please enter a challenge title.");
      return;
    }
    const goalVal = parseInt(goal, 10) || 10000;
    const daysVal = parseInt(days, 10) || 3;
    onCreate(title, desc || "Squad Fitness Challenge", targetType, goalVal, daysVal);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.modalSheet}>
          <View style={styles.modalTopHeader}>
            <Text style={styles.modalTitle}>Create Squad Challenge</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
          </View>

          <Text style={styles.inputLabel}>Challenge Goal Type</Text>
          <View style={styles.catGrid}>
            <Pressable
              style={[styles.catChip, targetType === "steps" && styles.catChipActive]}
              onPress={() => {
                setTargetType("steps");
                setGoal("10000");
              }}
            >
              <Ionicons name="footsteps" size={16} color={colors.ink} />
              <Text style={styles.catChipText}>Daily Steps</Text>
            </Pressable>

            <Pressable
              style={[styles.catChip, targetType === "workouts" && styles.catChipActive]}
              onPress={() => {
                setTargetType("workouts");
                setGoal("5");
              }}
            >
              <Ionicons name="fitness" size={16} color={colors.ink} />
              <Text style={styles.catChipText}>Workouts</Text>
            </Pressable>

            <Pressable
              style={[styles.catChip, targetType === "protein_streak" && styles.catChipActive]}
              onPress={() => {
                setTargetType("protein_streak");
                setGoal("5");
              }}
            >
              <Ionicons name="flame" size={16} color={colors.ink} />
              <Text style={styles.catChipText}>Protein Streak</Text>
            </Pressable>
          </View>

          <Text style={styles.inputLabel}>Challenge Title</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. 10k Steps Weekend Clash"
            placeholderTextColor={colors.muted}
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.inputLabel}>Short Description</Text>
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Hit 10,000 steps 2 days in a row!"
            placeholderTextColor={colors.muted}
            value={desc}
            onChangeText={setDesc}
          />

          <Text style={styles.inputLabel}>Target Goal ({targetType})</Text>
          <TextInput style={styles.textInput} keyboardType="number-pad" value={goal} onChangeText={setGoal} />

          <Text style={styles.inputLabel}>Duration (Days)</Text>
          <TextInput style={styles.textInput} keyboardType="number-pad" value={days} onChangeText={setDays} />

          <Pressable style={styles.primaryAuthBtn} onPress={handleCreate}>
            <Ionicons name="trophy" size={20} color={colors.ink} />
            <Text style={styles.primaryAuthBtnText}>Launch Squad Challenge</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// -----------------------------------------------------------------------------
// Tab Bar Navigation
// -----------------------------------------------------------------------------
function TabBar({ activeTab, onChange }: { activeTab: TabKey; onChange: (tab: TabKey) => void }) {
  return (
    <View style={styles.tabBar}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        const isSnap = tab.key === "snap";

        if (isSnap) {
          return (
            <Pressable key={tab.key} style={[styles.tabButton, styles.snapTab]} onPress={() => onChange(tab.key)}>
              <Ionicons name="camera" size={26} color={colors.ink} />
            </Pressable>
          );
        }

        return (
          <Pressable
            key={tab.key}
            style={[styles.tabButton, isActive && styles.tabButtonActive]}
            onPress={() => onChange(tab.key)}
          >
            <Ionicons name={tab.icon} size={20} color={isActive ? colors.ink : colors.muted} />
            <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------
function getScreenTitle(tab: TabKey) {
  switch (tab) {
    case "snap":
      return "Snap & Analyze";
    case "fitness":
      return "Fitness & Steps";
    case "today":
      return "Net Energy Balance";
    case "feed":
      return "Social Feed";
    case "friends":
      return "Squad & Leaderboards";
  }
}

function uniqueMicros(logs: FoodLog[]) {
  const micros = new Set<string>();
  logs.forEach((log) => log.analysis.micronutrients.forEach((m) => micros.add(m)));
  return Array.from(micros);
}

// -----------------------------------------------------------------------------
// Styles System
// -----------------------------------------------------------------------------
const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.canvas },
  welcomeShell: { flex: 1, backgroundColor: colors.yellow, paddingHorizontal: 20, justifyContent: "space-between" },
  welcomeTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 10 },
  welcomeLogo: { fontSize: 28, fontWeight: "900", color: colors.ink },
  welcomeBadge: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  welcomeBadgeText: { fontSize: 12, fontWeight: "800", color: colors.ink },
  welcomeVisual: { height: 320, borderRadius: 24, overflow: "hidden", position: "relative" },
  welcomeImage: { width: "100%", height: "100%" },
  welcomeImagePlaceholder: { flex: 1, backgroundColor: colors.canvas, justifyContent: "center", alignItems: "center", padding: 20 },
  welcomeIconGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  welcomeIconTile: { width: 120, height: 120, borderRadius: 20, alignItems: "center", justifyContent: "center", gap: 8 },
  welcomeIconLabel: { color: colors.surface, fontWeight: "900", fontSize: 13 },
  floatingScore: { position: "absolute", top: 16, right: 16, backgroundColor: colors.surface, padding: 12, borderRadius: 16, alignItems: "center" },
  floatingScoreLabel: { fontSize: 10, fontWeight: "800", color: colors.muted },
  floatingScoreValue: { fontSize: 24, fontWeight: "900", color: colors.teal },
  floatingMacro: { position: "absolute", bottom: 16, left: 16, backgroundColor: colors.ink, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20 },
  floatingMacroText: { color: colors.surface, fontWeight: "800", fontSize: 13 },
  welcomeCopy: { gap: 8, paddingVertical: 10 },
  welcomeTitle: { fontSize: 30, fontWeight: "900", color: colors.ink, lineHeight: 36 },
  welcomeText: { fontSize: 15, color: colors.charcoal, lineHeight: 22, fontWeight: "500" },
  startButton: { backgroundColor: colors.ink, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, height: 56, borderRadius: 28, marginBottom: 20 },
  startButtonText: { color: colors.yellow, fontSize: 16, fontWeight: "900" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  logo: { fontSize: 20, fontWeight: "900", color: colors.teal },
  pageTitle: { fontSize: 16, fontWeight: "800", color: colors.ink },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  scorePill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.mint, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  scorePillText: { fontWeight: "900", color: colors.teal },
  profileDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.yellow, borderBottomWidth: 2, borderColor: colors.ink, alignItems: "center", justifyContent: "center" },
  profileDotText: { fontWeight: "900", fontSize: 12, color: colors.ink },
  content: { padding: 16, paddingBottom: 100, gap: 16 },
  snapStage: { height: 320, borderRadius: 20, backgroundColor: colors.ink, overflow: "hidden", position: "relative" },
  previewImage: { width: "100%", height: "100%" },
  emptyPreview: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  lensRing: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.yellow, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  emptyTitle: { color: colors.surface, fontSize: 20, fontWeight: "900" },
  emptyCopy: { color: colors.muted, textAlign: "center", marginTop: 4 },
  cameraTopStrip: { position: "absolute", top: 12, left: 12, right: 12, flexDirection: "row", justifyContent: "space-between" },
  liveChip: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.yellow, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  liveChipText: { fontSize: 11, fontWeight: "800" },
  actionCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.line, gap: 12 },
  inputLabel: { fontSize: 13, fontWeight: "800", color: colors.ink, marginTop: 4 },
  textInput: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 14, height: 48, fontSize: 14, color: colors.ink, backgroundColor: colors.canvas },
  pickRow: { flexDirection: "row", gap: 10 },
  secondaryPickButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  pickButtonText: { fontWeight: "800", color: colors.ink },
  primaryAnalyzeButton: { height: 52, borderRadius: 26, backgroundColor: colors.yellow, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  analyzeButtonText: { fontWeight: "900", fontSize: 15, color: colors.ink },
  disabledButton: { opacity: 0.6 },
  stepHeroCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.line, gap: 12 },
  hydrationCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.line, gap: 12 },
  hydrationHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  waterIconCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.mint, alignItems: "center", justifyContent: "center" },
  hydrationTitle: { fontSize: 15, fontWeight: "900", color: colors.ink },
  hydrationSub: { fontSize: 12, color: colors.muted, fontWeight: "700" },
  waterPctPill: { backgroundColor: colors.mint, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  waterPctText: { fontSize: 12, fontWeight: "900", color: colors.teal },
  waterQuickRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 4 },
  waterAddBtn: { flex: 1, height: 38, borderRadius: 10, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  waterAddBtnText: { fontSize: 12, fontWeight: "800", color: colors.ink },
  waterSubBtn: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  stepHeroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  stepHeroTag: { fontSize: 12, fontWeight: "800", color: colors.muted },
  stepCountRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 2 },
  stepCountBig: { fontSize: 32, fontWeight: "900", color: colors.ink },
  stepGoalSub: { fontSize: 14, fontWeight: "700", color: colors.muted },
  goalEditPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.canvas, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  goalEditPillText: { fontSize: 12, fontWeight: "800", color: colors.ink },
  progressBarTrack: { height: 10, backgroundColor: colors.line, borderRadius: 5, overflow: "hidden" },
  progressBarFill: { height: "100%", backgroundColor: colors.teal, borderRadius: 5 },
  stepStatsRow: { flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingTop: 4 },
  stepStatItem: { alignItems: "center", gap: 2 },
  stepStatValue: { fontSize: 14, fontWeight: "900", color: colors.ink },
  stepStatLabel: { fontSize: 11, color: colors.muted, fontWeight: "600" },
  stepStatDivider: { width: 1, height: 24, backgroundColor: colors.line },
  simRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 4 },
  simLabel: { fontSize: 11, fontWeight: "800", color: colors.muted },
  simPill: { backgroundColor: colors.mint, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  simPillText: { fontSize: 11, fontWeight: "800", color: colors.teal },
  logWorkoutHeroButton: { backgroundColor: colors.yellow, borderRadius: 16, padding: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  logWorkoutIconBg: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  logWorkoutTitle: { fontSize: 15, fontWeight: "900", color: colors.ink },
  logWorkoutSub: { fontSize: 12, color: colors.charcoal, fontWeight: "600" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 },
  sectionTitle: { fontSize: 17, fontWeight: "900", color: colors.ink },
  sectionBadge: { fontSize: 12, fontWeight: "800", color: colors.teal },
  horizontalScroll: { gap: 12 },
  routineCard: { width: 220, backgroundColor: colors.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, justifyContent: "space-between" },
  routineCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  routineIconCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.mint, alignItems: "center", justifyContent: "center" },
  intensityBadge: { backgroundColor: colors.canvas, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: colors.line },
  intensityBadgeText: { fontSize: 10, fontWeight: "800", color: colors.ink },
  routineCardTitle: { fontSize: 15, fontWeight: "900", color: colors.ink, marginTop: 8 },
  routineCardSub: { fontSize: 12, color: colors.muted, marginTop: 2, height: 32 },
  routineCardFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  routineMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  routineMetaText: { fontSize: 12, fontWeight: "700", color: colors.muted },
  routineStartButton: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.yellow, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  routineStartText: { fontSize: 12, fontWeight: "900", color: colors.ink },
  activityRowCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  activityIconBox: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.mint, alignItems: "center", justifyContent: "center" },
  activityRowTitle: { fontSize: 14, fontWeight: "800", color: colors.ink },
  activityRowSub: { fontSize: 12, color: colors.muted },
  shareActivityPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.canvas, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  sharedActivityPill: { backgroundColor: colors.mint, borderColor: colors.teal },
  shareActivityPillText: { fontSize: 12, fontWeight: "800", color: colors.ink },
  emptyCard: { backgroundColor: colors.surface, borderRadius: 14, padding: 20, alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.line },
  emptyCardText: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  netEnergyCard: { backgroundColor: colors.ink, borderRadius: 20, padding: 18, gap: 14 },
  netEnergyTitle: { color: colors.yellow, fontSize: 13, fontWeight: "900" },
  netEnergyMainRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  netEnergyStat: { alignItems: "center" },
  netStatLabel: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  netStatValueCons: { color: colors.surface, fontSize: 20, fontWeight: "900" },
  netStatValueBurn: { color: colors.coral, fontSize: 20, fontWeight: "900" },
  netStatSub: { color: colors.muted, fontSize: 10 },
  netMinusSign: { color: colors.muted, fontSize: 20, fontWeight: "900" },
  netEqualsSign: { color: colors.muted, fontSize: 20, fontWeight: "900" },
  netEnergyStatHighlight: { backgroundColor: colors.teal, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, alignItems: "center" },
  netStatLabelHighlight: { color: colors.surface, fontSize: 10, fontWeight: "800" },
  netStatValueNet: { color: colors.surface, fontSize: 22, fontWeight: "900" },
  netStatSubHighlight: { color: colors.surface, fontSize: 10, fontWeight: "700" },
  dailyScoreBanner: { flexDirection: "row", alignItems: "center", backgroundColor: colors.charcoal, padding: 12, borderRadius: 14 },
  dailyScoreBannerTitle: { color: colors.surface, fontSize: 13, fontWeight: "800" },
  dailyScoreBannerSub: { color: colors.muted, fontSize: 11 },
  dailyScorePillBig: { backgroundColor: colors.yellow, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  dailyScorePillBigText: { fontSize: 20, fontWeight: "900", color: colors.ink },
  summaryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  summaryTile: { width: "48.5%", backgroundColor: colors.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, gap: 4 },
  tileValue: { fontSize: 18, fontWeight: "900", color: colors.ink },
  tileLabel: { fontSize: 11, color: colors.muted, fontWeight: "600" },
  logCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  logThumb: { width: 50, height: 50, borderRadius: 10 },
  logCopy: { flex: 1 },
  logTitle: { fontSize: 14, fontWeight: "800", color: colors.ink },
  logSub: { fontSize: 12, color: colors.muted },
  logNote: { fontSize: 11, color: colors.teal, fontStyle: "italic" },
  sharePill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.yellow, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  sharedPill: { backgroundColor: colors.mint },
  sharePillText: { fontSize: 12, fontWeight: "800", color: colors.ink },
  feedCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: "hidden" },
  feedHeader: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  avatarCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.mint, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 12, fontWeight: "900", color: colors.teal },
  feedAuthor: { fontSize: 14, fontWeight: "800", color: colors.ink },
  feedTime: { fontSize: 11, color: colors.muted },
  streakBadge: { backgroundColor: colors.canvas, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  streakBadgeText: { fontSize: 11, fontWeight: "800", color: colors.ink },
  feedImage: { width: "100%", height: 220 },
  feedBody: { padding: 12, gap: 10 },
  feedCaption: { fontSize: 14, fontWeight: "700", color: colors.ink },
  feedMetaRow: { flexDirection: "row", gap: 8 },
  feedMetaChip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.canvas, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  feedMetaText: { fontSize: 11, fontWeight: "700", color: colors.ink },
  reactionsBar: { flexDirection: "row", gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.line },
  reactionBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.canvas, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  reactionEmoji: { fontSize: 14 },
  reactionCount: { fontSize: 12, fontWeight: "800", color: colors.ink },
  createChallengeHeaderBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.yellow, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  createChallengeHeaderBtnText: { fontSize: 11, fontWeight: "900", color: colors.ink },
  challengeCard: { width: 240, backgroundColor: colors.ink, borderRadius: 16, padding: 14, justifyContent: "space-between", gap: 8 },
  challengeCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  daysLeftPill: { backgroundColor: colors.charcoal, color: colors.yellow, fontSize: 10, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  challengeTitle: { color: colors.surface, fontSize: 15, fontWeight: "900" },
  challengeDesc: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  challengeParticipants: { flexDirection: "row", gap: 6, paddingTop: 4 },
  participantPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.charcoal, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8 },
  participantAvatar: { color: colors.teal, fontSize: 10, fontWeight: "900" },
  participantProgress: { color: colors.surface, fontSize: 10, fontWeight: "700" },
  filterRow: { flexDirection: "row", gap: 8 },
  filterChip: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, height: 38, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  filterChipActive: { backgroundColor: colors.yellow, borderColor: colors.ink },
  filterChipText: { fontSize: 11, fontWeight: "800", color: colors.muted },
  filterChipTextActive: { color: colors.ink },
  friendCard: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  userFriendCard: { borderColor: colors.teal, backgroundColor: colors.mint },
  rankMedal: { fontSize: 16, width: 24, textAlign: "center" },
  friendInfo: { flex: 1 },
  friendName: { fontSize: 14, fontWeight: "800", color: colors.ink },
  friendUser: { fontSize: 12, color: colors.muted },
  friendScore: { alignItems: "flex-end" },
  friendScoreValue: { fontSize: 16, fontWeight: "900", color: colors.ink },
  friendScoreLabel: { fontSize: 10, color: colors.muted },
  nudgeBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: colors.mint, borderWidth: 1, borderColor: colors.teal },
  nudgeBtnText: { fontSize: 11, fontWeight: "800", color: colors.teal },
  rescueBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: colors.coral },
  rescueBtnText: { fontSize: 11, fontWeight: "900", color: colors.surface },
  inviteHeroCard: { backgroundColor: colors.charcoal, borderRadius: 18, padding: 16, gap: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.teal },
  inviteHeroHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  inviteBadgeIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.teal, alignItems: "center", justifyContent: "center" },
  inviteHeroTitle: { color: colors.surface, fontSize: 15, fontWeight: "900" },
  inviteHeroSub: { color: colors.teal, fontSize: 12, fontWeight: "700" },
  inviteActionRow: { flexDirection: "row", gap: 8 },
  invitePrimaryBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 38, borderRadius: 10, backgroundColor: colors.teal },
  invitePrimaryBtnText: { color: colors.ink, fontWeight: "900", fontSize: 12 },
  inviteSecondaryBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 38, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.teal },
  inviteSecondaryBtnText: { color: colors.teal, fontWeight: "900", fontSize: 12 },
  duoCard: { width: 170, backgroundColor: colors.surface, borderRadius: 16, padding: 12, gap: 6, borderWidth: 1, borderColor: colors.line },
  duoCardRescue: { borderColor: colors.coral, backgroundColor: "#FFF5F5" },
  duoCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  duoFlameTag: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#FFEFEF", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  duoFlameText: { fontSize: 10, fontWeight: "800", color: colors.coral },
  duoName: { fontSize: 14, fontWeight: "800", color: colors.ink },
  duoStatus: { fontSize: 11, color: colors.muted },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 12, maxHeight: "90%" },
  modalTopHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontSize: 18, fontWeight: "900", color: colors.ink },
  profileBox: { alignItems: "center", gap: 8, paddingVertical: 20 },
  profileAvatarBig: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.yellow, alignItems: "center", justifyContent: "center" },
  profileAvatarBigText: { fontSize: 28, fontWeight: "900", color: colors.ink },
  profileBoxName: { fontSize: 18, fontWeight: "900", color: colors.ink },
  profileBoxEmail: { fontSize: 14, color: colors.muted },
  signOutBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 16, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: "#FEE2E2" },
  signOutBtnText: { color: colors.coral, fontWeight: "800" },
  authTabRow: { flexDirection: "row", backgroundColor: colors.canvas, borderRadius: 12, padding: 4 },
  authTabBtn: { flex: 1, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 8 },
  authTabBtnActive: { backgroundColor: colors.surface },
  authTabText: { fontWeight: "800", color: colors.muted },
  authTabTextActive: { color: colors.ink },
  primaryAuthBtn: { height: 50, borderRadius: 25, backgroundColor: colors.yellow, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 10 },
  primaryAuthBtnText: { fontWeight: "900", fontSize: 15, color: colors.ink },
  guestAuthBtn: { height: 44, alignItems: "center", justifyContent: "center" },
  guestAuthBtnText: { color: colors.muted, fontWeight: "800" },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  catChip: { width: "31%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, height: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.canvas },
  catChipActive: { backgroundColor: colors.yellow, borderColor: colors.ink },
  catChipText: { fontSize: 12, fontWeight: "800", color: colors.muted },
  catChipTextActive: { color: colors.ink },
  presetGoalRow: { flexDirection: "row", gap: 8 },
  presetGoalChip: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center", backgroundColor: colors.canvas },
  presetGoalChipActive: { backgroundColor: colors.yellow, borderColor: colors.ink },
  presetGoalText: { fontSize: 12, fontWeight: "800", color: colors.muted },
  presetGoalTextActive: { color: colors.ink },
  routineRunnerShell: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: 16 },
  routineRunnerHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12 },
  routineRunnerTitle: { fontSize: 17, fontWeight: "900", color: colors.ink },
  finishRoutinePill: { backgroundColor: colors.teal, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12 },
  finishRoutinePillText: { color: colors.surface, fontWeight: "900" },
  timerDisplayCard: { backgroundColor: colors.ink, borderRadius: 20, padding: 24, alignItems: "center", gap: 8, marginVertical: 12 },
  timerSubLabel: { color: colors.muted, fontSize: 12, fontWeight: "800" },
  timerBigText: { color: colors.yellow, fontSize: 52, fontWeight: "900" },
  timerControlBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 16 },
  timerControlBtnText: { fontWeight: "900", color: colors.ink },
  exerciseListHeader: { fontSize: 16, fontWeight: "900", color: colors.ink, marginVertical: 8 },
  exerciseRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, marginBottom: 8 },
  exerciseRowDone: { backgroundColor: colors.mint, borderColor: colors.teal },
  exerciseName: { fontSize: 15, fontWeight: "800", color: colors.ink },
  exerciseNameDone: { textDecorationLine: "line-through", color: colors.muted },
  exerciseTarget: { fontSize: 12, color: colors.muted },
  tabBar: { position: "absolute", left: 14, right: 14, bottom: 14, minHeight: 72, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 8 },
  tabButton: { width: 61, height: 56, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  snapTab: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.yellow, borderWidth: 2, borderColor: colors.ink },
  tabButtonActive: { backgroundColor: colors.mint },
  tabLabel: { marginTop: 4, color: colors.muted, fontSize: 10, fontWeight: "800" },
  tabLabelActive: { color: colors.ink },
  reviewImage: { width: "100%", height: 200, borderRadius: 12 }
});

// Mock screen title & review component
function AnalysisReviewScreen(props: {
  log: FoodLog;
  onDone: () => void;
  onEdit: () => void;
  onShare: () => void;
}) {
  return (
    <SmoothScrollView contentContainerStyle={styles.content}>
      <View style={styles.actionCard}>
        <Text style={styles.sectionTitle}>{props.log.analysis.title}</Text>
        <Text style={styles.logSub}>Confidence: {props.log.analysis.confidence}%</Text>
        <Image source={{ uri: props.log.imageUri }} style={styles.reviewImage} />

        <Text style={styles.inputLabel}>Estimated Totals</Text>
        <Text style={styles.logTitle}>
          {props.log.analysis.totals.calories} kcal | {props.log.analysis.totals.protein}g P | {props.log.analysis.totals.carbs}g C | {props.log.analysis.totals.fat}g F
        </Text>

        <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
          <Pressable style={styles.secondaryPickButton} onPress={props.onShare}>
            <Ionicons name="share-social" size={18} color={colors.ink} />
            <Text style={styles.pickButtonText}>Share to Feed</Text>
          </Pressable>
          <Pressable style={styles.primaryAnalyzeButton} onPress={props.onDone}>
            <Text style={styles.analyzeButtonText}>Save to Today</Text>
          </Pressable>
        </View>
      </View>
    </SmoothScrollView>
  );
}
