// The end of a replay (NEXT_PUBLIC_LIVING_CITY). The film is over and the walk was saved long ago; each stop you reached turns into its light, in
// the order of the walk, the camera eases back until they stand among the ones from before, and they're a little warmer once. Like the film,
// every frame is a function of the time. The city close by, the city further off and each light are painted while the film still plays, a few ms
// at a time; then the browser only moves and fades them.

import { arrivalWords, clamp, onMap, ORIGIN, resting, script } from "../../lib/living-city.mjs";
import { loadOpenPlaces } from "../../lib/open-places.mjs";
import { bounds, projector } from "../../lib/replay.mjs";
import { arrivalOf, placesVisited } from "../../lib/visits.mjs";
import { DUR } from "../motion";
import { between, boxOf, light, namesOn, picture, sized } from "./orbital";
import { slowly, theTown } from "./town";

const easeOut = k => 1 - (1 - k) ** 3, easeInOut = k => k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; // the replay's own
const part = (t, [from, to]) => clamp((t - from) / (to - from));

/**
 * What a finish brings to the map as it was that day, also when it's watched again years later: { kind, words, fresh, own, before }, own and before its places
 * and the ones there were, with `at`. Null when none of its stops has a light: then there's nothing to end with. Rejects without our list.
 */
export async function arriving(completion, completions, walks) {
  const list = await loadOpenPlaces(); // the one request the whole page shares
  const { kind, places, fresh, time } = arrivalOf(completion, completions, walks, list), words = arrivalWords({ kind, places: onMap(places), fresh, time }, completion.walked?.at(-1)?.name ?? "");
  if (!words) return null;
  const at = item => String(item.endedAt ?? item.completedAt), earlier = completions.filter(item => item.id !== completion.id && (at(item) < at(completion) || at(item) === at(completion) && item.id < completion.id)); // the order lib/visits.mjs goes by
  const before = onMap(placesVisited(earlier, walks, list)).filter(place => place.at), all = onMap(placesVisited([...earlier, completion], walks, list)).filter(place => place.at);
  return { kind, words, fresh, id: completion.id, before, all, own: places.map(({ key }) => all.find(place => place.key === key)).filter(Boolean) };
}

/**
 * Paints all of it into `layer`. room: { w, h, top, foot }, the screen, and what the buttons on top and the words below leave of it. story: the film's.
 * Resolves to { total, words (when they come), play(…), draw(t, from), at }: `from` is where the film's camera rested, in the walk's own metres, and
 * `at` where it is now, so the film goes along while it fades. Null when there's no room for it, or once nobody wants it any more.
 */
