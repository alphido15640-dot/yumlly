import { Ionicons } from "./Icon";
import React from "react";
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { mediaUrl } from "../api/client";
import type { SnapKind } from "../api/types";
import { colors, font, radius, SNAP_KIND } from "../theme";

/** The visual part of a snap: a photo with a stats caption bar, or a typographic card when there's no photo. */
export function SnapVisual({
  kind,
  imageUri,
  caption,
  stats,
  style,
  big
}: {
  kind: SnapKind;
  imageUri?: string | null;
  caption?: string;
  stats: Record<string, any>;
  style?: StyleProp<ViewStyle>;
  big?: boolean;
}) {
  const uri = mediaUrl(imageUri);
  const meta = SNAP_KIND[kind] ?? SNAP_KIND.moment;
  const line = statsLine(kind, stats);

  if (uri) {
    return (
      <View style={[styles.box, style]}>
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        {(line || stats.title) && (
          <View style={[styles.bar, big && { bottom: 96 }]}>
            {stats.title ? <Text style={styles.barTitle} numberOfLines={1}>{String(stats.title)}</Text> : null}
            {line && <Text style={styles.barText}>{line}</Text>}
          </View>
        )}
      </View>
    );
  }

  const heading = stats.title ? String(stats.title) : caption || meta.label;
  return (
    <View style={[styles.box, styles.card, big && styles.cardBig, style]}>
      <View style={styles.kind}>
        <Ionicons name={meta.icon} size={14} color={big ? colors.white : colors.ink2} />
        <Text style={[font.label, big && { color: "#B9B9BE" }]}>{meta.label}</Text>
      </View>
      <Text style={[styles.heading, big && { color: colors.white, fontSize: 30 }]} numberOfLines={big ? 5 : 4}>
        {heading}
      </Text>
      {line && <Text style={[styles.stats, big && { color: "#D6D6DA" }]}>{line}</Text>}
    </View>
  );
}

export function statsLine(kind: SnapKind, s: Record<string, any>): string | null {
  if (!s) return null;
  if (kind === "meal" && s.calories != null) {
    const parts = [`${Math.round(s.calories)} kcal`];
    if (s.protein != null) parts.push(`${Math.round(s.protein)} g protein`);
    if (s.healthScore) parts.push(`score ${s.healthScore}/10`);
    return parts.join("  ·  ");
  }
  if ((kind === "workout" || s.workout) && (s.minutes || s.calories)) {
    const parts = [s.workout ?? "Workout"];
    if (s.minutes) parts.push(`${s.minutes} min`);
    if (s.calories) parts.push(`${s.calories} kcal`);
    return parts.join("  ·  ");
  }
  if (kind === "progress" && s.metric) {
    return s.from != null && s.to != null ? `${s.metric}: ${s.from} → ${s.to}` : String(s.metric);
  }
  return null;
}

const styles = StyleSheet.create({
  box: { width: "100%", aspectRatio: 4 / 5, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surface },
  card: { padding: 22, justifyContent: "flex-end", gap: 10 },
  cardBig: { backgroundColor: colors.ink, borderRadius: 0, padding: 28, paddingBottom: 140 },
  kind: { flexDirection: "row", alignItems: "center", gap: 6, position: "absolute", top: 20, left: 22 },
  heading: { fontSize: 24, fontWeight: "600", letterSpacing: -0.5, color: colors.ink, lineHeight: 30 },
  stats: { fontSize: 13, fontWeight: "500", color: colors.ink2, fontVariant: ["tabular-nums"] },
  bar: { position: "absolute", left: 12, right: 12, bottom: 12, backgroundColor: "rgba(11,11,12,0.78)", borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 },
  barTitle: { fontWeight: "600", fontSize: 15, color: colors.white },
  barText: { fontWeight: "500", fontSize: 12, color: "#D6D6DA", marginTop: 2, fontVariant: ["tabular-nums"] }
});
