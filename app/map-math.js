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

/** The card you walk with has come up over the map, or gone down again: how far the map has to go, as above, for the stop you're on your way to.
 *  A stop it covers comes up until it's clear. The room is only lent: with the card the map goes back, unless you've moved it since.
 *  `seen` is where the stop shows, `aim` where it will once the map has arrived, `roof` where the turns end; `lent` remembers. */
export function roomWithCard(lent, { low, edge }, { width, roof, zoom }, seen, aim = seen) {
  const was = lent.current, [x, y] = aim, ours = was?.zoom === zoom && Math.hypot(x - was.to[0], y - was.to[1]) <= 2;
  let to;
  if (edge >= low) { to = ours && was.from; lent.current = null; }
  else {
    const up = Math.round(y + Math.min(44, (edge - roof) / 2) - edge);
    if (up > 0 && x >= 0 && x <= width && y >= 0 && y < low) lent.current = { from: ours ? was.from : aim, to: to = [x, y - up], zoom };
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
/** How far down a phone's map the turns reach once a leg's directions are in. The leg is framed for that while they load, so the map needn't move when they come. */
export const TURNS_FOOT = 168;
/** No places to plan around: the same empty list at every render. */
export const NONE = [];
/** Where the sheet's upper edge stands over the map, or will again: pulled up over it for now, it isn't what a walk is framed for. */
export const sheetEdge = () => {
  if (walkCard.low != null) return walkCard.low;
  const top = restsAt(document.querySelector(".bottom-sheet"));
  return top === undefined ? undefined : top + Math.max(0, scrollY - (document.querySelector(".sheet-peek-mark")?.offsetTop ?? 0));
};
/** Where a message on the map starts, px down the screen, with the walking card's edge at `edge`. As soon as that is above its strip, the message has stepped aside. */
export const messageTop = (map, edge) => {
  const message = map.querySelector(".map-notice");
  return !message?.offsetHeight || edge < walkCard.low ? Infinity : walkCard.low == null ? message.getBoundingClientRect().top : edge - 12 - message.offsetHeight;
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
 *  the map, or the map's size has changed. After a change of yours only if the stop you've added is out of sight, which `shows(point)` knows. */
export function framesDraft(was, draft, shows) {
  if (was === draft || was?.id !== draft.id) return true;
  const added = draft.stops.find(stop => stop.id === draft.changed && !was.stops.some(({ id }) => id === stop.id));
  return Boolean(added) && !shows(added.point);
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
