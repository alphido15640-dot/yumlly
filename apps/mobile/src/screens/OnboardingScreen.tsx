import { Ionicons } from "../components/Icon";
import { LogoBadge } from "../components/Logo";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api/client";
import type { Me, Plan, Profile } from "../api/types";
import { Button, FadeIn, Field, IconButton, ProgressBar, type IconName } from "../components/ui";
import { prettyDate } from "../lib/date";
import { useSession } from "../state/session";
import { colors, font, radius, series } from "../theme";

type Answers = Profile & { trackStyle: string; accountability: string };
type Option<T> = { value: T; label: string; icon?: IconName; hint?: string };

const thisYear = new Date().getFullYear();

const INITIAL: Answers = {
  goal: "lose",
  sex: "female",
  birthYear: thisYear - 28,
  heightCm: 165,
  weightKg: 70,
  goalWeightKg: 64,
  weeklyRateKg: 0.5,
  activityLevel: "moderate",
  diet: "classic",
  streakGoal: 14,
  trackStyle: "snap",
  accountability: "friends"
};

type StepId =
  | "goal" | "sex" | "age" | "height" | "weight" | "goalWeight" | "pace" | "activity" | "diet"
  | "snapPitch" | "track" | "social" | "streak" | "loading" | "plan" | "account";

