// What the list adds up to, for a person to read: how often the founder's algorithm would show each place, and the numbers,
// each with what it counts out of. Reads the build's private folder and the census block groups; asks nobody.
//   node scripts/places/report.mjs <the build's --out folder> <block groups: { rows: [[lat, lng, residents, neighborhood]] }>
// Writes exposure.json (residents a place would be offered to) and numbers.md beside the list. "Offered" is a model: today's
// engine (lib/itinerary-data.mjs, walksFromStart), started from the middle of every block group at four times of a January week,
// for someone who told us nothing, each walk counted by that block group's residents. Nobody has been to these places.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { walksFromStart } from "../../lib/itinerary-data.mjs";
import { mayRecommend, readPlaces } from "../../lib/open-places.mjs";
import { groupOf, walkMinutes } from "../../lib/suggest.mjs";

const CATEGORY = { restaurant: "restaurant", cuisine: "restaurant", pizza: "restaurant", seafood: "restaurant", steakhouse: "restaurant", breakfast: "restaurant", quick: "restaurant", bar: "restaurant",
  cafe: "cafe", bakery: "cafe", bagels: "cafe", donuts: "cafe", sweets: "cafe", chocolate: "cafe", bubble_tea: "cafe", museum: "museum", art_museum: "museum", history_museum: "museum",
  gallery: "museum", library: "museum", landmark: "museum", park: "park", big_park: "park", beach: "park", wild: "park", burying_ground: "park", cemetery: "park", square: "park",
  bookshop: "neighborhood", records: "neighborhood", vintage: "neighborhood", shop: "neighborhood", food_shop: "neighborhood", street: "neighborhood", place: "neighborhood",
  bowling: "theater", games: "theater", skating: "theater", climbing: "theater", stage: "theater", cinema: "theater" };
export const TIMES = { "Tue 2 pm": "2027-01-12T19:00:00Z", "Fri 7 pm": "2027-01-16T00:00:00Z", "Sat 11 am": "2027-01-16T16:00:00Z", "Sun 5 pm": "2027-01-17T22:00:00Z" };

