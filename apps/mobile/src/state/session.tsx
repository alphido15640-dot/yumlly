import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, loadServerUrl, loadToken, setToken, setUnauthorizedHandler } from "../api/client";
import type { Me, Streak } from "../api/types";
import { registerForPush, unregisterPush } from "../lib/push";

type SessionState = {
  status: "loading" | "signedOut" | "signedIn";
  me: Me | null;
  streak: Streak | null;
  signIn: (token: string, me: Me) => Promise<void>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  /** Bumped after any write so screens can refetch. */
  version: number;
  bump: () => void;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<SessionState["status"]>("loading");
  const [me, setMe] = useState<Me | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [version, setVersion] = useState(0);

  const signOut = useCallback(async () => {
    await unregisterPush();
    await setToken(null);
    setMe(null);
    setStreak(null);
    setStatus("signedOut");
  }, []);

  const refreshMe = useCallback(async () => {
    const res = await api.me();
    setMe(res.user);
    setStreak(res.streak);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
    (async () => {
      await loadServerUrl();
      const token = await loadToken();
      if (!token) return setStatus("signedOut");
      try {
        await refreshMe();
        setStatus("signedIn");
      } catch {
        setStatus("signedOut");
      }
    })();
  }, [refreshMe, signOut]);

  // If this phone already allowed notifications, keep its push token registered (tokens can rotate).
  useEffect(() => {
    if (status === "signedIn") registerForPush(false).catch(() => undefined);
  }, [status]);

  const signIn = useCallback(async (token: string, user: Me) => {
    await setToken(token);
    setMe(user);
    setStatus("signedIn");
    api.me().then((r) => setStreak(r.streak)).catch(() => undefined);
  }, []);

  const bump = useCallback(() => {
    setVersion((v) => v + 1);
    api.me().then((r) => {
      setMe(r.user);
      setStreak(r.streak);
    }).catch(() => undefined);
  }, []);

  const value = useMemo(
    () => ({ status, me, streak, signIn, signOut, refreshMe, version, bump }),
    [status, me, streak, signIn, signOut, refreshMe, version, bump]
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession outside SessionProvider");
  return ctx;
}

/** Fetch helper that refetches whenever data changes anywhere in the app. */
export function useApi<R>(fn: () => Promise<R>, deps: unknown[] = []) {
  const { version } = useSession();
  const [data, setData] = useState<R | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fn()
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, tick, ...deps]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}
