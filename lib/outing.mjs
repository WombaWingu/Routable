// What someone likes, and what today is for, as numbers for the recommender (lib/itinerary.mjs). Pure.
//
//   Lasting (profile.preferences, what they told us once and can change): likes, how far they walk, their pace.
//   Today only (never saved, never learned from): who's coming, what they're in the mood for, how long, how much.
//   Soft: likes, mood and company only move weights. Hard: time, money and walking are limits no score gets past.

import { DEFAULTS } from "./itinerary.mjs";

/** What you can like. The key is the attribute it raises (lib/place-facts.mjs); say: how a reason names it. */
export const INTERESTS = Object.freeze([
  { key: "food", label: "Food", say: "food" },
  { key: "history", label: "History", say: "history" },
  { key: "nature", label: "Nature", say: "nature" },
  { key: "architecture", label: "Architecture", say: "architecture" },
  { key: "culture", label: "Art and culture", say: "art and culture" },
  { key: "shopping", label: "Shops and markets", say: "browsing" },
  { key: "entertainment", label: "Things to do", say: "things to do" },
  { key: "lively", label: "Lively places", say: "lively places" },
]);
const isInterest = key => INTERESTS.some(item => item.key === key);

/** The longest you'd walk in all, and at one go, in minutes. "usual" is the founder's 60; the single-leg limit is the
 * one the app's suggestions already keep to (routesFromStart). */
export const WALKING = Object.freeze({
  short: { maxWalkingTime: 30, maxLeg: 12, maxDistance: 1 },
  usual: { maxWalkingTime: DEFAULTS.constraints.maxWalkingTime, maxLeg: 20, maxDistance: DEFAULTS.constraints.maxDistance },
  long: { maxWalkingTime: 90, maxLeg: 40, maxDistance: 3 },
});
/** How long you stay, against the usual visit. */
export const PACE = Object.freeze({ slow: 1.25, usual: 1, quick: 0.75 });
export const HOURS = Object.freeze([60, 120, 180, 240]);     // minutes, start to finish
export const BUDGETS = Object.freeze([0, 20, 50, Infinity]); // dollars a person, by our rough figures

// One stop for every 45 minutes, 2 to 5: the walks we've made ourselves run at about 46. A walk's utility is a sum, so with
// room for five stops in two hours the search fills them with ten-minute ones; this makes it choose instead.
const STOP_EVERY = 45;
export const stopsIn = (minutes, stay = 1) => Math.min(DEFAULTS.constraints.maxStops, Math.max(DEFAULTS.constraints.minStops, Math.round(minutes / (STOP_EVERY * stay))));

/** What profile.preferences may hold; anything else (an old shape, a hand-edited file) is dropped, never thrown on. */
export function cleanPreferences(saved) {
  const likes = Array.isArray(saved?.likes) ? [...new Set(saved.likes)].filter(isInterest) : [];
  return { likes, walking: Object.hasOwn(WALKING, saved?.walking ?? "") ? saved.walking : "usual", pace: Object.hasOwn(PACE, saved?.pace ?? "") ? saved.pace : "usual" };
}
/** The same in a few words, for the row that opens them: "History, nature · short walks". Null when there's nothing to say. */
export function likesLine(saved) {
  const { likes, walking, pace } = cleanPreferences(saved), names = INTERESTS.filter(item => likes.includes(item.key)).map((item, i) => i ? item.label.toLowerCase() : item.label);
  const rest = [walking !== "usual" && `${walking} walks`, pace !== "usual" && `${pace} stops`].filter(Boolean);
  const line = [names.join(", "), ...rest].filter(Boolean).join(" · ");
  return line ? line[0].toUpperCase() + line.slice(1) : null;
}
/** Interests in a sentence: "history and nature", "food, shops and markets", "food, history, nature and 2 more". */
export function likesSay(likes) {
  const names = INTERESTS.filter(item => likes.includes(item.key)).map(item => item.label.toLowerCase());
  const said = names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
  return said.length < 2 || said.slice(-2).some(name => name.includes(" and ")) ? said.join(", ") : `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`;
}
/** Whether someone has told us anything that differs from having said nothing. */
export const hasPreferences = saved => { const { likes, walking, pace } = cleanPreferences(saved); return likes.length > 0 || walking !== "usual" || pace !== "usual"; };

/**
 * What was picked counts fully and everything else a quarter of what it did. Kept, not dropped: not picking something is
 * silence, not a no. A quarter, not half: at half, food's own 0.9 still drowned out a pick like art and culture. Nothing
 * picked changes nothing. The score divides by the sum of the weights, so only their proportions matter.
 */
export const emphasise = (weights, keys) => !keys.length ? weights
  : Object.fromEntries([...new Set([...Object.keys(weights), ...keys])].map(key => [key, keys.includes(key) ? 1 : weights[key] / 4]));

// Who's coming leans the starting weights a little, up to the founder's own strongest (0.9), and never past what anyone
// says they like. The same leanings as "Walking with" has elsewhere (COMPANY_WEIGHTS in lib/suggest-data.mjs).
const LEANS = { date: ["food", "nature"], friends: ["food", "entertainment", "lively"], family: ["culture", "nature", "entertainment"], solo: ["culture", "nature", "shopping"] };
const lean = (weights, keys = []) => ({ ...weights, ...Object.fromEntries(keys.map(key => [key, Math.max(weights[key] ?? 0, 0.9)])) });

/**
 * The numbers for one outing: general first, then more and more specific. The founder's defaults, leaned by who's coming,
 * then what they like, then what they're in the mood for today.
 * saved: profile.preferences. today: { company, mood (an interest key), minutes, budget, walking (this once) }, each null
 * when nobody said.
 * usualBudget: what we take it for when nobody said; walks from our own list have an evening's (lib/more-walks.mjs).
 * asked: which limits they set themselves; the others are our defaults, which may stretch around stops already chosen.
 */
export function outingFor(saved, { company = null, mood = null, minutes = null, budget = null, walking: once = null, usualBudget = DEFAULTS.constraints.maxBudget } = {}) {
  const { likes, walking, pace } = cleanPreferences({ ...saved, ...(once && { walking: once }) }), moods = isInterest(mood) ? [mood] : [];
  const { maxTime } = DEFAULTS.constraints;
  const asked = { maxTime: Number.isFinite(minutes) && minutes > 0, maxBudget: budget !== null && budget >= 0, maxWalkingTime: walking !== "usual" };
  const time = asked.maxTime ? minutes : maxTime;
  return {
    preferences: emphasise(emphasise(lean(DEFAULTS.preferences, LEANS[company]), likes), moods),
    constraints: { ...WALKING[walking], maxTime: time, maxBudget: asked.maxBudget ? budget : usualBudget, maxStops: stopsIn(time, PACE[pace]) },
    stay: PACE[pace], asked, likes, moods, company, learned: saved?.learned ?? null, // { like: { title } } when they were learned from walks, not picked (withLearned)
  };
}
