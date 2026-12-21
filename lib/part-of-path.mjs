/** The first `share` (0 to 1) of a line by its length: [[lat, lng], …], for a route that draws itself. */
export function partOfPath(path, share) {
  if (share >= 1 || path.length < 2) return path;
  const far = ([a, b], [c, d]) => Math.hypot(c - a, (d - b) * Math.cos(a * Math.PI / 180));
  let left = Math.max(0, share) * path.slice(1).reduce((sum, point, i) => sum + far(path[i], point), 0);
  for (let i = 1; i < path.length; i++) {
    const step = far(path[i - 1], path[i]);
    if (step >= left) {
      const k = step ? left / step : 0;
      return [...path.slice(0, i), path[i].map((n, axis) => path[i - 1][axis] + (n - path[i - 1][axis]) * k)];
    }
    left -= step;
  }
  return path;
}
