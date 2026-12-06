import { Ionicons } from "../components/Icon";
import React, { useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api/client";
import type { Snap, StoryGroup } from "../api/types";
import { LogoBadge } from "../components/Logo";
import { SafetySheet } from "../components/SafetySheet";
import { SnapVisual } from "../components/SnapVisual";
import { Avatar, Button, confirmAsync, Divider, Empty, ErrorBox, FadeIn, IconButton, Loading, StreakBadge } from "../components/ui";
import { timeAgo } from "../lib/date";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font, radius, reactionFor, REACTIONS } from "../theme";

export function FeedScreen() {
  const nav = useNav();
  const feed = useApi(() => api.feed(), []);
  const stories = useApi(() => api.stories(), []);
  const [extra, setExtra] = useState<Snap[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);

  const snaps = [...(feed.data?.snaps ?? []), ...extra];
  const nextBefore = cursor === undefined ? feed.data?.nextBefore : cursor;

  function updateSnap(s: Snap) {
    feed.setData((d) => (d ? { ...d, snaps: d.snaps.map((x) => (x.id === s.id ? s : x)) } : d));
    setExtra((e) => e.map((x) => (x.id === s.id ? s : x)));
  }

  async function loadMore() {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await api.feed(nextBefore);
      setExtra((e) => [...e, ...res.snaps]);
      setCursor(res.nextBefore);
    } finally {
      setLoadingMore(false);
    }
  }

  const header = (
    <View>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <LogoBadge width={80} style={{ marginBottom: 8 }} />
          <Text style={font.h1}>Feed</Text>
        </View>
        <IconButton icon="person-add-outline" label="Add friends" onPress={() => nav.setTab("friends")} />
      </View>
      <Stories groups={stories.data?.stories ?? []} />
      <Divider style={{ marginBottom: 8 }} />
    </View>
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={snaps}
        keyExtractor={(s) => s.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, width: "100%", maxWidth: 560, alignSelf: "center" }}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => {
              setExtra([]);
              setCursor(undefined);
              feed.reload();
              stories.reload();
            }}
          />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        renderItem={({ item, index }) => (
          <FadeIn delay={Math.min(index, 4) * 50}>
            <SnapCard snap={item} onChange={updateSnap} onDeleted={() => feed.reload()} />
          </FadeIn>
        )}
        ItemSeparatorComponent={() => <Divider style={{ marginVertical: 8 }} />}
        ListEmptyComponent={
          feed.loading ? (
            <Loading />
          ) : feed.error ? (
            <ErrorBox message={feed.error} onRetry={feed.reload} />
          ) : (
            <Empty icon="albums-outline" title="Nothing here yet" body="Add friends and share a meal or workout to start your feed." action="Find friends" onAction={() => nav.setTab("friends")} />
          )
        }
        ListFooterComponent={loadingMore ? <Loading /> : null}
      />
    </SafeAreaView>
  );
}

