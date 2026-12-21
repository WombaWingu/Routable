// "Your Boston": the neighborhoods your finished walks went through, the color cameos you caught, and the next walks
// that start near where one ended. Counts only what you did: never a total to finish or a share of the city.

import { nearestArea } from "./excursion-card-meta.mjs";
import { HUNT_COLORS } from "./prompts.mjs";
import { distanceM } from "./suggest.mjs";

const pointsOf = (completion, walksById) => {
  // the stops reached, when the finish kept them: a skipped stop's neighborhood wasn't walked
  if (Array.isArray(completion.walked)) return completion.walked.map(stop => stop.point).filter(Array.isArray);
  const walk = walksById.get(completion.walkId);
  const stops = (walk?.stops ?? []).map(stop => stop.point).filter(Array.isArray);
  return stops.length ? stops : (completion.path ?? []).filter(Array.isArray);
};

/** The named neighborhoods (or nearby cities) one finished walk went through, in walking order. */
export function areasOf(completion, walksById) {
  return [...new Set(pointsOf(completion, walksById).map(nearestArea))];
}

/**
 * Every neighborhood you've walked in: [{ name, walkIds, firstOn }], the one you know best first.
 * completions: profile.completions; walks: every walk the app knows (for the stops' points).
 */
export function walkedAreas(completions = [], walks = []) {
  const walksById = new Map(walks.map(walk => [walk.id, walk]));
  const areas = new Map();
  for (const completion of completions) {
    for (const name of areasOf(completion, walksById)) {
      const area = areas.get(name) ?? { name, walkIds: [], firstOn: completion.completedAt };
      if (!area.walkIds.includes(completion.walkId)) area.walkIds.push(completion.walkId);
      if (String(completion.completedAt) < String(area.firstOn)) area.firstOn = completion.completedAt;
      areas.set(name, area);
    }
  }
  return [...areas.values()].sort((a, b) => b.walkIds.length - a.walkIds.length || String(a.firstOn).localeCompare(String(b.firstOn)));
}

/** Neighborhoods the newest completion added to your map (none walked before it). */
export function newAreas(completion, earlier = [], walks = []) {
  const walksById = new Map(walks.map(walk => [walk.id, walk]));
  const known = new Set(earlier.flatMap(item => areasOf(item, walksById)));
  return areasOf(completion, walksById).filter(name => !known.has(name));
}

// Old photos have no cameo field; their dare's words still say which color it was ("Something blue on this stretch").
const COLOR_WORD = new RegExp(`\\b(${HUNT_COLORS.join("|")})\\b`, "i");
const CAMEO_WORDING = /on this stretch|on this block|up high|you’d usually walk past|a tiny bit of|with one of you in it/i;

/** The cameo color a photo answered, or null. */
export function cameoOf(shot) {
  if (HUNT_COLORS.includes(shot?.cameo)) return shot.cameo;
  const prompt = shot?.prompt ?? "";
  if (!CAMEO_WORDING.test(prompt)) return null;
  const match = prompt.match(COLOR_WORD);
  // "Something everyone walked right past" has no color; "Find a color that matches…" names none of the five
  return match ? match[1].toLowerCase() : null;
}

/** Every cameo photo across the album, newest first: [{ photo, color, at, walkId }]. */
export function cameoShots(album = {}) {
  return Object.entries(album).flatMap(([walkId, entry]) => (entry?.shots ?? [])
    .map(shot => ({ photo: shot.photo, color: cameoOf(shot), at: shot.at, walkId, prompt: shot.prompt })))
    .filter(shot => shot.color && shot.photo)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/**
 * "From here": up to `limit` walks that start near where this one ended. Never the walk just done; walks you haven't
 * done and walks of an hour or less come first, then the nearest start. Only walks starting within `maxM` meters.
 */
export function walksFromHere(point, walks = [], { exclude = null, done = new Set(), limit = 2, maxM = 1600 } = {}) {
  if (!Array.isArray(point)) return [];
  return walks
    .filter(walk => walk.id !== exclude && Array.isArray(walk.stops?.[0]?.point) && !String(walk.id).includes(":"))
    .map(walk => ({ walk, meters: distanceM(point[0], point[1], walk.stops[0].point[0], walk.stops[0].point[1]) }))
    .filter(item => item.meters <= maxM)
    .sort((a, b) => Number(done.has(a.walk.id)) - Number(done.has(b.walk.id))
      || Number((a.walk.durationMin ?? 0) > 60) - Number((b.walk.durationMin ?? 0) > 60)
      || a.meters - b.meters)
    .slice(0, limit);
}

/**
 * "From Routable" in the Feed: up to `limit` curated walks that fit the season. Walks that are only on now come first,
 * then ones you haven't done; the rest rotate weekly so the section isn't the same every visit.
 */
export function routablePicks(walks = [], { done = new Set(), now = new Date(), limit = 2 } = {}) {
  const week = Math.floor(now.getTime() / (7 * 86_400_000));
  const spin = id => { let h = week; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  return walks.filter(walk => !String(walk.id).includes(":") && !done.has(walk.id))
    .sort((a, b) => Number(Boolean(b.seasonal)) - Number(Boolean(a.seasonal)) || spin(a.id) - spin(b.id))
    .slice(0, limit);
}
