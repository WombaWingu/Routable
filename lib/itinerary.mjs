// Walks built from what you like: the founder's recommendation algorithm (docs/designs/2026-12-21-itinerary-recommender.md
// has the maths, every change made to it and what each means for the walks you get). Pure functions: no network, no
// database, no clock. lib/itinerary-data.mjs turns the app's places into its inputs.
//
//   score = sum of each stop's utility + lambda × each neighbouring pair's compatibility − mu × each leg's share of the walking limit
//   The walk to the first stop is a leg too, when a place says how many minutes it is from the start (fromStart).
//   picks = the best score, then again and again the best score − gamma × likeness to the closest walk already picked
//
// Hard limits come before any score: money, time, walking, and each stop open from when you'd get there until you'd leave.
// A stop someone chose themselves (chosen: true) is never dropped, moved or judged; it only uses up what it uses up.

/** Every number that changes what's recommended lives here; any of them can be overridden per call. */
export const DEFAULTS = Object.freeze({
  preferences: Object.freeze({ architecture: 0.8, nature: 0.3, food: 0.9, culture: 0.5 }),
  constraints: Object.freeze({ maxBudget: 20, maxDistance: 2, maxTime: 120, maxWalkingTime: 60, minStops: 2, maxStops: 5 }), // dollars, miles, minutes
  lambda: 0.3, // how much two neighbouring stops suiting each other counts
  mu: 0.2,     // how much walking costs
  gamma: 0.5,  // how much a pick loses for being like one already picked (0 or more)
  alpha: 0.7,  // of that likeness, the share from having the same places; the rest is from the same kinds (0 to 1)
  limit: 3,    // how many walks to pick
  maxSteps: 100_000, // per pick, so a phone never hangs: past it the best walk found so far is taken, and the answer is marked inexact
  // from the row's kind to the column's: order matters. A kind that isn't here is neutral (0).
  compatibility: Object.freeze({
    restaurant: { restaurant: -0.8, cafe: 0.5, museum: 0.6, park: 0.8, theater: 1, neighborhood: 0.6 },
    cafe: { restaurant: 0.5, cafe: -0.8, museum: 0.8, park: 0.8, theater: 0.4, neighborhood: 0.7 },
    museum: { restaurant: 0.6, cafe: 0.8, museum: -0.5, park: 0.9, theater: 0.3, neighborhood: 0.8 },
    park: { restaurant: 0.9, cafe: 0.8, museum: 0.75, park: -0.3, theater: 0.4, neighborhood: 0.7 },
    theater: { restaurant: 1, cafe: 0.4, museum: 0.3, park: 0.4, theater: -0.7, neighborhood: 0.6 },
    neighborhood: { restaurant: 0.6, cafe: 0.7, museum: 0.8, park: 0.9, theater: 0.6, neighborhood: 0.2 },
  }),
});

// Scores closer than this are a tie, and the first one found wins: the same sum added up in another order differs by 1e-16.
const TIE = 1e-9;
const known = value => Number.isFinite(value) ? value : 0;

/** How much you'd like a place, 0 to 1: its attributes averaged by your preferences. No preferences: 0. A gap counts as 0. */
export function calculateScore(place, preferences) {
  let numerator = 0, denom = 0;
  for (const key of Object.keys(preferences)) {
    const weight = Math.max(0, known(preferences[key])); // a weight below 0 would turn the average inside out
    numerator += known(place[key]) * weight;
    denom += weight;
  }
  return denom === 0 ? 0 : numerator / denom;
}

/** compatibility: the table, or a function of the two places that has the table's say wherever it has none of its own. */
export const calculateCompatibilityScore = (place1, place2, compatibility) => typeof compatibility === "function" ? compatibility(place1, place2)
  : compatibility[place1.category]?.[place2.category] ?? 0;

/** What a leg costs the score. walkingTime(from, to) gives minutes. */
export function calculateWalkingError(place1, place2, walkingTime, constraints, mu = DEFAULTS.mu) {
  // with a limit of 0 only 0-minute legs are valid, and they cost nothing
  return constraints.maxWalkingTime > 0 ? mu * (walkingTime(place1, place2) / constraints.maxWalkingTime) : 0;
}

