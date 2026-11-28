import { Ionicons } from "./Icon";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { getPushPermission, registerForPush } from "../lib/push";
import { useNav } from "../state/nav";
import { colors, font } from "../theme";
import { Button, Card } from "./ui";

const DISMISS_KEY = "yumlly.pushPromptDismissed";

/**
 * Asks in our own words before the OS permission dialog (which can only be shown once on iOS).
 * Hidden when push is unsupported, already decided, or dismissed.
 */
export function PushPrompt() {
  const nav = useNav();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const dismissed = await AsyncStorage.getItem(DISMISS_KEY).catch(() => null);
      if (!dismissed && (await getPushPermission()) === "undetermined") setShow(true);
    })();
  }, []);

  if (!show) return null;

  async function dismiss() {
    setShow(false);
    await AsyncStorage.setItem(DISMISS_KEY, "1").catch(() => undefined);
  }

  return (
    <Card style={{ marginBottom: 16, gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Ionicons name="notifications-outline" size={20} color={colors.ink} style={{ marginTop: 1 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={font.h3}>Stay on track</Text>
          <Text style={font.small}>A reminder at 8 pm when a streak is about to end, plus reactions and nudges from friends.</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          title="Allow notifications"
          small
          loading={busy}
          style={{ flex: 1 }}
          onPress={async () => {
            setBusy(true);
            try {
              const token = await registerForPush(true);
              nav.toast(token ? "Notifications turned on" : "Notifications are off. You can enable them in Settings.");
            } catch (e) {
              nav.toast((e as Error).message, "bad");
            } finally {
              setBusy(false);
              dismiss();
            }
          }}
        />
        <Button title="Not now" small variant="ghost" onPress={dismiss} />
      </View>
    </Card>
  );
}
