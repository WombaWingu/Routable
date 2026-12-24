// The page a person reads the list on, offline: review/index.html in the build's private folder. Asks no server for anything.
//   node scripts/places/review.mjs <the build's --out folder> [<block groups>]      (after build.mjs and measure.mjs)
// Three parts. Forty to look at first, in Dorchester, Mattapan and Hyde Park: the 20 the model would offer most and 20 more by
// lot, mixed, with no score shown (VALIDATION: two populations, read blind). Then everything that may be suggested, most offered
// first. Then what waits for a person. Each answer is fine, change, hold or take out; "Export" gives rows for corrections.json,
// which the next build lays over the list. Only a person's "fine" makes a place checked.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { outdoorWindows } from "../../lib/daylight.mjs";
import { parksByDaylight } from "../../lib/itinerary-data.mjs";
import { moreWalks } from "../../lib/more-walks.mjs";
import { isOurs, mayRecommend, readPlaces } from "../../lib/open-places.mjs";
import { normalizeRoutePayload } from "../../lib/routes.mjs";
import { buildSuggestData } from "../../lib/suggest-data.mjs";
import { walkMinutes } from "../../lib/suggest.mjs";

const FIRST = ["Dorchester", "Mattapan", "Hyde Park"], SEED = 20261224;
const lot = (seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(SEED);
const shuffle = list => { const v = [...list]; for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(lot() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } return v; };
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], hm = ({ hour, minute }) => `${hour}${minute ? `:${String(minute).padStart(2, "0")}` : ""}`;
const week = hours => hours?.periods?.length ? hours.periods.map(p => `${DAY[p.open.day]} ${hm(p.open)}–${p.close ? hm(p.close) : "…"}`).join(", ") : null;

const out = process.argv[2], read = name => JSON.parse(readFileSync(join(out, name), "utf8"));
const list = readPlaces(read("boston.json")), audit = read("boston.audit.json").places, exposure = read("exposure.json"), queue = read("queue.json");
// When to look again: a checked place a year after the check, a confirmed one three months after the list, one with a closure
// the day after the closure ends (whichever comes first).
const plusDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const plusMonths = (day, n) => { const [y, m, d] = day.split("-").map(Number), date = new Date(Date.UTC(y, m - 1 + n, d, 12)); return date.toISOString().slice(0, 10); };
const nextReview = p => [p.trust === "checked" && p.checkedOn ? plusMonths(p.checkedOn, 12) : plusMonths(list.built, 3), ...(p.closed ?? []).filter(([, to]) => to >= list.built).map(([, to]) => plusDays(to, 1))].sort()[0];
const card = p => {
  const a = audit[+p.placeId.slice(7)] ?? {};
  return { key: a.keys?.[0], name: p.name, say: p.say, area: p.area, address: p.address || null, at: [p.lat, p.lng], trust: p.trust, access: p.access,
    hours: week(p.hours), hoursBy: a.hours ?? null, usual: week(p.usual), cost: p.facts.cost ?? null, costGuess: p.guess.includes("cost"), minutes: p.facts.visitTime ?? null, since: p.since,
    witnesses: (a.witnesses ?? []).map(w => [w.by, w.seen, w.url, w.says].filter(Boolean).join(" · ")), position: a.at, site: a.overture?.site ?? null,
    closures: p.closed?.length ? p.closed.map(([from, to]) => from === to ? from : `${from} to ${to}`).join(", ") + (a.closed?.[1] ? ` (${a.closed[1]})` : "") : null, minor: p.minor, next: nextReview(p) };
};
const offered = list.places.filter(p => mayRecommend(p, "preview")).sort((a, b) => (exposure[b.placeId] ?? 0) - (exposure[a.placeId] ?? 0) || (a.placeId < b.placeId ? -1 : 1));
const here = offered.filter(p => FIRST.includes(p.area)), most = here.filter(p => exposure[p.placeId]).slice(0, 20), rest = shuffle(here.filter(p => !most.includes(p))).slice(0, 20);
const forty = shuffle([...most, ...rest]).map(p => ({ ...card(p), sample: most.includes(p) ? "most" : "lot" }));

