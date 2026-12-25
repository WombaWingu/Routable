// The places you've stopped at: what Your Boston shows as lights, and in words. Worked out from your finished walks each time and never kept,
// so deleting a walk is enough. Pure; no clock, no network. The rules are in docs/architecture/places.md › Your visits:
//
//   A visit is one time you reached a stop, on a walk you finished or ended early, or named one on a walk you added by hand. Nothing you
//   skipped, planned, saved or were shown; and nothing where nobody knows: a friends' walk only marked as walked, or a finish from before
//   20 December 2026, which kept a count (stopsSource, as in the replay).
//   A place has a point where our own list says so (lightPoint), where you put it on the map yourself (`spot`, on the stop it was), or where its name leads and
//   the walk bears that out (whereOf). Where Google says it is, is never read here.
//   Its neighborhood is the one the rest of Me calls it by (area-shapes.mjs): the city's outlines have the Public Garden in Beacon Hill.
//   A walk you added by hand has a day and no hour.

import { areaAt } from "./area-shapes.mjs";
import { lightPoint, ourId, ourNamed, ourOwn, ownPoint } from "./open-places.mjs";
import { coreName, isArea, plainName } from "./place-names.mjs";
import { bostonDayKey } from "./plan-day.mjs";
import { finishedLive, stopsSource, whenLine } from "./replay.mjs";
import { distanceM } from "./suggest.mjs";
import { endedEarly } from "./walk-record.mjs";

const SAID = { "South Boston Waterfront": "Seaport" }; // the city's name for it, and the one people use, as on the app's maps
/** What a stop without an id goes by: here, and among the lights of our own walks' stops (scripts/places/build.mjs). */
export const nameKey = name => `name:${name.trim().toLowerCase().replace(/[’‘]/g, "'")}`;

/** The stops one finish is known to have reached. A walk added by hand is its own record: its stops are the ones you named. A record of one without a name has nothing to show. */
const reachedOn = (completion, walks) => (stopsSource(completion).state !== "visited" ? [] : completion.walked ?? walks.get(completion.walkId)?.stops ?? []).filter(stop => typeof stop?.name === "string" && stop.name.trim());
const byHand = completion => completion.category === "Logged excursion";
const endOf = completion => completion.endedAt ?? completion.completedAt;
const dated = completion => !Number.isNaN(Date.parse(endOf(completion))); // a record that lost its time has no place in the order, and no day to say
const inOrder = completions => [...new Map(completions.filter(dated).map(item => [item.id, item])).values()].sort((a, b) => String(endOf(a)).localeCompare(String(endOf(b))) || (a.id < b.id ? -1 : 1));
const WALK_M = 3000, BESIDE_M = 1500, BRANCH_M = 1000; // as far as one stop of a walk speaks for another: one we know; one that's itself only a name; and either, for a name with branches: the one you were at may be missing from the data
/** Where a name leads, by itself only a guess: [{ id: ours or none, at, about }], every place round Boston that goes by it. list.found: findNames' answer (lib/place-names.mjs), when somebody has looked. */
function leads(list, name) {
  const hit = list?.found?.get(plainName(name)), id = ourNamed(list, name) ?? (hit?.n != null ? ourId(hit.n) : null), at = id && ownPoint(list, id);
  return at ? [{ id, at }] : (hit?.spots ?? []).map(at => ({ at, about: hit.about, twin: [...list.lights].find(([, [lat, lng, , about]]) => Boolean(about) === hit.about && distanceM(lat, lng, ...at) < 15)?.[0] })); // twin: one of our walks' stops, by its id: the same place is one light
}
const idOf = stop => stop.placeId ?? nameKey(stop.name), handOf = ({ spot }) => Array.isArray(spot) && Number.isFinite(spot[0]) && Number.isFinite(spot[1]) ? { at: spot.slice(0, 2), by: "you", when: Number(spot[2]) || 0, id: typeof spot[3] === "string" ? spot[3] : null } : null;
/**
 * For each stop of one walk: { id: ours, at, about, by, twin } or { maybe: at } or {}. Where you put it yourself comes first ("you"); then its own id, where we know that one;
 * then its name ("name"), only when the same walk bears it out: a stop we know is within a walk of that place, or another name leads right beside it. There's a Porto
 * in New York as well, and a light must never stand where nobody was; two names that both lead to one corner of Boston are no accident. A name with several
 * branches is the one that's near the rest. What nothing bears out is a guess (`maybe`), for you to say: the one nearest the rest of the walk, and none where that's far away or where
 * several could be it. Google's position would settle it, and isn't ours to use.
 */
