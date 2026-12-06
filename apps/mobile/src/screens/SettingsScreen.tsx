import React, { useEffect, useState } from "react";
import { Linking, StyleSheet, Switch, Text, View } from "react-native";
import Constants from "expo-constants";
import { api } from "../api/client";
import { ServerAddress } from "../components/ServerAddress";
import type { NotificationPrefs, Profile } from "../api/types";
import { getPushPermission, pushSupport, registerForPush, type PushPermission } from "../lib/push";
import { LogoBadge } from "../components/Logo";
import { Avatar, Button, Card, Chip, confirmAsync, Field, Screen, SectionTitle, TopBar } from "../components/ui";
import { pickFromLibrary } from "../lib/image";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font } from "../theme";

export function SettingsScreen() {
  const nav = useNav();
  const { me, signOut, bump } = useSession();
  const health = useApi(() => api.health(), []);
  const [name, setName] = useState(me?.displayName ?? "");
  const [bio, setBio] = useState(me?.bio ?? "");
  const [goals, setGoals] = useState({
    calories: String(me?.goals.calories ?? ""),
    protein: String(me?.goals.protein ?? ""),
    carbs: String(me?.goals.carbs ?? ""),
    fat: String(me?.goals.fat ?? ""),
    waterMl: String(me?.goals.waterMl ?? ""),
    steps: String(me?.goals.steps ?? "")
  });
  const [goal, setGoal] = useState<Profile["goal"]>((me?.profile.goal as Profile["goal"]) ?? "maintain");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  if (!me) return null;

  async function run(key: string, fn: () => Promise<unknown>, msg: string) {
    setBusy(key);
    try {
      await fn();
      bump();
      nav.toast(msg, "good");
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBusy(null);
    }
  }

  const p = me.profile;
  const canRecalc = p.sex && p.birthYear && p.heightCm && p.weightKg && p.activityLevel;

  return (
    <Screen>
      <TopBar title="Settings" onBack={nav.pop} />

      <SectionTitle title="Profile" />
      <Card style={{ alignItems: "center", gap: 10 }}>
        <Avatar user={me} size={72} />
        <Button
          title="Change photo"
          small
          variant="secondary"
          loading={busy === "avatar"}
          onPress={async () => {
            const img = await pickFromLibrary().catch(() => null);
            if (img) run("avatar", () => api.uploadAvatar(img.base64), "Photo updated");
          }}
        />
        <View style={{ alignSelf: "stretch" }}>
          <Field label="Name" value={name} onChangeText={setName} maxLength={40} />
          <Field label="Bio" value={bio} onChangeText={setBio} maxLength={160} placeholder="What are you working towards?" />
          <Button title="Save profile" small loading={busy === "profile"} onPress={() => run("profile", () => api.updateMe({ displayName: name, bio }), "Profile saved")} />
        </View>
      </Card>

      <SectionTitle title="Goal" />
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {(["lose", "maintain", "gain"] as const).map((g) => (
            <Chip key={g} label={g === "lose" ? "Lose" : g === "gain" ? "Gain" : "Maintain"} active={goal === g} onPress={() => setGoal(g)} />
          ))}
        </View>
        <Button
          title="Recalculate plan"
          small
          disabled={!canRecalc}
          loading={busy === "recalc"}
          onPress={() =>
            run(
              "recalc",
              async () => {
                const profile = {
                  sex: p.sex!,
                  birthYear: p.birthYear!,
                  heightCm: p.heightCm!,
                  weightKg: p.weightKg!,
                  goalWeightKg: goal === "maintain" ? p.weightKg! : p.goalWeightKg ?? p.weightKg!,
                  activityLevel: p.activityLevel!,
                  goal,
                  diet: p.diet ?? "classic",
                  weeklyRateKg: p.weeklyRateKg ?? 0.5,
                  streakGoal: p.streakGoal ?? 14
                } as Profile;
                const { user } = await api.updateMe({ profile });
                setGoals({
                  calories: String(user.goals.calories),
                  protein: String(user.goals.protein),
                  carbs: String(user.goals.carbs),
                  fat: String(user.goals.fat),
                  waterMl: String(user.goals.waterMl),
                  steps: String(user.goals.steps)
                });
              },
              "Plan recalculated from your latest weight"
            )
          }
        />
      </Card>

      <SectionTitle title="Daily targets" />
      <Card>
        {(
          [
            ["calories", "Calories (kcal)"],
            ["protein", "Protein (g)"],
            ["carbs", "Carbs (g)"],
            ["fat", "Fat (g)"],
            ["waterMl", "Water (ml)"],
            ["steps", "Steps"]
          ] as const
        ).map(([k, label]) => (
          <Field key={k} label={label} value={goals[k]} keyboardType="number-pad" onChangeText={(t) => setGoals((g) => ({ ...g, [k]: t.replace(/[^0-9]/g, "") }))} />
        ))}
        <Button
          title="Save targets"
          small
          loading={busy === "goals"}
          onPress={() =>
            run(
              "goals",
              () =>
                api.updateMe({
                  goals: Object.fromEntries(Object.entries(goals).filter(([, v]) => v).map(([k, v]) => [k, Number(v)]))
                }),
              "Targets saved"
            )
          }
        />
      </Card>

      <SectionTitle title="Notifications" />
      <NotificationSettings />

      <SectionTitle title="Account" />
      <Card style={{ gap: 10 }}>
        <Text style={font.small}>Signed in as {me.email}</Text>
        <Button title="Log out" variant="secondary" onPress={signOut} />
        <Field label="Delete account (enter password)" value={password} onChangeText={setPassword} secureTextEntry placeholder="Password" />
        <Button
          title="Delete my account"
          variant="danger"
          disabled={!password}
          loading={busy === "delete"}
          onPress={async () => {
            if (!(await confirmAsync("Delete your account?", "All your meals, snaps and streaks will be permanently deleted. This can't be undone."))) return;
            setBusy("delete");
            try {
              await api.deleteAccount(password);
              await signOut();
            } catch (e) {
              nav.toast((e as Error).message, "bad");
              setBusy(null);
            }
          }}
        />
      </Card>
      <SectionTitle title="Blocked people" />
      <BlockedPeople />
      <Text style={[font.small, { marginTop: 10 }]}>
        Posts, comments and accounts that break our rules (nudity, harassment, violence, spam or dangerous advice) are removed. You can report anything from its ⋯ menu.
      </Text>

      <SectionTitle title="Server" />
      <Text style={font.small}>Food AI: {health.data?.aiProvider ?? "…"}</Text>
      <ServerAddress compact />
      <LogoBadge layout="stacked" width={72} style={{ alignSelf: "center", marginTop: 24 }} />
      <Text style={[font.small, { textAlign: "center", marginTop: 10 }]}>Version {APP_VERSION}</Text>
    </Screen>
  );
}

