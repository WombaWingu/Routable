// The app's places as inputs for lib/itinerary.mjs, and its picks as what the screens show. No network, no clock.
// Five questions, one engine: nothing planned (walksFromStart from where you are), one place known (walksFromStart from a
// place), two known (thirdStopsFor), several (addToWalk), and somewhere to be at a time (walksUntil). How it fits together: docs/architecture/recommendation-interfaces.md.
import { atArrival, holidayFor, openWindows, VISIT_MIN } from "./availability.mjs";
import { arrivals, calculateCompatibilityScore, calculateItineraryResources, calculateScore, DEFAULTS, opensFor, recommendAdditions, recommendItineraries } from "./itinerary.mjs";
import { INTERESTS, outingFor, WALKING } from "./outing.mjs";
import { PLACE_FACTS } from "./place-facts.mjs";
import { distanceM, groupOf, walkMinutes } from "./suggest.mjs";
import { bestInsertIndex } from "./suggest-data.mjs";

const METERS_PER_MILE = 1609.344;

// One row per kind, for a place with no facts of its own (lib/place-facts.mjs). The park and the neighborhood are the
// founder's two sample places; the other four rows are guesses nobody has checked.
export const PLACEHOLDER_FACTS = Object.freeze({
  restaurant: { architecture: 0.3, nature: 0.1, food: 1, culture: 0.4, cost: 20, visitTime: 60 },
  cafe: { architecture: 0.3, nature: 0.1, food: 0.9, culture: 0.3, cost: 8, visitTime: 30 },
  museum: { architecture: 0.7, nature: 0.1, food: 0.1, culture: 1, cost: 20, visitTime: 75 },
  park: { architecture: 0.3, nature: 1, food: 0.1, culture: 0.5, cost: 0, visitTime: 30 },
  theater: { architecture: 0.6, nature: 0, food: 0.1, culture: 0.9, cost: 15, visitTime: 120 },
  neighborhood: { architecture: 0.9, nature: 0.2, food: 1, culture: 0.8, cost: 30, visitTime: 45 },
});

const KIND_OF_GROUP = { food: "restaurant", sweet: "cafe", outdoors: "park" };

/** The algorithm's kind for a Google place type; null when it has none (shops, bars, landmarks) or the type is missing. */
export function categoryOf(primaryType) {
  if (/theat(er|re)$/.test(primaryType ?? "")) return "theater";
  if (/museum$|^art_gallery$/.test(primaryType ?? "")) return "museum";
  return KIND_OF_GROUP[groupOf(primaryType)] ?? null;
}

const point = place => place.point ?? [place.lat, place.lng];
export const walkingTime = (a, b) => walkMinutes(a.lat, a.lng, b.lat, b.lng);
const stayFor = (minutes, stay) => Math.max(5, Math.round(minutes * stay / 5) * 5); // to 5 minutes: nobody times a visit closer
export const factsOf = (place, facts) => {
  const own = facts.get(place.placeId), category = own?.category ?? categoryOf(place.primaryType);
  return { visitTime: VISIT_MIN, ...PLACEHOLDER_FACTS[category], ...own, category };
};

// Somewhere outdoors whose hours nobody listed is offered until 9 pm, the end of the app's walking day (lib/discover.mjs):
// "hours unknown" isn't a reason to send someone to a riverbank at midnight.
const DAYLIGHT = { periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: 6, minute: 0 }, close: { day, hour: 21, minute: 0 } })) };
let byDaylight = null; // { windows, lit }: on, a park without hours is two facts instead of 6 to 9 (parksByDaylight)
/**
 * Parks after dark (docs/architecture/temporal-data.md), off unless switched on. On, a park nobody listed hours for may be
 * suggested only when it may be entered (the city's parks rule, for the parks the city runs) and there's light to see it by;
 * dark isn't closed, and a park someone chose stays. lit: ids of places named as fine after dark. Off: the 6-to-9 rule above.
 * windows: outdoorWindows (lib/daylight.mjs), or null for off; whoever switches it on brings it along, so nobody else carries the sun.
 * A place can bring a rule of its own (`windows`), which then holds whatever its kind or its listed hours: in a walk from our own list nothing
 * outdoors is in the dark, and our own walks stay as they are. Not for a stop somebody chose (it has no category here).
 */
