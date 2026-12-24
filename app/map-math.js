import { restsAt } from "./motion.js";

export const TILE = 256;
export const MIN_ZOOM = 3;
export const MAX_ZOOM = 19;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function project([lat, lng], zoom) {
  const size = TILE * 2 ** zoom;
  const sine = Math.sin(clamp(lat, -85.05112878, 85.05112878) * Math.PI / 180);
  return [(clamp(lng, -36_000, 36_000) + 180) / 360 * size, // many times round is fine; a nonsense number isn't: tileLayout would never end
    (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * size];
}

export function unproject([x, y], zoom) {
  const size = TILE * 2 ** zoom;
  return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) * 180 / Math.PI, x / size * 360 - 180];
}

// margin: total px kept clear across (x) and down (y); the defaults suit a whole-screen fit.
export function fitRoute(path, { width, height }, { x: marginX = 120, y: marginY = 185 } = {}) {
  const points = path.map(point => project(point, 0));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const yMin = Math.min(...ys), yMax = Math.max(...ys);
  const zoom = clamp(Math.log2(Math.min(
    Math.max(100, width - marginX) / (xMax - xMin),
    Math.max(100, height - marginY) / (yMax - yMin),
  )), MIN_ZOOM, 17);
  return { center: unproject([(xMin + xMax) / 2, (yMin + yMax) / 2], 0), zoom };
}

/** Where a point shows in this view: [px from its left, px from its top]. */
export function screenOf({ center, zoom, width, height }) {
  const [cx, cy] = project(center, zoom);
  return point => { const [x, y] = project(point, zoom); return [x - cx + width / 2, y - cy + height / 2]; };
}

/** Where a path lies on the screen: `at` says where the map in `el` shows a point. For what comes off the map (app/keepsake.jsx). */
export function pathOnScreen(el, at, path) {
  const { left, top } = el.getBoundingClientRect();
  return path.map(at).map(([x, y]) => [left + x, top + y]);
}

/** Where a stop stands clear of the buttons at the left of a phone's live map: they end at 66 px, and the ring round the one you've chosen is 26 px. */
export const BESIDE_BUTTONS = 92;
/** The margins at a phone's sides for a walk or a stretch of it: 40 px, and 70 at the right, where the names of its stops go. What would lie under
 *  the buttons then (up to `high` px from the map's foot; Google shows it at a whole zoom) moves over as far as it has to, at the same zoom, and as
 *  far as it can: a pin's picture, with its number, ends 20 px right of the spot it's on. */
export function sideMargins(points, { width, height, top, bottom }, high) {
  const left = 40, right = 70, { center, zoom } = fitRoute(points, { width, height }, { x: left + right, y: top + bottom });
  const at = screenOf({ center, zoom: Math.floor(zoom), width: width + left - right, height: height + top - bottom }); // in the middle of what the margins leave
  const spots = points.map(at), wanted = Math.max(0, ...spots.map(([x, y]) => y + 26 > height - high ? Math.ceil(BESIDE_BUTTONS - x) : 0));
  const over = Math.min(wanted, Math.max(0, Math.floor(width - 22 - Math.max(...spots.map(([x]) => x)))));
  return { left: left + over, right: right - over };
}

/** The view after a zoom about a spot (px from the middle), or after the map has gone `panX` px right and `panY` px down. */
export function zoomAt(old, change, anchorX = 0, anchorY = 0, panX = 0, panY = 0) {
  const zoom = clamp(old.zoom + change, MIN_ZOOM, MAX_ZOOM);
  const [x, y] = project(old.center, old.zoom);
  const scale = 2 ** (zoom - old.zoom);
  const center = unproject([(x + anchorX) * scale - anchorX - panX, (y + anchorY) * scale - anchorY - panY], zoom);
  center[0] = clamp(center[0], -85, 85);
  center[1] = ((center[1] + 180) % 360 + 360) % 360 - 180;
  return { center, zoom };
}

/** Whether these spots on a map ([x, y]) all show, each with room for its pin, between the turns' foot and the sheet's edge. Then the map needn't frame them again. */
export const allClear = (spots, { left = 0, width, top, bottom }) => spots.every(([x, y]) => x >= left + 14 && x <= width - 14 && y >= top + 14 && y <= bottom - 14);

/** Whether any of these walks shows in this view, inside what covers it. Asked before the camera moves for a new list. */
export function anyInView(walks, view, { bottom = 0, left = 0 } = {}) {
  const at = screenOf(view);
  return walks.some(walk => walk.path?.some(point => {
    const [x, y] = at(point);
    return x >= left && x <= view.width && y >= 0 && y <= view.height - bottom;
  }));
}

