import { Ionicons, isIconName } from "../components/Icon";
import React, { useState } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { api } from "../api/client";
import type { WeekInsights } from "../api/types";
import { Avatar, Button, Card, Divider, Field, IconButton, Loading, ProgressBar, Screen, SectionTitle, Stat, type IconName } from "../components/ui";
import { prettyDate, shortDay } from "../lib/date";
import { LogoBadge } from "../components/Logo";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font, radius } from "../theme";

export function ProgressScreen() {
  const nav = useNav();
  const { me } = useSession();
  const streak = useApi(() => api.streak(), []);
  const week = useApi(() => api.week(), []);
  const weights = useApi(() => api.weights(90), []);

  return (
    <Screen
      refresh={
        <RefreshControl
          refreshing={false}
          onRefresh={() => {
            streak.reload();
            week.reload();
            weights.reload();
          }}
        />
      }
    >
      <LogoBadge width={80} style={{ marginTop: 10 }} />
      <View style={styles.header}>
        {me && <Avatar user={me} size={52} />}
        <View style={{ flex: 1 }}>
          <Text style={font.h2}>{me?.displayName}</Text>
          <Text style={font.small}>@{me?.username}</Text>
        </View>
        <IconButton icon="settings-outline" label="Settings" onPress={() => nav.push({ name: "settings" })} />
      </View>

      <SectionTitle title="Consistency" />
      {streak.data ? (
        <>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <Text style={[font.number, { fontSize: 40 }]}>
                {streak.data.streak.current}
                <Text style={[font.small, { fontSize: 15 }]}> day streak</Text>
              </Text>
              <Text style={[font.small, { marginTop: 2 }]}>
                {streak.data.streak.activeToday ? "Logged today" : streak.data.streak.current ? "Log today to continue" : "Log anything to begin"}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={font.small}>Best {streak.data.streak.longest}</Text>
              <Text style={font.small}>{streak.data.totalActiveDays} days logged</Text>
            </View>
          </View>
          <View style={{ marginTop: 16, gap: 6 }}>
            <ProgressBar value={streak.data.streak.current} max={streak.data.goal} />
            <Text style={font.small}>
              {Math.min(streak.data.streak.current, streak.data.goal)} of {streak.data.goal} days toward your goal
            </Text>
          </View>
          <StreakGrid days={streak.data.calendar} />
          <Text style={[font.small, { marginTop: 8 }]}>Last 5 weeks · filled days have a meal, a snowflake means a freeze covered the day</Text>
        </Card>
        <Card onPress={() => nav.push({ name: "game" })} style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Ionicons name="ribbon-outline" size={20} color={colors.ink} />
          <View style={{ flex: 1 }}>
            <Text style={font.h3}>Level, badges and freezes</Text>
            <Text style={font.small}>See your streak tiers and what you have earned</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.faint} />
        </Card>
        </>
      ) : (
        <Loading />
      )}

      <SectionTitle title="This week" />
      {week.data ? <WeekCard week={week.data} /> : <Loading />}

      {week.data && week.data.insights.length > 0 && (
        <>
          <SectionTitle title="Insights" />
          <Card style={{ paddingVertical: 4 }}>
            {week.data.insights.map((ins, i) => (
              <View key={i}>
                {i > 0 && <Divider />}
                <View style={styles.insight}>
                  <Ionicons name={isIconName(ins.icon) ? ins.icon : "information-circle-outline"} size={18} color={colors.ink2} />
                  <Text style={[font.body, { flex: 1, color: colors.ink }]}>{ins.text}</Text>
                </View>
              </View>
            ))}
          </Card>
        </>
      )}

      {week.data && week.data.topFoods.length > 0 && (
        <>
          <SectionTitle title="Most logged" />
          <Card style={{ paddingVertical: 4 }}>
            {week.data.topFoods.map((f, i) => (
              <View key={f.name}>
                {i > 0 && <Divider />}
                <View style={{ flexDirection: "row", paddingVertical: 12 }}>
                  <Text style={[font.body, { flex: 1, color: colors.ink }]}>{f.name}</Text>
                  <Text style={[font.small, { fontVariant: ["tabular-nums"] }]}>{f.count}×</Text>
                </View>
              </View>
            ))}
          </Card>
        </>
      )}

      <SectionTitle title="Weight" />
      <WeightCard data={weights.data} onLogged={weights.reload} />
    </Screen>
  );
}

const GAP = 6;

/**
 * Seven squares to a row. Sizes come from the measured width: percentage widths with an aspect
 * ratio take up space on Android but can fail to paint.
 */
function StreakGrid({ days }: { days: Array<{ day: string; active: boolean; frozen: boolean }> }) {
  const [width, setWidth] = useState(0);
  const size = Math.floor((width - GAP * 6) / 7);
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(i * 7, i * 7 + 7));
  return (
    <View style={styles.calendar} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {size > 0 &&
        weeks.map((week) => (
          <View key={week[0].day} style={styles.calRow}>
            {week.map((c) => (
              <View
                key={c.day}
                style={[styles.calCell, { width: size, height: size }, c.active && styles.calCellActive, c.frozen && styles.calCellFrozen]}
                accessible
                accessibilityLabel={`${c.day} ${c.active ? "meal logged" : c.frozen ? "covered by a streak freeze" : "no meal logged"}`}
              >
                {c.frozen && <Ionicons name="snow" size={Math.max(10, size * 0.5)} color={colors.ink} />}
              </View>
            ))}
          </View>
        ))}
    </View>
  );
}

