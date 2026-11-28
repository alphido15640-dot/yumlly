import { Ionicons } from "../components/Icon";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../api/client";
import type { Food, MealType } from "../api/types";
import { Button, Chip, Divider, Field, Loading, Row, Screen, SectionTitle, TopBar } from "../components/ui";
import { useNav } from "../state/nav";
import { useSession } from "../state/session";
import { colors, font, MEAL_META } from "../theme";

const SERVINGS = [0.5, 1, 1.5, 2, 3];

export function AddFoodScreen({ params }: { params: { mealType: MealType; day: string } }) {
  const nav = useNav();
  const { bump } = useSession();
  const [q, setQ] = useState("");
  const [foods, setFoods] = useState<Food[] | null>(null);
  const [picked, setPicked] = useState<Food | null>(null);
  const [servings, setServings] = useState(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      api.foods(q).then((r) => setFoods(r.foods)).catch(() => setFoods([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  async function add(food: Food, n: number) {
    setBusy(true);
    try {
      const r = (v: number) => Math.round(v * n * 10) / 10;
      await api.addMeal({
        day: params.day,
        mealType: params.mealType,
        title: food.name,
        items: [{ name: food.name, portion: n === 1 ? food.serving : `${n} x ${food.serving}`, grams: Math.round(food.grams * n), calories: Math.round(food.calories * n), protein: r(food.protein), carbs: r(food.carbs), fat: r(food.fat), fiber: r(food.fiber) }],
        totals: { calories: Math.round(food.calories * n), protein: r(food.protein), carbs: r(food.carbs), fat: r(food.fat), fiber: r(food.fiber), sugar: r(food.sugar), sodiumMg: Math.round(food.sodiumMg * n) },
        analysis: { micronutrients: food.micros },
        source: "manual"
      });
      bump();
      nav.toast(`Added ${food.name} to ${MEAL_META[params.mealType].label.toLowerCase()}`);
      nav.pop();
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  }

  const words = q.trim().split(/\s+/).length;

  return (
    <Screen>
      <TopBar title={`Add to ${MEAL_META[params.mealType].label}`} onBack={nav.pop} />
      <Field value={q} onChangeText={setQ} placeholder='Search foods or describe: "2 eggs and toast"' autoFocus right={<Ionicons name="search" size={18} color={colors.muted} />} />

      <Row
        icon="barcode-outline"
        title="Scan a barcode"
        subtitle="Packaged food"
        onPress={() => nav.replace({ name: "scanner", params: { mealType: params.mealType, day: params.day } })}
        right={<Ionicons name="chevron-forward" size={16} color={colors.faint} />}
      />
      {q.trim().length > 2 && (
        <>
          <Divider />
          <Row
            icon="sparkles-outline"
            title={words > 1 ? `Analyse "${q.trim()}"` : `Estimate "${q.trim()}"`}
            subtitle="AI calculates nutrition from your description"
            onPress={() => nav.replace({ name: "analysis", params: { note: q.trim(), mealType: params.mealType, day: params.day } })}
            right={<Ionicons name="chevron-forward" size={16} color={colors.faint} />}
          />
        </>
      )}

      <SectionTitle title={q ? "Matches" : "Common foods"} />
      {!foods && <Loading />}
      {foods?.length === 0 && <Text style={font.small}>No matches. Use the AI option above.</Text>}
      {foods?.map((f) => (
        <Pressable key={f.id} accessibilityRole="button" onPress={() => { setPicked(picked?.id === f.id ? null : f); setServings(1); }} style={[styles.row, picked?.id === f.id && { backgroundColor: colors.surface }]}>
          <View style={{ flex: 1 }}>
            <Text style={[font.body, { color: colors.ink, fontWeight: "500" }]}>{f.name}</Text>
            <Text style={[font.small, { fontVariant: ["tabular-nums"] }]}>
              {f.serving} · {f.calories} kcal · P {f.protein} · C {f.carbs} · F {f.fat}
            </Text>
            {picked?.id === f.id && (
              <View style={{ marginTop: 10, gap: 10 }}>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {SERVINGS.map((s) => (
                    <Chip key={s} label={`${s}×`} active={servings === s} onPress={() => setServings(s)} />
                  ))}
                </View>
                <Button title={`Add ${Math.round(f.calories * servings)} kcal`} small onPress={() => add(f, servings)} loading={busy} />
              </View>
            )}
          </View>
          {picked?.id !== f.id && <Ionicons name="add" size={20} color={colors.ink2} />}
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14, paddingHorizontal: 12, marginHorizontal: -12, borderRadius: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }
});
