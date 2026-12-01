import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../api/client";
import { Ionicons } from "../components/Icon";
import { Button, Card, Chip, Field, Screen, SectionTitle, TopBar, type IconName } from "../components/ui";
import { parseWorkouts, type WorkoutKind } from "../lib/workoutText";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { useSteps } from "../state/steps";
import { colors, font, radius } from "../theme";

export const WORKOUT_KINDS: Array<{ kind: WorkoutKind; label: string; icon: IconName }> = [
  { kind: "walk", label: "Walk", icon: "walk-outline" },
  { kind: "run", label: "Run", icon: "speedometer-outline" },
  { kind: "strength", label: "Gym", icon: "barbell-outline" },
  { kind: "yoga", label: "Yoga", icon: "body-outline" },
  { kind: "cycle", label: "Cycle", icon: "bicycle-outline" },
  { kind: "sport", label: "Sport", icon: "football-outline" },
  { kind: "hiit", label: "HIIT", icon: "pulse-outline" },
  { kind: "swim", label: "Swim", icon: "water-outline" },
  { kind: "dance", label: "Dance", icon: "musical-notes-outline" },
  { kind: "other", label: "Other", icon: "ellipsis-horizontal" }
];

const DURATIONS = [10, 20, 30, 45, 60, 90];

type Workout = { kind: string; title?: string; minutes: number };

/**
 * Logging a workout takes one or two taps: repeat a recent one, or pick an activity and a duration.
 * Typing a line is the shortcut for everything else. Calories are always estimated for the user.
 */
export function ActivityScreen({ params }: { params: { day: string } }) {
  const nav = useNav();
  const { bump } = useSession();
  const recent = useApi(() => api.recentWorkouts(), []);
  const [kind, setKind] = useState<WorkoutKind | null>(null);
  const [text, setText] = useState("");
  const [steps, setSteps] = useState("");
  const [busy, setBusy] = useState(false);
  const stepCounter = useSteps();
  const typed = parseWorkouts(text);

  async function save(entries: Array<Parameters<typeof api.logActivity>[0]>, msg: string) {
    if (busy) return;
    setBusy(true);
    let saved = 0;
    try {
      for (const entry of entries) {
        await api.logActivity({ ...entry, day: params.day });
        saved += 1;
      }
      nav.toast(msg);
      nav.pop();
    } catch (e) {
      nav.toast(saved ? `Saved ${saved} of ${entries.length}. ${(e as Error).message}` : (e as Error).message, "bad");
    } finally {
      if (saved) bump();
      setBusy(false);
    }
  }

  const log = (workouts: Workout[]) =>
    save(
      workouts.map((w) => ({ kind: w.kind, title: w.title, minutes: w.minutes })),
      workouts.length > 1 ? `${workouts.length} workouts logged` : "Workout logged"
    );

  const icon = (k: string) => WORKOUT_KINDS.find((w) => w.kind === k)?.icon ?? "barbell-outline";

  return (
    <Screen>
      <TopBar title="Log exercise" onBack={nav.pop} />

      {!!recent.data?.workouts.length && (
        <>
          <SectionTitle title="Do it again" />
          <View style={styles.wrap}>
            {recent.data.workouts.map((w) => (
              <Chip key={`${w.title}-${w.minutes}`} icon={icon(w.kind)} label={`${w.title} · ${w.minutes} min`} onPress={() => log([w])} />
            ))}
          </View>
        </>
      )}

      <SectionTitle title="Pick one" />
      <View style={styles.grid}>
        {WORKOUT_KINDS.map((k) => {
          const active = kind === k.kind;
          return (
            <Pressable
              key={k.kind}
              onPress={() => setKind(active ? null : k.kind)}
              style={[styles.tile, active && styles.tileActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={k.label}
            >
              <Ionicons name={k.icon} size={20} color={active ? colors.white : colors.ink} />
              <Text style={[styles.tileText, active && { color: colors.white }]}>{k.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {kind && (
        <Card style={{ marginTop: 10 }}>
          <Text style={[font.small, { marginBottom: 10 }]}>How long? Tap to save.</Text>
          <View style={styles.wrap}>
            {DURATIONS.map((m) => (
              <Chip key={m} label={`${m} min`} onPress={() => log([{ kind, minutes: m }])} />
            ))}
          </View>
        </Card>
      )}

      <SectionTitle title="Or type it" />
      <Field value={text} onChangeText={setText} placeholder="e.g. 5k run and 20 push-ups" maxLength={200} accessibilityLabel="Describe your exercise" />
      {typed.workouts.length > 0 && (
        <>
          <View style={[styles.wrap, { marginBottom: 12 }]}>
            {typed.workouts.map((w, i) => (
              <Chip key={i} icon={icon(w.kind)} label={`${w.title} · ${w.guessed ? "about " : ""}${w.minutes} min`} />
            ))}
          </View>
          <Button title={typed.workouts.length > 1 ? `Log ${typed.workouts.length} workouts` : "Log workout"} loading={busy} onPress={() => log(typed.workouts)} />
        </>
      )}
      {typed.unknown.length > 0 && text.trim().length > 3 && (
        <Text style={[font.small, { marginTop: 8 }]}>Not recognised: {typed.unknown.join(", ")}. Try an activity name, or pick one above.</Text>
      )}
      <Text style={[font.small, { marginTop: 10 }]}>Calories burned are estimated from your weight and the activity.</Text>

      <SectionTitle title="Steps" />
      {(stepCounter.status === "off" || stepCounter.status === "blocked") && (
        <Button
          title={stepCounter.status === "blocked" ? "Allow step counting in settings" : "Count steps with this phone"}
          icon="footsteps-outline"
          onPress={stepCounter.enable}
          style={{ marginBottom: 14 }}
        />
      )}
      {stepCounter.status === "on" && (
        <Text style={[font.small, { marginBottom: 14 }]}>This phone counts your steps automatically. Add below only steps it missed.</Text>
      )}
      {stepCounter.status === "unsupported" && (
        <Text style={[font.small, { marginBottom: 14 }]}>This device has no step counter, so add your steps here.</Text>
      )}
      <Field label="Steps walked" value={steps} onChangeText={(t) => setSteps(t.replace(/[^0-9]/g, ""))} keyboardType="number-pad" placeholder="e.g. 6500" />
      <Button title="Add steps" variant="secondary" disabled={!Number(steps)} loading={busy} onPress={() => save([{ kind: "steps", steps: Number(steps) }], "Steps added")} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
  tile: { width: "19%", height: 64, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center", gap: 4 },
  tileActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  tileText: { fontSize: 11, fontWeight: "500", color: colors.ink2 }
});
