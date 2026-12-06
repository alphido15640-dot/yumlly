import { Ionicons } from "../components/Icon";
import React, { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api/client";
import { SafetySheet, type SafetyTarget } from "../components/SafetySheet";
import { Avatar, Empty, ErrorBox, Loading, TopBar } from "../components/ui";
import { timeAgo } from "../lib/date";
import { useNav } from "../state/nav";
import { useApi, useSession } from "../state/session";
import { colors, font, radius } from "../theme";

export function CommentsScreen({ params }: { params: { snapId: string } }) {
  const nav = useNav();
  const { bump } = useSession();
  const { data, error, loading, reload, setData } = useApi(() => api.comments(params.snapId), [params.snapId]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [safety, setSafety] = useState<SafetyTarget | null>(null);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    try {
      const { comment } = await api.addComment(params.snapId, body);
      setData((d) => ({ comments: [...(d?.comments ?? []), comment] }));
      setText("");
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={{ paddingHorizontal: 16 }}>
          <TopBar
            title="Comments"
            onBack={() => {
              bump();
              nav.pop();
            }}
          />
        </View>
        <FlatList
          data={data?.comments ?? []}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 16, gap: 12, width: "100%", maxWidth: 560, alignSelf: "center" }}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Avatar user={item.author} size={34} />
              <View style={styles.bubble}>
                <Text style={[font.small, { color: colors.ink, fontWeight: "600" }]}>
                  {item.author.displayName} <Text style={font.small}>· {timeAgo(item.createdAt)}</Text>
                </Text>
                <Text style={[font.body, { color: colors.ink, marginTop: 2 }]}>{item.text}</Text>
              </View>
              {!item.isMine && (
                <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel="Report or block" onPress={() => setSafety({ type: "comment", id: item.id, user: item.author })}>
                  <Ionicons name="flag-outline" size={16} color={colors.muted} />
                </Pressable>
              )}
              {item.isMine && (
                <Pressable
                  hitSlop={8}
                  accessibilityLabel="Delete comment"
                  onPress={async () => {
                    await api.deleteComment(item.id).catch(() => undefined);
                    reload();
                  }}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.muted} />
                </Pressable>
              )}
            </View>
          )}
          ListEmptyComponent={loading ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : <Empty icon="chatbubble-outline" title="No comments yet" body="Start the conversation." />}
        />
        <SafetySheet target={safety} onClose={() => setSafety(null)} onBlocked={reload} />
        <View style={styles.composer}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Add a comment…"
            placeholderTextColor={colors.muted}
            style={styles.input}
            onSubmitEditing={send}
            maxLength={300}
          />
          <Pressable onPress={send} disabled={busy || !text.trim()} style={[styles.send, (!text.trim() || busy) && { opacity: 0.4 }]} accessibilityLabel="Send comment">
            <Ionicons name="arrow-up" size={20} color={colors.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  bubble: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12 },
  composer: { flexDirection: "row", gap: 8, padding: 12, paddingBottom: 24, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.bg, width: "100%", maxWidth: 560, alignSelf: "center" },
  input: { flex: 1, minHeight: 44, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 14, fontSize: 15, color: colors.ink },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }
});
