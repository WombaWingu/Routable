// The places you've stopped at: what Your Boston shows as lights, and in words. Worked out from your finished walks each time and never kept,
// so deleting a walk is enough. Pure; no clock, no network. The rules are in docs/architecture/places.md › Your visits:
//
//   A visit is one time you reached a stop, on a walk you finished or ended early, or named one on a walk you added by hand. Nothing you
//   skipped, planned, saved or were shown; and nothing where nobody knows: a friends' walk only marked as walked, or a finish from before
//   20 December 2026, which kept a count (stopsSource, as in the replay).
//   A place has a point only where our own list says so (lightPoint). Where Google says it is, is never read here.
//   Its neighborhood is the one the rest of Me calls it by (area-shapes.mjs): the city's outlines have the Public Garden in Beacon Hill.
//   A walk you added by hand has a day and no hour.

import { areaAt } from "./area-shapes.mjs";
import { lightPoint, ourNamed, ourOwn, ownPoint } from "./open-places.mjs";
import { bostonDayKey } from "./plan-day.mjs";
import { finishedLive, stopsSource, whenLine } from "./replay.mjs";
import { distanceM } from "./suggest.mjs";
import { endedEarly } from "./walk-record.mjs";

const SAID = { "South Boston Waterfront": "Seaport" }; // the city's name for it, and the one people use, as on the app's maps
const nameKey = name => `name:${name.trim().toLowerCase().replace(/[’‘]/g, "'")}`;

/** The stops one finish is known to have reached. A walk added by hand is its own record: its stops are the ones you named. A record of one without a name has nothing to show. */
const reachedOn = (completion, walks) => (stopsSource(completion).state !== "visited" ? [] : completion.walked ?? walks.get(completion.walkId)?.stops ?? []).filter(stop => typeof stop?.name === "string" && stop.name.trim());
const byHand = completion => completion.category === "Logged excursion";
const endOf = completion => completion.endedAt ?? completion.completedAt;
const dated = completion => !Number.isNaN(Date.parse(endOf(completion))); // a record that lost its time has no place in the order, and no day to say
const inOrder = completions => [...new Map(completions.filter(dated).map(item => [item.id, item])).values()].sort((a, b) => String(endOf(a)).localeCompare(String(endOf(b))) || (a.id < b.id ? -1 : 1));
const WALK_M = 3000; // as far as one stop of a walk speaks for another
/**
 * Our id for each stop of one walk, or null. By its own id, where we know that one. By its name (ourNamed) only when another stop of the same walk,
 * one we know by its id, is within a walk of that place, by our own positions: there's a Porto in New York as well, and a light must never stand
 * where nobody was. Google's position would settle it, and isn't ours to use.
 */
function oursOf(stops, list) {
  const sure = stops.map(stop => lightPoint(list, stop.placeId)).filter(Boolean);
  return stops.map(({ name, placeId }) => {
    const id = ourOwn(list, placeId), named = id || list?.lights.has(placeId) ? null : ourNamed(list, name), at = named && ownPoint(list, named);
    return id ?? (at && sure.some(spot => distanceM(...spot, ...at) <= WALK_M) ? named : null);
  });
}

/**
 * Every place, in the order you first reached them: [{ key, name, point: [lat, lng] or null, area: "South End" or null, kind, visits }],
 * visits in the order they happened: [{ id: the finish, walkId, title, day: "2027-01-10", part: "evening" or null, byHand, early }].
 * completions: profile.completions, in any order. walks: every walk the app knows. list: loadOpenPlaces' answer, or null while there's none.
 */
export function placesVisited(completions, walks, list) {
  const known = new Map(walks.map(walk => [walk.id, walk])), places = new Map();
  const finishes = inOrder(completions).map(completion => { const stops = reachedOn(completion, known); return { completion, stops, ours: oursOf(stops, list) }; });
  const learned = new Map(finishes.flatMap(({ stops, ours }) => stops.map((stop, i) => [stop.placeId, ours[i]])).filter(([id, own]) => id && own)); // known by its company once, a Google id is known on every walk
  for (const { completion, stops, ours } of finishes) {
    const at = endOf(completion);
    const visit = { id: completion.id, walkId: completion.walkId, title: completion.title, day: bostonDayKey(new Date(at)), part: whenLine(at, new Date(at), finishedLive(completion)).light, byHand: byHand(completion), early: endedEarly(completion) };
    const here = new Map(stops.map((stop, i) => [ours[i] ?? learned.get(stop.placeId) ?? stop.placeId ?? nameKey(stop.name), stop])); // past the same place twice in one walk is one time there
    for (const [key, stop] of here) {
      if (!places.has(key)) {
        const own = list?.byId.get(key), point = lightPoint(list, own ? key : stop.placeId), area = own?.area ?? list?.lights.get(stop.placeId)?.[2];
        places.set(key, { key, name: stop.name.trim(), point, area: point && areaAt(point) || (area ? SAID[area] ?? area : null), kind: own?.kind ?? null, visits: [] });
      }
      places.get(key).visits.push(visit);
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
