import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Game } from "../api/types";
import { addDays, todayStr } from "../lib/date";
import { colors, font, radius } from "../theme";
import { Ionicons } from "./Icon";
import { Mascot, type Mood } from "./Mascot";
import { ProgressBar, type IconName } from "./ui";

const GOAL_ICON: Record<string, IconName> = { meals: "restaurant-outline", water: "water-outline", move: "walk-outline" };
const MUTED = "#A1A1A6";
const TRACK = "rgba(255,255,255,0.18)";

/** How the apple looks, given what happened to the streak. */
export function moodFor(game: Game): Mood {
  const { streak, freezeHistory } = { streak: game.streak, freezeHistory: game.freezeHistory };
  if (streak.current === 0) return streak.longest > 0 ? "sad" : "sleepy";
  if (streak.activeToday) return "happy";
  if (freezeHistory[0]?.day === addDays(todayStr(), -1)) return "frozen";
  return "worried";
}

export function streakLine(game: Game) {
  const { streak } = game;
  if (streak.current === 0) return streak.longest > 0 ? "Log a meal to start a new streak" : "Log a meal to start your streak";
  if (streak.activeToday) return streak.nextTier ? `${streak.tier} · ${streak.nextTier.at - streak.current} to ${streak.nextTier.name}` : `${streak.tier} · the top tier`;
  if (moodFor(game) === "frozen") return "A freeze saved your streak. Log a meal today.";
  return `${streak.tier} · log a meal to keep it`;
}

/** The game at a glance, in the black of the Yumlly logo. Tap it for badges, freezes and levels. */
export function GameCard({ game, onPress }: { game: Game; onPress: () => void }) {
  const { streak, xp, goals } = game;
  const levelSpan = xp.nextLevelAt - xp.levelFloor;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Open your progress" style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }]}>
      <View style={styles.top}>
        <Mascot mood={moodFor(game)} size={46} color={colors.white} />
        <View style={{ flex: 1 }}>
          <Text style={styles.big}>
            {streak.current}
            <Text style={styles.bigUnit}> day streak</Text>
          </Text>
          <Text style={styles.sub} numberOfLines={2}>{streakLine(game)}</Text>
        </View>
        <View style={styles.pills}>
          <View style={styles.pill} accessibilityLabel={`${streak.freezes} streak freezes`}>
            <Ionicons name="snow-outline" size={13} color={colors.white} />
            <Text style={styles.pillText}>{streak.freezes}</Text>
          </View>
          <View style={styles.pill} accessibilityLabel={`Level ${xp.level}`}>
            <Text style={styles.pillText}>Lv {xp.level}</Text>
          </View>
        </View>
      </View>

      <View style={{ marginTop: 14, gap: 6 }}>
        <ProgressBar value={xp.total - xp.levelFloor} max={levelSpan} color={colors.white} track={TRACK} height={4} />
        <View style={styles.row}>
          <Text style={styles.small}>{xp.total.toLocaleString()} XP</Text>
          <Text style={styles.small}>{(xp.nextLevelAt - xp.total).toLocaleString()} to level {xp.level + 1}</Text>
        </View>
      </View>

      <View style={styles.goals}>
        {goals.items.map((g) => (
          <View key={g.id} style={styles.goal} accessibilityLabel={`${g.label}: ${g.detail}${g.done ? ", done" : ""}`}>
            <View style={[styles.goalIcon, g.done && styles.goalDone]}>
              <Ionicons name={g.done ? "checkmark" : GOAL_ICON[g.id]} size={15} color={g.done ? colors.ink : colors.white} />
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={styles.goalText} numberOfLines={1}>{g.id === "meals" ? "Meals" : g.id === "water" ? "Water" : "Move"}</Text>
              <ProgressBar value={g.progress} max={1} color={colors.white} track={TRACK} height={3} />
            </View>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: 18, marginBottom: 16 },
  top: { flexDirection: "row", alignItems: "center", gap: 14 },
  big: { ...font.number, fontSize: 30, color: colors.white },
  bigUnit: { fontSize: 14, fontWeight: "400", color: MUTED },
  sub: { color: MUTED, fontSize: 13, marginTop: 1 },
  pills: { gap: 6, alignItems: "flex-end" },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { color: colors.white, fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  row: { flexDirection: "row", justifyContent: "space-between" },
  small: { color: MUTED, fontSize: 12, fontVariant: ["tabular-nums"] },
  goals: { flexDirection: "row", gap: 12, marginTop: 16, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.2)" },
  goal: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  goalIcon: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", alignItems: "center", justifyContent: "center" },
  goalDone: { backgroundColor: colors.white, borderColor: colors.white },
  goalText: { color: colors.white, fontSize: 12, fontWeight: "500" }
});
