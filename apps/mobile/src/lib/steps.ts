import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo-modules-core";
import { Pedometer } from "expo-sensors";
import { Platform } from "react-native";
import { advanceLedger, type StepLedger, type StepReading } from "./stepLedger";

const LEDGER_KEY = "yumlly.stepLedger";

const native =
  Platform.OS === "android" ? requireOptionalNativeModule<{ read(): Promise<StepReading | null> }>("YumllyStepCounter") : null;

/**
 * unsupported = no step counter on this device
 * off         = the user has not allowed activity recognition yet
 * blocked     = refused for good; only the phone's settings can change it
 */
export type StepStatus = "unsupported" | "off" | "blocked" | "on";

export async function stepStatus(ask = false): Promise<StepStatus> {
  try {
    if (Platform.OS === "web" || !(await Pedometer.isAvailableAsync())) return "unsupported";
    const permission = ask ? await Pedometer.requestPermissionsAsync() : await Pedometer.getPermissionsAsync();
    if (permission.granted) return "on";
    return permission.canAskAgain ? "off" : "blocked";
  } catch {
    return "unsupported";
  }
}

async function read(): Promise<{ day: string; steps: number } | null> {
  if (Platform.OS === "ios") {
    // iOS keeps its own history, so ask for today directly.
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const now = new Date();
    const { steps } = await Pedometer.getStepCountAsync(start, now);
    return { day: advanceLedger(null, { total: 0, bootTime: 0 }, now.getTime()).day, steps };
  }
  const reading = await native?.read();
  if (!reading) return null;
  const saved = await AsyncStorage.getItem(LEDGER_KEY);
  const next = advanceLedger(saved ? (JSON.parse(saved) as StepLedger) : null, reading, Date.now());
  await AsyncStorage.setItem(LEDGER_KEY, JSON.stringify(next));
  return { day: next.day, steps: next.steps };
}

let inFlight: ReturnType<typeof read> | null = null;

/** Today's steps from the phone. Concurrent callers share one reading so none is counted twice. */
export function readTodaySteps() {
  inFlight ??= read()
    .catch(() => null)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
