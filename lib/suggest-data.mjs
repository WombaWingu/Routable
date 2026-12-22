import { groupOf, suggestNext, suggestRoutes, walkMinutes } from "./suggest.mjs";
import { VISIT_MIN, stopStatus } from "./availability.mjs";

// Builds the inputs for lib/suggest.mjs from the walks already loaded (no network):
// places = every stop with a Google place id; transitions = "A, then B" pairs from the walks.
// There's no completion data yet, so popularity = how many walks include a place.

export function buildSuggestData(walks) {
  const places = new Map();
  const transitions = [];
  for (const walk of walks) {
    const stops = walk.stops.filter(stop => stop.placeId);
    stops.forEach((stop, index) => {
      const place = places.get(stop.placeId) ?? {
        placeId: stop.placeId, name: stop.name, lat: stop.point[0], lng: stop.point[1],
        primaryType: stop.primaryType ?? null, priceLevel: stop.priceLevel ?? null, hours: stop.hours ?? null,
        popularity: 0, note: stop.note, address: stop.address,
      };
      place.popularity += 1;
      places.set(stop.placeId, place);
      if (index > 0) transitions.push({ from: stops[index - 1].placeId, to: stop.placeId, people: 1 });
    });
  }
  return { places: [...places.values()], transitions };
}

/** A walk with our own listed hours for the stops that came without: one you made, a friend's, or a suggestion after a reload. */
export function withHours(walk, places) {
  const lacks = stop => stop.placeId && !stop.hours;
  if (!walk?.stops?.some(lacks)) return walk;
  const known = new Map(places.map(place => [place.placeId, place.hours]));
  return { ...walk, stops: walk.stops.map(stop => lacks(stop) ? { ...stop, hours: known.get(stop.placeId) ?? null } : stop) };
}

// "Who's with you?": how much each kind of place suits the night. A date leans to dessert, a drink and a view;
// friends to food, things to do and a bar; family to museums, parks and something sweet; on your own to things worth
// lingering over alone: a museum, a view, a shop to browse, a coffee. Unknown kinds count 1.
export const COMPANY_WEIGHTS = Object.freeze({
  date: { sweet: 2, drink: 2, outdoors: 2, culture: 1, food: 1, activity: 0.5, shop: 0.5 },
  friends: { food: 2, activity: 2, drink: 1.5, sweet: 1, shop: 1, culture: 0.5, outdoors: 0.5 },
  family: { culture: 2, outdoors: 1.5, sweet: 1.5, food: 1, activity: 1, shop: 0.5, drink: 0 },
  solo: { culture: 2, outdoors: 2, sweet: 1.5, shop: 1.5, food: 1, activity: 0.5, drink: 0.5 },
});

// "Start here": up to 3 three-stop routes from any starting point (your location or a place you picked),
// ranked for who you're with when you've said.
export function routesFromStart(start, data, when, company = null) {
  if (!start?.point || !data?.places?.length) return [];
  const routes = suggestRoutes({
    lat: start.point[0], lng: start.point[1], afterPlaceId: start.placeId ?? null, maxWalkMin: 20, when,
  }, data.places, data.transitions, { length: 3, routes: 6 });
  return onTheme(routes, start.placeId ? [start.placeId] : [], data.places, { maxWalkMin: 25, company });
}

// Keep suggestions on theme: routes whose stops share the walk's kinds of places (bakery walk -> more food) come first,
// and long detours drop out when shorter ones exist. With no theme (just a location) the engine's order stands.
export function onTheme(routes, themePlaceIds, places, { limit = 3, maxWalkMin = 20, company = null } = {}) {
  const byId = new Map(places.map(place => [place.placeId, place]));
  const kind = id => groupOf(byId.get(id)?.primaryType);
  const themes = new Set(themePlaceIds.filter(id => byId.get(id)?.primaryType).map(kind));
  const fit = route => route.stops.filter(stop => themes.has(kind(stop.placeId))).length;
  const weights = COMPANY_WEIGHTS[company];
  const suits = route => weights ? route.stops.reduce((sum, stop) => sum + (weights[kind(stop.placeId)] ?? 1), 0) : 0;
  const short = routes.filter(route => route.walkMin <= maxWalkMin);
  return (short.length ? short : routes).map((route, index) => ({ route, index, fit: fit(route), suits: suits(route) }))
    .sort((a, b) => b.suits - a.suits || b.fit - a.fit || a.index - b.index).slice(0, limit).map(item => item.route);
}

