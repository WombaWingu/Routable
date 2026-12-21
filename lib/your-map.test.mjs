import test from "node:test";
import assert from "node:assert/strict";
import { cityLine, frameFor, settle } from "./your-map.mjs";
import { NEIGHBORHOODS } from "./area-labels.mjs";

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

test("the city line says only what's recorded", () => {
  const now = new Date("2026-12-20T17:00:00Z"), walk = completedAt => ({ completedAt });
  assert.equal(cityLine([], [], now), "");
  assert.equal(cityLine([walk("2026-12-19T17:00:00Z")], [{ name: "Back Bay" }], now), "One walk in December, through Back Bay.");
  assert.equal(cityLine([walk("2026-12-19T17:00:00Z"), walk("2026-10-02T17:00:00Z")], ["North End", "Back Bay", "Fenway", "Allston"].map(name => ({ name })), now),
    "Two walks since October, through the North End, Back Bay, Fenway and one more neighborhood.");
});
