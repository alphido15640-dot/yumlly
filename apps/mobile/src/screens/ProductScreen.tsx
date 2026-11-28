import { Ionicons } from "../components/Icon";
import React, { useMemo, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api/client";
import type { MealType, Nutrients, Product } from "../api/types";
import { Button, Card, Chip, Divider, Empty, ErrorBox, FadeIn, Field, IconButton, Loading, Segmented } from "../components/ui";
import { guessMealType, todayStr } from "../lib/date";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font, radius } from "../theme";
import { ScoreBadge } from "./TodayScreen";

const NOVA_LABEL: Record<number, string> = { 1: "Unprocessed", 2: "Culinary ingredient", 3: "Processed", 4: "Ultra-processed" };

type Portion = { key: string; label: string; grams: number | null };

function scale(n: Nutrients, grams: number): Nutrients {
  const f = grams / 100;
  const r1 = (v: number) => Math.round(v * f * 10) / 10;
  return { calories: Math.round(n.calories * f), protein: r1(n.protein), carbs: r1(n.carbs), fat: r1(n.fat), fiber: r1(n.fiber), sugar: r1(n.sugar), sodiumMg: Math.round(n.sodiumMg * f) };
}

/** "1 portion (330 ml)" stays as-is; "15 g" becomes "1 serving (15 g)". */
function servingText(p: Product) {
  if (!p.servingLabel) return "1 serving";
  return /^1\s/.test(p.servingLabel) ? p.servingLabel : `1 serving (${p.servingLabel})`;
}

function portionsFor(p: Product): Portion[] {
  const list: Portion[] = [];
  if (p.perServing) list.push({ key: "serving", label: servingText(p), grams: p.servingGrams });
  if (p.perServing && p.servingGrams) list.push({ key: "serving2", label: "2 servings", grams: p.servingGrams * 2 });
  list.push({ key: "100", label: "100 g", grams: 100 });
  list.push({ key: "custom", label: "Custom", grams: null });
  return list;
}

