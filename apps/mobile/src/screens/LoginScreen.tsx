import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, Text } from "react-native";
import { api } from "../api/client";
import { LogoBadge } from "../components/Logo";
import { ServerAddress } from "../components/ServerAddress";
import { Button, Field, Screen, TopBar } from "../components/ui";
import { useSession } from "../state/session";
import { font } from "../theme";

export function LoginScreen({ onBack }: { onBack: () => void }) {
  const { signIn } = useSession();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.login(login.trim(), password);
      await signIn(res.token, res.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <TopBar onBack={onBack} />
        <LogoBadge layout="stacked" width={104} style={{ alignSelf: "center", marginTop: 8 }} />
        <Text style={[font.h1, { marginTop: 24 }]}>Log in</Text>
        <Text style={[font.body, { marginTop: 6, marginBottom: 28, color: "#86868B" }]}>Welcome back.</Text>
        <Field label="Email or username" value={login} onChangeText={setLogin} autoCapitalize="none" autoComplete="username" placeholder="you@example.com" />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          placeholder="Password"
          onSubmitEditing={submit}
          error={error}
        />
        <Button title="Log in" onPress={submit} loading={busy} disabled={!login || !password} style={{ marginTop: 8 }} />
        <ServerAddress />
      </Screen>
    </KeyboardAvoidingView>
  );
}
