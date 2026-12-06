import { Ionicons } from "./src/components/Icon";
import { Logo } from "./src/components/Logo";
import { RewardsHost } from "./src/components/RewardsHost";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { onNotificationOpened } from "./src/lib/push";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import type { IconName } from "./src/components/ui";
import { ActivityScreen } from "./src/screens/ActivityScreen";
import { AddFoodScreen } from "./src/screens/AddFoodScreen";
import { AnalysisScreen } from "./src/screens/AnalysisScreen";
import { CommentsScreen } from "./src/screens/CommentsScreen";
import { FeedScreen } from "./src/screens/FeedScreen";
import { FriendsScreen } from "./src/screens/FriendsScreen";
import { GameScreen } from "./src/screens/GameScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { NotificationsScreen } from "./src/screens/NotificationsScreen";
import { OnboardingScreen } from "./src/screens/OnboardingScreen";
import { ProductScreen } from "./src/screens/ProductScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { ProgressScreen } from "./src/screens/ProgressScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { ShareScreen } from "./src/screens/ShareScreen";
import { SnapScreen } from "./src/screens/SnapScreen";
import { StoryViewer } from "./src/screens/StoryViewer";
import { TodayScreen } from "./src/screens/TodayScreen";
import { WelcomeScreen } from "./src/screens/WelcomeScreen";
import { NavProvider, useNav, type Route, type Tab } from "./src/state/nav";
import { SessionProvider, useSession } from "./src/state/session";
import { StepsProvider } from "./src/state/steps";
import { colors, motion } from "./src/theme";

export default function App() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <KeyedNav />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

/** Fresh navigation state (tab + screen stack) for every signed-in user. */
function KeyedNav() {
  const { status, me } = useSession();
  return (
    <NavProvider key={status === "signedIn" ? (me?.id ?? "user") : status}>
      <StatusBar style="dark" />
      <Root />
    </NavProvider>
  );
}

function Root() {
  const { status } = useSession();
  if (status === "loading") {
    return (
      <View style={[styles.fill, { alignItems: "center", justifyContent: "center", backgroundColor: colors.ink }]}>
        <StatusBar style="light" />
        <Logo layout="stacked" width={176} />
        <ActivityIndicator color={colors.faint} style={{ marginTop: 28 }} />
      </View>
    );
  }
  if (status === "signedOut") return <AuthFlow />;
  return (
    <StepsProvider>
      <MainApp />
    </StepsProvider>
  );
}

function AuthFlow() {
  const [screen, setScreen] = useState<"welcome" | "onboarding" | "login">("welcome");
  if (screen === "onboarding") return <OnboardingScreen onBack={() => setScreen("welcome")} />;
  if (screen === "login") return <LoginScreen onBack={() => setScreen("welcome")} />;
  return <WelcomeScreen onStart={() => setScreen("onboarding")} onLogin={() => setScreen("login")} />;
}

function MainApp() {
  const { tab, stack, push, setTab, popToTabs } = useNav();
  const top = stack[stack.length - 1];

  // Deep links from push notifications.
  useEffect(
    () =>
      onNotificationOpened((data) => {
        if ((data.type === "reaction" || data.type === "comment") && data.snapId) {
          popToTabs();
          push({ name: "comments", params: { snapId: data.snapId } });
        } else if (data.type === "friend_request") popToTabs("friends");
        else if (data.type === "friend_accepted" && data.username) {
          popToTabs();
          push({ name: "profile", params: { username: data.username } });
        } else if (data.type === "nudge" || data.type === "streak" || data.type === "reminder_meals") popToTabs("snap");
        else setTab("today");
      }),
    [push, setTab, popToTabs]
  );

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <View style={styles.fill}>
        {tab === "today" && <TodayScreen />}
        {tab === "feed" && <FeedScreen />}
        {tab === "snap" && <SnapScreen />}
        {tab === "friends" && <FriendsScreen />}
        {tab === "me" && <ProgressScreen />}
      </View>
      {tab !== "snap" && <TabBar />}
      {top && (
        <SlideIn key={stack.length} immersive={top.name === "story" || top.name === "scanner"}>
          <RouteView route={top} />
        </SlideIn>
      )}
      <RewardsHost />
    </View>
  );
}

/** Pushed screens fade in and rise slightly; immersive screens (stories, camera) only fade. */
function SlideIn({ children, immersive }: { children: React.ReactNode; immersive?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: motion.base, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }).start();
  }, [v]);
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: immersive ? colors.black : colors.bg, opacity: v },
        !immersive && { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }
      ]}
    >
      {children}
    </Animated.View>
  );
}

function RouteView({ route }: { route: Route }) {
  switch (route.name) {
    case "analysis":
      return <AnalysisScreen params={route.params} />;
    case "addFood":
      return <AddFoodScreen params={route.params} />;
    case "story":
      return <StoryViewer params={route.params} />;
    case "comments":
      return <CommentsScreen params={route.params} />;
    case "profile":
      return <ProfileScreen params={route.params} />;
    case "notifications":
      return <NotificationsScreen />;
    case "share":
      return <ShareScreen params={route.params} />;
    case "activity":
      return <ActivityScreen params={route.params} />;
    case "game":
      return <GameScreen />;
    case "settings":
      return <SettingsScreen />;
    case "scanner":
      return <SnapScreen initialMode="barcode" asRoute mealType={route.params.mealType} day={route.params.day} />;
    case "product":
      return <ProductScreen params={route.params} />;
  }
}

const TABS: Array<{ key: Tab; label: string; icon: IconName; active: IconName }> = [
  { key: "today", label: "Today", icon: "grid-outline", active: "grid" },
  { key: "feed", label: "Feed", icon: "albums-outline", active: "albums" },
  { key: "snap", label: "Snap", icon: "scan-outline", active: "scan" },
  { key: "friends", label: "Friends", icon: "people-outline", active: "people" },
  { key: "me", label: "Profile", icon: "person-outline", active: "person" }
];

function TabBar() {
  const { tab, setTab } = useNav();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.tabInner}>
        {TABS.map((t) => {
          const active = tab === t.key;
          if (t.key === "snap") {
            return (
              <View key={t.key} style={styles.tab}>
                <Pressable onPress={() => setTab("snap")} style={({ pressed }) => [styles.snapBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel="Snap a meal">
                  <Ionicons name="add" size={26} color={colors.white} />
                </Pressable>
              </View>
            );
          }
          return (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={t.label}>
              <Ionicons name={active ? t.active : t.icon} size={22} color={active ? colors.ink : colors.faint} />
              <Text style={[styles.tabLabel, active && { color: colors.ink }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tabBar: { backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 8 },
  tabInner: { flexDirection: "row", alignItems: "center", width: "100%", maxWidth: 560, alignSelf: "center" },
  tab: { flex: 1, alignItems: "center", gap: 3, paddingVertical: 2 },
  tabLabel: { fontSize: 10, fontWeight: "500", color: colors.muted, letterSpacing: 0.2 },
  snapBtn: { width: 48, height: 40, borderRadius: 12, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }
});
