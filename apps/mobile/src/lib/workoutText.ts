// Turns one typed (or dictated) line such as "5k run and 20 push-ups" into workouts.
// Runs on the phone: instant, free and offline. No React Native imports.

export type WorkoutKind = "walk" | "run" | "cycle" | "hiit" | "strength" | "yoga" | "swim" | "sport" | "dance" | "other";
export type ParsedWorkout = { kind: WorkoutKind; title: string; minutes: number; guessed: boolean };

const DEFAULT_MINUTES = 30;
const REPS_PER_MINUTE = 15;
const MINUTES_PER_KM: Partial<Record<WorkoutKind, number>> = { walk: 12, run: 6.5, cycle: 3, swim: 25 };

// First match wins, so specific names come before general ones.
const WORDS: Array<[RegExp, WorkoutKind, string]> = [
  [/\bpush[\s-]?ups?\b/, "strength", "Push-ups"],
  [/\bpull[\s-]?ups?\b|\bchin[\s-]?ups?\b/, "strength", "Pull-ups"],
  [/\bsit[\s-]?ups?\b|\bcrunch(es)?\b/, "strength", "Sit-ups"],
  [/\bsquats?\b/, "strength", "Squats"],
  [/\blunges?\b/, "strength", "Lunges"],
  [/\bplanks?\b/, "strength", "Plank"],
  [/\bburpees?\b/, "hiit", "Burpees"],
  [/\bskipping\b|\bjump(ing)?[\s-]?rope\b/, "hiit", "Skipping"],
  [/\bhiit\b|\bcircuit\b|\bcrossfit\b|\bcardio\b/, "hiit", "HIIT"],
  [/\bran\b|\brun(ning)?\b|\bjog(ged|ging)?\b|\btreadmill\b/, "run", "Run"],
  [/\bwalk(ed|ing)?\b|\bhik(e|ed|ing)\b|\bstroll\b/, "walk", "Walk"],
  [/\bcycl(e|ed|ing)\b|\bbik(e|ed|ing)\b|\bspin(ning)?\b/, "cycle", "Cycling"],
  [/\bswim(ming)?\b|\bswam\b/, "swim", "Swim"],
  [/\byoga\b|\bpilates\b|\bstretch(ed|ing)?\b|\bsurya namaskar\b/, "yoga", "Yoga"],
  [/\bdanc(e|ed|ing)\b|\bzumba\b/, "dance", "Dance"],
  [/\bcricket\b/, "sport", "Cricket"],
  [/\bfootball\b|\bsoccer\b/, "sport", "Football"],
  [/\bbadminton\b/, "sport", "Badminton"],
  [/\btennis\b/, "sport", "Tennis"],
  [/\bbasketball\b/, "sport", "Basketball"],
  [/\bsport\b|\bvolleyball\b|\bkabaddi\b|\bsquash\b/, "sport", "Sport"],
  [/\bgym\b|\bweights?\b|\blift(ed|ing)?\b|\bstrength\b|\bbench\b|\bdeadlifts?\b|\b(chest|back|leg|arm|shoulder) day\b|\bworkout\b/, "strength", "Gym"]
];

const clamp = (n: number) => Math.min(600, Math.max(1, Math.round(n)));

/** Adds up every match of a "<number> <unit>" pattern and removes it from the text. */
function take(text: string, unit: string): { total: number; rest: string } {
  let total = 0;
  const rest = text.replace(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${unit})(?![a-z])`, "g"), (_, n: string) => {
    total += Number(n);
    return " ";
  });
  return { total, rest };
}

function parsePart(part: string): ParsedWorkout | null {
  const match = WORDS.find(([pattern]) => pattern.test(part));
  if (!match) return null;
  const [, kind, title] = match;

  const half = /\bhalf (an )?hour\b/.test(part) ? 30 : 0;
  const hours = take(half ? part.replace(/\bhalf (an )?hour\b/, " ") : part, "hours?|hrs?|h");
  const mins = take(hours.rest, "minutes?|mins?|m");
  const km = take(mins.rest, "kilometres?|kilometers?|kms?|k");
  const miles = take(km.rest, "miles?|mi");
  const secs = take(miles.rest, "seconds?|secs?|s");

  let minutes = half + hours.total * 60 + mins.total + secs.total / 60;
  let guessed = false;
  const distance = km.total + miles.total * 1.609;
  if (!minutes && distance && MINUTES_PER_KM[kind]) {
    minutes = distance * MINUTES_PER_KM[kind]!;
    guessed = true;
  }
  if (!minutes) {
    // A bare number is repetitions for counted moves ("20 push-ups", "3x12 squats"), otherwise minutes.
    const sets = secs.rest.match(/(\d+)\s*[x×]\s*(\d+)/);
    const bare = secs.rest.match(/\d+/);
    const counted =
      ["Push-ups", "Pull-ups", "Sit-ups", "Squats", "Lunges", "Burpees"].includes(title) ||
      (title === "Skipping" && Number(bare?.[0]) >= 60); // "100 skipping" is skips, "skipping 10" is minutes
    if (counted && (sets || bare)) {
      const reps = sets ? Number(sets[1]) * Number(sets[2]) : Number(bare![0]);
      minutes = reps / REPS_PER_MINUTE;
    } else if (bare) minutes = Number(bare[0]);
    else minutes = DEFAULT_MINUTES;
    guessed = counted || !bare;
  }
  return { kind, title, minutes: clamp(minutes), guessed };
}

export function parseWorkouts(input: string): { workouts: ParsedWorkout[]; unknown: string[] } {
  const workouts: ParsedWorkout[] = [];
  const unknown: string[] = [];
  const parts = input
    .toLowerCase()
    .replace(/(\d),(\d)(?!\d)/g, "$1.$2") // decimal comma: "1,5 km"
    .split(/,|[;+&\n]|\band then\b|\bthen\b|\band\b/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts.slice(0, 6)) {
    const parsed = parsePart(part);
    if (parsed) workouts.push(parsed);
    else unknown.push(part);
  }
  return { workouts, unknown };
}
