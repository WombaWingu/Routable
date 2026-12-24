import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readQuery, resolveStops, stopsOf } from "./curated.mjs";

// A walk whose Google parts can't be read: touching a stop's position, hours or type, or the walk's line, throws.
const GOOGLE = ["lat", "lng", "point", "hours", "primaryType", "priceLevel", "address"];
const sealed = (object, keys) => { for (const key of keys) Object.defineProperty(object, key, { enumerable: true, get() { throw new Error(`read Google's ${key}`); } }); return object; };
const stop = (placeId, name, query) => sealed({ placeId, name, query, note: "" }, GOOGLE);
const walks = { plans: [sealed({ slug: "made-up", name: "A made-up walk", stops: [
  stop("ChIJpastry", "Made-up Pastry", "Made-up Pastry, 300 Hanover St, Boston, MA"),
  stop("ChIJcommon", "Made-up Common", "Made-up Common Visitor Center, 139 Tremont St, Boston, MA"),
  stop("ChIJbooks", "Made-up Books", "Made-up Books, Boston, MA"),
  stop("ChIJtwice", "Invented Pizza", "Invented Pizza, Boston, MA"),
  stop("ChIJlong", "Long Made-up Street", "Long Made-up Street, Boston, MA"),
  stop("ChIJshort", "Short Made-up Street", "Short Made-up Street, Beacon Hill, Boston, MA"),
  stop("ChIJcamb", "Made-up Cambridge Café", "Made-up Cambridge Café, 1 Made St, Cambridge MA"),
  stop("ChIJchoice", "Made-up Square coffee", "Made-up Square, Boston, MA"),
] }, ["route", "walkMeters"])] };
const sources = {
  overture: [
    { key: "overture:p", name: "Made-up Pastry", at: [42.36427, -71.05438], street: "300 Hanover St", town: "Boston", hood: "North End", conf: 0.99 },
    { key: "overture:b", name: "Made-up Books", at: [42.355, -71.06], street: "9 West St", town: "Boston", hood: "Downtown", conf: 0.99 },
    { key: "overture:z1", name: "Invented Pizza", at: [42.30, -71.06], street: null, town: "Boston", hood: "Dorchester", conf: 0.99 },
    { key: "overture:z2", name: "Invented Pizza", at: [42.35, -71.13], street: null, town: "Boston", hood: "Brighton", conf: 0.99 },
    { key: "overture:c", name: "Made-up Cambridge Cafe", at: [42.37, -71.11], street: "1 Made St", town: "Cambridge", hood: null, conf: 0.98 },
  ],
  city: [{ key: "open-space:Made-up Common", name: "Made-up Common", at: [42.355, -71.066], kind: "big_park", layer: "open space" }],
  addresses: [{ full_address: "300 Hanover St", mailing_neighborhood: "Boston", POINT_X: "-71.0543768", POINT_Y: "42.3642654" }],
  streets: new Map([["long made-up st", [{ metres: 1500, at: [42.35, -71.08], hoods: ["boston"] }]], ["short made-up st", [{ metres: 120, at: [42.358, -71.068], hoods: ["beacon hill"] }, { metres: 90, at: [42.29, -71.06], hoods: ["dorchester"] }]]]),
};

test("only a stop's id, name and the research's words are read: never Google's position, hours, type or the walk's line", () => {
  const stops = stopsOf(walks);
  assert.equal(stops.length, 8);
  assert.deepEqual(Object.keys(stops[0]).sort(), ["name", "placeId", "queries", "walks"]);
  assert.doesNotThrow(() => resolveStops(stops, sources));
});

test("the real walks can be read that way too, and each place once", () => {
  const routes = JSON.parse(readFileSync(new URL("../../public/routes.json", import.meta.url), "utf8"));
  for (const walk of routes.plans) { sealed(walk, ["route"]); walk.stops.forEach(s => sealed(s, ["lat", "lng", "point"])); }
  const stops = stopsOf(routes);
  assert.equal(stops.filter(s => s.placeId).length, new Set(routes.plans.flatMap(w => w.stops.map(s => s.placeId)).filter(Boolean)).size);
});

test("where each made-up stop is, and by what evidence; what's ambiguous stays unresolved", () => {
  const got = Object.fromEntries(resolveStops(stopsOf(walks), sources).map(r => [r.placeId, r]));
  assert.deepEqual([got.ChIJpastry.by, got.ChIJpastry.key, got.ChIJpastry.at], ["address", "overture:p", [42.36427, -71.05438]], "the city's address point, and Overture's place of that name at it");
  assert.deepEqual([got.ChIJcommon.by, got.ChIJcommon.key], ["open space", "open-space:Made-up Common"], "a public place by the city's own name for it");
  assert.equal(got.ChIJbooks.key, "overture:b", "no address, but only one of that name in Boston");
  assert.match(got.ChIJtwice.unresolved, /more than one/, "two of that name and no address: a person chooses");
  assert.equal(got.ChIJtwice.at, null);
  assert.match(got.ChIJlong.unresolved, /km long/);
  assert.equal(got.ChIJshort.by, "street");
  assert.equal(got.ChIJcamb.key, "overture:c", "outside Boston: Overture's at the same address");
  assert.ok(got.ChIJchoice.unresolved, "a stop that's a choice of places isn't one place");
});

test("what the research wrote is read into name, address and town", () => {
  assert.deepEqual(readQuery("Mike's Pastry, 300 Hanover St, Boston, MA"), { name: "Mike's Pastry", street: "300 hanover st", area: null, town: "boston", inBoston: true });
  assert.deepEqual(readQuery("Chilacates, 658 Centre St, Jamaica Plain, Boston, MA"), { name: "Chilacates", street: "658 centre st", area: "Jamaica Plain", town: "boston", inBoston: true });
  assert.equal(readQuery("Saigon Babylon, 907 Main St Floor 5, Cambridge MA").street, "907 main st");
  assert.deepEqual(readQuery("10 Summer St, Boston, MA").name, null);
  assert.equal(readQuery("Cambridge Common, Cambridge, MA 02138").town, "cambridge");
});

test("a strip is no one point, and a stop more than 250 m from the street its words name is somewhere else", () => {
  const strip = { key: "open-space:Made-up Harborwalk", name: "Made-up Harborwalk", at: [42.35, -71.05], kind: "square", layer: "open space", hood: "Downtown", span: 700, width: 12 };
  const lawn = { key: "open-space:Made-up Lawn", name: "Made-up Lawn", at: [42.352, -71.06], kind: "park", layer: "open space", hood: "Downtown", span: 600, width: 160 };
  const stops = [{ placeId: "a", name: "Made-up Harborwalk", queries: ["Made-up Harborwalk, Boston, MA"], walks: [] }, { placeId: "b", name: "Made-up Lawn", queries: ["Made-up Lawn, Boston, MA"], walks: [] },
    { placeId: "c", name: "Made-up Lawn crossing", queries: ["Made-up Lawn, Made St, Boston MA"], walks: [] }];
  const got = resolveStops(stops, { overture: [], city: [strip, lawn], addresses: [], streets: new Map(), streetLines: new Map([["made st", [[[42.36, -71.07], [42.361, -71.07]]]]]) });
  assert.match(got[0].unresolved, /a strip 700 m long/);
  assert.equal(got[1].key, "open-space:Made-up Lawn", "a big lawn's middle stands for it");
  assert.match(got[2].unresolved, /m from Made St, where the walk's own words put it/);
});
