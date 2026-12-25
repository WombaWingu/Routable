// Your Boston as a map: a camera over painted plates, and names. In Me it's a picture that stands still. In the full view (`live`) a finger, a
// wheel, keys and buttons all move the same camera: then the plate that's there travels, and where the camera comes to rest a new one is
// painted, a few ms at a time, and fades in. So nothing waits for a painting, and a finger can take hold at any moment.

import { clamp, EDGE, opening } from "../../lib/living-city.mjs";
import { drawer, DUR, EASE, reducedMotion } from "../motion";
import { run } from "../use-thread";
import { between, boxOf, cityOf, lights, namesOn, picture, sized } from "./orbital";
import { atOnce, levelOf, slowly } from "./town";

const CLOSE = .8, DOOR = .92, SPARE = .2; // in metres to a pixel: the closest it goes; a place that's picked, its doorway in the light. How much more than the frame is painted on each side
/**
 * root: an empty element that has a size. clear(): [top, foot, boxes], what else covers it, in its pixels. onPick({ key } of a place, { area }, or null for the bare map).
 * onRest({ away }): it has come to rest; how many lights are out of sight, said only where the map opened. While a place is being put on the map (`mark`), onPick({ here }) is Enter.
 */
export function makeAtlas(root, { town, live = false, clear = () => [0, 0], onPick, onRest }) {
  const plates = root.appendChild(Object.assign(document.createElement("div"), { className: "city-plates" })), names = root.appendChild(Object.assign(document.createElement("div"), { className: "city-names" }));
  let places = [], last = null, theme = "dark", fresh = null, view = null, home = null, front = null, draft = null, spare = null, picked = null, marks = [], turn = 0, later = 0, gliding = null, aim = null, start = null, rimmed = false, gone = false, mark = null, stands = [0, 0], guides = [];
  const views = new Map(), over = new AbortController(); // each plate that's up, and where it was painted; what ends its listening
  const size = () => ({ w: root.clientWidth, h: root.clientHeight }), opens = () => keep(opening(places, { ...size(), clear: clear(), last }));
  const farthest = () => { const { w, h } = size(); return Math.min((EDGE.x1 - EDGE.x0) / (w * .5), (EDGE.y1 - EDGE.y0) / (h * .7)); }; // all of the drawing, with the title and the buttons over it
  /** The map never leaves the drawing; and while a place is being put on it, it stops where the mark would. */
  const keep = next => { const { w, h } = size(), m = clamp(next.m, CLOSE, farthest()), rim = mark ? 1 : 600, low = mark ? (stands[1] - h / 2) * m : 0; return { ...next, w, h, m, x: clamp(next.x, EDGE.x0 + rim, EDGE.x1 - rim), y: clamp(next.y, EDGE.y0 + rim - low, EDGE.y1 - rim - low) }; };
  const sx = x => view.w / 2 + (x - view.x) / view.m, sy = y => view.h / 2 + (y - view.y) / view.m;
  /** The middle of what nothing lies over: where the mark stands while a place is being put on the map. It stays there (`stands`) when the words under it take a line more. */
  const midst = () => { const [top, foot] = clear(), { w, h } = size(); return [w / 2, (h + top - foot) / 2]; }, settleMark = () => { if (mark) { stands = midst(); mark.style.transform = `translate(${stands.map(at => `${at}px`).join()})`; } };
  const isNew = place => fresh && place.visits.every(visit => fresh.has(visit.id));

  /** What's painted and the names, moved to where the camera is. */
  function put() {
    for (const [canvas, from] of views) canvas.style.transform = `translate(${(from.x - view.x) / view.m}px, ${(from.y - view.y) / view.m}px) scale(${from.m / view.m})`;
    for (const { el, at, dx, dy } of marks) el.style.transform = `translate(${sx(at[0]) + dx}px, ${sy(at[1]) + dy}px)`;
  }
  /** Lays a canvas over the plates, where it was painted (`v`), and takes away what it covers once that can't be seen any more. */
  function lay(canvas, v, ms) {
    place(front = canvas, v); plates.append(canvas);
    const away = () => { while (canvas.previousSibling) { const old = canvas.previousSibling; old.remove(); views.delete(old); if (old === draft) draft = null; else spare = old; } };
    if (ms) canvas.animate({ opacity: [0, 1] }, { duration: ms, easing: "ease" }).finished.then(away, () => {}); else away();
  }
  const place = (canvas, v) => { Object.assign(canvas.style, { left: `${(view.w - v.w) / 2}px`, top: `${(view.h - v.h) / 2}px` }); views.set(canvas, v); put(); };
  const rim = (to, more) => ({ ...to, w: Math.round(to.w * (1 + more * 2)), h: Math.round(to.h * (1 + more * 2)) });
  /** Where nothing is painted yet, the city goes on round what there is: in a few strokes, under all the rest, and gone once that's painted. */
  async function rough(to, wanted) {
    const [x0, y0, x1, y1] = boxOf(to, -2 * to.m), [X0, Y0, X1, Y1] = front ? boxOf(views.get(front)) : [];
    if (X0 <= x0 && Y0 <= y0 && X1 >= x1 && Y1 >= y1) return;
    const canvas = document.createElement("canvas"), v = rim(to, live ? SPARE : 0);
    if (!await slowly(cityOf(sized(canvas, v, .5), v, town, theme, { rough: true }), wanted, live ? 7 : 24)) return;
    if (draft !== front) { draft?.remove(); views.delete(draft); }
    place(draft = canvas, v); plates.prepend(canvas); front ??= canvas;
    if (!marks.length) name();
  }
  /** Paints the city as it is from `to`, by default where the camera stands, or is going. `bare`: only what's in the frame, so it's there sooner; the rim follows when nothing else is going on. */
  async function paint({ to = aim ?? view, ms = DUR.quick, bare = !live } = {}) { // resolves to whether it's up
    const mine = ++turn, wanted = () => mine === turn && !gone, v = rim(to, bare ? 0 : SPARE);
    clearTimeout(later);
    if (!v.w || !v.h) return false;
    const reached = town.reach(levelOf(v.m), ...boxOf(v)).then(() => true); // without a signal the city stays without the houses that are missing, until the next time
    await Promise.race([town.ground(...boxOf(v)), new Promise(then => setTimeout(then, 250))]); // its streets and shore are small and soon here: then the first strokes have them
    if (wanted()) await rough(to, wanted);
    const whole = await Promise.race([reached, new Promise(then => setTimeout(then, 1500, false))]); // on a slow one the lights don't wait for the roofs: those come when they come
    if (!wanted()) return false;
    const canvas = spare ?? document.createElement("canvas"); spare = null;
    if (!await slowly(picture(sized(canvas, v), v, town, theme, places.filter(place => !isNew(place))), wanted, live ? 7 : 24)) { spare = canvas; return false; } // in Me nothing else is moving
    await gliding;
    if (!wanted()) { spare = canvas; return false; }
    lay(canvas, v, ms); rimmed = !bare; name();
    onRest?.({ away: atHome() ? home.away : 0 });
    if (!whole) reached.then(() => { if (wanted() && !fresh && town.has(levelOf(v.m), ...boxOf(v))) paint({ ms: DUR.base, bare }); }); // those that never come aren't asked for again and again
    else if (live && bare) later = setTimeout(() => paint({ ms: 0, bare: false }), 700);
    return true;
  }
  const same = (a, b) => ["x", "y", "m"].every(part => a[part] === b[part]), atHome = () => same(view, home);
  const settle = (ms = 90) => { clearTimeout(later); later = setTimeout(() => { if (!rimmed || !same(views.get(front), view)) paint(); }, ms); }; // after a mere tap it's all there

  /** The names there's room for from here (namesOn), or from where it's going. They're chosen as the map comes to rest, and only travel while it moves. */
  function name(fades = live && !reducedMotion(), to = view) {
    const { fontSize, fontFamily } = getComputedStyle(root), kept = new Map(marks.map(mark => [mark.key, mark])), [top, foot, boxes = []] = clear(), [x, y] = stands;
    marks = namesOn(places, to, { covered: [top, foot, mark ? [...boxes, [x - 26, y - 26, 52, 52]] : boxes], last, picked, isNew, guides, face: fontFamily, scale: parseFloat(fontSize) / 16 }).map(item => {
      const old = kept.get(item.key), el = old?.el ?? names.appendChild(Object.assign(document.createElement("span"), { textContent: item.text })); kept.delete(item.key);
      el.className = item.look; el.style.fontSize = `${item.px / 16}em`;
      if (!old && item.comes) comes(el); else if (!old && fades) el.animate({ opacity: [0, 1] }, { duration: DUR.base });
      return { ...item, el };
    });
    for (const { el } of kept.values()) el.remove();
    put();
  }
  /** What's new here since you last looked comes on once, after the rest has been seen. */
  const comes = el => el.animate({ opacity: [0, 1] }, reducedMotion() ? { duration: DUR.quick, easing: "ease" } : { duration: DUR.moment, delay: DUR.base, easing: EASE.out, fill: "backwards" }).finished.catch(() => {});

  /** Takes the camera somewhere, and paints what it will see there while it's on its way. With Less motion it's there at once. */
  function go(next, ms = DUR.large, bare = false) {
    halt();
    const from = view, to = keep(next);
    if (!ms || reducedMotion()) { view = to; put(); return paint({ ms: ms ? DUR.quick : 0, bare }); }
    let end; gliding = new Promise(then => { end = then; }); aim = to;
    const stop = run(ms, time => { view = time < 1 ? between(from, to, drawer(time)) : to; put(); if (time === 1) { gliding = aim = null; end(); } });
    gliding.stop = () => { stop(); end(); };
    return paint({ to, bare });
  }
  /** Whatever it was doing by itself is over: a finger is on it, or it goes somewhere else. */
  function halt() { gliding?.stop(); gliding = aim = null; turn++; clearTimeout(later); }
  const zoomed = (by, px, py, from = view) => { const m = clamp(from.m * by, CLOSE, farthest()); return { ...from, m, x: from.x + (px - from.w / 2) * (from.m - m), y: from.y + (py - from.h / 2) * (from.m - m) }; };

  const atlas = {
    /**
     * What's on it: { places, last: the latest finish's id, theme }. The camera stays where it is unless it has been nowhere yet, or `reframe`.
     * fresh: finishes whose lights come on once, as the last thing. from: the picture in Me that somebody touched: the full view begins as exactly
     * that, on the same spot of the screen, and sets off for where it opens. Resolves to whether all of it is up.
     */
    async show(now) {
      ({ places, last = null, theme = "dark", fresh = null } = now);
      home = opens();
      if (now.from) {
        const { plate, at, box } = now.from.still(), mine = root.getBoundingClientRect(), copy = document.createElement("canvas"), middle = (start, length) => start + length / 2;
        copy.width = plate.width; copy.height = plate.height; copy.getContext("2d").drawImage(plate, 0, 0); Object.assign(copy.style, { width: plate.style.width, height: plate.style.height });
        start = view = { ...at, ...size(), x: at.x + (middle(mine.left, mine.width) - middle(box.left, box.width)) * at.m, y: at.y + (middle(mine.top, mine.height) - middle(box.top, box.height)) * at.m };
        lay(copy, at, 0); name(false, home); // the names of where it's going, from the first frame on
        return go(home, DUR.large, true);
      }
      const first = !view;
      if (first || now.reframe) view = home;
      if (!await paint({ ms: first ? DUR.base : DUR.quick, bare: first || !live })) return false;
      if (!fresh) return true;
      const canvas = plates.appendChild(document.createElement("canvas")), g = sized(canvas, view);
      atOnce(lights(g, view, town, places.filter(isNew), { among: places }));
      await comes(canvas);
      fresh = null; await paint({ ms: 0 }); canvas.remove(); // and now they're lights like the others
      return !gone;
    },
    /** Its plate, where that was painted, and where it is on the screen. */
    still: () => ({ plate: front, at: views.get(front), box: root.getBoundingClientRect() }),
    zoom(by, ms) { go(zoomed(by, ...mark ? stands : midst()), ms); },
    recentre(ms = DUR.map) { home = opens(); go(home, ms); },
    /** Goes to some places, close enough to tell them apart, and as close as `least` allows: a neighborhood is seen as one. */
    frame(list, least = 1300 / size().w, ms = DUR.map) {
      const [xs, ys] = [0, 1].map(axis => list.map(place => place.at[axis])), [top, foot] = clear(), { w, h } = size(), tall = h - top - foot, mid = all => (Math.max(...all) + Math.min(...all)) / 2, wide = all => Math.max(...all) - Math.min(...all);
      const m = Math.max(least, wide(xs) / (w * .66), wide(ys) / (tall * .62));
      go({ x: mid(xs), y: mid(ys) - (top - foot) / 2 * m, m }, ms);
    },
    all: () => atlas.frame(places.filter(place => place.at)),
    /** Chooses the names again: something came to lie over the map, or went. */
    rename: () => { if (view) name(undefined, aim ?? view); },
    pick(key, ms) { picked = key; if (key) atlas.frame(places.filter(place => place.key === key), DOOR, ms); else if (view) name(); },
    /** Somebody puts a place on the map: a mark stands still, and the map moves under it. list: places to find the way by, [{ name, at, known: people go by it }]; null: it's over. */
    mark(list) { mark?.remove(); guides = list ?? []; mark = list && root.appendChild(Object.assign(document.createElement("span"), { className: "city-mark" })); settleMark(); if (!view) return; const at = aim ?? view, to = keep(at); if (same(at, to)) name(undefined, at); else go(to); },
    /** What's under the mark, in metres. */
    under() { const [x, y] = stands, at = aim ?? view; return [at.x + (x - at.w / 2) * at.m, at.y + (y - at.h / 2) * at.m]; },
    /** The way out of the full view: back to where the picture in Me has it, if it still stands where it opened. Says whether it does. */
    back(ms) { if (!start || !atHome()) return false; halt(); const from = view; run(ms, time => { view = between(from, start, drawer(time)); put(); }); return true; },
    leave() { gone = true; halt(); watch.disconnect(); over.abort(); for (const canvas of root.querySelectorAll("canvas")) canvas.width = 0; root.replaceChildren(); }, // a phone gives a canvas its memory back late, unless it's asked
  };

  const watch = new ResizeObserver(() => {
    const { w, h } = size();
    if (!home || !w || !h || w === view.w && h === view.h) return;
    const stood = atHome(); // turned, or with the browser's bars gone: whoever has moved about stays where they are
    halt(); settleMark(); home = opens(); view = stood ? home : keep(view); put();
    if (picked) atlas.pick(picked, 0); else paint({ ms: 0 });
  });
  watch.observe(root);
  if (live) hold();
  return atlas;

  /* ---------- a finger, two fingers, a wheel, keys ---------- */
  function hold() {
    const down = new Map(), on = (type, act) => root.addEventListener(type, act, { signal: over.signal, passive: false }); let grip = null, trail = [], tapped = 0;
    const spot = event => { const { left, top } = root.getBoundingClientRect(); return [event.clientX - left, event.clientY - top]; };
    const mean = () => { const all = [...down.values()]; return { mid: [0, 1].map(axis => all.reduce((sum, at) => sum + at[axis], 0) / all.length), wide: all.length > 1 ? Math.hypot(all[0][0] - all[1][0], all[0][1] - all[1][1]) : 0 }; };
    const take = () => { grip = { ...grip, from: view, ...mean() }; };
    on("pointerdown", event => {
      if (event.button || down.size > 1) return;
      if (event.pointerType === "touch") event.preventDefault(); // or the click made up from the touch takes the focus back from the page a tap has opened
      halt(); down.set(event.pointerId, spot(event)); root.setPointerCapture(event.pointerId);
      if (down.size === 1) { grip = { moved: false }; trail = [[event.timeStamp, ...spot(event)]]; }
      take();
    });
    on("pointermove", event => {
      if (!down.has(event.pointerId)) return;
      down.set(event.pointerId, spot(event));
      const { mid, wide } = mean();
      if (!grip.moved && down.size < 2 && Math.hypot(mid[0] - grip.mid[0], mid[1] - grip.mid[1]) < 5) return; // a finger is never quite still
      grip.moved = true; root.dataset.held = "";
      trail = [...trail, [event.timeStamp, ...mid]].filter(([time]) => event.timeStamp - time < 80);
      const under = wide && grip.wide ? zoomed(grip.wide / wide, ...grip.mid, grip.from) : grip.from;
      view = keep({ ...under, x: under.x - (mid[0] - grip.mid[0]) * under.m, y: under.y - (mid[1] - grip.mid[1]) * under.m }); put();
    });
    const up = event => {
      if (!down.delete(event.pointerId)) return;
      if (down.size) return take();
      delete root.dataset.held;
      if (!grip.moved) { settle(); if (event.type === "pointerup") tap(...spot(event)); return; }
      trail = trail.filter(([time]) => event.timeStamp - time < 80); // a finger that rested before it lifted leaves the map where it is
      const first = trail[0], end = trail.at(-1), time = first ? end[0] - first[0] : 0, [vx, vy] = [1, 2].map(axis => time ? (end[axis] - first[axis]) / time : 0);
      if (event.type === "pointerup" && Math.hypot(vx, vy) > .25 && !reducedMotion()) go({ ...view, x: view.x - vx * 170 * view.m, y: view.y - vy * 170 * view.m }, DUR.map); else settle();
    };
    on("pointerup", up); on("pointercancel", up);
    function tap(x, y) {
      const now = performance.now(), again = now - tapped < 320; tapped = again ? 0 : now;
      if (again) return go(zoomed(.5, x, y));
      if (mark) { const [mx, my] = stands; return void setTimeout(() => { if (tapped === now && !gone) go({ ...view, x: view.x + (x - mx) * view.m, y: view.y + (y - my) * view.m }); }, 330); } // whatever is touched comes under the mark
      const { left, top } = root.getBoundingClientRect(), under = (el, more) => { const box = el.getBoundingClientRect(), tall = Math.max(0, more - box.height / 2); return x > box.left - left - 6 && x < box.right - left + 6 && y > box.top - top - tall && y < box.bottom - top + tall; };
      const [near] = places.filter(place => place.at).map(place => ({ place, far: Math.hypot(sx(place.at[0]) - x, sy(place.at[1]) - y) })).sort((a, b) => a.far - b.far);
      const hit = more => marks.find(({ el, place, text }) => (place || places.some(one => one.at && one.area === text)) && under(el, more)), named = hit(0) ?? (near?.far < 30 ? null : hit(22)); // a name under the finger comes before a light beside it; a light before a name that's only near. Either is 44 px high
      if (named && (named.place || !(near.far < 8))) return onPick?.(named.place ? { key: named.place } : { area: named.text }); // right on a light that a neighborhood's name stands over, it's the light
      if (near?.far < 30) return onPick?.({ key: near.place.key });
      onPick?.(null);
      setTimeout(() => { if (tapped === now && !gone) go({ ...view, x: view.x + (x - view.w / 2) * view.m, y: view.y + (y - view.h / 2) * view.m }); }, 330); // the bare map comes to the middle: moving it without a drag
    }
    on("wheel", event => {
      event.preventDefault(); halt();
      view = keep(zoomed(Math.exp(clamp(event.deltaY, -120, 120) * (event.ctrlKey ? .01 : .003)), ...spot(event))); put(); settle(140);
    });
    on("keydown", event => { // at once: nobody waits for a glide with a key held down
      const step = 70 * view.m, way = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      if (way) { halt(); view = keep({ ...view, x: view.x + way[0], y: view.y + way[1] }); put(); settle(); }
      else if (event.key === "Enter" && mark) onPick?.({ here: true }); else if (event.key === "+" || event.key === "=") atlas.zoom(.55, 0); else if (event.key === "-") atlas.zoom(1.8, 0); else if (event.key === "0") atlas.recentre(0); else return;
      event.preventDefault();
    });
  }
}