export function parksByDaylight(windows, { lit = [] } = {}) { byDaylight = windows ? { windows, lit: new Set(lit) } : null; }
// Real hours first; then our list's usual hours for its kind, there to rule a stop out and never to promise one; then a park's.
const windowsFor = (place, category, when) => {
  if (place.windows && category) return place.windows(place, when, 2880);
  const hours = place.hours ?? place.usual;
  return byDaylight && category === "park" && !hours ? byDaylight.windows(place, when, 2880, { lit: byDaylight.lit })
    : openWindows(hours ?? (category === "park" ? DAYLIGHT : null), when, 2880);
};

/**
 * places: from buildSuggestData. facts: Map of Google place id -> our own { category, attributes, cost (dollars a person),
 * visitTime (minutes) }, any part of it; what's missing falls back to its kind's placeholders. null: never suggested.
 * isOpen: open for a whole visit at some point within `horizon` minutes; the search then checks its own arrival time.
 */
export function placesFrom(start, places, when, facts = PLACE_FACTS, { stay = 1, horizon = Infinity } = {}) {
  const [lat, lng] = point(start);
  return places.filter(place => place.placeId !== start.placeId && facts.get(place.placeId) !== null).map(place => {
    const known = factsOf(place, facts), visitTime = stayFor(known.visitTime, stay), fromStart = walkMinutes(lat, lng, place.lat, place.lng);
    const open = windowsFor(place, known.category, when);
    return { ...known, visitTime, id: place.placeId, name: place.name, lat: place.lat, lng: place.lng, fromStart, open,
      distance: distanceM(lat, lng, place.lat, place.lng) / METERS_PER_MILE,
      isOpen: !open || open.some(([from, to]) => Math.max(from, fromStart) + visitTime <= to && Math.max(from, fromStart) + visitTime <= horizon) };
  });
}

/** A stop someone chose, as the engine sees it. What we don't know about it counts for nothing, for or against. */
function anchorFrom(place, places, when, facts, stay) {
  const ours = places.find(item => item.placeId === place.placeId), [lat, lng] = point(place), known = factsOf(ours ?? place, facts.get(place.placeId) === null ? new Map() : facts);
  return { ...known, cost: facts.get(place.placeId)?.cost ?? 0, visitTime: place.stay ?? stayFor(known.visitTime, stay),
    id: place.placeId ?? `at:${lat},${lng}`, name: place.name, lat, lng, fromStart: 0, open: windowsFor(ours ?? place, null, when) };
}

// Our own default limits stretch to hold what you've already chosen, with room for one more; a limit you set doesn't.
function roomFor(anchors, { constraints, asked }) {
  if (!anchors.length) return constraints;
  const { totalCost, totalTime, totalWalkingTime } = calculateItineraryResources(anchors, walkingTime);
  const fit = (key, used, spare) => asked[key] ? constraints[key] : Math.max(constraints[key], used + spare);
  return { ...constraints, maxStops: Math.max(constraints.maxStops, anchors.length + 1), maxTime: fit("maxTime", totalTime, 75), maxBudget: fit("maxBudget", totalCost, 20), maxWalkingTime: fit("maxWalkingTime", totalWalkingTime, 15) };
}

// Family walks leave bars out altogether; for anyone else who's coming only moves the weights.
export const suits = (places, company) => company === "family" ? places.filter(place => groupOf(place.primaryType) !== "drink") : places;
const byIdOrder = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
/** Best liked first, then by id: the same answer whatever order the catalogue arrives in, and the search meets good walks early. */
const inOrder = (places, preferences) => places.map(place => [place, calculateScore(place, preferences)]).sort(([a, x], [b, y]) => y - x || byIdOrder(a, b)).map(([place]) => place);

