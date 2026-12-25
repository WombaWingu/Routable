// What people would be offered, one rule at a time (lib/more-walks.mjs): from the middle of the city's census block groups, at four
// times of a January week, two hours, somebody who has told us nothing. Counted by residents. A model, not a measurement: usual hours by kind,
// facts by kind, straight-line walking times with the app's own correction; nobody has walked any of it.
//   node scripts/places/measure.mjs <boston.json> <block groups: { rows: [[lat, lng, residents, neighborhood]] }> [--every 3] [--out folder]
// --every 1 is all of them (a few minutes); 3, the default, about a minute. No network. Writes suggestions.md and exposure.json into --out.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { outdoorWindows } from "../../lib/daylight.mjs";
import { categoryOf, parksByDaylight, walksFromStart } from "../../lib/itinerary-data.mjs";
import { ASKED, moreWalks, sortOf } from "../../lib/more-walks.mjs";
import { readPlaces } from "../../lib/open-places.mjs";
import { PLACE_FACTS } from "../../lib/place-facts.mjs";
import { normalizeRoutePayload } from "../../lib/routes.mjs";
import { buildSuggestData } from "../../lib/suggest-data.mjs";

const TIMES = { "Tue 2 pm": "2027-01-12T19:00:00Z", "Fri 7 pm": "2027-01-16T00:00:00Z", "Sat 11 am": "2027-01-16T16:00:00Z", "Sun 5 pm": "2027-01-17T22:00:00Z" };
/** Each way of asking. The first six add a rule at a time; the others change one thing about "As it's built". */
const LAST = "+ sweet last: as it's built", DARK = "As it's built, and no park of our own walks after dark either", CHECKED = "As it's built, checked places only", MORE = "The same, and $30 from five", UNSAID = "The same, and without \"sweet last\"";
const WAYS = { "The app today": null, "+ our list, no rule": [], "+ near": ["near"], "+ one of a sort": ["near", "once"], "+ nothing twice": ["near", "once", "apart"], [LAST]: ASKED,
  [DARK]: ASKED, [CHECKED]: ASKED, [MORE]: [...ASKED, "evening"], [UNSAID]: ["near", "once", "apart", "evening"] };
const [file, blocks, ...flags] = isMainThread ? process.argv.slice(2) : workerData.args, flag = (name, other) => flags.includes(name) ? flags[flags.indexOf(name) + 1] : other;
const list = readPlaces(JSON.parse(readFileSync(file, "utf8"))), routes = JSON.parse(readFileSync(new URL("../../public/routes.json", import.meta.url), "utf8"));

