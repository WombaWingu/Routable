// The drawing's two files are the ones the build made, from sources that let us keep and change them, and small enough for a phone.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { readLines, sparse } from "../../app/living-city/town.js";
import { clamp, EDGE, ORIGIN } from "../../lib/living-city.mjs";

const read = path => readFileSync(new URL(path, import.meta.url)), record = JSON.parse(read("./sources.json"));
const files = Object.keys(record.files).map(name => [name, read(`../../public/city/${name}`)]);

test("what's in public/city is what the build wrote down, and every source is in the public domain or our own", () => {
  assert.deepEqual(files.map(([name, body]) => [name, createHash("sha256").update(body).digest("hex")]), Object.entries(record.files).map(([name, { sha256 }]) => [name, sha256]));
  for (const [name, source] of Object.entries(record.from)) assert.ok(source.licence?.startsWith("PDDL") || source.who.startsWith("ontheway"), name);
});

test("each file reads as lines of points, and together they cover the drawing", () => {
  const all = [];
  for (const [name, body] of files) {
    const city = JSON.parse(body);
    assert.deepEqual(city.origin, ORIGIN, "the same middle as the lights'");
    for (const [key, text] of [["land", city.land], ["parks", city.parks], ...city.water ? [["water", city.water]] : [], ...Object.entries(city.streets)]) {
      const lines = readLines(text, city.step);
      assert.ok(lines.length && lines.every(line => line.length > 1 && line.every(point => point.length === 2 && point.every(Number.isFinite))), `${name} ${key}`);
      all.push(...lines.flat());
    }
    const [x0, y0, x1, y1] = city.box, outside = Object.values(city.streets).flatMap(text => readLines(text, city.step)).filter(line => line.every(([x]) => x < x0 - 2) || line.every(([x]) => x > x1 + 2) || line.every(([, y]) => y < y0 - 2) || line.every(([, y]) => y > y1 + 2));
    if (name === "middle.json") assert.equal(outside.length, 0, "every line in it touches the middle"); else assert.ok(outside.length > 1000);
  }
  const [xs, ys] = [0, 1].map(axis => all.map(point => point[axis]));
  assert.ok(Math.max(...xs) > EDGE.x1 && Math.min(...ys) < EDGE.y0 && Math.max(...ys) > EDGE.y1); // nothing of the city's lies further west
});

const long = ([ax, ay], [bx, by]) => Math.hypot(bx - ax, by - ay), rings = key => { const city = JSON.parse(files[0][1]); return readLines(city[key], city.step); };
test("past the city line no water is only closed off, as the city's own layer does it: two long straight lines with a sharp corner between them", () => {
  const shores = rings("land").flatMap(ring => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]));
  const off = ([x, y]) => Math.min(...shores.map(([[ax, ay], [bx, by]]) => { const dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)); return long([x, y], [ax + dx * k, ay + dy * k]); }));
  const turn = (a, b, c) => Math.abs(((Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])) * 180 / Math.PI + 540) % 360 - 180);
  const corners = rings("water").flatMap(ring => ring.filter((b, i) => { const a = ring.at(i - 1), c = ring[(i + 1) % ring.length]; return b[0] < 9600 && Math.min(long(a, b), long(b, c)) > 200 && turn(a, b, c) > 60 && off(b) > 60; })); // further east is the end of the drawing, and it has faded
  assert.deepEqual(corners, [], "CLOSED_OFF in build.py takes such shapes out");
});

test("the coarser shore, for the haze along it, never leaves the shore", () => {
  for (const ring of [...rings("land"), ...rings("water")]) { const kept = new Set(sparse(ring)); let last = ring[0]; for (const point of ring) { if (kept.has(point)) last = point; assert.ok(long(last, point) < 80); } }
});

test("a phone gets the middle in 50 KB, and the rest in as much again", () => {
  for (const [name, body] of files) assert.ok(gzipSync(body, { level: 9 }).length < 50_000, name);
});
