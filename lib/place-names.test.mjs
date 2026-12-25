// Finding a place by the name somebody gave it: which names are one, which file a name is in, and what a file says.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { index, rowsFrom } from "../scripts/places/name-index.mjs";
import { readPlaces } from "./open-places.mjs";
import { coreName, fileOf, findNames, fits, NO_KIND, pack, partsOf } from "./place-names.mjs";
import { placesVisited, unknownNames } from "./visits.mjs";

const folder = new URL("../public/places/names/", import.meta.url), shipped = async url => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(`../public${url}`, import.meta.url), "utf8")) });

test("names that differ only in what kind of place it is, or in the branch, are one; a neighborhood alone is never what's left", () => {
  for (const [a, b] of [["Central Perk Coffee Co", "Central Perk"], ["SNOWPORT", "Snowport Holiday Market"], ["Trillium", "Trillium Restaurant & Taproom"], ["Giacomo’s", "Giacomo's North End"], ["The Trident Booksellers & Cafe", "Trident Booksellers"]]) assert.equal(coreName(a), coreName(b), a);
  assert.equal(coreName("Chinatown Bakery"), "chinatown bakery");
  assert.equal(coreName("The Coffee Shop"), "coffee shop", "nor a word that says only what kind");
  assert.notEqual(coreName("Union Oyster House"), coreName("Union Square"));
});

test("what kind of place a name says has to agree: a market isn't the bar of that name, nor is a café the park", () => {
  assert.deepEqual(["Union Market", "Union Bar & Grille", "Copper Kettle Coffee Co", "The Copper Kettle"].map(partsOf), [{ core: "union", kind: "market" }, { core: "union", kind: "bar grill" }, { core: "copper kettle", kind: "coffee" }, { core: "copper kettle", kind: "" }]);
  const one = (a, b) => { const [x, y] = [a, b].map(partsOf); return x.core === y.core && fits(x.core, x.kind, y.kind) && fits(x.core, y.kind, x.kind); };
  for (const [a, b] of [["Union", "Union Bar & Grille"], ["Flour Bakery", "Flour Bakery + Cafe"], ["Copper Kettle Restaurant", "Copper Kettle Grille"]]) assert.ok(one(a, b), `${a}, ${b}`);
  for (const [a, b] of [["Union Market", "Union Bar & Grille"], ["Union Cafe", "Union Tavern"], ["Copper Kettle Shop", "Copper Kettle Diner"]]) assert.ok(!one(a, b), `${a}, ${b}`);
  assert.deepEqual([fits("boston common", NO_KIND, "coffee"), fits("boston common", NO_KIND, NO_KIND)], [false, true]);
});

test("a word that says only what a place is leads nowhere, though some business goes by it", async () => {
  assert.equal((await findNames(["Home", "The Park", "dog park", "Viewpoint", "Pizza", "Dropped pin", "constructor", ""], { fetcher: shipped })).size, 0);
});

test("a name one place goes by leads there; one of several gives them all; one of many says nothing; a known park outranks a stray point of its name", () => {
  const at = (lat, lng) => [lat, lng], row = (name, spot, more = {}) => ({ name, at: spot, sure: .9, sells: true, ...more });
  const said = index([row("Copper Kettle Cafe", at(42.35, -71.06)), row("Copper Kettle", at(42.3502, -71.0601)), row("Two Doors", at(42.35, -71.06)), row("Two Doors Bakery", at(42.37, -71.11)),
    ...Array.from({ length: 7 }, (_, i) => row("Everywhere Coffee", at(42.3 + i / 100, -71.1))), row("Fern Garden", at(42.354, -71.07), { sells: false, sure: 3, n: 7, only: true }), row("Fern Garden", at(42.34, -71.09), { sells: false }), row("Fern Garden Cafe", at(42.33, -71.08))]);
  assert.deepEqual(said.get("copper kettle"), pack(at(42.35, -71.06)), "two sources a few doors apart are one place");
  assert.deepEqual([said.get("two doors"), said.get("two doors|bakery")], [pack(at(42.35, -71.06)), pack(at(42.37, -71.11))], "each under the kind its name says");
  assert.equal(said.has("everywhere"), false);
  assert.deepEqual([said.get("fern garden|="), said.get("fern garden|cafe")], [7, pack(at(42.33, -71.08))], "and the café of that name isn't the garden");
});

test("a phone asks only for the files its names are in, once each; one that can't be had leaves its names unknown and is asked for again", async () => {
  const asked = []; let down = true;
  const fetcher = async url => { asked.push(url); if (down) throw new Error("no signal"); return shipped(url); };
  assert.equal((await findNames(["Neptune Oyster"], { fetcher })).size, 0);
  down = false;
  const found = await findNames(["Neptune Oyster", "neptune oyster bar", "Nobody Knows This One"], { fetcher });
  assert.equal(found.size, 2, "both ways of writing it"); assert.equal(asked.length, 1 + new Set([fileOf("neptune oyster"), fileOf("nobody knows this one")]).size);
  await findNames(["Neptune Oyster"], { fetcher }); assert.equal(asked.length, 1 + new Set([fileOf("neptune oyster"), fileOf("nobody knows this one")]).size, "and kept");
});

