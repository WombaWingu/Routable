// A small drawing of a walk's route for list cards: no map tiles or Google calls, just its shape and stops.

/**
 * Project a walk's path and stops into a square `size` x `size` box (north up, longitude scaled for latitude),
 * keeping the shape's proportions and centering it with `pad` pixels around it.
 * Returns an SVG path `d`, the points of its `line` and the stop positions, or null when there's nothing to draw.
 */
export function sketchRoute(path, named = [], size = 72, pad = 9) {
  const stops = named.filter(stop => Array.isArray(stop?.point)); // one nobody knows the whereabouts of isn't drawn
  const points = path?.length >= 2 ? path : stops.map(stop => stop.point);
  if (!points?.length || points.length < 2) return null;
  const midLat = points.reduce((sum, [lat]) => sum + lat, 0) / points.length;
  const kx = Math.cos(midLat * Math.PI / 180);
  const xy = ([lat, lng]) => [lng * kx, -lat];
  const all = [...points, ...stops.map(stop => stop.point)].map(xy);
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY) || 1e-6;
  const scale = (size - pad * 2) / span;
  const offX = (size - (maxX - minX) * scale) / 2, offY = (size - (maxY - minY) * scale) / 2;
  const place = point => {
    const [x, y] = xy(point);
    return [+(offX + (x - minX) * scale).toFixed(1), +(offY + (y - minY) * scale).toFixed(1)];
  };
  const line = points.map(place);
  return { d: line.map((at, i) => `${i ? "L" : "M"}${at.join(" ")}`).join(""), line, stops: stops.map(stop => place(stop.point)) };
}

/** What lays a drawing's `line` over the same line somewhere else, its points `there`: `scale` it from the drawing's corner, then move it by x and y. */
export function laidOver(line, there) {
  const box = points => {
    const xs = points.map(([x]) => x), ys = points.map(([, y]) => y), left = Math.min(...xs), top = Math.min(...ys);
    return { left, top, across: Math.hypot(Math.max(...xs) - left, Math.max(...ys) - top) || 1 };
  };
  const small = box(line), big = box(there), scale = big.across / small.across;
  return { x: big.left - small.left * scale, y: big.top - small.top * scale, scale };
}

/**
 * How much of a drawing's line (0 to 1 of its length) is there when its end touches each stop's circle, `r` from its middle:
 * to light the stop then. In walking order, so a line that passes a stop twice doesn't light it on the wrong pass.
 */
export function touches({ line, stops }, r) {
  const far = ([a, b], [c, d]) => Math.hypot(c - a, d - b), gone = [0];
  for (let i = 1; i < line.length; i++) gone.push(gone[i - 1] + far(line[i - 1], line[i]));
  let at = 0;
  return stops.map(stop => {
    for (let i = at + 1; i < line.length; i++) if (far(line[i], stop) < far(line[at], stop)) at = i;
    return Math.max(0, gone[at] - r) / (gone.at(-1) || 1);
  });
}
