// The first screen's walks: our own ready-made ones, scored with the founder's algorithm (lib/itinerary.mjs) for one person.
// A score is a sum, so a long walk would win by having more stops; here it's per stop, because these lengths are already set.
// Walks that are mostly what you like come before the ones with some of it. Measured on our 54 walks, on
// four days: that and the sharper weights (lib/outing.mjs) took the stops that match from half to about seven in ten.
// No Google calls.
import { holidayFor, walkAvailability } from "./availability.mjs";
import { GOOD_WITH, minutesLeft } from "./discover.mjs";
import { calculateItineraryScore, DEFAULTS, selectDiverseItineraries } from "./itinerary.mjs";
import { capital, factsOf, isStrong, suits, walkingTime } from "./itinerary-data.mjs";
import { INTERESTS, outingFor } from "./outing.mjs";
import { PLACE_FACTS } from "./place-facts.mjs";
import { bostonDayKey, DEFAULT_START_MIN, planWhen } from "./plan-day.mjs";
import { suitsCompany } from "./route-filters.mjs";

const HOUR = 3_600_000;
const stopsOf = (walk, facts) => walk.stops.map(stop => ({ ...factsOf(stop, facts), id: stop.placeId ?? stop.name, name: stop.name, lat: stop.point[0], lng: stop.point[1] }));
const has = (stops, key) => stops.filter(stop => isStrong(stop, key));

/** A walk for one person: its stops as the algorithm sees them, the ones that are what they like, and the score. */
function fitOf(walk, outing, facts) {
  const stops = stopsOf(walk, facts), yours = stops.filter(stop => outing.likes.some(key => isStrong(stop, key)));
  return { walk, stops, yours, mostly: yours.length * 2 > stops.length,
    score: calculateItineraryScore(stops, outing.preferences, DEFAULTS.compatibility, walkingTime, outing.constraints) / stops.length };
}

/** The same walks, what you like first. Without a taste, the list as it came. */
export function fitFirst(walks, saved, facts = PLACE_FACTS) {
  const outing = outingFor(saved);
  if (!outing.likes.length) return walks;
  return walks.map(walk => fitOf(walk, outing, facts)).sort((a, b) => b.mostly - a.mostly || b.score - a.score).map(({ walk }) => walk);
}

/** What a card says it has of yours, in the words you picked it by: "Mostly history", "Some nature", or two of them. Only ever counted stops. */
function labelFor({ stops }, likes) {
  const found = INTERESTS.filter(({ key }) => likes.includes(key)).map(({ key, label }) => ({ name: label.toLowerCase(), n: has(stops, key).length })).filter(item => item.n).sort((a, b) => b.n - a.n);
  return found[0].n * 2 > stops.length ? `Mostly ${found[0].name}` : found.length > 1 ? capital(`${found[0].name}, ${found[1].name}`) : `Some ${found[0].name}`;
}

/**
 * Up to three walks for the first screen: [{ walk, label, reason, hours }], hours null when there
 * is nothing true to say. saved: profile.preferences, through withLearned.
 * now: the clock. What you can do now comes first; a walk that's shut or too long for what's left of today can still fill
 * the row when it's open the next noon, and its hours say when. So the evening is never an empty screen.
 */
export function pickedForYou(walks, { saved, company = null, hidden = new Set(), done = new Set(), now = new Date(), limit = 3, facts = PLACE_FACTS } = {}) {
  const outing = outingFor(saved, { company }), { maxWalkingTime, maxLeg } = outing.constraints;
  const nextNoon = bostonDayKey(new Date(now.getTime() + 12 * HOUR)), noon = planWhen(nextNoon, DEFAULT_START_MIN, now), day = nextNoon === bostonDayKey(now) ? "" : "tomorrow ";
  const statusAt = (walk, when) => (walk.durationMin ?? 90) <= minutesLeft(when) ? walkAvailability(walk, when).status : "closed";
  const hoursOf = ({ status, later }) => status === "unknown" ? "Hours not listed, so check first" : holidayFor(later ? noon : now) ? later ? `For ${day}noon; holiday hours may differ` : null
    : later ? `Open ${day}at noon` : status === "good" ? "Open when you’d get there" : null;
  const fits = walks.flatMap(walk => {
    if (String(walk.id).includes(":") || hidden.has(walk.id) || !walk.stops.length || suits(walk.stops, company).length < walk.stops.length) return [];
    const fit = fitOf(walk, outing, facts), legs = fit.stops.slice(1).map((stop, i) => walkingTime(fit.stops[i], stop));
    if ((outing.likes.length && !fit.yours.length) || legs.some(min => min > maxLeg) || legs.reduce((sum, min) => sum + min, 0) > maxWalkingTime) return [];
    const today = statusAt(walk, now), later = today === "closed", status = later ? statusAt(walk, noon) : today;
    // open now, then not done yet, then mostly yours, then good for who's coming; the score decides within each (it stays well under 10)
    return status === "closed" ? [] : [{ ...fit, later, status, score: fit.score + 10 * (8 * !later + 4 * !done.has(walk.id) + 2 * fit.mostly + suitsCompany(walk, company)) }];
  });
  return selectDiverseItineraries(fits, limit, DEFAULTS.gamma, DEFAULTS.alpha, 1).map(fit => ({ walk: fit.walk,
    label: outing.likes.length ? labelFor(fit, outing.likes) : fit.walk.area,
    reason: [(outing.likes.length ? fit.yours : fit.stops).slice(0, 2).map(stop => stop.name).join(" and "),
      !outing.likes.length && suitsCompany(fit.walk, company) && GOOD_WITH[company]].filter(Boolean).join(" · "),
    hours: hoursOf(fit) }));
}

/**
 * What the walks you hearted or finished say you like, strongest first: [{ key, label, verb, title }]. A walk counts
 * for an interest when at least half its stops are strong in it; a heart counts double and it takes two, as in tasteDetail.
 * title: the latest walk it came from, hearts first. taste.off: interests, or the older kinds of walk, you had it forget.
 */
export function tasteFrom({ favorites = [], completions = [], taste } = {}, walks, facts = PLACE_FACTS) {
  const byId = new Map(walks.map(walk => [walk.id, walk])), off = new Set(taste?.off ?? []), found = new Map();
  const learn = (id, worth, verb) => {
    const walk = byId.get(id);
    if (!walk?.stops?.length || off.has(walk.category)) return;
    const stops = walk.stops.map(stop => factsOf(stop, facts)); // no distances here: a stop you logged may have no place on the map
    for (const { key, label } of INTERESTS) if (!off.has(key) && has(stops, key).length * 2 >= stops.length) {
      const item = found.get(key) ?? { key, label, verb, title: walk.title, n: 0 };
      found.set(key, { ...item, n: item.n + worth });
    }
  };
  favorites.forEach(id => learn(id, 2, "hearted")); // newest first already
  [...completions].sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt))).forEach(item => learn(item.walkId, 1, "walked"));
  return [...found.values()].filter(item => item.n >= 2).sort((a, b) => b.n - a.n);
}

/** Your own picks as they are; without any, the two strongest things learned, and the walk they came from. */
export const withLearned = (saved, learned) => outingFor(saved).likes.length || !learned.length ? saved
  : { ...saved, likes: learned.slice(0, 2).map(item => item.key), learned: { verb: learned[0].verb, title: learned[0].title } };
