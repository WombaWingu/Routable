// Boston and the towns round it out of public/city (scripts/city/build.py), in metres round the drawing's middle (x east, y south): the shore, parks and
// streets, and every roof of it and of ten towns, with its height. The middle of town comes as one file, all the rest by the square. All of that is the city's
// and the state's own. Only the trees are ours: set in the real parks by a rule, the same ones each time.

const LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_", VALUE = new Uint8Array(128);
[...LETTERS].forEach((letter, i) => { VALUE[letter.charCodeAt(0)] = i; });
/** The text the build writes, as lines of [x, y]; `each(letter, line)` where every line begins with a letter of its own. from: where the pen stands, in steps. */
export function readLines(text, step, { from: [x, y] = [0, 0], each } = {}) {
  const lines = [];
  let line = [], n = 0, shift = 0, dx = null, first = Boolean(each), head = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 33) { if (each) { each(head, line); first = true; } else lines.push(line); line = []; continue; }
    const value = VALUE[code];
    if (first) { head = value; first = false; continue; }
    n |= (value & 31) << shift; shift += 5;
    if (value > 31) continue;
    const way = n & 1 ? -(n + 1 >> 1) : n >> 1;
    n = shift = 0;
    if (dx === null) dx = way; else { x += dx; y += way; dx = null; line.push([x * step, y * step]); }
  }
  return lines;
}
/** A square of roofs: [{ h: its height, rings: [its outline, ...yards], x, y: its middle, r: how far it reaches, top, foot: its north and south end, area, luck }]. */
export function readRoofs(text, step, i, j, size) {
  const list = [];
  readLines(text, step, { from: [Math.round(i * size / step), Math.round(j * size / step)], each: (high, ring) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, turn = 0;
    ring.forEach(([x, y], k) => { const [a, b] = ring[(k + 1) % ring.length]; turn += x * b - a * y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
    if (turn < 0 === Boolean(high)) ring.reverse(); // outlines one way round, yards the other: then many of them are one shape, wherever they overlap
    if (!high) return void list.at(-1).rings.push(ring);
    list.push({ h: (high / 4) ** 2, rings: [ring], x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.hypot(x1 - x0, y1 - y0) / 2, top: y0, foot: y1, area: Math.abs(turn) / 2, luck: chance(x0 * 2, y0 * 2, 3) });
  } });
  return list;
}

const get = async name => { const response = await fetch(`/city/${name}.json`, { signal: AbortSignal.timeout?.(12_000) }); /* on a signal that hangs, what there is without it is better than waiting */ if (!response.ok) throw new Error(`city/${name}: ${response.status}`); return response.json(); };
let asked = null, town = null;
/** The town, for whoever draws it: there once loadTown has resolved. */
export const theTown = () => town;
/** The town, once its middle is here; a failed try is made again the next time. It fails too where there's no canvas. Whoever asks then shows the map there was before. */
export const loadTown = () => asked ??= (async () => {
  if (!canvas(4, 4)) throw new Error("This browser has no canvas.");
  return town = makeTown(await get("middle"));
})().catch(error => { asked = null; throw error; });

/** A canvas of that many pixels, by its 2D context. */
export const canvas = (width, height) => Object.assign(document.createElement("canvas"), { width: Math.ceil(width), height: Math.ceil(height) }).getContext("2d");

/** 0 to 1, the same for the same numbers. */
export function chance(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483629);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
/** Slow changes over the ground, 0 to 1: `size` metres from one hill to the next. */
export function drift(x, y, size, seed = 7) {
  const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v), s = t => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j);
  const top = chance(i, j, seed) * (1 - a) + chance(i + 1, j, seed) * a, low = chance(i, j + 1, seed) * (1 - a) + chance(i + 1, j + 1, seed) * a;
  return top * (1 - b) + low * b;
}
/** The same line with a point every 80 m or so. By the distance, never every sixth: a long straight shore has few points as it is, and lost its corners. */
export const sparse = line => { let last = line[0]; return line.filter((point, i) => { if (i && Math.hypot(point[0] - last[0], point[1] - last[1]) < 80) return false; last = point; return true; }); };

export const TILT = .34; // how much of a height is seen: the city lies a little to the north of us, never quite below
/** The sides of a house: { a, b: from, to, long, nx, ny: which way it faces }. */
export const sidesOf = house => house.sides ??= house.rings[0].map((a, i, ring) => { const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy) || 1; return { a, b, long, nx: dy / long, ny: -dx / long }; });

/** How finely the houses are drawn, by the metres to a pixel: whole blocks, every house, or every part of its roof. */
export const levelOf = m => m > 5 ? "blocks" : m > 2.6 ? "houses" : "roofs"; // at 5 a row house is a pixel wide

