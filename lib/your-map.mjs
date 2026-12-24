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
 * What it costs to hide a part of the drawing. The walks lie on a grid of 4 px, each of its rows added up from the left, so a
 * spot asks a few rows and not every point of sixty walks. Hiding the whole newest walk, however short, costs more than all else.
 */
function hiding(walks, w, h) {
  const rows = Array.from({ length: Math.ceil(h / 4) + 1 }, () => new Float64Array(Math.ceil(w / 4) + 2));
  walks.forEach((line, n) => {
    const pieces = line.slice(1).map(([x, y], i) => [line[i], [x, y], Math.hypot(x - line[i][0], y - line[i][1])]), long = pieces.reduce((sum, piece) => sum + piece[2], 0);
    const step = Math.max(.1, Math.min(4, long / 40)), cost = n ? Math.max(3, 150 * step / (long || 1)) : 4000 * step / (long || 1); // an evening around one square is six pixels long here
    let next = 0; // how far along this piece the next point is
    for (const [[ax, ay], [bx, by], piece] of pieces) {
      for (; next < piece; next += step) { const row = rows[Math.floor((ay + (by - ay) * next / piece) / 4)], x = ax + (bx - ax) * next / piece; if (row && x >= 0 && x < w) row[Math.floor(x / 4) + 1] += cost; }
      next -= piece;
    }
  });
  for (const row of rows) for (let i = 1; i < row.length; i++) row[i] += row[i - 1];
  const at = (row, x) => row[Math.max(0, Math.min(row.length - 1, x))];
  /** A picture of radius `r` at x, y and, if it's named, the name under it, `half` of it to either side. */
  return (x, y, r, half) => {
    let sum = 0;
    for (let j = Math.max(0, Math.floor((y - r) / 4)); j <= (y + r + (half ? 21 : 0)) / 4 && j < rows.length; j++) {
      const off = Math.max(0, j * 4 > y ? j * 4 - y : y - j * 4 - 4), wide = Math.max(off < r ? Math.sqrt(r * r - off * off) : 0, j * 4 > y ? half : 0);
      sum += at(rows[j], Math.ceil((x + wide) / 4)) - at(rows[j], Math.floor((x - wide) / 4));
    }
    return sum;
  };
}

/**
 * Where the neighborhoods' pictures stand: beside the walks, each as near its place as it can. Of the spots on rings around
 * its place a picture takes the cheapest. Far is dear, hiding a walk is dearer, and hiding the newest one dearest: that's the
 * one you've just come from. And two pictures don't change sides: Downtown stays east of Beacon Hill.
 * (Pushed away from a line instead, as it was, a picture on its middle was pushed from both sides, and stayed.)
 * items: [{ name, x, y }]; walks: lines in the box, the newest first; `named`: their names stand under the pictures.
 */
export function beside(items, walks, { size, gap, edge, w, h, named }) {
  const r = size / 2 + 3, steps = [[0, 0, 0]];
  const hides = hiding(walks, w, h);
  for (let d = 8; d <= size * 1.5; d += 8) for (let i = 0, n = Math.max(8, Math.round(d * .4)); i < n; i++) steps.push([Math.cos(i / n * Math.PI * 2) * d, Math.sin(i / n * Math.PI * 2) * d, d]);
  const spots = items.map(item => steps.flatMap(([dx, dy, d]) => {
    const x = item.x + dx, y = item.y + dy, half = named ? item.name.length * 3.2 + 9 : 0; // of its name
    return x < edge || x > w - edge || y < edge || y > h - edge ? []
      : { x, y, cost: d + Math.max(0, d - size) * 1.5 + hides(x, y, r, half) };
  }).sort((a, b) => a.cost - b.cost));
  const inside = (value, most) => Math.min(most - edge, Math.max(edge, value));
  const first = items.map((item, i) => spots[i][0] ?? { x: inside(item.x, w), y: inside(item.y, h), cost: 0 }); // its place is off the drawing: at the edge
  /** One picture after the other to the cheapest spot the rest leave it, until nobody moves. Who goes first matters. */
  const search = order => {
    const at = [...first];
    const crowd = (i, { x, y }) => at.reduce((sum, other, j) => {
      if (j === i) return sum;
      const dx = other.x - x, dy = other.y - y, d = Math.hypot(dx, dy) || 1, hx = items[j].x - items[i].x, hy = items[j].y - items[i].y, apart = Math.hypot(hx, hy);
      return sum + (d < gap ? 60 + (gap - d) * 12 : 0) + (apart > 8 ? Math.max(0, -(dx * hx + dy * hy) / d / apart) * 300 : 0);
    }, 0);
    for (let round = 0, moved = true; moved && round < 12; round++) {
      moved = false;
      for (const i of order) {
        let best = at[i], least = best.cost + crowd(i, best);
        for (const spot of spots[i]) {
          if (spot.cost >= least) break; // the rest cost more before anyone is in the way
          const cost = spot.cost + crowd(i, spot);
          if (cost < least - 1e-6) { best = spot; least = cost; }
        }
        if (best !== at[i]) { at[i] = best; moved = true; }
      }
    }
    return { at, cost: at.reduce((sum, spot, i) => sum + spot.cost + crowd(i, spot) / 2, 0) };
  };
  const order = items.map((_, i) => i), [{ at }] = [order, [...order].reverse(), [...order].sort((a, b) => first[b].cost - first[a].cost)].map(search).sort((a, b) => a.cost - b.cost);
  const put = items.map((item, i) => ({ ...item, x: at[i].x, y: at[i].y }));
  return put.some((a, i) => put.slice(i + 1).some(b => Math.hypot(a.x - b.x, a.y - b.y) < gap - 1)) ? settle(put, { gap, edge, w, h }) : put; // no room for all of them: apart comes first
}

/**
 * Pictures near each other step apart until none overlaps, staying inside the box and as near their place as they can:
 * [{ x, y, ... }] -> the same, moved. `gap` is the least distance between two centres; `edge` keeps them whole.
 */
export function settle(items, { gap, w, h, edge }) {
  const out = items.map(item => ({ ...item }));
  const inside = item => { item.x = Math.min(w - edge, Math.max(edge, item.x)); item.y = Math.min(h - edge, Math.max(edge, item.y)); };
  out.forEach(inside);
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
