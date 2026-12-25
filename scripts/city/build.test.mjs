// The drawing's files are the ones the build made, from sources that let us keep and change them, and small enough for a phone.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { readLines, readRoofs, sparse } from "../../app/living-city/town.js";
import { EDGE, ORIGIN } from "../../lib/living-city.mjs";

const read = path => readFileSync(new URL(path, import.meta.url)), record = JSON.parse(read("./sources.json"));
const files = Object.keys(record.files).map(name => [name, read(`../../public/city/${name}`)]), city = JSON.parse(files[0][1]), { roofs } = city, LEVELS = ["blocks", "houses", "roofs"];
const inFolder = (at, levels) => levels.flatMap(level => readdirSync(new URL(`../../public/city/${at}/${level}`, import.meta.url)).sort().map(file => ({ level, file, name: file.replace(".json", ""), body: read(`../../public/city/${at}/${level}/${file}`) }))), squares = inFolder(roofs.at, LEVELS), grounds = inFolder(city.ground.at, ["ground"]);

test("what's in public/city is what the build wrote down, and nothing else; every source is in the public domain, a public record, or our own", () => {
  assert.deepEqual(files.map(([name, body]) => [name, createHash("sha256").update(body).digest("hex")]), Object.entries(record.files).map(([name, { sha256 }]) => [name, sha256]));
  for (const [name, source] of Object.entries(record.from)) assert.ok(/^PDDL|^Public record: may be used by anyone/.test(source.licence) || source.who.startsWith("ontheway"), name);
  assert.deepEqual(readdirSync(new URL("../../public/city", import.meta.url)).filter(name => !name.startsWith(".")).sort(), [roofs.at, city.ground.at, "middle.json"].sort(), "no older roofs are left behind: a build carries all of public/");
  for (const [part, its, { at }] of [["roofs", squares, roofs], ["ground", grounds, city.ground]]) {
    const mark = createHash("sha256"); for (const { level, file, body } of [...its].sort((a, b) => `${a.level}/${a.file}` < `${b.level}/${b.file}` ? -1 : 1)) mark.update(`${level}/${file}\0`).update(body).update("\0");
    const digest = mark.digest("hex"); assert.equal(digest, record[part].sha256); assert.equal(at, digest.slice(0, 10), "the folder is named by what's in it, so a phone may keep it for good"); assert.equal(its.length, record[part].files);
  }
});

test("the ground reads as lines of points, each file only what lies in it, and together they cover the drawing", () => {
  assert.deepEqual(city.origin, ORIGIN, "the same middle as the lights'");
  assert.deepEqual(grounds.map(({ name }) => name.replace("_", ",")).sort(), city.ground.of.split(" ").sort(), "the middle names every square there is");
  const all = [], { size } = city.ground;
  for (const { name, body } of [{ name: "middle", body: files[0][1] }, ...grounds]) {
    const its = JSON.parse(body), [i, j] = name.split("_").map(Number), [x0, y0, x1, y1] = name === "middle" ? city.box : [i * size, j * size, (i + 1) * size, (j + 1) * size];
    for (const [key, text] of [["water", its.water], ["parks", its.parks], ...Object.entries(its.streets ?? {})]) {
      if (!text) continue;
      const lines = readLines(text, city.step);
      assert.ok(lines.length && lines.every(line => line.length > 1 && line.every(point => point.length === 2 && point.every(Number.isFinite))), `${name} ${key}`);
      if (key !== "water") assert.ok(lines.every(line => line.every(([x, y]) => x >= x0 - 2 && x <= x1 + 2 && y >= y0 - 2 && y <= y1 + 2)), `${name} ${key} stays in its square`); // a pond is whole in each square it touches: cut, its shore would run along the edge
      all.push(...lines.flat());
    }
  }
  const [xs, ys] = [0, 1].map(axis => all.map(point => point[axis]));
  assert.ok(Math.min(...xs) < EDGE.x0 && Math.max(...xs) > EDGE.x1 && Math.min(...ys) < EDGE.y0 && Math.max(...ys) > EDGE.y1);
});

test("past the city line there are streets, parks and water too: Harvard Square, Fresh Pond, Davis, Coolidge Corner, Revere Beach", () => {
  const near = ([lat, lng], key, far) => { const x = (lng - ORIGIN[1]) * 82160, y = (ORIGIN[0] - lat) * 111195, { size } = city.ground, [i, j] = [x, y].map(at => Math.floor(at / size)), its = x > city.box[0] && x < city.box[2] && y > city.box[1] && y < city.box[3] ? city : JSON.parse(grounds.find(({ name }) => name === `${i}_${j}`).body);
    return (key === "streets" ? Object.values(its.streets) : [its[key]]).flatMap(text => readLines(text, city.step)).flat().filter(([a, b]) => Math.hypot(a - x, b - y) < far).length; };
  for (const at of [[42.3734, -71.1190], [42.3967, -71.1224], [42.3425, -71.1212], [42.3885, -71.0170]]) assert.ok(near(at, "streets", 300) > 12, `${at}`);
  assert.ok(near([42.3835, -71.1500], "water", 700) > 12, "Fresh Pond is water, in the reservation round it"); assert.ok(near([42.3835, -71.1500], "parks", 900) > 12);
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

const rings = key => readLines(city[key], city.step), long = ([ax, ay], [bx, by]) => Math.hypot(bx - ax, by - ay);
test("nearer never shows fewer houses: wherever a square has two grades, each has the other's roofs, but for small sheds, which aren't drawn from further off", () => {
  const roof = ({ rings }) => rings.reduce((sum, ring, i) => sum + (i ? -1 : 1) * Math.abs(ring.reduce((twice, [x, y], k) => { const [a, b] = ring[(k + 1) % ring.length]; return twice + x * b - a * y; }, 0)) / 2, 0);
  const grade = level => new Map(squares.filter(square => square.level === level).map(({ name, body }) => { const { size, step } = roofs[level]; return [name, readRoofs(JSON.parse(body).roofs, step, ...name.split("_").map(Number), size).reduce((sum, house) => sum + roof(house), 0)]; }));
  const houses = grade("houses"), fine = grade("roofs");
  for (const [name, area] of fine) assert.ok(area > (houses.get(name) ?? 0) * .9 && (area < 5000 || houses.get(name) > area * .8), `${name}: ${Math.round(area)} m² of roofs from close by, ${Math.round(houses.get(name) ?? 0)} from further off`);
});

test("the coarser shore, for the haze along it, never leaves the shore", () => {
  for (const ring of rings("water")) { const kept = new Set(sparse(ring)); let last = ring[0]; for (const point of ring) { if (kept.has(point)) last = point; assert.ok(long(last, point) < 80); } }
});

test("a phone gets the middle in 52 KB, a square of ground in 12, and the roofs of a kilometre or two in 28 at most", () => {
  const packed = body => gzipSync(body, { level: 9 }).length;
  assert.ok(packed(files[0][1]) < 52_000); for (const { name, body } of grounds) assert.ok(packed(body) < 12_000, name);
  for (const { level, name, body } of squares) assert.ok(packed(body) < 28_000, `${level} ${name}`);
});