const KEEP = 90; // squares of roofs, about 1 MB each once they're drawn: enough for the largest view and the way there
function makeTown(first) {
  const boxed = line => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of line) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { line, x0, y0, x1, y1 }; };
  const meets = (box, x0, y0, x1, y1, more = 0) => box.x1 + more >= x0 && box.x0 - more <= x1 && box.y1 + more >= y0 && box.y0 - more <= y1;
  const town = {}, water = [], parks = [], squares = new Map(), there = {}, green = new Map(), ground = new Map(), shores = new Set(); // ground: a square's name -> true once it's here, or the asking for it
  let streets = [], last = null;
  for (const [level, { of }] of Object.entries({ ...first.roofs, ground: first.ground })) if (level !== "at") there[level] = new Set(of.split(" "));
  function add({ water: wet = "", parks: grass = "", streets: ways = {} }) {
    water.push(...readLines(wet, first.step).filter(ring => { const key = `${ring[0]},${ring[1]},${ring.length}`; return !shores.has(key) && shores.add(key); }).map(boxed)); // a pond is in every square it touches
    parks.push(...readLines(grass, first.step).map(boxed));
    streets = [...streets, ...Object.entries(ways).flatMap(([kind, text]) => readLines(text, first.step).map(line => ({ ...boxed(line), kind })))];
    last = null; green.clear();
  }
  add(first);

  /** The squares of a level a box touches, by their names. The state has nothing finer than whole houses: past the city line those stand in for the roofs. */
  function named(level, x0, y0, x1, y1) {
    const { size } = first.roofs[level], out = [];
    for (let j = Math.floor((y0 - 160) / size); j * size < y1 + 160; j++) for (let i = Math.floor((x0 - 160) / size); i * size < x1 + 160; i++) { const name = `${i},${j}`; if (there[level].has(name)) out.push(`${level}/${i}_${j}`); else if (level === "roofs" && there.houses.has(name)) out.push(`houses/${i}_${j}`); }
    return out;
  }
  /** The squares of ground a box touches past the middle, by their names. */
  const grounds = (x0, y0, x1, y1) => { const { size } = first.ground, out = []; for (let j = Math.floor(y0 / size); j * size < y1; j++) for (let i = Math.floor(x0 / size); i * size < x1; i++) if (there.ground.has(`${i},${j}`)) out.push(`ground/${i}_${j}`); return out; };
  /** Whether all there is to draw in a box has come. */
  town.has = (level, ...box) => grounds(...box).every(name => ground.get(name) === true) && named(level, ...box).every(name => squares.get(name)?.list);
  /** Fetches the shore, parks and streets of a box, as far as they aren't here. They're small, and stay. */
  town.ground = (...box) => Promise.all(grounds(...box).filter(name => ground.get(name) !== true).map(name => {
    if (!ground.has(name)) ground.set(name, get(`${first.ground.at}/${name}`).then(city => { add(city); ground.set(name, true); }, () => { ground.delete(name); }));
    return ground.get(name);
  }));
  /** Fetches what a box needs, finest as `level` says. Resolves when it has come or can't: what's missing is asked for again the next time. */
  town.reach = async (level, ...box) => {
    const names = named(level, ...box);
    for (const name of names) { const had = squares.get(name); if (had) { squares.delete(name); squares.set(name, had); } } // the ones looked at last are last
    const wanted = names.map(name => { if (!squares.has(name)) squares.set(name, { asked: get(`${first.roofs.at}/${name}`).then(({ roofs }) => { const [kind, at] = name.split("/"), [i, j] = at.split("_").map(Number); squares.set(name, { list: readRoofs(roofs, first.roofs[kind].step, i, j, first.roofs[kind].size) }); }, () => { squares.delete(name); }) }); return squares.get(name).asked; });
    await Promise.all([...wanted, town.ground(...box)]);
    for (const name of squares.keys()) { if (squares.size <= KEEP) break; if (!names.includes(name)) squares.delete(name); } // the phone still has the files
  };
  /** The squares of roofs that have come, from the north to the south: [{ list, drawn }], `drawn` for whoever draws them to keep shapes in. */
  town.squares = (level, ...box) => named(level, ...box).map(name => squares.get(name)).filter(square => square?.list);
  /** The houses in a box, the northern ones first: whatever stands further south stands in front. */
  town.houses = (level, x0, y0, x1, y1) => town.squares(level, x0, y0, x1, y1).flatMap(({ list }) => list.filter(house => house.x + house.r > x0 && house.x - house.r < x1 && house.foot > y0 && house.top - house.h * TILT < y1)).sort((a, b) => a.foot - b.foot);
  /** The house a spot is in, or the nearest within 18 m; null on a square or in a park. */
  town.houseAt = (level, [px, py], far = 18) => {
    let best = null;
    for (const house of town.houses(level, px - far - 12, py - far - 12, px + far + 12, py + far + 12)) {
      if (house.h < 3.4 && house.area < 60) continue;
      let inside = false, d = 1e9;
      for (const { a, b, long } of sidesOf(house)) { if (a[1] > py !== b[1] > py && px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; const t = Math.min(1, Math.max(0, ((px - a[0]) * (b[0] - a[0]) + (py - a[1]) * (b[1] - a[1])) / (long * long))); d = Math.min(d, Math.hypot(px - a[0] - (b[0] - a[0]) * t, py - a[1] - (b[1] - a[1]) * t)); }
      if (inside) d = 0;
      if (d < far || d === far && best && house.area > best.area) { far = d; best = house; }
    }
    return best;
  };

  /** The trees of the parks in a box, thick here and thin there: [{ x, y, r, luck }], a square at a time, each worked out once. */
  town.trees = function* (x0, y0, x1, y1) {
    const size = 500, apart = 11;
    for (let i = Math.floor(x0 / size); i * size < x1; i++) for (let j = Math.floor(y0 / size); j * size < y1; j++) {
      const key = `${i},${j}`;
      if (!green.has(key)) {
        const list = [], pen = canvas(1, 1), near = parks.filter(park => meets(park, i * size, j * size, (i + 1) * size, (j + 1) * size));
        const ground = new Path2D(); for (const { line } of near) { line.forEach(([x, y], n) => n ? ground.lineTo(x, y) : ground.moveTo(x, y)); ground.closePath(); }
        if (near.length) for (let u = Math.ceil(i * size / apart); u * apart < (i + 1) * size; u++) for (let v = Math.ceil(j * size / apart); v * apart < (j + 1) * size; v++) {
          const x = (u + chance(u, v, 1) * .8) * apart, y = (v + chance(u, v, 2) * .8) * apart, luck = chance(u, v, 3);
          if (drift(x, y, 85) > .4 + luck * .24 && pen.isPointInPath(ground, x, y)) list.push({ x, y, r: 2.8 + chance(v, u, 4) * 3.4, luck });
        }
        green.set(key, list);
      }
      if (green.get(key).length) yield green.get(key);
    }
  };

  /** The lines a box needs, as paths: { water, parks, streets: { H, M, L }, shore }. Stroking all of Boston for one corner of it is what's slow; the streets
   *  of a kind are several paths, so none of them holds anything up. shore: the same water, coarser, for what is only a haze along it: with every point it took ten times as long. */
  town.paths = (x0, y0, x1, y1) => {
    const key = [x0, y0, x1, y1].map(Math.round).join();
    if (last?.key === key) return last;
    const trace = (path, line, close) => { line.forEach(([x, y], n) => n ? path.lineTo(x, y) : path.moveTo(x, y)); if (close) path.closePath(); };
    const some = (list, coarse = false) => { const path = new Path2D(); for (const ring of list) if (meets(ring, x0, y0, x1, y1, 400)) trace(path, coarse ? sparse(ring.line) : ring.line, true); return path; };
    const here = streets.filter(street => meets(street, x0, y0, x1, y1, 30)), ways = Object.fromEntries(["H", "M", "L"].map(kind => [kind, [...parts(here.filter(street => street.kind === kind), 500)].map(some => { const path = new Path2D(); for (const { line } of some) trace(path, line); return path; })]));
    return last = { key, water: some(water), parks: some(parks), streets: ways, shore: some(water, true) };
  };
  return town;
}

