// The recommender's maths against numbers worked by hand, every constraint at its edge, the odd inputs, and the fast
// search against trying every order. The two places, the preferences and the minutes are the founder's own sample.
import assert from "node:assert/strict";
import test from "node:test";
import {
  arrivals, bestCombo, calculateCompatibilityScore, calculatedAdjustedScore, calculateItineraryResources, calculateItineraryScore, calculateScore,
  calculateSimilarity, calculateWalkingError, calculateWeightSimilarity, DEFAULTS, filterPlaces, generateItineraries, isValidItinerary,
  opensFor, rankPlaces, recommendAdditions, recommendItineraries, selectDiverseItineraries,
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

test("at most so many places in common, when asked: a near-copy goes, however well it scores", () => {
  const best = walk(3, ["a", "park"], ["b", "cafe"], ["c", "museum"]), copy = walk(2.9, ["a", "park"], ["b", "cafe"], ["d", "museum"]), other = walk(1, ["a", "park"], ["e", "cafe"], ["f", "museum"]);
  assert.deepEqual(selectDiverseItineraries([best, copy, other], 2), [best, copy], "the penalty alone lets it through");
  assert.deepEqual(selectDiverseItineraries([best, copy, other], 2, 0.5, 0.7, 1), [best, other]);
  assert.deepEqual(selectDiverseItineraries([best, copy], 2, 0.5, 0.7, 1), [best], "one good walk rather than two alike");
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
  generateItineraries(filterPlaces(places, o.constraints), o.preferences, o.constraints, walkingTime, o.compatibility, o.lambda, o.mu, o.anchors), o.limit, o.gamma, o.alpha, o.maxShared);

/** Opening hours for a made-up town: some unknown, some always, some with a gap in the middle of the day. */
const hoursFor = rand => rand() < 0.3 ? null : rand() < 0.2 ? [[-Infinity, Infinity]]
  : [[-60, 20 + Math.floor(rand() * 120)], [90 + Math.floor(rand() * 60), 200 + Math.floor(rand() * 100)]];

test("the same with opening hours, a longest single walk and stops already chosen (800 towns)", () => {
  const rand = random(7);
  let compared = 0, anchored = 0;
  for (let i = 0; i < 800; i++) {
    const made = town(rand, 3 + Math.floor(rand() * 5), i % 2 === 0), places = made.places.map(place => ({ ...place, open: hoursFor(rand) }));
    const anchors = places.slice(0, Math.floor(rand() * 3)).map(({ fromStart, ...place }) => ({ ...place, fromStart: 0 }));
    const options = { ...DEFAULTS, anchors, ...(rand() < 0.5 && { maxShared: Math.floor(rand() * 3) }), lambda: rand(), mu: rand(), gamma: rand() * 1.5, alpha: rand(), limit: 1 + Math.floor(rand() * 4),
      constraints: { maxBudget: Math.floor(rand() * 60), maxDistance: 2, maxTime: 60 + Math.floor(rand() * 200), maxWalkingTime: 20 + Math.floor(rand() * 60),
        minStops: 1 + Math.floor(rand() * 3), maxStops: 2 + Math.floor(rand() * 4), ...(rand() < 0.5 && { maxLeg: 5 + Math.floor(rand() * 20) }) } };
    const slow = everyOrder(places, made.walkingTime, options), fast = recommendItineraries(places, made.walkingTime, options);
    assert.equal(fast.exact, true);
    assert.deepEqual(fast.itineraries, slow, `town ${i}`);
    for (const item of fast.itineraries) {
      assert.deepEqual(item.stops.slice(0, anchors.length).map(stop => stop.id), anchors.map(stop => stop.id), "what was chosen stays, first and in order");
      assert.ok(item.stops.length > anchors.length, "and something was added");
    }
    compared += slow.length; if (anchors.length) anchored += slow.length;
  }
  assert.ok(compared > 600 && anchored > 300, `the towns really have walks to compare (${compared}, ${anchored} with chosen stops)`);
});

// ---------- opening hours, at each stop's own arrival ----------

test("each stop is reached after every leg and every stay before it", () => {
  assert.deepEqual(arrivals([{ ...garden, fromStart: 12 }, northEnd], walkingTime), [12, 12 + 30 + 10]);
  assert.deepEqual(arrivals([garden], walkingTime), [0]);
});

test("open means open from when you'd get there until you'd leave", () => {
  const at = open => opensFor({ ...garden, open }, 50); // there for 30 minutes
  assert.equal(at([[0, 80]]), true, "shuts as you leave");
  assert.equal(at([[0, 79]]), false, "shuts before you're done");
  assert.equal(at([[50, 200]]), true, "opens as you arrive");
  assert.equal(at([[51, 200]]), false);
  assert.equal(at([[0, 60], [70, 200]]), false, "a gap in the middle of the visit");
  assert.equal(at([]), false, "shut all day");
  assert.equal(at(null), true, "nobody knows its hours, and that isn't shut");
  assert.equal(at(undefined), true);
});

test("a place open now but shut by the time it's the second stop can only come first", () => {
  const soon = { ...northEnd, cost: 0, open: [[-60, 50]] }, roomy = { constraints: { maxBudget: 30 } }; // 45 minutes there, and 10 from the garden
  const { itineraries } = recommendItineraries([garden, soon], walkingTime, roomy);
  assert.deepEqual(itineraries.map(item => item.stops.map(stop => stop.id)), [[2, 1]]);
  const later = { ...northEnd, cost: 0, open: [[40, 300]] };
  assert.deepEqual(recommendItineraries([garden, later], walkingTime, roomy).itineraries.map(item => item.stops.map(stop => stop.id)), [[1, 2]], "opens later: it can only come second");
});

test("a high score never gets a shut place in", () => {
  const perfect = { ...northEnd, architecture: 1, nature: 1, food: 1, culture: 1, cost: 0, open: [] };
  assert.deepEqual(recommendItineraries([garden, perfect], walkingTime).itineraries, []);
});

// ---------- stops already chosen ----------

const pin = (id, category, x, extra = {}) => ({ ...garden, id, name: `Place ${id}`, category, cost: 5, distance: 0.5, visitTime: 20, x, ...extra });
const along = (a, b) => Math.abs(a.x - b.x);

test("chosen stops stay first and in order, even the far, dear, shut one nobody would suggest", () => {
  const dear = pin("a", "museum", 0, { cost: 15, distance: 9, isOpen: false, open: [] }), second = pin("b", "museum", 20);
  const { itineraries } = recommendItineraries([pin("c", "park", 24), pin("d", "cafe", 30), dear, second], along, { anchors: [dear, second], constraints: { maxBudget: 30, maxStops: 3 } });
  assert.deepEqual(itineraries.map(item => item.stops.map(stop => stop.id)), [["a", "b", "c"], ["a", "b", "d"]]);
  assert.deepEqual(itineraries[0].stops.map(stop => stop.chosen ?? false), [true, true, false]);
  assert.equal(itineraries[0].totalCost, 25, "and it still uses up the budget");
});

test("chosen stops that fill the time on their own leave nothing to add; they're never swapped for something shorter", () => {
  const long = pin("a", "museum", 0, { visitTime: 110 });
  assert.deepEqual(recommendItineraries([pin("b", "park", 5)], along, { anchors: [long] }).itineraries, []);
  assert.equal(recommendItineraries([pin("b", "park", 5)], along, { anchors: [long], constraints: { maxTime: 135 } }).itineraries.length, 1);
});

test("what you chose doesn't count as the suggestions being alike", () => {
  const walk = (...stops) => ({ score: 1, stops: stops.map(([id, category, chosen]) => ({ id, category, ...(chosen && { chosen }) })) });
  assert.equal(calculateSimilarity(walk(["a", "park", true], ["b", "cafe"]), walk(["a", "park", true], ["c", "cafe"]), "id"), 0);
  assert.equal(calculateSimilarity(walk(["a", "park", true], ["b", "cafe"]), walk(["a", "park", true], ["c", "cafe"]), "category"), 1);
});

test("one more stop goes where it's asked to, scored with the whole walk, and never makes you miss a chosen one", () => {
  const stops = [pin("a", "museum", 0), pin("b", "museum", 20, { open: [[0, 90]] })]; // b is reached at 40 and left at 60
  const between = pin("m", "park", 10), slow = pin("s", "park", 10, { visitTime: 60 }), after = pin("z", "cafe", 25), limits = { maxTime: 300, maxBudget: 100 };
  const where = place => place.x < 20 ? 1 : 2, add = (places, extra = {}) => recommendAdditions(places, stops, where, along, { constraints: { ...limits, ...extra } });
  const picks = add([between, slow, after]);
  assert.deepEqual(picks.map(item => [item.added, item.index]).sort(), [["m", 1], ["z", 2]], "an hour in the middle would shut b: out");
  assert.deepEqual(picks.find(item => item.added === "m").stops.map(stop => stop.id), ["a", "m", "b"]);
  for (const item of picks) near(item.score, calculateItineraryScore(item.stops.map(stop => [...stops, between, after].find(place => place.id === stop.id)), preferences, compatibility, along, { ...constraints, ...limits }));
  assert.deepEqual(add([stops[0]]), [], "never a stop it already has");
  assert.deepEqual(add([between], { maxLeg: 9 }), [], "each new leg keeps to the longest walk");
});

test("numbers that can't be right never get a place in or tip the scales", () => {
  for (const bad of [{ cost: -5 }, { visitTime: -1 }, { distance: -1 }, { cost: Infinity }]) assert.deepEqual(filterPlaces([{ ...garden, ...bad }], allowing({ maxBudget: Infinity })), []);
  near(calculateScore(garden, { ...preferences, food: -3 }), (0.88 - 0.09) / (2.5 - 0.9), "a weight below 0 counts as none");
  near(calculateScore({ ...garden, nature: Infinity }, preferences), (0.88 - 0.3) / 2.5);
});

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

// ---------- two rules it can be asked for (docs/architecture/recommendation-interfaces.md); unasked, nothing changes ----------

const SORTS = ["meal", "treat", "library", undefined];
const sorted = (places, rand) => places.map(place => ({ ...place, once: SORTS[Math.floor(rand() * SORTS.length)], sweet: rand() < 0.4 }));
const SWEET_LAST = (from, to) => from.sweet && to.category === "restaurant" ? 0 : calculateCompatibilityScore(from, to, compatibility);

test("no more than so many of a sort in one walk, when asked: a stop someone chose counts, and is never too many itself", () => {
  const stop = (id, once, chosen) => ({ id, once, chosen, cost: 0, visitTime: 10 }), atMost = { meal: 1 };
  const valid = (stops, more = { atMost }) => isValidItinerary(stops, allowing(more), () => 1);
  assert.ok(valid([stop("a", "meal"), stop("b", "treat"), stop("c", "treat")]), "only the sorts it names");
  assert.ok(!valid([stop("a", "meal"), stop("park"), stop("b", "meal")]), "side by side or not");
  assert.ok(valid([stop("a", "meal"), stop("b", "meal")], {}), "not asked: as ever");
  assert.ok(valid([stop("a", "meal", true), stop("b", "meal", true), stop("park")]), "two you chose stay, and there's room for something else");
  assert.ok(!valid([stop("a", "meal", true), stop("b", "meal")]), "but no third, or second, is added to them");
});

test("a function may stand in for the table, and tell somewhere sweet from a café; the founder's table doesn't", () => {
  const cone = { category: "cafe", sweet: true }, dinner = { category: "restaurant" };
  assert.equal(calculateCompatibilityScore(cone, dinner, compatibility), 0.5);
  assert.equal(calculateCompatibilityScore(cone, dinner, SWEET_LAST), 0);
  assert.equal(calculateCompatibilityScore({ category: "cafe" }, dinner, SWEET_LAST), 0.5, "coffee before a meal is still fine");
  assert.equal(calculateCompatibilityScore(dinner, cone, SWEET_LAST), 0.5, "and so is something sweet after it");
});

test("with both rules on, the fast search still picks the very walks that trying every order picks (600 towns)", () => {
  const rand = random(11);
  let compared = 0, bitten = 0;
  for (let i = 0; i < 600; i++) {
    const made = town(rand, 3 + Math.floor(rand() * 5), i % 2 === 0), places = sorted(made.places, rand).map(place => ({ ...place, open: hoursFor(rand) }));
    const anchors = places.slice(0, Math.floor(rand() * 3)).map(place => ({ ...place, fromStart: 0 }));
    const constraints = { maxBudget: Math.floor(rand() * 60), maxDistance: 2, maxTime: 60 + Math.floor(rand() * 200), maxWalkingTime: 20 + Math.floor(rand() * 60), minStops: 1 + Math.floor(rand() * 3), maxStops: 2 + Math.floor(rand() * 4) };
    const free = { ...DEFAULTS, anchors, compatibility: SWEET_LAST, ...(rand() < 0.5 && { maxShared: Math.floor(rand() * 2) }), gamma: rand() * 1.5, limit: 3, constraints };
    const options = { ...free, constraints: { ...constraints, atMost: { meal: 1, treat: 1 + Math.floor(rand() * 2), library: 1 } } };
    const slow = everyOrder(places, made.walkingTime, options), fast = recommendItineraries(places, made.walkingTime, options);
    assert.equal(fast.exact, true);
    assert.deepEqual(fast.itineraries, slow, `town ${i}`);
    compared += slow.length; if (JSON.stringify(slow) !== JSON.stringify(recommendItineraries(places, made.walkingTime, free).itineraries)) bitten += 1;
  }
  assert.ok(compared > 500 && bitten > 60, `the towns have walks to compare, and the rule changes some of them (${compared}, ${bitten})`);
});

test("unasked, saying which sort a place is changes no walk (200 towns)", () => {
  const rand = random(13);
  for (let i = 0; i < 200; i++) {
    const { places, walkingTime } = town(rand, 3 + Math.floor(rand() * 5), i % 2 === 0);
    assert.deepEqual(recommendItineraries(sorted(places, rand), walkingTime, { constraints: allowing({ maxBudget: 40 }) }), recommendItineraries(places, walkingTime, { constraints: allowing({ maxBudget: 40 }) }));
  }
});

test("uphill takes longer than back down, some legs can't be walked at all, and somebody likes nothing: still the very walks every order gives (400 towns)", () => {
  const rand = random(17);
  let compared = 0;
  for (let i = 0; i < 400; i++) {
    const made = town(rand, 2 + Math.floor(rand() * 6), i % 2 === 0), places = sorted(made.places, rand), never = new Set(places.flatMap(a => places.flatMap(b => rand() < 0.15 ? [`${a.id}>${b.id}`] : [])));
    const minutes = (a, b) => never.has(`${a.id}>${b.id}`) ? (a.at[0] > 15 ? Infinity : NaN) : made.walkingTime(a, b) + (a.at[1] < b.at[1] ? 6 : 0);
    const preferences = i % 5 === 0 ? {} : i % 5 === 1 ? { food: 0, nature: 0 } : { ...DEFAULTS.preferences, food: undefined };
    const options = { ...DEFAULTS, preferences, limit: 3, constraints: { maxBudget: Math.floor(rand() * 50), maxDistance: 2, maxTime: 60 + Math.floor(rand() * 160), maxWalkingTime: 20 + Math.floor(rand() * 60), minStops: 1, maxStops: 2 + Math.floor(rand() * 4), ...(rand() < 0.5 && { atMost: { meal: 1, treat: 1 } }) } };
    const slow = everyOrder(places, minutes, options), fast = recommendItineraries(places, minutes, options);
    assert.equal(fast.exact, true);
    assert.deepEqual(fast.itineraries, slow, `town ${i}`);
    for (const { stops } of fast.itineraries) for (let s = 1; s < stops.length; s++) assert.ok(!never.has(`${stops[s - 1].id}>${stops[s].id}`));
    compared += slow.length;
  }
  assert.ok(compared > 400, `the towns really have walks to compare (${compared})`);
});
