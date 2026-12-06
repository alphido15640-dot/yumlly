import assert from "node:assert/strict";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import { Db } from "../src/db.js";
import { computePlan } from "../src/nutrition.js";
import { streakFromDays } from "../src/streaks.js";

process.env.AI_PROVIDER = "demo";

const TODAY = "2026-11-27";
const uploadsDir = fs.mkdtempSync(path.join(process.env.TEMP || os.tmpdir(), "yumlly-test-"));
const db = new Db(":memory:");
const app = createApp({ db, jwtSecret: "test-secret" });
let base = "";
let server: ReturnType<typeof app.listen>;

// 1x1 transparent PNG
const PNG_1PX = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

type Json = Record<string, any>;
async function call(method: string, url: string, opts: { token?: string; body?: unknown; day?: string; time?: string } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      "content-type": "application/json",
      "x-local-datetime": `${opts.day ?? TODAY}T${opts.time ?? "12:30"}`,
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {})
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : {}) as Json };
}

const profile = {
  sex: "female",
  birthYear: 1996,
  heightCm: 165,
  weightKg: 70,
  goalWeightKg: 62,
  activityLevel: "moderate",
  goal: "lose",
  diet: "vegetarian",
  weeklyRateKg: 0.5,
  streakGoal: 30
};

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

describe("pure logic", () => {
  it("computes a sensible Mifflin-St Jeor plan", () => {
    const plan = computePlan({ sex: "female", age: 30, heightCm: 165, weightKg: 70, goalWeightKg: 62, activityLevel: "moderate", goal: "lose", weeklyRateKg: 0.5 }, TODAY);
    assert.equal(plan.bmr, 1420); // 700 + 1031.25 - 150 - 161
    assert.ok(plan.calorieGoal >= 1200 && plan.calorieGoal < plan.tdee, `goal ${plan.calorieGoal} vs tdee ${plan.tdee}`);
    assert.equal(plan.weeksToGoal, 16);
    assert.ok(plan.proteinGoal >= 100);
  });

  it("counts streaks the way people expect", () => {
    const s = streakFromDays(["2026-11-24", "2026-11-25", "2026-11-26"], TODAY);
    assert.deepEqual(s, { current: 3, longest: 3, activeToday: false, atRisk: true });
    const s2 = streakFromDays(["2026-11-20", "2026-11-21", "2026-11-26", "2026-11-27"], TODAY);
    assert.equal(s2.current, 2);
    assert.equal(s2.longest, 2);
    assert.equal(s2.activeToday, true);
    assert.equal(streakFromDays(["2026-11-20"], TODAY).current, 0);
  });
});