// ---------- Pick a place, then a second place you already know: three different third stops ----------
// Ranks every candidate near B against the whole outing, not just "nearest to B" (weights are a first guess to test):
// 35% sequence fit (something different from A and B), 30% walking from B, 15% who you're with, 10% open when you
// get there, 10% how many walks use it. A is where you set off from (no stay); B gets the usual stay.
const KIND = { food: "a meal", sweet: "something sweet", drink: "a drink", culture: "something to see", outdoors: "time outside",
  shop: "browsing", activity: "something to do", other: "a stop" };
const SAY = { open: "open when you get there", "closes-soon": "closes soon after you get there", unknown: "hours unknown" };
const cap = text => text[0].toUpperCase() + text.slice(1);

export function thirdStops(a, b, data, { company = null, when = new Date(), maxWalkMin = 15, limit = 3 } = {}) {
  if (!a?.point || !b?.point || !data?.places?.length) return [];
  const byId = new Map(data.places.map(place => [place.placeId, place]));
  const kindOf = anchor => anchor.placeId && byId.get(anchor.placeId)?.primaryType ? groupOf(byId.get(anchor.placeId).primaryType) : null;
  const aKind = kindOf(a), bKind = kindOf(b);
  const toB = walkMinutes(a.point[0], a.point[1], b.point[0], b.point[1]);
  const maxPop = Math.max(0, ...data.places.map(place => place.popularity ?? 0));
  const weights = COMPANY_WEIGHTS[company];
  const scored = [];
  for (const place of data.places) {
    if (place.placeId === a.placeId || place.placeId === b.placeId) continue;
    const walk = walkMinutes(b.point[0], b.point[1], place.lat, place.lng);
    if (walk > maxWalkMin) continue;
    const etaMin = toB + VISIT_MIN + walk;
    const status = stopStatus(place.hours, when, etaMin);
    if (status === "closed") continue; // known shut when you'd arrive; unknown stays in
    const kind = groupOf(place.primaryType);
    const known = [aKind, bKind].filter(Boolean);
    const differs = known.filter(other => other !== kind).length;
    const sequence = !known.length ? 0.6 : differs === known.length ? 1 : differs ? 0.5 : 0.1;
    const convenience = Math.exp(-walk / 8);
    const fit = weights ? (weights[kind] ?? 1) / 2 : 0.5;
    const timing = { open: 1, "closes-soon": 0.4, unknown: 0.6 }[status];
    const popularity = maxPop ? Math.log1p(place.popularity ?? 0) / Math.log1p(maxPop) : 0.5; // no data: neutral
    const score = 0.35 * sequence + 0.3 * convenience + 0.15 * fit + 0.1 * timing + 0.1 * popularity;
    const why = known.length && differs === known.length && kind !== "other"
      ? `${cap(KIND[kind])} after ${aKind && aKind !== bKind ? `${KIND[aKind]} and ` : ""}${KIND[bKind ?? aKind]}` : cap(KIND[kind]);
    scored.push({ placeId: place.placeId, name: place.name, point: [place.lat, place.lng], address: place.address, note: place.note,
      kind, walkMin: walk, etaMin, status, score, reason: `${why} · ${SAY[status]}` });
  }
  scored.sort((x, y) => y.score - x.score);
  // three different kinds when there are three; otherwise the best of what's left
  const picks = [];
  for (const item of scored) if (picks.length < limit && !picks.some(pick => pick.kind === item.kind)) picks.push(item);
  for (const item of scored) if (picks.length < limit && !picks.includes(item)) picks.push(item);
  return picks;
}

// "Build from here" where Routable has no walk yet: up to `count` nearby places of the asked-for kinds, each the
// nearest unvisited one to the last (a kind twice in a row only when nothing else is close), every hop on foot.
export function chainNearby(start, places, { count = 3, maxWalkMin = 15 } = {}) {
  const left = places.filter(place => place.point && place.placeId !== start.placeId);
  const out = [];
  let at = start;
  while (out.length < count) {
    const reach = left.map(place => ({ place, min: walkMinutes(at.point[0], at.point[1], place.point[0], place.point[1]) }))
      .filter(item => item.min <= maxWalkMin).sort((a, b) => a.min - b.min);
    if (!reach.length) break;
    const pick = reach.find(item => item.place.icon !== out.at(-1)?.icon) ?? reach[0];
    out.push(pick.place);
    left.splice(left.indexOf(pick.place), 1);
    at = pick.place;
  }
  return out;
}

