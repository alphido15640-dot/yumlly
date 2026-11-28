import { Ionicons } from "../components/Icon";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ServerAddress } from "../components/ServerAddress";
import { Button, FadeIn, type IconName } from "../components/ui";
import { colors, font, radius } from "../theme";

const POINTS: Array<{ icon: IconName; title: string; body: string }> = [
  { icon: "scan-outline", title: "Photograph your meal", body: "AI identifies each food and estimates portions." },
  { icon: "analytics-outline", title: "See what it means", body: "Calories, macros and guidance tailored to your goal." },
  { icon: "people-outline", title: "Stay consistent together", body: "Share progress and keep streaks with friends." }
];

export function WelcomeScreen({ onStart, onLogin }: { onStart: () => void; onLogin: () => void }) {
  return (
    <SafeAreaView style={styles.wrap}>
      <View style={styles.inner}>
        <FadeIn>
          <Text style={styles.logo}>Yumlly</Text>
          <Text style={styles.tagline}>Nutrition and fitness,{"\n"}tracked with a photo.</Text>
        </FadeIn>

        <FadeIn delay={120} style={styles.preview}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={font.label}>Lunch · 12:40</Text>
            <View style={styles.score}>
              <Text style={styles.scoreText}>8.2</Text>
            </View>
          </View>
          <Text style={[font.h2, { marginTop: 10 }]}>Paneer tikka bowl</Text>
          <View style={styles.macros}>
            <Macro label="Calories" value="520" />
            <Macro label="Protein" value="34 g" />
            <Macro label="Carbs" value="48 g" />
            <Macro label="Fat" value="19 g" />
          </View>
          <View style={styles.insight}>
            <Ionicons name="information-circle-outline" size={16} color={colors.ink2} />
            <Text style={[font.small, { color: colors.ink2, flex: 1 }]}>Covers 40% of today's protein target.</Text>
          </View>
        </FadeIn>

        <View style={{ gap: 18, marginTop: 32 }}>
          {POINTS.map((p, i) => (
            <FadeIn key={p.title} delay={200 + i * 70} style={styles.point}>
              <Ionicons name={p.icon} size={20} color={colors.ink} />
              <View style={{ flex: 1 }}>
                <Text style={font.h3}>{p.title}</Text>
                <Text style={[font.small, { marginTop: 2 }]}>{p.body}</Text>
              </View>
            </FadeIn>
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        <Button title="Get started" onPress={onStart} />
        <Button title="I already have an account" variant="ghost" onPress={onLogin} />
        <ServerAddress compact />
      </View>
    </SafeAreaView>
  );
}

function Macro({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[font.number, { fontSize: 17 }]}>{value}</Text>
      <Text style={[font.small, { fontSize: 11, marginTop: 2 }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24, justifyContent: "space-between" },
  inner: { paddingTop: 36, width: "100%", maxWidth: 440, alignSelf: "center" },
  logo: { fontSize: 22, fontWeight: "700", letterSpacing: -0.6, color: colors.ink },
  tagline: { fontSize: 32, fontWeight: "700", letterSpacing: -1, color: colors.ink, marginTop: 28, lineHeight: 38 },
  preview: { marginTop: 32, borderWidth: 1, borderColor: colors.line, borderRadius: radius.xl, padding: 18 },
  score: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  scoreText: { fontSize: 12, fontWeight: "600", color: colors.ink, fontVariant: ["tabular-nums"] },
  macros: { flexDirection: "row", marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line },
  insight: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 14, backgroundColor: colors.surface, borderRadius: radius.md, padding: 10 },
  point: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  actions: { gap: 6, width: "100%", maxWidth: 440, alignSelf: "center", paddingBottom: 12 }
});