/** How far the map has to go ([right, down] in whole px) for the place whose card stands `edge` px down it. A covered pin comes up until
 *  it's 44 px clear, one out of sight comes in, any other leaves the map alone. `all`: as the card comes, the walk's other pins:
 *  one move makes room for every one of them, if the highest has it. */
export function roomFor([x, y], { width, edge }, all = []) {
  const covered = y => Math.max(0, y + 44 - edge), ys = [y, ...all.map(([, y]) => y)], most = covered(Math.max(...ys));
  return [x < 0 ? x - 44 : x > width ? x - width + 44 : 0, y < 0 ? y - 44 : Math.min(...ys) - most >= 44 ? most : covered(y)].map(Math.round);
}

/** The same at a stop you've reached: both it and the way you came show between `top` and `bottom`. The stop has 44 px to itself, or more at the
 *  `left`; of a longer way as much shows as there's room for, until it leaves the map at its side. `way`: where that is on the map, from the stop back. */
export function roomForWay([stop, ...way], { width, left = 44, top, bottom }) {
  const long = bottom - top, high = Math.min(44, long / 2), right = Math.min(0, stop[0] - left) || Math.max(0, stop[0] + 44 - width);
  if (long < 28) return [0, 0]; // not even its pin has room
  let [x, y] = stop, from = y - high, to = y + high, share = 1;
  for (const [a, b] of way) {
    share = Math.min(1, b > to ? (from + long - y) / (b - y) : b < from ? (y - to + long) / (y - b) : 1, a > width + right ? (width + right - x) / (a - x) : a < right ? (x - right) / (x - a) : 1);
    [x, y] = [x + (a - x) * share, y + (b - y) * share];
    [from, to] = [Math.min(from, y), Math.max(to, y)];
    if (share < 1) break;
  }
  const whole = [Math.min(from, y - 14), Math.max(to, y + 14)]; // the stop it began at isn't cut, if it shows
  if (share === 1 && whole[1] - whole[0] <= long) [from, to] = whole;
  return [right, Math.min(0, from - top) || Math.max(0, to - bottom)].map(Math.round);
}

/** The card you walk with has come up over the map, or gone down again: how far the map has to go, as above, for the stop you're on your way to
 *  or, with a `way`, for the one you're at. The room is only lent: with the card the map goes back, unless you've moved it since.
 *  `seen` is where the stop shows, `aim` where it will once the map has arrived (as for `way`), `roof` where the turns end or the note; `lent`
 *  remembers. A stop out of sight is left there; as you're `arriving` it's fetched, and stays. */
export function roomWithCard(lent, { low, edge }, { width, left, roof, zoom, arriving = false }, seen, aim = seen, way = null) {
  const was = lent.current, [x, y] = aim, ours = was?.zoom === zoom && Math.hypot(x - was.to[0], y - was.to[1]) <= 2;
  let to;
  if (edge >= low) { to = ours && was.from; lent.current = null; }
  else {
    const shows = x >= 0 && x <= width && y >= 0 && y < low;
    const [right, down] = way ? roomForWay([aim, ...way], { width, left, top: roof, bottom: edge }) : [0, Math.max(0, Math.round(y + Math.min(44, (edge - roof) / 2) - edge))];
    if ((right || down) && (shows || arriving)) { to = [x - right, y - down]; lent.current = shows ? { from: ours ? was.from : aim, to, zoom } : null; }
  }
  return to ? [seen[0] - to[0], seen[1] - to[1]].map(Math.round) : [0, 0];
}

// What both maps go by when the list shows other walks (docs/architecture/motion.md, rule 7).
/** What the list's sheet covers of the map at rest, wherever it is now: a phone's bottom strip (0 without a list), or the panel at the left
 *  and, on such a wide screen, the tabs at the map's foot. */
export const covered = width => {
  const strip = document.querySelector(".sheet-peek-mark")?.offsetTop;
  return width >= 900 ? { left: 432, bottom: 96 } : { bottom: strip ? strip + 22 : 0 }; // 22: the map runs that far under the sheet (--sheet-tuck); 96: --nav-clear
};
/** The card you walk with, on a phone (app/use-walk-sheet.js), in px down the screen: its edge as the strip it's folded to, and where
 *  its edge rests or is going. `held`: a finger has it. Without one, all are null or false. */
export const walkCard = { low: null, edge: null, held: false };
/** A tap or a finger has sent it up or down: "goes" as it sets off, "rests" as it lands. A stop reached or left says nothing: the map has its own word then. */
export const WALK_CARD = "routable-walk-card";
/** How far down a phone's map the turns reach once a leg's directions are in and say that your location is off (when it isn't, the map goes where you go).
 *  The leg is framed for that while they load, so the map needn't move when they come. */
