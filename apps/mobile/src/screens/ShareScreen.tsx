import { Ionicons } from "../components/Icon";
import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api/client";
import type { Analysis, SnapKind } from "../api/types";
import { SnapVisual } from "../components/SnapVisual";
import { Button, Chip, Divider, Field, IconButton } from "../components/ui";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font, radius } from "../theme";

const WORKOUTS = [
  { kind: "strength", label: "Strength" },
  { kind: "run", label: "Run" },
  { kind: "walk", label: "Walk" },
  { kind: "hiit", label: "HIIT" },
  { kind: "yoga", label: "Yoga" },
  { kind: "cycle", label: "Cycle" },
  { kind: "sport", label: "Sport" }
];

const TITLES: Record<SnapKind, string> = { meal: "Share meal", workout: "Share workout", progress: "Share progress", moment: "Share update" };

export function ShareScreen({
  params
}: {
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
}) {
  const nav = useNav();
  const { bump } = useSession();
  const friends = useApi(() => api.friends(), []);
  const kind = params.kind;
  const [caption, setCaption] = useState(params.caption ?? "");
  const [toFeed, setToFeed] = useState(true);
  const [toStory, setToStory] = useState(true);
  const [workout, setWorkout] = useState("strength");
  const [minutes, setMinutes] = useState("45");
  const [metric, setMetric] = useState("");
  const [busy, setBusy] = useState(false);

  const a = params.analysis;
  const previewStats: Record<string, any> = params.previewStats
    ? params.previewStats
    : kind === "meal" && a
      ? { title: a.title, calories: a.totals.calories, protein: a.totals.protein, healthScore: a.healthScore }
      : kind === "workout"
        ? { workout: WORKOUTS.find((w) => w.kind === workout)?.label, minutes: Number(minutes) || undefined }
        : kind === "progress" && metric
          ? { metric }
          : {};

  const atRiskDuos = (friends.data?.friends ?? []).filter((f) => f.duo.current > 0 && !f.duo.meToday);

  async function send() {
    setBusy(true);
    try {
      const stats: Record<string, string | number | string[]> = {};
      if (kind === "workout") {
        stats.workout = WORKOUTS.find((w) => w.kind === workout)?.label ?? "Workout";
        const mins = Number(minutes) || 0;
        if (mins > 0) {
          stats.minutes = mins;
          const { activity } = await api.logActivity({ kind: workout, minutes: mins });
          stats.calories = activity.calories;
        }
      }
      if (kind === "progress" && metric.trim()) stats.metric = metric.trim();
      await api.createSnap({
        kind,
        image: params.imageBase64,
        imageUrl: params.imageBase64 ? undefined : params.imageUrl,
        caption: caption.trim(),
        mealId: params.mealId,
        stats,
        toFeed,
        toStory
      });
      bump();
      const kept = atRiskDuos.length;
      nav.toast(kept ? `Shared. Streak continued with ${kept} friend${kept > 1 ? "s" : ""}.` : "Shared with your friends");
      nav.popToTabs("feed");
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  }

  const canSend = (toFeed || toStory) && (params.imageBase64 || params.imageUrl || params.mealId || caption.trim() || kind !== "moment");

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.top}>
          <IconButton icon="close" label="Close" onPress={nav.pop} plain />
          <Text style={[font.h3, { flex: 1, textAlign: "center" }]}>{TITLES[kind]}</Text>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
          <View style={{ width: "100%", maxWidth: 520, alignSelf: "center" }}>
            <View style={{ width: "66%", maxWidth: 280, alignSelf: "center" }}>
              <SnapVisual kind={kind} imageUri={params.imageUri ?? params.imageUrl} caption={caption} stats={previewStats} />
            </View>

            {atRiskDuos.length > 0 && (
              <View style={styles.notice}>
                <Ionicons name="hourglass-outline" size={16} color={colors.ink} />
                <Text style={[font.small, { flex: 1, color: colors.ink2 }]}>
                  Sharing today continues your streak with {atRiskDuos.slice(0, 3).map((f) => f.displayName).join(", ")}.
                </Text>
              </View>
            )}

            {kind === "workout" && (
              <View style={{ marginTop: 24 }}>
                <Text style={[font.label, { marginBottom: 10 }]}>Workout</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
                  {WORKOUTS.map((w) => (
                    <Chip key={w.kind} label={w.label} active={workout === w.kind} onPress={() => setWorkout(w.kind)} />
                  ))}
                </View>
                <Field label="Duration (minutes)" value={minutes} onChangeText={(t) => setMinutes(t.replace(/[^0-9]/g, ""))} keyboardType="number-pad" />
                <Text style={font.small}>This workout is also added to today's diary.</Text>
              </View>
            )}
            {kind === "progress" && (
              <View style={{ marginTop: 24 }}>
                <Field label="Milestone" value={metric} onChangeText={setMetric} placeholder="e.g. Weight 72 → 69 kg" />
              </View>
            )}

            <View style={{ marginTop: 24 }}>
              <Field label="Caption" value={caption} onChangeText={setCaption} placeholder="Add a caption" multiline maxLength={300} />
              <Divider />
              <Toggle label="Feed" hint="Visible on your profile to friends" value={toFeed} onChange={setToFeed} />
              <Divider />
              <Toggle label="Story" hint="Visible to friends for 24 hours" value={toStory} onChange={setToStory} />
              <Divider />
            </View>
            <Text style={[font.small, { textAlign: "center", marginTop: 16 }]}>Only your friends can see what you share.</Text>
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <Button title="Share" onPress={send} loading={busy} disabled={!canSend} style={{ width: "100%", maxWidth: 520, alignSelf: "center" }} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Text style={[font.h3, { fontWeight: "500" }]}>{label}</Text>
        <Text style={font.small}>{hint}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.ink, false: colors.surface2 }} thumbColor={colors.white} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6 },
  notice: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, marginTop: 20 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 28, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }
});
