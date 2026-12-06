import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Platform, StyleSheet, Text, View } from "react-native";
import type { Rewards } from "../api/types";
import { onRewards } from "../lib/rewards";
import { colors, font, radius } from "../theme";
import { Ionicons } from "./Icon";
import { Mascot } from "./Mascot";
import { Button } from "./ui";

const native = Platform.OS !== "web";
const MUTED = "#A1A1A6";

/**
 * Shows what the user just earned. A small "+10 XP" pill for everyday rewards, and a full
 * screen moment (in the black of the logo) for a level, a streak milestone, a badge or a freeze.
 */
export function RewardsHost() {
  const [pill, setPill] = useState<Rewards | null>(null);
  const [moment, setMoment] = useState<Rewards | null>(null);
  const rise = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () =>
      onRewards((r) => {
        if (r.level || r.badges.length || r.milestone || r.freezeEarned) {
          setMoment(r);
          return;
        }
        if (r.xp <= 0) return;
        setPill(r);
        clearTimeout(hideTimer.current);
        rise.setValue(0);
        Animated.timing(rise, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
        hideTimer.current = setTimeout(() => {
          Animated.timing(rise, { toValue: 0, duration: 220, useNativeDriver: native }).start(() => setPill(null));
        }, 2400);
      }),
    [rise]
  );

  const title = moment?.milestone
    ? `${moment.milestone.days}-day streak`
    : moment?.level
      ? `Level ${moment.level}`
      : moment?.badges.length
        ? "Badge earned"
        : "Streak freeze earned";
  const subtitle = moment?.milestone
    ? `You have grown a ${moment.milestone.tier}.`
    : moment?.level
      ? "Keep logging to reach the next one."
      : moment?.badges.length
        ? moment.badges.map((b) => b.name).join(", ")
        : "Seven days in a row earns a freeze.";

  return (
    <>
      {pill && (
        <Animated.View
          pointerEvents="none"
          style={[styles.pill, { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] }]}
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.pillXp}>+{pill.xp} XP</Text>
          <Text style={styles.pillLabel} numberOfLines={1}>{pill.items[0]?.label}</Text>
        </Animated.View>
      )}

      <Modal visible={!!moment} transparent animationType="fade" onRequestClose={() => setMoment(null)}>
        <View style={styles.backdrop}>
          <View style={styles.card} accessibilityViewIsModal>
            <Mascot mood="happy" size={84} color={colors.white} />
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>

            <View style={styles.lines}>
              {moment?.items.map((item, i) => (
                <View key={i} style={styles.line}>
                  <Text style={styles.lineText}>{item.label}</Text>
                  <Text style={styles.lineXp}>+{item.xp} XP</Text>
                </View>
              ))}
              {moment?.badges.length && (moment.milestone || moment.level) ? (
                <View style={styles.line}>
                  <Ionicons name="ribbon-outline" size={14} color={colors.white} />
                  <Text style={[styles.lineText, { flex: 1, marginLeft: 8 }]}>{moment.badges.map((b) => b.name).join(", ")}</Text>
                </View>
              ) : null}
              {moment?.freezeEarned && moment.milestone ? (
                <View style={styles.line}>
                  <Ionicons name="snow-outline" size={14} color={colors.white} />
                  <Text style={[styles.lineText, { flex: 1, marginLeft: 8 }]}>Streak freeze earned</Text>
                </View>
              ) : null}
            </View>

            <Button title="Continue" variant="inverse" onPress={() => setMoment(null)} style={{ alignSelf: "stretch", marginTop: 22 }} />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: "absolute", alignSelf: "center", top: 48, flexDirection: "row", alignItems: "center", gap: 10, maxWidth: "88%",
    backgroundColor: colors.ink, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 10
  },
  pillXp: { color: colors.white, fontWeight: "700", fontSize: 14, fontVariant: ["tabular-nums"] },
  pillLabel: { color: MUTED, fontSize: 13, flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.72)", alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 380, backgroundColor: colors.ink, borderRadius: radius.xl, padding: 28, alignItems: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
  title: { ...font.h1, color: colors.white, marginTop: 18, textAlign: "center" },
  subtitle: { color: MUTED, fontSize: 15, textAlign: "center", marginTop: 6 },
  lines: { alignSelf: "stretch", marginTop: 18, gap: 2 },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.2)" },
  lineText: { color: colors.white, fontSize: 14 },
  lineXp: { color: MUTED, fontSize: 14, fontVariant: ["tabular-nums"] }
});
