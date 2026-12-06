import type { Db } from "./db.js";
import { duoStreak, personalStreak } from "./streaks.js";
import { friendIds, type UserRow } from "./services.js";
import { newId, nowIso } from "./util.js";

// ---- Transport ---------------------------------------------------------------

export type PushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: "default";
  badge?: number;
  channelId?: string;
};

export type PushTicket = { status: "ok"; id: string } | { status: "error"; message: string; details?: { error?: string } };

export interface PushSender {
  send(messages: PushMessage[]): Promise<PushTicket[]>;
}

/** Expo Push Service: one API for APNs (iOS) and FCM (Android). https://docs.expo.dev/push-notifications/sending-notifications/ */
export class ExpoPushSender implements PushSender {
  constructor(private opts: { accessToken?: string; fetchImpl?: typeof fetch } = {}) {}

  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    const tickets: PushTicket[] = [];
    const doFetch = this.opts.fetchImpl ?? fetch;
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100);
      const res = await doFetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          ...(this.opts.accessToken ? { authorization: `Bearer ${this.opts.accessToken}` } : {})
        },
        body: JSON.stringify(chunk),
        signal: AbortSignal.timeout(10_000)
      });
      if (!res.ok) throw new Error(`Expo push failed: HTTP ${res.status}`);
      const body = (await res.json()) as { data?: PushTicket[] };
      tickets.push(...(body.data ?? chunk.map(() => ({ status: "error" as const, message: "No ticket returned" }))));
    }
    return tickets;
  }
}

/** Keeps messages in memory. Used by tests and when PUSH_PROVIDER=off. */
export class MemoryPushSender implements PushSender {
  sent: PushMessage[] = [];
  failTokens = new Set<string>();
  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    this.sent.push(...messages);
    return messages.map((m) =>
      this.failTokens.has(m.to)
        ? { status: "error", message: "not registered", details: { error: "DeviceNotRegistered" } }
        : { status: "ok", id: newId() }
    );
  }
}

export const EXPO_TOKEN_RE = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/;

// ---- Notifier ----------------------------------------------------------------

export type PushCategory = "social" | "nudges" | "streaks" | "reminders";

const CATEGORY_BY_TYPE: Record<string, PushCategory> = {
  reaction: "social",
  comment: "social",
  friend_request: "social",
  friend_accepted: "social",
  nudge: "nudges",
  streak: "streaks",
  streak_freeze: "streaks",
  streak_lost: "streaks",
  reminder_meals: "reminders",
  reminder_water: "reminders",
  reminder_move: "reminders"
};

const PREF_COLUMN: Record<PushCategory, "notify_social" | "notify_nudges" | "notify_streaks" | "notify_reminders"> = {
  social: "notify_social",
  nudges: "notify_nudges",
  streaks: "notify_streaks",
  reminders: "notify_reminders"
};

export type NotifyInput = {
  userId: string;
  actorId?: string;
  type: string;
  body: string;
  title?: string;
  snapId?: string;
  day: string;
  data?: Record<string, unknown>;
};

