import { Ionicons } from "../components/Icon";
import React, { useState } from "react";
import { Image, Modal, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { api, mediaUrl } from "../api/client";
import type { Diary, Meal, MealType } from "../api/types";
import { DayPicker, oldestDay } from "../components/DayPicker";
import { GameCard } from "../components/GameCard";
import { LogoBadge } from "../components/Logo";
import { PushPrompt } from "../components/PushPrompt";
import { WORKOUT_KINDS } from "./ActivityScreen";
import { Button, Card, Chip, confirmAsync, Divider, ErrorBox, IconButton, Loading, ProgressBar, Ring, Row, Screen, SectionTitle, StreakBadge } from "../components/ui";
import { addDays, dayLabel, todayStr } from "../lib/date";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { useSteps } from "../state/steps";
import { colors, font, MEAL_META, radius, series } from "../theme";

const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner", "snack"];
const GLASS = 250;

export function TodayScreen() {
  const { me, streak, bump } = useSession();
  const nav = useNav();
  const [day, setDay] = useState(todayStr());
  const { data, error, loading, reload, setData } = useApi(() => api.diary(day), [day]);
  const unread = useApi(() => api.notifications(), []);
  const game = useApi(() => api.game(), []);
  const [addFor, setAddFor] = useState<MealType | null>(null);
  const [openMeal, setOpenMeal] = useState<Meal | null>(null);
  const isToday = day === todayStr();
  const isOldest = day <= oldestDay();
  const [picking, setPicking] = useState(false);
  const stepCounter = useSteps();

  async function changeWater(delta: number) {
    if (!data) return;
    setData({ ...data, waterMl: Math.max(0, data.waterMl + delta) });
    try {
      await api.water(delta, day);
      bump();
    } catch (e) {
      nav.toast((e as Error).message, "bad");
      reload();
    }
  }

  async function removeActivity(id: string, title: string) {
    if (!(await confirmAsync(`Remove ${title}?`, "It will be removed from your diary."))) return;
    try {
      await api.deleteActivity(id);
      bump();
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    }
  }

  return (
    <Screen
      refresh={
        <RefreshControl
          refreshing={false}
          onRefresh={() => {
            void stepCounter.sync();
            game.reload();
            reload();
          }}
        />
      }
    >
      <LogoBadge width={80} style={{ marginTop: 10 }} />
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={font.small}>{me?.displayName}</Text>
          <Pressable
            onPress={() => setPicking(true)}
            style={({ pressed }) => [styles.dayNav, pressed && { opacity: 0.6 }]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${dayLabel(day)}, open calendar`}
          >
            <Text style={font.h1}>{dayLabel(day)}</Text>
            <Ionicons name="chevron-down" size={18} color={colors.muted} />
          </Pressable>
        </View>
        <IconButton icon="chevron-back" label="Previous day" onPress={() => !isOldest && setDay(addDays(day, -1))} color={isOldest ? colors.faint : colors.ink} />
        <IconButton icon="chevron-forward" label="Next day" onPress={() => !isToday && setDay(addDays(day, 1))} color={isToday ? colors.faint : colors.ink} />
        <IconButton icon="notifications-outline" label="Notifications" onPress={() => nav.push({ name: "notifications" })} badge={unread.data?.unread} />
      </View>

      <PushPrompt />

      {game.data && isToday && <GameCard game={game.data} onPress={() => nav.push({ name: "game" })} />}

      {streak?.atRisk && isToday && (
        <Pressable onPress={() => nav.setTab("snap")} style={styles.notice} accessibilityRole="button">
          <Ionicons name="hourglass-outline" size={18} color={colors.ink} />
          <Text style={[font.body, { flex: 1, color: colors.ink }]}>Log a meal today to keep your {streak.current}-day streak.</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </Pressable>
      )}

      {loading && !data && <Loading />}
      {error && !data && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <>
          <Summary diary={data} streak={streak?.current ?? 0} atRisk={!!streak?.atRisk} />

          <SectionTitle title="Meals" action="Scan a meal" onAction={() => nav.setTab("snap")} />
          <Card style={{ paddingVertical: 4 }}>
            {MEAL_ORDER.map((type, idx) => (
              <View key={type}>
                {idx > 0 && <Divider />}
                <MealSection type={type} meals={data.meals.filter((m) => m.mealType === type)} onAdd={() => setAddFor(type)} onOpen={setOpenMeal} />
              </View>
            ))}
          </Card>

          <SectionTitle title="Hydration" />
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={[font.number, { fontSize: 22 }]}>
                  {(data.waterMl / 1000).toFixed(2)} <Text style={font.small}>of {(data.goals.waterMl / 1000).toFixed(1)} L</Text>
                </Text>
                <ProgressBar value={data.waterMl} max={data.goals.waterMl} />
              </View>
              <IconButton icon="remove" label="Remove 250 ml" onPress={() => changeWater(-GLASS)} />
              <IconButton icon="add" label="Add 250 ml" filled onPress={() => changeWater(GLASS)} />
            </View>
          </Card>

          <SectionTitle title="Exercise" action="Add exercise" onAction={() => nav.push({ name: "activity", params: { day } })} />
          <Card>
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
                <Text style={[font.number, { fontSize: 22 }]}>
                  {data.steps.toLocaleString()} <Text style={font.small}>steps</Text>
                </Text>
                <Text style={font.small}>Goal {data.goals.steps.toLocaleString()}</Text>
              </View>
              <ProgressBar value={data.steps} max={data.goals.steps} />
            </View>
            {isToday && (stepCounter.status === "off" || stepCounter.status === "blocked") && (
              <Button
                title={stepCounter.status === "blocked" ? "Allow step counting in settings" : "Count steps with this phone"}
                icon="footsteps-outline"
                variant="secondary"
                small
                onPress={stepCounter.enable}
                style={{ marginTop: 12 }}
              />
            )}
            {data.activities.length > 0 && <Divider style={{ marginTop: 14 }} />}
            {data.activities.map((a) => (
              <Row
                key={a.id}
                icon={a.kind === "steps" ? "footsteps-outline" : (WORKOUT_KINDS.find((k) => k.kind === a.kind)?.icon ?? "barbell-outline")}
                title={a.title}
                right={
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text style={font.small}>{a.minutes ? `${a.minutes} min · ` : ""}{a.calories} kcal</Text>
                    {/* The phone's own step entry would come straight back, so it has no remove button. */}
                    {a.title !== "Phone steps" && <IconButton icon="close" label={`Remove ${a.title}`} size={30} plain color={colors.muted} onPress={() => removeActivity(a.id, a.title)} />}
                  </View>
                }
              />
            ))}
            {data.activities.length === 0 && <Text style={[font.small, { marginTop: 12 }]}>Add exercise in two taps. It adds to your calorie budget.</Text>}
          </Card>
        </>
      )}

      <DayPicker
        visible={picking}
        selected={day}
        onClose={() => setPicking(false)}
        onSelect={(d) => {
          setDay(d);
          setPicking(false);
        }}
      />
      <AddSheet
        type={addFor}
        onClose={() => setAddFor(null)}
        onSnap={() => {
          setAddFor(null);
          nav.setTab("snap");
        }}
        onScan={(t) => {
          setAddFor(null);
          nav.push({ name: "scanner", params: { mealType: t, day } });
        }}
        onSearch={(t) => {
          setAddFor(null);
          nav.push({ name: "addFood", params: { mealType: t, day } });
        }}
      />
      <MealSheet
        meal={openMeal}
        onClose={() => setOpenMeal(null)}
        onChanged={() => {
          setOpenMeal(null);
          bump();
        }}
      />
    </Screen>
  );
}

function Summary({ diary, streak, atRisk }: { diary: Diary; streak: number; atRisk: boolean }) {
  const budget = diary.goals.calories + diary.burned;
  const over = diary.remaining < 0;
  const macros = [
    { label: "Protein", value: diary.totals.protein, goal: diary.goals.protein, color: series.protein },
    { label: "Carbs", value: diary.totals.carbs, goal: diary.goals.carbs, color: series.carbs },
    { label: "Fat", value: diary.totals.fat, goal: diary.goals.fat, color: series.fat }
  ];
  return (
    <Card style={{ padding: 20 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 20 }}>
        <Ring value={diary.totals.calories} max={budget} size={132} stroke={8} color={over ? colors.danger : colors.ink}>
          <Text style={[font.number, { fontSize: 28, color: over ? colors.danger : colors.ink }]}>{Math.abs(diary.remaining).toLocaleString()}</Text>
          <Text style={[font.small, { fontSize: 12 }]}>{over ? "kcal over" : "kcal left"}</Text>
        </Ring>
        <View style={{ flex: 1, gap: 12 }}>
          <Line label="Target" value={diary.goals.calories} />
          <Line label="Eaten" value={diary.totals.calories} />
          <Line label="Exercise" value={diary.burned} prefix="+" />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={font.small}>Streak</Text>
            <StreakBadge count={streak} atRisk={atRisk} size={14} />
          </View>
        </View>
      </View>
      <Divider style={{ marginVertical: 18 }} />
      <View style={{ flexDirection: "row", gap: 16 }}>
        {macros.map((m) => (
          <View key={m.label} style={{ flex: 1, gap: 6 }}>
            <Text style={font.small}>{m.label}</Text>
            <ProgressBar value={m.value} max={m.goal} color={m.color} />
            <Text style={[font.number, { fontSize: 13 }]}>
              {Math.round(m.value)}
              <Text style={{ color: colors.muted, fontWeight: "400" }}> / {m.goal} g</Text>
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function Line({ label, value, prefix = "" }: { label: string; value: number; prefix?: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text style={font.small}>{label}</Text>
      <Text style={[font.number, { fontSize: 14 }]}>
        {prefix}
        {Math.round(value).toLocaleString()}
      </Text>
    </View>
  );
}

function MealSection({ type, meals, onAdd, onOpen }: { type: MealType; meals: Meal[]; onAdd: () => void; onOpen: (m: Meal) => void }) {
  const meta = MEAL_META[type];
  const kcal = meals.reduce((s, m) => s + m.totals.calories, 0);
  return (
    <View style={{ paddingVertical: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 }}>
        <Ionicons name={meta.icon} size={18} color={colors.ink2} />
        <Text style={[font.h3, { flex: 1 }]}>{meta.label}</Text>
        <Text style={[font.small, { fontVariant: ["tabular-nums"] }]}>{meals.length ? `${Math.round(kcal)} kcal` : ""}</Text>
        <IconButton icon="add" label={`Add to ${meta.label}`} size={32} onPress={onAdd} />
      </View>
      {meals.map((m) => (
        <Pressable key={m.id} style={({ pressed }) => [styles.mealRow, pressed && { opacity: 0.6 }]} onPress={() => onOpen(m)} accessibilityRole="button" accessibilityLabel={`Open ${m.title}`}>
          {m.imageUrl ? (
            <Image source={{ uri: mediaUrl(m.imageUrl)! }} style={styles.thumb} />
          ) : (
            <View style={[styles.thumb, { alignItems: "center", justifyContent: "center" }]}>
              <Ionicons name={m.source === "barcode" ? "barcode-outline" : "restaurant-outline"} size={16} color={colors.muted} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={[font.body, { color: colors.ink }]} numberOfLines={1}>{m.title}</Text>
            <Text style={[font.small, { fontVariant: ["tabular-nums"] }]}>
              {Math.round(m.totals.calories)} kcal · P {Math.round(m.totals.protein)} · C {Math.round(m.totals.carbs)} · F {Math.round(m.totals.fat)}
            </Text>
          </View>
          {m.healthScore != null && <ScoreBadge score={m.healthScore} />}
        </Pressable>
      ))}
    </View>
  );
}

export function ScoreBadge({ score }: { score: number }) {
  return (
    <View style={styles.score} accessibilityLabel={`Meal score ${Math.round(score)} of 10`}>
      <Text style={styles.scoreText}>{Math.round(score)}/10</Text>
    </View>
  );
}

function AddSheet({ type, onClose, onSnap, onScan, onSearch }: { type: MealType | null; onClose: () => void; onSnap: () => void; onScan: (t: MealType) => void; onSearch: (t: MealType) => void }) {
  return (
    <Modal visible={!!type} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.grabber} />
          <Text style={[font.h2, { marginBottom: 8 }]}>Add to {type ? MEAL_META[type].label : ""}</Text>
          <Row icon="camera-outline" title="Photograph meal" subtitle="AI recognises the food" onPress={onSnap} right={<Ionicons name="chevron-forward" size={16} color={colors.faint} />} />
          <Divider />
          <Row icon="barcode-outline" title="Scan barcode" subtitle="Packaged food" onPress={() => type && onScan(type)} right={<Ionicons name="chevron-forward" size={16} color={colors.faint} />} />
          <Divider />
          <Row icon="search-outline" title="Search or describe" subtitle="Food list or a short description" onPress={() => type && onSearch(type)} right={<Ionicons name="chevron-forward" size={16} color={colors.faint} />} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function MealSheet({ meal, onClose, onChanged }: { meal: Meal | null; onClose: () => void; onChanged: () => void }) {
  const nav = useNav();
  const [busy, setBusy] = useState(false);
  if (!meal) return null;

  async function run(fn: () => Promise<unknown>, msg: string) {
    setBusy(true);
    try {
      await fn();
      nav.toast(msg);
      onChanged();
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { maxHeight: "88%" }]} onPress={() => undefined}>
          <View style={styles.grabber} />
          {meal.imageUrl && <Image source={{ uri: mediaUrl(meal.imageUrl)! }} style={styles.sheetImage} />}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[font.h2, { flex: 1 }]}>{meal.title}</Text>
            {meal.healthScore != null && <ScoreBadge score={meal.healthScore} />}
          </View>
          <Text style={[font.small, { marginTop: 4 }]}>
            {MEAL_META[meal.mealType].label} · {meal.time} · {Math.round(meal.totals.calories)} kcal
          </Text>
          <View style={styles.nutrients}>
            <Nutrient label="Protein" value={meal.totals.protein} />
            <Nutrient label="Carbs" value={meal.totals.carbs} />
            <Nutrient label="Fat" value={meal.totals.fat} />
            <Nutrient label="Fiber" value={meal.totals.fiber} />
          </View>
          {meal.items.length > 0 && (
            <View style={{ marginTop: 8 }}>
              {meal.items.map((it, idx) => (
                <View key={idx} style={styles.itemRow}>
                  <Text style={[font.body, { flex: 1 }]} numberOfLines={1}>{it.name} <Text style={font.small}>· {it.portion}</Text></Text>
                  <Text style={[font.small, { fontVariant: ["tabular-nums"] }]}>{Math.round(it.calories)} kcal</Text>
                </View>
              ))}
            </View>
          )}
          {meal.insights.length > 0 && (
            <View style={styles.insightBox}>
              {meal.insights.map((t, idx) => (
                <View key={idx} style={{ flexDirection: "row", gap: 8 }}>
                  <View style={styles.dot} />
                  <Text style={[font.body, { flex: 1 }]}>{t}</Text>
                </View>
              ))}
            </View>
          )}
          {meal.tags.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
              {meal.tags.map((t) => (
                <Chip key={t} label={t.replace(/-/g, " ")} />
              ))}
            </View>
          )}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 18 }}>
            <Button
              title="Share"
              icon="arrow-up-outline"
              small
              style={{ flex: 1 }}
              onPress={() => {
                onClose();
                nav.push({ name: "share", params: { kind: "meal", mealId: meal.id, imageUrl: meal.imageUrl, caption: "", previewStats: { title: meal.title, calories: meal.totals.calories, protein: meal.totals.protein, healthScore: meal.healthScore ?? 0 } } });
              }}
            />
            <Button title="Half portion" small variant="secondary" style={{ flex: 1 }} loading={busy} onPress={() => run(() => api.updateMeal(meal.id, { portionFactor: 0.5 }), "Portion halved")} />
          </View>
          <Button
            title="Delete"
            variant="danger"
            small
            style={{ marginTop: 8 }}
            onPress={async () => {
              if (await confirmAsync("Delete this meal?", "It will be removed from your diary.")) run(() => api.deleteMeal(meal.id), "Meal deleted");
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Nutrient({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[font.number, { fontSize: 16 }]}>{Math.round(value)} g</Text>
      <Text style={[font.small, { fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 12, paddingBottom: 20 },
  dayNav: { marginTop: 2, flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: radius.md, padding: 14, marginBottom: 16 },
  mealRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingLeft: 30 },
  thumb: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.surface },
  score: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm - 2, paddingHorizontal: 7, paddingVertical: 2 },
  scoreText: { fontWeight: "600", fontSize: 12, color: colors.ink2, fontVariant: ["tabular-nums"] },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 20, paddingTop: 10, paddingBottom: 34, width: "100%", maxWidth: 560, alignSelf: "center" },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line, alignSelf: "center", marginBottom: 16 },
  sheetImage: { width: "100%", height: 180, borderRadius: radius.lg, marginBottom: 14 },
  nutrients: { flexDirection: "row", marginTop: 16, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  itemRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  insightBox: { backgroundColor: colors.surface, borderRadius: radius.md, padding: 14, gap: 8, marginTop: 14 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.ink2, marginTop: 9 }
});
