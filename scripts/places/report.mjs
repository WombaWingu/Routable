// What the list adds up to, for a person to read: the numbers, each with what it counts out of. Reads the build's private folder
// and the census block groups; asks nobody. What the recommender would make of it: measure.mjs.
//   node scripts/places/report.mjs <the build's --out folder> <block groups: { rows: [[lat, lng, residents, neighborhood]] }>
// Writes numbers.md beside the list.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { listInput } from "../../lib/more-walks.mjs";
import { mayRecommend, readPlaces } from "../../lib/open-places.mjs";
import { groupOf, walkMinutes } from "../../lib/suggest.mjs";

const [out, blocks] = process.argv.slice(2);
const list = readPlaces(JSON.parse(readFileSync(join(out, "boston.json"), "utf8"))), rows = JSON.parse(readFileSync(blocks, "utf8")).rows;
const queue = JSON.parse(readFileSync(join(out, "queue.json"), "utf8"));
const places = list.places.filter(place => mayRecommend(place, "preview")), { facts } = listInput(list.places), checked = places.filter(p => list.byId.get(p.placeId).trust === "checked");
const near = ([lat, lng], v, km = 3.5) => v.filter(p => Math.abs(p.lat - lat) * 111 < km && Math.abs(p.lng - lng) * 82 < km);
const people = rows.reduce((s, r) => s + r[2], 0);

const share = (n, of) => `${n.toLocaleString("en")} of ${of.toLocaleString("en")} (${Math.round(100 * n / of)}%)`;
const tally = (v, key) => Object.entries(Object.groupBy(v, key)).map(([k, x]) => [k, x.length]).sort((a, b) => b[1] - a[1]);
const inReach = (v, min) => rows.filter(([lat, lng]) => near([lat, lng], v, 2).filter(p => walkMinutes(lat, lng, p.lat, p.lng) <= 20).length >= min).reduce((s, r) => s + r[2], 0);
const food = p => ["food", "sweet", "drink"].includes(groupOf(p.primaryType)) || ["cafe", "restaurant"].includes(facts.get(p.placeId).category);
const shown = list.places.filter(p => ["checked", "confirmed"].includes(p.trust)), hoods = [...new Set(shown.map(p => p.area))].sort();
const groups = [...new Set(shown.map(p => groupOf(p.primaryType)))].sort();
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
  `| Checked by a person only (${checked.length}) | ${share(inReach(checked, 6), people)} | ${share(inReach(checked, 1), people)} |`];
writeFileSync(join(out, "numbers.md"), lines.join("\n") + "\n");
console.log(lines.slice(0, 12).join("\n"));