// Thirty walks to read (B4, §10.2), made by the app's own code (moreWalks, our list at "preview", its default rules, parks only while
// there's light): ten starts drawn by lot among the census block groups, at three hours of a January week, one walk from each that
// has one from our list, drawn by lot too. A start is named after the library nearest it: nobody's block is written down.
const STARTS = [["Dorchester", 3], ["Mattapan", 2], ["Hyde Park", 2], ["Allston", 1], ["East Boston", 1], ["Charlestown", 1]];
const HOURS = [["Saturday at 11 am", "2027-01-16T16:00:00Z"], ["Tuesday at 2 pm", "2027-01-12T19:00:00Z"], ["Friday at 7 pm", "2027-01-16T00:00:00Z"]];
const SORT = { food: "somewhere to eat", sweet: "a café or something sweet", drink: "a bar", culture: "something to see", outdoors: "outdoors", shop: "a shop", activity: "something to do", other: "a stop" };
const walks = [], gaps = [];
if (process.argv[3]) {
  const blocks = JSON.parse(readFileSync(process.argv[3], "utf8")).rows, routes = JSON.parse(readFileSync(new URL("../../public/routes.json", import.meta.url), "utf8"));
  const libraries = list.places.filter(p => p.kind === "library"), days = new Map(HOURS.map(([, iso]) => [iso, buildSuggestData(normalizeRoutePayload(routes, new Date(iso)))]));
  parksByDaylight(outdoorWindows);
  for (const [hood, n] of STARTS) for (const [lat, lng] of shuffle(blocks.filter(row => row[3] === hood)).slice(0, n)) {
    const [library, minutes] = libraries.map(p => [p, walkMinutes(lat, lng, p.lat, p.lng)]).sort((a, b) => a[1] - b[1])[0], from = `${minutes} minutes on foot from the ${library.name}`;
    for (const [label, iso] of HOURS) {
      const all = moreWalks({ name: "where you are", point: [lat, lng] }, days.get(iso), new Date(iso), {}, list, "preview"), offered = all.filter(w => w.stops.some(stop => isOurs(stop.placeId)));
      if (!offered.length) { gaps.push([all.length ? "our own walks fill all three" : "nothing to offer at all", `${hood}, ${from}, ${label}`]); continue; }
      const w = offered[Math.floor(lot() * offered.length)];
      walks.push({ hood, when: label, from, ids: w.stops.map(stop => stop.placeId), walkMin: w.walkMin, durationMin: w.durationMin, cost: w.cost,
        stops: w.stops.map(stop => ({ name: stop.name, sort: list.byId.get(stop.placeId)?.say ?? SORT[stop.group] ?? "a stop" })),
        unknown: w.stops.filter(stop => stop.status === "unknown" && stop.group !== "outdoors").map(stop => stop.name) });
    }
  }
  parksByDaylight(null);
}
const all = offered.map(card), waiting = queue.map(w => ({ key: w.key, name: w.name, say: w.kind ?? null, area: w.hood ?? null, why: w.why, site: w.site ?? null, next: plusMonths(list.built, 3) }));
const safe = value => JSON.stringify(value).replace(/</g, "\\u003c");
const page = `<!doctype html>
<!-- ontheway's place list, for a person to read. Made by scripts/places/review.mjs from the build of ${list.built}. Private: never publish. -->
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Places to look at</title>
<style>
:root { --ink: #212320; --muted: #4E524A; --surface: #FFFFFF; --canvas: #F8F7F2; --line: #E7E6DF; --line-strong: #8B9083; --accent: #0A7F95; --accent-dark: #086A7C; --accent-soft: #DFF2F5; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { --ink: #F2F3EE; --muted: #B8C7CB; --surface: #19242D; --canvas: #101820; --line: #344550; --line-strong: #7F95A2; --accent-dark: #78CDD8; --accent-soft: #173B43; } }
* { box-sizing: border-box; } body { margin: 0; background: var(--canvas); color: var(--ink); font: 400 1rem/1.5 "Avenir Next", Avenir, system-ui, sans-serif; }
h1, h2, h3, p, ol, fieldset, legend { margin: 0; padding: 0; } ol { list-style: none; } h1, h2, h3 { font-family: Georgia, serif; font-weight: 400; line-height: 1.15; overflow-wrap: anywhere; } h1 { font-size: 2.25rem; } h2 { font-size: 1.6rem; } h3 { font-size: 1.2rem; }
a { color: var(--accent-dark); } :is(button, a, input, select, textarea):focus-visible { outline: 3px solid var(--accent-dark); outline-offset: 2px; }
main { max-width: 680px; margin: 0 auto; padding: 40px 20px 140px; display: grid; gap: 28px; } .muted { color: var(--muted); font-size: .875rem; } nav { display: flex; flex-wrap: wrap; gap: 8px 18px; }
.list { display: grid; gap: 14px; } .place { display: grid; gap: 10px; padding: 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); content-visibility: auto; contain-intrinsic-size: auto 340px; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; margin: 0; font-size: .9rem; } dt { color: var(--muted); } dd { margin: 0; overflow-wrap: anywhere; } .guess { font-style: italic; }
fieldset { border: 0; min-width: 0; } legend { font-weight: 600; padding-bottom: 4px; } .row { display: flex; flex-wrap: wrap; gap: 8px; }
.row label { position: relative; display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border: 1px solid var(--line-strong); border-radius: 22px; cursor: pointer; }
.row input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; } .row label:has(:checked) { border-color: var(--accent-dark); background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent-dark); } .row label:has(:focus-visible) { outline: 3px solid var(--accent-dark); outline-offset: 2px; }
input.note, select, input.who { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line-strong); border-radius: 10px; background: var(--canvas); color: inherit; font: inherit; }
.bar { position: fixed; inset: auto 0 0; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: center; padding: 12px 20px; border-top: 1px solid var(--line); background: var(--surface); }
button { min-height: 44px; padding: 0 18px; border: 1px solid var(--line-strong); border-radius: 22px; background: var(--surface); color: inherit; font: inherit; font-weight: 600; cursor: pointer; } button.main { border-color: var(--accent); background: var(--accent); color: #fff; }
textarea { width: 100%; height: 200px; font: .8rem/1.5 ui-monospace, monospace; padding: 10px; border: 1px solid var(--line-strong); border-radius: 10px; background: var(--surface); color: inherit; }
</style></head><body><main>
<header style="display:grid;gap:12px"><h1>Places to look at</h1>
<p>Our list of Boston's places, built ${list.built} from open data. Nobody has been to any of these for the list: what it says is what the sources say. Answer what you know; skip what you don't. Your answers stay in this browser until you export them.</p>
<p class="muted">Fine: it's there, people can go in, and you'd send a friend. Change: something on the card is wrong (say what). Hold: you aren't sure; it stays out of suggestions until someone is. Take out: it shouldn't be suggested.</p>
<label for="who">Your name, for the record of who said so</label><input id="who" class="who" autocomplete="name">
<nav><a href="#forty">Forty first</a><a href="#all">Everything, most offered first</a><a href="#waiting">Waiting for a person</a></nav></header>
<section id="forty" class="list"><h2>Forty to look at first</h2><p class="muted">In Dorchester, Mattapan and Hyde Park. Some would be offered often, some were drawn by lot; you aren't told which.</p></section>
<section id="walks" class="list"><h2>Thirty walks to read</h2><p>${walks.length} of 30. ${Object.entries(Object.groupBy(gaps, ([why]) => why)).map(([why, v]) => `${v.length} start${v.length === 1 ? "" : "s"} had none from our list, ${why}: ${v.map(([, where]) => where).join("; ")}.`).join(" ")}</p><p class="muted">What the app would offer someone who told it nothing, on a January day, with parks only while there's light. Read each as if it were for you. Yes means the walk, not each place in it.</p></section>
<section id="all" class="list"><h2>Everything that may be suggested, most offered first</h2></section>
<section id="waiting" class="list"><h2>Waiting for a person</h2><p class="muted">Not on the list until someone says. "Fine" here means you know it's there and people can go in.</p></section>
<section id="result" hidden><h2>Your answers</h2><p class="muted">"rows" go into corrections.json under "rows"; "walks" are for reading, and the build doesn't use them. The file is saved too.</p><textarea readonly aria-label="Your answers"></textarea></section>
</main><div class="bar"><span id="count" role="status"></span><button type="button" id="export" class="main">Export my answers</button></div>
<script>
const FORTY = ${safe(forty)}, WALKS = ${safe(walks)}, ALL = ${safe(all)}, WAITING = ${safe(waiting)}, KINDS = ${safe(Object.fromEntries(Object.entries(read("boston.json").kinds).map(([k, v]) => [k, v.say])))}, KEY = "ontheway-places-review-${list.built}";
const DO = [["fine", "Fine"], ["change", "Change"], ["hold", "Hold"], ["out", "Take out"]];
let answers = {}; try { answers = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(answers)); } catch {} document.getElementById("count").textContent = Object.values(answers).filter(a => a.do).length + " answered"; };
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids.filter(k => k != null)); return el; };
const map = at => "https://www.openstreetmap.org/?mlat=" + at[0] + "&mlon=" + at[1] + "#map=19/" + at[0] + "/" + at[1];
function row(dl, term, value, guess) { if (value == null || value === "") return; dl.append(make("dt", { textContent: term }), make("dd", { textContent: value, className: guess ? "guess" : "" })); }
let n = 0;
function placeCard(p, where) {
  const id = p.key, a = answers[id] ?? {}, dl = make("dl"), i = n++;
  row(dl, "Kind", p.say); row(dl, "Where", [p.address, p.area].filter(Boolean).join(", ")); row(dl, "Position from", p.position);
  row(dl, "Who says it's there", p.witnesses?.join("; ") || p.why); row(dl, "Who may go in", p.access === undefined ? null : p.access ?? "not known");
  row(dl, "Hours", p.hours ? p.hours + (p.hoursBy ? " (" + p.hoursBy + ")" : "") : p.trust ? "nobody has told us" : null); row(dl, "Closed on", p.closures); row(dl, "Small green", p.minor ? "under an acre: a stop only once a person has checked it" : null); row(dl, "Look again by", p.next);
  row(dl, "Usual for its kind", p.usual ? p.usual + ": a guess from its kind, never shown as its hours" : null, true);
  row(dl, "Price", p.cost == null ? (p.trust ? "not known" : null) : (p.costGuess ? "about $" + p.cost + " a person: a guess from its kind" : "$" + p.cost + " a person"), p.costGuess);
  row(dl, "On the city's food list since", p.since ? (p.since === 2006 ? "2006 or earlier" : p.since) : null); row(dl, "Trust now", p.trust);
  const links = make("p", { className: "row" }, p.site && make("a", { href: p.site, target: "_blank", rel: "noopener noreferrer", textContent: "Its own page" }), p.at && make("a", { href: map(p.at), target: "_blank", rel: "noopener noreferrer", textContent: "On a map" }));
  const keep = change => { answers[id] = { ...answers[id], ...change, name: p.name, sample: p.sample ?? null }; save(); };
  const field = make("fieldset", {}, make("legend", { textContent: "Your answer" }), make("div", { className: "row" }, ...DO.map(([value, label]) => {
    const input = make("input", { type: "radio", name: "do-" + i, value, checked: a.do === value }); input.addEventListener("change", () => keep({ do: value })); return make("label", {}, input, label); })));
  const note = make("input", { className: "note", value: a.note ?? "", placeholder: "What's wrong, or worth knowing", ariaLabel: "A note on " + p.name }); note.addEventListener("change", () => keep({ note: note.value.trim() }));
  const name = make("input", { className: "note", value: a.rename ?? "", placeholder: "Its right name, if this one's wrong", ariaLabel: "The right name for " + p.name }); name.addEventListener("change", () => keep({ rename: name.value.trim() }));
  const kind = make("select", { ariaLabel: "The right kind for " + p.name }, make("option", { value: "", textContent: "Its kind is right" }), ...Object.entries(KINDS).map(([k, say]) => make("option", { value: k, textContent: say + " (" + k + ")", selected: a.kind === k })));
  kind.addEventListener("change", () => keep({ kind: kind.value }));
  where.append(make("article", { className: "place" }, make("h3", { textContent: p.name }), dl, links, field, note, name, kind));
}
FORTY.forEach(p => placeCard({ ...p, sample: p.sample }, document.getElementById("forty")));
WALKS.forEach((w, i) => {
  const id = "walk:" + i, a = answers[id] ?? {}, keep = change => { answers[id] = { ...answers[id], ...change, walk: w.ids, from: w.from, when: w.when }; save(); };
  const field = make("fieldset", {}, make("legend", { textContent: "Would you take a friend on it?" }), make("div", { className: "row" }, ...[["yes", "Yes"], ["no", "No"], ["unsure", "Not sure"]].map(([value, label]) => {
    const input = make("input", { type: "radio", name: "walk-" + i, value, checked: a.answer === value }); input.addEventListener("change", () => keep({ answer: value })); return make("label", {}, input, label); })));
  const why = make("input", { className: "note", value: a.why ?? "", placeholder: "Why, in a line", ariaLabel: "Why, for walk " + (i + 1) }); why.addEventListener("change", () => keep({ why: why.value.trim() }));
  document.getElementById("walks").append(make("article", { className: "place" }, make("h3", { textContent: (i + 1) + ". " + w.hood + ", " + w.when }), make("p", { className: "muted", textContent: "Starting " + w.from + "." }),
    make("ol", { className: "list", style: "gap:4px" }, ...w.stops.map((stop, n) => make("li", { textContent: (n + 1) + ". " + stop.name + ": " + stop.sort }))),
    make("p", { textContent: w.walkMin + " minutes on foot, " + w.durationMin + " in all, about $" + w.cost + " a person." }),
    w.unknown.length ? make("p", { className: "muted", textContent: "We don't know the hours at " + w.unknown.join(", ") + "." }) : null, field, why));
});
ALL.forEach(p => placeCard(p, document.getElementById("all")));
WAITING.forEach(p => placeCard({ ...p, sample: null }, document.getElementById("waiting")));
save();
document.getElementById("export").addEventListener("click", () => {
  const by = document.getElementById("who").value.trim(), on = new Date().toISOString().slice(0, 10);
  if (!by) { document.getElementById("who").focus(); document.getElementById("who").placeholder = "Your name first, please"; return; }
  const rows = Object.entries(answers).flatMap(([key, a]) => [
    a.do && a.do !== "change" && { key, name: a.name, do: a.do, why: a.note || ({ fine: "looked at it", hold: "not sure yet", out: "shouldn't be suggested" })[a.do], by, on, ...(a.sample && { sample: a.sample }) },
    a.rename && { key, name: a.name, do: "name", value: a.rename, why: a.note || "its right name", by, on }, a.kind && { key, name: a.name, do: "kind", value: a.kind, why: a.note || "its right kind", by, on },
    a.do === "change" && !a.rename && !a.kind && { key, name: a.name, do: "hold", why: "to change: " + (a.note || "(no note)"), by, on }].filter(Boolean));
  const walks = Object.entries(answers).filter(([key, a]) => key.startsWith("walk:") && (a.answer || a.why)).map(([, a]) => ({ walk: a.walk, from: a.from, when: a.when, answer: a.answer ?? null, why: a.why ?? "", by, on }));
  const text = JSON.stringify({ rows: rows.filter(row => !row.key.startsWith("walk:")), walks }, null, 1);
  const box = document.getElementById("result"); box.hidden = false; box.querySelector("textarea").value = text; box.scrollIntoView();
  const link = make("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: "answers-" + on + ".json" }); link.click();
});
</script></body></html>
`;
mkdirSync(join(out, "review"), { recursive: true });
writeFileSync(join(out, "review", "index.html"), page);
console.log(`review/index.html: ${walks.length} of 30 walks${gaps.length ? ` (none from our list: ${Object.entries(Object.groupBy(gaps, ([why]) => why)).map(([why, v]) => `${v.length} ${why}`).join(", ")})` : ""}; ${forty.length} first (${most.length} most offered, ${rest.length} by lot, of ${here.length} in ${FIRST.join(", ")}), ${all.length} that may be suggested, ${waiting.length} waiting`);