const WORDS = { restaurant: "somewhere to eat", cafe: "a café", museum: "something to see", park: "time outside", theater: "a show", neighborhood: "somewhere to browse" };
const wordFor = place => place.word ?? (place.category === "neighborhood" && (place.shopping ?? 1) < 0.5 ? "a look around" : WORDS[place.category]); // a square has no shops
export const capital = text => text[0].toUpperCase() + text.slice(1);
const STRONG = 0.7; // an attribute this high is what a place is for
export const isStrong = (place, key) => (place[key] ?? 0) >= STRONG;

/** What a stop adds, from the attributes someone asked for or said they like; null when it's strong on none of them. */
function matchFor(stops, { moods, likes, learned }) {
  for (const [keys, because] of [[moods, () => "as you asked"], [likes, key => learned ? `like ${learned[key].title}` : "which you like"]]) {
    const best = keys.map(key => ({ key, n: stops.filter(stop => isStrong(stop, key)).length })).sort((a, b) => b.n - a.n)[0];
    if (best?.n) return { n: best.n, say: INTERESTS.find(item => item.key === best.key).say, because: because(best.key) };
  }
  return null;
}

/**
 * Why each walk is here, beside the others: what you asked for or like, what sets it apart, then whether it's open. Every
 * word comes from what the search used; the score itself is never shown. On a holiday the listed hours prove nothing.
 */
function whyThese(walks, outing, when) {
  const lone = (key, by) => { // the one that's clearly lowest, by at least this many minutes
    const [first, second] = [...walks].sort((a, b) => a[key] - b[key]);
    return second && second[key] - first[key] >= by ? first : null;
  };
  const nearest = lone("walkMin", 5), shortest = lone("durationMin", 15);
  return walks.map(walk => {
    const match = matchFor(walk.places, outing), bits = [];
    if (match) bits.push(`${match.n * 2 > walk.places.length ? "mostly" : "some"} ${match.say}, ${match.because}`);
    if (walk === nearest) bits.push("the least walking"); else if (walk === shortest) bits.push("the shortest");
    if (bits.length < 2 && walk.stops.every(stop => stop.status === "open") && !holidayFor(when, walk.durationMin)) bits.push("open when you’d get there");
    if (!bits.length) bits.push([...new Set(walk.places.map(wordFor).filter(Boolean))].slice(0, 2).join(", then "));
    return capital(bits.join(" · "));
  });
}

// The search looks at the 40 places you'd like most of those that can fit, for at most 10,000 steps a pick, so a phone never
// waits on it. Measured on every place we have as a start (docs/reviews/2026-12-22-recommender-measurements.md): two and
// three hours are exact; four hours finds the same best walk, and the three together score about 1% under the full search.
// shortcut: liked, not near, picks the 40; with a few hundred places near one start, weigh the distance in too.
const CONSIDER = 40, MAX_STEPS = 10_000;

// What a stop is drawn as (lib/area-art.mjs): by Google's type, or by what we send you there for when the type says little.
const KIND_GROUP = { restaurant: "food", cafe: "sweet", museum: "culture", park: "outdoors", neighborhood: "shop", theater: "activity" };
const drawnAs = (type, kind) => { const group = groupOf(type); return ["other", "activity"].includes(group) ? KIND_GROUP[kind] ?? group : group; };

/** The limits a walk is held to: what you set, or ours, stretched around the places you chose. { minutes, budget } */
export function limitsFrom(stops, data, when, { saved, today, facts = PLACE_FACTS } = {}) {
  const outing = outingFor(saved, today), { maxTime, maxBudget } = roomFor(stops.filter(stop => stop.placeId).map(stop => anchorFrom(stop, data.places, when, facts, outing.stay)), outing);
  return { minutes: maxTime, budget: maxBudget };
}

