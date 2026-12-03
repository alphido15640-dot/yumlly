import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeWithGemini, setGeminiRelay } from "../src/ai/gemini.js";
import { analyzeWithDemo } from "../src/ai/demo.js";
import { emptyTotals } from "../src/nutrition.js";

const input = {
  note: "2 eggs",
  image: { base64: "aGVsbG8=", mimeType: "image/jpeg", sizeBytes: 5 },
  ctx: { calorieGoal: 2000, proteinGoal: 100, eatenToday: emptyTotals() }
};
const expected = analyzeWithDemo(input);
const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("gemini provider", () => {
  it("sends the photo and schema, and reads the model output", async () => {
    let sent: any;
    const fake = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify({ steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: JSON.stringify(expected) }] }] }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;
    const result = await analyzeWithGemini(input, fake);
    assert.deepEqual(result, expected);
    assert.equal(sent.store, false);
    assert.equal(sent.input[1].type, "image");
    assert.equal(sent.input[1].mime_type, "image/jpeg");
    assert.equal(sent.response_format.mime_type, "application/json");
  });

  it("moves to the next model when one is overloaded", async () => {
    const tried: string[] = [];
    const fake = (async (_url: string, init: RequestInit) => {
      tried.push(JSON.parse(String(init.body)).model);
      if (tried.length < 3) return new Response("{}", { status: 503 });
      return new Response(JSON.stringify({ steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(expected) }] }] }), { status: 200 });
    }) as unknown as typeof fetch;
    assert.deepEqual(await analyzeWithGemini(input, fake, { retryDelayMs: 0 }), expected);
    assert.equal(tried.length, 3);
    assert.equal(new Set(tried).size, 3);
  });

  it("stops at once on a rejected key", async () => {
    let calls = 0;
    const fake = (async () => (calls++, new Response("{}", { status: 403 }))) as unknown as typeof fetch;
    await assert.rejects(analyzeWithGemini(input, fake, { retryDelayMs: 0 }), /API key/);
    assert.equal(calls, 1);
  });

  it("repeats a location refusal through the relay, and keeps using it", async () => {
    const refused = { error: { message: "User location is not supported for the API use." } };
    const calls: Array<{ url: string; token?: string }> = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, token: (init.headers as Record<string, string>)["x-relay-token"] });
      if (!url.includes("relay.test")) return new Response(JSON.stringify(refused), { status: 400 });
      return new Response(JSON.stringify({ steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(expected) }] }] }), { status: 200 });
    }) as unknown as typeof fetch;

    await assert.rejects(analyzeWithGemini(input, fake, { retryDelayMs: 0 }), /can't be reached/);
    assert.ok(calls.every((c) => !c.token), "the token only ever goes to the relay");

    setGeminiRelay({ url: "https://relay.test/fn", token: "t0ken" });
    try {
      calls.length = 0;
      assert.deepEqual(await analyzeWithGemini(input, fake, { retryDelayMs: 0 }), expected);
      assert.deepEqual(calls.map((c) => c.token), [undefined, "t0ken"]);
      calls.length = 0;
      await analyzeWithGemini(input, fake, { retryDelayMs: 0 });
      assert.deepEqual(calls.map((c) => c.url), ["https://relay.test/fn"]);
    } finally {
      setGeminiRelay(undefined);
    }
  });

  it("explains busy, quota and bad-output errors", async () => {
    await assert.rejects(analyzeWithGemini(input, reply(503, {}), { retryDelayMs: 0 }), /very busy/);
    await assert.rejects(analyzeWithGemini(input, async () => new Response("{}", { status: 429 }), { retryDelayMs: 0 }), /free AI limit/);
    await assert.rejects(analyzeWithGemini(input, reply(200, { steps: [] })), /unreadable/);
  });
});