if (!isMainThread) {
  const data = Object.fromEntries(Object.entries(TIMES).map(([label, iso]) => [label, buildSuggestData(normalizeRoutePayload(routes, new Date(iso)))])); // the walks in season then
  const { top } = workerData; // the second round: as if a person had checked the so many places offered most
  if (top) for (const place of list.places) if (top.includes(place.placeId)) place.trust = "checked";
  const ways = top ? { [CHECKED]: ASKED } : WAYS;
  const say = walks => walks.map(({ stops, walkMin, durationMin, cost }) => ({ ids: stops.map(stop => stop.placeId), walkMin, durationMin, cost }));
  parentPort.postMessage(workerData.rows.flatMap(([lat, lng, people, hood]) => Object.entries(TIMES).map(([label, iso]) => {
    const when = new Date(iso), start = { point: [lat, lng] };
    return { people, hood, label, out: Object.fromEntries(Object.entries(ways).map(([way, rules]) => (parksByDaylight([DARK, MORE, UNSAID].includes(way) || top ? outdoorWindows : null), [way, say(rules === null ? walksFromStart(start, data[label], when) : moreWalks(start, data[label], when, {}, list, way === CHECKED ? "checked" : "preview", rules))]))) };
  })));
} else {
  const t0 = Date.now(), every = Number(flag("--every", 3)), rows = JSON.parse(readFileSync(blocks, "utf8")).rows.filter((_, i) => i % every === 0), threads = Number(flag("--threads", 5));
  const ask = async top => (await Promise.all(Array.from({ length: threads }, (_, t) => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { args: process.argv.slice(2), top, rows: rows.filter((_, i) => i % threads === t) } });
    worker.once("message", done); worker.once("error", fail);
  })))).flat();
  const got = await ask(null);

  const curated = new Map(buildSuggestData(normalizeRoutePayload(routes, new Date(TIMES["Tue 2 pm"]))).places.map(place => [place.placeId, place])), known = id => list.byId.get(id) ?? curated.get(id);
  const kindOf = id => { const type = known(id)?.primaryType; return { ...sortOf(type, PLACE_FACTS.get(id)?.category ?? categoryOf(type)), type }; };
  const labels = Object.keys(TIMES), people = v => v.reduce((sum, row) => sum + row.people, 0), pct = (a, b) => b ? `${Math.round(100 * a / b)}%` : "–", at = label => got.filter(row => row.label === label);
  const share = (label, way, test) => pct(people(at(label).filter(row => test(row.out[way]))), people(at(label)));
  const table = (title, cell) => [`## ${title}`, ``, `| | ${labels.join(" | ")} |`, `|---|${labels.map(() => "---:").join("|")}|`, ...Object.keys(WAYS).map(way => `| ${way} | ${labels.map(label => cell(label, way)).join(" | ")} |`), ``];
  const twice = ids => ["meal", "treat"].some(sort => ids.filter(id => kindOf(id).once === sort).length > 1), median = v => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : "–"; };
  const sweetFirst = ids => ids.some((id, i) => kindOf(id).sweet && ids[i + 1] && kindOf(ids[i + 1]).once === "meal"), food = id => ["meal", "treat"].includes(kindOf(id).once) || kindOf(id).type === "bar";
  const offered = {}; for (const row of got) for (const walk of row.out[LAST]) for (const id of walk.ids) offered[id] = (offered[id] ?? 0) + row.people;
  const ranked = Object.entries(offered).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), total = ranked.reduce((sum, [, n]) => sum + n, 0), behind = part => { let sum = 0, n = 0; while (sum < part * total) sum += ranked[n++][1]; return n; };
  const inTurn = ranked.map(([id]) => id).filter(id => list.byId.has(id) && list.byId.get(id).trust !== "checked"), checks = [];
  for (const n of [0, 25, 50, 100, 200, 400]) { const v = await ask(inTurn.slice(0, n)); checks.push([n, labels.map(label => { const here = v.filter(row => row.label === label); return `${pct(people(here.filter(row => row.out[CHECKED].length === 3)), people(here))} (${pct(people(here.filter(row => !row.out[CHECKED].length)), people(here))})`; })]); }
  const hoods = Object.entries(Object.groupBy(got, row => row.hood ?? "")).map(([hood, v]) => [hood, v, people(v) / labels.length]).sort((a, b) => b[2] - a[2]);
  const lines = [`# What people would be offered, one rule at a time`, ``,
    `Made ${list.built} from ${rows.length} of the city's census block groups (${every === 1 ? "all of them" : `one in ${every}`}), ${(people(got) / labels.length).toLocaleString("en")} residents, at four times of a January week; two hours, nothing said about taste or money. **A model, not a measurement:** opening hours and facts are the usual ones for a kind of place, and nobody has walked any of these walks. Walks from our list never go to a park after dark; our own do, till nine, as in the app today, unless a row says otherwise. Percentages are of residents unless a line says otherwise.`, ``,
    ...table("Three walks to choose from (nothing at all)", (label, way) => `${share(label, way, walks => walks.length === 3)} (${share(label, way, walks => !walks.length)})`),
    ...table("The first walk has two meals, or two cafés or sweets (of residents offered any)", (label, way) => { const v = at(label).filter(row => row.out[way].length); return pct(people(v.filter(row => twice(row.out[way][0].ids))), people(v)); }),
    ...table("Something sweet straight before a meal (of walks that have both)", (label, way) => { const v = at(label).flatMap(row => row.out[way]).filter(({ ids }) => ids.some(id => kindOf(id).sweet) && ids.some(id => kindOf(id).once === "meal")); return `${v.filter(({ ids }) => sweetFirst(ids)).length} of ${v.length}`; }),
    ...table("Three walks that share no place", (label, way) => share(label, way, walks => walks.length === 3 && new Set(walks.flatMap(walk => walk.ids)).size === walks.flatMap(walk => walk.ids).length)),
    ...table("Stops that aren't somewhere to eat or drink (of all stops)", (label, way) => { const ids = at(label).flatMap(row => row.out[way].flatMap(walk => walk.ids)); return pct(ids.filter(id => !food(id)).length, ids.length); }),
    ...table("Every stop's hours are known, a park or a square aside (of walks offered)", (label, way) => { const walks = at(label).flatMap(row => row.out[way]); return pct(walks.filter(({ ids }) => ids.every(id => known(id)?.hours || ["park", "neighborhood"].includes(PLACE_FACTS.get(id)?.category ?? categoryOf(known(id)?.primaryType)))).length, walks.length); }),
    ...table("Minutes on foot, minutes in all, dollars (the middle walk)", (label, way) => { const walks = at(label).flatMap(row => row.out[way]); return `${median(walks.map(walk => walk.walkMin))}, ${median(walks.map(walk => walk.durationMin))}, ${median(walks.map(walk => walk.cost))}`; }),
    `## How far a person's checks would take it`, ``, `Three walks (nothing at all) if somebody had checked the places offered most, in that order, and every one had passed; only checked places, and no park after dark.`, ``,
    `| Places checked | ${labels.join(" | ")} |`, `|---:|${labels.map(() => "---:").join("|")}|`, ...checks.map(([n, cells]) => `| ${n ? `${n} more` : "As it is"} | ${cells.join(" | ")} |`), ``,
    `## By neighborhood: three walks today, and as it's built with no park after dark`, ``, `| Neighborhood | Residents | ${labels.map(label => `${label}`).join(" | ")} |`, `|---|---:|${labels.map(() => "---:").join("|")}|`,
    ...hoods.map(([hood, v, n]) => `| ${hood || "–"} | ${Math.round(n).toLocaleString("en")} | ${labels.map(label => { const here = v.filter(row => row.label === label), has = way => pct(people(here.filter(row => row.out[way].length === 3)), people(here)); return `${has("The app today")} → ${has(DARK)}`; }).join(" | ")} |`), ``,
    `## What stands behind them`, ``, `${ranked.length} different places make up everything offered as it's built. ${behind(.5)} of them make up half of all the stops, ${behind(.8)} make up 80%. ${ranked.filter(([id]) => curated.has(id)).length} are places of our own walks.`, ``];
  const out = flag("--out", null);
  if (out) { writeFileSync(join(out, "suggestions.md"), lines.join("\n")); writeFileSync(join(out, "exposure.json"), JSON.stringify(Object.fromEntries(ranked)) + "\n"); }
  console.log(lines.join("\n")); console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
}
