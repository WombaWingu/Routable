// The geometry of the illustrated map in Me: which part of the city it frames, where things land in it, and how the
// neighborhoods' pictures keep out of each other's way. Pure, so one walk and fifty can be checked without a browser.

const KM_PER_LAT = 111.2, COS = Math.cos(42.35 * Math.PI / 180);
const HOME = [42.3570, -71.0720]; // the middle of the map before there's a walk: the Charles, the Common, the harbor
// what the drawing covers (lib/boston-shape.mjs): the frame never leaves it
const EDGE = { south: 42.276, north: 42.44, west: -71.19, east: -70.945 };

/**
 * The frame for `points` in a w x h box: the smallest one that holds them with room around, never closer than `minKm`
 * across, so a first walk already shows the river and the harbor around it, and the frame widens as the city does.
 * Returns { at(point) -> [x, y], perKm, holds(point) }.
 */
export function frameFor(points, { w, h, minKm = 5, pad = 0.16 } = {}) {
  const all = points.length ? points : [HOME];
  const lats = all.map(p => p[0]), lngs = all.map(p => p[1]);
  const box = { s: Math.max(EDGE.south, Math.min(...lats)), n: Math.min(EDGE.north, Math.max(...lats)), w: Math.max(EDGE.west, Math.min(...lngs)), e: Math.min(EDGE.east, Math.max(...lngs)) };
  const kmX = d => d * KM_PER_LAT * COS, kmY = d => d * KM_PER_LAT;
  const widest = Math.min(kmX(EDGE.east - EDGE.west), kmY(EDGE.north - EDGE.south) * w / h);
  const across = Math.min(widest, Math.max(minKm, kmX(box.e - box.w) / (1 - pad * 2), kmY(box.n - box.s) / (1 - pad * 2) * w / h));
  const perKm = w / across, halfLng = across / 2 / (KM_PER_LAT * COS), halfLat = across * h / w / 2 / KM_PER_LAT;
  const keep = (value, low, high) => Math.min(high, Math.max(low, value));
  const lat = keep((box.s + box.n) / 2, EDGE.south + halfLat, EDGE.north - halfLat), lng = keep((box.w + box.e) / 2, EDGE.west + halfLng, EDGE.east - halfLng);
  const at = ([y, x]) => [+(w / 2 + kmX(x - lng) * perKm).toFixed(1), +(h / 2 - kmY(y - lat) * perKm).toFixed(1)];
  return { at, perKm, holds: point => { const [x, y] = at(point); return x >= 0 && x <= w && y >= 0 && y <= h; } };
}

/** A soft line through points (Catmull-Rom as Béziers): the shore reads as cut by hand, not by a ruler. */
export function curve(points, closed = false) {
  const n = points.length, get = i => closed ? points[(i + n) % n] : points[Math.min(n - 1, Math.max(0, i))];
  const f = v => +v.toFixed(1);
  let d = `M${points[0].map(f).join(" ")}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    d += `C${f(b[0] + (c[0] - a[0]) / 7)} ${f(b[1] + (c[1] - a[1]) / 7)} ${f(c[0] - (e[0] - b[0]) / 7)} ${f(c[1] - (e[1] - b[1]) / 7)} ${f(c[0])} ${f(c[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/**
 * Pictures near each other step apart until none overlaps, staying inside the box and as near their place as they can:
 * [{ x, y, ... }] -> the same, moved. `gap` is the least distance between two centres; `edge` keeps them whole.
 * `avoid`: points (the routes) they lean away from first, so a picture stands beside a walk rather than on it.
 */
export function settle(items, { gap, w, h, edge, avoid = [] }) {
  const out = items.map(item => ({ ...item }));
  const inside = item => { item.x = Math.min(w - edge, Math.max(edge, item.x)); item.y = Math.min(h - edge, Math.max(edge, item.y)); };
  out.forEach(inside);
  for (let round = 0; round < (avoid.length ? 60 : 0); round++) for (const item of out) {
    let x = 0, y = 0;
    for (const [ax, ay] of avoid) {
      const dx = item.x - ax, dy = item.y - ay, d = Math.hypot(dx, dy) || 1, near = gap * .62 - d;
      if (near > 0) { x += dx / d * near; y += dy / d * near; }
    }
    const pull = Math.hypot(x, y);
    if (pull) { const step = Math.min(3, pull) / pull; item.x += x * step; item.y += y * step; inside(item); }
  }
  const home = out.map(({ x, y }) => ({ x, y }));
  for (let round = 0; round < 260; round++) {
    let moved = false;
    // pulled back to where it belongs while they make room, so a crowd spreads around the middle of town instead of across it
    if (round < 140) out.forEach((item, i) => { item.x += (home[i].x - item.x) * .08; item.y += (home[i].y - item.y) * .08; });
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= gap) continue;
      if (d < 0.01) { dx = Math.cos(i + j); dy = Math.sin(i + j); d = 1; } // on the same spot: any direction will do
      const push = (gap - Math.min(d, gap)) / 2 + 0.2;
      a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push;
      inside(a); inside(b);
      moved = true;
    }
    if (!moved && round >= 140) break;
  }
  return out;
}

const NUMBER = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const count = (n, one, many) => `${NUMBER[n] ?? n} ${n === 1 ? one : many}`;
const list = names => names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * Your city in a sentence, from what's recorded and nothing else: "Four walks since October, through the North End,
 * Back Bay and Fenway." completions: finished walks; areas: walkedAreas(...), the best known first.
 */
export function cityLine(completions, areas, now = new Date()) {
  if (!completions.length) return "";
  const first = new Date(completions.map(item => item.completedAt).filter(Boolean).sort()[0] ?? now);
  const month = first.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "long", ...(now - first > 300 * 86_400_000 && { year: "numeric" }) });
  const walks = count(completions.length, "walk", "walks");
  const names = areas.slice(0, 3).map(area => /^(North|South|West) End$|^(Seaport|Fens)$/.test(area.name) ? `the ${area.name}` : area.name);
  const rest = areas.length - names.length;
  const through = !names.length ? "" : `, through ${rest > 0 ? `${names.join(", ")} and ${count(rest, "more neighborhood", "more neighborhoods")}` : list(names)}`;
  const line = `${walks}${completions.length > 1 ? ` since ${month}` : ` in ${month}`}${through}.`;
  return line[0].toUpperCase() + line.slice(1);
}
