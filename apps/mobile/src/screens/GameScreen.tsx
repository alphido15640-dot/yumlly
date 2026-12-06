import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "../api/client";
import { moodFor, streakLine } from "../components/GameCard";
import { Ionicons, isIconName } from "../components/Icon";
import { Mascot, PixelStars } from "../components/Mascot";
import { Button, Card, Divider, ErrorBox, Loading, ProgressBar, Screen, SectionTitle, TopBar } from "../components/ui";
import { dayLabel } from "../lib/date";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font, radius } from "../theme";

/** Streak, level, freezes, today's goals and badges in one place. */
export function GameScreen() {
  const nav = useNav();
  const { bump } = useSession();
  const { data: game, error, loading, reload, setData } = useApi(() => api.game(), []);
  const [buying, setBuying] = useState(false);

  async function buyFreeze() {
    setBuying(true);
    try {
      setData(await api.buyFreeze());
      nav.toast("Streak freeze added");
      bump();
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBuying(false);
    }
  }

  return (
    <Screen>
      <TopBar title="Your progress" onBack={nav.pop} />
      {loading && !game && <Loading />}
      {error && !game && <ErrorBox message={error} onRetry={reload} />}
      {game && (
        <>
          <View style={styles.hero}>
            <Mascot mood={moodFor(game)} size={72} color={colors.white} />
            <Text style={styles.heroNumber}>
              {game.streak.current}
              <Text style={styles.heroUnit}> day streak</Text>
            </Text>
            <Text style={styles.heroSub}>{streakLine(game)}</Text>
            <View style={{ marginTop: 12 }}>
              <PixelStars count={game.streak.tierIndex + 1} total={game.tiers.length} size={16} color={colors.white} dim="rgba(255,255,255,0.25)" />
            </View>
            <Text style={[styles.heroSub, { marginTop: 10 }]}>Best streak {game.streak.longest} days</Text>
          </View>

          <SectionTitle title="Level" />
          <Card>
            <View style={styles.between}>
              <Text style={[font.number, { fontSize: 26 }]}>Level {game.xp.level}</Text>
              <Text style={font.small}>{game.xp.total.toLocaleString()} XP</Text>
            </View>
            <View style={{ marginTop: 12 }}>
              <ProgressBar value={game.xp.total - game.xp.levelFloor} max={game.xp.nextLevelAt - game.xp.levelFloor} height={5} />
            </View>
            <Text style={[font.small, { marginTop: 8 }]}>
              {(game.xp.nextLevelAt - game.xp.total).toLocaleString()} XP to level {game.xp.level + 1} · {game.xp.week.toLocaleString()} XP this week
            </Text>
          </Card>

          <SectionTitle title="Today's goals" />
          <Card style={{ paddingVertical: 4 }}>
            {game.goals.items.map((g, i) => (
              <View key={g.id}>
                {i > 0 && <Divider />}
                <View style={styles.goalRow}>
                  <View style={[styles.check, g.done && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
                    {g.done && <Ionicons name="checkmark" size={14} color={colors.white} />}
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={font.h3}>{g.label}</Text>
                    <ProgressBar value={g.progress} max={1} height={3} />
                    <Text style={font.small}>{g.detail}</Text>
                  </View>
                  <Text style={[font.small, { fontVariant: ["tabular-nums"] }]}>+{g.xp} XP</Text>
                </View>
              </View>
            ))}
          </Card>
          <Text style={[font.small, { marginTop: 8 }]}>
            {game.goals.perfect ? "Perfect day. All three goals are done." : "Finish all three for a perfect day and a 25 XP bonus. Only a logged meal keeps your streak alive."}
          </Text>

          <SectionTitle title="Streak freezes" />
          <Card>
            <View style={styles.between}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                {Array.from({ length: game.streak.maxFreezes }, (_, i) => (
                  <View key={i} style={[styles.freeze, i < game.streak.freezes && styles.freezeOn]}>
                    <Ionicons name="snow" size={18} color={i < game.streak.freezes ? colors.white : colors.faint} />
                  </View>
                ))}
              </View>
              <Text style={font.small}>{game.streak.freezes} of {game.streak.maxFreezes}</Text>
            </View>
            <Text style={[font.body, { marginTop: 12 }]}>
              A freeze covers a day you miss, so your streak carries on. It is used automatically. You earn one every 7 days of streak, or you can get one with XP.
            </Text>
            <Button
              title={game.streak.freezes >= game.streak.maxFreezes ? "Freezes full" : `Get a freeze for ${game.streak.freezeCost} XP`}
              variant="secondary"
              small
              loading={buying}
              disabled={game.streak.freezes >= game.streak.maxFreezes || game.xp.balance < game.streak.freezeCost}
              onPress={buyFreeze}
              style={{ marginTop: 12 }}
            />
            <Text style={[font.small, { marginTop: 8 }]}>You have {game.xp.balance.toLocaleString()} XP to spend. Spending never lowers your level.</Text>
            {game.freezeHistory.length > 0 && (
              <View style={{ marginTop: 14 }}>
                <Text style={font.label}>Freeze history</Text>
                {game.freezeHistory.map((f) => (
                  <View key={f.day} style={styles.historyRow}>
                    <Ionicons name="snow-outline" size={14} color={colors.muted} />
                    <Text style={font.body}>Used on {dayLabel(f.day)}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>

          <SectionTitle title="Streak tiers" />
          <Card style={{ paddingVertical: 4 }}>
            {game.tiers.map((t, i) => {
              const reached = game.streak.current >= t.at;
              const current = game.streak.tierIndex === i;
              return (
                <View key={t.name}>
                  {i > 0 && <Divider />}
                  <View style={styles.tierRow}>
                    <PixelStars count={i + 1} total={game.tiers.length} size={9} color={reached ? colors.ink : colors.faint} dim={colors.surface2} />
                    <Text style={[font.h3, { flex: 1 }, !reached && { color: colors.muted }]}>{t.name}</Text>
                    <Text style={[font.small, current && { color: colors.ink, fontWeight: "600" }]}>{current ? "You are here" : `${t.at} day${t.at === 1 ? "" : "s"}`}</Text>
                  </View>
                </View>
              );
            })}
          </Card>

          <SectionTitle title={`Badges · ${game.badges.filter((b) => b.earned).length} of ${game.badges.length}`} />
          <View style={styles.badges}>
            {game.badges.map((b) => (
              <View key={b.id} style={styles.badge} accessibilityLabel={`${b.name}: ${b.description}${b.earned ? ", earned" : `, ${b.value} of ${b.target}`}`}>
                <View style={[styles.badgeIcon, b.earned && styles.badgeEarned]}>
                  <Ionicons name={isIconName(b.icon) ? b.icon : "ribbon-outline"} size={20} color={b.earned ? colors.white : colors.faint} />
                </View>
                <Text style={[styles.badgeName, !b.earned && { color: colors.muted }]} numberOfLines={2}>{b.name}</Text>
                <Text style={styles.badgeSub} numberOfLines={2}>{b.earned ? "Earned" : b.target > 1 ? `${b.value} of ${b.target}` : b.description}</Text>
              </View>
            ))}
          </View>

          <SectionTitle title="How you earn XP" />
          <Card style={{ paddingVertical: 4 }}>
            {[
              ["Log a meal", "10 XP, 5 more for a photo meal"],
              ["Meals, water and movement goals", "15 XP each"],
              ["All three in one day", "25 XP bonus"],
              ["Streak milestones", "15 to 500 XP"],
              ["Weigh in, or share a post", "5 XP"]
            ].map(([a, b], i) => (
              <View key={a}>
                {i > 0 && <Divider />}
                <View style={[styles.between, { paddingVertical: 12, gap: 12 }]}>
                  <Text style={[font.body, { color: colors.ink, flex: 1 }]}>{a}</Text>
                  <Text style={font.small}>{b}</Text>
                </View>
              </View>
            ))}
          </Card>
          <Text style={[font.small, { marginTop: 8 }]}>You can earn for today and yesterday. XP sets the weekly ranking among friends.</Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: 24, alignItems: "center", marginTop: 8 },
  heroNumber: { ...font.number, fontSize: 44, color: colors.white, marginTop: 10 },
  heroUnit: { fontSize: 16, fontWeight: "400", color: "#A1A1A6" },
  heroSub: { color: "#A1A1A6", fontSize: 14, textAlign: "center", marginTop: 2 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  goalRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.faint, alignItems: "center", justifyContent: "center" },
  freeze: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  freezeOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  tierRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 },
  badges: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  badge: { width: "31%", alignItems: "center", gap: 6, paddingVertical: 14, paddingHorizontal: 6, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line },
  badgeIcon: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  badgeEarned: { backgroundColor: colors.ink, borderColor: colors.ink },
  badgeName: { fontSize: 12, fontWeight: "600", color: colors.ink, textAlign: "center" },
  badgeSub: { fontSize: 11, color: colors.muted, textAlign: "center" }
});
