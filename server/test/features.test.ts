import assert from "node:assert/strict";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import { parseOffProduct, type ProductFetcher } from "../src/barcode.js";
import { Db } from "../src/db.js";
import { createNotifier, ExpoPushSender, localPartsIn, MemoryPushSender, runStreakReminders } from "../src/push.js";
import { runReminders } from "../src/reminders.js";

process.env.AI_PROVIDER = "demo";

const TODAY = "2026-11-27";
const uploadsDir = fs.mkdtempSync(path.join(process.env.TEMP || os.tmpdir(), "yumlly-feat-"));
const db = new Db(":memory:");
const sender = new MemoryPushSender();
const notifier = createNotifier(db, sender);

// Open Food Facts fixture (values as OFF returns them)
const NUTELLA = {
  code: "3017620422003",
  product_name: "Nutella",
  brands: "Ferrero,Nutella",
  image_front_small_url: "https://images.openfoodfacts.org/images/products/301/762/042/2003/front_en.200.jpg",
  quantity: "400 g",
  serving_size: "15 g",
  serving_quantity: "15",
  nutriscore_grade: "e",
  nova_group: 4,
  nutriments: {
    "energy-kcal_100g": 539,
    proteins_100g: 6.3,
    carbohydrates_100g: 57.5,
    fat_100g: 30.9,
    sugars_100g: 56.3,
    salt_100g: 0.107,
    fiber_100g: 0
  }
};
let fetches = 0;
const fetcher: ProductFetcher = async (code) => {
  fetches += 1;
  return code === NUTELLA.code ? NUTELLA : null;
};

const app = createApp({ db, jwtSecret: "test-secret", notifier, productFetcher: fetcher });
let base = "";
let server: ReturnType<typeof app.listen>;

type Json = Record<string, any>;
async function call(method: string, url: string, opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      "content-type": "application/json",
      "x-local-datetime": `${TODAY}T12:30`,
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...opts.headers
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : {}) as Json };
}