function whereOf(stops, list) {
  const own = stops.map(stop => { const id = ourOwn(list, stop.placeId), its = idOf(stop), light = list?.lights.get(its), at = lightPoint(list, its), hand = handOf(stop); return hand ? { ...hand, id: id ?? hand.id } : id || at ? { id, at, about: Boolean(light?.[3]), area: light?.[2] } : null; });
  const named = stops.map((stop, i) => own[i] ? [] : leads(list, stop.name)), core = stops.map(stop => coreName(stop.name)), sure = own.flatMap(one => one?.at ? [one.at] : []);
  const beside = (at, by, spots) => spots.some(spot => distanceM(...spot, ...at) <= by), out = [...own], one = ones => ones.length === 1;
  /** Where the walk's other names lead, as far as they say it by themselves. Two neighborhoods say nothing for each other: every city has a Chinatown and a Downtown. */
  const others = i => named.flatMap((ones, k) => core[k] === core[i] || isArea(core[k]) && isArea(core[i]) ? [] : out[k]?.by === "name" ? [out[k].at] : one(ones) ? [ones[0].at] : []);
  for (const pass of [one, () => true, one]) stops.forEach((_, i) => { // names with one place first; they speak for those with several, and those for them
    if (out[i] || !named[i].length || !pass(named[i])) return;
    const near = named[i].length > 1 ? BRANCH_M : 1e9; let here = named[i].filter(({ at }) => beside(at, Math.min(near, WALK_M), sure) || beside(at, Math.min(near, BESIDE_M), others(i)));
    if (!here.length) here = named[i].filter(({ at }) => beside(at, BESIDE_M, sure)); // so that moving one place a little by hand doesn't put out another
    if (here.length === 1) out[i] = { ...here[0], by: "name" };
  });
  return out.map((one, i) => { if (one) return one;
    const spots = [...sure, ...others(i)], far = at => Math.min(...spots.map(spot => distanceM(...spot, ...at))), [guess] = spots.length ? named[i].filter(({ at }) => far(at) <= WALK_M).sort((a, b) => far(a.at) - far(b.at)) : named[i].length === 1 ? named[i] : [];
    return guess ? { maybe: guess.at } : {};
  });
}
const keyOf = (stop, where) => where.id ?? (where.by === "name" && where.twin || idOf(stop));

/** The names of stops nobody knows where they are, for findNames. */
export function unknownNames(completions, walks, list) {
  const known = new Map(walks.map(walk => [walk.id, walk]));
  return [...new Set(completions.flatMap(completion => reachedOn(completion, known)).filter(stop => !handOf(stop) && !lightPoint(list, idOf(stop))).map(stop => stop.name.trim()))];
}

/**
 * Every place, in the order you first reached them: [{ key, name, point: [lat, lng] or null, by: "name" or "you" where that's how we know, maybe: where it could be, about: it's only
 * about there, area: "South End" or null, kind, visits }], visits in the order they happened: [{ id: the finish, walkId, title, day: "2027-01-10", part: "evening" or null, byHand, early }].
 * completions: profile.completions, in any order. walks: every walk the app knows. list: loadOpenPlaces' answer, or null while there's none.
 */
