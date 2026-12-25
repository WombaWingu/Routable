// Walks from our own list of places (lib/open-places.mjs), only where the ones we've walked and written down give fewer than
// three. The founder's formula, limits, variety and exact search do all of it (lib/itinerary.mjs); this file says what they
// get to see and which rules they're asked for on top. Pure: no network, no clock, and nothing is asked of Google.

import { hoursUnknownAt } from "./availability.mjs";
import { inLight } from "./daylight.mjs";
import { calculateCompatibilityScore, calculateScore, DEFAULTS } from "./itinerary.mjs";
import { addToWalk, categoryOf, thirdStopsFor, walksFromStart, walksUntil } from "./itinerary-data.mjs";
import { mayRecommend } from "./open-places.mjs";
import { bostonDayKey } from "./plan-day.mjs";
import { cleanPreferences } from "./outing.mjs";
import { PLACE_FACTS } from "./place-facts.mjs";
import { localPlaceMatches, norm } from "./place-search.mjs";
import { groupOf, walkMinutes } from "./suggest.mjs";

/**
 * What these walks may ask for that the app's own never do. Each is a change to what's recommended, so each has a name, can be left
 * out by itself, and waits for the founder's yes (docs/architecture/recommendation-interfaces.md › Walks from our own list).
 * `evening` isn't asked for unless somebody names it: what people spend isn't raised on their behalf (Super Plan III, D06).
 */
export const POLICIES = Object.freeze({
  near: "The forty places the search looks at are the ones you'd like and are near, twelve of a kind at most, not the forty you'd like most within two miles.",
  once: "One meal, one café or something sweet and one library in a walk; two of each to eat if you asked for food. What you chose yourself always stays.",
  sweetLast: "From four in the afternoon a walk earns nothing for something sweet straight before a meal. Coffee before a meal still does.",
  apart: "No place in two of the three walks, where that can be helped.",
  evening: "From five, when you haven't said what you'd spend, our own guess is $30 a person instead of $20.",
});
export const ASKED = Object.freeze(["near", "once", "sweetLast", "apart"]);

const REACH = [20, 30, 45], ENOUGH = 24, NOT_FOOD = 8; // minutes on foot: a step further out only where there's too little
const SIZE = 40, OF_A_KIND = 12, PER_HOUR = 0.4;       // an hour's walk to a place weighs as much as four notches of liking it
const NEXT = 15;                                       // how far a next stop may be (NEAR_MIN in lib/itinerary-data.mjs)

const sameName = name => name.toLowerCase().normalize("NFKD").replace(/&/g, "and").replace(/[^a-z0-9]/g, "") || name;
/** The places worth the search's time: the best for the walk they take. places: from placesFrom, those that are open in time. */
export function pickNear(places, preferences) {
  const priced = places.filter(place => Number.isFinite(place.cost));
  let near = priced;
  for (const minutes of REACH) {
    near = priced.filter(place => place.fromStart <= minutes);
    if (near.length >= ENOUGH && near.filter(place => !["restaurant", "cafe"].includes(place.category)).length >= NOT_FOOD) break;
  }
  const worth = new Map(near.map(place => [place, calculateScore(place, preferences) - PER_HOUR * place.fromStart / 60]));
  const kinds = {}, names = new Set(), picked = new Set();
  for (const place of near.sort((a, b) => worth.get(b) - worth.get(a) || (a.id < b.id ? -1 : 1))) {
    const name = sameName(place.name); // three parts of one park are one place to go
    if (picked.size === SIZE || names.has(name) || (kinds[place.category] ?? 0) === OF_A_KIND) continue;
    names.add(name); picked.add(place); kinds[place.category] = (kinds[place.category] ?? 0) + 1;
  }
  return places.filter(place => picked.has(place)); // in the order they came, best liked first: the search counts on it
}

// The founder's kinds for what categoryOf has none for, as the places we rated have them: a library is something to see, a
// bookshop or a square somewhere to look around, a bar somewhere to eat, bowling something to do.
const KINDS = { library: "museum", historical_landmark: "museum", book_store: "neighborhood", store: "neighborhood", plaza: "neighborhood", bar: "restaurant", sports_activity_location: "theater" };
const SWEET = /^(bakery|pastry_shop|donut_shop|ice_cream_shop|dessert_\w+|candy_store|chocolate_\w+|confectionery|cake_shop)$/;
const WORDS = { library: "a library", bakery: "a bakery", bar: "a drink", book_store: "a bookshop", plaza: "a look around", sports_activity_location: "something to do" };
/** What sort of stop it is to the rules above, and what a reason calls it. */
export function sortOf(type, category) {
  const sweet = category === "cafe" && SWEET.test(type ?? ""), word = WORDS[type] ?? (sweet ? "something sweet" : null);
  const once = type === "library" ? "library" : category === "cafe" ? "treat" : category === "restaurant" && groupOf(type) !== "drink" ? "meal" : null;
  return { ...(once && { once }), ...(sweet && { sweet }), ...(word && { word }) };
}

