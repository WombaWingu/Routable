// "Your Boston": the neighborhoods your finished walks went through, the color cameos you caught, and the next walks
// that start near where one ended. Counts only what you did: never a total to finish or a share of the city.

import { areaAt } from "./area-shapes.mjs";
import { HUNT_COLORS } from "./prompts.mjs";
import { distanceM } from "./suggest.mjs";

const pointsOf = (completion, walksById) => {
  // the stops reached, when the finish kept them: a skipped stop's neighborhood wasn't walked
  if (Array.isArray(completion.walked)) return completion.walked.map(stop => stop.point).filter(Array.isArray);
  const walk = walksById.get(completion.walkId);
  const stops = (walk?.stops ?? []).map(stop => stop.point).filter(Array.isArray);
  // an older finish kept only a count: the walk's stops are its own only while it still has that many (as in the replay)
  const same = completion.stops == null || completion.stops === stops.length;
  return stops.length && (same || !completion.path?.length) ? stops : (completion.path ?? []).filter(Array.isArray);
};

/** The named neighborhoods (or nearby cities) one finished walk went through, in walking order. */
export function areasOf(completion, walksById) {
  // only where a stop really is: a bridge, or somewhere we can't name, adds nothing
  return [...new Set(pointsOf(completion, walksById).map(areaAt).filter(Boolean))];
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

/**
 * What's fresh on your map: of the neighborhoods Me hasn't set down yet ({ name: the finish that reached it first }), the
 * ones no other walk reached before. { names, walks: the walks that got there }, or null on an ordinary visit.
 */
export function freshOn(unseen, areas, completions) {
  const finishes = new Map(completions.map(item => [item.id, item]));
  const fresh = areas.filter(({ name, firstOn }) => unseen[name] && finishes.get(unseen[name])?.completedAt === firstOn).map(area => area.name);
  return fresh.length ? { names: new Set(fresh), walks: new Set(fresh.map(name => finishes.get(unseen[name]).walkId)) } : null;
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
 * "From here": up to `limit` walks that start near where this one ended. Never the walk just done, nor one that's half
 * the same stops (walked: that walk's); walks you haven't done and walks of an hour or less come first, then the nearest start. Only walks starting within `maxM` meters.
 */
export function walksFromHere(point, walks = [], { exclude = null, done = new Set(), walked = [], limit = 2, maxM = 1600 } = {}) {
  if (!Array.isArray(point)) return [];
  const been = new Set(walked.map(stop => stop.placeId).filter(Boolean)); // half of it or more just walked: not a next walk
  return walks
    .filter(walk => walk.id !== exclude && walk.stops?.filter(stop => been.has(stop.placeId)).length * 2 < walk.stops?.length && Array.isArray(walk.stops?.[0]?.point) && !String(walk.id).includes(":"))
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

/**
 * Every photo you kept, newest first, in one roll: the ones taken on the way and the finds.
 * [{ src, alt, at, walkId, area, color }], and point (where it was taken) and to (the stop it was on the way to) where they're known. finds: FINDS; found: the finds record; titleOf(walkId) names a walk;
 * stopOf(walkId, name) is a stop's point: a photo with no place of its own is in the neighborhood of the stop it was on the way to.
 */
export function yourPhotos({ album = {}, found = {}, finds = [], titleOf = () => null, stopOf = () => null }) {
  const shots = Object.entries(album).flatMap(([walkId, entry]) => (entry?.shots ?? []).filter(shot => shot?.photo).map(shot => ({
    src: shot.photo, at: shot.at, run: shot.run ?? null, inAccount: Boolean(shot.inAccount), walkId, point: shot.point ?? null, to: shot.to ?? null, area: areaAt(shot.point ?? stopOf(walkId, shot.to) ?? stopOf(walkId, shot.from)), color: cameoOf(shot),
    alt: [shot.prompt ?? (shot.to ? `On the way to ${shot.to}` : "On the way"), titleOf(walkId) ?? entry.title].filter(Boolean).join(", "),
  })));
  const spotted = finds.filter(find => found[find.id]?.photo)
    .map(find => ({ src: found[find.id].photo, at: found[find.id].foundAt, find: find.id, inAccount: Boolean(found[find.id].inAccount), walkId: null, area: find.area, color: null, alt: find.name }));
  return [...shots, ...spotted].sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/**
 * One earlier walk worth opening again, with the true reason: your favorite, the one with the most photos, or one you
 * wrote about. Never the latest (it's already at the top), and nothing until there are three to choose from.
 */
export function worthRemembering(completions = [], { ranking = [], album = {} } = {}) {
  if (completions.length < 3) return null;
  const earlier = completions.slice(1); // newest first
  const favorite = ranking.length > 1 ? earlier.find(item => item.walkId === ranking[0]) : null;
  if (favorite) return { completion: favorite, why: "Your favorite so far" };
  const shots = item => (album[item.walkId]?.shots ?? []).filter(shot => !shot.run || shot.run === item.id).length + (item.photoPaths?.length ?? 0);
  const most = earlier.reduce((best, item) => shots(item) > (best ? shots(best) : 1) ? item : best, null);
  if (most) return { completion: most, why: "The one with the most photos" };
  const noted = earlier.find(item => item.comments?.trim());
  return noted ? { completion: noted, why: "You wrote about this one" } : null;
}
