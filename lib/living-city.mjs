// Your Boston as lights (NEXT_PUBLIC_LIVING_CITY): which of the places you've stopped at have one, where the map opens, and every word about them.
// What counts as a visit is settled in lib/visits.mjs; this only says how it's shown. Pure. Why it is as it is: docs/architecture/living-city.md.

import { CITIES, FEATURES, NEIGHBORHOODS } from "./area-labels.mjs";
import { STREETS } from "./boston-shape.mjs";
import { projector } from "./replay.mjs";
import { listed } from "./your-map.mjs";

export const ORIGIN = [42.355, -71.07]; // the drawing's middle: the build's too (scripts/city/build.py)
const metres = projector(ORIGIN);
/** What the drawing covers, in metres round its middle (x east, y south). The map never leaves it, and past it nothing is lit. */
export const EDGE = { x0: -10200, y0: -8500, x1: 8300, y1: 14100 };
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

const PAST = new Set(["Kendall Square", "Central Square", "Harvard Square", "Inman Square", "Davis Square", "Union Square", "Assembly Row", "Coolidge Corner"]);
const SMALL = new Set(["Bay Village", "Longwood", "Leather District"]); // named only once you've been there: they'd crowd their neighbors
const named = ({ name, point }) => ({ name, at: metres(point), small: SMALL.has(name) });
/** The names on the map, and past the city line the main roads, as they're drawn by hand for the map in Me: the city's own data ends there. */
export const NAMES = {
  hoods: [...NEIGHBORHOODS.filter(({ name }) => !PAST.has(name)), // the last five are the middles of the city's own outlines
    ...[["Hyde Park", 42.2550, -71.1263], ["Mattapan", 42.2770, -71.0914], ["Roslindale", 42.2825, -71.1267], ["West Roxbury", 42.2806, -71.1600], ["Leather District", 42.3510, -71.0578]].map(([name, lat, lng]) => ({ name, point: [lat, lng] }))].map(named),
  towns: [...CITIES.filter(({ name }) => name !== "Boston"), ...NEIGHBORHOODS.filter(({ name }) => PAST.has(name))].map(named),
  waters: FEATURES.filter(({ kind, name }) => kind === "water" && name !== "Storrow Lagoon").map(named),
  roads: STREETS.map(line => line.map(metres)),
};

/** placesVisited()'s places as the map has them: `at`, in metres, where there's a light; null where we have no spot of our own for it, or it's past the edge. */
export const onMap = places => places.map(place => {
  const at = place.point && metres(place.point);
  return { ...place, at: at && at[0] > EDGE.x0 && at[0] < EDGE.x1 && at[1] > EDGE.y0 && at[1] < EDGE.y1 ? at : null };
});

const towns = new Set(NAMES.towns.map(({ name }) => name));
const nearest = ([x, y]) => NAMES.hoods.map(({ at }) => at).sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0];
const CLOSEST = 1900; // metres across: a first walk shows where in the city it was
/**
 * Where the map opens: { x, y, m, away }, m the metres to a pixel, in a box of w by h pixels with `clear` of them covered at the top and the foot.
 * Up to three walks: close on them. Up to ten: the neighborhoods they reach. After that the city, as far as most of it lies. A place counts once,
 * so many walks to one place stay close. `last`: the latest finish's id. `away`: how many lights are out of sight, for the map to say so.
 */
export function opening(places, { w, h, clear = [0, 0], last = null }) {
  const lit = places.filter(place => place.at), n = Math.min(new Set(lit.flatMap(place => place.visits.map(visit => visit.id))).size, lit.length), tall = h - clear[0] - clear[1], middle = (clear[0] - clear[1]) / 2, side = Math.min(w, tall * 1.05);
  const fit = (points, least, share = 1) => {
    const span = axis => { const all = points.map(point => point[axis]).sort((a, b) => a - b), cut = Math.round(all.length * (1 - share) / 2); return [all[cut], all.at(-1 - cut)]; };
    const [x0, x1] = span(0), [y0, y1] = span(1), m = Math.max(least / side, (x1 - x0) / (w * .72), (y1 - y0) / (tall * (n > 3 ? .78 : .66))), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    return { x, y: y - middle * m, m, away: lit.filter(({ at }) => Math.abs(at[0] - x) > w * .47 * m || Math.abs(at[1] - y) > tall * .5 * m).length };
  };
  if (!n) { const m = 6600 / side; return { x: 700, y: 60 - middle * m, m, away: 0 }; }
  if (n > 10) return fit(lit.flatMap(place => place.visits.map(() => place.at)), 7000, .92); // here every time counts: one far trip doesn't leave the middle empty
  const all = lit.map(place => place.at), out = lit.every(place => towns.has(place.area)); // all of it past the city line, where there are no streets to tell where you are: the nearest of Boston comes into the picture
  const whole = fit(out ? [...all, nearest(all[0])] : all, n > 3 ? 3900 : CLOSEST);
  if (n > 3 || out || whole.m * side <= 6000) return whole;
  const its = lit.filter(place => place.visits.some(visit => visit.id === last)).map(place => place.at);
  return fit(its.length ? its : all, CLOSEST);
}

