import React, { useState } from "react";
import { Text, View } from "react-native";
import { api } from "../api/client";
import { Button, Chip, Field, Screen, SectionTitle, TopBar, type IconName } from "../components/ui";
import { useNav } from "../state/nav";
import { useSession } from "../state/session";
import { useSteps } from "../state/steps";
import { font } from "../theme";

const KINDS: Array<{ kind: string; label: string; icon: IconName }> = [
  { kind: "walk", label: "Walk", icon: "walk-outline" },
  { kind: "run", label: "Run", icon: "speedometer-outline" },
  { kind: "strength", label: "Strength", icon: "barbell-outline" },
  { kind: "hiit", label: "HIIT", icon: "pulse-outline" },
  { kind: "cycle", label: "Cycle", icon: "bicycle-outline" },
  { kind: "yoga", label: "Yoga", icon: "body-outline" },
  { kind: "swim", label: "Swim", icon: "water-outline" },
  { kind: "sport", label: "Sport", icon: "football-outline" },
  { kind: "dance", label: "Dance", icon: "musical-notes-outline" }
];

export function ActivityScreen({ params }: { params: { day: string } }) {
  const nav = useNav();
  const { bump } = useSession();
  const [kind, setKind] = useState("walk");
  const [minutes, setMinutes] = useState("30");
  const [steps, setSteps] = useState("");
  const [busy, setBusy] = useState(false);
  const stepCounter = useSteps();

  async function save(body: Parameters<typeof api.logActivity>[0], msg: string) {
    setBusy(true);
    try {
      await api.logActivity({ ...body, day: params.day });
      bump();
      nav.toast(msg);
      nav.pop();
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <TopBar title="Log activity" onBack={nav.pop} />
      <SectionTitle title="Workout" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
        {KINDS.map((k) => (
          <Chip key={k.kind} label={k.label} icon={k.icon} active={kind === k.kind} onPress={() => setKind(k.kind)} />
        ))}
      </View>
      <Field label="Duration (minutes)" value={minutes} onChangeText={(t) => setMinutes(t.replace(/[^0-9]/g, ""))} keyboardType="number-pad" />
      <Button title="Log workout" loading={busy} disabled={!Number(minutes)} onPress={() => save({ kind, minutes: Number(minutes) }, "Workout logged. Calories added to your budget.")} />
      <Text style={[font.small, { marginTop: 10 }]}>Calories burned are estimated from your weight and the activity's intensity.</Text>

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
      <Button title="Add steps" variant="secondary" disabled={!Number(steps)} loading={busy} onPress={() => save({ kind: "steps", steps: Number(steps) }, "Steps added")} />
    </Screen>
  );
}