const toFirstStop = itinerary => itinerary[0]?.fromStart ?? 0;

export function calculateItineraryResources(itinerary, walkingTime) {
  let totalCost = 0, totalVisitingTime = 0, totalWalkingTime = toFirstStop(itinerary);
  for (let i = 0; i < itinerary.length; i++) {
    totalCost += itinerary[i].cost;
    totalVisitingTime += itinerary[i].visitTime;
    if (i < itinerary.length - 1) totalWalkingTime += walkingTime(itinerary[i], itinerary[i + 1]);
  }
  return { totalCost, totalVisitingTime, totalWalkingTime, totalTime: totalVisitingTime + totalWalkingTime };
}

/** Minutes after setting off that you'd reach each stop: every leg and every stay before it. */
export function arrivals(itinerary, walkingTime) {
  let at = toFirstStop(itinerary);
  return itinerary.map((place, i) => {
    if (i) at += itinerary[i - 1].visitTime + walkingTime(itinerary[i - 1], place);
    return at;
  });
}

/** Open from when you'd arrive until you'd leave. open: [[from, to]] in minutes after setting off; null: nobody knows, which isn't shut. */
export const opensFor = (place, arrive) => !place.open || place.open.some(([from, to]) => from <= arrive && arrive + place.visitTime <= to);

/** More of one sort (place.once) than atMost allows: { meal: 1 }. What someone chose counts, and is never too many itself. */
const tooMany = (itinerary, atMost) => itinerary.some(place => !place.chosen && itinerary.filter(other => other.once === place.once).length > (atMost[place.once] ?? Infinity));

/**
 * Within every limit, no place twice, and every stop open for the whole visit. A cost or time nobody knows makes the total
 * NaN, which is within nothing. maxLeg (optional): the longest single walk. Stops someone chose skip those last two.
 * atMost (optional; without it there's no such rule): how many stops of a sort one walk may have.
 */
export function isValidItinerary(itinerary, constraints, walkingTime) {
  const { totalCost, totalTime, totalWalkingTime } = calculateItineraryResources(itinerary, walkingTime);
  if (!(itinerary.length > 0 && new Set(itinerary.map(place => place.id)).size === itinerary.length
    && totalCost <= constraints.maxBudget && totalTime <= constraints.maxTime && totalWalkingTime <= constraints.maxWalkingTime)
    || constraints.atMost && tooMany(itinerary, constraints.atMost)) return false;
  const { maxLeg = Infinity } = constraints, arrive = arrivals(itinerary, walkingTime);
  return itinerary.every((place, i) => place.chosen
    || ((i ? walkingTime(itinerary[i - 1], place) : toFirstStop(itinerary)) <= maxLeg && opensFor(place, arrive[i])));
}

/** Whether two places fit together in one walk, in this order. */
export const bestCombo = (place1, place2, constraints, walkingTime) => isValidItinerary([place1, place2], constraints, walkingTime);

export function calculateItineraryScore(itinerary, preferences, compatibility, walkingTime, constraints, lambda = DEFAULTS.lambda, mu = DEFAULTS.mu) {
  let score = 0;
  for (const place of itinerary) score += calculateScore(place, preferences);
  score -= calculateWalkingError(null, itinerary[0], () => toFirstStop(itinerary), constraints, mu);
  for (let i = 0; i < itinerary.length - 1; i++) {
    score += lambda * calculateCompatibilityScore(itinerary[i], itinerary[i + 1], compatibility)
      - calculateWalkingError(itinerary[i], itinerary[i + 1], walkingTime, constraints, mu);
  }
  return score;
}

export const rankPlaces = (places, preferences) => places
  .map(place => ({ name: place.name, score: calculateScore(place, preferences) })).sort((a, b) => b.score - a.score);

