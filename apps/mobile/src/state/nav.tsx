import { Ionicons } from "../components/Icon";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Animated, BackHandler, Platform, StyleSheet, Text, View } from "react-native";
import type { Analysis, MealType, SnapKind, StoryGroup } from "../api/types";
import { colors, radius } from "../theme";

export type Tab = "today" | "feed" | "snap" | "friends" | "me";

export type Route =
  | { name: "analysis"; params: { imageUri?: string; imageBase64?: string; note?: string; mealType?: MealType; day?: string; review?: boolean } }
  | { name: "addFood"; params: { mealType: MealType; day: string } }
  | { name: "story"; params: { groups: StoryGroup[]; startIndex: number } }
  | { name: "comments"; params: { snapId: string } }
  | { name: "profile"; params: { username: string } }
  | { name: "notifications" }
  | {
      name: "share";
      params: {
        kind: SnapKind;
        imageUri?: string;
        imageBase64?: string;
        imageUrl?: string | null;
        mealId?: string;
        analysis?: Analysis;
        previewStats?: Record<string, string | number>;
        caption?: string;
      };
    }
  | { name: "activity"; params: { day: string } }
  | { name: "scanner"; params: { mealType?: MealType; day?: string } }
  | { name: "product"; params: { code: string; mealType?: MealType; day?: string } }
  | { name: "game" }
  | { name: "settings" };

type NavState = {
  tab: Tab;
  setTab: (t: Tab) => void;
  stack: Route[];
  push: (r: Route) => void;
  pop: () => void;
  replace: (r: Route) => void;
  popToTabs: (tab?: Tab) => void;
  toast: (message: string, tone?: "good" | "bad" | "info") => void;
};

const NavContext = createContext<NavState | null>(null);

export function NavProvider({ children }: { children: React.ReactNode }) {
  const [tab, setTab] = useState<Tab>("today");
  const [stack, setStack] = useState<Route[]>([]);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: string } | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const push = useCallback((r: Route) => setStack((s) => [...s, r]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);
  const popToTabs = useCallback((t?: Tab) => {
    setStack([]);
    if (t) setTab(t);
  }, []);

  const toast = useCallback(
    (text: string, tone: "good" | "bad" | "info" = "info") => {
      if (timer.current) clearTimeout(timer.current);
      setToastMsg({ text, tone });
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== "web" }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: Platform.OS !== "web" }).start(() => setToastMsg(null));
      }, 2600);
    },
    [opacity]
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length) {
        pop();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, pop]);

  const value = useMemo(() => ({ tab, setTab, stack, push, pop, replace, popToTabs, toast }), [tab, stack, push, pop, replace, popToTabs, toast]);

  return (
    <NavContext.Provider value={value}>
      {children}
      {toastMsg && (
        <Animated.View
          pointerEvents="none"
          style={[styles.toast, { opacity, transform: [{ translateY: opacity.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}
        >
          <View style={styles.toastInner}>
            <Ionicons
              name={toastMsg.tone === "bad" ? "alert-circle-outline" : "checkmark-circle-outline"}
              size={17}
              color={toastMsg.tone === "bad" ? "#FF8A80" : colors.white}
            />
            <Text style={styles.toastText}>{toastMsg.text}</Text>
          </View>
        </Animated.View>
      )}
    </NavContext.Provider>
  );
}

export function useNav() {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error("useNav outside NavProvider");
  return ctx;
}

const styles = StyleSheet.create({
  toast: { position: "absolute", left: 16, right: 16, bottom: 110, alignItems: "center", zIndex: 1000 },
  toastInner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.ink, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.md, maxWidth: 440 },
  toastText: { color: colors.white, fontWeight: "500", fontSize: 14, flexShrink: 1 }
});