function WeekCard({ week }: { week: WeekInsights }) {
  const max = Math.max(week.goals.calories * 1.3, ...week.days.map((d) => d.calories));
  const H = 120;
  return (
    <Card>
      <View style={{ flexDirection: "row", marginBottom: 20 }}>
        <Stat label="Avg kcal" value={week.summary.avgCalories} />
        <Stat label="Avg protein" value={week.summary.avgProtein} unit="g" />
        <Stat label="Meal score" value={week.summary.avgHealthScore ?? "–"} />
      </View>
      <View style={{ height: H + 22 }}>
        <View style={[styles.goalLine, { bottom: 22 + (week.goals.calories / max) * H }]} />
        <View style={styles.bars}>
          {week.days.map((d) => (
            <View key={d.day} style={{ alignItems: "center", flex: 1, gap: 8 }}>
              <View style={{ height: H, justifyContent: "flex-end" }}>
                <View
                  style={{
                    width: 14,
                    height: Math.max(3, (d.calories / max) * H),
                    borderRadius: 4,
                    backgroundColor: d.calories === 0 ? colors.surface2 : d.calories > week.goals.calories + d.burned ? colors.danger : colors.ink
                  }}
                />
              </View>
              <Text style={[font.small, { fontSize: 11 }]}>{shortDay(d.day)}</Text>
            </View>
          ))}
        </View>
      </View>
      <Text style={[font.small, { marginTop: 12 }]}>
        Line marks your {week.goals.calories.toLocaleString()} kcal target · {week.summary.loggedDays} of 7 days logged
      </Text>
    </Card>
  );
}

function WeightCard({ data, onLogged }: { data: Awaited<ReturnType<typeof api.weights>> | null; onLogged: () => void }) {
  const nav = useNav();
  const { bump } = useSession();
  const [kg, setKg] = useState("");
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading />;
  const entries = data.entries;
  const latest = entries[entries.length - 1]?.kg ?? data.startWeightKg;
  const start = data.startWeightKg;
  const goal = data.goalWeightKg;

  const W = 300;
  const H = 100;
  const values = [...entries.map((e) => e.kg), ...(goal ? [goal] : [])];
  const lo = Math.min(...values) - 0.5;
  const hi = Math.max(...values) + 0.5;
  const x = (i: number) => (entries.length <= 1 ? W / 2 : (i / (entries.length - 1)) * (W - 12) + 6);
  const y = (v: number) => H - ((v - lo) / (hi - lo || 1)) * (H - 12) - 6;

  async function log() {
    const n = Number(kg.replace(",", "."));
    if (!Number.isFinite(n) || n < 30 || n > 350) return nav.toast("Enter a weight between 30 and 350 kg", "bad");
    setBusy(true);
    try {
      await api.logWeight(n);
      setKg("");
      nav.toast("Weight logged");
      onLogged();
      bump();
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <View style={{ flexDirection: "row", marginBottom: 16 }}>
        <Stat label="Current" value={latest ?? "–"} unit="kg" />
        <Stat label="Change" value={latest != null && start != null ? `${latest - start > 0 ? "+" : ""}${(latest - start).toFixed(1)}` : "–"} unit="kg" />
        <Stat label="Goal" value={goal ?? "–"} unit="kg" />
      </View>
      {entries.length > 1 && (
        <View>
          <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
            {goal != null && <Line x1={0} x2={W} y1={y(goal)} y2={y(goal)} stroke={colors.faint} strokeDasharray="4 4" strokeWidth={1} />}
            <Polyline points={entries.map((e, i) => `${x(i)},${y(e.kg)}`).join(" ")} fill="none" stroke={colors.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={x(entries.length - 1)} cy={y(entries[entries.length - 1].kg)} r={4} fill={colors.ink} />
          </Svg>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
            <Text style={[font.small, { fontSize: 11 }]}>{prettyDate(entries[0].day)}</Text>
            <Text style={[font.small, { fontSize: 11 }]}>{prettyDate(entries[entries.length - 1].day)}</Text>
          </View>
        </View>
      )}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 16, alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <Field value={kg} onChangeText={setKg} placeholder="Today's weight (kg)" keyboardType="decimal-pad" />
        </View>
        <Button title="Log" small onPress={log} loading={busy} disabled={!kg} style={{ marginTop: 5 }} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 14, paddingTop: 12 },
  calendar: { gap: GAP, marginTop: 20 },
  calRow: { flexDirection: "row", gap: GAP },
  calCell: { borderRadius: 6, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" },
  calCellActive: { backgroundColor: colors.ink },
  calCellFrozen: { backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.ink },
  bars: { flexDirection: "row", alignItems: "flex-end" },
  goalLine: { position: "absolute", left: 0, right: 0, borderTopWidth: 1, borderStyle: "dashed", borderColor: colors.faint },
  insight: { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 12 }
});
