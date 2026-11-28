import { Ionicons } from "./Icon";
import React, { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { mediaUrl } from "../api/client";
import type { PublicUser } from "../api/types";
import { colors, font, motion, radius } from "../theme";

export type IconName = keyof typeof Ionicons.glyphMap;
const native = Platform.OS !== "web";

/** Fades and lifts its children in once, on mount. */
export function FadeIn({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: motion.base, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export function Screen({
  children,
  scroll = true,
  style,
  padded = true,
  edges = ["top"],
  refresh
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  edges?: Array<"top" | "bottom">;
  refresh?: React.ReactElement;
}) {
  return (
    <SafeAreaView edges={edges} style={[styles.screen, style]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[padded && styles.padded, { paddingBottom: 120 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={refresh as never}
        >
          <FadeIn style={styles.maxWidth}>{children}</FadeIn>
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, padded && styles.padded]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function TopBar({ title, onBack, right, backIcon = "chevron-back" }: { title?: string; onBack?: () => void; right?: React.ReactNode; backIcon?: IconName }) {
  return (
    <View style={styles.topBar}>
      {onBack ? <IconButton icon={backIcon} onPress={onBack} label="Back" plain /> : <View style={{ width: 40 }} />}
      <Text style={[font.h3, { flex: 1, textAlign: "center" }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={{ minWidth: 40, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  color = colors.ink,
  bg,
  size = 40,
  badge,
  plain,
  filled
}: {
  icon: IconName;
  onPress?: () => void;
  label: string;
  color?: string;
  bg?: string;
  size?: number;
  badge?: number;
  plain?: boolean;
  filled?: boolean;
}) {
  const background = bg ?? (filled ? colors.ink : plain ? "transparent" : colors.surface);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, backgroundColor: background, alignItems: "center", justifyContent: "center" },
        pressed && { opacity: 0.6 }
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.5)} color={filled ? colors.white : color} />
      {!!badge && <View style={styles.badge} />}
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  style,
  small
}: {
  title: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "inverse";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const palette = {
    primary: { bg: colors.ink, fg: colors.white, border: colors.ink },
    secondary: { bg: colors.card, fg: colors.ink, border: colors.line },
    ghost: { bg: "transparent", fg: colors.ink2, border: "transparent" },
    danger: { bg: colors.card, fg: colors.danger, border: colors.line },
    inverse: { bg: colors.white, fg: colors.ink, border: colors.white }
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: palette.bg, borderColor: palette.border },
        (disabled || loading) && { opacity: 0.4 },
        pressed && { opacity: 0.75, transform: [{ scale: 0.985 }] },
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={small ? 15 : 17} color={palette.fg} />}
          <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: palette.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style, onPress, flat }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; flat?: boolean }) {
  const base = [styles.card, flat && styles.cardFlat, style];
  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [...base, pressed && { backgroundColor: colors.surface }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={base}>{children}</View>;
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityState={onPress ? { selected: !!active } : undefined}
      style={[styles.chip, active && { backgroundColor: colors.ink, borderColor: colors.ink }]}
    >
      {icon && <Ionicons name={icon} size={13} color={active ? colors.white : colors.ink2} />}
      <Text style={[styles.chipText, active && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

export function Avatar({ user, size = 40, ring }: { user: Pick<PublicUser, "displayName" | "avatarUrl">; size?: number; ring?: "unseen" | "seen" | null }) {
  const initials = user.displayName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const uri = mediaUrl(user.avatarUrl);
  const inner = uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: colors.ink2, fontWeight: "600", fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
  if (!ring) return inner;
  return <View style={{ padding: 2, borderRadius: size, borderWidth: 2, borderColor: ring === "unseen" ? colors.ink : colors.line }}>{inner}</View>;
}

function useAnimatedProgress(target: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: target, duration: motion.slow, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [v, target]);
  return v;
}

export function ProgressBar({ value, max, color = colors.ink, height = 4, track = colors.surface2 }: { value: number; max: number; color?: string; height?: number; track?: string }) {
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const v = useAnimatedProgress(pct);
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: "hidden" }}>
      <Animated.View
        style={{ height, borderRadius: height, backgroundColor: value > max && max > 0 ? colors.danger : color, width: v.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }}
      />
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function Ring({
  value,
  max,
  size = 180,
  stroke = 10,
  color = colors.ink,
  track = colors.surface2,
  children
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const v = useAnimatedProgress(pct);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={v.interpolate({ inputRange: [0, 1], outputRange: [c, 0] })}
        />
      </Svg>
      {children}
    </View>
  );
}

export function Field(props: TextInputProps & { label?: string; error?: string | null; right?: React.ReactNode }) {
  const { label, error, right, style, ...rest } = props;
  return (
    <View style={{ marginBottom: 14 }}>
      {label && <Text style={[font.label, { marginBottom: 6 }]}>{label}</Text>}
      <View style={[styles.field, error ? { borderColor: colors.danger } : null]}>
        <TextInput placeholderTextColor={colors.faint} style={[styles.fieldInput, style]} {...rest} />
        {right}
      </View>
      {!!error && <Text style={[font.small, { color: colors.danger, marginTop: 6 }]}>{error}</Text>}
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: Array<{ value: T; label: string }>; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          accessibilityRole="button"
          accessibilityLabel={o.label}
          accessibilityState={{ selected: o.value === value }}
          style={[styles.segment, o.value === value && styles.segmentActive]}
        >
          <Text style={[styles.segmentText, o.value === value && { color: colors.ink }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionTitle}>
      <Text style={font.label}>{title}</Text>
      {action && (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button" accessibilityLabel={action}>
          <Text style={[font.small, { color: colors.ink, fontWeight: "600" }]}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Empty({ icon, title, body, action, onAction }: { icon: IconName; title: string; body?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={22} color={colors.ink2} />
      </View>
      <Text style={[font.h3, { textAlign: "center", marginTop: 14 }]}>{title}</Text>
      {body && <Text style={[font.body, { textAlign: "center", marginTop: 6, color: colors.muted }]}>{body}</Text>}
      {action && <Button title={action} onPress={onAction} small variant="secondary" style={{ marginTop: 16, alignSelf: "center" }} />}
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={{ padding: 40, alignItems: "center", gap: 10 }}>
      <ActivityIndicator color={colors.muted} />
      {label && <Text style={font.small}>{label}</Text>}
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Ionicons name="alert-circle-outline" size={20} color={colors.danger} />
        <Text style={[font.body, { flex: 1, color: colors.ink }]}>{message}</Text>
      </View>
      {onRetry && <Button title="Try again" small variant="secondary" onPress={onRetry} style={{ alignSelf: "flex-start" }} />}
    </Card>
  );
}

/** Streak count with a flame, or an hourglass when today still needs a log. */
export function StreakBadge({ count, atRisk, size = 14, inverse }: { count: number; atRisk?: boolean; size?: number; inverse?: boolean }) {
  const color = inverse ? colors.white : colors.ink;
  return (
    <View style={styles.streak} accessibilityLabel={`${count} day streak${atRisk ? ", log today to keep it" : ""}`}>
      <Ionicons name={atRisk ? "hourglass-outline" : "flame"} size={size} color={color} />
      <Text style={[font.number, { fontSize: size, color }]}>{count}</Text>
    </View>
  );
}

export function Stat({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={font.label}>{label}</Text>
      <Text style={[font.number, { fontSize: 20 }]}>
        {value}
        {unit ? <Text style={{ fontSize: 13, fontWeight: "400", color: colors.muted }}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

export function Row({ icon, title, subtitle, right, onPress }: { icon?: IconName; title: string; subtitle?: string; right?: React.ReactNode; onPress?: () => void }) {
  const content = (
    <>
      {icon && (
        <View style={styles.rowIcon}>
          <Ionicons name={icon} size={18} color={colors.ink} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={[font.h3, { fontWeight: "500" }]} numberOfLines={1}>{title}</Text>
        {subtitle && <Text style={[font.small, { marginTop: 2 }]} numberOfLines={2}>{subtitle}</Text>}
      </View>
      {right}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      {content}
    </Pressable>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line }, style]} />;
}

export function confirmAsync(title: string, message: string): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Alert } = require("react-native");
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: "Continue", style: "destructive", onPress: () => resolve(true) }
    ])
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  padded: { paddingHorizontal: 20 },
  maxWidth: { width: "100%", maxWidth: 560, alignSelf: "center" },
  topBar: { flexDirection: "row", alignItems: "center", paddingVertical: 6, gap: 8 },
  button: { minHeight: 50, borderRadius: radius.md, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1 },
  buttonSmall: { minHeight: 38, paddingHorizontal: 14, borderRadius: radius.sm + 2 },
  buttonText: { fontSize: 15, fontWeight: "600", letterSpacing: -0.1 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.line },
  cardFlat: { backgroundColor: colors.surface, borderColor: colors.surface },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  chipText: { fontSize: 13, fontWeight: "500", color: colors.ink2 },
  field: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.surface, paddingHorizontal: 14 },
  fieldInput: { flex: 1, minHeight: 48, fontSize: 16, color: colors.ink, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}) },
  segmented: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: radius.md, padding: 3 },
  segment: { flex: 1, paddingVertical: 8, borderRadius: radius.sm + 1, alignItems: "center" },
  segmentActive: { backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.line },
  segmentText: { fontSize: 13, fontWeight: "500", color: colors.muted },
  sectionTitle: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 28, marginBottom: 10 },
  empty: { alignItems: "center", paddingVertical: 36, paddingHorizontal: 24 },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger, borderWidth: 1.5, borderColor: colors.white },
  streak: { flexDirection: "row", alignItems: "center", gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  rowIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }
});
