import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "../api/client";
import { SafetySheet } from "../components/SafetySheet";
import { Avatar, Button, confirmAsync, Divider, Empty, ErrorBox, IconButton, Loading, Screen, Stat, TopBar } from "../components/ui";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font, radius } from "../theme";
import { NudgeButton, SnapCard } from "./FeedScreen";

export function ProfileScreen({ params }: { params: { username: string } }) {
  const nav = useNav();
  const { bump } = useSession();
  const { data, error, loading, reload, setData } = useApi(() => api.userPage(params.username), [params.username]);
  const [safety, setSafety] = useState(false);

  async function act(fn: () => Promise<unknown>, msg: string) {
    try {
      await fn();
      nav.toast(msg);
      bump();
      reload();
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    }
  }

  return (
    <Screen>
      <TopBar
        title={data ? `@${data.user.username}` : ""}
        onBack={nav.pop}
        right={data && data.relation !== "self" ? <IconButton icon="ellipsis-horizontal" label="Report or block" plain onPress={() => setSafety(true)} /> : undefined}
      />
      <SafetySheet target={safety && data ? { type: "user", id: data.user.id, user: data.user } : null} onClose={() => setSafety(false)} onBlocked={nav.pop} />
      {loading && !data && <Loading />}
      {error && !data && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginTop: 12 }}>
            <Avatar user={data.user} size={72} />
            <View style={{ flex: 1 }}>
              <Text style={font.h1}>{data.user.displayName}</Text>
              {!!data.user.bio && <Text style={[font.body, { marginTop: 2 }]}>{data.user.bio}</Text>}
            </View>
          </View>
          <View style={styles.stats}>
            <Stat label="Streak" value={data.streak.current} unit="days" />
            <Stat label="Best" value={data.streak.longest} unit="days" />
            <Stat label="Friends" value={data.friendCount} />
            {data.duo && <Stat label="Shared" value={data.duo.current} unit="days" />}
          </View>

          <View style={styles.actions}>
            {data.relation === "none" && <Button title="Add friend" onPress={() => act(() => api.addFriend(data.user.username), "Request sent")} style={{ flex: 1 }} />}
            {data.relation === "requested" && <Button title="Request sent" variant="secondary" disabled style={{ flex: 1 }} />}
            {data.relation === "incoming" && data.requestId && (
              <Button title="Accept request" onPress={() => act(() => api.acceptFriend(data.requestId!), "You're now friends")} style={{ flex: 1 }} />
            )}
            {data.relation === "friends" && (
              <>
                {data.duo && data.duo.meToday && !data.duo.themToday && <NudgeButton userId={data.user.id} name={data.user.displayName} />}
                <Button
                  title="Remove friend"
                  small
                  variant="secondary"
                  onPress={async () => {
                    if (await confirmAsync(`Remove ${data.user.displayName}?`, "Your shared streak will be lost.")) {
                      act(() => api.unfriend(data.user.id), "Friend removed");
                    }
                  }}
                />
              </>
            )}
          </View>

          <Divider style={{ marginTop: 20 }} />
          <Text style={[font.label, { marginTop: 20, marginBottom: 4 }]}>Posts</Text>
          {data.relation === "friends" || data.relation === "self" ? (
            data.snaps.length ? (
              data.snaps.map((s) => (
                <SnapCard key={s.id} snap={s} onChange={(n) => setData({ ...data, snaps: data.snaps.map((x) => (x.id === n.id ? n : x)) })} onDeleted={reload} onBlocked={nav.pop} />
              ))
            ) : (
              <Empty icon="images-outline" title="No posts yet" />
            )
          ) : (
            <Empty icon="lock-closed-outline" title="Posts are visible to friends" body={`Add ${data.user.displayName} to see what they share.`} />
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", marginTop: 24, padding: 16, borderRadius: radius.lg, backgroundColor: colors.surface },
  actions: { flexDirection: "row", gap: 10, marginTop: 16, alignItems: "center" }
});
