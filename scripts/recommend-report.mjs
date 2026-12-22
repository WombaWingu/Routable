// Runs the recommender (lib/itinerary.mjs) on the walks and places we have, beside today's suggestions, with timings.
//   node scripts/recommend-report.mjs [public/routes.json | plans.enriched.json]
// Reads that file only: no network, no database, nothing written.
import { readFileSync } from "node:fs";
import { DEFAULTS, filterPlaces, generateItineraries, recommendItineraries, selectDiverseItineraries } from "../lib/itinerary.mjs";
import { placesFrom, walksFromStart } from "../lib/itinerary-data.mjs";
import { normalizeRoutePayload } from "../lib/routes.mjs";
import { buildSuggestData, routesFromStart } from "../lib/suggest-data.mjs";
import { walkMinutes } from "../lib/suggest.mjs";

const file = process.argv[2] ?? "public/routes.json";
const when = new Date("2026-11-21T19:00:00Z"); // a Saturday, 2 pm in Boston, as the tests use
const STARTS = { "Boston Common": [42.355, -71.0655], "North End": [42.3641, -71.0542], "Harvard Square": [42.3734, -71.1189], "Seaport": [42.3519, -71.0446] };
const data = buildSuggestData(normalizeRoutePayload(JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8")), when));
const walking = (a, b) => walkMinutes(a.lat, a.lng, b.lat, b.lng);
const timed = (run, times = 15) => { // the median, after two warm-ups
  const all = Array.from({ length: times + 2 }, () => { const t = performance.now(); run(); return performance.now() - t; }).slice(2).sort((a, b) => a - b);
  return `${all[times >> 1].toFixed(1)} ms`;
};
const line = walk => `${walk.stops.map(stop => stop.name).join(" → ")} (${walk.durationMin} min, ${walk.walkMin} on foot, score ${walk.score.toFixed(3)})`;

const inputs = placesFrom({ point: STARTS["Boston Common"] }, data.places, when);
const kinds = Object.groupBy(inputs, place => place.category ?? "no kind");
console.log(`${file}: ${data.places.length} places with an ID, ${data.places.filter(place => place.hours).length} with hours`);
console.log(`Kinds: ${Object.entries(kinds).map(([kind, places]) => `${kind} ${places.length}`).join(", ")}\n`);

for (const [name, point] of Object.entries(STARTS)) {
  const start = { point }, pool = filterPlaces(placesFrom(start, data.places, when), DEFAULTS.constraints);
  console.log(`${name}: ${pool.length} places pass the filter`);
  walksFromStart(start, data, when).forEach(walk => console.log(`  new    ${line(walk)}`));
  routesFromStart(start, data, when).forEach(walk => console.log(`  today  ${line(walk)}`));
  console.log(`  time   new ${timed(() => walksFromStart(start, data, when))}, today ${timed(() => routesFromStart(start, data, when))}\n`);
}

console.log("From every place as a start: how far off the first pick begins, and how often it's the same walk");
for (const maxDistance of [2, 1, 0.75, 0.5]) {
  const runs = data.places.map(place => walksFromStart({ point: [place.lat, place.lng], placeId: place.placeId }, data, when, { constraints: { maxDistance } })).filter(walks => walks.length);
  const first = runs.map(walks => walks[0].stops[0].walkMin).sort((a, b) => a - b), all = runs.flat();
  const same = Object.values(Object.groupBy(runs, walks => walks[0].stops.map(stop => stop.placeId).join())).sort((a, b) => b.length - a.length);
  console.log(`  ${maxDistance} mi: ${runs.length} of ${data.places.length} starts get a walk; ${first[first.length >> 1]} min to its first stop (median; most ${first.at(-1)});`
    + ` the commonest first pick is the same for ${same[0].length}; ${all.filter(walk => walk.durationMin > DEFAULTS.constraints.maxTime).length} of ${all.length} run past ${DEFAULTS.constraints.maxTime} min counted from the start`);
}

console.log("Looser limits from Boston Common (placeholder numbers):");
for (const constraints of [{ maxTime: 240 }, { maxTime: 240, maxBudget: 60 }, { maxTime: 480, maxBudget: 1000 }]) {
  const run = () => recommendItineraries(inputs, walking, { constraints });
  const { itineraries, exact } = run();
  console.log(`  ${JSON.stringify(constraints)}: ${timed(run, 5)}, ${exact ? "exact" : "cut short"}, stops ${itineraries.map(item => item.stops.length).join("/")}`);
}

console.log("\nEvery order against the search, the nearest places to Boston Common, up to 4 stops in 240 minutes:");
const near = filterPlaces(inputs, DEFAULTS.constraints).sort((a, b) => a.distance - b.distance);
for (const count of [8, 12, 16]) {
  const places = near.slice(0, count), constraints = { ...DEFAULTS.constraints, maxTime: 240, maxStops: 4 };
  let valid = 0;
  const every = () => { const all = generateItineraries(places, DEFAULTS.preferences, constraints, walking, DEFAULTS.compatibility); valid = all.length; return selectDiverseItineraries(all); };
  const search = () => recommendItineraries(places, walking, { constraints }).itineraries;
  const same = JSON.stringify(every()) === JSON.stringify(search());
  console.log(`  ${places.length} places: ${valid} valid walks, every order ${timed(every, 3)}, search ${timed(search, 3)}, ${same ? "the same picks" : "DIFFERENT PICKS"}`);
}