const APP_VERSION = Constants.expoConfig?.version ?? "";

function BlockedPeople() {
  const nav = useNav();
  const { bump } = useSession();
  const { data, loading, error, reload } = useApi(() => api.blocks(), []);
  if (loading && !data) return <Text style={font.small}>Loading…</Text>;
  if (error && !data) return <Text style={font.small}>Couldn't load this list.</Text>;
  if (!data?.users.length) return <Text style={font.small}>You haven't blocked anyone.</Text>;
  return (
    <Card style={{ paddingVertical: 4 }}>
      {data.users.map((u, i) => (
        <View key={u.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: colors.line }}>
          <Avatar user={u} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={font.h3}>{u.displayName}</Text>
            <Text style={font.small}>@{u.username}</Text>
          </View>
          <Button
            title="Unblock"
            small
            variant="secondary"
            onPress={async () => {
              try {
                await api.unblock(u.id);
                nav.toast(`Unblocked ${u.displayName}`);
                bump();
                reload();
              } catch (e) {
                nav.toast((e as Error).message, "bad");
              }
            }}
          />
        </View>
      ))}
    </Card>
  );
}

const PREFS: Array<{ key: keyof NotificationPrefs; label: string; hint: string }> = [
  { key: "streaks", label: "Streak alerts", hint: "8 pm heads-up if a streak is about to end, and when a freeze is used" },
  { key: "reminders", label: "Daily reminders", hint: "Meals, water and movement. At most 3 a day, only for what you use, never at night" },
  { key: "nudges", label: "Nudges", hint: "When a friend pokes you to snap" },
  { key: "social", label: "Friends activity", hint: "Reactions, comments and friend requests" }
];

function NotificationSettings() {
  const nav = useNav();
  const { me, bump } = useSession();
  const [prefs, setPrefs] = useState<NotificationPrefs>(me?.notifications ?? { social: true, nudges: true, streaks: true, reminders: true });
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const [busy, setBusy] = useState(false);
  const support = pushSupport();

  useEffect(() => {
    getPushPermission().then(setPermission).catch(() => setPermission("unsupported"));
  }, []);

  async function toggle(key: keyof NotificationPrefs, value: boolean) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      await api.updateMe({ notifications: { [key]: value } });
      bump();
    } catch (e) {
      setPrefs(prefs);
      nav.toast((e as Error).message, "bad");
    }
  }

  return (
    <Card style={{ gap: 4 }}>
      <View style={{ paddingBottom: 8, gap: 8 }}>
        {!support.ok ? (
          <Text style={font.small}>{support.reason}</Text>
        ) : permission === "granted" ? (
          <Text style={[font.small, { color: colors.ink }]}>Push notifications are on for this phone.</Text>
        ) : permission === "denied" ? (
          <>
            <Text style={font.small}>Notifications are blocked for Yumlly in your phone's settings.</Text>
            <Button title="Open phone settings" small variant="secondary" onPress={() => Linking.openSettings()} />
          </>
        ) : (
          <Button
            title="Turn on push notifications"
            small
            loading={busy}
            onPress={async () => {
              setBusy(true);
              try {
                const token = await registerForPush(true);
                setPermission(await getPushPermission());
                if (token) nav.toast("Notifications turned on");
              } catch (e) {
                nav.toast((e as Error).message, "bad");
              } finally {
                setBusy(false);
              }
            }}
          />
        )}
      </View>
      {PREFS.map((p) => (
        <View key={p.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }}>
          <View style={{ flex: 1 }}>
            <Text style={[font.body, { color: colors.ink, fontWeight: "500" }]}>{p.label}</Text>
            <Text style={font.small}>{p.hint}</Text>
          </View>
          <Switch
            value={prefs[p.key]}
            onValueChange={(v) => toggle(p.key, v)}
            trackColor={{ true: colors.ink, false: colors.surface2 }}
            thumbColor={colors.white}
            accessibilityLabel={p.label}
          />
        </View>
      ))}
    </Card>
  );
}