// What to know before you set off, one thing at most: a stop that shuts soon after you'd get there, hours nobody has listed
// (a street or a park has none to list), or a holiday, when listed hours prove nothing.
function headsUp(places, stops, when, minutes) {
  const soon = stops.find(stop => stop.status === "closes-soon"), unknown = stops.find((stop, i) => stop.status === "unknown" && !["park", "neighborhood"].includes(places[i].category));
  if (soon) return `${soon.name} closes soon after you’d get there`;
  if (unknown) return `Hours unknown at ${unknown.name}`;
  return holidayFor(when, minutes) ? "Holiday hours may differ" : null;
}

/** One pick of the search, as a card shows it. all: every stop in walking order, the first `yours` of them chosen by you and not among the ones added; leaves: when you'd set off. */
function asWalk(all, yours, details, leaves, { score, totalWalkingTime, totalTime, totalCost }) {
  const at = arrivals(all, walkingTime);
  return { places: all.slice(yours), score, walkMin: totalWalkingTime, durationMin: totalTime, cost: totalCost,
    stops: all.slice(yours).map((place, i) => {
      const n = i + yours, { primaryType, hours } = details.get(place.id);
      return { placeId: place.id, name: place.name, group: drawnAs(primaryType, place.category), lat: place.lat, lng: place.lng,
        walkMin: n ? walkingTime(all[n - 1], place) : place.fromStart, arriveMin: at[n], status: atArrival(hours, leaves, at[n]).state };
    }) };
}

/**
 * Up to 3 walks from a starting point. A start with a placeId is your first stop: it stays first, and its stay, cost and
 * walking count (start.stay: minutes there, when it's not the usual visit). Otherwise it's only where you set off.
 * wants: { saved (profile.preferences), today (outingFor), facts, exclude, pick (which of the places that fit the search sees, from
 * them all, best liked first: pickNear in lib/more-walks.mjs), ...any engine option }.
 * Each walk: { stops: [{ placeId, name, group, lat, lng, walkMin, arriveMin, status }], walkMin, durationMin, cost, why, check };
 * stops are the ones added, never the start. status is atArrival's: "unknown" is said, never passed off as open.
 */
export function walksFromStart(start, data, when = new Date(), { saved, today, facts = PLACE_FACTS, exclude = [], constraints = {}, add = null, consider = CONSIDER, pick = places => places.slice(0, consider), ...options } = {}) {
  if (!start || !data?.places?.length) return [];
  const outing = outingFor(saved, today), anchors = start.placeId ? [anchorFrom(start, data.places, when, facts, outing.stay)] : [];
  const limits = { ...roomFor(anchors, outing), ...(add && { minStops: anchors.length + add, maxStops: anchors.length + add }), ...constraints };
  const pool = suits(data.places, outing.company).filter(place => !exclude.includes(place.placeId));
  const places = pick(inOrder(placesFrom(start, pool, when, facts, { stay: outing.stay, horizon: limits.maxTime }), outing.preferences).filter(place => place.isOpen && place.cost <= limits.maxBudget && place.distance <= limits.maxDistance), outing.preferences);
  const byId = new Map(places.map(place => [place.id, place]));
  const { itineraries } = recommendItineraries(places, walkingTime, { preferences: outing.preferences, maxShared: 1, maxSteps: MAX_STEPS, ...options, constraints: limits, anchors });
  const details = new Map(data.places.map(place => [place.placeId, place]));
  const walks = itineraries.map(({ stops, ...totals }) => asWalk([...anchors, ...stops.slice(anchors.length).map(stop => byId.get(stop.id))], anchors.length, details, when, totals));
  const why = whyThese(walks, outing, when);
  return walks.map(({ places, ...walk }, i) => ({ ...walk, why: why[i], check: headsUp(places, walk.stops, when, walk.durationMin) }));
}

