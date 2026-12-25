// The drawing's files are the ones the build made, from sources that let us keep and change them, and small enough for a phone.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { readLines, readRoofs, sparse } from "../../app/living-city/town.js";
import { EDGE, ORIGIN } from "../../lib/living-city.mjs";

const read = path => readFileSync(new URL(path, import.meta.url)), record = JSON.parse(read("./sources.json"));
const files = Object.keys(record.files).map(name => [name, read(`../../public/city/${name}`)]), { roofs } = JSON.parse(files[0][1]), LEVELS = ["blocks", "houses", "roofs"];
const squares = LEVELS.flatMap(level => readdirSync(new URL(`../../public/city/${roofs.at}/${level}`, import.meta.url)).sort().map(file => ({ level, file, name: file.replace(".json", ""), body: read(`../../public/city/${roofs.at}/${level}/${file}`) })));

test("what's in public/city is what the build wrote down, and nothing else; every source is in the public domain, a public record, or our own", () => {
  assert.deepEqual(files.map(([name, body]) => [name, createHash("sha256").update(body).digest("hex")]), Object.entries(record.files).map(([name, { sha256 }]) => [name, sha256]));
  for (const [name, source] of Object.entries(record.from)) assert.ok(/^PDDL|^Public record: may be used by anyone/.test(source.licence) || source.who.startsWith("ontheway"), name);
  assert.deepEqual(readdirSync(new URL("../../public/city", import.meta.url)).filter(name => !name.startsWith(".")).sort(), [roofs.at, "middle.json", "outer.json"].sort(), "no older roofs are left behind: a build carries all of public/");
  const mark = createHash("sha256"); for (const { level, file, body } of [...squares].sort((a, b) => `${a.level}/${a.file}` < `${b.level}/${b.file}` ? -1 : 1)) mark.update(`${level}/${file}\0`).update(body).update("\0");
  const digest = mark.digest("hex"); assert.equal(digest, record.roofs.sha256); assert.equal(roofs.at, digest.slice(0, 10), "the folder is named by what's in it, so a phone may keep it for good");
  assert.equal(squares.length, record.roofs.files);
});

test("each file reads as lines of points, and together they cover the drawing", () => {
  const all = [];
  for (const [name, body] of files) {
    const city = JSON.parse(body);
    assert.deepEqual(city.origin, ORIGIN, "the same middle as the lights'");
    for (const [key, text] of [["parks", city.parks], ...city.water ? [["water", city.water]] : [], ...Object.entries(city.streets)]) {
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

test("every roof is a house with a height, where its square says; and the middle names every square there is", () => {
  const said = level => new Set(roofs[level].of.split(" "));
  for (const level of LEVELS) assert.deepEqual([...said(level)].sort(), squares.filter(square => square.level === level).map(({ name }) => name.replace("_", ",")).sort());
  let houses = 0;
  for (const { level, name, body } of squares) {
    const { size, step } = roofs[level], [i, j] = name.split("_").map(Number), list = readRoofs(JSON.parse(body).roofs, step, i, j, size);
    assert.ok(list.length && list.every(({ h, rings, r, x, y }) => h > 0 && h < 260 && rings.every(ring => ring.length > 2) && Math.abs(x - (i + .5) * size) < size / 2 + r + 1 && Math.abs(y - (j + .5) * size) < size / 2 + r + 1), `${level} ${name}`);
    if (level === "houses") houses += list.length;
  }
  assert.ok(houses > 200_000, `${houses}`);
});

const rings = key => { const city = JSON.parse(files[0][1]); return readLines(city[key], city.step); }, long = ([ax, ay], [bx, by]) => Math.hypot(bx - ax, by - ay);
test("nearer never shows fewer houses: wherever a square has two grades, each has the other's roofs, but for small sheds, which aren't drawn from further off", () => {
  const roof = ({ rings }) => rings.reduce((sum, ring, i) => sum + (i ? -1 : 1) * Math.abs(ring.reduce((twice, [x, y], k) => { const [a, b] = ring[(k + 1) % ring.length]; return twice + x * b - a * y; }, 0)) / 2, 0);
  const grade = level => new Map(squares.filter(square => square.level === level).map(({ name, body }) => { const { size, step } = roofs[level]; return [name, readRoofs(JSON.parse(body).roofs, step, ...name.split("_").map(Number), size).reduce((sum, house) => sum + roof(house), 0)]; }));
  const houses = grade("houses"), fine = grade("roofs");
  for (const [name, area] of fine) assert.ok(area > (houses.get(name) ?? 0) * .9 && (area < 5000 || houses.get(name) > area * .8), `${name}: ${Math.round(area)} m² of roofs from close by, ${Math.round(houses.get(name) ?? 0)} from further off`);
});

test("the coarser shore, for the haze along it, never leaves the shore", () => {
  for (const ring of rings("water")) { const kept = new Set(sparse(ring)); let last = ring[0]; for (const point of ring) { if (kept.has(point)) last = point; assert.ok(long(last, point) < 80); } }
});

test("a phone gets the middle in 50 KB, the rest in as much again, and the roofs of a kilometre or two in 28 at most", () => {
  for (const [name, body] of files) assert.ok(gzipSync(body, { level: 9 }).length < 50_000, name);
  for (const { level, name, body } of squares) assert.ok(gzipSync(body, { level: 9 }).length < 28_000, `${level} ${name}`);
});
