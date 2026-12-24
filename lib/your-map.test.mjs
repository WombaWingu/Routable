import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beside, cityLine, frameFor, settle } from "./your-map.mjs";
import { CITIES, NEIGHBORHOODS } from "./area-labels.mjs";
import { walkedAreas } from "./your-boston.mjs";

const size = { w: 390, h: 430 };

test("the frame holds every walked point, starts close and never leaves the drawing", () => {
  const one = frameFor([[42.3601, -71.0735], [42.3528, -71.0700]], size);
  const all = frameFor(NEIGHBORHOODS.map(hood => hood.point), size);
  assert.ok(one.perKm > all.perKm * 1.4, "one walk is seen closer than the whole city");
  for (const hood of NEIGHBORHOODS) assert.ok(all.holds(hood.point), hood.name);
  const [x, y] = all.at([42.44, -71.19]); // the drawing's own corner is at or outside the box
  assert.ok(x <= 0.1 && y <= 0.1);
  assert.ok(frameFor([], size).holds([42.357, -71.072]));
  assert.doesNotThrow(() => frameFor([[41.5, -70.6]], size)); // a walk logged far away can't break the map
});

test("every neighborhood's picture has its own place, whole and inside, with all 28 walked", () => {
  const frame = frameFor(NEIGHBORHOODS.map(hood => hood.point), size);
  const put = settle(NEIGHBORHOODS.map(hood => { const [x, y] = frame.at(hood.point); return { x, y }; }), { gap: 46, edge: 26, ...size });
  for (const [i, a] of put.entries()) {
    assert.ok(a.x >= 26 && a.x <= 364 && a.y >= 26 && a.y <= 404);
    for (const b of put.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 43, "two pictures overlap");
  }
});

test("a crowd downtown spreads around its own middle: nobody is sent across town", () => {
  const names = ["Revere", "Somerville", "West End", "Beacon Hill", "Back Bay", "Seaport", "Downtown", "North End", "Cambridge"];
  const at = [[300, 30], [150, 60], [215, 178], [205, 190], [180, 205], [245, 205], [225, 200], [228, 175], [130, 130]];
  const put = settle(at.map(([x, y]) => ({ x, y })), { gap: 78, edge: 37, ...size });
  for (const [i, item] of put.entries()) {
    assert.ok(Math.hypot(item.x - at[i][0], item.y - at[i][1]) < 125, names[i]);
    for (const other of put.slice(i + 1)) assert.ok(Math.hypot(item.x - other.x, item.y - other.y) > 74, `${names[i]} overlaps`);
  }
});

// The app's own walks, taken one after the other from the `from`th on, until they've been through `many` neighborhoods.
const CATALOGUE = JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")).plans
  .map(plan => ({ id: plan.slug, path: plan.route.coordinates.map(([lng, lat]) => [lat, lng]), stops: plan.stops.map(stop => ({ point: [stop.lat, stop.lng] })) }));
function walked(many, from) {
  const done = [];
  for (let i = 0; i < CATALOGUE.length; i++) {
    const walk = CATALOGUE[(from + i * 7) % CATALOGUE.length];
    done.unshift({ id: walk.id, walkId: walk.id, completedAt: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), path: walk.path, walked: walk.stops });
    if (walkedAreas(done).length >= many) return done;
  }
}
const POINT = new Map([...CITIES, ...NEIGHBORHOODS].map(place => [place.name, place.point]));
function pictures(completions) {
  const box = { w: 390, h: 424 }, areas = walkedAreas(completions).filter(area => POINT.has(area.name)), n = areas.length, named = n <= 9, pic = n <= 2 ? 92 : n <= 5 ? 76 : named ? 58 : n <= 16 ? 48 : 40;
  const frame = frameFor([...areas.map(area => POINT.get(area.name)), ...completions.flatMap(item => item.path)], { w: 390, h: 440 });
  const home = areas.map(({ name }) => { const [x, y] = frame.at(POINT.get(name)); return { name, x, y }; }), lines = completions.map(item => item.path.map(frame.at));
  return { put: beside(home, lines, { size: pic, gap: pic + (named ? 25 : 5), edge: pic / 2 + 8, named, ...box }), home, newest: lines[0], pic, named, box };
}
/** How much of a line lies under a picture, or under the name below it: 0 to 1. */
const hidden = (line, { put, pic, named }) => {
  const dots = line.slice(1).flatMap(([x, y], i) => Array.from({ length: 8 }, (_, k) => [line[i][0] + (x - line[i][0]) * k / 8, line[i][1] + (y - line[i][1]) * k / 8]));
  return dots.filter(([x, y]) => put.some(p => Math.hypot(p.x - x, p.y - y) < pic / 2 || (named && Math.abs(p.x - x) < p.name.length * 3 + 6 && y > p.y + pic / 2 && y < p.y + pic / 2 + 18))).length / dots.length;
};

test("the pictures stand beside the walk you've just done, never on it, with four, seven or twelve neighborhoods", () => {
  for (const many of [1, 2, 3, 4, 5, 7, 9, 12, 16]) {
    const maps = Array.from({ length: 18 }, (_, i) => pictures(walked(many, i * 3))), share = maps.map(map => hidden(map.newest, map));
    assert.ok(Math.max(...share) < .02, `${many} neighborhoods: ${share.map(part => part.toFixed(2)).join(" ")}`);
    for (const { put, home, pic, named, box } of maps) for (const [i, a] of put.entries()) {
      assert.ok(Math.hypot(a.x - home[i].x, a.y - home[i].y) <= pic * 1.6 + 9, `${a.name} is ${Math.round(Math.hypot(a.x - home[i].x, a.y - home[i].y))} px from its place`);
      assert.ok(a.x >= pic / 2 && a.x <= box.w - pic / 2 && a.y >= pic / 2 && a.y <= box.h - pic / 2, `${a.name} is whole`);
      for (const b of put.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > pic + (named ? 15 : 2), `${a.name} and ${b.name} touch`);
    }
  }
});

test("someone who has been everywhere still sees every picture whole, and none on another", () => {
  const all = [...CITIES, ...NEIGHBORHOODS], box = { w: 390, h: 424 }, frame = frameFor(all.map(place => place.point), { w: 390, h: 440 });
  const put = beside(all.map(({ name, point }) => { const [x, y] = frame.at(point); return { name, x, y }; }), walked(16, 0).map(item => item.path.map(frame.at)), { size: 40, gap: 45, edge: 28, named: false, ...box });
  assert.equal(put.length, 40);
  for (const [i, a] of put.entries()) for (const b of put.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 40, `${a.name} and ${b.name}`);
});

test("the same walks give the same map", () => {
  assert.deepEqual(pictures(walked(7, 5)).put, pictures(walked(7, 5)).put);
});

test("the city line says only what's recorded", () => {
  const now = new Date("2026-12-20T17:00:00Z"), walk = completedAt => ({ completedAt });
  assert.equal(cityLine([], [], now), "");
  assert.equal(cityLine([walk("2026-12-19T17:00:00Z")], [{ name: "Back Bay" }], now), "One walk in December, through Back Bay.");
  assert.equal(cityLine([walk("2026-12-19T17:00:00Z"), walk("2026-10-02T17:00:00Z")], ["North End", "Back Bay", "Fenway", "Allston"].map(name => ({ name })), now),
    "Two walks since October, through the North End, Back Bay, Fenway and one more neighborhood.");
});