/**
 * Up to 3 walks that end where you have to be, on time: dinner before a show. end: { name, point, placeId? }; by: the Date to be at its door.
 * It's the same search asked from the door backwards. The last stop is looked for first, its walk to the door is the first leg, and
 * the hours and the table are turned round with it. So it's as exact as the others, and nothing in lib/itinerary.mjs knows about it.
 * It starts at its first stop: nobody asked where you'd come from. earliest: never set off before this (now).
 * Each walk is walksFromStart's, and beside that { leaveAt: an ISO time, toEnd: the minutes from its last stop to the door }.
 */
export function walksUntil(end, by, data, { saved, today, facts = PLACE_FACTS, exclude = [], constraints = {}, earliest = null, consider = CONSIDER, pick = places => places.slice(0, consider),
  compatibility = DEFAULTS.compatibility, ...options } = {}) {
  if (!end || !data?.places?.length) return [];
  const outing = outingFor(saved, today), room = earliest ? Math.floor((by - earliest) / 60_000) : Infinity;
  const limits = { ...outing.constraints, minStops: 1, ...constraints, maxTime: Math.min(constraints.maxTime ?? outing.constraints.maxTime, room) }, { maxTime } = limits;
  if (!(maxTime > 0)) return [];
  const pool = suits(data.places, outing.company).filter(place => !exclude.includes(place.placeId)), first = new Date(by.getTime() - maxTime * 60_000);
  const turned = placesFrom(end, pool, first, facts, { stay: outing.stay }).map(place => {
    const open = place.open && place.open.map(([from, to]) => [maxTime - to, maxTime - from]); // minutes before you have to be there
    return { ...place, open, isOpen: !open || open.some(([from, to]) => Math.max(from, place.fromStart) + place.visitTime <= Math.min(to, maxTime)) };
  });
  const places = pick(inOrder(turned, outing.preferences).filter(place => place.isOpen && place.cost <= limits.maxBudget && place.distance <= limits.maxDistance), outing.preferences), byId = new Map(places.map(place => [place.id, place]));
  const { itineraries } = recommendItineraries(places, walkingTime, { preferences: outing.preferences, maxShared: 1, maxSteps: MAX_STEPS, ...options,
    compatibility: (later, earlier) => calculateCompatibilityScore(earlier, later, compatibility), constraints: limits });
  const details = new Map(data.places.map(place => [place.placeId, place]));
  const walks = itineraries.map(({ stops, ...totals }) => {
    const all = stops.map(stop => byId.get(stop.id)).reverse(), leaves = new Date(by.getTime() - totals.totalTime * 60_000);
    return { ...asWalk([{ ...all[0], fromStart: 0 }, ...all.slice(1)], 0, details, leaves, totals), leaveAt: leaves.toISOString(), toEnd: all.at(-1).fromStart };
  });
  const why = whyThese(walks, outing, by);
  return walks.map(({ places, ...walk }, i) => ({ ...walk, why: why[i], check: headsUp(places, walk.stops, new Date(walk.leaveAt), walk.durationMin) }));
}

const HOURS_SAY = { open: "open when you get there", "closes-soon": "closes soon after you get there", unknown: "hours unknown" };
const NEAR_MIN = 15; // "within 15 minutes of": how far a next stop may be from the one before it

/**
 * The third stop when you know the first two: up to 3, each scored with the whole walk behind it. The score pairs a stop only
 * with its neighbour, so two rules sit on top: three different kinds when there are three, and a kind the walk doesn't have
 * yet before one it does (unless you're in the mood for something: then that comes first).
 * a: where you set off, a stop only when it's a place. Returns [{ placeId, name, point, kind, walkMin, etaMin, status, reason }].
 */
