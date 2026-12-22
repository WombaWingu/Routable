// The recommender's maths against numbers worked by hand, every constraint at its edge, the odd inputs, and the fast
// search against trying every order. The two places, the preferences and the minutes are the founder's own sample.
import assert from "node:assert/strict";
import test from "node:test";
import {
  bestCombo, calculateCompatibilityScore, calculatedAdjustedScore, calculateItineraryResources, calculateItineraryScore, calculateScore,
  calculateSimilarity, calculateWalkingError, calculateWeightSimilarity, DEFAULTS, filterPlaces, generateItineraries, isValidItinerary,
  rankPlaces, recommendItineraries, selectDiverseItineraries,
} from "./itinerary.mjs";

const { preferences, constraints, compatibility } = DEFAULTS;
const garden = { id: 1, name: "Boston Public Garden", category: "park", architecture: 0.3, nature: 1, food: 0.1, culture: 0.5, cost: 0, distance: 0.8, visitTime: 30, isOpen: true };
const northEnd = { id: 2, name: "North End", category: "neighborhood", architecture: 0.9, nature: 0.2, food: 1, culture: 0.8, cost: 30, distance: 1.5, visitTime: 45, isOpen: true };
const minutes = [[0, 15, 20], [15, 0, 10], [20, 10, 0]];
const walkingTime = (a, b) => minutes[a.id]?.[b.id];
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? "value"}: ${actual}, expected ${expected}`);
const allowing = extra => ({ ...constraints, ...extra });

test("the defaults are the founder's numbers", () => {
  assert.deepEqual(preferences, { architecture: 0.8, nature: 0.3, food: 0.9, culture: 0.5 });
  assert.deepEqual(constraints, { maxBudget: 20, maxDistance: 2, maxTime: 120, maxWalkingTime: 60, minStops: 2, maxStops: 5 });
  assert.deepEqual([DEFAULTS.lambda, DEFAULTS.mu, DEFAULTS.gamma, DEFAULTS.alpha, DEFAULTS.limit], [0.3, 0.2, 0.5, 0.7, 3]);
  const six = ["restaurant", "cafe", "museum", "park", "theater", "neighborhood"];
  assert.deepEqual(Object.keys(compatibility), six);
  for (const from of six) assert.deepEqual(Object.keys(compatibility[from]), six, from);
});

// ---------- the scoring, by hand ----------

test("a place's score is its attributes weighted by the preferences", () => {
  near(calculateScore(garden, preferences), 0.88 / 2.5, "garden"); // .24 + .30 + .09 + .25
  near(calculateScore(northEnd, preferences), 2.08 / 2.5, "North End"); // .72 + .06 + .90 + .40
});

test("compatibility depends on the order: park then restaurant isn't restaurant then park", () => {
  assert.equal(calculateCompatibilityScore({ category: "park" }, { category: "restaurant" }, compatibility), 0.9);
  assert.equal(calculateCompatibilityScore({ category: "restaurant" }, { category: "park" }, compatibility), 0.8);
});

test("the walking penalty is mu times the share of the walking limit a leg uses", () => {
  near(calculateWalkingError(garden, northEnd, walkingTime, constraints, 0.2), 0.2 * 10 / 60);
  near(calculateWalkingError(garden, northEnd, walkingTime, constraints), 0.2 * 10 / 60, "default mu");
});

test("a walk's score sums its stops, adds lambda times each pairing and takes off each leg's walking", () => {
  const score = stops => calculateItineraryScore(stops, preferences, compatibility, walkingTime, constraints);
  near(score([garden, northEnd]), 0.352 + 0.832 + 0.3 * 0.7 - 0.2 * 10 / 60, "garden first");
  near(score([northEnd, garden]), 0.352 + 0.832 + 0.3 * 0.9 - 0.2 * 10 / 60, "North End first");
  near(score([garden]), 0.352, "one stop: no pairing, no walking");
  near(calculateItineraryScore([garden, northEnd], preferences, compatibility, walkingTime, constraints, 1, 0), 0.352 + 0.832 + 0.7, "lambda and mu are parameters");
});

test("utility adds up over the stops, so one more stop raises the score", () => {
  const third = { ...garden, id: 0, category: "cafe" };
  const score = stops => calculateItineraryScore(stops, preferences, compatibility, walkingTime, constraints);
  near(score([garden, northEnd, third]), 0.352 * 2 + 0.832 + 0.3 * (0.7 + 0.7) - 0.2 * (10 + 20) / 60);
  assert.ok(score([garden, northEnd, third]) > score([garden, northEnd]));
});

test("a walk's cost and minutes", () => {
  assert.deepEqual(calculateItineraryResources([garden, northEnd], walkingTime),
    { totalCost: 30, totalVisitingTime: 75, totalWalkingTime: 10, totalTime: 85 });
});

test("the walk to the first stop counts like any other leg, and only for the stop that comes first", () => {
  const a = { ...garden, fromStart: 12 }, b = { ...northEnd, fromStart: 25 };
  const score = stops => calculateItineraryScore(stops, preferences, compatibility, walkingTime, constraints);
  near(score([a, b]), 0.352 + 0.832 + 0.3 * 0.7 - 0.2 * (12 + 10) / 60, "garden first, 12 minutes off");
  near(score([b, a]), 0.352 + 0.832 + 0.3 * 0.9 - 0.2 * (25 + 10) / 60, "North End first, 25 minutes off");
  assert.deepEqual(calculateItineraryResources([a, b], walkingTime), { totalCost: 30, totalVisitingTime: 75, totalWalkingTime: 22, totalTime: 97 });
});

test("ranking names each place, best first", () => {
  assert.deepEqual(rankPlaces([garden, northEnd], preferences).map(item => item.name), ["North End", "Boston Public Garden"]);
  near(rankPlaces([garden], preferences)[0].score, 0.352);
});

// ---------- each constraint, at its edge ----------

test("filtering drops a place over the budget, too far away or shut, and keeps one right at the limit", () => {
  const ids = (places, limits = constraints) => filterPlaces(places, limits).map(place => place.id);
  assert.deepEqual(ids([garden, northEnd]), [1], "North End costs 30 against 20");
  assert.deepEqual(ids([northEnd], allowing({ maxBudget: 30 })), [2]);
  assert.deepEqual(ids([garden], allowing({ maxDistance: 0.8 })), [1]);
  assert.deepEqual(ids([garden], allowing({ maxDistance: 0.79 })), []);
  assert.deepEqual(ids([{ ...garden, isOpen: false }]), []);
});

test("a place with no cost, distance, visit time or opening status is left out, never let through as a blank", () => {
  for (const key of ["cost", "distance", "visitTime", "isOpen"]) for (const blank of [undefined, null, NaN]) {
    assert.deepEqual(filterPlaces([{ ...garden, [key]: blank }], constraints), [], `${key} ${blank}`); // a database's null would count as free: null <= 20
  }
});

test("a walk is valid up to and including each limit", () => {
  const valid = (extra, stops = [garden, northEnd]) => isValidItinerary(stops, allowing(extra), walkingTime);
  const roomy = { maxBudget: 30 };
  assert.equal(valid({}), false, "30 is over the sample budget of 20");
  assert.equal(valid(roomy), true);
  assert.equal(valid({ ...roomy, maxTime: 85 }), true);
  assert.equal(valid({ ...roomy, maxTime: 84 }), false);
  assert.equal(valid({ ...roomy, maxWalkingTime: 10 }), true);
  assert.equal(valid({ ...roomy, maxWalkingTime: 9 }), false);
  assert.equal(valid(roomy, [garden, garden]), false, "the same place twice");
  assert.equal(valid(roomy, []), false, "no stops");
  assert.equal(valid(roomy, [garden, { ...northEnd, id: 99 }]), false, "a leg nobody timed can't be checked, so it doesn't pass");
});

test("the walk to the first stop uses up the time and the walking limit", () => {
  const valid = (extra, fromStart = 12) => isValidItinerary([{ ...garden, fromStart }, northEnd], allowing({ maxBudget: 30, ...extra }), walkingTime);
  assert.equal(valid({ maxTime: 97 }), true);
  assert.equal(valid({ maxTime: 96 }), false);
  assert.equal(valid({ maxWalkingTime: 22 }), true);
  assert.equal(valid({ maxWalkingTime: 21 }), false);
  assert.equal(valid({}, NaN), false, "a walk there nobody could time doesn't pass");
});

test("a pair is checked against the time limit itself (the pasted parenthesis never did)", () => {
  assert.equal(bestCombo(garden, northEnd, allowing({ maxBudget: 30 }), walkingTime), true);
  assert.equal(bestCombo(garden, northEnd, allowing({ maxBudget: 30, maxTime: 84 }), walkingTime), false);
  assert.equal(bestCombo(garden, garden, constraints, walkingTime), false);
});

test("trying every order keeps to the fewest and most stops", () => {
  const places = [0, 1, 2].map(id => ({ ...garden, id, visitTime: 1 }));
  const sizes = (minStops, maxStops) => generateItineraries(places, preferences, allowing({ minStops, maxStops }), walkingTime, compatibility).map(item => item.stops.length);
  assert.deepEqual(sizes(2, 2), Array(6).fill(2));
  assert.equal(sizes(2, 3).length, 6 + 6);
  assert.equal(sizes(1, 1).length, 3);
  assert.equal(sizes(0, 1).length, 3, "a walk with no stops is never one of them");
  assert.deepEqual(sizes(3, 2), []);
});

test("each result carries its stops, score and totals", () => {
  const [first] = generateItineraries([garden, northEnd], preferences, allowing({ maxBudget: 30 }), walkingTime, compatibility);
  assert.deepEqual(first.stops, [{ id: 1, name: "Boston Public Garden", category: "park" }, { id: 2, name: "North End", category: "neighborhood" }]);
  near(first.score, 0.352 + 0.832 + 0.21 - 0.2 / 6);
  assert.deepEqual([first.totalCost, first.totalVisitingTime, first.totalWalkingTime, first.totalTime], [30, 75, 10, 85]);
});

// ---------- diversity ----------

const walk = (score, ...stops) => ({ score, stops: stops.map(([id, category]) => ({ id, name: id, category })) });

test("similarity is the share of places, or kinds, two walks have in common", () => {
  const a = walk(1, ["a", "park"], ["b", "cafe"]), b = walk(1, ["a", "park"], ["c", "park"]);
  near(calculateSimilarity(a, b, "id"), 1 / 3);
  near(calculateSimilarity(a, b, "category"), 1 / 2);
  near(calculateWeightSimilarity(a, b, 0.7), 0.7 / 3 + 0.3 / 2);
  assert.equal(calculateSimilarity(walk(1), walk(1), "id"), 0, "two empty walks share nothing, and nothing is divided by zero");
});

test("two walks whose kinds nobody knows aren't called alike for it", () => {
  assert.equal(calculateSimilarity(walk(1, ["a", null]), walk(1, ["b", null]), "category"), 0);
  assert.equal(calculateSimilarity(walk(1, ["a"]), walk(1, ["b"]), "category"), 0);
});

test("the adjusted score takes off gamma times the closest match among the walks already picked", () => {
  const picked = [walk(2, ["a", "park"], ["b", "cafe"]), walk(2, ["x", "museum"], ["y", "theater"])];
  const next = walk(1.6, ["a", "park"], ["c", "museum"]);
  assert.equal(calculatedAdjustedScore(next, []), 1.6);
  near(calculatedAdjustedScore(next, picked), 1.6 - 0.5 / 3, "a third alike to the first, less to the second");
});

test("the picks: the best walk, then the best that's different; the same stops in another order never count twice", () => {
  const best = walk(2, ["a", "park"], ["b", "cafe"]), reversed = walk(1.9, ["b", "cafe"], ["a", "park"]);
  const alike = walk(1.6, ["a", "park"], ["c", "museum"]), different = walk(1.5, ["d", "museum"], ["e", "theater"]);
  assert.deepEqual(selectDiverseItineraries([reversed, alike, different, best]), [best, different, alike], "1.5 beats 1.6 less a sixth");
  assert.deepEqual(selectDiverseItineraries([reversed, alike, different, best], 3, 0), [best, alike, different], "gamma 0: score alone");
  assert.deepEqual(selectDiverseItineraries([best, alike], 1), [best]);
  assert.deepEqual(selectDiverseItineraries([]), []);
});

// ---------- odd inputs ----------

test("a kind the table doesn't know is neutral, not an error", () => {
  assert.equal(calculateCompatibilityScore({ category: "bookshop" }, { category: "park" }, compatibility), 0);
  assert.equal(calculateCompatibilityScore({ category: "park" }, { category: null }, compatibility), 0);
});

test("a missing attribute counts as 0 and still weighs in: gaps never lift a place above one that's filled in", () => {
  const { nature, ...gap } = garden;
  near(calculateScore(gap, preferences), (0.88 - 0.3) / 2.5);
  near(calculateScore({ ...garden, nature: null }, preferences), (0.88 - 0.3) / 2.5);
  near(calculateScore({}, preferences), 0);
});

test("no preferences at all: every place scores 0, and pairing and walking decide", () => {
  const none = { architecture: 0, nature: 0, food: 0, culture: 0 };
  assert.equal(calculateScore(garden, none), 0);
  assert.equal(calculateScore(garden, {}), 0);
  near(calculateItineraryScore([garden, northEnd], none, compatibility, walkingTime, constraints), 0.21 - 0.2 / 6);
});

test("a walking limit of 0 allows only stops at the same spot, and scores them", () => {
  const still = allowing({ maxWalkingTime: 0 }), here = () => 0;
  assert.equal(isValidItinerary([garden, { ...garden, id: 3 }], still, here), true);
  assert.equal(calculateWalkingError(garden, { ...garden, id: 3 }, here, still), 0);
});

test("the founder's sample: nothing fits, because North End costs 30 against 20; with 30 to spend, both orders do", () => {
  assert.deepEqual(recommendItineraries([garden, northEnd], walkingTime).itineraries, []);
  const { itineraries } = recommendItineraries([garden, northEnd], walkingTime, { constraints: { maxBudget: 30 } });
  assert.deepEqual(itineraries.map(item => item.stops.map(stop => stop.id)), [[2, 1]], "North End first pairs better; the other order is the same walk");
});

test("nothing in, nothing out", () => {
  assert.deepEqual(recommendItineraries([], walkingTime), { itineraries: [], exact: true });
  assert.deepEqual(recommendItineraries([garden], walkingTime).itineraries, [], "one place can't make two stops");
});

test("a gamma or alpha that would break the search's bound is refused, not quietly wrong", () => {
  for (const bad of [{ gamma: -0.1 }, { alpha: 1.1 }, { alpha: -0.1 }, { gamma: NaN }]) assert.throws(() => recommendItineraries([garden], walkingTime, bad), RangeError);
});

// ---------- the fast search against trying every order ----------

const random = seed => () => { // mulberry32: the same towns on every run
  seed = seed + 0x6d2b79f5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const KINDS = [...Object.keys(compatibility), "bookshop", null];

/** A made-up town: places on a 30-minute square. alike: every place of a kind scores the same, so ties are everywhere. */
function town(rand, count, alike) {
  const kinds = new Map(KINDS.map(kind => [kind, [rand(), rand(), rand(), rand()]]));
  const places = Array.from({ length: count }, (_, index) => {
    const category = KINDS[Math.floor(rand() * KINDS.length)];
    const [architecture, nature, food, culture] = alike ? kinds.get(category) : [rand(), rand(), rand(), rand()];
    return { id: `p${index}`, name: `Place ${index}`, category, architecture, nature, food, culture: rand() < 0.1 ? undefined : culture,
      cost: Math.floor(rand() * 12), distance: rand() * 2.4, visitTime: 5 + Math.floor(rand() * 40), isOpen: rand() < 0.9, at: [rand() * 30, rand() * 30],
      fromStart: rand() < 0.2 ? undefined : Math.floor(rand() * 30) };
  });
  return { places, walkingTime: (a, b) => Math.max(1, Math.ceil(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]))) };
}
const everyOrder = (places, walkingTime, o) => selectDiverseItineraries(
  generateItineraries(filterPlaces(places, o.constraints), o.preferences, o.constraints, walkingTime, o.compatibility, o.lambda, o.mu), o.limit, o.gamma, o.alpha);

for (const alike of [false, true]) {
  test(`the fast search picks the very walks that trying every order picks (${alike ? "ties everywhere" : "every place different"}, 300 towns)`, () => {
    const rand = random(alike ? 2 : 1);
    let compared = 0;
    for (let i = 0; i < 300; i++) {
      const { places, walkingTime } = town(rand, 2 + Math.floor(rand() * 6), alike);
      const options = { ...DEFAULTS, lambda: rand(), mu: rand(), gamma: rand() * 1.5, alpha: rand(), limit: 1 + Math.floor(rand() * 4),
        constraints: { maxBudget: rand() < 0.1 ? Infinity : Math.floor(rand() * 40), maxDistance: 2, maxTime: rand() < 0.1 ? Infinity : 40 + Math.floor(rand() * 160), maxWalkingTime: 10 + Math.floor(rand() * 60),
          minStops: 1 + Math.floor(rand() * 3), maxStops: 2 + Math.floor(rand() * 4) } };
      const slow = everyOrder(places, walkingTime, options), fast = recommendItineraries(places, walkingTime, options);
      assert.equal(fast.exact, true);
      assert.deepEqual(fast.itineraries, slow, `town ${i}`);
      compared += slow.length;
    }
    assert.ok(compared > 300, `the towns really have walks to compare (${compared})`);
  });
}

test("out of steps, the search still gives valid walks and says they may not be the best", () => {
  const { places, walkingTime } = town(random(3), 40, false);
  const limits = { ...constraints, maxBudget: 60, maxTime: 240 };
  const { itineraries, exact } = recommendItineraries(places, walkingTime, { constraints: limits, maxSteps: 50 });
  assert.equal(exact, false);
  assert.ok(itineraries.length > 0);
  const byId = new Map(places.map(place => [place.id, place]));
  for (const item of itineraries) assert.ok(isValidItinerary(item.stops.map(stop => byId.get(stop.id)), limits, walkingTime));
});
