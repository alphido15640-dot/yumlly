import { Ionicons } from "../components/Icon";
import React, { useEffect, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { api } from "../api/client";
import type { SearchUser } from "../api/types";
import { LogoBadge } from "../components/Logo";
import { Avatar, Button, Card, Divider, Empty, ErrorBox, Field, Loading, Screen, Segmented, SectionTitle, StreakBadge } from "../components/ui";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font } from "../theme";
import { NudgeButton } from "./FeedScreen";

type Tab = "streaks" | "board" | "add";

export function FriendsScreen() {
  const [view, setView] = useState<Tab>("streaks");
  const requests = useApi(() => api.friendRequests(), []);
  const incoming = requests.data?.incoming.length ?? 0;

  return (
    <Screen refresh={<RefreshControl refreshing={false} onRefresh={requests.reload} />}>
      <LogoBadge width={80} style={{ marginTop: 10 }} />
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 8, paddingBottom: 16 }}>
        <Text style={[font.h1, { flex: 1 }]}>Friends</Text>
        {incoming > 0 && view !== "add" && (
          <Pressable onPress={() => setView("add")} accessibilityRole="button" style={styles.reqPill}>
            <Text style={{ fontWeight: "500", fontSize: 13, color: colors.white }}>{incoming} request{incoming > 1 ? "s" : ""}</Text>
          </Pressable>
        )}
      </View>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: "streaks", label: "Streaks" },
          { value: "board", label: "This week" },
          { value: "add", label: incoming ? `Add (${incoming})` : "Add" }
        ]}
      />
      <View style={{ height: 20 }} />
      {view === "streaks" && <StreakList onAdd={() => setView("add")} />}
      {view === "board" && <Leaderboard />}
      {view === "add" && <AddFriends requests={requests} />}
    </Screen>
  );
}

