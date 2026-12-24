import test from "node:test";
import assert from "node:assert/strict";
import { cameoOf, cameoShots, freshOn, newAreas, walkedAreas, walksFromHere } from "./your-boston.mjs";
import { milestoneFor } from "./milestones.mjs";

const walk = (id, points, durationMin = 60) => ({ id, durationMin, stops: points.map(point => ({ point })) });
const northEnd = [42.3647, -71.0542];
const harvard = [42.3736, -71.1190];
const davis = [42.3967, -71.1226];
const walks = [walk("ne", [northEnd, northEnd]), walk("cam", [harvard]), walk("som", [davis])];
const done = (walkId, completedAt) => ({ walkId, completedAt });

test("neighborhoods come from the walk's stops; Cambridge and Somerville count as named areas", () => {
  const areas = walkedAreas([done("ne", "2026-12-01"), done("cam", "2026-12-02"), done("som", "2026-12-03")], walks);
  assert.deepEqual(areas.map(area => area.name).sort(), ["Cambridge", "North End", "Somerville"]);
});

test("walking the same neighborhood twice counts it once, with both walks", () => {
  const areas = walkedAreas([done("ne", "2026-12-01"), done("ne", "2026-12-05")], walks);
  assert.equal(areas.length, 1);
  assert.equal(areas[0].firstOn, "2026-12-01");
});

test("a completion without a catalog walk falls back to its own path", () => {
  const areas = walkedAreas([{ walkId: "custom:1", completedAt: "x", path: [harvard] }], walks);
  assert.deepEqual(areas.map(area => area.name), ["Cambridge"]);
});

test("new areas: only neighborhoods no earlier walk went through", () => {
  assert.deepEqual(newAreas(done("cam", "b"), [done("ne", "a")], walks), ["Cambridge"]);
  assert.deepEqual(newAreas(done("ne", "b"), [done("ne", "a")], walks), []);
});

test("milestones: first, fifth and tenth, else a new neighborhood, else nothing", () => {
  assert.equal(milestoneFor({ count: 1, added: ["North End"] }), "Your first walk");
  assert.equal(milestoneFor({ count: 5 }), "Your fifth walk");
  assert.equal(milestoneFor({ count: 3, added: ["Cambridge"] }), "Cambridge is new on your map");
  assert.equal(milestoneFor({ count: 4 }), null);
  assert.equal(milestoneFor({ count: 7, added: ["A", "B", "C"] }), "A and 2 more neighborhoods are new on your map");
});

test("milestone lines never carry a denominator or a percentage", () => {
  for (const count of [1, 2, 5, 10, 25, 50]) {
    const line = milestoneFor({ count, added: ["North End", "Seaport"] }) ?? "";
    assert.doesNotMatch(line, /\d+\s*(of|\/)\s*\d+|%/);
  }
});

test("cameo colors: the stored field first, else read from the cameo dare's wording", () => {
  assert.equal(cameoOf({ cameo: "red" }), "red");
  assert.equal(cameoOf({ prompt: "Something blue on this stretch" }), "blue");
  assert.equal(cameoOf({ prompt: "Yellow, up high" }), "yellow");
  assert.equal(cameoOf({ prompt: "The best window on this block" }), null);
  assert.equal(cameoOf({ prompt: "Find a color that matches someone’s outfit" }), null);
});

test("cameo shots across walks, newest first", () => {
  const album = { a: { shots: [{ photo: "p1", at: "1", cameo: "red" }, { photo: "p2", at: "3", prompt: "x" }] }, b: { shots: [{ photo: "p3", at: "2", cameo: "green" }] } };
  assert.deepEqual(cameoShots(album).map(shot => shot.photo), ["p3", "p1"]);
});

test("from here: never the walk just done, unwalked and shorter walks first, nothing far away", () => {
  const near = [42.3650, -71.0545];
  const list = [walk("done-one", [near]), walk("long", [near], 120), walk("short", [near], 45), walk("far", [harvard]), walk("custom:1", [near])];
  const picks = walksFromHere(northEnd, list, { exclude: "this", done: new Set(["done-one"]) }).map(item => item.walk.id);
  assert.deepEqual(picks, ["short", "long"]);
});

test("From here never offers half of what was just walked", () => {
  const stop = placeId => ({ placeId, point: northEnd }), list = [{ id: "same", stops: ["a", "b"].map(stop) }, { id: "half", stops: ["a", "x"].map(stop) }, { id: "one", stops: ["a", "x", "y"].map(stop) }];
  assert.deepEqual(walksFromHere(northEnd, list, { walked: ["a", "b", "c"].map(stop) }).map(item => item.walk.id), ["one"]);
});

test("From ontheway: in-season walks first, never one you've done or one of your own", async () => {
  const { routablePicks } = await import("./your-boston.mjs");
  const list = [{ id: "a" }, { id: "b", seasonal: true }, { id: "c" }, { id: "custom:1" }];
  const picks = routablePicks(list, { done: new Set(["c"]) }).map(walk => walk.id);
  assert.deepEqual(picks, ["b", "a"]);
});

