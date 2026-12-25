// The end of a replay (NEXT_PUBLIC_LIVING_CITY). The film is over and the walk was saved long ago. The camera pulls away from it, over the real
// roofs; the line you followed lets go; each stop you reached lights up where it stands, in the order of the walk; then the lights from before
// come round them, and it's still. Like the film, every frame is a function of the time. All of it is painted while the film still plays, a few
// ms at a time; then the browser only moves and fades it.

import { arrivalWords, clamp, onMap, ORIGIN, resting, script } from "../../lib/living-city.mjs";
import { bounds, projector } from "../../lib/replay.mjs";
import { arrivalOf, placesVisited } from "../../lib/visits.mjs";
import { DUR } from "../motion";
import { knownPlaces } from "./known";
import { between, boxOf, cityOf, lights, namesOn, reachOf, sized } from "./orbital";
import { levelOf, slowly, theTown } from "./town";

const easeOut = k => 1 - (1 - k) ** 3, easeInOut = k => k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; // the replay's own
const part = (t, [from, to]) => clamp((t - from) / (to - from));

/**
 * What a finish brings to the map as it was that day, also when it's watched again years later: { kind, id, words, area, own, before, all }: its places, the ones
 * there were, and both, with `at`. area: the one neighborhood that's new with it, or null. Null when none of its stops has a light: then there's nothing to end with. Rejects without our list.
 */
export async function arriving(completion, completions, walks) {
  const list = await knownPlaces(completions.some(item => item.id === completion.id) ? completions : [completion, ...completions], walks); // our list is the one request the whole page shares
  const { kind, places, fresh, time } = arrivalOf(completion, completions, walks, list), words = arrivalWords({ kind, places: onMap(places), fresh, time }, completion.walked?.at(-1)?.name ?? "");
  if (!words) return null;
  const at = item => String(item.endedAt ?? item.completedAt), earlier = completions.filter(item => item.id !== completion.id && (at(item) < at(completion) || at(item) === at(completion) && item.id < completion.id)); // the order lib/visits.mjs goes by
  const before = onMap(placesVisited(earlier, walks, list)).filter(place => place.at), all = onMap(placesVisited([...earlier, completion], walks, list)).filter(place => place.at);
  return { kind, id: completion.id, words, area: kind === "new" && fresh.length === 1 ? fresh[0] : null, before, all, own: places.map(({ key }) => all.find(place => place.key === key)).filter(Boolean) };
}

/**
 * Paints all of it into `layer`. room: { w, h, top, foot }, the screen, and what the buttons on top and the words below leave of it. story: the film's.
 * Resolves to { total, words (when they come), play(…), finish(), draw(t, from), at }: `from` is where the film's camera rested, in the walk's own metres, and
 * `at` where it is now and how much is left of its line: the film goes along until that has let go. Null when there's no room for it, or once nobody wants it any more.
 */
