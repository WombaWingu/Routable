// The recommender's own facts: a row for every place in the catalogue, whatever the season, and nothing out of range.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULTS } from "./itinerary.mjs";
import { PLACE_FACTS } from "./place-facts.mjs";
import { normalizeRoutePayload } from "./routes.mjs";
import { buildSuggestData } from "./suggest-data.mjs";

const payload = JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8"));
const names = new Map(["2026-11-21", "2026-12-22", "2027-05-21", "2027-08-01"].flatMap(day =>
  buildSuggestData(normalizeRoutePayload(structuredClone(payload), new Date(`${day}T19:00:00Z`))).places.map(place => [place.placeId, place.name])));

test("every place in the catalogue has a row, and no row is for a place we don't have", () => {
  assert.deepEqual([...names.keys()].filter(id => !PLACE_FACTS.has(id)).map(id => `${id} ${names.get(id)}`), []);
  assert.deepEqual([...PLACE_FACTS.keys()].filter(id => !names.has(id)), []);
});

test("each row is a kind the pairing table knows, attributes from 0 to 1, a cost and a stay", () => {
  for (const [id, fact] of PLACE_FACTS) if (fact) {
    const { category, cost, visitTime, ...attributes } = fact;
    assert.ok(DEFAULTS.compatibility[category], `${names.get(id)}: ${category}`);
    assert.equal(Object.keys(attributes).length, 8);
    for (const [key, value] of Object.entries(attributes)) assert.ok(value >= 0 && value <= 1, `${names.get(id)} ${key} ${value}`);
    assert.ok(cost >= 0 && Number.isFinite(cost) && visitTime >= 10 && visitTime <= 180, names.get(id));
  }
});

test("the comment beside a row names the place it's for", () => {
  const source = readFileSync(new URL("./place-facts.mjs", import.meta.url), "utf8").replace(/:\n\s+\[/g, ": [");
  for (const [id, name] of names) {
    const line = source.split("\n").find(item => item.trim().replace(/^"/, "").startsWith(id)) ?? "";
    assert.ok(line.includes(`// ${name}`), `${name}: ${line.slice(-60)}`);
  }
});

test("no two places we'd suggest are the same place under two ids", () => {
  const offered = [...PLACE_FACTS].filter(([, fact]) => fact).map(([id]) => names.get(id));
  assert.deepEqual(offered.filter((name, i) => offered.indexOf(name) !== i), []);
});