async function signup(username: string) {
  const r = await call("POST", "/auth/signup", { body: { email: `${username}@test.dev`, password: "password123", username, displayName: username.toUpperCase() } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { token: r.body.token as string, id: r.body.user.id as string };
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.close();
  await db.close();
  fs.rmSync(uploadsDir, { recursive: true, force: true });
});

describe("phone step sync", () => {
  it("keeps one entry per day, never goes backwards and does not count toward the streak", async () => {
    const { token } = await signup("walker");
    const sync = (steps: number) => call("PUT", "/activities/phone-steps", { token, body: { day: TODAY, steps } });
    assert.equal((await sync(1200)).body.steps, 1200);
    assert.equal((await sync(3400)).body.steps, 3400);
    assert.equal((await sync(50)).body.steps, 3400);

    const diary = (await call("GET", `/diary/${TODAY}`, { token })).body;
    assert.equal(diary.steps, 3400);
    assert.equal(diary.activities.length, 1);
    assert.equal(diary.streak.activeToday, false);

    // Steps typed in by hand are kept alongside. Steps never keep the meal streak alive; a meal does.
    await call("POST", "/activities", { token, body: { day: TODAY, kind: "steps", steps: 500 } });
    const after = (await call("GET", `/diary/${TODAY}`, { token })).body;
    assert.equal(after.steps, 3900);
    assert.equal(after.streak.activeToday, false);
    await call("POST", "/meals", { token, body: { day: TODAY, mealType: "lunch", title: "Dal", totals: { calories: 300, protein: 12, carbs: 40, fat: 8 }, source: "manual" } });
    assert.equal((await call("GET", `/diary/${TODAY}`, { token })).body.streak.activeToday, true);
    assert.equal((await call("PUT", "/activities/phone-steps", { body: { day: TODAY, steps: 10 } })).status, 401);
  });
});

describe("report and block", () => {
  type Person = Awaited<ReturnType<typeof signup>> & { name: string };
  const people: Record<string, Person> = {};

  async function befriend(a: Person, b: Person) {
    const asked = await call("POST", "/friends/requests", { token: a.token, body: { username: b.name } });
    assert.equal(asked.status, 201, JSON.stringify(asked.body));
    assert.equal((await call("POST", `/friends/requests/${asked.body.id}/accept`, { token: b.token })).status, 200);
  }

  before(async () => {
    for (const name of ["safeana", "safeben", "safecy", "safedee", "safeeli"]) people[name] = { ...(await signup(name)), name };
    for (const other of ["safeben", "safecy", "safedee", "safeeli"]) await befriend(people.safeana, people[other]);
  });

  const feedIds = async (p: Person) => (await call("GET", "/feed", { token: p.token })).body.snaps.map((s: Json) => s.id as string);

  it("hides a post from everyone but its author once three people report it", async () => {
    const { safeana, safeben, safecy, safedee, safeeli } = people;
    const snap = (await call("POST", "/snaps", { token: safeana.token, body: { kind: "moment", caption: "bad post" } })).body.snap;
    assert.ok((await feedIds(safeeli)).includes(snap.id));

    for (const reporter of [safeben, safecy]) {
      assert.equal((await call("POST", "/reports", { token: reporter.token, body: { type: "snap", id: snap.id, reason: "spam" } })).status, 201);
    }
    assert.ok((await feedIds(safeeli)).includes(snap.id), "two reports are not enough");

    // The same person reporting again changes nothing; a third person hides it.
    await call("POST", "/reports", { token: safeben.token, body: { type: "snap", id: snap.id, reason: "spam" } });
    assert.ok((await feedIds(safeeli)).includes(snap.id));
    const third = await call("POST", "/reports", { token: safedee.token, body: { type: "snap", id: snap.id, reason: "nudity", details: "not food" } });
    assert.equal(third.body.userId, safeana.id);
    assert.ok(!(await feedIds(safeeli)).includes(snap.id));
    assert.ok((await feedIds(safeana)).includes(snap.id), "the author still sees it");
  });

  it("checks what can be reported", async () => {
    const { safeana, safeben } = people;
    const anaSnap = (await call("POST", "/snaps", { token: safeana.token, body: { kind: "moment", caption: "mine" } })).body.snap;
    assert.equal((await call("POST", "/reports", { token: safeana.token, body: { type: "snap", id: anaSnap.id, reason: "spam" } })).status, 400);
    assert.equal((await call("POST", "/reports", { token: safeben.token, body: { type: "snap", id: "nope", reason: "spam" } })).status, 404);
    assert.equal((await call("POST", "/reports", { token: safeben.token, body: { type: "user", id: safeben.id, reason: "spam" } })).status, 400);
    assert.equal((await call("POST", "/reports", { token: safeben.token, body: { type: "snap", id: anaSnap.id, reason: "banana" } })).status, 400);
    assert.equal((await call("POST", "/reports", { body: { type: "user", id: safeana.id, reason: "spam" } })).status, 401);
  });

  it("hides reported comments and comments from blocked people", async () => {
    const { safeana, safeben, safecy } = people;
    const snap = (await call("POST", "/snaps", { token: safeana.token, body: { kind: "moment", caption: "talk" } })).body.snap;
    const comment = (await call("POST", `/snaps/${snap.id}/comments`, { token: safeben.token, body: { text: "rude words" } })).body.comment;
    const texts = async (p: Person) => (await call("GET", `/snaps/${snap.id}/comments`, { token: p.token })).body.comments.map((c: Json) => c.text);
    assert.deepEqual(await texts(safecy), ["rude words"]);

    assert.equal((await call("POST", "/blocks/" + safeben.id, { token: safecy.token })).status, 201);
    assert.deepEqual(await texts(safecy), [], "cy no longer sees ben's comment");
    assert.deepEqual(await texts(safeana), ["rude words"], "others still do");

    assert.equal((await call("POST", "/reports", { token: safeana.token, body: { type: "comment", id: comment.id, reason: "harassment" } })).status, 201);
  });

  it("blocking ends the friendship and hides each person from the other", async () => {
    const { safeana, safeeli } = people;
    assert.equal((await call("POST", `/blocks/${safeeli.id}`, { token: safeana.token })).status, 201);

    assert.equal((await call("GET", `/users/${safeeli.name}`, { token: safeana.token })).status, 404);
    assert.equal((await call("GET", `/users/${safeana.name}`, { token: safeeli.token })).status, 404);
    assert.deepEqual((await call("GET", `/users/search?q=${safeeli.name}`, { token: safeana.token })).body.users, []);
    assert.deepEqual((await call("GET", `/users/search?q=${safeana.name}`, { token: safeeli.token })).body.users, []);
    assert.equal((await call("POST", "/friends/requests", { token: safeeli.token, body: { username: safeana.name } })).status, 404);

    const friends = (await call("GET", "/friends", { token: safeana.token })).body.friends.map((f: Json) => f.id);
    assert.ok(!friends.includes(safeeli.id));
    const snap = (await call("POST", "/snaps", { token: safeana.token, body: { kind: "moment", caption: "after block" } })).body.snap;
    assert.ok(!(await feedIds(safeeli)).includes(snap.id));

    const listed = await call("GET", "/blocks", { token: safeana.token });
    assert.deepEqual(listed.body.users.map((u: Json) => u.id), [safeeli.id]);
    assert.equal((await call("POST", `/blocks/${safeana.id}`, { token: safeana.token })).status, 400);

    assert.equal((await call("DELETE", `/blocks/${safeeli.id}`, { token: safeana.token })).status, 204);
    assert.equal((await call("GET", "/blocks", { token: safeana.token })).body.users.length, 0);
    // Unblocking does not bring the friendship back.
    assert.equal((await call("GET", `/users/${safeeli.name}`, { token: safeana.token })).body.relation, "none");
  });
});

describe("reminders", () => {
  const at = (hhmm: string, day = "2026-12-07") => new Date(`${day}T${hhmm}:00Z`); // the user's zone is UTC
  const phone = "ExponentPushToken[reminderdevice0001]";
  let token: string;
  let userId: string;

  before(async () => {
    const me = await signup("reminded");
    token = me.token;
    userId = me.id;
    await call("POST", "/me/push-tokens", { token, body: { token: phone, platform: "android", timezone: "UTC" } });
    // They log meals and water and walk, so all three kinds apply, but yesterday only.
    const yesterday = { "x-local-datetime": "2026-12-06T12:00" };
    await call("POST", "/meals", { token, headers: yesterday, body: { day: "2026-12-06", mealType: "lunch", title: "Dal", totals: { calories: 300, protein: 12, carbs: 40, fat: 8 }, source: "manual" } });
    await call("POST", "/water", { token, headers: yesterday, body: { deltaMl: 1500, day: "2026-12-06" } });
    await call("PUT", "/activities/phone-steps", { token, headers: yesterday, body: { day: "2026-12-06", steps: 4000 } });
    sender.sent.length = 0;
  });

  const sentKinds = () => sender.sent.filter((m) => m.to === phone).map((m) => String(m.data?.type));

  it("stays quiet at night and before the window opens", async () => {
    assert.equal(await runReminders(db, notifier, { now: at("07:30") }), 0);
    assert.equal(await runReminders(db, notifier, { now: at("12:00") }), 0);
    assert.equal(await runReminders(db, notifier, { now: at("22:00") }), 0);
  });

  it("sends each reminder once, spaced out, and never more than three a day", async () => {
    assert.equal(await runReminders(db, notifier, { now: at("14:00") }), 1);
    assert.equal(await runReminders(db, notifier, { now: at("14:10") }), 0, "once per kind, and spaced out");
    assert.equal(await runReminders(db, notifier, { now: at("16:00") }), 1, "the water window opens");
    assert.equal(await runReminders(db, notifier, { now: at("17:00") }), 0, "90 minutes have not passed");
    assert.equal(await runReminders(db, notifier, { now: at("18:00") }), 1, "the movement window opens");
    assert.equal(await runReminders(db, notifier, { now: at("19:30") }), 0, "everything has been sent");
    await notifier.idle();
    assert.deepEqual(sentKinds(), ["reminder_meals", "reminder_water", "reminder_move"]);
    const bodies = sender.sent.filter((m) => m.to === phone).map((m) => m.body);
    assert.match(bodies[0], /No meal logged yet today/);
    assert.match(bodies[1], /0\.0 of 2\.5 L/);
    assert.match(bodies[2], /No steps yet today/);
  });

  it("skips what is already going well, and what the person does not use", async () => {
    const day = "2026-12-08";
    const today = { "x-local-datetime": `${day}T12:00` };
    sender.sent.length = 0;
    await call("POST", "/meals", { token, headers: today, body: { day, mealType: "lunch", title: "Rice", totals: { calories: 400, protein: 10, carbs: 60, fat: 8 }, source: "manual" } });
    await call("POST", "/water", { token, headers: today, body: { deltaMl: 1500, day } });
    await call("PUT", "/activities/phone-steps", { token, headers: today, body: { day, steps: 6000 } });
    assert.equal(await runReminders(db, notifier, { now: at("14:00", day) }), 0, "a meal is already logged");
    assert.equal(await runReminders(db, notifier, { now: at("16:30", day) }), 0, "over half the water is drunk");
    assert.equal(await runReminders(db, notifier, { now: at("18:30", day) }), 0, "plenty of steps");

    // Someone who has never logged water gets no water reminder.
    const quiet = await signup("noreminders");
    const quietPhone = "ExponentPushToken[quietdevice00000001]";
    await call("POST", "/me/push-tokens", { token: quiet.token, body: { token: quietPhone, platform: "android", timezone: "UTC" } });
    await runReminders(db, notifier, { now: at("17:00", "2026-12-09") });
    await notifier.idle();
    assert.equal(sender.sent.filter((m) => m.to === quietPhone).length, 0, "nothing for someone who uses none of these");
    assert.ok(sender.sent.some((m) => m.to === phone), "while the person who does use water gets theirs");
  });

  it("can be switched off", async () => {
    const day = "2026-12-10";
    sender.sent.length = 0;
    assert.equal((await call("PATCH", "/me", { token, body: { notifications: { reminders: false } } })).body.user.notifications.reminders, false);
    await db.run("DELETE FROM reminder_log WHERE user_id = ?", userId);
    assert.equal(await runReminders(db, notifier, { now: at("14:00", day) }), 0);
    await call("PATCH", "/me", { token, body: { notifications: { reminders: true } } });
    assert.equal(await runReminders(db, notifier, { now: at("14:00", day) }), 1, "the meal reminder is back");
  });
});

describe("game", () => {
  const onDay = (day: string) => ({ "x-local-datetime": `${day}T12:00` });
  /** Logs a meal for `day`, as the app would on `today` (the phone's date). */
  const meal = (token: string, day: string, title = "Dal", today = day) =>
    call("POST", "/meals", { token, headers: onDay(today), body: { day, mealType: "lunch", title, totals: { calories: 300, protein: 12, carbs: 40, fat: 8 }, source: "manual" } });
  const game = async (token: string, day: string) => (await call("GET", "/game", { token, headers: onDay(day) })).body;

  it("a freeze covers one missed day, then the streak ends when freezes run out", async () => {
    const { token } = await signup("gamer1");
    await call("GET", "/me", { token, headers: onDay("2026-12-01") }); // first look: nothing to settle yet
    await meal(token, "2026-12-01");
    await call("GET", "/me", { token, headers: onDay("2026-12-02") });
    await meal(token, "2026-12-02");

    // 3 December is missed. On the 4th the one freeze everyone starts with covers it.
    const me4 = await call("GET", "/me", { token, headers: onDay("2026-12-04") });
    assert.equal(me4.body.streak.current, 2 + 1, "the frozen day keeps the run going");
    let g = await game(token, "2026-12-04");
    assert.equal(g.streak.freezes, 0);
    assert.deepEqual(g.freezeHistory.map((f: Json) => f.day), ["2026-12-03"]);
    await meal(token, "2026-12-04");
    assert.equal((await game(token, "2026-12-04")).streak.current, 4);

    // 5 December is missed and nothing is left to cover it.
    await call("GET", "/me", { token, headers: onDay("2026-12-06") });
    g = await game(token, "2026-12-06");
    assert.equal(g.streak.current, 0);
    const types = (await call("GET", "/notifications", { token })).body.notifications.map((n: Json) => n.type);
    assert.ok(types.includes("streak_freeze"));
    assert.ok(types.includes("streak_lost"));
  });

  it("pays XP once per meal and goal, and rewards a perfect day", async () => {
    const { token } = await signup("gamer2");
    const day = "2026-12-10";
    await call("GET", "/me", { token, headers: onDay(day) });

    const first = (await meal(token, day, "Breakfast")).body.rewards;
    assert.equal(first.xp, 10);
    assert.deepEqual(first.badges.map((b: Json) => b.id), ["first_meal"]);
    await meal(token, day, "Lunch");
    const third = (await meal(token, day, "Dinner")).body.rewards;
    assert.equal(third.xp, 10 + 15, "the third meal also completes the meals goal");

    // Water and movement finish the day.
    for (let i = 0; i < 2; i++) await call("POST", "/water", { token, headers: onDay(day), body: { deltaMl: 1500, day } });
    const moved = await call("PUT", "/activities/phone-steps", { token, headers: onDay(day), body: { day, steps: 9000 } });
    const labels = moved.body.rewards.items.map((i: Json) => i.label);
    assert.ok(labels.includes("Movement goal") && labels.includes("Perfect day"), JSON.stringify(labels));

    // Asking again pays nothing more.
    assert.equal((await call("PUT", "/activities/phone-steps", { token, headers: onDay(day), body: { day, steps: 9500 } })).body.rewards, undefined);

    const g = await game(token, day);
    assert.equal(g.xp.total, 10 * 3 + 15 + 15 + 15 + 25); // three meals, three goals, the perfect-day bonus
    assert.equal(g.goals.perfect, true);
    assert.ok(g.badges.find((b: Json) => b.id === "perfect_1").earned);
    assert.equal(g.xp.level, 2, "100 XP: level 2 starts at 50 XP, level 3 at 200");
  });

  it("only today and yesterday earn, and freezes can be bought with XP", async () => {
    const { token } = await signup("gamer3");
    await call("GET", "/me", { token, headers: onDay("2026-12-20") });
    const old = await meal(token, "2026-12-10", "Old meal", "2026-12-20"); // ten days back: too long ago to earn
    assert.equal(old.body.rewards, undefined);

    // Everyone starts with one freeze and can hold two, but a freeze costs XP that is not there yet.
    assert.equal((await call("POST", "/game/freeze", { token, headers: onDay("2026-12-20") })).status, 402);
    // Yesterday and today still earn. A perfect day is worth about 100 XP, so two of them pay for a freeze.
    for (const day of ["2026-12-19", "2026-12-20"]) {
      for (let i = 0; i < 3; i++) await meal(token, day, `Meal ${i}`, "2026-12-20");
      await call("PUT", "/activities/phone-steps", { token, headers: onDay("2026-12-20"), body: { day, steps: 9000 } });
      await call("POST", "/water", { token, headers: onDay("2026-12-20"), body: { deltaMl: 2000, day } });
      await call("POST", "/water", { token, headers: onDay("2026-12-20"), body: { deltaMl: 1000, day } });
    }
    const before = await game(token, "2026-12-20");
    assert.ok(before.xp.balance >= 150, `balance ${before.xp.balance}`);
    const bought = await call("POST", "/game/freeze", { token, headers: onDay("2026-12-20") });
    assert.equal(bought.status, 201);
    assert.equal(bought.body.streak.freezes, 2);
    assert.equal(bought.body.xp.balance, before.xp.balance - 150);
    assert.equal(bought.body.xp.total, before.xp.total, "spending does not lower the level");
    assert.equal((await call("POST", "/game/freeze", { token, headers: onDay("2026-12-20") })).status, 409);
  });
});

describe("recent workouts", () => {
  it("lists each different workout once, newest first, without steps", async () => {
    const { token } = await signup("lifter");
    const log = (body: Record<string, unknown>) => call("POST", "/activities", { token, body: { day: TODAY, ...body } });
    await log({ kind: "run", minutes: 30 });
    await new Promise((r) => setTimeout(r, 5));
    await log({ kind: "strength", title: "Push-ups", minutes: 2 });
    await new Promise((r) => setTimeout(r, 5));
    await log({ kind: "run", minutes: 30 });
    await log({ kind: "steps", steps: 900 });
    const res = await call("GET", "/activities/recent", { token });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.workouts, [
      { kind: "run", title: "Run", minutes: 30 },
      { kind: "strength", title: "Push-ups", minutes: 2 }
    ]);
    assert.equal((await call("GET", "/activities/recent")).status, 401);
  });
});