export const TURNS_FOOT = 200;
/** The turns over the map. Not their picture, on its way out as you arrive. */
export const TURNS = ".nav-banner:not([inert])";
/** How far down the screen they reach, once they're in; undefined without any. */
export const turnsFoot = () => { const turns = document.querySelector(TURNS); return turns ? restsAt(turns) + turns.offsetHeight : undefined; };
/** How far down a phone's map the note that you've arrived reaches at a stop. It's 5 seconds there; after that the same room is kept. */
export const noteFoot = () => { const note = document.querySelector(".arrival-toast"); return note ? restsAt(note) + note.offsetHeight : 64; };
/** No places to plan around: the same empty list at every render. */
export const NONE = [];
/** Where the sheet's upper edge stands over the map, or will again: pulled up over it for now, it isn't what a walk is framed for. */
export const sheetEdge = () => {
  if (walkCard.low != null) return walkCard.low;
  const top = restsAt(document.querySelector(".bottom-sheet"));
  return top === undefined ? undefined : top + Math.max(0, scrollY - (document.querySelector(".sheet-peek-mark")?.offsetTop ?? 0));
};
/** Where a message at the map's foot starts, px down the screen, with the walking card's edge at `edge`. As soon as that is above its strip, the message has
 *  stepped aside; and on a phone's list it stands at the map's top, where nothing is framed. Two lines at least: "Finding your location…" is one, and
 *  "Location is off for this site…" often comes right after it. */
export const messageTop = (map, edge) => {
  const message = map.querySelector(".map-notice"), box = map.getBoundingClientRect(), top = message?.getBoundingClientRect().top;
  if (!message?.offsetHeight || edge < walkCard.low) return Infinity;
  if (walkCard.low != null) return edge - 12 - Math.max(56, message.offsetHeight);
  return top > box.top + box.height / 2 ? top : Infinity;
};
/** A place's card while it stands beside a phone's map: it covers more of the map than the sheet does. */
export const cardBeside = () => document.querySelector(".place-profile[open]:not(:modal, .is-leaving)");
/** A name for each stop's pin: its place, so it stays the same pin while the walk around it changes (a walk can pass a place twice). */
export function stopKeys(stops) {
  const keys = [];
  for (const stop of stops) {
    let key = `${stop.placeId ?? ""} ${stop.name} ${stop.point}`;
    while (keys.includes(key)) key += " again";
    keys.push(key);
  }
  return keys;
}
/** Whether the map has to go and frame the walk you're changing. Yes as you open it, and for the same one again: you're done picking a place on
 *  the map, or the map's size has changed. After a change of yours only if the stop you've added is out of sight, which `shows(point)` knows; and
 *  so it is when it's opened by the place you've just added from the map. `yours`: the places are on the map (app/use-places-layer.js) and you're
 *  looking around: it goes only as you open a walk, or add a stop, that isn't all in sight. */
export function framesDraft(was, draft, shows, yours = false) {
  if (yours && was === draft) return false;
  if (was?.id !== draft.id && (yours || draft.changed)) return !draft.stops.every(stop => shows(stop.point));
  if (was === draft || was?.id !== draft.id) return true;
  const added = draft.stops.find(stop => stop.id === draft.changed && !was.stops.some(({ id }) => id === stop.id));
  return Boolean(added) && !shows(added.point);
}
/** How far down the screen the switch for the places reaches (app/places-nearby.jsx), 0 without one: a stop under it isn't in sight. */
export const switchFoot = () => document.querySelector(".places-switch")?.getBoundingClientRect().bottom ?? 0;
/**
 * Where a stop's name, `wide` by `tall`, would stand beside its pin at x, y (px): its box for each side. A chosen pin has a ring round it, which the
 * name makes room for (styles.css › .stop-label). Under or over a pin near the edge of `area` it moves along as far as it must to be there whole.
 */