export function createNotifier(db: Db, sender: PushSender) {
  const inFlight = new Set<Promise<void>>();

  async function deliver(userId: string, category: PushCategory, msg: { title: string; body: string; data: Record<string, unknown> }) {
    const user = (await db.one<Record<string, number>>(`SELECT ${PREF_COLUMN[category]} AS enabled FROM users WHERE id = ?`, userId));
    if (!user?.enabled) return;
    const tokens = (await db.all<{ token: string }>("SELECT token FROM push_tokens WHERE user_id = ?", userId)).map((t) => t.token);
    if (!tokens.length) return;
    const unread = (await db.one<{ n: number }>("SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read = 0", userId))?.n ?? 0;
    const messages: PushMessage[] = tokens.map((to) => ({
      to,
      title: msg.title,
      body: msg.body,
      data: msg.data,
      sound: "default",
      badge: unread,
      channelId: "default"
    }));
    const tickets = await sender.send(messages);
    for (const [i, t] of tickets.entries()) {
      if (t.status === "error" && t.details?.error === "DeviceNotRegistered") {
        await db.run("DELETE FROM push_tokens WHERE token = ?", messages[i].to);
      }
    }
  }

  /** Track background work so tests and shutdown can wait for it. Failures are logged, never thrown. */
  function track(work: Promise<unknown>): Promise<void> {
    const p: Promise<void> = work
      .then(() => undefined)
      .catch((err) => console.warn("[push]", (err as Error).message))
      .finally(() => inFlight.delete(p));
    inFlight.add(p);
    return p;
  }

  /** Fire-and-forget push. */
  function push(userId: string, category: PushCategory, msg: { title: string; body: string; data: Record<string, unknown> }) {
    return track(deliver(userId, category, msg));
  }

  /** Stores an in-app notification, then pushes it to the user's devices in the background. */
  async function notify(n: NotifyInput) {
    if (n.actorId && n.actorId === n.userId) return;
    await db.run(
      "INSERT INTO notifications (id, user_id, actor_id, type, snap_id, body, day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      newId(), n.userId, n.actorId, n.type, n.snapId, n.body, n.day, nowIso()
    );
    const actor = n.actorId ? await db.one<{ username: string }>("SELECT username FROM users WHERE id = ?", n.actorId) : undefined;
    void push(n.userId, CATEGORY_BY_TYPE[n.type] ?? "social", {
      title: n.title ?? "Yumlly",
      body: n.body,
      data: { type: n.type, snapId: n.snapId ?? null, username: actor?.username ?? null, ...n.data }
    });
  }

  /** Resolves once every push started so far has finished (tests, graceful shutdown). */
  async function idle() {
    while (inFlight.size) await Promise.all([...inFlight]);
  }

  return { notify, push, idle };
}

export type Notifier = ReturnType<typeof createNotifier>;

// ---- Time zones ----------------------------------------------------------------

export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function localPartsIn(timeZone: string, at: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value])
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

// ---- Streak reminders --------------------------------------------------------

/**
 * Evening "your streak ends at midnight" push. Runs every few minutes; each user gets at
 * most one reminder per local day, between `fromHour` and 23:00 in their own time zone,
 * and only if a personal or duo streak would actually break.
 */
export async function runStreakReminders(db: Db, notifier: Notifier, opts: { now?: Date; fromHour?: number } = {}) {
  const now = opts.now ?? new Date();
  const fromHour = opts.fromHour ?? 20;
  const users = (await db.all<UserRow & { timezone: string; last_streak_reminder_day: string | null }>(
    `SELECT u.* FROM users u
     WHERE u.notify_streaks = 1 AND u.timezone IS NOT NULL
       AND EXISTS (SELECT 1 FROM push_tokens t WHERE t.user_id = u.id)`
  ));
  let sent = 0;
  for (const u of users) {
    if (!isTimeZone(u.timezone)) continue;
    const { day, hour } = localPartsIn(u.timezone, now);
    if (hour < fromHour || hour >= 23 || u.last_streak_reminder_day === day) continue;

    const personal = (await personalStreak(db, u.id, day));
    const duos = (await Promise.all((await friendIds(db, u.id))
      .map(async (id) => ({ id, duo: (await duoStreak(db, u.id, id, day)) }))))
      .filter((d) => d.duo.current > 0 && !d.duo.meToday)
      .sort((a, b) => b.duo.current - a.duo.current);
    if (!personal.atRisk && !duos.length) continue;

    let body: string;
    if (duos.length) {
      const top = (await db.one<{ display_name: string }>("SELECT display_name FROM users WHERE id = ?", duos[0].id))?.display_name ?? "a friend";
      const others = duos.length > 1 ? ` and ${duos.length - 1} more` : "";
      body = `Snap today to keep your ${duos[0].duo.current}-day streak with ${top}${others} going.`;
    } else {
      const spare = u.freezes > 0 ? ` You have ${u.freezes} freeze${u.freezes === 1 ? "" : "s"} ready if you miss it.` : "";
      body = `Your ${personal.current}-day streak ends at midnight. Log a meal to keep it going.${spare}`;
    }
    (await db.run("UPDATE users SET last_streak_reminder_day = ? WHERE id = ?", day, u.id));
    await notifier.push(u.id, "streaks", { title: "Your streak ends tonight", body, data: { type: "streak" } });
    sent += 1;
  }
  return sent;
}
