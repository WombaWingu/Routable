// The little geometry the place list needs: distances, which outline a point is in, a point to stand for an outline, and the
// city's state-plane feet as latitude and longitude. Positions are [lat, lng]; GeoJSON's are [lng, lat].
const KY = 111132, KX = 111320 * Math.cos(42.33 * Math.PI / 180);
export const metres = (a, b) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX);

/** The outer and inner rings of a Polygon or MultiPolygon, as polygons of rings of [lng, lat]. */
export const polygons = geometry => geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
export function inside([lat, lng], polys) {
  let hit = false;
  for (const poly of polys) for (const ring of poly) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const area = ring => ring.reduce((sum, [x, y], i) => { const [px, py] = ring[i ? i - 1 : ring.length - 1]; return sum + px * y - x * py; }, 0) / 2;
/** A point that stands for an outline: the middle of its biggest part, or, when that falls outside (a crescent), the middle of the widest line across it there. */
export function pointFor(polys) {
  const best = polys.reduce((a, b) => Math.abs(area(a[0])) >= Math.abs(area(b[0])) ? a : b), ring = best[0], [ox, oy] = ring[0];
  let a = 0, cx = 0, cy = 0;
  ring.forEach(([x1, y1], i) => { const [x0, y0] = ring[i ? i - 1 : ring.length - 1], c = (x0 - ox) * (y1 - oy) - (x1 - ox) * (y0 - oy); a += c; cx += (x0 + x1 - 2 * ox) * c; cy += (y0 + y1 - 2 * oy) * c; });
  const middle = a ? [oy + cy / (3 * a), ox + cx / (3 * a)] : [oy, ox];
  if (inside(middle, [best])) return middle.map(v => +v.toFixed(5));
  const lat = middle[0], xs = [];
  for (const r of best) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > lat) !== (yj > lat)) xs.push((xj - xi) * (lat - yi) / (yj - yi) + xi);
  }
  xs.sort((p, q) => p - q);
  let wide = [xs[0], xs[1]];
  for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > wide[1] - wide[0]) wide = [xs[i], xs[i + 1]];
  return [lat, (wide[0] + wide[1]) / 2].map(v => +v.toFixed(5));
}

/** Metres from a point to the nearest of some lines, each [[lat, lng], …]; Infinity with none. */
export function toLines(point, lines) {
  const xy = ([lat, lng]) => [lng * KX, lat * KY], [px, py] = xy(point);
  let best = Infinity;
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const [ax, ay] = xy(line[i - 1]), [bx, by] = xy(line[i]), dx = bx - ax, dy = by - ay, t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
  }
  return best;
}
/**
 * pointFor on dry land: where the middle is in the water (a pond's park, a riverway), the nearest spot to it inside the outline with `room` metres
 * of ground all round. null when there's none within 600 m: a person says where you'd stand.
 */
export function landFor(polys, water, room = 8) {
  const middle = pointFor(polys), within = (point, shapes) => shapes.some(poly => inside(point, [poly])); // one at a time: two shapes of one pond would cancel out
  if (!within(middle, water)) return middle;
  const edges = [...polys, ...water].flatMap(poly => poly.map(ring => ring.map(([lng, lat]) => [lat, lng])));
  let best = null, far = Infinity;
  for (let y = -600; y <= 600; y += 10) for (let x = -600; x <= 600; x += 10) {
    const away = Math.hypot(x, y), point = [middle[0] + y / KY, middle[1] + x / KX];
    if (away < far && within(point, polys) && !within(point, water) && toLines(point, edges) >= room) { best = point; far = away; }
  }
  return best && best.map(v => +v.toFixed(5));
}
/** Which of the named outlines a point is in, or null. outlines: [[name, polys]]. */
export function outlineFinder(outlines) {
  const boxed = outlines.map(([name, polys]) => { const pts = polys.flatMap(p => p[0]); return { name, polys, s: Math.min(...pts.map(p => p[1])), n: Math.max(...pts.map(p => p[1])), w: Math.min(...pts.map(p => p[0])), e: Math.max(...pts.map(p => p[0])) }; });
  return at => boxed.find(o => at[0] >= o.s && at[0] <= o.n && at[1] >= o.w && at[1] <= o.e && inside(at, o.polys))?.name ?? null;
}

/** Things near a point, fast: grid({ at }) then .near(at, metres). */
export function grid(items, cell = 200) {
  const key = ([lat, lng]) => `${Math.floor(lat * KY / cell)},${Math.floor(lng * KX / cell)}`, cells = new Map();
  for (const item of items) { const k = key(item.at); cells.set(k, [...(cells.get(k) ?? []), item]); }
  return { near(at, r) {
    const [y, x] = [Math.floor(at[0] * KY / cell), Math.floor(at[1] * KX / cell)], n = Math.ceil(r / cell), out = [];
    for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) for (const item of cells.get(`${y + dy},${x + dx}`) ?? []) if (metres(at, item.at) <= r) out.push(item);
    return out;
  } };
}

// NAD83 / Massachusetts Mainland in US survey feet (EPSG:2249), the city's licence tables' gpsx and gpsy: Lambert conformal conic, two standard parallels.
const A = 6378137, F = 1 / 298.257222101, E = Math.sqrt(2 * F - F * F), FT = 1200 / 3937, R = Math.PI / 180;
const [P1, P2, P0, L0, X0, Y0] = [42 + 41 / 60, 41 + 43 / 60, 41, -71.5, 200000, 750000];
const m = p => Math.cos(p) / Math.sqrt(1 - (E * Math.sin(p)) ** 2), t = p => Math.tan(Math.PI / 4 - p / 2) / ((1 - E * Math.sin(p)) / (1 + E * Math.sin(p))) ** (E / 2);
const N = (Math.log(m(P1 * R)) - Math.log(m(P2 * R))) / (Math.log(t(P1 * R)) - Math.log(t(P2 * R))), BIG_F = m(P1 * R) / (N * t(P1 * R) ** N), RHO0 = A * BIG_F * t(P0 * R) ** N;
/** [lat, lng] for the city's state-plane feet, or null for an empty or missing one. */
export function fromStatePlane(x, y) {
  if (!Number(x) || !Number(y)) return null;
  const dx = x * FT - X0, dy = RHO0 - (y * FT - Y0), rho = Math.sign(N) * Math.hypot(dx, dy), tt = (rho / (A * BIG_F)) ** (1 / N), theta = Math.atan2(dx, dy);
  let phi = Math.PI / 2 - 2 * Math.atan(tt);
  for (let i = 0; i < 8; i++) phi = Math.PI / 2 - 2 * Math.atan(tt * ((1 - E * Math.sin(phi)) / (1 + E * Math.sin(phi))) ** (E / 2));
  return [+(phi / R).toFixed(6), +((theta / N) / R + L0).toFixed(6)];
}
