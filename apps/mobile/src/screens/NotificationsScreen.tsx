import { Ionicons } from "../components/Icon";
import React, { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../api/client";
import { Avatar, Divider, Empty, ErrorBox, Loading, Screen, TopBar, type IconName } from "../components/ui";
import { timeAgo } from "../lib/date";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font } from "../theme";

const ICON: Record<string, IconName> = {
  nudge: "hourglass-outline",
  reaction: "heart-outline",
  comment: "chatbubble-outline",
  friend_request: "person-add-outline",
  friend_accepted: "people-outline",
  streak: "flame-outline",
  streak_freeze: "snow-outline",
  streak_lost: "leaf-outline",
  reminder_meals: "restaurant-outline",
  reminder_water: "water-outline",
  reminder_move: "walk-outline"
};

export function NotificationsScreen() {
  const nav = useNav();
  const { bump } = useSession();
  const { data, error, loading, reload } = useApi(() => api.notifications(), []);

  useEffect(() => {
    if (data?.unread) api.readNotifications().catch(() => undefined);
  }, [data?.unread]);

  return (
    <Screen>
      <TopBar
        title="Notifications"
        onBack={() => {
          bump();
          nav.pop();
        }}
      />
      {loading && !data && <Loading />}
      {error && !data && <ErrorBox message={error} onRetry={reload} />}
      {data && !data.notifications.length && <Empty icon="notifications-outline" title="No notifications" body="Reactions, comments, reminders and friend requests appear here." />}
      {data?.notifications.map((n, i) => (
        <View key={n.id}>
          {i > 0 && <Divider />}
          <Pressable
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            onPress={() => {
              if (n.type === "friend_request") {
                nav.pop();
                nav.setTab("friends");
              } else if (n.snapId) nav.push({ name: "comments", params: { snapId: n.snapId } });
              else if (n.actor) nav.push({ name: "profile", params: { username: n.actor.username } });
            }}
          >
            {n.actor ? (
              <Avatar user={n.actor} size={40} />
            ) : (
              <View style={styles.icon}>
                <Ionicons name={ICON[n.type] ?? "notifications-outline"} size={18} color={colors.ink} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[font.body, { color: colors.ink }, !n.read && { fontWeight: "600" }]}>{n.body}</Text>
              <Text style={[font.small, { marginTop: 2 }]}>{timeAgo(n.createdAt)}</Text>
            </View>
            <Ionicons name={ICON[n.type] ?? "notifications-outline"} size={16} color={colors.muted} />
            {!n.read && <View style={styles.unread} />}
          </Pressable>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  unread: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink }
});
