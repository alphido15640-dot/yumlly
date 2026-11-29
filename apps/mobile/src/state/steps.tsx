import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Linking } from "react-native";
import { api } from "../api/client";
import { readTodaySteps, stepStatus, type StepStatus } from "../lib/steps";
import { useSession } from "./session";

const EVERY_MS = 60_000;

type StepsState = {
  status: StepStatus | null;
  /** Asks for permission (or opens the phone's settings), then syncs. */
  enable: () => Promise<void>;
  sync: () => Promise<void>;
};

const StepsContext = createContext<StepsState | null>(null);

/** Reads the phone's step counter while the app is open and saves today's total to the diary. */
export function StepsProvider({ children }: { children: React.ReactNode }) {
  const { bump } = useSession();
  const [status, setStatus] = useState<StepStatus | null>(null);
  const sent = useRef("");

  const sync = useCallback(async () => {
    const current = await stepStatus();
    setStatus(current);
    if (current !== "on") return;
    const today = await readTodaySteps();
    if (!today || today.steps <= 0) return;
    const key = `${today.day}:${today.steps}`;
    if (key === sent.current) return;
    try {
      await api.syncPhoneSteps(today.day, today.steps);
      sent.current = key;
      bump();
    } catch {
      // offline: the next sync sends the newer total
    }
  }, [bump]);

  useEffect(() => {
    void sync();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void sync();
    }, EVERY_MS);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void sync();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [sync]);

  const enable = useCallback(async () => {
    if (status === "blocked") return Linking.openSettings();
    setStatus(await stepStatus(true));
    await sync();
  }, [status, sync]);

  const value = useMemo(() => ({ status, enable, sync }), [status, enable, sync]);
  return <StepsContext.Provider value={value}>{children}</StepsContext.Provider>;
}

export function useSteps() {
  const ctx = useContext(StepsContext);
  if (!ctx) throw new Error("useSteps outside StepsProvider");
  return ctx;
}