describe("barcode lookup", () => {
  let token: string;
  before(async () => {
    token = (await signup("scanner")).token;
  });

  it("parses Open Food Facts nutrition, including salt to sodium and serving maths", () => {
    const p = parseOffProduct(NUTELLA.code, NUTELLA)!;
    assert.equal(p.name, "Nutella");
    assert.equal(p.brand, "Ferrero");
    assert.equal(p.per100g.calories, 539);
    assert.equal(p.per100g.sodiumMg, 43); // 0.107 g salt / 2.5
    assert.equal(p.servingGrams, 15);
    assert.equal(p.perServing!.calories, 81);
    assert.equal(p.nutriScore, "e");
    assert.equal(p.novaGroup, 4);
    // kJ-only products still get calories
    const kj = parseOffProduct("12345678", { product_name: "Oat drink", nutriments: { "energy-kj_100g": 192 } })!;
    assert.equal(kj.per100g.calories, 46);
    assert.equal(parseOffProduct("12345678", { product_name: "No facts", nutriments: {} }), null);
  });

  it("looks up, explains and caches a product", async () => {
    const r = await call("GET", `/foods/barcode/${NUTELLA.code}`, { token });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.product.name, "Nutella");
    assert.ok(r.body.insights.some((t: string) => t.includes("Ultra-processed")));
    assert.ok(r.body.healthScore >= 1 && r.body.healthScore <= 10);

    await call("GET", `/foods/barcode/${NUTELLA.code}`, { token });
    assert.equal(fetches, 1, "second lookup should come from the cache");
  });

  it("handles unknown and malformed barcodes", async () => {
    assert.equal((await call("GET", "/foods/barcode/0000000000000", { token })).status, 404);
    assert.equal((await call("GET", "/foods/barcode/12ab", { token })).status, 400);
    assert.equal((await call("GET", `/foods/barcode/${NUTELLA.code}`)).status, 401);
  });

  it("logs a scanned product to the diary", async () => {
    const meal = await call("POST", "/meals", {
      token,
      body: {
        mealType: "snack",
        title: "Nutella",
        items: [{ name: "Nutella", portion: "15 g", grams: 15, calories: 81, protein: 0.9, carbs: 8.6, fat: 4.6, fiber: 0 }],
        totals: { calories: 81, protein: 0.9, carbs: 8.6, fat: 4.6, fiber: 0, sugar: 8.4, sodiumMg: 6 },
        source: "barcode"
      }
    });
    assert.equal(meal.status, 201, JSON.stringify(meal.body));
    assert.equal(meal.body.meal.source, "barcode");
  });
});