// What nobody knows counts for nothing, for or against, and a price nobody knows is never within a budget.
const NOBODY = Object.freeze({ architecture: 0, nature: 0, food: 0, culture: 0, entertainment: 0, history: 0, shopping: 0, lively: 0, cost: null });
/** Places of our list as the recommender takes them: { places, facts }. taken: list.own, so that one of ours isn't offered twice. */
export function listInput(places, { taken = new Map() } = {}) {
  const twins = new Set(taken.values()), kept = places.filter(place => !twins.has(place.placeId));
  return { places: kept, facts: new Map(kept.map(place => {
    const category = KINDS[place.primaryType] ?? categoryOf(place.primaryType);
    return [place.placeId, { ...NOBODY, ...place.facts, category, ...sortOf(place.primaryType, category) }];
  })) };
}

/** What's known of these stops, the list's own included: for whatever adds up a walk that's already there (arriveAt, limitsFrom). */
export const factsWith = (list, stops, facts = PLACE_FACTS) => {
  const ours = list ? stops.map(stop => list.byId.get(stop.placeId)).filter(Boolean) : [];
  return ours.length ? new Map([...facts, ...listInput(ours).facts]) : facts;
};

const bostonHour = when => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(when));
// The `evening` rule: what an outing may come to when nobody has said.
const usualBudgetAt = when => bostonHour(when) >= 17 ? 30 : DEFAULTS.constraints.maxBudget;
/** The founder's table, but nothing for something sweet straight before a meal. */
export const sweetLast = (from, to) => from.sweet && to.category === "restaurant" ? 0 : calculateCompatibilityScore(from, to, DEFAULTS.compatibility);

const wordsOf = text => text.toLowerCase().split(/[^\p{L}]+/u);
/** Whether one on the list is where you're starting already, found through Google under another id: the same name round the corner, or next door and called much the same. */
const isAt = (at, place) => {
  if (!at.name) return false;
  const minutes = walkMinutes(...(at.point ?? [at.lat, at.lng]), place.lat, place.lng);
  return minutes <= 3 && sameName(at.name) === sameName(place.name) || minutes <= 1 && wordsOf(at.name).some(word => word.length > 3 && wordsOf(place.name).includes(word));
};

/** Our own places and the list's within so many minutes of any of these points, with the rules asked for. */
function wider(data, list, level, from, minutes, when, { saved, today, constraints, facts = PLACE_FACTS, ...wants }, policies) {
  const has = name => policies.includes(name), hour = bostonHour(when), day = bostonDayKey(when), at = from.map(place => place.point ?? [place.lat, place.lng]);
  const near = ({ lat, lng }) => at.some(point => walkMinutes(...point, lat, lng) <= minutes);
  const more = listInput(list.places.filter(place => mayRecommend(place, level, day) && near(place) && !from.some(at => at.placeId !== place.placeId && isAt(at, place))), { taken: list.own }), all = new Map(more.facts);
  for (const { placeId, primaryType } of data.places) {
    const known = facts.get(placeId);
    all.set(placeId, known === null ? null : { ...known, ...sortOf(primaryType, known?.category ?? categoryOf(primaryType)) });
  }
  for (const [id, known] of factsWith(list, from, new Map())) all.set(id, known); // one you chose, whether or not we'd suggest it
  const { likes } = cleanPreferences(saved), eats = likes.includes("food") || today?.mood === "food" ? 2 : 1;
  const outdoors = place => groupOf(place.primaryType) === "outdoors" || all.get(place.placeId)?.category === "park"; // a square too, and a park of ours beside them: none in the dark
  return { data: { ...data, places: [...data.places, ...more.places].map(place => outdoors(place) ? { ...place, windows: inLight } : place) },
    wants: { ...wants, saved, facts: all,
    today: { ...today, ...(has("evening") && { usualBudget: usualBudgetAt(when) }) },
    constraints: { ...constraints, ...(has("once") && { atMost: { meal: eats, treat: eats, library: 1 } }) },
    ...(has("near") && { pick: pickNear }), ...(has("sweetLast") && hour >= 16 && { compatibility: sweetLast }) } };
}

/** What sort of place it is ("Bubble tea"), for a name nobody has heard; null when the name says it, or it isn't on the list. */
export const sayOf = place => place?.say && !wordsOf(place.say).some(word => word.length > 3 && wordsOf(place.name).includes(word)) ? place.say : null;
function checkFirst(walk) {
  if (walk.stops.some(stop => stop.status === "closes-soon")) return walk.check;
  return hoursUnknownAt(walk.stops.filter(stop => stop.status === "unknown" && stop.group !== "outdoors").map(stop => stop.name)) ?? walk.check;
}

/**
 * Ours first, as they are, and then as many from the list as there's room for. `ask` is one of the recommender's questions, put to `wide`'s
 * places with its rules. Nothing of ours is in them where that can be helped; where it can't, at most one place, as between any two walks.
 */
