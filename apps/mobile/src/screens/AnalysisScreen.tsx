import { Ionicons } from "../components/Icon";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api/client";
import type { Analysis, MealType, Totals } from "../api/types";
import { Button, Card, Chip, Divider, ErrorBox, FadeIn, IconButton, Ring, Segmented } from "../components/ui";
import { todayStr } from "../lib/date";
import { useNav } from "../state/nav";
import { useSession } from "../state/session";
import { colors, font, radius } from "../theme";

const STEPS = ["Identifying foods", "Estimating portions", "Calculating nutrition", "Preparing guidance"];
const PORTIONS = [0.5, 1, 1.5, 2];

/** One-tap words for what a photo cannot show, so describing a dish rarely means typing. */
const NOTE_HINTS = ["Veg", "Non-veg", "Paneer", "Chicken", "Egg", "Fried", "Steamed", "Homemade", "Restaurant", "Shared"];

export function AnalysisScreen({ params }: { params: { imageUri?: string; imageBase64?: string; note?: string; mealType?: MealType; day?: string; review?: boolean } }) {
  const nav = useNav();
  const { bump } = useSession();
  const [result, setResult] = useState<{ analysis: Analysis; imageUrl: string | null; provider: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // A photo first waits for an optional description; typed descriptions start straight away.
  const [started, setStarted] = useState(!(params.imageBase64 && params.review));
  const [draft, setDraft] = useState(params.note ?? "");
  const [note, setNote] = useState(params.note);
  const [mult, setMult] = useState<number[]>([]);
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [title, setTitle] = useState("");
  const [mealType, setMealType] = useState<MealType>(params.mealType ?? "lunch");
  const [saving, setSaving] = useState<null | "log" | "share">(null);

  useEffect(() => {
    if (!started) return;
    let alive = true;
    setError(null);
    setResult(null);
    api
      .analyze({ image: params.imageBase64, note, mealType: params.mealType })
      .then((r) => {
        if (!alive) return;
        setResult(r);
        setMult(r.analysis.items.map(() => 1));
        setRemoved(new Set());
        setTitle(r.analysis.title);
        setMealType(params.mealType ?? r.analysis.mealTypeGuess);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [started, attempt, params.imageBase64, note, params.mealType]);

  const addHint = (word: string) => setDraft((d) => (d.toLowerCase().includes(word.toLowerCase()) ? d : d.trim() ? `${d.trim()}, ${word.toLowerCase()}` : word));

  /** Run the analysis (again) with what the user typed. */
  function analyzeWith(text: string) {
    const clean = text.trim();
    setNote(clean || undefined);
    setStarted(true);
    setAttempt((n) => n + 1);
  }

  const describe = (cta: string, hint: string) => (
    <View style={{ gap: 12 }}>
      <Text style={font.small}>{hint}</Text>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        placeholder="e.g. paneer momos, 8 pieces"
        placeholderTextColor={colors.muted}
        multiline
        maxLength={300}
        style={styles.noteInput}
        accessibilityLabel="Describe the food"
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {NOTE_HINTS.map((w) => (
          <Chip key={w} label={w} onPress={() => addHint(w)} />
        ))}
      </View>
      <Button title={cta} icon="sparkles" onPress={() => analyzeWith(draft)} />
    </View>
  );

  const a = result?.analysis;
  const items = useMemo(
    () =>
      (a?.items ?? [])
        .map((it, i) => ({ it, i, m: mult[i] ?? 1 }))
        .filter(({ i }) => !removed.has(i))
        .map(({ it, m }) => ({
          ...it,
          portion: m === 1 ? it.portion : `${m}x ${it.portion}`,
          grams: Math.round(it.grams * m),
          calories: Math.round(it.calories * m),
          protein: Math.round(it.protein * m * 10) / 10,
          carbs: Math.round(it.carbs * m * 10) / 10,
          fat: Math.round(it.fat * m * 10) / 10,
          fiber: Math.round(it.fiber * m * 10) / 10
        })),
    [a, mult, removed]
  );

  const totals: Totals | null = useMemo(() => {
    if (!a) return null;
    if (!a.items.length) return a.totals;
    const sum = (k: "calories" | "protein" | "carbs" | "fat" | "fiber") => items.reduce((s, it) => s + it[k], 0);
    const ratio = a.totals.calories > 0 ? sum("calories") / a.totals.calories : 1;
    return {
      calories: Math.round(sum("calories")),
      protein: Math.round(sum("protein") * 10) / 10,
      carbs: Math.round(sum("carbs") * 10) / 10,
      fat: Math.round(sum("fat") * 10) / 10,
      fiber: Math.round(sum("fiber") * 10) / 10,
      sugar: Math.round(a.totals.sugar * ratio * 10) / 10,
      sodiumMg: Math.round(a.totals.sodiumMg * ratio)
    };
  }, [a, items]);

  async function save(andShare: boolean) {
    if (!a || !totals || !result) return;
    setSaving(andShare ? "share" : "log");
    try {
      const { meal } = await api.addMeal({
        day: params.day,
        mealType,
        title: title.trim() || a.title,
        imageUrl: result.imageUrl,
        items,
        totals,
        healthScore: a.healthScore,
        analysis: { insights: a.insights, tags: a.tags, micronutrients: a.micronutrients, swaps: a.swaps, confidence: a.confidence, provider: result.provider },
        source: "ai"
      });
      bump();
      if (andShare) {
        nav.replace({
          name: "share",
          params: { kind: "meal", mealId: meal.id, imageUri: params.imageUri, imageUrl: result.imageUrl, analysis: { ...a, title: meal.title, totals: meal.totals } }
        });
      } else {
        nav.toast(`Logged ${Math.round(totals.calories)} kcal to ${mealType}`);
        nav.popToTabs("today");
      }
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setSaving(null);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <IconButton icon="close" label="Close" onPress={nav.pop} plain />
        <Text style={[font.h3, { flex: 1, textAlign: "center" }]}>Meal analysis</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 140 }}>
        <View style={{ width: "100%", maxWidth: 560, alignSelf: "center" }}>
          <Hero imageUri={params.imageUri} note={note} scanning={started && !result && !error} />

          {!started && <View style={{ marginTop: 16 }}>{describe("Analyze", "Add a few words if the photo can't tell (veg or non-veg, filling, how many). You can skip this.")}</View>}
          {started && !!params.imageUri && !!note && (
            <Text style={[font.small, { marginTop: 10 }]} numberOfLines={2}>
              Your note: {note}
            </Text>
          )}
          {started && !result && !error && <Scanning />}
          {error && (
            <View style={{ marginTop: 16, gap: 10 }}>
              <ErrorBox message={error} onRetry={() => setAttempt((n) => n + 1)} />
              <Button
                title="Search the food instead"
                variant="secondary"
                icon="search"
                onPress={() => nav.replace({ name: "addFood", params: { mealType: params.mealType ?? mealType, day: params.day ?? todayStr() } })}
              />
            </View>
          )}

          {a && !a.isFood && (
            <Card style={{ marginTop: 16, gap: 10 }}>
              <Text style={font.h2}>No food detected</Text>
              {a.insights.map((t, i) => (
                <Text key={i} style={font.body}>{t}</Text>
              ))}
              <Button title="Try another photo" onPress={nav.pop} />
            </Card>
          )}

          {a && a.isFood && totals && (
            <FadeIn>
              <View style={{ marginTop: 20 }}>
                <TextInput value={title} onChangeText={setTitle} style={styles.title} accessibilityLabel="Meal name" />
                <Text style={[font.small, { marginTop: 4 }]}>
                  Estimated with {a.confidence}% confidence{result?.provider === "demo" ? " · demo mode" : ""}
                </Text>
              </View>

              <Card style={{ marginTop: 16 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
                  <Ring value={a.healthScore} max={10} size={76} stroke={5}>
                    <Text style={[font.number, { fontSize: 20 }]}>{a.healthScore}</Text>
                    <Text style={[font.small, { fontSize: 10 }]}>of 10</Text>
                  </Ring>
                  <View style={{ flex: 1 }}>
                    <Text style={[font.number, { fontSize: 30 }]}>
                      {totals.calories} <Text style={[font.small, { fontSize: 14 }]}>kcal</Text>
                    </Text>
                    <Text style={font.small}>Meal score reflects your goal</Text>
                  </View>
                </View>
                <Divider style={{ marginVertical: 16 }} />
                <View style={{ flexDirection: "row" }}>
                  <Macro label="Protein" value={totals.protein} />
                  <Macro label="Carbs" value={totals.carbs} />
                  <Macro label="Fat" value={totals.fat} />
                  <Macro label="Fiber" value={totals.fiber} />
                </View>
              </Card>

              {a.insights.length > 0 && (
                <View style={styles.insights}>
                  <Text style={[font.label, { marginBottom: 10 }]}>Guidance</Text>
                  {a.insights.map((t, i) => (
                    <View key={i} style={{ flexDirection: "row", gap: 10, marginBottom: 8 }}>
                      <View style={styles.dot} />
                      <Text style={[font.body, { flex: 1, color: colors.ink }]}>{t}</Text>
                    </View>
                  ))}
                </View>
              )}

              <Text style={[font.label, { marginTop: 24, marginBottom: 10 }]}>Items</Text>
              <Card style={{ paddingVertical: 4 }}>
                {a.items.map((it, i) =>
                  removed.has(i) ? null : (
                    <View key={i} style={[styles.item, i > 0 && styles.itemBorder]}>
                      <View style={{ flexDirection: "row", alignItems: "center" }}>
                        <View style={{ flex: 1 }}>
                          <Text style={[font.body, { color: colors.ink, fontWeight: "500" }]}>{it.name}</Text>
                          <Text style={[font.small, { fontVariant: ["tabular-nums"] }]}>
                            {it.portion} · {Math.round(it.calories * (mult[i] ?? 1))} kcal
                          </Text>
                        </View>
                        <Pressable onPress={() => setRemoved((s) => new Set([...s, i]))} accessibilityRole="button" accessibilityLabel={`Remove ${it.name}`} hitSlop={8}>
                          <Ionicons name="close" size={18} color={colors.muted} />
                        </Pressable>
                      </View>
                      <View style={{ flexDirection: "row", gap: 6, marginTop: 10 }}>
                        {PORTIONS.map((p) => (
                          <Chip key={p} label={`${p}×`} active={(mult[i] ?? 1) === p} onPress={() => setMult((m) => m.map((v, idx) => (idx === i ? p : v)))} />
                        ))}
                      </View>
                    </View>
                  )
                )}
              </Card>

              {a.swaps.length > 0 && (
                <>
                  <Text style={[font.label, { marginTop: 24, marginBottom: 10 }]}>Suggestions</Text>
                  {a.swaps.map((s, i) => (
                    <View key={i} style={styles.swap}>
                      <Ionicons name="swap-horizontal-outline" size={16} color={colors.ink2} />
                      <Text style={[font.body, { flex: 1 }]}>{s}</Text>
                    </View>
                  ))}
                </>
              )}

              {(a.micronutrients.length > 0 || a.tags.length > 0) && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 16 }}>
                  {a.micronutrients.map((m) => (
                    <Chip key={m} label={m} />
                  ))}
                  {a.tags.map((t) => (
                    <Chip key={t} label={t.replace(/-/g, " ")} />
                  ))}
                </View>
              )}

              <Text style={[font.label, { marginTop: 24, marginBottom: 10 }]}>Log as</Text>
              <Segmented
                value={mealType}
                onChange={setMealType}
                options={[
                  { value: "breakfast", label: "Breakfast" },
                  { value: "lunch", label: "Lunch" },
                  { value: "dinner", label: "Dinner" },
                  { value: "snack", label: "Snack" }
                ]}
              />
              <Text style={[font.small, { marginTop: 16, textAlign: "center" }]}>Nutrition from photos is an estimate. Adjust portions above if needed.</Text>

              <Text style={[font.label, { marginTop: 24, marginBottom: 10 }]}>Not quite right?</Text>
              <Card>{describe("Analyze again", "Tell us what it is, for example the filling or how many pieces, and we'll work it out again.")}</Card>
            </FadeIn>
          )}
        </View>
      </ScrollView>

      {a?.isFood && (
        <View style={styles.footer}>
          <View style={{ flexDirection: "row", gap: 10, width: "100%", maxWidth: 560, alignSelf: "center" }}>
            <Button title="Log" variant="secondary" style={{ flex: 1 }} loading={saving === "log"} disabled={!!saving || items.length === 0} onPress={() => save(false)} />
            <Button title="Log and share" style={{ flex: 1.4 }} loading={saving === "share"} disabled={!!saving || items.length === 0} onPress={() => save(true)} />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

function Hero({ imageUri, note, scanning }: { imageUri?: string; note?: string; scanning: boolean }) {
  const sweep = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!scanning) return;
    const loop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [scanning, sweep]);
  const top = sweep.interpolate({ inputRange: [0, 1], outputRange: ["0%", "99%"] });

  if (!imageUri) {
    return (
      <View style={[styles.hero, styles.noteHero]}>
        <Ionicons name="create-outline" size={20} color={colors.muted} />
        <Text style={[font.h2, { marginTop: 10 }]}>{note}</Text>
      </View>
    );
  }
  return (
    <View style={styles.hero}>
      <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      {scanning && <Animated.View style={[styles.scanLine, { top }]} />}
    </View>
  );
}

function Scanning() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 900);
    return () => clearInterval(t);
  }, []);
  return (
    <View style={{ marginTop: 20 }}>
      {STEPS.map((s, i) => (
        <View key={s} style={[styles.step, { opacity: i <= step ? 1 : 0.3 }]}>
          <Ionicons name={i < step ? "checkmark" : "ellipse-outline"} size={16} color={colors.ink} />
          <Text style={[font.body, { color: colors.ink }]}>{s}</Text>
        </View>
      ))}
    </View>
  );
}

function Macro({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[font.number, { fontSize: 16 }]}>{Math.round(value)} g</Text>
      <Text style={[font.small, { fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6 },
  hero: { height: 240, borderRadius: radius.xl, overflow: "hidden", backgroundColor: colors.surface },
  noteHero: { height: undefined, padding: 22, minHeight: 120 },
  scanLine: { position: "absolute", left: 0, right: 0, height: 2, backgroundColor: "rgba(255,255,255,0.9)" },
  noteInput: { minHeight: 76, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, fontSize: 16, color: colors.ink, textAlignVertical: "top" },
  title: { fontSize: 24, fontWeight: "600", letterSpacing: -0.5, color: colors.ink, padding: 0 },
  insights: { marginTop: 16, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.ink, marginTop: 9 },
  item: { paddingVertical: 12 },
  itemBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  swap: { flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  step: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 28, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }
});
