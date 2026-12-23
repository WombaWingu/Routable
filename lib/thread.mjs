// The City Thread: a walk's line is strung through its stops like a string through beads. A stop that joins is fetched, one that
// goes lets the line pull straight, one that's moved is let go of where it was and taken up where it is now. All the others
// stay on the line the whole time, whatever cuts into what (docs/architecture/motion.md).
import { splitPathAtStops } from "./legs.mjs";
import { lengthOf, partOfPath } from "./part-of-path.mjs";

const between = (a, b, share) => a.map((n, axis) => n + (b[axis] - n) * share);

/** The spot on the stretch from `a` to `b` that's nearest to `spot`, in metres: a degree of longitude is shorter than one of latitude. */
function nearest(spot, a, b) {
  if (!a || !b) return a ?? b ?? spot;
  const narrow = Math.cos(a[0] * Math.PI / 180), up = b[0] - a[0], across = (b[1] - a[1]) * narrow;
  const share = ((spot[0] - a[0]) * up + (spot[1] - a[1]) * narrow * across) / (up ** 2 + across ** 2 || 1);
  return between(a, b, Math.min(1, Math.max(0, share)));
}

/** The stops that stay on the line: all but the one that was moved or, after several changes at once, as many as have kept their order. */
function staying(was, now, moved) {
  const but = list => list.filter(id => id !== moved);
  if (but(was).join() === but(now).join()) return new Set(but(now));
  const most = Array.from({ length: was.length + 1 }, () => Array(now.length + 1).fill(0)), stay = new Set();
  for (let i = was.length - 1; i >= 0; i--) for (let j = now.length - 1; j >= 0; j--) most[i][j] = was[i] === now[j] ? 1 + most[i + 1][j + 1] : Math.max(most[i + 1][j], most[i][j + 1]);
  for (let i = 0, j = 0; i < was.length && j < now.length;) {
    if (was[i] === now[j]) { stay.add(was[i]); i++; j++; } else if (most[i + 1][j] >= most[i][j + 1]) i++; else j++;
  }
  return stay;
}

/** How the line goes from the shape it has on the screen to the walk as it is now. `shape`: its knots, [{ id, at: [lat, lng], old }],
 *  the old bends of a change this one cuts into included; `stops`: [{ id, at }]; `moved`: the stop someone took elsewhere.
 *  Returns the shape after `share` (0 to 1) of the way, or null when nothing of it stays: another walk is simply there. */
export function restring(shape, stops, moved = null) {
  const stay = staying(shape.filter(knot => !knot.old).map(knot => knot.id), stops.map(stop => stop.id), moved);
  if (!stay.size) return null;
  const knots = shape.map(knot => ({ ...knot, old: knot.old || !stay.has(knot.id) })), place = new Map(stops.map(stop => [stop.id, stop.at]));
  stops.forEach((stop, i) => {
    if (stay.has(stop.id)) return;
    const spot = i ? knots.findIndex(knot => knot.id === stops[i - 1].id && !knot.old) + 1 : 0;
    knots.splice(spot, 0, { id: stop.id, at: nearest(stop.at, knots[spot - 1]?.at, knots[spot]?.at) });
  });
  const next = (i, step) => { for (let k = i + step; knots[k]; k += step) if (!knots[k].old) return place.get(knots[k].id); };
  const to = knots.map((knot, i) => knot.old ? nearest(knot.at, next(i, -1), next(i, 1)) : place.get(knot.id));
  return share => share >= 1 ? stops : knots.map((knot, i) => ({ ...knot, at: between(knot.at, to[i], share) }));
}

const total = legs => legs.reduce((sum, leg) => sum + leg, 0);

/** A walk that's real now: its path draws itself over the dashes it was planned with, which joined the first `joined` of its stops.
 *  After `share` (0 to 1) of its length: `line` is what's there of it, `dashes` the straight stretches still ahead. */
export function drawOver({ path, stops }, joined = stops.length) {
  const points = stops.slice(0, joined).map(stop => stop.point), legs = splitPathAtStops(path, stops).map(lengthOf), all = total(legs);
  return share => {
    if (share >= 1) return { line: path, dashes: [] };
    let gone = share * all, leg = 0;
    while (leg < legs.length - 1 && gone >= legs[leg]) gone -= legs[leg++];
    const ahead = points.slice(leg + 1);
    return { line: partOfPath(path, share), dashes: ahead.length ? [between(points[leg], ahead[0], gone / (legs[leg] || 1)), ...ahead] : [] };
  };
}

/** What you've walked of a walk, a line for each of its legs. `upTo(stop)` is how far it is to a stop, `lines(far)` what's walked after so much.
 *  `ways`: the legs that went another way than the walk's own path, by index; one by T or bike has none ([]), and no length. */
export function walkedLegs({ path, stops, ways }) {
  const legs = path?.length > 1 ? splitPathAtStops(path, stops).map((leg, i) => ways?.get(i) ?? leg) : [], long = legs.map(lengthOf);
  return { legs, upTo: stop => total(long.slice(0, Math.max(0, stop))), lines: far => legs.map((leg, i) => {
    const share = long[i] ? Math.round((far - total(long.slice(0, i))) / long[i] * 1e6) / 1e6 : 0; // sums of lengths are a hair off
    return share > 0 ? partOfPath(leg, share) : [];
  }).filter(line => line.length) };
}

/** How much of a walk's path (0 to 1) is drawn when it gets to each of its stops. */
export function stopShares({ path, stops }) {
  const legs = splitPathAtStops(path, stops).map(lengthOf), all = total(legs) || 1;
  return stops.map((_, i) => total(legs.slice(0, i)) / all);
}
