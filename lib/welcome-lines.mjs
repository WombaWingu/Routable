// The sign-in background's data: every walk's line and stops, small enough to load before anyone signs in.
// Points closer than `minM` metres to the last kept one are dropped; coordinates keep 5 decimals (about a metre).
const R = 6371000, rad = Math.PI / 180;
const metres = (a, b) => {
  const x = (b[1] - a[1]) * rad * Math.cos(((a[0] + b[0]) / 2) * rad), y = (b[0] - a[0]) * rad;
  return Math.hypot(x, y) * R;
};
const round = point => point.map(n => Math.round(n * 1e5) / 1e5);

export function welcomeLines(walks, { minM = 25 } = {}) {
  return walks.filter(walk => walk.path?.length > 1).map(walk => {
    const path = [walk.path[0]];
    for (const point of walk.path.slice(1, -1)) if (metres(path.at(-1), point) >= minM) path.push(point);
    path.push(walk.path.at(-1));
    return { path: path.map(round), stops: walk.stops.map(stop => round(stop.point)) };
  });
}
