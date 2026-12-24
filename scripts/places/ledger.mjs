// Which place is which, from one build to the next (docs/architecture/places.md, rule 1). The ledger remembers every place
// that was ever on the list: the keys its sources know it by, its name and where it was. A number is given once and never to
// another place: a place that's gone is retired, one that was on the list twice is merged into the older one, and both keep
// their number, so whatever holds it still finds a name. The ledger is kept privately, with the build's other outputs.
import { words } from "./names.mjs";

const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111132, (a[1] - b[1]) * 82300);
const sameName = (a, b) => [...words(a)].sort().join(" ") === [...words(b)].sort().join(" ");
const byNumber = (a, b) => a - b;

/**
 * places: [{ keys: ["overture:…", "licence:…"], name, at: [lat, lng] }], the first key the place's own. ledger: what the last
 * build left, or { v: 1, next: 1, ids: {} } for the very first. day: the date of the newest source (no clock).
 * Returns { numbers: one per place, ledger: the new one, born, retired, merged: [[from, into]], back }; nothing is changed in place.
 * Who a place is, in this order: its own key; any other key it has; the same name within 75 metres of where a place the
 * ledger knows was last (an Overture id that changed); else a new number. Two numbers one place now: the older stays.
 */
export function assignNumbers(places, ledger, day) {
  const ids = structuredClone(ledger.ids), next = { n: ledger.next };
  const owner = new Map(); // key -> number, following merges to the place that took them over
  const follow = n => ids[n].state === "merged" ? follow(ids[n].into) : n;
  for (const [n, entry] of Object.entries(ids)) for (const key of entry.keys) owner.set(key, +n);
  const order = places.map((place, i) => i).sort((a, b) => places[a].keys[0] < places[b].keys[0] ? -1 : places[a].keys[0] > places[b].keys[0] ? 1 : a - b);
  const numbers = new Array(places.length).fill(null), taken = new Map(), merged = [], back = [];
  const take = (i, n) => { numbers[i] = n; taken.set(n, i); };
  // 1. its own key, then 2. any of its keys; two numbers it brings together become one
  const free = (keys) => [...new Set(keys.filter(key => owner.has(key)).map(key => follow(owner.get(key))))].filter(n => !taken.has(n)).sort(byNumber);
  for (const ownFirst of [true, false]) for (const i of order) {
    if (numbers[i] !== null || ownFirst && !free(places[i].keys.slice(0, 1)).length) continue;
    const hits = free(places[i].keys);
    if (!hits.length) continue;
    take(i, hits[0]);
    for (const n of hits.slice(1)) { ids[n] = { ...ids[n], state: "merged", into: hits[0], last: day }; merged.push([n, hits[0]]); taken.set(n, i); }
  }
  // 3. same name, close to where it was: a source that gave the place a new id
  for (const i of order) {
    if (numbers[i] !== null) continue;
    const near = Object.keys(ids).map(Number).filter(n => ids[n].state !== "merged" && !taken.has(n) && sameName(ids[n].name, places[i].name) && metres(ids[n].at, places[i].at) <= 75)
      .sort((a, b) => metres(ids[a].at, places[i].at) - metres(ids[b].at, places[i].at) || a - b);
    if (near.length) take(i, near[0]);
  }
  // 4. new
  const born = [];
  for (const i of order) if (numbers[i] === null) { take(i, next.n); born.push(next.n); next.n += 1; }
  for (const [i, n] of numbers.entries()) {
    const was = ids[n], place = places[i];
    if (was?.state === "retired") back.push(n);
    ids[n] = { keys: [...new Set([...(was?.keys ?? []), ...place.keys])].sort(), name: place.name, at: place.at, first: was?.first ?? day, last: day, state: "live" };
  }
  const retired = Object.keys(ids).map(Number).filter(n => ids[n].state === "live" && !taken.has(n)).sort(byNumber);
  for (const n of retired) ids[n] = { ...ids[n], state: "retired", retired: day };
  return { numbers, born: born.sort(byNumber), retired, merged, back: back.sort(byNumber),
    ledger: { v: 1, next: next.n, ids: Object.fromEntries(Object.keys(ids).map(Number).sort(byNumber).map(n => [n, ids[n]])) } };
}

/** The numbers of places that were merged into one still on the list: what `same` in the file says they're now known by. */
export const mergedInto = ledger => Object.fromEntries(Object.entries(ledger.ids).filter(([, entry]) => entry.state === "merged").map(([n, entry]) => {
  let into = entry.into;
  while (ledger.ids[into].state === "merged") into = ledger.ids[into].into;
  return [n, ledger.ids[into].state === "live" ? into : null];
}).filter(([, into]) => into !== null));

export const EMPTY_LEDGER = Object.freeze({ v: 1, next: 1, ids: {} });
