import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeWithGemini } from "../src/ai/gemini.js";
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

  it("explains busy, quota and bad-output errors", async () => {
    await assert.rejects(analyzeWithGemini(input, reply(503, {}), { retryDelayMs: 0 }), /very busy/);
    await assert.rejects(analyzeWithGemini(input, async () => new Response("{}", { status: 429 }), { retryDelayMs: 0 }), /free AI limit/);
    await assert.rejects(analyzeWithGemini(input, reply(200, { steps: [] })), /unreadable/);
  });
});
