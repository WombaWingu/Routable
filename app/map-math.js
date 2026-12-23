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

// What both maps go by when the list shows other walks (docs/architecture/motion.md, rule 7).
/** What the list's sheet covers of the map at rest, wherever it is now: a phone's bottom strip (0 without a list), or the panel at the left. */
export const covered = width => {
  const strip = document.querySelector(".sheet-peek-mark")?.offsetTop;
  return width >= 900 ? { left: 432 } : { bottom: strip ? strip + 22 : 0 }; // 22: the map runs that far under the sheet (--sheet-tuck)
};
/** Where the sheet's upper edge stands over the map, or will again: pulled up over it for now, it isn't what a walk is framed for. */
export const sheetEdge = () => {
  const top = restsAt(document.querySelector(".bottom-sheet"));
  return top === undefined ? undefined : top + Math.max(0, scrollY - (document.querySelector(".sheet-peek-mark")?.offsetTop ?? 0));
};
/** A place's card while it stands beside a phone's map: it covers more of the map than the sheet does. */
export const cardBeside = () => document.querySelector(".place-profile[open]:not(:modal, .is-leaving)");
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
