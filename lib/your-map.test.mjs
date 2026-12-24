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
const SIZE = n => n <= 2 ? 92 : n <= 5 ? 76 : n <= 9 ? 58 : n <= 16 ? 48 : 40;
/** The map after these walks. `last`: where the pictures stood when you last looked, in their own sizes; `drawing`: the newest walk is just being drawn. `letters`: how large the names are. */
function pictures(completions, { last = {}, drawing = false, letters = 1 } = {}) {
  const box = { w: 390, h: 424 }, areas = walkedAreas(completions).filter(area => POINT.has(area.name)), named = areas.length * letters ** 2 <= 9 ? letters : 0, pic = SIZE(areas.length);
  const frame = frameFor([...areas.map(area => POINT.get(area.name)), ...completions.flatMap(item => item.path)], { w: 390, h: 440 });
  const home = areas.map(({ name }) => { const [x, y] = frame.at(POINT.get(name)); return { name, x, y, last: last[name]?.map(part => part * pic) }; }), lines = completions.map(item => item.path.map(frame.at));
  const put = beside(home, lines.map((line, i) => ({ line, fresh: drawing && !i })), { size: pic, gap: pic + (named ? 25 * named : 5), edge: pic / 2 + 8, letters: named, ...box });
  return { put, home, lines, pic, named, box, frame, stood: Object.fromEntries(put.map((item, i) => [item.name, [(item.x - home[i].x) / pic, (item.y - home[i].y) / pic]])) };
}
/** How much of these lines lies under a picture, or under the name below it: 0 to 1. */
const hidden = (lines, { put, pic, named }) => {
  const dots = lines.flatMap(line => line.slice(1).flatMap(([x, y], i) => Array.from({ length: 8 }, (_, k) => [line[i][0] + (x - line[i][0]) * k / 8, line[i][1] + (y - line[i][1]) * k / 8])));
  return dots.filter(([x, y]) => put.some(p => Math.hypot(p.x - x, p.y - y) < pic / 2 || (named && Math.abs(p.x - x) < (p.name.length * 3 + 6) * named && y > p.y + pic / 2 && y < p.y + pic / 2 + 18 * named))).length / dots.length;
};
const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length;

test("a walk that's just being drawn is never under a picture, whatever the number of neighborhoods and the size of the names", () => {
  for (const letters of [1, 1.2, 2]) for (const many of [1, 2, 3, 4, 5, 7, 9, 12, 16]) for (let from = 0; from < 54; from += 3) {
    const done = walked(many, from), before = pictures(done.length > 1 ? done.slice(1) : done, { letters }), map = pictures(done, { last: before.stood, drawing: true, letters }), share = hidden([map.lines[0]], map);
    assert.ok(share < .06, `${many} neighborhoods from ${from}, names ${letters}: ${share.toFixed(2)} of it is hidden`);
  }
});

test("the pictures stand near their places, whole, apart, and on their own side of each other", () => {
  let turned = 0, pairs = 0;
  for (const many of [1, 2, 3, 4, 5, 7, 9, 12, 16]) for (let from = 0; from < 54; from += 3) {
    const { put, home, pic, named, box } = pictures(walked(many, from));
    for (const [i, a] of put.entries()) {
      const far = Math.hypot(a.x - home[i].x, a.y - home[i].y);
      assert.ok(far <= pic * 1.5 + 9, `${a.name} is ${Math.round(far)} px from its place`);
      assert.ok(a.x >= pic / 2 && a.x <= box.w - pic / 2 && a.y >= pic / 2 && a.y <= box.h - pic / 2, `${a.name} is whole`);
      for (const [j, b] of put.entries()) if (j > i) {
        const [hx, hy, dx, dy] = [home[j].x - home[i].x, home[j].y - home[i].y, b.x - a.x, b.y - a.y];
        assert.ok(Math.hypot(dx, dy) > pic + (named ? 15 : 2), `${a.name} and ${b.name} touch`);
        if (Math.hypot(hx, hy) > 8) { pairs++; if ((hx * dx + hy * dy) / Math.hypot(hx, hy) / Math.hypot(dx, dy) < .5) turned++; } // more than 60 degrees off
      }
    }
  }
  assert.ok(turned / pairs < .005, `${turned} of ${pairs} pairs have changed sides`);
});

test("they hide little of what you've walked: next to nothing up to five neighborhoods, less than half however many", () => {
  const share = many => mean(Array.from({ length: 18 }, (_, i) => { const map = pictures(walked(many, i * 3)); return hidden(map.lines, map); }));
  for (const many of [2, 3, 4, 5]) assert.ok(share(many) < .08, `${many} neighborhoods: ${share(many).toFixed(2)}`);
  for (const many of [7, 9, 12, 16]) assert.ok(share(many) < .42, `${many} neighborhoods: ${share(many).toFixed(2)}`);
});

test("the map stays as you last saw it: one more walk where you've been before moves next to nothing", () => {
  let moved = 0, all = 0, most = 0;
  for (const many of [3, 4, 5, 7, 9, 12, 16]) for (let from = 0; from < 54; from += 2) {
    const done = walked(many, from), was = pictures(done), walk = done[(from * 5) % done.length];
    const now = pictures([{ ...walk, id: "again", walkId: "again", completedAt: "2026-12-01T00:00:00.000Z", path: walk.path.map(([lat, lng], i) => [lat + Math.sin(i) * 4e-4, lng + Math.cos(i) * 4e-4]) }, ...done], { last: was.stood });
    if (now.put.length !== was.put.length || String(now.frame.at([42.35, -71.07])) !== String(was.frame.at([42.35, -71.07]))) continue; // seen closer or from further away, everything moves
    for (const a of was.put) { const b = now.put.find(item => item.name === a.name), far = Math.hypot(a.x - b.x, a.y - b.y); all++; most = Math.max(most, far); if (far > 2) moved++; }
  }
  assert.ok(all > 500, `${all} pictures compared`);
  assert.ok(moved / all < .03, `${moved} of ${all} moved`);
  assert.ok(most < 60, `one by ${Math.round(most)} px`);
});

test("someone who has been everywhere still sees every picture whole, and none on another", () => {
  const all = [...CITIES, ...NEIGHBORHOODS], box = { w: 390, h: 424 }, frame = frameFor(all.map(place => place.point), { w: 390, h: 440 });
  const put = beside(all.map(({ name, point }) => { const [x, y] = frame.at(point); return { name, x, y }; }), walked(16, 0).map(item => ({ line: item.path.map(frame.at) })), { size: 40, gap: 45, edge: 28, letters: 0, ...box });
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
