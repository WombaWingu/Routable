// Walks built from what you like: the founder's recommendation algorithm (docs/designs/2026-12-21-itinerary-recommender.md
// has the maths, every change made to it and what each means for the walks you get). Pure functions: no network, no
// database, no clock. lib/itinerary-data.mjs turns the app's places into its inputs.
//
//   score = sum of each stop's utility + lambda × each neighbouring pair's compatibility − mu × each leg's share of the walking limit
//   The walk to the first stop is a leg too, when a place says how many minutes it is from the start (fromStart).
//   picks = the best score, then again and again the best score − gamma × likeness to the closest walk already picked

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
    numerator += known(place[key]) * known(preferences[key]);
    denom += known(preferences[key]);
  }
  return denom === 0 ? 0 : numerator / denom;
}

export const calculateCompatibilityScore = (place1, place2, compatibility) => compatibility[place1.category]?.[place2.category] ?? 0;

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

/** Within every limit, no place twice. A cost or time nobody knows makes the total NaN, which is within nothing. */
export function isValidItinerary(itinerary, constraints, walkingTime) {
  const { totalCost, totalTime, totalWalkingTime } = calculateItineraryResources(itinerary, walkingTime);
  return itinerary.length > 0 && new Set(itinerary.map(place => place.id)).size === itinerary.length
    && totalCost <= constraints.maxBudget && totalTime <= constraints.maxTime && totalWalkingTime <= constraints.maxWalkingTime;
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

/** The places worth considering. One with a cost, distance or visit time nobody knows is left out: null <= 20 would call it free. */
export const filterPlaces = (places, constraints) => places
  .filter(place => [place.cost, place.distance, place.visitTime].every(Number.isFinite)
    && place.cost <= constraints.maxBudget && place.distance <= constraints.maxDistance && place.isOpen === true);

const describe = (itinerary, score, walkingTime) => ({
  stops: itinerary.map(({ id, name, category }) => ({ id, name, category })), score, ...calculateItineraryResources(itinerary, walkingTime),
});

/** Every valid walk in every order. Grows with places^stops: the reference the search below is tested against, not for a real catalogue. */
export function generateItineraries(places, preferences, constraints, walkingTime, compatibility, lambda = DEFAULTS.lambda, mu = DEFAULTS.mu) {
  const { minStops, maxStops } = { ...DEFAULTS.constraints, ...constraints };
  const result = [];
  const explore = current => {
    if (current.length > 0 && !isValidItinerary(current, constraints, walkingTime)) return;
    if (current.length >= Math.max(1, minStops)) {
      result.push(describe(current, calculateItineraryScore(current, preferences, compatibility, walkingTime, constraints, lambda, mu), walkingTime));
    }
    if (current.length >= maxStops) return;
    for (const place of places) if (!current.some(stop => stop.id === place.id)) explore([...current, place]);
  };
  explore([]);
  return result;
}

/**
 * The share of ids (or kinds) two walks have in common, 0 to 1. Unknown kinds don't count as the same kind.
 * open: how many stops itineraryA may still gain; then this is the least alike the two can end up.
 */
export function calculateSimilarity(itineraryA, itineraryB, key, open = 0) {
  const values = itinerary => new Set(itinerary.stops.map(stop => stop[key]).filter(value => value != null));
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

/** The best walk, then the best that's least like those picked. The same places in another order are the same walk. */
export function selectDiverseItineraries(itineraries, limit = DEFAULTS.limit, gamma = DEFAULTS.gamma, alpha = DEFAULTS.alpha) {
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
    remaining = remaining.filter(candidate => calculateSimilarity(candidate, bestCandidate, "id") < 1);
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
 */
export function recommendItineraries(places, walkingTime, options = {}) {
  const { preferences, compatibility, lambda, mu, gamma, alpha, limit, maxSteps } = { ...DEFAULTS, ...options };
  const constraints = { ...DEFAULTS.constraints, ...options.constraints };
  if (!(gamma >= 0 && alpha >= 0 && alpha <= 1)) throw new RangeError("gamma must be 0 or more, and alpha between 0 and 1");
  const pool = filterPlaces(places, constraints), n = pool.length;
  const { maxBudget, maxTime, maxWalkingTime } = constraints, minStops = Math.max(1, constraints.minStops), maxStops = Math.min(constraints.maxStops, n);
  const utility = pool.map(place => calculateScore(place, preferences));
  const legs = pool.map(from => pool.map(to => from.id === to.id ? NaN : walkingTime(from, to)));
  const gains = pool.map((from, i) => pool.map((to, j) => !(legs[i][j] <= maxWalkingTime) ? -Infinity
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
        if (adjusted > best + TIE && itineraries.every(item => calculateSimilarity(soFar(score), item, "id") < 1)) { best = adjusted; found = [...path]; }
      }
      if (left <= 0) return;
      const ceiling = score + Math.min(mostInTime(i, left, maxTime - time), mostForMoney(i, left, maxBudget - cost));
      if (ceiling <= best + TIE || calculatedAdjustedScore(soFar(ceiling), itineraries, gamma, alpha, left) <= best + TIE) return;
      for (let j = 0; j < n; j++) {
        if (gains[i][j] === -Infinity || path.some(k => pool[k].id === pool[j].id)) continue;
        const next = [score + gains[i][j], cost + pool[j].cost, time + legs[i][j] + pool[j].visitTime, walking + legs[i][j]];
        if (!(next[1] <= maxBudget && next[2] <= maxTime && next[3] <= maxWalkingTime)) continue;
        path.push(j);
        visit(...next);
        path.pop();
      }
    };
    for (let i = 0; i < n && maxStops > 0; i++) if (isValidItinerary([pool[i]], constraints, walkingTime)) {
      const { totalCost, totalTime, totalWalkingTime } = calculateItineraryResources([pool[i]], walkingTime);
      path.push(i);
      visit(calculateItineraryScore([pool[i]], preferences, compatibility, walkingTime, constraints, lambda, mu), totalCost, totalTime, totalWalkingTime);
      path.pop();
    }
    return found?.map(i => pool[i]);
  };
  while (itineraries.length < limit) {
    const next = pickNext();
    if (!next) break;
    itineraries.push(describe(next, calculateItineraryScore(next, preferences, compatibility, walkingTime, constraints, lambda, mu), walkingTime));
  }
  return { itineraries, exact };
}