/** The list as today's engine takes it: what may be suggested in the private preview, with its kind's usual hours where it has none. */
export function engineInput(list, keep = place => mayRecommend(place, "preview")) {
  const places = list.places.filter(keep).map(p => ({ placeId: p.placeId, name: p.name, lat: p.lat, lng: p.lng, primaryType: p.primaryType, hours: p.hours ?? p.usual, popularity: 0, note: "", address: p.address, area: p.area }));
  const facts = new Map(list.places.map(p => [p.placeId, { category: CATEGORY[p.kind], ...p.facts }]));
  return { places, facts };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [out, blocks] = process.argv.slice(2), t0 = Date.now();
  const list = readPlaces(JSON.parse(readFileSync(join(out, "boston.json"), "utf8"))), rows = JSON.parse(readFileSync(blocks, "utf8")).rows;
  const queue = JSON.parse(readFileSync(join(out, "queue.json"), "utf8"));
  const { places, facts } = engineInput(list), checked = places.filter(p => list.byId.get(p.placeId).trust === "checked");
  const near = ([lat, lng], v, km = 3.5) => v.filter(p => Math.abs(p.lat - lat) * 111 < km && Math.abs(p.lng - lng) * 82 < km);
  const offered = {}, empty = {}, people = rows.reduce((s, r) => s + r[2], 0);
  for (const [label, iso] of Object.entries(TIMES)) for (const [lat, lng, pop] of rows) {
    const walks = walksFromStart({ name: "a block group's middle", point: [lat, lng] }, { places: near([lat, lng], places), transitions: [] }, new Date(iso), { facts });
    if (walks.length < 3) empty[label] = (empty[label] ?? 0) + pop * (3 - walks.length) / 3;
    for (const walk of walks) for (const stop of walk.stops) offered[stop.placeId] = (offered[stop.placeId] ?? 0) + pop;
  }
  writeFileSync(join(out, "exposure.json"), JSON.stringify(Object.fromEntries(Object.entries(offered).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)))) + "\n");

  const share = (n, of) => `${n.toLocaleString("en")} of ${of.toLocaleString("en")} (${Math.round(100 * n / of)}%)`;
  const tally = (v, key) => Object.entries(Object.groupBy(v, key)).map(([k, x]) => [k, x.length]).sort((a, b) => b[1] - a[1]);
  const inReach = (v, min) => rows.filter(([lat, lng]) => near([lat, lng], v, 2).filter(p => walkMinutes(lat, lng, p.lat, p.lng) <= 20).length >= min).reduce((s, r) => s + r[2], 0);
  const food = p => ["food", "sweet", "drink"].includes(groupOf(p.primaryType)) || ["cafe", "restaurant"].includes(CATEGORY[p.kind]);
  const shown = list.places.filter(p => ["checked", "confirmed"].includes(p.trust)), hoods = [...new Set(shown.map(p => p.area))].sort();
  const groups = [...new Set(shown.map(p => groupOf(p.primaryType)))].sort(), total = Object.values(offered).reduce((s, n) => s + n, 0), ranked = Object.values(offered).sort((a, b) => b - a);
  const reach = k => { let sum = 0, i = 0; while (sum < k * total) sum += ranked[i++]; return i; };
  const lines = [`# The list in numbers`, ``, `Built ${list.built}. Every number says what it counts out of. **These count what sources say, not what anyone found there:** nobody has walked to these places for this list. The founder's 38 checks are the only visits behind it.`, ``,
    `## Trust`, ``, `Of the ${list.places.length.toLocaleString("en")} places in the file:`, ``, ...tally(list.places, p => p.trust).map(([k, n]) => `- **${k}**: ${share(n, list.places.length)}`), ``,
    `\`listed\` places are stops of our own walks the list knows a position for, and nothing more: never shown, never suggested. What may be suggested in the private preview (checked or confirmed, not a stage without its event, not a building to look at): **${places.length.toLocaleString("en")}**. Somewhere to eat or drink: ${share(places.filter(food).length, places.length)}.`, ``,
    `## By neighborhood and kind (checked and confirmed: ${shown.length.toLocaleString("en")})`, ``, `| Neighborhood | ${groups.join(" | ")} | all |`, `|---|${groups.map(() => "---:").join("|")}|---:|`,
    ...hoods.map(h => `| ${h || "(none)"} | ${groups.map(g => shown.filter(p => p.area === h && groupOf(p.primaryType) === g).length || "").join(" | ")} | ${shown.filter(p => p.area === h).length} |`), ``,
    `Kinds are the app's groups (\`groupOf\`): food is a meal, sweet a café or a sweet, other a kind the suggestions can't group (a stage, a landmark).`, ``,
    `## What waits for a person (${queue.length})`, ``, ...tally(queue, w => w.why.replace(/ \(.*$/, "").replace(/the licence of .* is close by, and it trades as .*/, "a licence close by trades under another name").replace(/: .*$/, "").replace(/^its own page was read$/, "its own page was read and said too little")).map(([k, n]) => `- ${n} · ${k}`), ``,
    `## In reach (residents of the ${rows.length} census block groups, ${people.toLocaleString("en")} people; 20 minutes on foot from a block group's middle)`, ``,
    `| What's counted | Six or more | One or more |`, `|---|---:|---:|`,
    `| Every place that may be suggested in the preview (${places.length}) | ${share(inReach(places, 6), people)} | ${share(inReach(places, 1), people)} |`,
    `| Of those, not somewhere to eat or drink (${places.filter(p => !food(p)).length}) | ${share(inReach(places.filter(p => !food(p)), 6), people)} | ${share(inReach(places.filter(p => !food(p)), 1), people)} |`,
    `| Checked by a person only (${checked.length}) | ${share(inReach(checked, 6), people)} | ${share(inReach(checked, 1), people)} |`, ``,
    `## How often each would be offered (a model)`, ``, `${Object.keys(offered).length} different places appear in what ${rows.length} block groups would be offered at four times of a January week. Half of all the stops offered are ${reach(0.5)} places; 80% are ${reach(0.8)}. Residents offered fewer than three walks: ${Object.entries(TIMES).map(([label]) => `${label} ${share(Math.round(empty[label] ?? 0), people)}`).join("; ")}.`, ``,
    `*Model, not measurement:* today's engine, the kinds' usual hours where a place has none, facts that are the kind's guesses, someone who told us nothing; ${((Date.now() - t0) / 1000).toFixed(0)} s.`];
  writeFileSync(join(out, "numbers.md"), lines.join("\n") + "\n");
  console.log(lines.slice(0, 12).join("\n"));
}