/** The places worth considering. One with a cost, distance or visit time nobody knows (or below 0) is left out: null <= 20 would call it free. */
export const filterPlaces = (places, constraints) => places
  .filter(place => [place.cost, place.distance, place.visitTime].every(value => Number.isFinite(value) && value >= 0)
    && place.cost <= constraints.maxBudget && place.distance <= constraints.maxDistance && place.isOpen === true);

const describe = (itinerary, score, walkingTime) => ({
  stops: itinerary.map(({ id, name, category, chosen }) => ({ id, name, category, ...(chosen && { chosen }) })), score, ...calculateItineraryResources(itinerary, walkingTime),
});

const asChosen = anchors => anchors.map(place => ({ ...place, chosen: true }));

/**
 * Every valid walk in every order. Grows with places^stops: the reference the search below is tested against, not for a real
 * catalogue. anchors: stops already chosen, in their order; every walk starts with them and adds at least one.
 */
export function generateItineraries(places, preferences, constraints, walkingTime, compatibility, lambda = DEFAULTS.lambda, mu = DEFAULTS.mu, anchors = []) {
  const { minStops, maxStops } = { ...DEFAULTS.constraints, ...constraints };
  const result = [];
  const explore = current => {
    if (current.length > anchors.length && !isValidItinerary(current, constraints, walkingTime)) return;
    if (current.length > anchors.length && current.length >= minStops) {
      result.push(describe(current, calculateItineraryScore(current, preferences, compatibility, walkingTime, constraints, lambda, mu), walkingTime));
    }
    if (current.length >= maxStops) return;
    for (const place of places) if (!current.some(stop => stop.id === place.id)) explore([...current, place]);
  };
  explore(asChosen(anchors));
  return result;
}

/**
 * The share of ids (or kinds) two walks have in common, 0 to 1. Unknown kinds don't count as the same kind, and stops you
 * chose yourself don't count at all: every suggestion has those, so they'd only blur how the suggestions differ.
 * open: how many stops itineraryA may still gain; then this is the least alike the two can end up.
 */
export function calculateSimilarity(itineraryA, itineraryB, key, open = 0) {
  const values = itinerary => new Set(itinerary.stops.filter(stop => !stop.chosen).map(stop => stop[key]).filter(value => value != null));
  const setA = values(itineraryA), setB = values(itineraryB); // counted by hand: Set.intersection needs Safari 17, we support 16.4
  let shared = 0;
  for (const value of setA) if (setB.has(value)) shared += 1;
  return shared === 0 ? 0 : shared / (setA.size + setB.size - shared + open);
}

export const calculateWeightSimilarity = (itineraryA, itineraryB, alpha = DEFAULTS.alpha, open = 0) =>
  alpha * calculateSimilarity(itineraryA, itineraryB, "id", open) + (1 - alpha) * calculateSimilarity(itineraryA, itineraryB, "category", open);

export function calculatedAdjustedScore(itinerary, selectedItineraries, gamma = DEFAULTS.gamma, alpha = DEFAULTS.alpha, open = 0) {
  if (selectedItineraries.length === 0) return itinerary.score;
  return itinerary.score - gamma * Math.max(...selectedItineraries.map(selected => calculateWeightSimilarity(itinerary, selected, alpha, open)));
}

/**
 * Whether two walks may both be offered: never the same places in another order, and at most maxShared places in common
 * (stops you chose aside). The likeness penalty alone lets near-copies through: it takes at most gamma off, less than one stop adds.
 */
const apart = (a, b, maxShared) => {
  const theirs = new Set(b.stops.filter(stop => !stop.chosen).map(stop => stop.id));
  return calculateSimilarity(a, b, "id") < 1 && a.stops.filter(stop => theirs.has(stop.id)).length <= maxShared;
};

/** The best walk, then the best that's least like those picked. The same places in another order are the same walk. */
export function selectDiverseItineraries(itineraries, limit = DEFAULTS.limit, gamma = DEFAULTS.gamma, alpha = DEFAULTS.alpha, maxShared = Infinity) {
  const selected = [];
  let remaining = [...itineraries];
  while (selected.length < limit && remaining.length > 0) {
    let bestScore = -Infinity, bestCandidate = null;
    for (const candidate of remaining) {
      const adjustedScore = calculatedAdjustedScore(candidate, selected, gamma, alpha);
      if (adjustedScore > bestScore + TIE) { bestScore = adjustedScore; bestCandidate = candidate; }
    }
    if (!bestCandidate) break;
    selected.push(bestCandidate);
    remaining = remaining.filter(candidate => apart(candidate, bestCandidate, maxShared));
  }
  return selected;
}

