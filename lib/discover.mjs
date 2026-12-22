// "Right now": up to three walks for the person who opens Routable without a plan (addendum §2, report P9).
// Hard limits first (a stop known to be shut, longer than the time left today), then soft fit (who you're with, what
// you've liked, not done yet). Every reason comes from a signal that exists; none is invented. No Google calls.
import { holidayFor } from "./availability.mjs";
import { COMPANY_TAGS, suitsCompany } from "./route-filters.mjs";

const COMPANY_WORD = { date: "a date", friends: "friends", solo: "on your own", family: "family" };

/** Minutes left for walking today, until 9 pm Boston time (never under an hour, so late evening still offers a short one; until 5 am it's still that evening). */
export function minutesLeft(now = new Date()) {
  const hhmm = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "numeric", hourCycle: "h23" })
    .formatToParts(now).reduce((acc, part) => part.type === "hour" ? acc + Number(part.value) * 60 : part.type === "minute" ? acc + Number(part.value) : acc, 0);
  return hhmm < 5 * 60 ? 60 : Math.max(60, 21 * 60 - hhmm);
}

/** The categories you've shown you like: favorites count double; needs two signals before it says anything. */
export function tasteOf(profile, walksById) {
  return new Map([...tasteDetail(profile, walksById)].map(([category, item]) => [category, item.n]));
}

/**
 * The same, with what it's based on, for "Because you hearted …" and Profile's "What Routable has learned":
 * Map category -> { n, hearts, walks, example } (example: the title of a walk you hearted or did, hearts first).
 * Categories you told it to forget (profile.taste.off) are left out.
 */
export function tasteDetail({ favorites = [], completions = [], taste = {} } = {}, walksById) {
  const off = new Set(taste.off ?? []);
  const found = new Map();
  const add = (id, kind) => {
    const walk = walksById.get(id);
    if (!walk?.category || off.has(walk.category)) return;
    const item = found.get(walk.category) ?? { n: 0, hearts: 0, walks: 0, example: null };
    item.n += kind === "hearts" ? 2 : 1;
    item[kind] += 1;
    item.example ??= walk.title;
    found.set(walk.category, item);
  };
  favorites.forEach(id => add(id, "hearts"));
  completions.forEach(item => add(item.walkId, "walks"));
  return new Map([...found].filter(([, item]) => item.n >= 2));
}

/**
 * walks: catalogue walks. availability: Map id -> "good" | "closes-soon" | "closed" | "unknown".
 * liked: Map id -> what it's mostly about, of what you say you like (lib/itinerary-data.mjs).
 * Returns [{ walk, label, reason }] (at most 3, distinct walks).
 */
export function discoverPicks(walks, { availability = new Map(), company = null, done = new Set(), taste = new Map(), examples = new Map(), liked = new Map(), hidden = new Set(), walkedAreas = new Set(), now = new Date() } = {}) {
  const left = minutesLeft(now);
  const open = walks.filter(walk => !String(walk.id).includes(":") && !hidden.has(walk.id) && availability.get(walk.id) !== "closed"
    && (walk.durationMin ?? 90) <= left);
  if (!open.length) return [];
  const score = walk => (done.has(walk.id) ? 0 : 4) + (availability.get(walk.id) === "good" ? 2 : 0)
    + (COMPANY_TAGS[company] && suitsCompany(walk, company) ? 3 : 0) + (liked.has(walk.id) ? 3 : 0) + Math.min(3, taste.get(walk.category) ?? 0);
  const ranked = [...open].sort((a, b) => score(b) - score(a));
  const why = walk => {
    const bits = [];
    if (COMPANY_TAGS[company] && suitsCompany(walk, company)) bits.push(`good with ${COMPANY_WORD[company]}`);
    if (liked.has(walk.id)) bits.push(`mostly ${liked.get(walk.id)}, which you like`);
    else if ((taste.get(walk.category) ?? 0) >= 2) bits.push(examples.get(walk.category) && examples.get(walk.category) !== walk.title
      ? `because you liked ${examples.get(walk.category)}` : `you like ${walk.category.toLowerCase()} walks`);
    if (availability.get(walk.id) === "good" && !holidayFor(now)) bits.push("open when you’d get there"); // a holiday's hours aren't the usual ones
    if (availability.get(walk.id) === "unknown") bits.push("hours not listed, so check before you go");
    if (!bits.length && walk.durationMin) bits.push(`about ${walk.durationMin < 90 ? `${walk.durationMin} min` : `${Math.round(walk.durationMin / 30) / 2} hrs`}`);
    const line = bits.join(", ");
    return line.charAt(0).toUpperCase() + line.slice(1);
  };
  const picks = [];
  const take = (walk, label) => { if (walk && !picks.some(pick => pick.walk.id === walk.id)) picks.push({ walk, label, reason: why(walk) }); };
  take(ranked[0], "Good for right now");
  take(ranked.find(walk => (walk.durationMin ?? Infinity) <= 75 && walk.id !== ranked[0].id), "A shorter walk");
  const first = ranked[0];
  take(ranked.find(walk => walk.area !== first.area && walk.category !== first.category && !walkedAreas.has(walk.area) && !picks.some(pick => pick.walk.id === walk.id))
    ?? ranked.find(walk => walk.area !== first.area && !picks.some(pick => pick.walk.id === walk.id)), "Something different");
  return picks;
}
