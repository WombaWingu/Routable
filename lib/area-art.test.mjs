import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { CITIES, NEIGHBORHOODS } from "./area-labels.mjs";
import { sceneFor, sceneForArea, sceneForPlace } from "./area-art.mjs";

test("every area the app can name, and every kind of place, has a drawing that exists", async () => {
  const art = await readFile(new URL("../app/boston-art.jsx", import.meta.url), "utf8");
  const drawn = new Set([...art.matchAll(/^  (\w+): \(\) => /gm)].map(match => match[1]));
  for (const { name } of [...NEIGHBORHOODS, ...CITIES]) {
    assert.notEqual(sceneForArea(name), "harbor", `${name} has its own scene`);
    assert.ok(drawn.has(sceneForArea(name)), `${name}: ${sceneForArea(name)}`);
  }
  for (const place of [{ group: "sweet" }, { group: "food" }, { primaryType: "wine_bar" }, { primaryType: "book_store" }, { group: "unheard-of" }, {}, undefined]) {
    assert.ok(drawn.has(sceneForPlace(place)), JSON.stringify(place));
  }
});

test("a place is drawn by its kind; one of no kind we know, by its neighborhood", () => {
  const northEnd = [42.3647, -71.0542];
  assert.equal(sceneFor({ primaryType: "bakery", point: northEnd }), "cup");
  assert.equal(sceneFor({ primaryType: "hotel", point: northEnd }), "steeple");
  assert.equal(sceneFor({ point: northEnd }), "steeple");
  assert.equal(sceneFor({ primaryType: "museum" }), "palazzo");
  assert.equal(sceneFor(undefined), "customhouse", "nothing known yet: the city");
});
