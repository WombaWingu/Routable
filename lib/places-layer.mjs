// "Places" on the map while you put a walk together: what's around, from our own lists only, to look at and add. Pure: both
// maps draw what this says, and so does the list beside them. Looking around never asks Google anything.
//
// Which places get a pin is settled once for every whole zoom, over the whole city and not for the piece on the screen: so the
// map can be pushed about and nothing blinks, and a closer zoom only ever adds. Kept apart by GAP, they can't fill a screen.

import { clearOf, FIRST_LEVEL, LAST_LEVEL, project } from "../app/map-math.js";
import { placeIconFor } from "./map-style.mjs";
import { walkMinutes } from "./suggest.mjs";

export const NAMES_FROM = 16;
/** Pixels between two pins, by whole zoom: a finger's width, and further out a little more, or a busy street is one row of pins. Close in, only places in the same doorway share one. */
export const GAP = Object.freeze({ 14: 88, 15: 72, 16: 58, 17: 48, 18: 44, 19: 30 });
const NAME_AT = 16, NAME_HIGH = 22, DOT = 14; // where a pin's name begins, how high it is, and half a pin (styles.css › .spot)

const GROUP_OF = { restaurant: "food", cafe: "food", bakery: "food", bar: "food", park: "park", water: "park", museum: "culture", shopping: "shop",
  venue: "play", aquarium: "play", landmark: "sight", church: "sight", bridge: "sight", street: "sight" };
/** What a place is for, at a glance: its color on the map. Its icon says it too (lib/map-style.mjs). */
export function kindGroup(type, name) {
  const icon = placeIconFor(type, name);
  return icon === "books" ? /library/.test(type ?? "") ? "culture" : "shop" : GROUP_OF[icon] ?? "other";
}

/**
 * The places of our own walks and our own list (lib/open-places.mjs; null while there's none), each once, the ones that go
 * first at the front. curated: buildSuggestData's places. facts: lib/place-facts.mjs, where null is nowhere to send a person.
 * keys: every id it goes by. trust: "walks" (it's in a walk we made), "checked" or "confirmed" (docs/architecture/places.md).
 * ownMap: they're for the app's own map, where a position that came from Google may not be drawn: a place of our walks is there only
 * if our list knows where it is. theirHours: its hours came from Google, whose name goes beside them.
 */
export function layerPlaces(curated, open = null, facts = new Map(), { ownMap = false } = {}) {
  const spot = (place, more) => { const point = [place.lat, place.lng]; return { ...place, point, icon: placeIconFor(place.primaryType, place.name), group: kindGroup(place.primaryType, place.name), keys: [place.placeId], ...more }; };
  const known = new Set(), ours = curated.filter(place => facts.get(place.placeId) !== null).flatMap(place => {
    const id = open?.own.get(place.placeId), same = open?.byId?.get(id) ?? open?.places.find(item => item.placeId === id);
    const theirHours = Boolean(place.hours), guess = facts.has(place.placeId) ? [] : same?.guess ?? []; // numbers somebody gave this place are no guess from its kind
    if (!same) return ownMap ? [] : [spot(place, { trust: "walks", theirHours, guess })];
    known.add(id);
    return [spot({ ...same, ...place, lat: same.lat, lng: same.lng, hours: place.hours ?? same.hours }, { trust: "walks", theirHours, guess, keys: [place.placeId, id] })];
  });
  // one that's only on the list for where it is ("listed") shows with our walk that has it, or not at all
  const rest = (open?.places ?? []).filter(place => !known.has(place.placeId) && ["checked", "confirmed"].includes(place.trust)).map(place => spot(place));
  // Somewhere a person has looked at goes before one only the records know; then what isn't food, or nine pins in ten would be.
  const turn = place => (place.trust === "confirmed" ? 2 : 0) + (place.group === "food" ? 1 : 0);
  return [...ours, ...rest].sort((a, b) => turn(a) - turn(b) || (a.placeId < b.placeId ? -1 : 1));
}