export async function paintEnding(layer, { w, h, top, foot }, story, { kind, id, own, before, all }, wanted) {
  const town = theTown(), tall = foot - top, middle = (top + foot - h) / 2, steps = script(kind, own.length);
  if (tall < 100) return null;
  const to = projector(story.origin), [ox, oy] = to(ORIGIN); // the film's metres are round the walk, the map's round the city's middle

  // Two heights: where the film's last picture rests, the walk whole, and with it its lights, which for a long park can stand well off its line; and where
  // the camera goes: among the lights from before. A first walk stays close, as Your Boston will open on it.
  const { x, y, w: wide, h: high } = bounds([[...story.line.map(([px, py]) => [px - ox, py - oy]), ...own.map(place => place.at)]]), m = (Math.max(wide, high) * 1.35 + 120) / Math.min(w, tall);
  const near = { w, h, m, x, y: y - middle * m }, far = { w, h, ...resting(all, own, { w, h, top, foot, m, first: kind === "first", last: id }) };
  await Promise.all([far, near].map(view => town.reach(levelOf(view.m), ...boxOf(view, 300))));

  const paint = async (view, how, spare = 1) => { // a canvas over the whole screen, and `spare` times that
    const canvas = document.createElement("canvas"), v = { ...view, w: Math.round(w * spare), h: Math.round(h * spare) };
    if (!wanted() || !await slowly(how(sized(canvas, v), v), wanted, 4, true)) return null;
    return Object.assign(canvas.style, { left: `${(w - v.w) / 2}px`, top: `${(h - v.h) / 2}px` }) && { canvas, view };
  };
  const others = before.filter(place => !own.some(one => one.key === place.key)); // a place of this walk that was lit before is lit with the walk, so its light never doubles
  const behind = await paint(far, (g, v) => cityOf(g, v, town, "dark", { places: all }), 1.04), front = behind && await paint(near, (g, v) => cityOf(g, v, town, "dark", { places: all }), 1.36);
  const older = front && await paint(far, (g, v) => lights(g, v, town, others, { among: all }));
  if (!older) return null;
  const half = Math.ceil(reachOf(far.m) / far.m + 30), lamps = own.map(() => []); // each stop's own: what it lights, and over that its points
  for (const [i, place] of own.entries()) for (const only of ["glow", "points"]) {
    const canvas = document.createElement("canvas"), v = { x: place.at[0], y: place.at[1], m: far.m, w: half * 2, h: half * 2 };
    if (!await slowly(lights(sized(canvas, v), v, town, [place], { among: all, only }), wanted, 4, true)) return null;
    canvas.style.left = canvas.style.top = `${-half}px`; lamps[i].push(canvas);
  }

  const { fontSize, fontFamily } = getComputedStyle(layer), names = Object.assign(document.createElement("div"), { className: "city-names" });
  for (const { text, look, px, at: [px0, py0], dx, dy } of namesOn(all, far, { covered: [top, h - foot], last: id, isNew: place => place.visits.every(visit => visit.id === id), ending: true, face: fontFamily, scale: parseFloat(fontSize) / 16 })) {
    const el = names.appendChild(Object.assign(document.createElement("span"), { textContent: text, className: look }));
    Object.assign(el.style, { fontSize: `${px / 16}em`, transform: `translate(${w / 2 + (px0 - far.x) / far.m + dx}px, ${h / 2 + (py0 - far.y) / far.m + dy}px)` });
  }
  const dots = own.map(() => document.createElement("i")), plates = [behind, front, older];
  layer.replaceChildren(...plates.map(({ canvas }) => canvas), ...lamps.flatMap(([glow]) => glow), ...lamps.map(([, points]) => points), ...dots, names);

  const ending = { total: steps.total, words: steps.words, at: null };
  let hurry = false;
  /** Its picture `t` ms in. */
  ending.draw = (t, from) => {
    const up = easeOut(part(t, steps.city)), k = easeInOut(part(t, steps.camera)), start = from ? { w, h, m: from.m, x: from.x - ox, y: from.y - oy } : near, view = between(start, far, k), joined = easeOut(part(t, steps.before));
    ending.at = { x: view.x + ox, y: view.y + oy, m: view.m, line: 1 - part(t, steps.line) };
    const lay = (el, [px, py], scale, alpha) => { el.style.opacity = alpha; if (alpha > 0) el.style.transform = `translate(${w / 2 + (px - view.x) / view.m}px, ${h / 2 + (py - view.y) / view.m}px) scale(${scale})`; };
    for (const { canvas, view: own } of plates) canvas.style.transform = `translate(${(own.x - view.x) / view.m}px, ${(own.y - view.y) / view.m}px) scale(${own.m / view.m})`;
    behind.canvas.style.opacity = up; front.canvas.style.opacity = up * (1 - clamp((k - .04) / .4)); older.canvas.style.opacity = names.style.opacity = joined;
    own.forEach(({ at }, i) => {
      const [begins] = steps.lights(i), point = easeOut(part(t, [begins, begins + DUR.quick])), [glow, points] = lamps[i];
      lay(glow, at, far.m / view.m, easeOut(part(t, steps.lights(i)))); lay(points, at, far.m / view.m, point);
      lay(dots[i], at, 1, up * (1 - point)); // the film's own stops fade where it had them; here each stands where its light will be, until that is there
    });
  };
  /** Plays it from its first frame, or `still`, only its last picture. each(t): after every frame; onNamed: a new neighborhood's name is in. Returns how to stop. */
  ending.play = ({ from, still, each, onNamed }) => {
    const show = t => { ending.draw(t, from); each(t); };
    let frame = 0, begun = 0, told = false, tapped = null; hurry = false;
    if (still) { show(steps.total); layer.animate({ opacity: [0, 1] }, { duration: DUR.base }); onNamed(); return () => {}; }
    const tick = time => {
      begun ||= time;
      let t = Math.min(steps.total, time - begun);
      if (hurry) { tapped ??= [time, t]; t = tapped[1] + (steps.total - tapped[1]) * clamp((time - tapped[0]) / DUR.instant); }
      show(t);
      if (t >= steps.named && !told) { told = true; onNamed(); }
      if (t < steps.total) frame = requestAnimationFrame(tick);
    };
    show(0); frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  };
  /** Somebody tapped: all of it is there in a moment. */
  ending.finish = () => { hurry = true; };
  return ending;
}
