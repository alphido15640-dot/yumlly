import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../api/client";
import { addDays, todayStr } from "../lib/date";
import { useApi } from "../state/session";
import { colors, font, radius } from "../theme";

/** How far back the diary can be browsed, today included. */
export const HISTORY_DAYS = 30;
export const oldestDay = () => addDays(todayStr(), 1 - HISTORY_DAYS);

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parts = (day: string) => day.split("-").map(Number);
/** 0 = Monday. */
const weekday = (day: string) => {
  const [y, m, d] = parts(day);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
};

/** Calendar of the last 30 days. Whole weeks are drawn; days outside the range are greyed out. */
export function DayPicker({ visible, selected, onSelect, onClose }: { visible: boolean; selected: string; onSelect: (day: string) => void; onClose: () => void }) {
  if (!visible) return null;
  return <Sheet selected={selected} onSelect={onSelect} onClose={onClose} />;
}

function Sheet({ selected, onSelect, onClose }: { selected: string; onSelect: (day: string) => void; onClose: () => void }) {
  const today = todayStr();
  const oldest = oldestDay();
  const { data } = useApi(() => api.streak(), []);
  const logged = new Set(data?.calendar.filter((c) => c.active).map((c) => c.day));

  const days: string[] = [];
  for (let day = addDays(oldest, -weekday(oldest)); day <= addDays(today, 6 - weekday(today)); day = addDays(day, 1)) days.push(day);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const month = (day: string) => `${MONTHS[parts(day)[1] - 1]} ${parts(day)[0]}`;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close calendar">
        <Pressable style={styles.box} onPress={() => undefined}>
          <Text style={font.h2}>{month(oldest) === month(today) ? month(today) : `${month(oldest)} – ${month(today)}`}</Text>
          <Text style={[font.small, { marginTop: 4, color: colors.ink }]}>Data is available for the last {HISTORY_DAYS} days only.</Text>

          <View style={[styles.week, { marginTop: 16 }]}>
            {WEEKDAYS.map((w) => (
              <Text key={w} style={[styles.cell, styles.weekday]}>{w}</Text>
            ))}
          </View>
          {weeks.map((week) => (
            <View key={week[0]} style={styles.week}>
              {week.map((day) => {
                const available = day >= oldest && day <= today;
                const active = day === selected;
                const date = parts(day)[2];
                return (
                  <View key={day} style={styles.cell}>
                    <Pressable
                      disabled={!available}
                      onPress={() => onSelect(day)}
                      style={[styles.day, day === today && styles.today, active && styles.selected]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active, disabled: !available }}
                      accessibilityLabel={`${date} ${month(day)}${logged.has(day) ? ", logged" : ""}${available ? "" : ", not available"}`}
                    >
                      <Text style={[styles.date, !available && { color: colors.faint }, active && { color: colors.white }]}>{date}</Text>
                      <View style={[styles.dot, available && logged.has(day) && { backgroundColor: active ? colors.white : colors.ink }]} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))}

          <View style={styles.footer}>
            <Text style={font.small}>A dot marks a day with a log.</Text>
            <Pressable onPress={() => onSelect(today)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Go to today">
              <Text style={[font.small, { color: colors.ink, fontWeight: "600" }]}>Go to today</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 },
  box: { backgroundColor: colors.card, borderRadius: radius.xl, padding: 18, width: "100%", maxWidth: 420, alignSelf: "center" },
  week: { flexDirection: "row" },
  cell: { flex: 1, alignItems: "center", paddingVertical: 2 },
  weekday: { fontSize: 11, fontWeight: "600", color: colors.muted, textAlign: "center" },
  day: { width: 38, height: 42, borderRadius: radius.sm + 2, alignItems: "center", justifyContent: "center", gap: 3, borderWidth: 1, borderColor: "transparent" },
  today: { borderColor: colors.ink },
  selected: { backgroundColor: colors.ink },
  date: { fontSize: 14, fontWeight: "500", color: colors.ink, fontVariant: ["tabular-nums"] },
  dot: { width: 4, height: 4, borderRadius: 2 },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 14 }
});