function StreakList({ onAdd }: { onAdd: () => void }) {
  const nav = useNav();
  const { data, error, loading, reload } = useApi(() => api.friends(), []);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  const friends = data?.friends ?? [];
  if (!friends.length) return <Empty icon="people-outline" title="No friends yet" body="Add a friend and share daily to build a shared streak." action="Add friends" onAction={onAdd} />;

  return (
    <View>
      <Text style={[font.small, { marginBottom: 8 }]}>A shared streak grows on each day you and a friend both share something.</Text>
      {friends.map((f, i) => {
        const waitingOnMe = f.duo.current > 0 && !f.duo.meToday;
        const waitingOnThem = f.duo.current > 0 && f.duo.meToday && !f.duo.themToday;
        const status = waitingOnMe ? "Your turn today" : waitingOnThem ? `Waiting for ${f.displayName.split(" ")[0]}` : f.duo.activeToday ? "Both shared today" : `Personal streak ${f.streak.current}`;
        return (
          <View key={f.id}>
            {i > 0 && <Divider />}
            <Pressable onPress={() => nav.push({ name: "profile", params: { username: f.username } })} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]} accessibilityRole="button">
              <Avatar user={f} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={font.h3}>{f.displayName}</Text>
                <Text style={[font.small, waitingOnMe && { color: colors.ink }]}>{status}</Text>
              </View>
              {waitingOnThem && <NudgeButton userId={f.id} name={f.displayName} />}
              <StreakBadge count={f.duo.current} atRisk={f.duo.atRisk} size={15} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

function Leaderboard() {
  const { data, error, loading, reload } = useApi(() => api.leaderboard(), []);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  const board = data?.board ?? [];
  return (
    <View>
      <Text style={[font.small, { marginBottom: 8 }]}>The week's ranking is XP: log meals, hit your water and movement goals, and keep your streak.</Text>
      {board.map((r, i) => (
        <View key={r.user.id}>
          {i > 0 && <Divider />}
          <View style={[styles.row, r.isMe && styles.meRow]}>
            <Text style={styles.rank}>{r.rank}</Text>
            <Avatar user={r.user} size={38} />
            <View style={{ flex: 1 }}>
              <Text style={font.h3}>{r.isMe ? "You" : r.user.displayName}</Text>
              <Text style={[font.small, { fontVariant: ["tabular-nums"] }]}>
                {r.streak}-day streak · {r.meals} meals · {r.activeMinutes} min active
              </Text>
            </View>
            <Text style={[font.number, { fontSize: 17 }]}>
              {r.points.toLocaleString()} <Text style={font.small}>XP</Text>
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function AddFriends({ requests }: { requests: ReturnType<typeof useApi<Awaited<ReturnType<typeof api.friendRequests>>>> }) {
  const nav = useNav();
  const { me, bump } = useSession();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchUser[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) return setResults([]);
    setSearching(true);
    const t = setTimeout(() => {
      api
        .searchUsers(q.trim())
        .then((r) => setResults(r.users))
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  async function act(fn: () => Promise<unknown>, msg: string) {
    try {
      await fn();
      nav.toast(msg);
      requests.reload();
      bump();
      if (q.trim().length >= 2) setResults((await api.searchUsers(q.trim())).users);
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    }
  }

  return (
    <View>
      <Field value={q} onChangeText={setQ} placeholder="Search by name or username" autoCapitalize="none" right={<Ionicons name="search" size={18} color={colors.muted} />} />
      {searching && <Loading />}
      {results.map((u, i) => (
        <View key={u.id}>
          {i > 0 && <Divider />}
          <Pressable style={styles.row} onPress={() => nav.push({ name: "profile", params: { username: u.username } })} accessibilityRole="button">
            <Avatar user={u} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={font.h3}>{u.displayName}</Text>
              <Text style={font.small}>@{u.username}</Text>
            </View>
            {u.relation === "none" && <Button title="Add" small onPress={() => act(() => api.addFriend(u.username), `Request sent to ${u.displayName}`)} />}
            {u.relation === "requested" && <Text style={font.small}>Requested</Text>}
            {u.relation === "incoming" && u.requestId && <Button title="Accept" small onPress={() => act(() => api.acceptFriend(u.requestId!), `You and ${u.displayName} are now friends`)} />}
            {u.relation === "friends" && <Text style={font.small}>Friends</Text>}
          </Pressable>
        </View>
      ))}

      {!!requests.data?.incoming.length && <SectionTitle title="Requests" />}
      {requests.data?.incoming.map((r, i) => (
        <View key={r.id}>
          {i > 0 && <Divider />}
          <View style={styles.row}>
            <Avatar user={r.user} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={font.h3}>{r.user.displayName}</Text>
              <Text style={font.small}>@{r.user.username}</Text>
            </View>
            <Button title="Accept" small onPress={() => act(() => api.acceptFriend(r.id), `You and ${r.user.displayName} are now friends`)} />
            <Button title="Decline" small variant="ghost" onPress={() => act(() => api.declineFriend(r.id), "Request declined")} />
          </View>
        </View>
      ))}

      {!!requests.data?.outgoing.length && <SectionTitle title="Sent" />}
      {requests.data?.outgoing.map((r, i) => (
        <View key={r.id}>
          {i > 0 && <Divider />}
          <View style={styles.row}>
            <Avatar user={r.user} size={34} />
            <Text style={[font.body, { flex: 1, color: colors.ink }]}>@{r.user.username}</Text>
            <Button title="Cancel" small variant="secondary" onPress={() => act(() => api.declineFriend(r.id), "Request cancelled")} />
          </View>
        </View>
      ))}

      <Card flat style={{ marginTop: 24, gap: 4 }}>
        <Text style={font.h3}>Invite friends</Text>
        <Text style={font.small}>
          Ask them to search for <Text style={{ color: colors.ink, fontWeight: "600" }}>@{me?.username}</Text> after installing Yumlly.
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  reqPill: { backgroundColor: colors.ink, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  meRow: { backgroundColor: colors.surface, marginHorizontal: -12, paddingHorizontal: 12, borderRadius: 12 },
  rank: { width: 20, textAlign: "center", fontWeight: "600", color: colors.muted, fontVariant: ["tabular-nums"] }
});