/** A picture is painted in steps (generators). All of them at once: */
export const atOnce = steps => { while (!steps.next().done); };
/**
 * About `ms` at a time, so whatever is going on meanwhile never waits long. False as soon as nobody wants it any more. A browser only notes down what's drawn
 * on a canvas, and paints it when the task is over: so each step is a task of its own, and the next one's clock knows what it really cost on this phone.
 * behind: a film is playing: once after each of its frames, never twice. A step that yields true is a heavy one: Safari paints elsewhere, and its clock here knows nothing of it.
 */
export async function slowly(steps, wanted, ms, behind = false) {
  const { port1, port2 } = new MessageChannel(), task = () => new Promise(then => { port1.onmessage = then; port2.postMessage(0); }), frame = () => new Promise(then => requestAnimationFrame(() => setTimeout(then)));
  if (behind) await frame();
  for (let from = performance.now(), step; !(step = steps.next()).done;) {
    await task();
    if (!step.value && performance.now() - from < ms) continue;
    await (behind ? frame() : new Promise(then => setTimeout(then)));
    if (!wanted()) break;
    from = performance.now();
  }
  port1.close();
  return wanted();
}
/** A list in parts of `n`. */
function* parts(list, n) { for (let i = 0; i < list.length; i += n) yield list.slice(i, i + n); }