const SLOTS = 120;
/**
 * most(i, k, left): the most a walk now at place i can still gain from up to k more stops with `left` of one resource
 * (minutes or dollars) to spend. It may come back to a place and ignores every other limit, so it is never too low; the
 * resource is cut into 120 slots, always rounded in the walk's favour. gains[i][j]: what stop j adds after i (-Infinity: never).
 */
function ceilings(gains, uses, max, stops) {
  const n = gains.length, width = SLOTS + 1;
  const slot = max > 0 && max < Infinity ? max / SLOTS : Infinity; // Infinity: nothing to run out of
  const rows = [new Float64Array(n * width)];
  for (let k = 1; k < stops; k++) {
    const row = new Float64Array(n * width), before = rows[k - 1];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const gain = gains[i][j], used = Math.floor(uses[i][j] / slot);
      if (gain === -Infinity) continue;
      for (let t = used; t < width; t++) {
        const total = gain + before[j * width + t - used];
        if (total > row[i * width + t]) row[i * width + t] = total;
      }
    }
    rows.push(row);
  }
  return (i, k, left) => rows[k][i * width + (slot === Infinity ? SLOTS : Math.min(SLOTS, Math.ceil(left / slot)))];
}

/**
 * The walks to recommend: filterPlaces, then the same picks as selectDiverseItineraries(generateItineraries(…)) without
 * listing every walk. Each pick is one search of the same tree in the same order, skipping a branch only when even its
 * ceiling can't beat the best so far. Returns { itineraries, exact }; exact is false when a pick ran out of steps.
 * walkingTime(from, to) gives minutes. options: anything in DEFAULTS; constraints may be given in part.
 * anchors: stops already chosen, in their order. Every walk starts with them, then adds at least one; what they cost, take
 * and need walking counts towards the limits, so when they alone go past one there's nothing to add.
 * maxShared (optional): the most places any two of the walks may have in common.
 */
