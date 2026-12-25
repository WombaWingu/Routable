// Boston out of public/city (scripts/city/build.py): its shore, parks and streets in metres round the drawing's middle (x east, y south), and
// the houses and trees on them. The shore, the parks and the streets are the city's. The houses and trees are ours: set along the real streets
// by a rule, the same ones each time, and nobody's actual house. Past the city line, where we have no streets, there are only specks.

const LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_", VALUE = new Uint8Array(128);
[...LETTERS].forEach((letter, i) => { VALUE[letter.charCodeAt(0)] = i; });
/** The text the build writes, as lines of [x, y]. */
export function readLines(text, step) {
  const lines = [];
  let line = [], x = 0, y = 0, n = 0, shift = 0, dx = null;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 33) { lines.push(line); line = []; continue; }
    const value = VALUE[code];
    n |= (value & 31) << shift; shift += 5;
    if (value > 31) continue;
    const way = n & 1 ? -(n + 1 >> 1) : n >> 1;
    n = shift = 0;
    if (dx === null) dx = way; else { x += dx; y += way; dx = null; line.push([x * step, y * step]); }
  }
  return lines;
}

const get = async name => { const response = await fetch(`/city/${name}.json`); if (!response.ok) throw new Error(`city/${name}: ${response.status}`); return response.json(); };
let asked = null, town = null;
/** The town, for whoever draws it: there once loadTown has resolved. */
export const theTown = () => town;
/**
 * The town, once its middle is here; a failed try is made again the next time. It fails too where a canvas doesn't give back what was drawn on it
 * (none at all, or a browser that scrambles it against tracking): the houses are placed by reading one. Whoever asks then shows the map there was before.
 */
export const loadTown = () => asked ??= (async () => {
  const pen = canvas(4, 4, { willReadFrequently: true });
  pen.fillStyle = "#c80a50"; pen.fillRect(0, 0, 4, 4);
  if ([...pen.getImageData(1, 1, 2, 2).data].some((value, i) => Math.abs(value - [200, 10, 80, 255][i % 4]) > 6)) throw new Error("This browser’s canvas can’t be read.");
  return town = makeTown(await get("middle"));
})().catch(error => { asked = null; throw error; });

/** A canvas of that many pixels, by its 2D context. */
export const canvas = (width, height, how) => Object.assign(document.createElement("canvas"), { width: Math.ceil(width), height: Math.ceil(height) }).getContext("2d", how);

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

/** Half the width of a street, in metres. */
export const HALF = { H: 13, M: 8, L: 5.5, S: 2.5 };
// How the houses of a neighborhood stand (STYLE in the build): width along the street, depth, the gap between two, how far back, height.
const STANDS = {
  b: { w: [7, 8.6], d: [16, 21], gap: [0, 0], back: 4 },      // Back Bay's long rows
  h: { w: [6, 7.6], d: [11, 15], gap: [0, 0], back: 1 },      // Beacon Hill, Bay Village
  n: { w: [6, 9], d: [11, 16], gap: [0, 0], back: .5 },       // the North End
  s: { w: [6, 7], d: [12, 15], gap: [0, 0], back: 3 },        // the South End's bow fronts
  c: { w: [6.5, 9], d: [10, 14], gap: [0, 1.6], back: 1.5 },  // Charlestown, South and East Boston
  d: { w: [15, 32], d: [17, 30], gap: [0, 2], back: 1 },      // downtown
  w: { w: [26, 44], d: [24, 38], gap: [4, 10], back: 4 },     // the Seaport
  f: { w: [13, 23], d: [14, 20], gap: [2, 5], back: 4 },      // Fenway, Longwood
  t: { w: [8, 10], d: [12, 16], gap: [3.5, 6], back: 5 },     // triple-deckers, each on its own
};
/** The same line with a point every 80 m or so. By the distance, never every sixth: a long straight shore has few points as it is, and lost its corners. */
export const sparse = line => { let last = line[0]; return line.filter((point, i) => { if (i && Math.hypot(point[0] - last[0], point[1] - last[1]) < 80) return false; last = point; return true; }); };
const RIM = 48, SIDE = 192; // the ground round a square, in cells: of 3 m close by, of 6 m further off
const RANK = { M: 0, H: 1, L: 2, S: 3 }; // a corner house looks onto the bigger street

