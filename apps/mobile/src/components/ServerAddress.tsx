import { Ionicons } from "./Icon";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { API_URL, setServerUrl } from "../api/client";
import { colors, font, radius } from "../theme";
import { Button, Field } from "./ui";

/**
 * Shows which Yumlly server the app talks to and lets testers change it
 * (e.g. their computer's address on the same Wi-Fi: 192.168.0.12:4000).
 */
export function ServerAddress({ compact }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(API_URL);
  const [current, setCurrent] = useState(API_URL);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} style={[styles.link, compact && { marginTop: 8 }]} accessibilityRole="button" accessibilityLabel="Change server address">
        <Ionicons name="server-outline" size={14} color={colors.muted} />
        <Text style={font.small} numberOfLines={1}>
          Server: {current.replace(/^https?:\/\//, "")}
        </Text>
        <Text style={[font.small, { color: colors.ink, fontWeight: "600" }]}>Change</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.box}>
      <Text style={[font.h3, { marginBottom: 4 }]}>Server address</Text>
      <Text style={[font.small, { marginBottom: 12 }]}>
        For testing, use your computer's address on the same Wi-Fi, for example 192.168.0.12:4000.
      </Text>
      <Field value={value} onChangeText={setValue} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="192.168.0.12:4000" error={error} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          title="Connect"
          small
          loading={busy}
          style={{ flex: 1 }}
          onPress={async () => {
            setBusy(true);
            setError(null);
            try {
              const url = await setServerUrl(value);
              setCurrent(url);
              setValue(url);
              setOpen(false);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
        <Button title="Cancel" small variant="ghost" onPress={() => setOpen(false)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center", marginTop: 24, paddingVertical: 6 },
  box: { marginTop: 24, padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line }
});
