import assert from "node:assert/strict";
import test from "node:test";
import { listMatches } from "./more-walks.mjs";
import { localPlaceMatches, mergePlaceResults, MAX_RESULTS } from "./place-search.mjs";

const places = [
  { placeId: "a", name: "Mike's Pastry", address: "300 Hanover St", lat: 1, lng: 2, popularity: 3, primaryType: "bakery" },
  { placeId: "b", name: "Modern Pastry", address: "257 Hanover St", lat: 1, lng: 2, popularity: 1 },
  { placeId: "c", name: "Café Vittoria", address: "290 Hanover St", lat: 1, lng: 2, popularity: 1 },
];

test("finds our stops by name, ignoring apostrophes, accents and case", () => {
  assert.deepEqual(localPlaceMatches(places, "mikes pastry").map(p => p.placeId), ["a"]);
  assert.deepEqual(localPlaceMatches(places, "pastry").map(p => p.placeId), ["a", "b"], "more walks first");
  assert.deepEqual(localPlaceMatches(places, "cafe vit").map(p => p.placeId), ["c"]);
  assert.deepEqual(localPlaceMatches(places, "  "), []);
  assert.equal(localPlaceMatches(places, "pastry")[0].onWalks, 3);
  assert.equal(localPlaceMatches(places, "pastry")[0].primaryType, "bakery", "its marker and its card's drawing go by it");
});

test("our stops come first, no repeats, capped", () => {
  const local = localPlaceMatches(places, "pastry");
  const google = [{ placeId: "a", name: "Mike's Pastry" }, ...Array.from({ length: 8 }, (_, i) => ({ placeId: `g${i}`, name: `Pastry ${i}` }))];
  const merged = mergePlaceResults(local, google);
  assert.equal(merged.length, MAX_RESULTS);
  assert.deepEqual(merged.slice(0, 3).map(p => p.placeId), ["a", "b", "g0"]);
});

test("search reaches the whole city, Mattapan and Hyde Park too, and nothing far off comes in with them", async () => {
  const { BOSTON_AREA, inOurArea } = await import("./place-search.mjs");
  // Boston's southern tip, by the city's own outline (City of Boston outline, water excluded, PDDL): 42.2279, near Readville
  assert.ok(BOSTON_AREA.south <= 42.2279, "Readville, Hyde Park, Mattapan and Lower Mills are inside");
  assert.deepEqual([BOSTON_AREA.north, BOSTON_AREA.east, BOSTON_AREA.west], [42.43, -70.99, -71.19], "north, east and west as they were");
  for (const where of ["Boston, MA, USA", "Hyde Park, MA, USA", "Mattapan, MA, USA", "Dorchester Center, Boston, MA, USA", "Readville, MA, USA", "Cambridge, MA, USA", "Boston, MA (mock)", ""])
    assert.equal(inOurArea({ detail: where }), true, where);
  for (const where of ["Milton, MA, USA", "Dedham, MA, USA", "Quincy, MA, USA", "Blue Hill Ave, Milton, MA, USA", "Needham, MA, USA"])
    assert.equal(inOurArea({ detail: where }), false, `${where}: the wider box takes in the towns south of the city; they don't come in`);
});

test("our own list is searched too: what kind of place it is and where, never one we may not suggest, never one of our walks' twice", () => {
  const place = (n, name, more) => ({ placeId: `otw_${n}`, name, lat: 42.3, lng: -71.06, say: "Café", area: "Dorchester", primaryType: "cafe", trust: "confirmed", access: "walk-in", address: "", popularity: 0, ...more });
  const places = [place(1, "Copper Kettle"), place(2, "Kettle and Stone", { trust: "listed" }), place(3, "Kettle Works", { access: "outside" }), place(4, "The Kettle", { trust: "checked", area: null }), place(5, "Kettle Pond")];
  const list = { places, own: new Map([["google-id", "otw_5"]]) };
  assert.deepEqual(listMatches(list, "kettle", "preview").map(({ placeId, detail, source }) => [placeId, detail, source]), [["otw_4", "Café", "list"], ["otw_1", "Café in Dorchester", "list"]]);
  assert.deepEqual(listMatches(list, "kettle", "checked").map(result => result.placeId), ["otw_4"]);
  assert.deepEqual([listMatches(null, "kettle", "preview"), listMatches(list, "kettle", "off")], [[], []]);
  const two = { ...list, places: [{ ...list.places[0], placeId: "otw_8", name: "Common Craft South Boston" }, { ...list.places[0], placeId: "otw_9", name: "The Boston Common Room" }] };
  assert.deepEqual(listMatches(two, "boston common", "preview").map(({ name }) => name), ["The Boston Common Room"], "the words in the order you typed them");
});

test("our own list never takes the last two rows from what Google finds", () => {
  const some = (n, source) => Array.from({ length: n }, (_, i) => ({ placeId: `${source}${i}`, source })), kinds = (walks, list, google) => mergePlaceResults([...some(walks, "walks"), ...some(list, "list")], some(google, "google")).map(({ source }) => source[0]).join("");
  assert.deepEqual([kinds(4, 3, 5), kinds(3, 3, 5), kinds(1, 3, 5), kinds(0, 3, 5), kinds(0, 3, 0)], ["wwwwgg", "wwwlgg", "wlllgg", "lllggg", "lll"]);
});