/** What's near a spot, in cells as wide as the farthest anyone asks about. */
function grid(cell) {
  const cells = new Map(), at = (x, y) => `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
  return {
    add(item) { const key = at(item.x, item.y); if (cells.has(key)) cells.get(key).push(item); else cells.set(key, [item]); },
    some(x, y, test) {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (cells.get(at(x + i * cell, y + j * cell))?.some(test)) return true;
      return false;
    },
  };
}

const widthOf = name => Math.min(140, Math.round(name.length * 6.8) + 6); // as wide as its name can be, and never narrower than it is

/** Every level from the first to this one, each on top of the one before: a place that has a pin keeps it. */
function levelOf(places, level) {
  const before = level > FIRST_LEVEL ? levelsOf(places, level - 1).map(spot => spot.place) : [], has = new Set(before);
  const gap = GAP[level], near = grid(gap), shown = [];
  const put = place => { const [x, y] = project(place.point, level); return { place, x, y }; };
  const keep = item => { near.add(item); shown.push(item); };
  for (const place of before) keep(put(place));
  for (const place of places) {
    if (has.has(place)) continue;
    const item = put(place);
    if (!near.some(item.x, item.y, other => Math.hypot(other.x - item.x, other.y - item.y) < gap)) keep(item);
  }
  const order = new Map(places.map((place, i) => [place, i]));
  shown.sort((a, b) => order.get(a.place) - order.get(b.place));
  if (level < NAMES_FROM) return shown;
  const words = grid(160 + DOT), pins = grid(160 + DOT);
  for (const item of shown) pins.add(item);
  for (const item of shown) {
    const { x, y } = item, wide = widthOf(item.place.name), from = x + NAME_AT, to = from + wide;
    if (pins.some(x, y, other => other !== item && other.x + DOT > from && other.x - DOT < to && Math.abs(other.y - y) < NAME_HIGH)) continue;
    if (words.some(x, y, other => other.to > from && other.from < to && Math.abs(other.y - y) < NAME_HIGH)) continue;
    item.named = true;
    words.add({ x, y, from, to });
  }
  return shown;
}
const levels = new WeakMap();
function levelsOf(places, level) {
  if (!levels.has(places)) levels.set(places, new Map());
  const known = levels.get(places);
  if (!known.has(level)) known.set(level, levelOf(places, level));
  return known.get(level);
}

/**
 * The places with a pin at this zoom, those that go first at the front: [{ …place, named, wide }]. named: there's room for its
 * name. stops: your walk's, which have pins of their own (clearOf).
 */
export function spotsFor(places, zoom, stops = []) {
  if (!(zoom >= FIRST_LEVEL)) return [];
  const level = zoom < FIRST_LEVEL + 1 ? Math.round(zoom) : Math.min(LAST_LEVEL, Math.floor(zoom)); // nearly the next level, before there are names: its pins have room already
  return clearOf(levelsOf(places, level).map(({ place, named = false }) => ({ ...place, named, wide: widthOf(place.name) })), stops, zoom);
}

/** Those within the view and a margin round it (a share of its size): on the page before a finger has pushed them into sight. */
export function around(spots, { center, zoom, width, height }, margin = .6) {
  const [cx, cy] = project(center, zoom), farX = width * (.5 + margin), farY = height * (.5 + margin);
  return spots.filter(({ point }) => { const [x, y] = project(point, zoom); return Math.abs(x - cx) <= farX && Math.abs(y - cy) <= farY; });
}

/**
 * A name that would run off the side of the map waits, and so does one that would lie under a stop of your walk, or whose pin is out of sight or
 * under something: a word without its place says nothing. For a map that has come to rest. stops: your walk's. over: what else lies on it, [{ left, top, right, bottom }].
 */
export function wholeNames(spots, { center, zoom, width, height = Infinity, left = 0, top = 0, bottom = 0, over = [] }, stops = []) {
  const [cx, cy] = project(center, zoom), at = point => { const [x, y] = project(point, zoom); return [x - cx + width / 2, height === Infinity ? top : y - cy + height / 2]; }, pins = stops.filter(stop => stop.point).map(stop => at(stop.point));
  return spots.map(spot => {
    if (!spot.named) return spot;
    const [x, y] = at(spot.point), from = x + NAME_AT, to = from + spot.wide, seen = x >= left && x <= width && y >= top && y <= height - bottom && !over.some(box => x > box.left - DOT && x < box.right + DOT && y > box.top - DOT && y < box.bottom + DOT);
    return seen && to <= width - 4 && !pins.some(([px, py]) => px + DOT > from && px - DOT < to && Math.abs(py - y) < NAME_HIGH) ? spot : { ...spot, named: false };
  });
}

/**
 * The same places as a list, for whoever doesn't use the map: the ones you can see on it, nearest first to where you'd come
 * from (`from`, a point: then each has walkMin). view.left, top and bottom: how much of the map something else covers.
 */
export function listOf(spots, { view, from = null }) {
  const [cx, cy] = project(view.center, view.zoom), { left = 0, top = 0, bottom = 0 } = view;
  const seen = spots.filter(({ point }) => {
    const [x, y] = project(point, view.zoom), across = x - cx + view.width / 2, down = y - cy + view.height / 2;
    return across >= left && across <= view.width && down >= top && down <= view.height - bottom;
  });
  if (!from) return seen;
  return seen.map((spot, i) => ({ ...spot, walkMin: walkMinutes(from[0], from[1], spot.point[0], spot.point[1]), i })).sort((a, b) => a.walkMin - b.walkMin || a.i - b.i).map(({ i, ...spot }) => spot);
}