export function OnboardingScreen({ onBack }: { onBack: () => void }) {
  const { signIn } = useSession();
  const [a, setA] = useState<Answers>(INITIAL);
  const [i, setI] = useState(0);
  const [plan, setPlan] = useState<Plan | null>(null);
  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA((s) => ({ ...s, [k]: v }));

  const steps = useMemo<StepId[]>(() => {
    const s: StepId[] = ["goal", "sex", "age", "height", "weight"];
    if (a.goal !== "maintain") s.push("goalWeight", "pace");
    s.push("activity", "diet", "snapPitch", "track", "social", "streak", "loading", "plan", "account");
    return s;
  }, [a.goal]);
  const step = steps[i];
  const next = () => setI((n) => Math.min(n + 1, steps.length - 1));
  const back = () => (i === 0 ? onBack() : setI((n) => Math.max(0, n - (steps[n - 1] === "loading" ? 2 : 1))));
  const choose = <K extends keyof Answers>(k: K) => (v: Answers[K]) => {
    set(k, v);
    setTimeout(next, 140); // let the selection state register visually
  };

  const profile: Profile = {
    sex: a.sex,
    birthYear: a.birthYear,
    heightCm: a.heightCm,
    weightKg: a.weightKg,
    goalWeightKg: a.goal === "maintain" ? a.weightKg : a.goalWeightKg,
    activityLevel: a.activityLevel,
    goal: a.goal,
    diet: a.diet,
    weeklyRateKg: a.weeklyRateKg,
    streakGoal: a.streakGoal
  };

  const goalWeightError =
    a.goal === "lose" && a.goalWeightKg >= a.weightKg
      ? "For weight loss, choose a goal below your current weight."
      : a.goal === "gain" && a.goalWeightKg <= a.weightKg
        ? "To gain, choose a goal above your current weight."
        : null;

  const progress = (i + 1) / steps.length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {step !== "loading" && (
          <View style={styles.header}>
            <IconButton icon="chevron-back" label="Back" onPress={back} plain />
            <View style={{ flex: 1 }}>
              <ProgressBar value={progress} max={1} height={3} />
            </View>
            <Text style={[font.small, { width: 44, textAlign: "right", fontVariant: ["tabular-nums"] }]}>
              {i + 1}/{steps.length}
            </Text>
          </View>
        )}
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <FadeIn key={step} style={{ width: "100%", maxWidth: 520, alignSelf: "center" }}>
            {step === "goal" && <LogoBadge width={96} style={{ marginBottom: 20 }} />}
            {step === "goal" && (
              <Choice
                title="What is your main goal?"
                subtitle="Your calorie and macro targets are built around it."
                value={a.goal}
                onChange={choose("goal")}
                options={[
                  { value: "lose", label: "Lose weight", icon: "trending-down-outline" },
                  { value: "maintain", label: "Maintain and eat better", icon: "remove-outline" },
                  { value: "gain", label: "Build muscle", icon: "trending-up-outline" }
                ]}
              />
            )}
            {step === "sex" && (
              <Choice
                title="Biological sex"
                subtitle="Used only for the calorie formula. Choose the option closest to your body."
                value={a.sex}
                onChange={choose("sex")}
                options={[
                  { value: "female", label: "Female" },
                  { value: "male", label: "Male" }
                ]}
              />
            )}
            {step === "age" && (
              <NumberStep title="Year of birth" subtitle={`Age ${thisYear - a.birthYear}`} value={a.birthYear} unit="" min={1930} max={thisYear - 13} step={1} onChange={(v) => set("birthYear", v)} />
            )}
            {step === "height" && (
              <NumberStep
                title="Height"
                subtitle={`${Math.floor(a.heightCm / 30.48)} ft ${Math.round((a.heightCm % 30.48) / 2.54)} in`}
                value={a.heightCm}
                unit="cm"
                min={120}
                max={230}
                step={1}
                onChange={(v) => set("heightCm", v)}
              />
            )}
            {step === "weight" && (
              <NumberStep
                title="Current weight"
                subtitle="An estimate is fine. You can update it any time."
                value={a.weightKg}
                unit="kg"
                min={35}
                max={300}
                step={0.5}
                onChange={(v) => {
                  set("weightKg", v);
                  if (a.goal === "lose" && a.goalWeightKg >= v) set("goalWeightKg", Math.round(v - 5));
                  if (a.goal === "gain" && a.goalWeightKg <= v) set("goalWeightKg", Math.round(v + 4));
                }}
              />
            )}
            {step === "goalWeight" && (
              <NumberStep
                title="Goal weight"
                subtitle={goalWeightError ?? `${a.goal === "lose" ? "Lose" : "Gain"} ${Math.abs(a.weightKg - a.goalWeightKg).toFixed(1)} kg`}
                error={!!goalWeightError}
                value={a.goalWeightKg}
                unit="kg"
                min={35}
                max={300}
                step={0.5}
                onChange={(v) => set("goalWeightKg", v)}
              />
            )}
            {step === "pace" && (
              <Choice
                title="Weekly pace"
                subtitle="A steady pace is easier to sustain."
                value={a.weeklyRateKg}
                onChange={choose("weeklyRateKg")}
                options={[
                  { value: 0.25, label: "0.25 kg per week", hint: "Gradual" },
                  { value: 0.5, label: "0.5 kg per week", hint: "Recommended" },
                  { value: 0.75, label: "0.75 kg per week", hint: "Ambitious" },
                  ...(a.goal === "lose" ? [{ value: 1, label: "1 kg per week", hint: "Aggressive" }] : [])
                ]}
              />
            )}
            {step === "activity" && (
              <Choice
                title="Daily activity"
                subtitle="Excluding workouts, which you'll log separately."
                value={a.activityLevel}
                onChange={choose("activityLevel")}
                options={[
                  { value: "light", label: "Mostly sitting", hint: "Desk work, studying", icon: "desktop-outline" },
                  { value: "moderate", label: "Partly on my feet", hint: "Teaching, retail", icon: "walk-outline" },
                  { value: "active", label: "Walking a lot", hint: "Nursing, hospitality", icon: "footsteps-outline" },
                  { value: "very_active", label: "Physically demanding", hint: "Construction, farm work", icon: "hammer-outline" }
                ]}
              />
            )}
            {step === "diet" && (
              <Choice
                title="Dietary preference"
                subtitle="Food suggestions follow it."
                value={a.diet}
                onChange={choose("diet")}
                options={[
                  { value: "classic", label: "No restrictions" },
                  { value: "vegetarian", label: "Vegetarian" },
                  { value: "pescatarian", label: "Pescatarian" },
                  { value: "vegan", label: "Vegan" }
                ]}
              />
            )}
            {step === "snapPitch" && (
              <Pitch
                icon="scan-outline"
                title="Log meals with a photo"
                body="Yumlly identifies each food, estimates portions and calculates calories, macros and key nutrients in seconds."
                bullets={["Home cooking, restaurants and takeaway", "Guidance specific to each meal", "Review and adjust before saving"]}
              />
            )}
            {step === "track" && (
              <Choice
                title="How would you prefer to log?"
                value={a.trackStyle}
                onChange={choose("trackStyle")}
                options={[
                  { value: "snap", label: "Photo", icon: "camera-outline" },
                  { value: "describe", label: "Text description", icon: "create-outline" },
                  { value: "mix", label: "Both", icon: "swap-horizontal-outline" }
                ]}
              />
            )}
            {step === "social" && (
              <Choice
                title="Who keeps you accountable?"
                subtitle="Sharing progress with others improves consistency."
                value={a.accountability}
                onChange={choose("accountability")}
                options={[
                  { value: "friends", label: "Friends", icon: "people-outline" },
                  { value: "partner", label: "A partner or training partner", icon: "person-add-outline" },
                  { value: "solo", label: "Myself", icon: "person-outline" }
                ]}
              />
            )}
            {step === "streak" && (
              <Choice
                title="Set a consistency goal"
                subtitle="Log something each day to build a streak. Share with a friend daily to build a shared streak."
                value={a.streakGoal}
                onChange={choose("streakGoal")}
                options={[
                  { value: 7, label: "7 days" },
                  { value: 14, label: "14 days", hint: "Recommended" },
                  { value: 30, label: "30 days" },
                  { value: 50, label: "50 days" }
                ]}
              />
            )}
            {step === "loading" && (
              <PlanLoader
                profile={profile}
                onDone={(p) => {
                  setPlan(p);
                  next();
                }}
                onError={() => setI((n) => n - 1)}
              />
            )}
            {step === "plan" && plan && <PlanReveal plan={plan} answers={a} />}
            {step === "account" && <AccountStep profile={profile} onCreated={signIn} />}
          </FadeIn>
        </ScrollView>
        {["age", "height", "weight", "goalWeight", "snapPitch", "plan"].includes(step) && (
          <View style={styles.footer}>
            <Button
              title={step === "plan" ? "Create account" : "Continue"}
              onPress={next}
              disabled={step === "goalWeight" && !!goalWeightError}
              style={{ maxWidth: 520, width: "100%", alignSelf: "center" }}
            />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Title({ title, subtitle, error }: { title: string; subtitle?: string; error?: boolean }) {
  return (
    <View style={{ marginBottom: 28 }}>
      <Text style={font.h1}>{title}</Text>
      {subtitle && <Text style={[font.body, { marginTop: 8, color: colors.muted }, error && { color: colors.danger }]}>{subtitle}</Text>}
    </View>
  );
}

function Choice<T extends string | number>({ title, subtitle, options, value, onChange }: { title: string; subtitle?: string; options: Option<T>[]; value: T; onChange: (v: T) => void }) {
  return (
    <View>
      <Title title={title} subtitle={subtitle} />
      <View style={{ gap: 10 }}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              onPress={() => onChange(o.value)}
              accessibilityRole="button"
              accessibilityLabel={o.label}
              accessibilityState={{ selected }}
              style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && { opacity: 0.7 }]}
            >
              {o.icon && <Ionicons name={o.icon} size={20} color={colors.ink} />}
              <View style={{ flex: 1 }}>
                <Text style={styles.optionLabel}>{o.label}</Text>
                {o.hint && <Text style={[font.small, { marginTop: 2 }]}>{o.hint}</Text>}
              </View>
              <View style={[styles.radio, selected && styles.radioOn]}>{selected && <View style={styles.radioDot} />}</View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function NumberStep({ title, subtitle, value, unit, min, max, step, onChange, error }: {
  title: string; subtitle?: string; value: number; unit: string; min: number; max: number; step: number; onChange: (v: number) => void; error?: boolean;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  return (
    <View>
      <Title title={title} subtitle={subtitle} error={error} />
      <View style={styles.numberRow}>
        <IconButton icon="remove" label="Decrease" size={48} onPress={() => onChange(clamp(value - step))} />
        <View style={{ alignItems: "center", flex: 1 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            onBlur={() => {
              const n = Number(text.replace(",", "."));
              if (Number.isFinite(n)) onChange(clamp(n));
              else setText(String(value));
            }}
            keyboardType="decimal-pad"
            style={styles.bigNumber}
            accessibilityLabel={title}
          />
          {!!unit && <Text style={[font.small, { marginTop: -4 }]}>{unit}</Text>}
        </View>
        <IconButton icon="add" label="Increase" size={48} onPress={() => onChange(clamp(value + step))} />
      </View>
    </View>
  );
}

function Pitch({ icon, title, body, bullets }: { icon: IconName; title: string; body: string; bullets: string[] }) {
  return (
    <View style={{ paddingTop: 12 }}>
      <View style={styles.pitchIcon}>
        <Ionicons name={icon} size={26} color={colors.white} />
      </View>
      <Text style={[font.h1, { marginTop: 24 }]}>{title}</Text>
      <Text style={[font.body, { marginTop: 10, color: colors.muted }]}>{body}</Text>
      <View style={{ marginTop: 24 }}>
        {bullets.map((b) => (
          <View key={b} style={styles.bullet}>
            <Ionicons name="checkmark" size={18} color={colors.ink} />
            <Text style={[font.body, { color: colors.ink, flex: 1 }]}>{b}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const LOADING_LINES = ["Reviewing your answers", "Calculating energy needs", "Balancing macronutrients", "Projecting your timeline"];

function PlanLoader({ profile, onDone, onError }: { profile: Profile; onDone: (p: Plan) => void; onError: () => void }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [line, setLine] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const anim = Animated.timing(progress, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.cubic), useNativeDriver: false });
    anim.start();
    const ticker = setInterval(() => setLine((l) => Math.min(l + 1, LOADING_LINES.length - 1)), 550);
    const wait = new Promise((r) => setTimeout(r, 2300));
    Promise.all([api.plan(profile), wait])
      .then(([res]) => alive && onDone(res.plan))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
      clearInterval(ticker);
      anim.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const width = progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  return (
    <View style={{ paddingTop: 96 }}>
      <Text style={font.h1}>Building your plan</Text>
      <View style={styles.loaderTrack}>
        <Animated.View style={[styles.loaderFill, { width }]} />
      </View>
      {LOADING_LINES.map((l, idx) => (
        <View key={l} style={[styles.bullet, { opacity: idx <= line ? 1 : 0.3 }]}>
          <Ionicons name={idx < line ? "checkmark" : "ellipse-outline"} size={16} color={colors.ink} />
          <Text style={[font.body, { color: colors.ink }]}>{l}</Text>
        </View>
      ))}
      {error && (
        <View style={{ marginTop: 20, gap: 10 }}>
          <Text style={[font.body, { color: colors.danger }]}>{error}</Text>
          <Button title="Go back" small variant="secondary" onPress={onError} style={{ alignSelf: "flex-start" }} />
        </View>
      )}
    </View>
  );
}

function PlanReveal({ plan, answers }: { plan: Plan; answers: Answers }) {
  const macros = [
    { label: "Protein", value: plan.proteinGoal, color: series.protein },
    { label: "Carbohydrate", value: plan.carbsGoal, color: series.carbs },
    { label: "Fat", value: plan.fatGoal, color: series.fat }
  ];
  const total = macros.reduce((s, m) => s + m.value, 0) || 1;
  return (
    <View>
      <Title title="Your plan" subtitle="You can adjust these targets at any time in Settings." />
      <View style={styles.planCard}>
        <Text style={[font.label, { color: "#9A9AA0" }]}>Daily calorie target</Text>
        <Text style={styles.planKcal}>
          {plan.calorieGoal.toLocaleString()} <Text style={{ fontSize: 16, fontWeight: "400", color: "#9A9AA0" }}>kcal</Text>
        </Text>
        <View style={styles.split}>
          {macros.map((m) => (
            <View key={m.label} style={{ flex: m.value / total, height: 6, backgroundColor: m.label === "Protein" ? colors.white : m.label === "Fat" ? "#5A5A60" : "#9A9AA0" }} />
          ))}
        </View>
        <View style={{ flexDirection: "row", marginTop: 14 }}>
          {macros.map((m) => (
            <View key={m.label} style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, fontWeight: "600", color: colors.white, fontVariant: ["tabular-nums"] }}>{m.value} g</Text>
              <Text style={{ fontSize: 12, color: "#9A9AA0", marginTop: 2 }}>{m.label}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={{ marginTop: 20 }}>
        {plan.targetDay && <Row icon="flag-outline" label="Target" value={`${answers.goalWeightKg} kg by ${prettyDate(plan.targetDay)} ${plan.targetDay.slice(0, 4)}`} />}
        <Row icon="water-outline" label="Water" value={`${(plan.waterGoalMl / 1000).toFixed(1)} L per day`} />
        <Row icon="footsteps-outline" label="Steps" value={`${plan.stepGoal.toLocaleString()} per day`} />
        <Row icon="calendar-outline" label="Consistency goal" value={`${answers.streakGoal} days`} />
        <Row icon="body-outline" label="BMI · Maintenance" value={`${plan.bmi} · ${plan.tdee.toLocaleString()} kcal`} />
      </View>
    </View>
  );
}

function Row({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.planRow}>
      <Ionicons name={icon} size={18} color={colors.ink2} />
      <Text style={[font.body, { flex: 1 }]}>{label}</Text>
      <Text style={[font.body, { color: colors.ink, fontWeight: "500" }]}>{value}</Text>
    </View>
  );
}

function AccountStep({ profile, onCreated }: { profile: Profile; onCreated: (token: string, me: Me) => Promise<void> }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.signup({ email: email.trim(), password, username: username.trim(), displayName: name.trim(), profile });
      await onCreated(res.token, res.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <Title title="Create your account" subtitle="Your meals are private unless you choose to share them." />
      <Field label="Name" value={name} onChangeText={setName} placeholder="Your name" autoComplete="name" />
      <Field
        label="Username"
        value={username}
        onChangeText={(t) => setUsername(t.toLowerCase().replace(/[^a-z0-9_.]/g, ""))}
        placeholder="username"
        autoCapitalize="none"
      />
      <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry autoComplete="new-password" error={error} />
      <Button title="Create account" onPress={submit} loading={busy} disabled={!name || username.length < 3 || !email || password.length < 8} style={{ marginTop: 8 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, width: "100%", maxWidth: 560, alignSelf: "center" },
  body: { padding: 24, paddingBottom: 120 },
  footer: { padding: 20, paddingBottom: 24, backgroundColor: colors.bg },
  option: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.card, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 16, borderWidth: 1, borderColor: colors.line },
  optionSelected: { borderColor: colors.ink, backgroundColor: colors.surface },
  optionLabel: { fontSize: 16, fontWeight: "500", color: colors.ink },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.faint, alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: colors.ink },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink },
  numberRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24 },
  bigNumber: {
    fontSize: 56,
    fontWeight: "600",
    letterSpacing: -2,
    color: colors.ink,
    textAlign: "center",
    minWidth: 160,
    fontVariant: ["tabular-nums"],
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {})
  },
  pitchIcon: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" },
  bullet: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  loaderTrack: { width: "100%", height: 3, borderRadius: 2, backgroundColor: colors.surface2, marginTop: 28, marginBottom: 20, overflow: "hidden" },
  loaderFill: { height: 3, backgroundColor: colors.ink },
  planCard: { backgroundColor: colors.ink, borderRadius: radius.xl, padding: 22 },
  planKcal: { fontSize: 48, fontWeight: "600", color: colors.white, letterSpacing: -2, marginTop: 6, fontVariant: ["tabular-nums"] },
  split: { flexDirection: "row", gap: 3, marginTop: 18, borderRadius: 3, overflow: "hidden" },
  planRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }
});
