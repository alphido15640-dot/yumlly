import { config } from "../config.js";
import { HttpError } from "../util.js";
import { buildUserText, SYSTEM_PROMPT } from "./prompt.js";
import { ANALYSIS_JSON_SCHEMA, AnalysisSchema, type FoodAnalysis } from "./schema.js";
import type { AnalyzeInput } from "./types.js";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";

const PER_MODEL_MS = 25_000;
const TOTAL_BUDGET_MS = 70_000;
/** A slow model is raced against the next one instead of being waited on. */
const HEDGE_MS = 8_000;
const MAX_PARALLEL = 2;
const MAX_ROUNDS = 3;

type Interaction = {
  steps?: Array<{ type: string; content?: Array<{ type: string; text?: string }> }>;
};

/**
 * Google refuses calls from addresses it places in an unsupported country, and some hosting
 * providers' shared addresses are misplaced that way. The relay (supabase/functions/gemini-relay)
 * repeats such a call from a supported region.
 */
export type GeminiRelay = { url: string; token: string };
const USE_RELAY_FOR_MS = 30 * 60_000;
let relay: GeminiRelay | undefined;
let blockedUntil = 0;

/** Models that just failed are skipped for a while, so the next snap goes straight to one that works. */
const resting = new Map<string, number>();
const rest = (model: string, ms: number) => resting.set(model, Date.now() + ms);

export function setGeminiRelay(next: GeminiRelay | undefined) {
  relay = next;
  resetGeminiState();
}

export function resetGeminiState() {
  blockedUntil = 0;
  resting.clear();
}

type Outcome =
  | { ok: true; res: Response }
  | { ok: false; status: number; detail: string; cancelled?: boolean };

const LOCATION = /location is not supported/i;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Models worth trying now, best first: those not resting, then the one that rests the least. */
function usableModels(models: string[]) {
  const now = Date.now();
  const ready = models.filter((m) => (resting.get(m) ?? 0) <= now);
  return ready.length ? ready : [...models].sort((a, b) => (resting.get(a) ?? 0) - (resting.get(b) ?? 0)).slice(0, 2);
}