export async function paintEnding(layer, { w, h, top, foot }, story, { kind, id, own, before, all }, wanted) {
  const town = theTown(), tall = foot - top, middle = (top + foot - h) / 2, steps = script(kind, own.length);
  if (tall < 100) return null;
  const to = projector(story.origin), [ox, oy] = to(ORIGIN); // the film's metres are round the walk, the map's round the city's middle
  const stops = story.stops.map(({ name, xy: [x, y] }) => ({ at: [x - ox, y - oy], light: own.findIndex(place => place.name === name.trim()) }));

  // Two heights. Close by: where the film's last picture rests, the walk whole; and its lights, which for a long park can stand well off its line.
  const { x, y, w: wide, h: high } = bounds([[...story.line.map(([px, py]) => [px - ox, py - oy]), ...own.map(place => place.at)]]);
  const m = Math.max(2.1, (Math.max(wide, high) * 1.35 + 120) / Math.min(w, tall)), near = { w, h, m, x, y: y - middle * m };
  // Further off: among the lights from before. A first walk stays close, as Your Boston will open on it.
  const far = { w, h, ...resting(all, own, { w, h, top, foot, m, first: kind === "first", last: id }) }, M = far.m;

  const others = before.filter(place => !own.some(one => one.key === place.key)), plates = []; // a place of this walk that was lit before is drawn with the walk, so its light never doubles
  for (const [view, spare] of [[far, 1.04], [near, 1.36]]) {
    const v = { ...view, w: Math.round(w * spare), h: Math.round(h * spare) }, canvas = document.createElement("canvas");
    await town.reach(...boxOf(v));
    if (!wanted() || !await slowly(picture(sized(canvas, v), v, town, "dark", others), wanted, 4)) return null;
    Object.assign(canvas.style, { left: `${(w - v.w) / 2}px`, top: `${(h - v.h) / 2}px` }); plates.push({ canvas, view });
  }
  // Each light as it looks from close by and from further off: with this time, and, where somebody had been before, without it.
  const sprites = own.map(() => []), alone = (place, view) => { const half = Math.ceil(240 / view.m + 20), canvas = document.createElement("canvas"); light(sized(canvas, { w: half * 2, h: half * 2 }), { x: place.at[0], y: place.at[1], m: view.m, w: half * 2, h: half * 2 }, town, place); return { canvas, half }; };
  const painting = function* () { for (const [i, place] of own.entries()) for (const one of [place, before.find(old => old.key === place.key)]) for (const view of [near, far]) { sprites[i].push(one ? alone(one, view) : null); yield; } };
  if (!await slowly(painting(), wanted, 4)) return null;

  const { fontSize, fontFamily } = getComputedStyle(layer), css = getComputedStyle(document.documentElement), [glowing, inside] = ["--route-glow", "--replay-ink"].map(name => css.getPropertyValue(name).trim());
  const lights = document.createElement("canvas"), g = sized(lights, { w, h }), names = Object.assign(document.createElement("div"), { className: "city-names" });
  const isNew = place => place.visits.every(visit => visit.id === id), items = namesOn(all, far, { covered: [top, h - foot], last: id, isNew, loud: 20, face: fontFamily, scale: parseFloat(fontSize) / 16 });
  const marks = items.map(({ text, look, px, at: [px0, py0], dx, dy, comes }) => {
    const el = names.appendChild(Object.assign(document.createElement("span"), { textContent: text, className: look }));
    Object.assign(el.style, { fontSize: `${px / 16}em`, transform: `translate(${w / 2 + (px0 - far.x) / M + dx}px, ${h / 2 + (py0 - far.y) / M + dy}px)` });
    return { el, news: comes && !look.startsWith("is-place") };
  });
  layer.replaceChildren(...plates.map(({ canvas }) => canvas), lights, names);

  const [behind, front] = plates.map(({ canvas }) => canvas), ending = { total: steps.total, words: steps.words, at: null };
  /** Its picture `t` ms in. */
  ending.draw = (t, from) => {
    const up = easeOut(part(t, steps.route)), k = easeInOut(part(t, steps.camera)), start = from && { w, h, m: from.m, x: from.x - ox, y: from.y - oy };
    const view = start && t < DUR.large ? between(start, near, easeOut(t / DUR.large)) : between(near, far, k), cross = clamp((k - .1) / .7), beat = part(t, steps.pulse);
    ending.at = { x: view.x + ox, y: view.y + oy, m: view.m };
    for (const { canvas, view: own } of plates) canvas.style.transform = `translate(${(own.x - view.x) / view.m}px, ${(own.y - view.y) / view.m}px) scale(${own.m / view.m})`;
    front.style.opacity = up * (1 - clamp((k - .04) / .4)); behind.style.opacity = k > 0 ? 1 : 0;
    const spot = ([px, py]) => [w / 2 + (px - view.x) / view.m, h / 2 + (py - view.y) / view.m], coming = own.map((_, i) => { const [begins, ms] = steps.lights(i); return clamp((t - begins) / ms); });
    const glow = beat < .3 ? easeOut(beat / .3) : 1 - .62 * easeInOut((beat - .3) / .7); // warmer once, and a shade warmer afterwards: this is the walk that just came
    g.clearRect(0, 0, w, h);
    own.forEach((place, i) => {
      const on = easeOut(coming[i]), [px, py] = spot(place.at), [now, nowFar, old, oldFar] = sprites[i];
      const lay = (one, painted, alpha) => { if (!one || alpha <= 0) return; const half = one.half * painted.m / view.m; g.globalAlpha = Math.min(1, alpha); g.drawImage(one.canvas, px - half, py - half, half * 2, half * 2); };
      if (on < 1) { lay(old, near, up); lay(oldFar, far, cross); }
      lay(now, near, on * (1 - clamp((cross - .5) * 2))); lay(nowFar, far, on * clamp(cross * 2)); // the one from further off is there before the other goes, so nothing dims on the way
      if (glow > 0) { g.globalCompositeOperation = "lighter"; lay(nowFar, far, glow * .5); g.globalCompositeOperation = "source-over"; }
    });
    for (const { at, light: i } of stops) { // a stop is there until its light is, and goes to where that stands; one without a light goes with the line
      const p = i < 0 ? up : coming[i], [ax, ay] = spot(at), [bx, by] = i < 0 ? [ax, ay] : spot(own[i].at), way = easeInOut(clamp(p / .8));
      if (p >= 1) continue;
      g.globalAlpha = 1 - clamp((p - .35) / .65);
      for (const [color, r] of [[glowing, 8], [inside, 5]]) { g.fillStyle = color; g.beginPath(); g.arc(ax + (bx - ax) * way, ay + (by - ay) * way, r, 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
    for (const { el, news } of marks) el.style.opacity = news ? easeOut(beat) : clamp((k - .6) / .4);
  };
  /** Plays it from its first frame, or `still`, only its last picture. each(t): after every frame; onNamed: a new neighborhood's name is in. Returns how to stop. */
  ending.play = ({ from, still, each, onNamed }) => {
    const show = t => { ending.draw(t, from); each(t); };
    let frame = 0, begun = 0, told = false;
    if (still) { show(steps.total); layer.animate({ opacity: [0, 1] }, { duration: DUR.base }); onNamed(); return () => {}; }
    const tick = time => {
      begun ||= time;
      const t = Math.min(steps.total, time - begun);
      show(t);
      if (t >= steps.named && !told) { told = true; onNamed(); }
      if (t < steps.total) frame = requestAnimationFrame(tick);
    };
    show(0); frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  };
  return ending;
}