describe("push notifications", () => {
  let ana: { token: string; id: string };
  let ben: { token: string; id: string };
  const ANA_DEVICE = "ExponentPushToken[ana-device-0001]";
  const BEN_DEVICE = "ExponentPushToken[ben-device-0001]";

  before(async () => {
    ana = await signup("ana");
    ben = await signup("ben");
    await call("POST", "/friends/requests", { token: ana.token, body: { username: "ben" } });
    const reqs = await call("GET", "/friends/requests", { token: ben.token });
    await call("POST", `/friends/requests/${reqs.body.incoming[0].id}/accept`, { token: ben.token });
    await notifier.idle();
    sender.sent.length = 0;
  });

  it("registers device tokens and the user's time zone", async () => {
    assert.equal((await call("POST", "/me/push-tokens", { token: ana.token, body: { token: "not-a-token", platform: "ios" } })).status, 400);
    const ok = await call("POST", "/me/push-tokens", { token: ana.token, body: { token: ANA_DEVICE, platform: "ios", timezone: "Asia/Kolkata" } });
    assert.equal(ok.status, 201);
    await call("POST", "/me/push-tokens", { token: ben.token, body: { token: BEN_DEVICE, platform: "android" } });

    const me = await call("GET", "/me", { token: ben.token, headers: { "x-timezone": "Europe/Berlin" } });
    assert.equal(me.body.user.timezone, "Europe/Berlin");
    const bad = await call("GET", "/me", { token: ben.token, headers: { "x-timezone": "Mars/Olympus" } });
    assert.equal(bad.body.user.timezone, "Europe/Berlin");
    assert.deepEqual(me.body.user.notifications, { social: true, nudges: true, streaks: true, reminders: true });
  });

  it("pushes reactions and comments to the author's devices with deep-link data", async () => {
    const snap = await call("POST", "/snaps", { token: ana.token, body: { kind: "moment", caption: "hi", toFeed: true } });
    await call("PUT", `/snaps/${snap.body.snap.id}/reaction`, { token: ben.token, body: { emoji: "🔥" } });
    await notifier.idle();
    assert.equal(sender.sent.length, 1);
    const msg = sender.sent[0];
    assert.equal(msg.to, ANA_DEVICE);
    assert.match(msg.body, /BEN reacted to your post/);
    assert.equal(msg.data?.type, "reaction");
    assert.equal(msg.data?.snapId, snap.body.snap.id);
    assert.equal(msg.data?.username, "ben");
    assert.equal(msg.badge, 2, "unread count: friend accepted + this reaction");
  });

  it("respects notification preferences", async () => {
    sender.sent.length = 0;
    const off = await call("PATCH", "/me", { token: ana.token, body: { notifications: { social: false } } });
    assert.equal(off.body.user.notifications.social, false);
    const snap = await call("POST", "/snaps", { token: ana.token, body: { kind: "moment", caption: "again", toFeed: true } });
    await call("POST", `/snaps/${snap.body.snap.id}/comments`, { token: ben.token, body: { text: "nice" } });
    await notifier.idle();
    assert.equal(sender.sent.length, 0, "social pushes are off");

    await call("POST", `/friends/${ana.id}/nudge`, { token: ben.token });
    await notifier.idle();
    assert.equal(sender.sent.length, 1, "nudges are a separate category");
    assert.equal(sender.sent[0].title, "Streak reminder");
    await call("PATCH", "/me", { token: ana.token, body: { notifications: { social: true } } });
  });

  it("drops tokens Expo reports as unregistered", async () => {
    sender.sent.length = 0;
    sender.failTokens.add(BEN_DEVICE);
    const snap = await call("POST", "/snaps", { token: ben.token, body: { kind: "moment", caption: "x", toFeed: true } });
    await call("PUT", `/snaps/${snap.body.snap.id}/reaction`, { token: ana.token, body: { emoji: "💪" } });
    await notifier.idle();
    assert.equal(sender.sent.length, 1);
    assert.equal(await db.one("SELECT 1 FROM push_tokens WHERE token = ?", BEN_DEVICE), undefined);
    sender.failTokens.clear();
  });

  it("sends one evening reminder when a streak is about to break", async () => {
    // Ana (Asia/Kolkata) logged yesterday but not today; Ben snapped "today" in the earlier tests.
    await db.run("DELETE FROM snaps WHERE user_id = ?", ana.id);
    await db.run("DELETE FROM meals WHERE user_id = ?", ana.id);
    await db.run(
      "INSERT INTO meals (id, user_id, day, meal_type, title, calories, protein, carbs, fat, source, created_at) VALUES ('m1', ?, '2026-11-26', 'lunch', 'Dal', 300, 10, 40, 8, 'manual', ?)",
      ana.id, new Date().toISOString()
    );
    sender.sent.length = 0;

    const morning = new Date("2026-11-27T04:30:00Z"); // 10:00 in Kolkata
    assert.equal(localPartsIn("Asia/Kolkata", morning).hour, 10);
    assert.equal(await runStreakReminders(db, notifier, { now: morning }), 0);

    const evening = new Date("2026-11-27T15:00:00Z"); // 20:30 in Kolkata
    assert.equal(await runStreakReminders(db, notifier, { now: evening }), 1);
    await notifier.idle();
    assert.equal(sender.sent.length, 1);
    assert.equal(sender.sent[0].to, ANA_DEVICE);
    assert.match(sender.sent[0].body, /1-day streak ends at midnight/);
    assert.equal(sender.sent[0].data?.type, "streak");

    assert.equal(await runStreakReminders(db, notifier, { now: new Date("2026-11-27T16:00:00Z") }), 0, "only once per day");
  });

  it("talks to the Expo push API in batches of 100", async () => {
    const bodies: unknown[][] = [];
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      const batch = JSON.parse(String(init.body)) as unknown[];
      bodies.push(batch);
      return new Response(JSON.stringify({ data: batch.map(() => ({ status: "ok", id: "t" })) }), { status: 200 });
    }) as unknown as typeof fetch;
    const expo = new ExpoPushSender({ fetchImpl: fakeFetch });
    const msgs = Array.from({ length: 150 }, (_, i) => ({ to: `ExponentPushToken[x${i}xxxxxxxxxx]`, title: "t", body: "b" }));
    const tickets = await expo.send(msgs);
    assert.deepEqual(bodies.map((b) => b.length), [100, 50]);
    assert.equal(tickets.length, 150);
  });
});