// ---------- words ----------
const NUMBER = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"], NTH = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"];
export const capital = words => words.charAt(0).toUpperCase() + words.slice(1);
export const count = (n, one) => `${NUMBER[n] ?? n} ${one}${n === 1 ? "" : "s"}`;
export const times = n => ["", "once", "twice"][n] ?? count(n, "time");
/** "the South End", "Back Bay": a neighborhood in a sentence. */
export const inHood = name => /^(North|South|West) End$|^(Seaport|Leather District)$/.test(name) ? `the ${name}` : name;
/** A place's name in a sentence: "the Granary Burying Ground", "Long Wharf". By what it is: a garden, a library or a bridge takes "the"; a street, a pond or a shop's own name doesn't. */
const the = name => /^The /.test(name) ? name.replace(/^The /, "the ") : /^(Museum|Institute) of |\b(Ground|Gardens?|Fens|Arboretum|Library|Public Market|Holiday Market|Museums?|Theat(re|er)|House|Center|Aquarium|Athenaeum|Bridge|Footbridge|Esplanade|Greenway|Harborwalk|Mall|Shell|Monument)$/.test(name) ? `the ${name}` : name;
const then = part => part === "night" ? "at night" : `in the ${part}`;
const dated = (day, how, now) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", day: "numeric", ...how, ...(Number(day.slice(0, 4)) !== now.getFullYear() && { year: "numeric" }) });

/** "Saturday evening, December 12": one time you were there. */
export const longDay = ({ day, part }, now = new Date()) => `${new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" })}${part ? ` ${part}` : ""}, ${dated(day, { month: "long" }, now)}`;
/** What the list says beside a place: "3 times, last on Dec 12, in the evening". In figures: they stand in a column. */
export function timesAt({ visits }, now = new Date()) {
  const { day, part } = visits.at(-1), when = `${dated(day, { month: "short" }, now)}${part ? `, ${then(part)}` : ""}${visits.every(visit => visit.byHand) ? ", added by you" : ""}`;
  return visits.length === 1 ? when : `${visits.length === 2 ? "Twice" : `${visits.length} times`}, last on ${when}`;
}

const areasOf = lit => { const areas = new Map(); for (const { area, visits } of lit) if (area) areas.set(area, (areas.get(area) ?? 0) + visits.length); return [...areas].sort((a, b) => b[1] - a[1]).map(([name]) => name); };
/** The same places as a list: [{ name, lit, places }], the neighborhood you've stopped in most first; then those in none; then those without a light. */
export function byArea(places) {
  const lit = places.filter(place => place.at), most = (a, b) => b.visits.length - a.visits.length;
  return [...areasOf(lit).map(name => ({ name, lit: true, places: lit.filter(place => place.area === name).sort(most) })),
    { name: "Elsewhere", lit: true, places: lit.filter(place => !place.area).sort(most) }, { name: "Not on the map", lit: false, places: places.filter(place => !place.at) }].filter(group => group.places.length);
}

/** What the end of a replay says of a walk (arrivalOf, its places through onMap): [the line, what it's about], or null when nothing of it has a light. */
export function arrivalWords({ kind, places, fresh, time }, lastStop) {
  const lit = places.filter(place => place.at), areas = areasOf(lit).map(inHood), rest = places.length - lit.length;
  if (!lit.length) return null;
  const about = `${capital(count(lit.length, "place"))}${areas.length ? ` in ${listed(areas)}` : ""}.${rest ? ` ${capital(NUMBER[rest] ?? String(rest))} more ${rest === 1 ? "isn’t" : "aren’t"} on the map.` : ""}`;
  const { part } = lit[0].visits[0], news = listed(areas.filter(name => fresh.some(area => inHood(area) === name)));
  return {
    first: ["Your Boston starts here.", about], hand: ["Marked on your map.", about], early: [`As far as ${the(lastStop)}.`, about],
    new: [`${capital(news)} ${fresh.length > 1 ? "are" : "is"} on your map.`, about], more: [`More of ${areas[0] ?? "your Boston"}.`, about],
    known: ["You know this one.", `${NTH[time] ? `Your ${NTH[time]} time` : "Once more"}${part ? `, ${then(part)}` : ""}.`],
  }[kind];
}

// ---------- the end of a replay ----------
/**
 * Where its camera comes to rest, as opening(): among the lights from before if they can be seen together with this walk's (`own`), else on the walk.
 * room: { w, h, top, foot }, the screen and what the buttons on top and the words below leave of it. m: how close it was. A first walk stays close.
 */
export function resting(all, own, { w, h, top, foot, m, first = false, last }) {
  const tall = foot - top, middle = (top + foot - h) / 2, whole = opening(all, { w, h, clear: [top, h - foot], last }), far = first ? clamp(whole.m, m * 1.15, m * 1.45) : clamp(whole.m, m * 1.5, Math.max(m * 2.5, 9)); // 9: a short walk is seen from as far as any
  const at = [0, 1].map(axis => {
    const all = own.map(place => place.at[axis]), low = Math.min(...all), high = Math.max(...all), room = (axis ? tall * .34 : w * .36) * far, focus = axis ? whole.y + middle * whole.m : whole.x;
    return { mid: (low + high) / 2, beside: clamp(focus, high - room, low + room) };
  });
  const sees = ([x, y]) => all.some(place => !own.includes(place) && Math.abs(place.at[0] - x) < w * .47 * far && Math.abs(place.at[1] - y) < tall * .47 * far), beside = at.map(axis => axis.beside), [x, y] = sees(beside) ? beside : at.map(axis => axis.mid);
  return { x, y: y - middle * far, m: far };
}
/** What happens when, in ms: 3.3 s for a new walk, 2 for one you know. `n` lights share one stretch, however many they are. `named`: by then a new neighborhood's name is there. */
export function script(kind, n) {
  const quick = kind === "known", gap = n > 1 ? (quick ? Math.min(90, 270 / (n - 1)) : Math.min(170, 510 / (n - 1))) : 0;
  return quick ? { total: 2000, route: [0, 300], lights: i => [100 + i * gap, 280], camera: [440, 1440], pulse: [1240, 1990], words: 440, named: 1440 }
    : { total: 3300, route: [0, 420], lights: i => [260 + i * gap, 340], camera: [1000, 2480], pulse: [2390, 3290], words: 1000, named: 2690 };
}