test("a finish that kept the stops reached counts only their neighborhoods: a skipped stop's isn't walked", () => {
  const both = walk("both", [northEnd, harvard]);
  const areas = walkedAreas([{ walkId: "both", completedAt: "2026-12-06", walked: [{ name: "Hanover St", point: northEnd }] }], [both]);
  assert.deepEqual(areas.map(area => area.name), ["North End"]);
});

test("your photos come in one roll, newest first, each saying where it's from", async () => {
  const { yourPhotos } = await import("./your-boston.mjs");
  const roll = yourPhotos({
    album: { w1: { title: "Harbor stroll", shots: [{ photo: "a", at: "2026-12-01T10:00:00Z", point: [42.3647, -71.0542], to: "Hatch Shell" }, { at: "2026-12-02T10:00:00Z" }] } },
    found: { f1: { photo: "b", foundAt: "2026-12-03T10:00:00Z" } }, finds: [{ id: "f1", name: "The ducklings", area: "Back Bay" }, { id: "f2", name: "Not found", area: "Fenway" }],
  });
  assert.deepEqual(roll.map(photo => [photo.src, photo.area, photo.alt]), [["b", "Back Bay", "The ducklings"], ["a", "North End", "On the way to Hatch Shell, Harbor stroll"]]);
});

test("a photo with no place of its own is in the neighborhood of the stop it was on the way to", async () => {
  const { yourPhotos } = await import("./your-boston.mjs");
  const album = { w1: { title: "Harbor stroll", shots: [{ photo: "a", at: "2026-12-01T10:00:00Z", point: null, from: "Start", to: "Old North", run: "r1", inAccount: true }, { photo: "b", at: "2026-12-01T09:00:00Z", point: null, to: "Nowhere" }] } };
  const [near, unknown] = yourPhotos({ album, stopOf: (id, name) => id === "w1" && name === "Old North" ? [42.3647, -71.0542] : null });
  assert.deepEqual([near.area, near.run, near.inAccount], ["North End", "r1", true]);
  assert.equal(unknown.area, null);
});

test("a walk is worth remembering for a reason that's true, never the latest one", async () => {
  const { worthRemembering } = await import("./your-boston.mjs");
  const done = ["c", "b", "a"].map(id => ({ id, walkId: `walk-${id}` }));
  assert.equal(worthRemembering(done.slice(1), { ranking: ["walk-a", "walk-b"] }), null);
  assert.equal(worthRemembering(done), null, "no reason, no card");
  assert.equal(worthRemembering(done, { ranking: ["walk-a", "walk-b"] }).completion.id, "a");
  assert.equal(worthRemembering(done, { ranking: ["walk-c", "walk-b"] }), null, "your favorite is the latest: it's already on top");
  assert.equal(worthRemembering(done, { album: { "walk-b": { shots: [{ photo: 1, run: "b" }, { photo: 2, run: "b" }] } } }).why, "The one with the most photos");
  assert.equal(worthRemembering([done[0], done[1], { ...done[2], comments: "Snow on the river" }]).why, "You wrote about this one");
});

test("a walk whose stops changed since: an old finish keeps the line it went, not the walk's stops of today", () => {
  const old = { walkId: "ne", completedAt: "2026-12-01", stops: 3, path: [harvard] };
  assert.deepEqual(walkedAreas([old], walks).map(area => area.name), ["Cambridge"]);
  assert.deepEqual(walkedAreas([{ ...old, stops: 2 }], walks).map(area => area.name), ["North End"]);
});

test("what's fresh on your map is what a finish on this phone reached first, and nothing else", () => {
  const at = (id, day, ...points) => ({ id, walkId: `walk-${id}`, completedAt: `2026-12-${day}T17:00:00.000Z`, path: points, walked: points.map(point => ({ point })) });
  const NORTH_END = [42.3656, -71.0535], BACK_BAY = [42.3509, -71.0810], CAMBRIDGE = [42.3736, -71.1190];
  const first = at("a", "05", NORTH_END), second = at("b", "12", BACK_BAY, CAMBRIDGE), later = at("c", "14", BACK_BAY), all = [later, second, first], areas = walkedAreas(all);
  const names = areas.map(area => area.name).filter(name => name !== "North End").sort();
  assert.equal(names.length, 2);
  const fresh = freshOn(Object.fromEntries(names.map(name => [name, "b"])), areas, all);
  assert.deepEqual([[...fresh.names].sort(), [...fresh.walks]], [names, ["walk-b"]], "both of one walk, together, and the walk that got there first");
  assert.equal(freshOn({}, areas, all), null, "an ordinary visit");
  assert.equal(freshOn({ "Back Bay": "gone" }, areas, all), null, "that walk was deleted since");
  const older = at("z", "01", BACK_BAY);
  assert.equal(freshOn({ "Back Bay": "b" }, walkedAreas([...all, older]), [...all, older]), null, "signed in since, to an account that had been there before");
});
