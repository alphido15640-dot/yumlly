// Turns the phone's "steps since reboot" counter into "steps today".
// No React Native imports here, so the server test suite can exercise it.

/** One reading of the hardware step counter. */
export type StepReading = { total: number; bootTime: number };

/** What we remember between readings. */
export type StepLedger = { day: string; steps: number; total: number; at: number };

const WAKING_FROM = 6;
const WAKING_TO = 23;

export function dayOf(time: number) {
  const d = new Date(time);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function startOfDay(time: number) {
  const d = new Date(time);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Milliseconds of [from, to] that fall between 06:00 and 23:00. */
function wakingMs(from: number, to: number) {
  let sum = 0;
  const first = new Date(from);
  for (let i = 0; ; i++) {
    const y = first.getFullYear();
    const m = first.getMonth();
    const d = first.getDate() + i;
    if (new Date(y, m, d).getTime() >= to) return sum;
    const open = new Date(y, m, d, WAKING_FROM).getTime();
    const close = new Date(y, m, d, WAKING_TO).getTime();
    sum += Math.max(0, Math.min(to, close) - Math.max(from, open));
  }
}

/** How much of the steps walked in [from, now] belong to today. */
function todayShare(from: number, now: number) {
  const midnight = startOfDay(now);
  if (from >= midnight) return 1;
  // The counter cannot say when the steps happened, so split them over the hours people are awake.
  const awake = wakingMs(from, now);
  if (awake > 0) return wakingMs(midnight, now) / awake;
  return (now - midnight) / (now - from);
}

export function advanceLedger(previous: StepLedger | null, reading: StepReading, now: number): StepLedger {
  const day = dayOf(now);
  const next = { day, total: reading.total, at: now };

  // First reading ever: only a phone that restarted today lets us know today's steps.
  if (!previous || now - previous.at > 7 * 86_400_000) {
    return { ...next, steps: reading.bootTime >= startOfDay(now) ? Math.round(reading.total) : 0 };
  }

  // A reboot resets the counter. Allow a minute of clock drift in the boot time.
  const rebooted = reading.bootTime > previous.at + 60_000 || reading.total < previous.total;
  const walked = rebooted ? reading.total : reading.total - previous.total;
  const from = Math.min(now, rebooted ? Math.max(previous.at, reading.bootTime) : previous.at);
  const carried = previous.day === day ? previous.steps : 0;
  return { ...next, steps: carried + Math.round(walked * todayShare(from, now)) };
}