// ---------- the walk editor ----------
const flatDistance = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180));

/** Where a new stop adds the least walking: an index from 1 to points.length (stop 1 stays put: it's the meeting spot).
 * points and point are [lat, lng]. Ties go to the end. */
export function bestInsertIndex(points, point) {
  if (points.length < 2) return points.length;
  let best = points.length, bestCost = flatDistance(points.at(-1), point);
  for (let i = 1; i < points.length; i++) {
    const cost = flatDistance(points[i - 1], point) + flatDistance(point, points[i]) - flatDistance(points[i - 1], points[i]);
    if (cost < bestCost) { best = i; bestCost = cost; }
  }
  return best;
}

/** Stops from our walks within a short walk of any stop in the draft, closest first: [{ place, min, from }]. */
export function nearbyForDraft(places, draft, { limit = 4, maxWalkMin = 12 } = {}) {
  const taken = new Set(draft.map(stop => stop.placeId).filter(Boolean));
  return places.filter(place => !taken.has(place.placeId)).map(place => {
    const closest = draft.map(stop => ({ stop, min: walkMinutes(stop.point[0], stop.point[1], place.lat, place.lng) }))
      .sort((a, b) => a.min - b.min)[0];
    return closest && { place, min: closest.min, from: closest.stop.name };
  }).filter(item => item && item.min <= maxWalkMin)
    .sort((a, b) => a.min - b.min || (b.place.popularity ?? 0) - (a.place.popularity ?? 0)).slice(0, limit);
}

const GROUP_WORD = { food: "food", sweet: "something sweet", drink: "a drink", culture: "something to see", outdoors: "time outside", shop: "a shop", activity: "something to do" };

/**
 * "Good next stops" in the editor: what to add after the stops you've pinned (addendum §2). Each idea is scored on how
 * far it is from your last stop, whether it's open when you'd get there, variety after the last stop, fit for who you're
 * with, and it never sends you back toward where you started. Every reason comes from a real signal.
 * draft: [{ placeId, name, point: [lat, lng] }] in walking order. Returns [{ place, min, from, reason }].
 */
export function nextStopIdeas(data, draft, { when = new Date(), company = null, limit = 4, maxWalkMin = 15 } = {}) {
  const last = draft.at(-1);
  if (!last?.point || !data?.places?.length) return [];
  const byId = new Map(data.places.map(place => [place.placeId, place]));
  const lastGroup = groupOf(byId.get(last.placeId)?.primaryType);
  const first = draft[0];
  const arrive = new Date(when.getTime() + draft.length * VISIT_MIN * 60_000);
  const options = suggestNext({ lat: last.point[0], lng: last.point[1], afterPlaceId: last.placeId ?? null, maxWalkMin, when: arrive,
    exclude: draft.map(stop => stop.placeId).filter(Boolean), limit: 12 }, data.places, data.transitions);
  const weights = COMPANY_WEIGHTS[company];
  const fromFirst = (lat, lng) => walkMinutes(first.point[0], first.point[1], lat, lng);
  const lastFromFirst = draft.length > 1 ? fromFirst(last.point[0], last.point[1]) : 0;
  return options.map(option => {
    const back = draft.length > 1 && fromFirst(option.lat, option.lng) < lastFromFirst * 0.7; // heading back where you began
    const varied = lastGroup !== "other" && option.group !== "other" && option.group !== lastGroup;
    const suits = weights ? (weights[option.group] ?? 1) : 1;
    const score = option.score + (varied ? 0.1 : 0) + 0.05 * suits - (back ? 0.25 : 0);
    const bits = [`${option.walkMin} min from ${last.name}`];
    if (option.reasons.includes("Open now")) bits.push("open when you’d get there");
    if (varied && GROUP_WORD[option.group]) bits.push(`${GROUP_WORD[option.group]} for a change`);
    // the engine's "went here next" counts curated walks that go there next, not people: say what it is
    if (option.reasons.some(reason => reason.endsWith("went here next"))) bits.push("next on an ontheway walk");
    return { place: byId.get(option.placeId), min: option.walkMin, from: last.name, reason: bits.join(" · "), score, back };
  }).filter(item => item.place).sort((a, b) => a.back - b.back || b.score - a.score).slice(0, limit)
    .map(({ score, back, ...item }) => item);
}