const along = ({ x, wide }, area) => { const left = area && x > area.left && x < area.right ? Math.max(area.left + 4, Math.min(x - wide / 2, area.right - 4 - wide)) : x - wide / 2; return { left, right: left + wide }; };
export const NAME_SPOT = {
  right: ({ x, y, wide, tall = 18 }, chosen) => { const at = x + 18 + (chosen ? 12 : 0); return { left: at, right: at + wide, top: y - tall / 2, bottom: y + tall / 2 }; },
  left: ({ x, y, wide, tall = 18 }, chosen) => { const at = x - 18 - (chosen ? 12 : 0); return { left: at - wide, right: at, top: y - tall / 2, bottom: y + tall / 2 }; },
  below: (stop, chosen, area) => { const at = stop.y + 17 + (chosen ? 12 : 0); return { ...along(stop, area), top: at, bottom: at + (stop.tall ?? 18) }; },
  above: (stop, chosen, area) => { const at = stop.y - 24 - (chosen ? 12 : 0); return { ...along(stop, area), top: at - (stop.tall ?? 18), bottom: at }; }, // over its number, too
};
const meets = (a, b, gap = 2) => a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top;
/**
 * The side of its pin each stop's name stands on: right of it, else left, under or over it, whichever is the first to be in sight whole and
 * on no pin, no other name and none of `blocked` (the map's buttons). A side it has is kept as long as it does, so nothing hops about.
 * stops: [{ x, y, wide, tall, was }], in the walk's order; area: the part of the map that shows. first: the stop you've chosen; it's placed before the others, and is
 * there even when there's no good place for it. null: no room, it waits for a closer zoom, and the pin says it to a screen reader all the same.
 */
export function nameSides(stops, { area, blocked = [], first = null }) {
  const sides = stops.map(() => null), here = ({ x, y }) => x > area.left && x < area.right && y > area.top && y < area.bottom;
  const pins = stops.map((stop, i) => { const r = i === first ? 26 : 16; return here(stop) && { left: stop.x - r, right: stop.x + r + 4, top: stop.y - r - 4, bottom: stop.y + r }; }), names = [];
  const whole = box => box.left >= area.left + 4 && box.right <= area.right - 4 && box.top >= area.top && box.bottom <= area.bottom;
  const order = stops.map((_, i) => i).sort((a, b) => (b === first) - (a === first) || a - b);
  for (const i of order) {
    const { was } = stops[i], at = side => NAME_SPOT[side](stops[i], i === first, area);
    if (!pins[i]) { sides[i] = was ?? "right"; continue; }
    const free = side => { const box = at(side); return whole(box) && ![...blocked, ...names].some(other => meets(box, other)) && !pins.some((pin, j) => j !== i && pin && meets(box, pin)); };
    const showing = side => { const box = at(side); return Math.min(box.right, area.right) - Math.max(box.left, area.left); };
    sides[i] = [...new Set([was, "right", "left", "below", "above"])].find(side => side && free(side)) ?? (i === first ? ["right", "left"].sort((a, b) => showing(b) - showing(a))[0] : null);
    if (sides[i]) names.push(at(sides[i]));
  }
  return sides;
}
/** While someone is choosing filters the camera waits; when they're done, this event says so. */
export const filtering = () => Boolean(document.querySelector("#filter-panel:not([hidden])"));
export const FILTERS_DONE = "routable-filters-done";

export function tileLayout(view, { width, height }) {
  const tileZoom = Math.floor(view.zoom);
  const count = 2 ** tileZoom;
  const scale = 2 ** (view.zoom - tileZoom);
  const size = TILE * scale;
  const [cx, cy] = project(view.center, view.zoom);
  const left = cx - width / 2;
  const top = cy - height / 2;
  const tiles = [];
  for (let row = Math.max(0, Math.floor(top / size)); row <= Math.min(count - 1, Math.floor((top + height) / size)); row++) {
    for (let col = Math.floor(left / size); col <= Math.floor((left + width) / size); col++) {
      const x = ((col % count) + count) % count;
      tiles.push({ key: `${tileZoom}/${col}/${row}`, path: `${tileZoom}/${x}/${row}`, left: col * size - left, top: row * size - top, size });
    }
  }
  return { tiles, left, top };
}

// ---------- the places on the map while you put a walk together (lib/places-layer.mjs) ----------
export const FIRST_LEVEL = 14, LAST_LEVEL = 19; // from further out a pin would stand for a whole neighborhood: the map offers to go closer instead
const BESIDE_STOP = 34; // a numbered stop and the ring round it
/**
 * Those of them that don't get in the way of other pins: the stops of a walk, [{ placeId, point }], have the map first. (So do their
 * names, but which side of its pin one stands on only the map that writes them knows: app/google-boston-map.jsx.)
 */
export function clearOf(spots, stops, zoom) {
  if (!stops.length) return spots;
  const level = Math.min(LAST_LEVEL, Math.floor(zoom)), mine = new Set(stops.map(stop => stop.placeId).filter(Boolean));
  const pins = stops.filter(stop => stop.point).map(stop => project(stop.point, level));
  return spots.filter(({ keys, point }) => {
    const [x, y] = project(point, level);
    return !keys.some(key => mine.has(key)) && !pins.some(([px, py]) => Math.hypot(px - x, py - y) < BESIDE_STOP);
  });
}
