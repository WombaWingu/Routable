// The made-up Boston the tests and the map work run on: e2e/fixtures/places.json, in the very format of the real list
// (lib/open-places.mjs reads both). Every name and position here is invented: near a neighborhood, at no real door. A few
// stand for stops of our walks (`same`), so a walk known by Google's ids finds a position of ours.
//   node scripts/places/fixture.mjs      (writes the file; the same every time)
import { writeFileSync } from "node:fs";
import { KINDS, week } from "./kinds.mjs";

// Rough middles of neighborhoods, from general knowledge of the map, and nothing read from our walks.
const AT = { "North End": [42.3650, -71.0545], Downtown: [42.3555, -71.0605], "Back Bay": [42.3505, -71.0800], "South End": [42.3420, -71.0730],
  Fenway: [42.3440, -71.0990], "Jamaica Plain": [42.3100, -71.1140], Roxbury: [42.3250, -71.0840], Dorchester: [42.2980, -71.0640],
  Mattapan: [42.2680, -71.0930], "Hyde Park": [42.2560, -71.1240], "East Boston": [42.3700, -71.0390], "South Boston": [42.3350, -71.0480], Roslindale: [42.2870, -71.1290] };
const CHECKED = "2026-12-22";
// name, kind, neighborhood, trust ("c" confirmed, "k" checked, "l" listed), on the city's food list since, anything of its own
const ROWS = [
  ["Saint Ilario Cannoli Works", "bakery", "North End", "k", 1962, { address: "1 Invented Way", facts: { food: 1, lively: 0.8, cost: 8, visitTime: 20 } }],
  ["Pignoli Pastry Room", "bakery", "North End", "k", 1978, { facts: { food: 1, lively: 0.6, cost: 8, visitTime: 20 } }],
  ["Paul's Lantern Square", "square", "North End", "c", 0],
  ["Trattoria Fittizia", "cuisine", "North End", "c", 1994],
  ["Brass Kettle Café", "cafe", "Downtown", "c", 2011],
  ["Old Ledger Books", "bookshop", "Downtown", "k", 0, { facts: { culture: 0.7, shopping: 0.9, cost: 0, visitTime: 30 } }],
  ["Thimble Hill Burying Ground", "burying_ground", "Downtown", "k", 0, { hours: week(9, 16), facts: { history: 1, architecture: 0.5, cost: 0, visitTime: 20 } }],
  ["Jade Steam Dumplings", "cuisine", "Downtown", "c", 2015],
  ["Lamplighter Bar", "bar", "Downtown", "c", 2004],
  ["Mapmakers' Hall", "landmark", "Downtown", "c", 0],
  ["The Gardener's Pond", "big_park", "Back Bay", "k", 0, { facts: { nature: 1, culture: 0.5, cost: 0, visitTime: 30 } }],
  ["Bayside Oyster Counter", "seafood", "Back Bay", "c", 2009],
  ["Copperplate Gallery", "gallery", "Back Bay", "c", 0, { access: "walk-in", site: "https://example.org/copperplate" }],
  ["Groove Vinyl Exchange", "records", "Back Bay", "c", 0],
  ["Ironwood Steak Room", "steakhouse", "Back Bay", "c", 1999],
  ["Griddle Corner Diner", "breakfast", "South End", "c", 1987],
  ["Fountain Row Ice Cream", "sweets", "South End", "c", 2018],
  ["Lindenrow Green", "park", "South End", "c", 0],
  ["Kilnworks Studios", "gallery", "South End", "c", 0],
  ["Night Owl Records", "records", "South End", "l", 0],
  ["Courtyard Museum of Paintings", "art_museum", "Fenway", "k", 0, { access: "admission", facts: { architecture: 1, culture: 1, nature: 0.5, cost: 22, visitTime: 90 } }],
  ["Marigold Rose Walk", "park", "Fenway", "c", 0],
  ["Lantern Noodle Bar", "cuisine", "Fenway", "c", 2016],
  ["Pond Side Boathouse Green", "big_park", "Jamaica Plain", "c", 0],
  ["Ocotillo Taqueria", "quick", "Jamaica Plain", "c", 2008],
  ["Paper Lantern Books", "bookshop", "Jamaica Plain", "c", 0],
  ["Fernhollow Wild", "wild", "Jamaica Plain", "c", 0],
  ["Pine Grove Bowl", "bowling", "Jamaica Plain", "c", 0],
  ["Larkspur Branch Library", "library", "Roxbury", "c", 0, { hours: { periods: [...week(10, 18, [1, 3, 4]).periods, ...week(12, 20, [2]).periods, ...week(9, 17, [5, 6]).periods] } }],
  ["Cobble Fort Green", "park", "Roxbury", "c", 0],
  ["Sunfire Patties", "quick", "Roxbury", "c", 2003],
  ["Kettlebrook Coffee", "cafe", "Roxbury", "c", 2020],
  ["Quarrystone Heritage House", "history_museum", "Roxbury", "c", 0],
  ["Lotus Lane Pho", "cuisine", "Dorchester", "c", 2001],
  ["Juniper Hill Bakery", "bakery", "Dorchester", "c", 2012],
  ["Gullwing Beach", "beach", "Dorchester", "c", 0],
  ["Wrenfield Branch Library", "library", "Dorchester", "c", 0, { hours: { periods: [...week(10, 18, [1, 2, 4]).periods, ...week(12, 20, [3]).periods, ...week(9, 17, [5, 6]).periods] } }],
  ["Heronbend River Park", "big_park", "Dorchester", "c", 0],
  ["Tin Roof Pizza", "pizza", "Dorchester", "c", 1996],
  ["Saffron Market Stall", "food_shop", "Dorchester", "c", 0],
  ["Lamplit Stage House", "stage", "Dorchester", "c", 0],
  ["Kestrel Lookout Green", "park", "Dorchester", "c", 0],
  ["Allspice Jerk Kitchen", "cuisine", "Mattapan", "c", 2010],
  ["Sugarloaf Donuts", "donuts", "Mattapan", "c", 2014],
  ["Cattail Meadow Wild", "wild", "Mattapan", "c", 0],
  ["Thistledown Branch Library", "library", "Mattapan", "c", 0, { hours: { periods: [...week(10, 18, [1, 2, 3]).periods, ...week(12, 20, [4]).periods, ...week(9, 17, [5, 6]).periods] } }],
  ["Ochre Art Room", "gallery", "Mattapan", "c", 0],
  ["Bluefinch Café", "cafe", "Hyde Park", "c", 2017],
  ["Emberline Roast House", "restaurant", "Hyde Park", "c", 1989],
  ["Mossy Ledge Wild", "wild", "Hyde Park", "c", 0],
  ["Hawthorn Common", "park", "Hyde Park", "c", 0],
  ["Glidewell Skating Hall", "skating", "Hyde Park", "c", 0],
  ["Agave Hill Taqueria", "quick", "East Boston", "c", 2006],
  ["Ropewalk Harbor Lawn", "park", "East Boston", "c", 0],
  ["Starling Cinema", "cinema", "East Boston", "c", 0],
  ["Tidewater Chowder House", "seafood", "South Boston", "c", 1985],
  ["Sandpiper Lookout Beach", "beach", "South Boston", "c", 0],
  ["Rindstone Cheese", "food_shop", "Roslindale", "c", 0],
  ["Larchmont Overlook", "big_park", "Roslindale", "l", 0],
  ["Poppyseed Bagels", "bagels", "Roslindale", "c", 2013],
];
// Stops of our walks, by Google's id, that this made-up list knows a position for.
const SAME = { "ChIJs0kxSjWo4okR6109vVboQ64": "Saint Ilario Cannoli Works", "ChIJT6uL2Yhw44kRQC4VpTehlhs": "Pignoli Pastry Room",
  "ChIJ6w6dMZ1w44kR_UV15er0TqU": "Old Ledger Books", "ChIJDXUUlIRw44kRT_pEDqwG790": "Thimble Hill Burying Ground",
  "ChIJu2Argp5w44kRAecWXgt_18s": "The Gardener's Pond", "ChIJSYXWkop544kRvTojD82gxdo": "Courtyard Museum of Paintings" };

const used = {}, round = x => +x.toFixed(5);
const places = ROWS.map(([name, kind, area, t, since, more], i) => {
  const k = used[area] = (used[area] ?? 0) + 1, [lat, lng] = AT[area], turn = k * 2.4; // a small spiral round the middle, ~150 m a step
  const trust = { c: "confirmed", k: "checked", l: "listed" }[t];
  return [9001 + i, name, round(lat + 0.0013 * k * Math.sin(turn)), round(lng + 0.0017 * k * Math.cos(turn)), kind, area, trust, since,
    ...(more || trust === "checked" ? [{ ...more, ...(trust === "checked" && { checkedOn: CHECKED }) }] : [])];
});
const n = name => places.find(row => row[1] === name)[0];
const file = { v: 2, built: "2026-12-24", credits: ["Made up for tests: no real place"], kinds: KINDS, places,
  same: Object.fromEntries(Object.entries(SAME).map(([id, name]) => [id, n(name)])) };
writeFileSync(new URL("../../e2e/fixtures/places.json", import.meta.url), JSON.stringify(file) + "\n");
console.log(`${places.length} made-up places, ${Object.keys(file.same).length} of them standing for stops of our walks`);
