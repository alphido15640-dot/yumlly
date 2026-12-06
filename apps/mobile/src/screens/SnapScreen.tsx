import { Ionicons } from "../components/Icon";
import { CameraView, scanFromURLAsync, useCameraPermissions, type BarcodeScanningResult, type BarcodeType, type CameraType } from "expo-camera";
import * as Haptics from "expo-haptics";
import React, { useRef, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { MealType, SnapKind } from "../api/types";
import { Button } from "../components/ui";
import { guessMealType, todayStr } from "../lib/date";
import { compress, pickFromLibrary, type PickedImage } from "../lib/image";
import { useNav } from "../state/nav";
import { colors, radius } from "../theme";

type Mode = "food" | "barcode" | "workout" | "moment";
const MODES: Array<{ value: Mode; label: string }> = [
  { value: "food", label: "Food AI" },
  { value: "barcode", label: "Barcode" },
  { value: "workout", label: "Workout" },
  { value: "moment", label: "Moment" }
];
const BARCODE_TYPES: BarcodeType[] = ["ean13", "ean8", "upc_a", "upc_e"];

export function SnapScreen({ initialMode = "food", asRoute, mealType, day }: { initialMode?: Mode; asRoute?: boolean; mealType?: MealType; day?: string }) {
  const nav = useNav();
  const camRef = useRef<CameraView>(null);
  const scanLock = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>("back");
  const [flash, setFlash] = useState(false);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [note, setNote] = useState("");
  const [typing, setTyping] = useState(false);
  const [code, setCode] = useState("");

  const slot = mealType ?? guessMealType();
  const logDay = day ?? todayStr();

  function close() {
    if (asRoute) nav.pop();
    else nav.setTab("today");
  }

  function openProduct(barcode: string) {
    const route = { name: "product" as const, params: { code: barcode, mealType: slot, day: logDay } };
    if (asRoute) nav.replace(route);
    else nav.push(route);
  }

  function handleImage(img: PickedImage) {
    if (mode === "food") {
      nav.push({ name: "analysis", params: { imageUri: img.uri, imageBase64: img.base64, mealType: slot, day: logDay, review: true } });
    } else {
      nav.push({ name: "share", params: { kind: mode as SnapKind, imageUri: img.uri, imageBase64: img.base64 } });
    }
  }

  function onBarcode(result: BarcodeScanningResult) {
    const digits = result.data.replace(/\D/g, "");
    if (scanLock.current || digits.length < 8) return;
    scanLock.current = true;
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    openProduct(digits);
    // Let the scanner fire again once the user comes back to the camera.
    setTimeout(() => (scanLock.current = false), 2500);
  }

  async function shoot() {
    if (!camRef.current || busy) return;
    setBusy(true);
    try {
      if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      const photo = await camRef.current.takePictureAsync({ quality: 0.8 });
      if (photo?.uri) handleImage(await compress(photo.uri));
    } catch (e) {
      nav.toast((e as Error).message || "Couldn't take the photo", "bad");
    } finally {
      setBusy(false);
    }
  }

  async function gallery() {
    try {
      const img = await pickFromLibrary();
      if (!img) return;
      if (mode !== "barcode") return handleImage(img);
      if (Platform.OS === "web") return nav.toast("Reading barcodes from photos works in the phone app. Type the number instead.", "info");
      const found = await scanFromURLAsync(img.uri, BARCODE_TYPES);
      if (found[0]) onBarcode(found[0]);
      else nav.toast("No barcode found in that photo", "bad");
    } catch (e) {
      nav.toast((e as Error).message, "bad");
    }
  }

  const canUseCamera = permission?.granted;
  const isBarcode = mode === "barcode";
  const validCode = /^\d{8,14}$/.test(code);

  return (
    <View style={styles.root}>
      {canUseCamera ? (
        <CameraView
          ref={camRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
          flash={flash ? "on" : "off"}
          onCameraReady={() => setReady(true)}
          onMountError={(e) => nav.toast(e.message, "bad")}
          barcodeScannerSettings={isBarcode ? { barcodeTypes: BARCODE_TYPES } : undefined}
          onBarcodeScanned={isBarcode ? onBarcode : undefined}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.noCam]}>
          <Ionicons name={isBarcode ? "barcode-outline" : "camera-outline"} size={36} color={colors.white} />
          <Text style={styles.noCamTitle}>{isBarcode ? "Scan a barcode" : "Photograph your meal"}</Text>
          <Text style={styles.noCamBody}>
            {permission && !permission.canAskAgain
              ? "Camera access is off. Turn it on in Settings, or use the buttons below."
              : isBarcode
                ? "Allow the camera to scan packaged food, or type the number printed under the barcode."
                : "Allow the camera so Yumlly's AI can recognise your meal, or pick a photo from your gallery."}
          </Text>
          {permission?.canAskAgain !== false && (
            <Button title="Allow camera" variant="inverse" onPress={requestPermission} style={{ marginTop: 24, minWidth: 220 }} />
          )}
          {isBarcode && (
            <Pressable onPress={() => setTyping(true)} accessibilityRole="button" accessibilityLabel="Enter barcode number" style={{ marginTop: 16, padding: 8 }}>
              <Text style={{ color: colors.white, fontSize: 15, fontWeight: "500", textDecorationLine: "underline" }}>Enter barcode number</Text>
            </Pressable>
          )}
        </View>
      )}

      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.topRow}>
          <RoundBtn icon={asRoute ? "chevron-back" : "close"} label="Close camera" onPress={close} />
          <View style={{ flex: 1 }} />
          {canUseCamera && (
            <>
              <RoundBtn icon={flash ? "flash" : "flash-off"} label="Toggle flash" onPress={() => setFlash((f) => !f)} />
              {!isBarcode && <RoundBtn icon="camera-reverse" label="Flip camera" onPress={() => setFacing((f) => (f === "back" ? "front" : "back"))} />}
            </>
          )}
        </View>

        {canUseCamera && (mode === "food" || isBarcode) && (
          <View style={styles.hintWrap} pointerEvents="none">
            <View style={[styles.frame, isBarcode && styles.barcodeFrame]} />
            <Text style={styles.hint}>{isBarcode ? "Line up the barcode inside the box" : "Fit your whole plate in the frame"}</Text>
          </View>
        )}

        <View style={styles.bottom}>
          <View style={styles.modes}>
            {MODES.map((m) => (
              <Pressable
                key={m.value}
                onPress={() => setMode(m.value)}
                style={[styles.mode, mode === m.value && styles.modeActive]}
                accessibilityRole="button"
                accessibilityLabel={`${m.label} mode`}
                accessibilityState={{ selected: mode === m.value }}
              >
                <Text style={[styles.modeText, mode === m.value && { color: colors.ink }]}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.controls}>
            <RoundBtn icon="images" label="Pick from gallery" onPress={gallery} size={52} />
            {isBarcode ? (
              <Pressable onPress={() => setTyping(true)} accessibilityRole="button" accessibilityLabel="Type barcode" style={({ pressed }) => [styles.shutter, pressed && { transform: [{ scale: 0.94 }] }]}>
                <Ionicons name="keypad" size={30} color={colors.white} />
              </Pressable>
            ) : (
              <Pressable
                onPress={canUseCamera ? shoot : gallery}
                disabled={canUseCamera ? !ready || busy : false}
                accessibilityRole="button"
                accessibilityLabel="Take photo"
                style={({ pressed }) => [styles.shutter, pressed && { transform: [{ scale: 0.94 }] }]}
              >
                {busy ? <ActivityIndicator color={colors.white} /> : <View style={styles.shutterInner} />}
              </Pressable>
            )}
            {isBarcode ? (
              <View style={{ width: 52 }} />
            ) : (
              <RoundBtn
                icon={mode === "food" ? "chatbubble-ellipses" : "text"}
                label={mode === "food" ? "Describe your meal" : "Text-only snap"}
                size={52}
                onPress={() => (mode === "food" ? setDescribing(true) : nav.push({ name: "share", params: { kind: mode as SnapKind } }))}
              />
            )}
          </View>
        </View>
      </SafeAreaView>

      <Modal visible={describing} transparent animationType="slide" onRequestClose={() => setDescribing(false)}>
        <Pressable style={styles.backdrop} onPress={() => setDescribing(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.sheetTitle}>What are you eating?</Text>
            <Text style={styles.sheetHint}>e.g. "2 rotis, dal and a bowl of curd"</Text>
            <TextInput value={note} onChangeText={setNote} placeholder="Describe your meal" placeholderTextColor={colors.muted} multiline autoFocus style={styles.noteInput} />
            <Button
              title="Analyze with AI"
              icon="sparkles"
              disabled={note.trim().length < 2}
              onPress={() => {
                setDescribing(false);
                nav.push({ name: "analysis", params: { note: note.trim(), mealType: slot, day: logDay } });
                setNote("");
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={typing} transparent animationType="slide" onRequestClose={() => setTyping(false)}>
        <Pressable style={styles.backdrop} onPress={() => setTyping(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.sheetTitle}>Type the barcode</Text>
            <Text style={styles.sheetHint}>The 8 to 13 digits printed under the bars</Text>
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 14))}
              placeholder="e.g. 3017620422003"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              autoFocus
              style={[styles.noteInput, { minHeight: 52, fontSize: 22, letterSpacing: 2, fontWeight: "800" }]}
              accessibilityLabel="Barcode number"
              onSubmitEditing={() => validCode && (setTyping(false), openProduct(code))}
            />
            <Button
              title="Look it up"
              icon="search"
              disabled={!validCode}
              onPress={() => {
                setTyping(false);
                openProduct(code);
                setCode("");
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function RoundBtn({ icon, label, onPress, size = 44 }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; size?: number }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
        pressed && { opacity: 0.7 }
      ]}
    >
      <Ionicons name={icon} size={size * 0.48} color={colors.white} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black },
  noCam: { alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#0B0B0C" },
  noCamTitle: { color: colors.white, fontSize: 22, fontWeight: "600", letterSpacing: -0.4, marginTop: 16 },
  noCamBody: { color: "#A1A1A6", fontSize: 15, textAlign: "center", marginTop: 8, maxWidth: 320, lineHeight: 21 },
  overlay: { flex: 1, justifyContent: "space-between" },
  topRow: { flexDirection: "row", gap: 10, padding: 14 },
  hintWrap: { alignItems: "center", gap: 14 },
  frame: { width: 260, height: 260, borderRadius: 28, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.85)" },
  barcodeFrame: { width: 290, height: 140, borderRadius: 14 },
  hint: { color: colors.white, fontSize: 13, fontWeight: "500", backgroundColor: "rgba(0,0,0,0.45)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.sm, overflow: "hidden" },
  bottom: { paddingBottom: 26, gap: 20 },
  modes: { flexDirection: "row", alignSelf: "center", gap: 4 },
  mode: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.sm },
  modeActive: { backgroundColor: colors.white },
  modeText: { color: "rgba(255,255,255,0.75)", fontWeight: "500", fontSize: 13 },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "space-evenly" },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 3, borderColor: colors.white, alignItems: "center", justifyContent: "center" },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 20, paddingBottom: 34, gap: 12, width: "100%", maxWidth: 560, alignSelf: "center" },
  sheetTitle: { fontSize: 20, fontWeight: "600", letterSpacing: -0.3, color: colors.ink },
  sheetHint: { color: colors.muted, marginTop: -6 },
  noteInput: { minHeight: 90, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, fontSize: 16, color: colors.ink, textAlignVertical: "top" }
});
