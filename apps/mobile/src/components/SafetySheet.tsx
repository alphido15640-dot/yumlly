import React, { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { api } from "../api/client";
import { useNav } from "../state/nav";
import { useSession } from "../state/session";
import { colors, font, radius } from "../theme";
import { Ionicons } from "./Icon";
import { Button, Divider, Row } from "./ui";

export type SafetyTarget = {
  type: "snap" | "comment" | "user";
  id: string;
  user: { id: string; username: string; displayName: string };
};

const REASONS: Array<{ value: string; label: string }> = [
  { value: "spam", label: "Spam or advertising" },
  { value: "nudity", label: "Nudity or sexual content" },
  { value: "harassment", label: "Harassment or hate" },
  { value: "violence", label: "Violence or self-harm" },
  { value: "unsafe_advice", label: "Dangerous diet or health advice" },
  { value: "other", label: "Something else" }
];

const NOUN = { snap: "post", comment: "comment", user: "account" } as const;

/**
 * Report or block someone. Reporting is the three steps people expect (what happened, send, done);
 * blocking is offered at the start and again after a report.
 */
export function SafetySheet({ target, onClose, onBlocked }: { target: SafetyTarget | null; onClose: () => void; onBlocked?: () => void }) {
  const nav = useNav();
  const { bump } = useSession();
  const [step, setStep] = useState<"menu" | "reason" | "done">("menu");
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setStep("menu");
    setReason(null);
    setDetails("");
  }, [target?.id]);

  if (!target) return null;
  const name = target.user.displayName;
  const noun = NOUN[target.type];

  async function block() {
    setBusy(true);
    try {
      await api.block(target!.user.id);
      nav.toast(`Blocked ${name}`);
      onClose();
      bump();
      onBlocked?.();
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!reason) return;
    setBusy(true);
    try {
      await api.report({ type: target!.type, id: target!.id, reason, details: details.trim() || undefined });
      setStep("done");
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.grabber} />

          {step === "menu" && (
            <>
              <Text style={[font.h2, { marginBottom: 6 }]}>{name}</Text>
              <Row icon="flag-outline" title={`Report this ${noun}`} subtitle="Tell us what's wrong. They won't know it was you." onPress={() => setStep("reason")} right={<Ionicons name="chevron-forward" size={16} color={colors.faint} />} />
              <Divider />
              <Row icon="person-remove-outline" title={`Block ${name}`} subtitle="You won't see each other's posts or comments." onPress={block} right={<Ionicons name="chevron-forward" size={16} color={colors.faint} />} />
            </>
          )}

          {step === "reason" && (
            <>
              <Text style={font.h2}>What's the problem?</Text>
              <Text style={[font.small, { marginTop: 4, marginBottom: 8 }]}>Pick the closest match.</Text>
              {REASONS.map((r) => (
                <Pressable key={r.value} onPress={() => setReason(r.value)} style={styles.reason} accessibilityRole="radio" accessibilityState={{ selected: reason === r.value }} accessibilityLabel={r.label}>
                  <View style={[styles.radio, reason === r.value && styles.radioOn]}>{reason === r.value && <View style={styles.radioDot} />}</View>
                  <Text style={[font.body, { color: colors.ink, flex: 1 }]}>{r.label}</Text>
                </Pressable>
              ))}
              {reason === "other" && (
                <TextInput
                  value={details}
                  onChangeText={setDetails}
                  placeholder="Add a few words (optional)"
                  placeholderTextColor={colors.muted}
                  maxLength={300}
                  multiline
                  style={styles.input}
                  accessibilityLabel="Details"
                />
              )}
              <Button title="Send report" disabled={!reason} loading={busy} onPress={send} style={{ marginTop: 14 }} />
            </>
          )}

          {step === "done" && (
            <>
              <View style={styles.doneIcon}>
                <Ionicons name="checkmark" size={22} color={colors.white} />
              </View>
              <Text style={[font.h2, { textAlign: "center", marginTop: 12 }]}>Thanks for telling us</Text>
              <Text style={[font.body, { textAlign: "center", marginTop: 6, color: colors.muted }]}>
                We review every report, and a {noun} reported by several people is hidden until we have checked it.
              </Text>
              <Button title={`Also block ${name}`} variant="secondary" loading={busy} onPress={block} style={{ marginTop: 18 }} />
              <Button title="Done" variant="ghost" onPress={onClose} />
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 20, paddingTop: 10, paddingBottom: 34, width: "100%", maxWidth: 560, alignSelf: "center" },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line, alignSelf: "center", marginBottom: 16 },
  reason: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.faint, alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: colors.ink },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink },
  input: { minHeight: 70, marginTop: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, fontSize: 15, color: colors.ink, textAlignVertical: "top" },
  doneIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center", alignSelf: "center", marginTop: 8 }
});