export function placesVisited(completions, walks, list) {
  const known = new Map(walks.map(walk => [walk.id, walk])), places = new Map(), put = new Map(); // put: when a hand last set a place down
  for (const completion of inOrder(completions)) {
    const at = endOf(completion), stops = reachedOn(completion, known), where = whereOf(stops, list); // by this walk's own company: what one walk got wrong stays on that walk
    const visit = { id: completion.id, walkId: completion.walkId, title: completion.title, day: bostonDayKey(new Date(at)), part: whenLine(at, new Date(at), finishedLive(completion)).light, byHand: byHand(completion), early: endedEarly(completion) };
    const here = new Map(stops.map((stop, i) => [keyOf(stop, where[i]), [stop, where[i]]])); // past the same place twice in one walk is one time there
    for (const [key, [stop, { at = null, by = null, when = 0, about = false, area: its, maybe = null }]] of here) {
      if (!places.has(key)) places.set(key, { key, name: stop.name.trim(), point: null, by: null, maybe: null, about: false, area: null, kind: list?.byId.get(key)?.kind ?? null, visits: [] });
      const place = places.get(key);
      place.visits.push(visit);
      if (!at) place.maybe ??= maybe;
      else if (!place.point || by === "you" && (place.by !== "you" || when > (put.get(key) ?? 0))) { // where you put it counts for every time you were there, the latest hand first
        const own = list?.byId.get(key), area = own?.area ?? its;
        if (by === "you") put.set(key, when);
        Object.assign(place, { point: at, by, about: by !== "you" && Boolean(own ? own.minor || own.kind === "big_park" : about), area: areaAt(at) || (area ? SAID[area] ?? area : null) }); // a street, a mall, a long path, a big park: its light is about its middle
      }
    }
  }
  return [...places.values()];
}

/**
 * What the end of a replay may say about one finish, beside the ones before it: { kind, places: its places, fresh: neighborhoods it was the first
 * to reach, time: which time through this walk it was }. kind: "nowhere" (we know where none of its stops are), "hand", "early", "first", "known"
 * (this walk again, and nowhere new), "new" (somewhere you hadn't walked) or "more". Watched again years later, it says the same.
 */
export function arrivalOf(completion, completions, walks, list) {
  const order = inOrder([...completions, completion]), at = order.findIndex(item => item.id === completion.id), before = at < 0 ? order : order.slice(0, at);
  const places = placesVisited([completion], walks, list), had = new Set(placesVisited(before, walks, list).map(place => place.area));
  const fresh = [...new Set(places.map(place => place.area))].filter(area => area && !had.has(area)), time = before.filter(item => item.walkId === completion.walkId).length + 1;
  const kind = !places.some(place => place.point) ? "nowhere" : byHand(completion) ? "hand" : endedEarly(completion) ? "early"
    : !before.length ? "first" : fresh.length ? "new" : time > 1 ? "known" : "more"; // the second time through can be the first to its end
  return { kind, places, fresh, time };
}

/**
 * The change to a profile that puts a place on the map where somebody says it was: { completions, customWalks }. key: placesVisited's. spot: [lat, lng, when]. It's kept with
 * every stop that is that place, in the walk's own record: so a deleted walk takes its own along, and nothing else has to know about it. A stop that was this place only by its
 * name keeps the key as well: moved, it's still the same place, on the same page.
 */
export function putOnMap({ completions = [], customWalks = [] }, key, spot, walks, list) {
  const known = new Map([...walks, ...customWalks].map(walk => [walk.id, walk])), logged = new Set();
  const mark = (all, completion) => { const stops = reachedOn(completion, known), where = whereOf(stops, list), its = new Set(stops.filter((stop, i) => keyOf(stop, where[i]) === key)); return its.size ? all.map(stop => its.has(stop) ? { ...stop, spot: key === idOf(stop) ? spot : [...spot, key] } : stop) : all; };
  const done = completions.map(completion => { if (!Array.isArray(completion.walked)) { logged.add(completion); return completion; } const walked = mark(completion.walked, completion); return walked === completion.walked ? completion : { ...completion, walked }; });
  return { completions: done, customWalks: customWalks.map(walk => { const completion = [...logged].find(item => item.walkId === walk.id && byHand(item)), stops = completion ? mark(walk.stops ?? [], completion) : walk.stops; return stops === walk.stops ? walk : { ...walk, stops }; }) };
}