function makeTown(first) {
  const boxed = line => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of line) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { line, x0, y0, x1, y1 }; };
  const meets = (box, x0, y0, x1, y1, more = 0) => box.x1 + more >= x0 && box.x0 - more <= x1 && box.y1 + more >= y0 && box.y0 - more <= y1;
  const town = {}, tiles = new Map(), land = [], water = [], parks = [];
  let streets = [], ground = null, last = null, rest = null, whole = false;
  function add(city) {
    for (const [ring, text] of [[land, city.land], [water, city.water ?? ""], [parks, city.parks]]) ring.push(...readLines(text, city.step).map(boxed));
    streets = [...streets, ...Object.entries(city.streets).flatMap(([key, text]) => readLines(text, city.step).map(line => ({ ...boxed(line), style: key[0], kind: key[1] })))].sort((a, b) => RANK[a.kind] - RANK[b.kind]);
    tiles.clear(); last = null; // a square at the edge of the middle was missing what lies past it
  }
  add(first);
  /** Whether what has come is all there is to draw in a box. */
  town.covers = (x0, y0, x1, y1) => whole || x0 >= first.box[0] && y0 >= first.box[1] && x1 <= first.box[2] && y1 <= first.box[3];
  /** Fetches the rest of the city, for a box that goes past the middle. A failed try is made again the next time. */
  town.reach = async (...box) => { if (!town.covers(...box)) await (rest ??= get("outer").then(city => { add(city); whole = true; }).catch(error => { rest = null; throw error; })); };

  /** One square of the town, worked out when it's first asked for: { houses, trees, glints (spots on the water), specks (past the city line) }.
   *  `grow`: how much wider the houses are than houses, for a drawing where they stand for a row. In steps: a busy street takes a moment. */
  function* raise(i, j, grow) {
    const key = `${i},${j},${grow}`, FINE = grow < 4 ? 3 : 6, TILE = SIDE * FINE - RIM * 2;
    if (tiles.has(key)) return;
    const ox = i * TILE - RIM, oy = j * TILE - RIM, end = SIDE * FINE, g = ground ??= canvas(SIDE, SIDE, { willReadFrequently: true });
    const near = rings => rings.filter(ring => meets(ring, ox, oy, ox + end, oy + end)), through = line => line.forEach(([x, y], n) => n ? g.lineTo(x, y) : g.moveTo(x, y));
    const fill = (rings, color, rule) => { g.fillStyle = color; g.beginPath(); for (const { line } of rings) { through(line); g.closePath(); } g.fill(rule); };
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.fillStyle = "#000"; g.fillRect(0, 0, SIDE, SIDE);
    g.setTransform(1 / FINE, 0, 0, 1 / FINE, -ox / FINE, -oy / FINE); g.globalCompositeOperation = "lighter"; g.lineCap = g.lineJoin = "round";
    fill(near(land), "#000028", "evenodd"); fill(near(water), "#f00", "evenodd"); fill(near(parks), "#0f0", "nonzero");
    const ways = near(streets);
    g.strokeStyle = "#00f";
    for (const { line, kind } of ways) { g.lineWidth = HALF[kind] * 2; g.beginPath(); through(line); g.stroke(); }
    const { data } = g.getImageData(0, 0, SIDE, SIDE), taken = new Uint8Array(SIDE * SIDE); // red: water; green: a park; blue: a street, and a little of it is the city's land
    yield;
    const cell = (x, y) => { const u = (x - ox) / FINE | 0, v = (y - oy) / FINE | 0; return x < ox || y < oy || u >= SIDE || v >= SIDE ? -1 : v * SIDE + u; };
    const free = (x, y) => { const at = cell(x, y); return at >= 0 && !taken[at] && data[at * 4] < 110 && data[at * 4 + 1] < 110 && data[at * 4 + 2] < 110; };
    const houses = [], trees = [], glints = [], specks = [], mine = (x, y) => x >= i * TILE && x < (i + 1) * TILE && y >= j * TILE && y < (j + 1) * TILE, pick = ([low, high], luck) => low + (high - low) * luck;
    let done = 0;
    for (const { line, style, kind } of ways) {
      if (kind === "H" || kind === "S") continue;
      if (++done % 12 === 0) yield;
      const stand = STANDS[style];
      for (let n = 1; n < line.length; n++) {
        const [ax, ay] = line[n - 1], [bx, by] = line[n], long = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / long, uy = (by - ay) / long;
        for (const side of [1, -1]) for (let t = 3, k = 0; t < long - 3; k++) {
          const luck = chance(ax * 7 + k, ay * 5 + side, bx + by), w = pick(stand.w, luck) * (stand.w[0] > 12 ? Math.sqrt(grow) : grow), d = pick(stand.d, chance(ax + k * 3, by, side + 5)) * (grow > 1 ? 1.15 : 1), at = t + w / 2, off = side * (HALF[kind] + stand.back + d / 2);
          t += w + pick(stand.gap, chance(k, ax, by + side));
          const x = ax + ux * at - uy * off, y = ay + uy * at + ux * off;
          if (at + w / 2 > long + 2 || cell(x, y) < 0) continue;
          const px = ux * w * .4, py = uy * w * .4, qx = uy * d * .4, qy = ux * d * .4; // its middle, its corners, and front and back
          if (!(free(x, y) && free(x + px - qx, y + py + qy) && free(x - px - qx, y - py + qy) && free(x + px + qx, y + py - qy) && free(x - px + qx, y - py - qy) && free(x - qx, y + qy) && free(x + qx, y - qy))) continue;
          for (let p = -.5; p <= .5; p += FINE / w / 1.5) for (let q = -.5; q <= .5; q += FINE / d / 1.5) { const c = cell(x + ux * w * p - uy * d * q, y + uy * w * p + ux * d * q); if (c >= 0) taken[c] = 1; }
          if (mine(x, y)) houses.push({ x, y, ux, uy, w, d, luck: chance(k + ax, side + by, ay) });
        }
      }
    }
    yield;
    const apart = grow < 4 ? 13 : 34;
    for (let u = Math.floor(i * TILE / apart); u * apart < (i + 1) * TILE; u++) for (let v = Math.floor(j * TILE / apart); v * apart < (j + 1) * TILE; v++) {
      const x = (u + .15 + chance(u, v, 1) * .7) * apart, y = (v + .15 + chance(u, v, 2) * .7) * apart, at = cell(x, y), luck = chance(u, v, 3), [red, green, blue] = [0, 1, 2].map(n => data[at * 4 + n]);
      if (!mine(x, y) || at < 0 || red > 40 && red <= 200) continue;
      if (red > 200) glints.push({ x, y, luck });
      else if (blue < 30) { if (luck < (grow < 4 ? .13 : .34) * (.35 + 1.3 * drift(x, y, 620))) specks.push({ x, y, luck: chance(u, v, 5) }); }
      else if (blue <= 60 && !taken[at] && (green > 200 ? drift(x, y, 90) > .36 + luck * .22 : luck < (grow < 4 ? .1 : .04))) trees.push({ x, y, r: (3 + chance(v, u, 4) * 3.4) * (grow < 4 ? 1 : 2.4), luck });
    }
    tiles.set(key, { houses, trees, glints, specks });
  }
  /** Works out every square a box touches. */
  town.raise = function* (x0, y0, x1, y1, grow) { for (const [i, j] of squares(x0, y0, x1, y1, grow)) { yield* raise(i, j, grow); yield; } };
  const squares = (x0, y0, x1, y1, grow) => { const TILE = SIDE * (grow < 4 ? 3 : 6) - RIM * 2, list = []; for (let i = Math.floor(x0 / TILE); i * TILE <= x1; i++) for (let j = Math.floor(y0 / TILE); j * TILE <= y1; j++) list.push([i, j]); return list; };
  /** Everything that stands in a box, or nearly. */
  town.standing = (x0, y0, x1, y1, grow) => {
    const out = { houses: [], trees: [], glints: [], specks: [] };
    for (const [i, j] of squares(x0, y0, x1, y1, grow)) { atOnce(raise(i, j, grow)); const tile = tiles.get(`${i},${j},${grow}`); for (const kind in out) for (const one of tile[kind]) out[kind].push(one); }
    return out;
  };
  /** The lines a box needs, as paths: { land, water, parks, streets: { H, M, L, S }, soft: { land, water } }. Stroking all of Boston for one corner of it is
   *  what's slow; the streets of a kind are several paths, so none of them holds anything up. soft: the same shores, coarser, for the two layers that are only a haze: with every point they took ten times as long. */
  town.paths = (x0, y0, x1, y1) => {
    const key = [x0, y0, x1, y1].map(Math.round).join();
    if (last?.key === key) return last;
    const trace = (path, line, close) => { line.forEach(([x, y], n) => n ? path.lineTo(x, y) : path.moveTo(x, y)); if (close) path.closePath(); };
    const some = (list, more = 400, coarse = false) => { const path = new Path2D(); for (const ring of list) if (meets(ring, x0, y0, x1, y1, more)) trace(path, coarse ? sparse(ring.line) : ring.line, true); return path; };
    const here = streets.filter(street => meets(street, x0, y0, x1, y1, 30)), ways = Object.fromEntries(Object.keys(HALF).map(kind => [kind, [...parts(here.filter(street => street.kind === kind), 500)].map(some => { const path = new Path2D(); for (const { line } of some) trace(path, line); return path; })]));
    return last = { key, land: some(land), water: some(water), parks: some(parks), streets: ways, soft: { land: some(land, 4000, true), water: some(water, 400, true) } }; // the land's haze carries far (`beyond` in orbital.js)
  };
  return town;
}

/** A picture is painted in steps (generators). All of them at once: */
export const atOnce = steps => { while (!steps.next().done); };
/**
 * About `ms` at a time, so whatever is going on meanwhile never waits long. False as soon as nobody wants it any more. A browser only notes down what's drawn
 * on a canvas, and paints it when the task is over: so each step is a task of its own, and the next one's clock knows what it really cost on this phone.
 * behind: a film is playing: once after each of its frames, never twice.
 */
export async function slowly(steps, wanted, ms, behind = false) {
  const { port1, port2 } = new MessageChannel(), task = () => new Promise(then => { port1.onmessage = then; port2.postMessage(0); }), frame = () => new Promise(then => requestAnimationFrame(() => setTimeout(then)));
  if (behind) await frame();
  for (let from = performance.now(); !steps.next().done;) {
    await task();
    if (performance.now() - from < ms) continue;
    await (behind ? frame() : new Promise(then => setTimeout(then)));
    if (!wanted()) break;
    from = performance.now();
  }
  port1.close();
  return wanted();
}
/** A list in parts of `n`. */
export function* parts(list, n) { for (let i = 0; i < list.length; i += n) yield list.slice(i, i + n); }