export function ProductScreen({ params }: { params: { code: string; mealType?: MealType; day?: string } }) {
  const nav = useNav();
  const { bump } = useSession();
  const { data, error, loading, reload } = useApi(() => api.barcode(params.code), [params.code]);
  const [portionKey, setPortionKey] = useState<string | null>(null);
  const [customGrams, setCustomGrams] = useState("50");
  const [mealType, setMealType] = useState<MealType>(params.mealType ?? guessMealType());
  const [saving, setSaving] = useState<null | "log" | "share">(null);

  const product = data?.product;
  const portions = useMemo(() => (product ? portionsFor(product) : []), [product]);
  const portion = portions.find((p) => p.key === (portionKey ?? portions[0]?.key));

  const totals: Nutrients | null = useMemo(() => {
    if (!product || !portion) return null;
    if (portion.key === "serving" && product.perServing) return product.perServing;
    const grams = portion.key === "custom" ? Number(customGrams) || 0 : portion.grams ?? 100;
    return scale(product.per100g, grams);
  }, [product, portion, customGrams]);

  const grams = portion?.key === "custom" ? Number(customGrams) || 0 : portion?.grams ?? null;
  const portionText = portion?.key === "custom" ? `${grams} g` : portion?.label ?? "";

  async function save(andShare: boolean) {
    if (!product || !totals) return;
    setSaving(andShare ? "share" : "log");
    try {
      // Brand fields are often company names ("COCA-COLA SERVICES SA/NV"), so only use them for very short names.
      const title = product.brand && product.name.length < 10 && product.brand.length <= 20 ? `${product.brand} ${product.name}` : product.name;
      const { meal } = await api.addMeal({
        day: params.day,
        mealType,
        title: title.slice(0, 80),
        items: [{ name: product.name, portion: portionText, grams: grams ?? 0, calories: totals.calories, protein: totals.protein, carbs: totals.carbs, fat: totals.fat, fiber: totals.fiber }],
        totals,
        healthScore: data?.healthScore,
        analysis: {
          insights: data?.insights ?? [],
          tags: [product.nutriScore ? `nutri-score ${product.nutriScore.toUpperCase()}` : "", product.novaGroup === 4 ? "ultra-processed" : ""].filter(Boolean),
          micronutrients: []
        },
        source: "barcode"
      });
      bump();
      if (andShare) {
        nav.replace({
          name: "share",
          params: { kind: "meal", mealId: meal.id, previewStats: { title: meal.title, calories: totals.calories, protein: totals.protein, healthScore: data?.healthScore ?? 0 } }
        });
      } else {
        nav.toast(`Logged ${totals.calories} kcal to ${mealType}`);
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
        <Text style={[font.h3, { flex: 1, textAlign: "center" }]}>Product</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: "100%", maxWidth: 560, alignSelf: "center" }}>
          {loading && !data && <Loading label={`Looking up ${params.code}`} />}
          {error && !data &&
            (error.includes("couldn't find") ? (
              <Empty
                icon="search-outline"
                title="Product not found"
                body={`No product matches ${params.code}. Photograph or describe the food instead.`}
                action="Describe the food"
                onAction={() => nav.replace({ name: "addFood", params: { mealType, day: params.day ?? todayStr() } })}
              />
            ) : (
              <ErrorBox message={error} onRetry={reload} />
            ))}

          {product && totals && (
            <FadeIn>
              <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
                {product.imageUrl ? (
                  <Image source={{ uri: product.imageUrl }} style={styles.image} resizeMode="contain" />
                ) : (
                  <View style={[styles.image, { alignItems: "center", justifyContent: "center" }]}>
                    <Ionicons name="cube-outline" size={26} color={colors.muted} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={font.h2} numberOfLines={3}>{product.name}</Text>
                  <Text style={font.small}>{[product.brand, product.quantity].filter(Boolean).join(" · ") || product.code}</Text>
                </View>
              </View>
              {(product.nutriScore || product.novaGroup) && (
                <View style={{ flexDirection: "row", gap: 6, marginTop: 16, flexWrap: "wrap" }}>
                  {product.nutriScore && <Chip label={`Nutri-Score ${product.nutriScore.toUpperCase()}`} />}
                  {product.novaGroup && <Chip label={`NOVA ${product.novaGroup} · ${NOVA_LABEL[product.novaGroup]}`} />}
                </View>
              )}

              <Card style={{ marginTop: 16 }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text style={[font.number, { fontSize: 30, flex: 1 }]}>
                    {totals.calories} <Text style={[font.small, { fontSize: 14 }]}>kcal</Text>
                  </Text>
                  {data?.healthScore != null && <ScoreBadge score={data.healthScore} />}
                </View>
                <Divider style={{ marginVertical: 14 }} />
                <View style={{ flexDirection: "row" }}>
                  <Macro label="Protein" value={totals.protein} />
                  <Macro label="Carbs" value={totals.carbs} />
                  <Macro label="Fat" value={totals.fat} />
                  <Macro label="Sugar" value={totals.sugar} />
                </View>
                <Text style={[font.small, { marginTop: 12 }]}>
                  Per 100 g: {product.per100g.calories} kcal · fiber {product.per100g.fiber} g · salt {Math.round((product.per100g.sodiumMg * 2.5) / 100) / 10} g
                </Text>
              </Card>

              <Text style={[font.label, { marginTop: 24, marginBottom: 10 }]}>Amount</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {portions.map((p) => (
                  <Chip key={p.key} label={p.label} active={p.key === portion?.key} onPress={() => setPortionKey(p.key)} />
                ))}
              </View>
              {portion?.key === "custom" && (
                <View style={{ marginTop: 12 }}>
                  <Field label="Grams" value={customGrams} onChangeText={(t) => setCustomGrams(t.replace(/[^0-9]/g, "").slice(0, 4))} keyboardType="number-pad" />
                </View>
              )}

              {!!data?.insights.length && (
                <View style={styles.insights}>
                  <Text style={[font.label, { marginBottom: 10 }]}>Guidance · {product.perServing ? servingText(product) : "100 g"}</Text>
                  {data.insights.map((t, i) => (
                    <View key={i} style={{ flexDirection: "row", gap: 10, marginBottom: 8 }}>
                      <View style={styles.dot} />
                      <Text style={[font.body, { flex: 1, color: colors.ink }]}>{t}</Text>
                    </View>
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
              <Text style={[font.small, { marginTop: 16, textAlign: "center" }]}>Product data from Open Food Facts.</Text>
            </FadeIn>
          )}
        </View>
      </ScrollView>
      {product && totals && (
        <View style={styles.footer}>
          <View style={{ flexDirection: "row", gap: 10, width: "100%", maxWidth: 560, alignSelf: "center" }}>
            <Button title="Add to diary" variant="secondary" style={{ flex: 1 }} loading={saving === "log"} disabled={!!saving || totals.calories <= 0} onPress={() => save(false)} />
            <Button title="Add and share" style={{ flex: 1.2 }} loading={saving === "share"} disabled={!!saving || totals.calories <= 0} onPress={() => save(true)} />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

function Macro({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[font.number, { fontSize: 16 }]}>{Math.round(value * 10) / 10} g</Text>
      <Text style={[font.small, { fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6 },
  image: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: colors.surface },
  insights: { marginTop: 20, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.ink, marginTop: 9 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 28, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }
});