/** Google Gemini through the Interactions API. https://ai.google.dev/gemini-api/docs/interactions */
export async function analyzeWithGemini(
  input: AnalyzeInput,
  fetchImpl: typeof fetch = fetch,
  opts: { retryDelayMs?: number; hedgeMs?: number; totalMs?: number } = {}
): Promise<FoodAnalysis> {
  const content: Array<Record<string, string>> = [
    {
      type: "text",
      text: buildUserText({ note: input.note, mealType: input.mealType, ctx: input.ctx, hasImage: Boolean(input.image) })
    }
  ];
  if (input.image) content.push({ type: "image", data: input.image.base64, mime_type: input.image.mimeType });

  const models = [...new Set([config.ai.geminiModel, ...config.ai.geminiFallbackModels])];
  const deadline = Date.now() + (opts.totalMs ?? TOTAL_BUDGET_MS);
  const hedgeMs = opts.hedgeMs ?? HEDGE_MS;
  const retryDelayMs = opts.retryDelayMs ?? 400;

  const send = (model: string, via: GeminiRelay | undefined, signal: AbortSignal) =>
    fetchImpl(via?.url ?? ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY ?? "",
        "api-revision": "2026-05-20",
        ...(via ? { "x-relay-token": via.token } : {})
      },
      body: JSON.stringify({
        model,
        system_instruction: SYSTEM_PROMPT,
        input: content,
        response_format: { type: "text", mime_type: "application/json", schema: ANALYSIS_JSON_SCHEMA },
        store: false
      }),
      signal
    });

  /** One try on one model. Never throws, and tells the model how long to rest if it failed. */
  async function attempt(model: string, cancel: AbortSignal): Promise<Outcome> {
    const signal = AbortSignal.any([cancel, AbortSignal.timeout(Math.max(1_000, Math.min(deadline - Date.now(), PER_MODEL_MS)))]);
    try {
      let via = Date.now() < blockedUntil ? relay : undefined;
      let reply = await send(model, via, signal);
      let detail = reply.ok ? "" : await reply.text().catch(() => "");
      if (!via && relay && reply.status === 400 && LOCATION.test(detail)) {
        console.warn("[gemini] this server's address is refused for its location; using the relay");
        blockedUntil = Date.now() + USE_RELAY_FOR_MS;
        via = relay;
        reply = await send(model, via, signal);
        detail = reply.ok ? "" : await reply.text().catch(() => "");
      }
      if (reply.ok) return { ok: true, res: reply };

      console.warn(`[gemini] ${model}${via ? " (relay)" : ""} HTTP ${reply.status}: ${detail.slice(0, 300)}`);
      if (reply.status === 429) {
        const wait = Number(/retry in (\d+)/i.exec(detail)?.[1] ?? 30);
        rest(model, Math.min(60, Math.max(5, wait)) * 1000);
      } else if (reply.status !== 401 && reply.status !== 403) {
        // Overloaded (5xx) models recover quickly; a request this model rejects will not.
        rest(model, reply.status >= 500 ? 20_000 : LOCATION.test(detail) ? 60_000 : 10 * 60_000);
      }
      return { ok: false, status: reply.status, detail };
    } catch (error) {
      if (cancel.aborted) return { ok: false, status: -1, detail: "", cancelled: true };
      console.warn(`[gemini] ${model} did not respond: ${(error as Error).message}`);
      rest(model, 15_000);
      return { ok: false, status: 0, detail: "timeout" };
    }
  }

  const failures: Outcome[] = [];
  const pending = new Map<number, { done: Promise<[number, Outcome]>; cancel: AbortController }>();
  let started = 0;
  let res: Response | undefined;

  rounds: for (let round = 0; round < MAX_ROUNDS; round++) {
    const queue = usableModels(models);
    let launchNext = true;

    while (queue.length || pending.size) {
      if (launchNext && queue.length && pending.size < MAX_PARALLEL) {
        const id = started++;
        const cancel = new AbortController();
        pending.set(id, { done: attempt(queue.shift()!, cancel.signal).then((o): [number, Outcome] => [id, o]), cancel });
        launchNext = false;
      }
      if (!pending.size) {
        launchNext = true;
        continue;
      }

      let timer: NodeJS.Timeout | undefined;
      const hedge = new Promise<"hedge">((resolve) => {
        timer = setTimeout(() => resolve("hedge"), Math.min(hedgeMs, Math.max(0, deadline - Date.now())));
      });
      const first = await Promise.race([...[...pending.values()].map((p) => p.done), hedge]);
      clearTimeout(timer);

      if (first === "hedge") {
        if (Date.now() >= deadline) break rounds;
        launchNext = true; // the leader is slow: race the next model against it
        continue;
      }
      const [id, outcome] = first;
      pending.delete(id);
      if (outcome.ok) {
        res = outcome.res;
        break rounds;
      }
      failures.push(outcome);
      if (outcome.status === 401 || outcome.status === 403) {
        for (const { cancel } of pending.values()) cancel.abort();
        throw new HttpError(502, "Gemini rejected the API key. Check GEMINI_API_KEY.");
      }
      launchNext = true;
      if (queue.length) await sleep(retryDelayMs);
    }

    // Every model had its turn. Retry only for trouble that passes: overload, limits, slowness.
    const transient = failures.slice(-models.length).some((f) => !f.ok && (f.status === 0 || f.status === 429 || f.status >= 500));
    if (!transient || deadline - Date.now() < 12_000) break;
    await sleep(Math.min(3_000, Math.max(0, deadline - Date.now() - 10_000)));
  }
  for (const { cancel } of pending.values()) cancel.abort();

  if (!res) {
    const seen = (test: (f: { status: number; detail: string }) => boolean) => failures.some((f) => !f.ok && test(f));
    if (seen((f) => LOCATION.test(f.detail)) && !seen((f) => f.status >= 500 || f.status === 429 || f.status === 0)) {
      throw new HttpError(503, "The food AI can't be reached from our server right now. Try again shortly, or search the food instead.");
    }
    if (seen((f) => f.status === 429) && !seen((f) => f.status >= 500 || f.status === 0)) {
      throw new HttpError(503, "The free AI limit may be used up for now. Try again later or search the food instead.");
    }
    throw new HttpError(503, "The food AI is very busy right now. Try again in a minute, or search the food instead.");
  }

  const body = (await res.json()) as Interaction;
  const text = (body.steps ?? [])
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
    .join("");

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(502, "The AI returned an unreadable result. Try again.");
  }
  const result = AnalysisSchema.safeParse(parsed);
  if (!result.success) throw new HttpError(502, "The AI returned an incomplete result. Try again.");
  return result.data;
}