export function thirdStopsFor(a, b, data, when = new Date(), { saved, today, facts = PLACE_FACTS, constraints = {}, ...options } = {}) {
  if (!a || !b || !data?.places?.length) return [];
  const outing = outingFor(saved, today), second = anchorFrom(b, data.places, when, facts, outing.stay);
  const anchors = a.placeId ? [anchorFrom(a, data.places, when, facts, outing.stay), second] : [{ ...second, fromStart: walkMinutes(...point(a), ...point(b)) }];
  const limits = { ...roomFor(anchors, outing), minStops: anchors.length + 1, maxStops: anchors.length + 1, maxLeg: Math.min(NEAR_MIN, outing.constraints.maxLeg), maxDistance: Infinity, ...constraints };
  const places = inOrder(placesFrom(b, suits(data.places, outing.company), when, facts, { stay: outing.stay, horizon: limits.maxTime }), outing.preferences), byId = new Map(places.map(place => [place.id, place]));
  const { itineraries } = recommendItineraries(places, walkingTime, { preferences: outing.preferences, ...options, limit: 12, constraints: limits, anchors });
  const have = outing.moods.length ? [] : anchors.map(place => place.category), kind = item => item.stops.at(-1).category, old = item => Number(have.includes(kind(item)));
  const ranked = itineraries.map((item, i) => [item, i]).sort(([a, i], [b, j]) => old(a) - old(b) || i - j).map(([item]) => item);
  const first = ranked.filter((item, i) => ranked.findIndex(other => kind(other) === kind(item)) === i);
  return [...first, ...ranked.filter(item => !first.includes(item))].slice(0, 3).map(({ stops }) => {
    const place = byId.get(stops.at(-1).id), from = data.places.find(item => item.placeId === place.id), etaMin = arrivals([...anchors, place], walkingTime).at(-1);
    const status = atArrival(from.hours, when, etaMin).state, match = matchFor([place], outing);
    return { placeId: place.id, name: place.name, point: [place.lat, place.lng], address: from.address, note: from.note, kind: place.category, walkMin: walkingTime(second, place), etaMin, status,
      reason: [match ? `${capital(match.say)}, ${match.because}` : capital(wordFor(place) ?? "a stop"), HOURS_SAY[status]].join(" · ") };
  });
}

/**
 * One more stop for a walk that already has some: where it goes is where the editor would put it (bestInsertIndex), and
 * nothing you chose moves or drops out. draft: [{ placeId, name, point }] in order. The editor has no clock or purse of its
 * own, so only limits you set for today apply. Returns [{ place, min, from, reason }], as the editor lists them.
 */
export function addToWalk(draft, data, when = new Date(), { saved, today, facts = PLACE_FACTS, limit = 4, constraints: more = {}, compatibility = DEFAULTS.compatibility } = {}) {
  if (!draft.length || !draft.every(stop => point(stop).every(Number.isFinite)) || !data?.places?.length) return [];
  const outing = outingFor(saved, today), { constraints, asked } = outing, stops = draft.map(stop => anchorFrom(stop, data.places, when, facts, outing.stay));
  const limits = { maxTime: asked.maxTime ? constraints.maxTime : Infinity, maxBudget: asked.maxBudget ? constraints.maxBudget : Infinity, maxDistance: Infinity, maxLeg: Math.min(NEAR_MIN, constraints.maxLeg), ...more };
  limits.maxWalkingTime = Math.max(constraints.maxWalkingTime, calculateItineraryResources(stops, walkingTime).totalWalkingTime + 2 * NEAR_MIN);
  const places = inOrder(placesFrom(draft[0], suits(data.places, outing.company), when, facts, { stay: outing.stay }), outing.preferences), byId = new Map(places.map(place => [place.id, place]));
  const points = draft.map(point), where = place => bestInsertIndex(points, [place.lat, place.lng]);
  return recommendAdditions(places, stops, where, walkingTime, { preferences: outing.preferences, compatibility, constraints: limits, limit }).map(({ added, index }) => {
    const place = byId.get(added), before = stops[index - 1], from = data.places.find(item => item.placeId === added), match = matchFor([place], outing);
    const eta = arrivals([...stops.slice(0, index), place], walkingTime).at(-1), { state } = atArrival(from.hours, when, eta), min = walkingTime(before, place);
    return { place: from, min, from: before.name, reason: [`${min} min from ${before.name}`, match ? `${match.say}, ${match.because}` : wordFor(place), HOURS_SAY[state]].filter(Boolean).join(" · ") };
  });
}

