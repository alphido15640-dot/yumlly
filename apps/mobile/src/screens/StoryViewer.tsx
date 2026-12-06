import { Ionicons } from "../components/Icon";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api/client";
import type { StoryGroup } from "../api/types";
import { SafetySheet } from "../components/SafetySheet";
import { SnapVisual } from "../components/SnapVisual";
import { Avatar } from "../components/ui";
import { timeAgo } from "../lib/date";
import { useNav } from "../state/nav";
import { useSession } from "../state/session";
import { colors, radius, REACTIONS } from "../theme";

const DURATION = 5000;

export function StoryViewer({ params }: { params: { groups: StoryGroup[]; startIndex: number } }) {
  const nav = useNav();
  const { bump } = useSession();
  const [g, setG] = useState(params.startIndex);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [safety, setSafety] = useState(false);
  const [viewers, setViewers] = useState<number | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const group = params.groups[g];
  const snap = group?.snaps[i];

  function next() {
    if (!group) return;
    if (i < group.snaps.length - 1) setI(i + 1);
    else if (g < params.groups.length - 1) {
      setG(g + 1);
      setI(0);
    } else close();
  }
  function prev() {
    if (i > 0) setI(i - 1);
    else if (g > 0) {
      setG(g - 1);
      setI(0);
    }
  }
  function close() {
    bump();
    nav.pop();
  }

  useEffect(() => {
    if (!snap) return;
    if (!snap.isMine && !snap.viewed) api.viewSnap(snap.id).catch(() => undefined);
    setViewers(null);
    if (snap.isMine) api.viewers(snap.id).then((r) => setViewers(r.viewers.length)).catch(() => undefined);
  }, [snap]);

  useEffect(() => {
    if (!snap || paused) return;
    progress.setValue(0);
    const anim = Animated.timing(progress, { toValue: 1, duration: DURATION, useNativeDriver: false });
    anim.start(({ finished }) => finished && next());
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap?.id, paused]);

  if (!group || !snap) return null;

  return (
    <View style={styles.root}>
      <View style={StyleSheet.absoluteFill}>
        <SnapVisual kind={snap.kind} imageUri={snap.imageUrl} caption={snap.caption} stats={snap.stats} style={styles.visual} big />
      </View>
      <LinearGradient colors={["rgba(0,0,0,0.55)", "rgba(0,0,0,0)"]} style={styles.topShade} pointerEvents="none" />
      <View style={styles.tapRow}>
        <Pressable style={{ flex: 1 }} onPress={prev} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} accessibilityLabel="Previous" />
        <Pressable style={{ flex: 2 }} onPress={next} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} accessibilityLabel="Next" />
      </View>
      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.bars} pointerEvents="none">
          {group.snaps.map((s, idx) => (
            <View key={s.id} style={styles.barTrack}>
              <Animated.View
                style={[
                  styles.barFill,
                  { width: idx < i ? "100%" : idx === i ? progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) : "0%" }
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.head}>
          <Avatar user={group.user} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{group.isMine ? "Your story" : group.user.displayName}</Text>
            <Text style={styles.sub}>{timeAgo(snap.createdAt)}{group.user.streak > 0 ? ` · ${group.user.streak}-day streak` : ""}</Text>
          </View>
          {!snap.isMine && (
            <Pressable onPress={() => { setPaused(true); setSafety(true); }} hitSlop={12} accessibilityRole="button" accessibilityLabel="Report or block">
              <Ionicons name="ellipsis-horizontal" size={24} color={colors.white} />
            </Pressable>
          )}
          <Pressable onPress={close} hitSlop={12} accessibilityLabel="Close story">
            <Ionicons name="close" size={28} color={colors.white} />
          </Pressable>
        </View>
        <View style={{ flex: 1 }} pointerEvents="none" />
        <View style={styles.bottom}>
          {!!snap.caption && (snap.imageUrl || snap.stats.title) && <Text style={styles.caption}>{snap.caption}</Text>}
          {snap.isMine ? (
            <View style={styles.viewers}>
              <Ionicons name="eye" size={18} color={colors.white} />
              <Text style={styles.sub}>{viewers ?? "…"} viewed</Text>
            </View>
          ) : (
            <View style={styles.reactRow}>
              {REACTIONS.map((r) => (
                <Pressable
                  key={r.key}
                  style={[styles.react, snap.myReaction === r.key && { backgroundColor: colors.white }]}
                  onPress={async () => {
                    try {
                      await api.react(snap.id, r.key);
                      nav.toast(`Reacted to ${group.user.displayName}'s story`);
                    } catch (err) {
                      nav.toast((err as Error).message, "bad");
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={r.label}
                >
                  <Ionicons name={snap.myReaction === r.key ? r.active : r.icon} size={22} color={snap.myReaction === r.key ? colors.ink : colors.white} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </SafeAreaView>
      <SafetySheet
        target={safety ? { type: "snap", id: snap.id, user: group.user } : null}
        onClose={() => {
          setSafety(false);
          setPaused(false);
        }}
        onBlocked={close}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black },
  visual: { aspectRatio: undefined, flex: 1, borderRadius: 0 },
  tapRow: { ...StyleSheet.absoluteFillObject, flexDirection: "row" },
  topShade: { position: "absolute", top: 0, left: 0, right: 0, height: 140 },
  overlay: { flex: 1 },
  bars: { flexDirection: "row", gap: 4, paddingHorizontal: 10, paddingTop: 8 },
  barTrack: { flex: 1, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.35)", overflow: "hidden" },
  barFill: { height: 3, backgroundColor: colors.white },
  head: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  name: { color: colors.white, fontWeight: "600", fontSize: 15 },
  sub: { color: "rgba(255,255,255,0.75)", fontWeight: "400", fontSize: 12 },
  bottom: { padding: 16, paddingBottom: 30, gap: 12 },
  caption: { color: colors.white, fontSize: 16, fontWeight: "500", textAlign: "center", backgroundColor: "rgba(0,0,0,0.5)", padding: 12, borderRadius: radius.md, overflow: "hidden" },
  viewers: { flexDirection: "row", gap: 6, alignItems: "center", alignSelf: "center" },
  reactRow: { flexDirection: "row", justifyContent: "space-between", borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", borderRadius: radius.lg, padding: 6 },
  react: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" }
});