function toppedUp(ask, own, wide, list, enough, policies) {
  const room = enough - own.length, taken = own.map(walk => new Set(walk.stops.map(stop => stop.placeId))), exclude = [...(wide.wants.exclude ?? []), ...taken.flatMap(ids => [...ids])];
  const apart = policies.includes("apart") ? ask({ ...wide.wants, exclude, maxShared: 0, limit: room }) : [];
  const more = apart.length >= room ? apart : ask({ ...wide.wants, limit: enough + own.length }).filter(walk => taken.every(ids => walk.stops.filter(stop => ids.has(stop.placeId)).length <= 1)).slice(0, room);
  return [...own, ...more.map(walk => ({ ...walk, stops: walk.stops.map(stop => { const say = sayOf(list.byId.get(stop.placeId)); return say ? { ...stop, say } : stop; }), fromList: true, check: checkFirst(walk) }))];
}

/**
 * walksFromStart, and where that finds fewer than three, the rest from our own list. list: loadOpenPlaces' answer, or null
 * while there's none; level: NEXT_PUBLIC_OPEN_PLACES; policies: the names to ask for (NEXT_PUBLIC_LIST_RULES). Walks put together from the
 * list say so (fromList), and their check names every stop whose hours we don't know. Ours stay first, stop for stop as walksFromStart has them.
 */
export function moreWalks(start, data, when, wants = {}, list = null, level = "off", policies = ASKED) {
  const own = walksFromStart(start, data, when, wants), enough = wants.limit ?? DEFAULTS.limit;
  if (own.length >= enough || level === "off" || !list || !start) return own;
  const wide = wider(data, list, level, [start], REACH.at(-1), when, wants, policies);
  return toppedUp(asked => walksFromStart(start, wide.data, when, asked), own, wide, list, enough, policies);
}

/** walksUntil, and where that finds fewer than three, the rest from our own list. */
export function untilMore(end, by, data, wants = {}, list = null, level = "off", policies = ASKED) {
  const own = walksUntil(end, by, data, wants), enough = wants.limit ?? DEFAULTS.limit;
  if (own.length >= enough || level === "off" || !list || !end) return own;
  const wide = wider(data, list, level, [end], REACH.at(-1), by, wants, policies);
  return toppedUp(asked => walksUntil(end, by, wide.data, asked), own, wide, list, enough, policies);
}

// One stop from the list, for a row of single places: what sort of place it is, and that nobody of ours has been, where nobody has.
const placeOf = (list, id) => list.byId.get(id);
const honest = (reason, place) => [sayOf(place), reason, place.trust !== "checked" && "we haven’t been there"].filter(Boolean).join(" · ");

/** thirdStopsFor, and where that finds fewer than three, the rest from our own list. */
export function thirdMore(a, b, data, when, wants = {}, list = null, level = "off", policies = ASKED) {
  const own = thirdStopsFor(a, b, data, when, wants);
  if (own.length >= 3 || level === "off" || !list || !a || !b) return own;
  const wide = wider(data, list, level, [a, b], NEXT, when, wants, policies), found = thirdStopsFor(a, b, wide.data, when, wide.wants);
  return [...own, ...found.filter(stop => placeOf(list, stop.placeId) && !own.some(ours => ours.placeId === stop.placeId)).map(stop => ({ ...stop, reason: honest(stop.reason, placeOf(list, stop.placeId)) }))].slice(0, 3);
}

/** addToWalk, and where that has fewer than three ideas, more of them from our own list. */
export function addMore(draft, data, when, wants = {}, list = null, level = "off", policies = ASKED) {
  const own = addToWalk(draft, data, when, wants);
  if (own.length >= 3 || level === "off" || !list || !draft.length) return own;
  const wide = wider(data, list, level, draft, NEXT, when, wants, policies), found = addToWalk(draft, wide.data, when, { ...wide.wants, limit: 8 });
  return [...own, ...found.filter(({ place }) => placeOf(list, place.placeId)).map(idea => ({ ...idea, reason: honest(idea.reason, placeOf(list, idea.place.placeId)) }))].slice(0, wants.limit ?? 4);
}

/** The places of our own list (lib/open-places.mjs; null while there's none) that match: after the stops of our walks, before Google's. Nothing is asked for them.
 *  Among so many names the words have to come in the order you typed them: "Boston Common" isn't "Common Craft South Boston". */
export function listMatches(list, query, level, limit = 3) {
  if (!list || level === "off") return [];
  const words = norm(query).trim().split(/\s+/), inOrder = name => { let at = 0; return words.every(word => { at = name.indexOf(word, at); if (at < 0) return false; at += word.length; return true; }); };
  const twins = new Set(list.own.values()), may = new Map(list.places.filter(place => mayRecommend(place, level) && !twins.has(place.placeId) && inOrder(norm(place.name))).map(place => [place.placeId, place]));
  return localPlaceMatches([...may.values()], query, limit).map(({ onWalks, ...result }) => {
    const { say, area } = may.get(result.placeId);
    return { ...result, detail: area ? `${say} in ${area}` : say, source: "list" };
  });
}