test("the 256 files: every name in its own file, every place round Boston, none of them large", () => {
  const files = readdirSync(folder).sort(); let names = 0;
  assert.deepEqual(files, Array.from({ length: 256 }, (_, i) => `${i.toString(16).padStart(2, "0")}.json`));
  for (const file of files) {
    const body = readFileSync(new URL(file, folder)), entries = Object.entries(JSON.parse(body)); names += entries.length;
    for (const [core, its] of entries) assert.ok(`${fileOf(core.split("|")[0])}.json` === file && (Number.isInteger(its) || its.length < 13 && its.every((n, i) => n > 0 && n <= (i % 2 ? 3300 : 2360))), `${file} ${core} ${its}`);
    assert.ok(gzipSync(body, { level: 9 }).length < 4000, file);
  }
  assert.ok(names > 18_000, `${names}`);
});

test("who only has their own name for a sign is left out: a trainer, a photographer or an artist listed at home isn't a place", () => {
  const path = ["food_and_drink"], at = { lat: 42.35, lng: -71.06, conf: .9 }, kept = (name, more = {}) => rowsFrom({ list: { places: [], lights: new Map() }, plans: [], overture: [{ name, path, kind: "restaurant", ...at, ...more }] }).some(row => row.name === name);
  for (const name of ["Ada Example", "Example, Ada", "Ada B. Example", "Ada Example Studio", "Zed Example MSW", "Example Law Office", "Zed Example Photography", "Coach Zed", "Example Rose Marie", "Chef Z Example", "Ada Example Boston", "Copper Kettle LLC", "Z Example"]) assert.ok(!kept(name), name); // made up; the source has such rows under "restaurant" and "park"
  for (const name of ["Mike's Pastry", "Grace Church", "Paul Revere House", "Jordan Hall", "Bobby from Boston", "Whitney + Winston", "Rob Jack's", "Mary Chung Restaurant", "Griffin Museum of Photography"]) assert.ok(kept(name), name);
  for (const kind of ["fitness_trainer", "camera_and_photography_store", "social_or_community_service", undefined]) assert.ok(!kept("Copper Kettle", { path: kind ? ["services", kind] : [], kind }), kind);
  assert.ok(!kept("Copper Kettle", { path: ["arts_and_entertainment", "art_gallery"], kind: "art_gallery" })); assert.ok(kept("Copper Kettle Gallery", { path: ["arts_and_entertainment", "art_gallery"], kind: "art_gallery" }));
  assert.ok(!kept("The North End"), "a neighborhood's name is the neighborhood's");
  assert.ok(!kept("Copper Kettle", { conf: .4, datasets: ["meta"] })); assert.ok(!kept("Copper Kettle", { datasets: ["BrightQuery"] })); assert.ok(kept("Copper Kettle", { datasets: ["BrightQuery"], site: "https://copper.example" }));
});

// The two together, with the files as they ship: what gets a light, and what mustn't.
const real = readPlaces(JSON.parse(readFileSync(new URL("../public/places/boston.json", import.meta.url), "utf8")));
async function litOn(names) {
  const id = "logged:day", completions = [{ id, walkId: id, title: "A day", category: "Logged excursion", completedAt: "2026-11-14T17:00:00Z", stops: names.length }], walks = [{ id, stops: names.map((name, i) => ({ name, placeId: `google-${i}` })) }];
  const found = await findNames(unknownNames(completions, walks, real), { fetcher: shipped });
  return placesVisited(completions, walks, { ...real, found }).filter(place => place.point).map(({ name, area }) => `${name}, ${area}`);
}
test("names as people write them lead home where the walk bears them out; one nobody knows doesn't", async () => {
  assert.deepEqual(await litOn(["SNOWPORT", "Yankee Lobster", "Viewpoint"]), ["SNOWPORT, Seaport", "Yankee Lobster, Seaport"]);
  assert.deepEqual(await litOn(["Trident Booksellers", "The Newbury Comics"]), ["Trident Booksellers, Back Bay", "The Newbury Comics, Back Bay"]);
});
test("a neighborhood or a square is about where the app's own map has it, and a café isn't the park it's named after", async () => {
  assert.deepEqual(await litOn(["Harvard Square", "Harvard Book Store", "Brattle Theatre"]), ["Harvard Square, Cambridge", "Harvard Book Store, Cambridge", "Brattle Theatre, Cambridge"]);
  assert.ok(!(await litOn(["Boston Common Coffee Co.", "Trinity Church Boston", "Newbury Comics"])).includes("Boston Common Coffee Co., Downtown"));
});
test("a day in another city lights nothing in Boston, however famous its places", async () => {
  for (const day of [["Katz's Delicatessen", "Central Park", "The Met", "Joe's Pizza", "Strand Bookstore", "Blue Note", "Shake Shack", "High Line", "Chelsea Market"], ["Millennium Park", "Lou Malnati's Pizzeria", "Art Institute of Chicago", "Navy Pier", "Intelligentsia Coffee"],
    ["Borough Market", "Tate Modern", "Dishoom", "Hyde Park", "The Globe", "Monmouth Coffee"], ["Reading Terminal Market", "Independence Hall", "Liberty Bell", "Rittenhouse Square", "La Colombe Coffee"], ["Union Market", "Eastern Market", "Lincoln Memorial", "Georgetown Cupcake"], ["Levain Bakery", "Magnolia Bakery", "Central Park"], ["Chinatown", "Downtown", "Union Station"], ["West End", "North End", "Little Italy"], ["Juice bar", "Tunnel", "Farmers market"]]) assert.deepEqual(await litOn(day), [], day[0]);
});