/**
 * When nothing fits: the one change that would help most, tried in the order it costs least, or null when none does.
 * { limit: "minutes" | "budget" | "walking", value }. Each try is one more search (search: whichever found nothing).
 */
export function whatWouldHelp(start, data, when, { saved, today = {}, search = walksFromStart, ...rest } = {}) {
  const { constraints } = outingFor(saved, today), tries = [];
  for (const minutes of [120, 180, 240]) if (minutes > constraints.maxTime) tries.push({ limit: "minutes", value: minutes, wants: { saved, today: { ...today, minutes } } });
  for (const budget of [20, 50, Infinity]) if (budget > constraints.maxBudget) tries.push({ limit: "budget", value: budget, wants: { saved, today: { ...today, budget } } });
  if (constraints.maxLeg < WALKING.long.maxLeg) tries.push({ limit: "walking", value: "long", wants: { saved, today: { ...today, walking: "long" } } });
  tries.push({ limit: "all", wants: { saved, today: { ...today, minutes: null, budget: null } } }); // no one change is enough: ours instead of yours
  for (const { wants, ...change } of tries) {
    if (search(start, data, when, { ...rest, ...wants, limit: 1 }).length) return change;
  }
  return null;
}

// Chosen stops as the engine sees them, the first one reached from where you set off (start: a point, or that stop itself).
function onTheWay(stops, start, data, when, facts, stay) {
  const all = stops.map(stop => anchorFrom(stop, data.places, when, facts, stay));
  if (all.length && start && !start.placeId) all[0].fromStart = walkMinutes(...point(start), ...point(stops[0]));
  return all;
}

/** Minutes from setting off until each stop, as walksFromStart counts them: the walk's page judges hours at the card's times. */
export const arriveAt = (stops, start, data, when = new Date(), { saved, today, facts = PLACE_FACTS } = {}) =>
  arrivals(onTheWay(stops, start, data, when, facts, outingFor(saved, today).stay), walkingTime);

/**
 * A stop you chose that its listed hours say is shut when you'd get there, and one like it nearby that isn't. It's only ever
 * offered: your stop stays until you change it. stops: [{ placeId, name, point }] from where you set off (start: a point).
 * Returns { index, name, instead: { placeId, name, point, walkMin } | null } for the first such stop, or null.
 */
export function shutOnArrival(stops, start, data, when = new Date(), { saved, today, facts = PLACE_FACTS } = {}) {
  if (!stops.length || !data?.places?.length) return null;
  const outing = outingFor(saved, today), anchors = onTheWay(stops, start, data, when, facts, outing.stay);
  const at = arrivals(anchors, walkingTime), hours = stops.map(stop => data.places.find(place => place.placeId === stop.placeId)?.hours ?? stop.hours);
  const index = stops.findIndex((_, i) => atArrival(hours[i], when, at[i]).state === "closed");
  if (index < 0) return null;
  const shut = anchors[index], taken = new Set(stops.map(stop => stop.placeId));
  const [instead] = placesFrom(shut.id.startsWith("at:") ? { point: [shut.lat, shut.lng] } : { placeId: shut.id, point: [shut.lat, shut.lng] }, suits(data.places, outing.company), when, facts, { stay: outing.stay })
    .filter(place => place.category === shut.category && !taken.has(place.id) && place.fromStart <= NEAR_MIN && place.open && opensFor(place, at[index] + place.fromStart))
    .sort((x, y) => calculateScore(y, outing.preferences) - calculateScore(x, outing.preferences) || x.fromStart - y.fromStart || byIdOrder(x, y));
  return { index, name: stops[index].name, instead: instead ? { placeId: instead.id, name: instead.name, point: [instead.lat, instead.lng], walkMin: instead.fromStart } : null };
}
