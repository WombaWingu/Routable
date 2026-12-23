// What someone likes and what today is for, turned into weights and limits: silence stays silence, and today stays today.
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULTS } from "./itinerary.mjs";
import { cleanPreferences, emphasise, hasPreferences, INTERESTS, likesLine, likesSay, outingFor, stopsIn } from "./outing.mjs";

const shares = weights => { const sum = Object.values(weights).reduce((a, b) => a + b, 0); return Object.fromEntries(Object.entries(weights).map(([key, value]) => [key, value / sum])); };

test("nobody said anything: the founder's numbers, untouched", () => {
  const { preferences, constraints, stay } = outingFor(undefined);
  assert.deepEqual(preferences, DEFAULTS.preferences);
  assert.deepEqual([constraints.maxTime, constraints.maxBudget, constraints.maxWalkingTime, constraints.maxDistance, stay], [120, 20, 60, 2, 1]);
});

test("not picking something is silence, not a no: it keeps a quarter of its weight and its place in the order", () => {
  const { preferences } = outingFor({ likes: ["history"] });
  assert.equal(preferences.history, 1);
  for (const key of Object.keys(DEFAULTS.preferences)) assert.equal(preferences[key], DEFAULTS.preferences[key] / 4, key);
  assert.ok(preferences.food > preferences.architecture && preferences.architecture > preferences.culture && preferences.culture > preferences.nature);
});

test("liking everything changes little; liking one thing changes that thing's share, and no other gains on another", () => {
  assert.equal(new Set(Object.values(outingFor({ likes: INTERESTS.map(item => item.key) }).preferences)).size, 1);
  const before = shares(DEFAULTS.preferences), after = shares(outingFor({ likes: ["nature"] }).preferences);
  assert.ok(after.nature > 2 * before.nature);
  assert.ok(Math.abs(after.food / after.culture - before.food / before.culture) < 1e-9);
});

test("today's mood outweighs what you like in general, and saves nothing", () => {
  const saved = Object.freeze({ likes: Object.freeze(["history"]), walking: "usual", pace: "usual" });
  const { preferences } = outingFor(saved, { mood: "food" });
  assert.deepEqual([preferences.food, preferences.history], [1, 0.25]);
  assert.deepEqual(saved, { likes: ["history"], walking: "usual", pace: "usual" });
  assert.equal(outingFor(saved).preferences.history, 1, "tomorrow it's as if today never happened");
});

test("who's coming leans the weights, never past what someone says they like", () => {
  const friends = outingFor(undefined, { company: "friends" }).preferences;
  assert.deepEqual([friends.food, friends.lively, friends.architecture], [0.9, 0.9, 0.8]);
  const said = outingFor({ likes: ["architecture"] }, { company: "friends" }).preferences;
  assert.ok(said.architecture > said.food && said.architecture > said.lively);
  assert.deepEqual(outingFor(undefined, { company: "someone new" }).preferences, DEFAULTS.preferences);
});

test("time, money and walking are limits, and it's known which ones you set", () => {
  const { constraints, asked } = outingFor({ walking: "short" }, { minutes: 180, budget: 0 });
  assert.deepEqual([constraints.maxTime, constraints.maxBudget, constraints.maxWalkingTime, constraints.maxLeg], [180, 0, 30, 12]);
  assert.deepEqual(asked, { maxTime: true, maxBudget: true, maxWalkingTime: true });
  assert.deepEqual(outingFor(undefined).asked, { maxTime: false, maxBudget: false, maxWalkingTime: false });
  for (const minutes of [NaN, -5, "120", 0]) assert.equal(outingFor(undefined, { minutes }).constraints.maxTime, 120, String(minutes));
});

test("a stop for about every 45 minutes, more when you're quick and fewer when you linger", () => {
  assert.deepEqual([60, 120, 180, 240, 600].map(minutes => stopsIn(minutes)), [2, 3, 4, 5, 5]);
  assert.deepEqual([stopsIn(180, 1.25), stopsIn(180, 0.75)], [3, 5]);
});

test("what's saved is read safely: an old or broken shape is no preference, never an error", () => {
  const none = { likes: [], walking: "usual", pace: "usual" };
  for (const bad of [undefined, null, "food", 7, [], { likes: "food" }, { likes: [1, "nonsense", null], walking: "miles", pace: {} }, { walking: "constructor" }]) {
    assert.deepEqual(cleanPreferences(bad), none, JSON.stringify(bad));
    assert.equal(hasPreferences(bad), false);
  }
  assert.deepEqual(cleanPreferences({ likes: ["food", "food", "x"], pace: "slow" }), { likes: ["food"], walking: "usual", pace: "slow" });
  assert.equal(hasPreferences({ pace: "slow" }), true);
  assert.equal(emphasise(DEFAULTS.preferences, []), DEFAULTS.preferences);
});

test("longer walks just this once: today only, and what's saved doesn't change", () => {
  const saved = Object.freeze({ likes: [], walking: "short", pace: "usual" });
  assert.equal(outingFor(saved, { walking: "long" }).constraints.maxWalkingTime, 90);
  assert.equal(outingFor(saved).constraints.maxWalkingTime, 30);
});

test("what you like, in a few words", () => {
  assert.equal(likesLine(undefined), null);
  assert.equal(likesLine({ likes: ["nature", "history"], walking: "short" }), "History, nature · short walks");
  assert.equal(likesLine({ pace: "slow" }), "Slow stops");
});

test("interests in a sentence, without a run of ands", () => {
  assert.deepEqual([[], ["history"], ["nature", "history"], ["food", "shopping"], ["culture", "lively"], ["food", "history", "nature", "lively"], INTERESTS.map(item => item.key)].map(likesSay),
    ["", "history", "history and nature", "food, shops and markets", "art and culture, lively places", "food, history, nature and lively places", "food, history, nature and 5 more"]);
});
