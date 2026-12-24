// When the walk you're on stops working out (a stop is shut, or you're running late for where you have to be): what you could do about it.
// It only ever offers. The walk stays as it is until you change it, and what you've already walked is none of its business. Pure.
//
// No screen uses it yet. It's the seam for changing a walk on the way (docs/architecture/recommendation-interfaces.md › Not done), which waits
// for the walking bar and for testers to say they need it.
import { clockWords } from "./availability.mjs";
import { checkWalk } from "./walk-check.mjs";

const MOST = 3; // ways to offer, besides going on as you are

/**
 * ahead: the stops you haven't reached, in order: [{ name, placeId, point, fixed }]; `fixed` is somewhere you have to be, like an event, and is never left out.
 * here: where you are. now: a Date. about: as in checkWalk. endBy: when you have to be done, or at the fixed stop; null when nothing presses.
 * instead: a place like the one that's shut, { index, name, placeId, point } (shutOnArrival in lib/itinerary-data.mjs), or null.
 * Returns null while it works out. Else { why: [sentences], ways: [{ kind: "swap" | "skip" | "finish", text, ahead: what would be left, done: a Date }] }:
 * only ways that work out, the ones that leave most of your walk first; none when nothing does.
 */
export function waysOn(ahead, { here, now, about, endBy = null, instead = null }) {
  const look = stops => {
    const walk = checkWalk(stops, { start: here, when: now, about }), last = stops.length - 1, minutes = !stops.length ? 0 : stops[last].fixed ? walk.arrive[last] : walk.totalMin;
    return { done: new Date(now.getTime() + minutes * 60_000), shut: walk.notes.filter(note => note.kind === "closed"), soon: walk.notes.filter(note => note.kind === "closes-soon").length, minutes };
  };
  const late = ({ done }) => endBy && done > endBy, was = look(ahead);
  if (!was.shut.length && !late(was)) return null;
  const by = ahead.at(-1)?.fixed ? `at ${ahead.at(-1).name}` : "done";
  const why = [...was.shut.map(note => note.text), ...(late(was) ? [`You’d be ${by} at ${clockWords(was.done)}, and you wanted to be by ${clockWords(endBy)}.`] : [])];

  const free = ahead.flatMap((stop, i) => stop.fixed ? [] : [i]), without = gone => ahead.filter((_, i) => !gone.includes(i)), named = gone => gone.map(i => ahead[i].name).join(" and ");
  const pairs = free.flatMap((a, n) => free.slice(n + 1).map(b => [a, b])), cut = !ahead.some(stop => stop.fixed) && ahead.length > 1 ? ahead.slice(1).map((_, i) => i + 1) : [];
  const tries = [
    ...(instead ? [{ kind: "swap", gone: 0, text: `Go to ${instead.name} instead of ${ahead[instead.index].name}`, ahead: ahead.map((stop, i) => i === instead.index ? { name: instead.name, placeId: instead.placeId, point: instead.point } : stop) }] : []),
    ...[...free.map(i => [i]), ...pairs].map(gone => ({ kind: "skip", gone: gone.length, text: `Skip ${named(gone)}`, ahead: without(gone) })),
    ...cut.map(at => ({ kind: "finish", gone: ahead.length - at, text: `Finish at ${ahead[at - 1].name}`, ahead: ahead.slice(0, at) })),
  ];
  const seen = new Set(), ways = tries.filter(way => way.ahead.length).map(way => ({ ...way, ...look(way.ahead) })).filter(way => !way.shut.length && !late(way))
    .sort((a, b) => a.gone - b.gone || a.soon - b.soon || b.minutes - a.minutes) // nobody is sent to a door that's about to shut if there's another way.filter(way => { const key = way.ahead.map(stop => stop.placeId ?? stop.name).join(); return !seen.has(key) && seen.add(key); });
  return { why, ways: ways.slice(0, MOST).map(({ kind, text, ahead: left, done }) => ({ kind, text, ahead: left, done })) };
}