function Stories({ groups }: { groups: StoryGroup[] }) {
  const nav = useNav();
  const { me } = useSession();
  const mine = groups.find((g) => g.isMine);
  const others = groups.filter((g) => !g.isMine);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingVertical: 4, paddingRight: 16 }} style={{ marginBottom: 16 }}>
      <Pressable
        style={styles.story}
        onPress={() => (mine ? nav.push({ name: "story", params: { groups: [mine], startIndex: 0 } }) : nav.setTab("snap"))}
        accessibilityRole="button"
        accessibilityLabel="Your story"
      >
        <View>
          {me && <Avatar user={me} size={56} ring={mine ? "seen" : null} />}
          {!mine && (
            <View style={styles.plus}>
              <Ionicons name="add" size={12} color={colors.white} />
            </View>
          )}
        </View>
        <Text style={styles.storyName} numberOfLines={1}>Your story</Text>
      </Pressable>
      {others.map((g, i) => (
        <Pressable
          key={g.user.id}
          style={styles.story}
          onPress={() => nav.push({ name: "story", params: { groups: others, startIndex: i } })}
          accessibilityRole="button"
          accessibilityLabel={`${g.user.displayName}'s story`}
        >
          <Avatar user={g.user} size={56} ring={g.hasUnseen ? "unseen" : "seen"} />
          <Text style={[styles.storyName, g.hasUnseen && { color: colors.ink }]} numberOfLines={1}>
            {g.user.displayName.split(" ")[0]}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function SnapCard({ snap, onChange, onDeleted, onBlocked }: { snap: Snap; onChange: (s: Snap) => void; onDeleted?: () => void; onBlocked?: () => void }) {
  const nav = useNav();
  const [picker, setPicker] = useState(false);
  const [safety, setSafety] = useState(false);

  async function react(key: string) {
    setPicker(false);
    try {
      const res = snap.myReaction === key ? await api.unreact(snap.id) : await api.react(snap.id, key);
      onChange(res.snap);
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    }
  }

  const total = Object.values(snap.reactions).reduce((a, b) => a + b, 0);
  const mine = reactionFor(snap.myReaction);

  return (
    <View style={{ paddingVertical: 8 }}>
      <Pressable style={styles.cardHead} onPress={() => nav.push({ name: "profile", params: { username: snap.author.username } })} accessibilityRole="button">
        <Avatar user={snap.author} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={[font.h3, { fontSize: 15 }]}>{snap.author.displayName}</Text>
          <Text style={[font.small, { fontSize: 12 }]}>
            {timeAgo(snap.createdAt)}
            {snap.inStory ? " · Story" : ""}
          </Text>
        </View>
        {snap.author.streak > 0 && <StreakBadge count={snap.author.streak} size={13} />}
        {snap.isMine && (
          <Pressable
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Delete post"
            onPress={async () => {
              if (await confirmAsync("Delete this post?", "Friends will no longer see it.")) {
                await api.deleteSnap(snap.id).catch((e: Error) => nav.toast(e.message, "bad"));
                onDeleted?.();
              }
            }}
          >
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.muted} />
          </Pressable>
        )}
        {!snap.isMine && (
          <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="Report or block" onPress={() => setSafety(true)}>
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.muted} />
          </Pressable>
        )}
      </Pressable>
      <SafetySheet target={safety ? { type: "snap", id: snap.id, user: snap.author } : null} onClose={() => setSafety(false)} onBlocked={onBlocked} />
      <SnapVisual kind={snap.kind} imageUri={snap.imageUrl} caption={snap.caption} stats={snap.stats} />
      <View style={styles.actions}>
        <Pressable onPress={() => react(snap.myReaction ?? REACTIONS[0].key)} onLongPress={() => setPicker(true)} style={styles.action} accessibilityRole="button" accessibilityLabel={mine ? `Remove ${mine.label} reaction` : "React"}>
          <Ionicons name={mine ? mine.active : "flame-outline"} size={22} color={colors.ink} />
        </Pressable>
        <Pressable onPress={() => setPicker((p) => !p)} style={styles.action} accessibilityRole="button" accessibilityLabel="More reactions">
          <Ionicons name="add-circle-outline" size={22} color={colors.ink} />
        </Pressable>
        <Pressable onPress={() => nav.push({ name: "comments", params: { snapId: snap.id } })} style={styles.action} accessibilityRole="button" accessibilityLabel="Comments">
          <Ionicons name="chatbubble-outline" size={20} color={colors.ink} />
          {snap.commentCount > 0 && <Text style={styles.count}>{snap.commentCount}</Text>}
        </Pressable>
        <View style={{ flex: 1 }} />
        {total > 0 && <Text style={font.small}>{total} reaction{total === 1 ? "" : "s"}</Text>}
      </View>
      {picker && (
        <FadeIn style={styles.picker}>
          {REACTIONS.map((r) => (
            <Pressable key={r.key} onPress={() => react(r.key)} style={[styles.pick, snap.myReaction === r.key && styles.pickOn]} accessibilityRole="button" accessibilityLabel={r.label}>
              <Ionicons name={snap.myReaction === r.key ? r.active : r.icon} size={20} color={snap.myReaction === r.key ? colors.white : colors.ink} />
            </Pressable>
          ))}
        </FadeIn>
      )}
      {!!snap.caption && (snap.imageUrl || snap.stats.title) && (
        <Text style={[font.body, { color: colors.ink, marginTop: 2 }]}>
          <Text style={{ fontWeight: "600" }}>{snap.author.username} </Text>
          {snap.caption}
        </Text>
      )}
    </View>
  );
}

export function NudgeButton({ userId, name }: { userId: string; name: string }) {
  const nav = useNav();
  const [sent, setSent] = useState(false);
  return (
    <Button
      title={sent ? "Reminded" : "Remind"}
      small
      variant="secondary"
      disabled={sent}
      onPress={async () => {
        try {
          await api.nudge(userId);
          setSent(true);
          nav.toast(`Reminder sent to ${name}`);
        } catch (e) {
          nav.toast((e as Error).message, "bad");
          setSent(true);
        }
      }}
    />
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingTop: 12, paddingBottom: 16 },
  story: { alignItems: "center", width: 64, gap: 6 },
  storyName: { fontSize: 11, color: colors.muted, maxWidth: 64 },
  plus: { position: "absolute", right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.bg, alignItems: "center", justifyContent: "center" },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 12 },
  actions: { flexDirection: "row", alignItems: "center", gap: 2, paddingVertical: 6, marginLeft: -6 },
  action: { flexDirection: "row", alignItems: "center", gap: 4, padding: 6 },
  count: { fontWeight: "500", color: colors.ink, fontSize: 13 },
  picker: { flexDirection: "row", gap: 8, paddingBottom: 8 },
  pick: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line },
  pickOn: { backgroundColor: colors.ink, borderColor: colors.ink }
});