export function recommendItineraries(places, walkingTime, options = {}) {
  const { preferences, compatibility, lambda, mu, gamma, alpha, limit, maxSteps, maxShared = Infinity } = { ...DEFAULTS, ...options };
  const constraints = { ...DEFAULTS.constraints, ...options.constraints }, { maxLeg = Infinity, atMost } = constraints;
  if (!(gamma >= 0 && alpha >= 0 && alpha <= 1)) throw new RangeError("gamma must be 0 or more, and alpha between 0 and 1");
  const anchors = asChosen(options.anchors ?? []), first = anchors.length; // where the places we may add begin in the pool
  const pool = [...anchors, ...filterPlaces(places, constraints)], n = pool.length;
  const { maxBudget, maxTime, maxWalkingTime } = constraints, minStops = Math.max(first + 1, constraints.minStops), maxStops = Math.min(constraints.maxStops, n);
  const utility = pool.map(place => calculateScore(place, preferences));
  const legs = pool.map(from => pool.map(to => from.id === to.id ? NaN : walkingTime(from, to)));
  const gains = pool.map((from, i) => pool.map((to, j) => j < first || !(legs[i][j] <= Math.min(maxWalkingTime, maxLeg)) ? -Infinity
    : utility[j] + lambda * calculateCompatibilityScore(from, to, compatibility) - calculateWalkingError(from, to, () => legs[i][j], constraints, mu)));
  const mostInTime = ceilings(gains, legs.map(row => row.map((leg, j) => leg + pool[j].visitTime)), maxTime, maxStops);
  const mostForMoney = ceilings(gains, legs.map(row => row.map((_, j) => pool[j].cost)), maxBudget, maxStops);

  const itineraries = [];
  let exact = true;
  const pickNext = () => {
    let best = -Infinity, found = null, steps = 0;
    const path = [];
    const soFar = score => ({ stops: path.map(i => pool[i]), score });
    const visit = (score, cost, time, walking) => {
      if (++steps > maxSteps) { exact = false; return; }
      const i = path.at(-1), left = maxStops - path.length;
      if (path.length >= minStops && score > best + TIE) {
        const adjusted = calculatedAdjustedScore(soFar(score), itineraries, gamma, alpha);
        if (adjusted > best + TIE && itineraries.every(item => apart(soFar(score), item, maxShared))) { best = adjusted; found = [...path]; }
      }
      if (left <= 0) return;
      const ceiling = score + Math.min(mostInTime(i, left, maxTime - time), mostForMoney(i, left, maxBudget - cost));
      if (ceiling <= best + TIE || calculatedAdjustedScore(soFar(ceiling), itineraries, gamma, alpha, left) <= best + TIE) return;
      for (let j = first; j < n; j++) {
        if (gains[i][j] === -Infinity || path.some(k => pool[k].id === pool[j].id)) continue;
        if (atMost && path.filter(k => pool[k].once === pool[j].once).length >= atMost[pool[j].once]) continue;
        const next = [score + gains[i][j], cost + pool[j].cost, time + legs[i][j] + pool[j].visitTime, walking + legs[i][j]];
        if (!(next[1] <= maxBudget && next[2] <= maxTime && next[3] <= maxWalkingTime && opensFor(pool[j], time + legs[i][j]))) continue;
        path.push(j);
        visit(...next);
        path.pop();
      }
    };
    const setOffWith = start => {
      const stops = start.map(i => pool[i]), { totalCost, totalTime, totalWalkingTime } = calculateItineraryResources(stops, walkingTime);
      path.push(...start);
      visit(calculateItineraryScore(stops, preferences, compatibility, walkingTime, constraints, lambda, mu), totalCost, totalTime, totalWalkingTime);
      path.length = 0;
    };
    if (first) setOffWith(anchors.map((_, i) => i));
    else for (let i = 0; i < n && maxStops > 0; i++) if (isValidItinerary([pool[i]], constraints, walkingTime)) setOffWith([i]);
    return found?.map(i => pool[i]);
  };
  while (itineraries.length < limit) {
    const next = pickNext();
    if (!next) break;
    itineraries.push(describe(next, calculateItineraryScore(next, preferences, compatibility, walkingTime, constraints, lambda, mu), walkingTime));
  }
  return { itineraries, exact };
}

/**
 * One more stop for a walk that already has several, none of which moves relative to the others. where(place) says at which
 * index it would go in. Each walk is scored whole, so what counts is the walk you'd end up with; the picks are then as
 * different as any other. A place that would make you reach a chosen stop after it shuts is out.
 * Returns [{ ...an itinerary, added, index }], best first.
 */
export function recommendAdditions(places, stops, where, walkingTime, options = {}) {
  const { preferences, compatibility, lambda, mu, gamma, alpha, limit } = { ...DEFAULTS, ...options };
  const constraints = { ...DEFAULTS.constraints, ...options.constraints };
  const chosen = asChosen(stops), before = arrivals(chosen, walkingTime);
  const met = chosen.filter((place, i) => opensFor(place, before[i])); // the ones already shut when you'd get there can't get worse
  const walks = filterPlaces(places, constraints).flatMap(place => {
    const index = where(place), itinerary = [...chosen.slice(0, index), place, ...chosen.slice(index)];
    if (!isValidItinerary(itinerary, constraints, walkingTime)) return [];
    const after = arrivals(itinerary, walkingTime);
    if (!itinerary.every((stop, i) => !met.includes(stop) || opensFor(stop, after[i]))) return [];
    return [{ ...describe(itinerary, calculateItineraryScore(itinerary, preferences, compatibility, walkingTime, constraints, lambda, mu), walkingTime), added: place.id, index }];
  });
  return selectDiverseItineraries(walks, limit, gamma, alpha);
}
