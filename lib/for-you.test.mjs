// The first screen's walks, picked with the founder's algorithm from our real catalogue: they have to look different to
// different people, say only what's true, and never be empty because it's evening.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { walkAvailability } from "./availability.mjs";
import { fitFirst, learnedLine, pickedForYou, tasteFrom, withLearned } from "./for-you.mjs";
import { INTERESTS } from "./outing.mjs";
import { PLACE_FACTS } from "./place-facts.mjs";
import { normalizeRoutePayload } from "./routes.mjs";

const at = time => new Date(`${time}:00-05:00`);
const saturday = at("2026-12-26T12:00"), DAYS = ["2026-12-22T10:00", "2026-12-22T14:00", "2026-12-26T12:00", "2026-12-27T15:00"].map(at);
const walks = normalizeRoutePayload(JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")), saturday);
const strong = (walk, likes) => walk.stops.filter(stop => likes.some(key => (PLACE_FACTS.get(stop.placeId)?.[key] ?? 0) >= 0.7));
const pick = (likes, now = saturday, more = {}) => pickedForYou(walks, { saved: { likes }, now, ...more });
const ids = picks => picks.map(item => item.walk.id);
const freedom = walks.find(walk => walk.title === "Freedom Trail Lite");

test("whatever you like, there are three walks, each has some of it, and most of their stops are it", () => {
  let match = 0, all = 0;
  for (const { key } of INTERESTS) for (const now of DAYS) {
    const picks = pick([key], now);
    assert.equal(picks.length, 3, `${key} ${now.toISOString()}`);
    for (const { walk } of picks) {
      assert.ok(strong(walk, [key]).length, `${walk.title} has no ${key}`);
      assert.notEqual(walkAvailability(walk, now).status, "closed", walk.title);
      match += strong(walk, [key]).length; all += walk.stops.length;
    }
  }
  assert.ok(match / all > 0.6, `${match} of ${all} stops`); // the older way, over the same days: half, and 16% for art and culture
});

test("two people who like different things don't get the same first screen", () => {
  const shown = INTERESTS.map(({ key }) => ids(pick([key])).join());
  assert.equal(new Set(shown).size, INTERESTS.length);
  assert.equal(ids(pick(["history"])).filter(id => ids(pick(["food"])).includes(id)).length, 0);
});

test("each card says what it has of yours, and names stops that really are", () => {
  for (const likes of [["history"], ["food", "nature"], ["culture", "shopping", "lively"]]) for (const { walk, label, reason } of pick(likes)) {
    const theirs = strong(walk, likes).map(stop => stop.name);
    assert.ok(theirs.slice(0, 2).every(name => reason.includes(name)), `${reason} / ${theirs}`);
    const mostly = label.match(/^Mostly (.+)$/)?.[1];
    if (mostly) assert.ok(strong(walk, [INTERESTS.find(item => item.label.toLowerCase() === mostly).key]).length * 2 > walk.stops.length, `${walk.title}: ${label}`);
  }
});

test("nobody has said anything: three walks, and nothing claims to know you", () => {
  const picks = pick([]);
  assert.equal(picks.length, 3);
  for (const { walk, label, reason } of picks) { assert.equal(label, walk.area); assert.doesNotMatch(`${label} ${reason}`, /\byou like|mostly|because/i); }
});

test("the row is never empty: what you can do now comes first, and the rest say when they're open", () => {
  for (const [time, says] of [["2026-12-22T08:00", "For today, open at noon"], ["2026-12-22T19:50", "For tomorrow, open at noon"], ["2026-12-22T22:30", "For tomorrow, open at noon"], ["2026-12-23T01:00", "For today, open at noon"]]) for (const { key } of INTERESTS) {
    const picks = pick([key], at(time)), late = picks.map(({ hours }) => hours === says);
    assert.equal(picks.length, 3, `${key} ${time}`);
    assert.ok(!late.includes(true) || !late.slice(late.indexOf(true)).includes(false), "now first");
    if (time !== "2026-12-22T08:00") assert.ok(late.includes(true), `${key} ${time}: ${picks.map(item => item.hours)}`);
    picks.forEach(({ walk, hours }, i) => assert.notEqual(walkAvailability(walk, late[i] ? at(time < "2026-12-22T12" || time > "2026-12-23" ? `${time.slice(0, 10)}T12:00` : "2026-12-23T12:00") : at(time)).status, "closed", `${walk.title}: ${hours}`));
  }
});

test("a walk with a stop about to close says so, and comes after the ones that aren't", () => {
  const six = at("2026-12-26T18:00"), soon = walks.filter(walk => walkAvailability(walk, six).status === "closes-soon");
  assert.ok(soon.length > 2);
  for (const walk of soon) for (const { hours } of pickedForYou([walk], { now: six })) assert.match(hours, /closes soon|^For tomorrow/, walk.title);
  const late = pickedForYou(walks, { now: six }).map(({ walk }) => walkAvailability(walk, six).status);
  assert.ok(!late.includes("closes-soon"), String(late));
});

test("on a holiday nothing is said to be open", () => {
  for (const time of ["2026-12-25T12:00", "2026-12-24T22:00"]) for (const { hours } of pick(["history"], at(time))) { assert.doesNotMatch(hours, /\bopen\b/i); assert.match(hours, /holiday hours may differ/i); }
});

test("hidden walks never come back, walks you've done or hearted come last, and your walking limit holds", () => {
  const first = ids(pick(["history"]));
  assert.ok(!ids(pick(["history"], saturday, { hidden: new Set([first[0]]) })).includes(first[0]));
  assert.ok(!ids(pick(["food"], saturday, { known: new Set(ids(pick(["food"]))) })).some(id => ids(pick(["food"])).includes(id)));
  const minutes = walk => pickedForYou([walk], { saved: { likes: [], walking: "short" }, now: saturday }).length;
  const far = walks.filter(walk => walk.stops.length > 1 && !minutes(walk) && walkAvailability(walk, saturday).status !== "closed");
  assert.ok(far.length > 5, "short walks rule something out");
});

test("a family's walks have no bar in them", () => {
  for (const { walk } of pick(["food", "lively"], saturday, { company: "family" })) assert.ok(walk.stops.every(stop => !/bar|pub|brewery/.test(stop.primaryType ?? "")), walk.title);
});

test("one heart is enough to learn from, one finished walk isn't, two are; it names the walk it learned from", () => {
  assert.deepEqual(tasteFrom({}, walks), []);
  assert.deepEqual(tasteFrom({ favorites: null, completions: null, taste: null }, walks), []);
  const [first] = tasteFrom({ favorites: [freedom.id] }, walks);
  assert.deepEqual([first.key, first.verb, first.title], ["history", "hearted", "Freedom Trail Lite"]);
  const done = walk => ({ walkId: walk.id, completedAt: "2026-12-01T12:00:00Z" });
  assert.deepEqual(tasteFrom({ completions: [done(freedom)] }, walks), []);
  const historic = walks.filter(walk => strong(walk, ["history"]).length * 2 >= walk.stops.length).slice(0, 2);
  const two = tasteFrom({ completions: historic.map(done) }, walks);
  assert.ok(two.some(item => item.key === "history" && item.verb === "walked"));
});

test("walks of your own teach too, with a stop nobody has rated or placed on the map", () => {
  const own = { id: "custom:1", title: "Sunday", stops: [{ placeId: null, name: "A bench" }, ...freedom.stops.map(({ placeId, name }) => ({ placeId, name }))] };
  assert.equal(tasteFrom({ favorites: [own.id] }, [own])[0].title, "Sunday");
  assert.deepEqual(tasteFrom({ favorites: ["gone"], completions: [{ walkId: "gone" }] }, [own]), []);
});

test("in a walk of your own, a place nobody has rated teaches by its kind", () => {
  const own = kinds => [{ id: "custom:2", title: "Sunday", stops: kinds.map((primaryType, i) => ({ placeId: `google-${i}`, name: `Place ${i}`, primaryType })) }];
  const completions = ["01", "02"].map(day => ({ walkId: "custom:2", completedAt: `2026-12-${day}T12:00:00Z` })), learned = kinds => tasteFrom({ completions }, own(kinds)).map(item => item.key);
  assert.deepEqual(learned([undefined, undefined]), [], "a walk from before the kind was kept");
  assert.ok(learned(["italian_restaurant", "cafe"]).includes("food"));
  assert.ok(learned(["park", "park"]).includes("nature"));
});

test("what you told it to forget stays forgotten, by interest or by the older kind of walk", () => {
  assert.ok(!tasteFrom({ favorites: [freedom.id], taste: { off: ["history"] } }, walks).some(item => item.key === "history"));
  assert.deepEqual(tasteFrom({ favorites: [freedom.id], taste: { off: [freedom.category] } }, walks), []);
});

test("what you picked yourself always beats what was learned", () => {
  const learned = tasteFrom({ favorites: [freedom.id] }, walks);
  assert.deepEqual(withLearned({ likes: ["food"], walking: "short" }, learned), { likes: ["food"], walking: "short" });
  assert.equal(withLearned(undefined, []), undefined);
  const saved = withLearned({ likes: [], walking: "short" }, learned);
  assert.equal(saved.walking, "short");
  assert.equal(saved.likes[0], "history");
  assert.equal(saved.learned.history.title, "Freedom Trail Lite");
  assert.equal(learnedLine(saved.learned), "Because you hearted Freedom Trail Lite");
});

test("two walks taught it two things: each is credited with its own", () => {
  const cannoli = walks.find(walk => walk.title === "Cannoli Showdown"), hearts = { favorites: [freedom.id, cannoli.id] };
  const { likes, learned } = withLearned(undefined, tasteFrom(hearts, walks));
  assert.equal(likes.length, 2);
  for (const key of likes) assert.ok(strong(walks.find(walk => walk.title === learned[key].title), [key]).length, `${key} from ${learned[key].title}`);
  const history = { verb: "hearted", title: "A" };
  assert.equal(learnedLine({ history, food: { verb: "hearted", title: "B" } }), "Because you hearted A and B");
  assert.equal(learnedLine({ history, food: { verb: "walked", title: "B" } }), "Because you hearted A and walked B");
  assert.equal(learnedLine({ history, nature: history }), "Because you hearted A");
});

test("the list puts what you like first and loses nothing; without a taste it's left alone", () => {
  assert.equal(fitFirst(walks, undefined), walks);
  const sorted = fitFirst(walks, { likes: ["nature"] });
  assert.deepEqual(new Set(sorted), new Set(walks));
  for (const walk of sorted.slice(0, 5)) assert.ok(strong(walk, ["nature"]).length * 2 > walk.stops.length, walk.title);
});