describe("api flow", () => {
  let ana: string;
  let ben: string;
  let cat: string;
  let anaId: string;
  let benId: string;
  let anaSnapId: string;

  it("is healthy and computes onboarding plans without an account", async () => {
    assert.equal((await call("GET", "/health")).body.aiProvider, "demo");
    assert.deepEqual((await call("GET", "/health/db")).body, { ok: true, database: true });
    const plan = await call("POST", "/plan", { body: profile });
    assert.equal(plan.status, 200);
    assert.ok(plan.body.plan.calorieGoal > 1200);
  });

  it("signs people up and logs them in", async () => {
    const a = await call("POST", "/auth/signup", { body: { email: "ana@test.dev", password: "password123", username: "Ana_Test", displayName: "Ana", profile } });
    assert.equal(a.status, 201, JSON.stringify(a.body));
    assert.equal(a.body.user.username, "ana_test");
    assert.equal(a.body.user.onboarded, true);
    ana = a.body.token;
    anaId = a.body.user.id;

    const dupe = await call("POST", "/auth/signup", { body: { email: "ANA@test.dev", password: "password123", username: "other", displayName: "x" } });
    assert.equal(dupe.status, 409);

    const b = await call("POST", "/auth/signup", { body: { email: "ben@test.dev", password: "password123", username: "ben", displayName: "Ben" } });
    ben = b.body.token;
    benId = b.body.user.id;
    cat = (await call("POST", "/auth/signup", { body: { email: "cat@test.dev", password: "password123", username: "cat", displayName: "Cat" } })).body.token;

    assert.equal((await call("POST", "/auth/login", { body: { login: "ana_test", password: "nope-nope" } })).status, 401);
    const login = await call("POST", "/auth/login", { body: { login: "ANA@test.dev", password: "password123" } });
    assert.equal(login.status, 200);
    assert.equal((await call("GET", "/me")).status, 401);
    assert.equal((await call("GET", "/me", { token: login.body.token })).body.user.goals.calories, a.body.user.goals.calories);
  });

  it("analyzes a described meal with the demo AI and logs it", async () => {
    const res = await call("POST", "/ai/analyze", { token: ana, body: { note: "2 eggs and a banana" }, time: "08:10" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const { analysis } = res.body;
    assert.equal(analysis.isFood, true);
    assert.equal(analysis.mealTypeGuess, "breakfast");
    assert.deepEqual(analysis.items.map((i: Json) => i.name).sort(), ["Banana", "Boiled egg"]);
    assert.equal(analysis.totals.calories, 78 * 2 + 105);
    assert.ok(analysis.insights.length >= 1);

    const meal = await call("POST", "/meals", {
      token: ana,
      body: { mealType: "breakfast", title: analysis.title, items: analysis.items, totals: analysis.totals, healthScore: analysis.healthScore, analysis, source: "ai" }
    });
    assert.equal(meal.status, 201, JSON.stringify(meal.body));

    const half = await call("PATCH", `/meals/${meal.body.meal.id}`, { token: ana, body: { portionFactor: 0.5 } });
    assert.equal(half.body.meal.totals.calories, Math.round(261 / 2));
    const restored = await call("PATCH", `/meals/${meal.body.meal.id}`, { token: ana, body: { totals: analysis.totals } });
    assert.equal(restored.body.meal.totals.calories, 261);
  });

  it("analyzes a photo, stores it and serves it back", async () => {
    const res = await call("POST", "/ai/analyze", { token: ana, body: { image: `data:image/png;base64,${PNG_1PX}`, mealType: "lunch" } });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.match(res.body.imageUrl, /^\/uploads\/.+\.png$/);
    const img = await fetch(base + res.body.imageUrl);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get("content-type"), "image/png");

    const bad = await call("POST", "/ai/analyze", { token: ana, body: { image: Buffer.from("<svg>not an image</svg>").toString("base64") } });
    assert.equal(bad.status, 400);
  });

  it("tracks water, activity and the daily diary", async () => {
    await call("POST", "/water", { token: ana, body: { deltaMl: 250 } });
    await call("POST", "/water", { token: ana, body: { deltaMl: 250 } });
    const water = await call("POST", "/water", { token: ana, body: { deltaMl: -100 } });
    assert.equal(water.body.waterMl, 400);

    const act = await call("POST", "/activities", { token: ana, body: { kind: "walk", minutes: 30 } });
    assert.equal(act.status, 201);
    assert.ok(act.body.activity.calories > 50);

    const diary = await call("GET", `/diary/${TODAY}`, { token: ana });
    assert.equal(diary.status, 200);
    assert.equal(diary.body.meals.length, 1);
    assert.equal(diary.body.totals.calories, 261);
    assert.equal(diary.body.waterMl, 400);
    assert.equal(diary.body.remaining, diary.body.goals.calories - 261 + act.body.activity.calories);
    assert.equal(diary.body.streak.current, 1);
  });

  it("handles friend requests", async () => {
    const search = await call("GET", "/users/search?q=be", { token: ana });
    assert.equal(search.body.users[0].username, "ben");
    assert.equal(search.body.users[0].relation, "none");

    const req = await call("POST", "/friends/requests", { token: ana, body: { username: "@BEN" } });
    assert.equal(req.status, 201);
    assert.equal((await call("POST", "/friends/requests", { token: ana, body: { username: "ben" } })).status, 409);

    const incoming = await call("GET", "/friends/requests", { token: ben });
    assert.equal(incoming.body.incoming.length, 1);
    const accept = await call("POST", `/friends/requests/${incoming.body.incoming[0].id}/accept`, { token: ben });
    assert.equal(accept.status, 200);

    const friends = await call("GET", "/friends", { token: ana });
    assert.equal(friends.body.friends.length, 1);
    assert.equal(friends.body.friends[0].duo.current, 0);
  });

  it("shares snaps, builds duo streaks and keeps them private to friends", async () => {
    const meals = (await call("GET", `/diary/${TODAY}`, { token: ana })).body.meals;
    const snap = await call("POST", "/snaps", { token: ana, body: { kind: "meal", mealId: meals[0].id, caption: "Brekkie!", toFeed: true, toStory: true } });
    assert.equal(snap.status, 201, JSON.stringify(snap.body));
    assert.equal(snap.body.snap.stats.calories, 261);
    anaSnapId = snap.body.snap.id;

    // Yesterday and today Ben snapped too -> duo streak of 1 (Ana only snapped today).
    await call("POST", "/snaps", { token: ben, body: { kind: "moment", caption: "Yesterday's run", toFeed: true }, day: "2026-11-26" });
    await call("POST", "/snaps", { token: ben, body: { kind: "workout", caption: "Gym", stats: { minutes: 45 }, toFeed: true } });
    const friends = await call("GET", "/friends", { token: ana });
    assert.equal(friends.body.friends[0].duo.current, 1);
    assert.equal(friends.body.friends[0].duo.activeToday, true);

    const feed = await call("GET", "/feed", { token: ben });
    assert.equal(feed.body.snaps.length, 3);
    assert.ok(feed.body.snaps.some((s: Json) => s.id === anaSnapId));

    const stranger = await call("GET", `/snaps/${anaSnapId}/comments`, { token: cat });
    assert.equal(stranger.status, 404);
    assert.equal((await call("GET", "/feed", { token: cat })).body.snaps.length, 0);
  });

  it("supports reactions, comments, stories, nudges and notifications", async () => {
    const react = await call("PUT", `/snaps/${anaSnapId}/reaction`, { token: ben, body: { emoji: "🔥" } });
    assert.equal(react.body.snap.reactions["🔥"], 1);
    assert.equal(react.body.snap.myReaction, "🔥");
    assert.equal((await call("PUT", `/snaps/${anaSnapId}/reaction`, { token: ben, body: { emoji: "🍕" } })).status, 400);

    const comment = await call("POST", `/snaps/${anaSnapId}/comments`, { token: ben, body: { text: "Looks great" } });
    assert.equal(comment.status, 201);

    const stories = await call("GET", "/stories", { token: ben });
    const anaStory = stories.body.stories.find((s: Json) => s.user.id === anaId);
    assert.equal(anaStory.hasUnseen, true);
    await call("POST", `/snaps/${anaSnapId}/view`, { token: ben });
    const after = await call("GET", "/stories", { token: ben });
    assert.equal(after.body.stories.find((s: Json) => s.user.id === anaId).hasUnseen, false);
    const viewers = await call("GET", `/snaps/${anaSnapId}/viewers`, { token: ana });
    assert.equal(viewers.body.viewers[0].username, "ben");

    assert.equal((await call("POST", `/friends/${benId}/nudge`, { token: ana })).status, 201);
    assert.equal((await call("POST", `/friends/${benId}/nudge`, { token: ana })).status, 429);

    const notes = await call("GET", "/notifications", { token: ana });
    const types = notes.body.notifications.map((n: Json) => n.type).sort();
    assert.deepEqual(types, ["comment", "friend_accepted", "reaction"]);
    assert.equal(notes.body.unread, 3);
  });

  it("ranks friends and summarises the week", async () => {
    const board = await call("GET", "/leaderboard", { token: ana });
    assert.equal(board.body.board.length, 2);
    assert.ok(board.body.board.every((r: Json) => typeof r.points === "number"));

    const week = await call("GET", "/insights/week", { token: ana });
    assert.equal(week.body.days.length, 7);
    assert.equal(week.body.summary.loggedDays, 1);
    assert.ok(week.body.insights.length >= 2);

    const streak = await call("GET", "/streak", { token: ana });
    assert.equal(streak.body.calendar.length, 35);
    assert.equal(streak.body.streak.current, 1);
    assert.equal(streak.body.goal, 30);
  });

  it("lets people delete their account", async () => {
    assert.equal((await call("DELETE", "/me", { token: cat, body: { password: "wrong" } })).status, 401);
    assert.equal((await call("DELETE", "/me", { token: cat, body: { password: "password123" } })).status, 204);
    assert.equal((await call("POST", "/auth/login", { body: { login: "cat", password: "password123" } })).status, 401);
  });
});
