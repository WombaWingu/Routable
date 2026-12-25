// How your Boston looks: the city from a plane coming home, under the moon, by day and by night alike, out of its own roofs. A visit is a light in
// the house where you were. It falls on the street at its door, on the walls and the edges that face it, on leaves and on water; from further off a
// quarter you know is a grain of warm houses. There's never anything between two places: the way you went isn't known (docs/architecture/living-city.md).

import { clamp, NAMES } from "../../lib/living-city.mjs";
import { atOnce, canvas, chance, drift, levelOf, sidesOf, TILT } from "./town.js";

const hex = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)), mix = (a, b, k) => { const to = hex(b); return `#${hex(a).map((v, i) => Math.round(v + (to[i] - v) * k).toString(16).padStart(2, "0")).join("")}`; };
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// One ladder, darkest first: the water, the streets, the ground, then roofs and at last the towers. The houses step back; only what somebody has lived is warm.
const SKIES = {
  dark: { water: "#03090E", deep: "#0A1E28", street: "#070D11", ground: "#0C171E", park: "#0B1A1B", trees: ["#0E2221", "#152D2A"], wall: "#0A1318", roofs: ["#141F27", "#1C2B35"], tower: "#2F434E", shade: "#01060A", moon: "#A9C6CE", shore: "#8FB0B9", haze: "#5E7F8B", end: "#050B10" },
  light: { water: "#06131C", deep: "#112C3A", street: "#0C151A", ground: "#13222B", park: "#122729", trees: ["#16302F", "#1F3E3A"], wall: "#101C23", roofs: ["#1B2A33", "#253844"], tower: "#3A515D", shade: "#030A0F", moon: "#A9C6CE", shore: "#8FB0B9", haze: "#6E909C", end: "#0B161D" }, // for the light theme it's an hour earlier: still night
};
// The colour of a light: the time of day its walk ended, pale in the morning and deep at night. The light itself, what it falls on, and where it ends.
const HOUR = { morning: ["#FFF6E2", "#F8DA9C", "#B9793C"], afternoon: ["#FFEFC9", "#F5C06A", "#B06A2B"], evening: ["#FFE3B0", "#F0A046", "#A2581F"], night: ["#FFD3A0", "#E08036", "#8F431B"], unknown: ["#F6F3E9", "#CFC7B4", "#857A66"] }; // unknown: you added it by hand, and nobody asked for the hour
const hourOf = visits => HOUR[visits.findLast(visit => visit.part)?.part ?? "unknown"], powerOf = visits => visits.every(visit => visit.byHand) ? .6 : 1;
const MOON = [.62, .46]; // where a shadow falls: the moon stands in the northwest
const REACH = 190; // metres: as far as a light carries, seen from close by
/** …and in the air, or from high up: a few houses round it, and only from very high more of them, where that few would be a dot. A quarter gets warm by many places, never by one. */
export const reachOf = m => clamp(16 * m - 80, 110, 310);

/** A view is { x, y, m, w, h }: the metres in its middle, metres to a pixel, and its size in pixels. */
export const boxOf = (view, more = 0) => [view.x - view.w / 2 * view.m - more, view.y - view.h / 2 * view.m - more, view.x + view.w / 2 * view.m + more, view.y + view.h / 2 * view.m + more];
const toWorld = (g, view) => { g.scale(1 / view.m, 1 / view.m); g.translate(view.w / 2 * view.m - view.x, view.h / 2 * view.m - view.y); };

/** Between two views: the ground glides evenly while the height changes by its own scale, as in the replay (lib/replay.mjs). */
export const between = (a, b, k) => ({ ...a, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, m: a.m * (b.m / a.m) ** k });
/** Sizes a canvas for a view, sharp (`most` of its own pixels to one of the view's) but never more than an iPhone lets one canvas hold; its context draws in the view's own pixels. */
export function sized(canvas, { w, h }, most = 2) {
  const s = Math.min(most, devicePixelRatio || 1, Math.sqrt(12e6 / (w * h))), g = canvas.getContext("2d");
  canvas.width = Math.round(w * s); canvas.height = Math.round(h * s); Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` });
  g.scale(s, s);
  return g;
}

// ---------- the city ----------
const TONES = 6, LOW = 17; // metres: from here up a house stands by itself, in front of what's north of it
const ring = (path, points, dx = 0, dy = 0) => { points.forEach(([x, y], i) => i ? path.lineTo(x + dx, y + dy) : path.moveTo(x + dx, y + dy)); path.closePath(); };
const roofOf = (path, house) => { for (const points of house.rings) ring(path, points, 0, -house.h * TILT); };
/** The walls we see: those that look south. */
const wallsOf = (path, house) => { const lift = house.h * TILT; for (const { a, b, ny } of sidesOf(house)) if (ny > .02) { path.moveTo(a[0], a[1]); path.lineTo(b[0], b[1]); path.lineTo(b[0], b[1] - lift); path.lineTo(a[0], a[1] - lift); path.closePath(); } };
/** The edges of its roof that the moon is on. */
const rimOf = (path, house) => { const lift = house.h * TILT; for (const { a, b, nx, ny, long } of sidesOf(house)) if (long > 2 && nx * MOON[0] + ny * MOON[1] < -.3) { path.moveTo(a[0], a[1] - lift); path.lineTo(b[0], b[1] - lift); } };
const shadowOf = (path, house, fine) => {
  const dx = house.h * MOON[0] * .55, dy = house.h * MOON[1] * .55;
  ring(path, house.rings[0], dx, dy);
  if (house.h > (fine ? 8 : LOW)) for (const { a, b, nx, ny } of sidesOf(house)) if (nx * dx + ny * dy > 0) { path.moveTo(b[0], b[1]); path.lineTo(a[0], a[1]); path.lineTo(a[0] + dx, a[1] + dy); path.lineTo(b[0] + dx, b[1] + dy); path.closePath(); } // of a low house seen from further off it's less than a pixel
};
/** The shapes of one square of houses, made once and kept with it: the low ones together, by their tone, and each high one by itself. A few at a time: whoever is stopped half-way goes on from there. */
function* shapesOf(square, fine) {
  const drawn = square.drawn ??= { made: 0, shade: new Path2D(), walls: new Path2D(), roofs: Array.from({ length: TONES }, () => new Path2D()), rims: new Path2D(), high: [] };
  while (drawn.made < square.list.length) {
    const house = square.list[drawn.made++];
    shadowOf(drawn.shade, house, fine);
    if (house.h >= LOW) { const one = { house, walls: new Path2D(), roof: new Path2D(), rim: new Path2D() }; wallsOf(one.walls, house); roofOf(one.roof, house); rimOf(one.rim, house); drawn.high.push(one); }
    else { wallsOf(drawn.walls, house); rimOf(drawn.rims, house); roofOf(drawn.roofs[Math.min(TONES - 1, Math.floor(clamp(house.luck * .75 + smooth(3, 22, house.h) * .5) * TONES))], house); }
    if (drawn.made % 60 === 0) yield;
  }
  return drawn;
}
/** What a field of numbers looks like over a view, coarse and soft: tint(x, y) -> [how much, 0 to 1, of the colour]. For slow changes of tone, haze and the end of the city. */
function wash(g, view, color, part, tint) {
  const pen = canvas(view.w / part + 2, view.h / part + 2), { width, height } = pen.canvas, picture = pen.createImageData(width, height), [x0, y0] = boxOf(view), [red, green, blue] = hex(color), size = part * view.m;
  for (let j = 0, at = 0; j < height; j++) for (let i = 0; i < width; i++, at += 4) { picture.data[at] = red; picture.data[at + 1] = green; picture.data[at + 2] = blue; picture.data[at + 3] = 255 * tint(x0 + i * size, y0 + j * size); }
  pen.putImageData(picture, 0, 0); g.drawImage(pen.canvas, x0, y0, width * size, height * size);
}
const KNOWN = [[-3500, -3200, 4600, 3600], [2600, -5200, 5600, 4200], [-600, 5200, 7600, 7200], [-11800, 1500, 4200, 5200]]; // where we have the roofs, as boxes: a middle and half a size

/**
 * The city with nobody's walks on it, a step at a time (`slowly` in town.js). rough: in a few strokes, for the blink before the rest of it is painted: its
 * ground, water, parks and streets, on a canvas a sixteenth the size. places: where lights will be. The moon keeps off the water there: it would read as one.
 */
export function* cityOf(g, view, town, theme, { rough = false, places = [] } = {}) {
  const c = SKIES[theme], { m } = view, box = boxOf(view), lines = town.paths(...box);
  yield;
  g.save(); toWorld(g, view); g.lineJoin = g.lineCap = "round";
  g.fillStyle = c.ground; g.fillRect(box[0], box[1], view.w * m, view.h * m);
  if (!rough) { const lie = (x, y) => .6 * drift(x, y, 2600, 3) + .4 * drift(x, y, 900, 5); wash(g, view, c.moon, 10, (x, y) => Math.max(0, lie(x, y) - .5) * .09); yield; wash(g, view, c.shade, 10, (x, y) => Math.max(0, .5 - lie(x, y)) * .4); yield; } // no two quarters are the same dark
  g.fillStyle = c.park; g.fill(lines.parks); yield;
  if (!rough && m < 9) for (const some of town.trees(...box)) { for (const [i, color] of c.trees.entries()) { g.fillStyle = color; g.beginPath(); for (const { x, y, r } of some) { const R = i ? r * .56 : r, X = x - (i ? r * .22 : 0), Y = y - (i ? r * .26 : 0); g.moveTo(X + R, Y); g.arc(X, Y, R, 0, 7); } g.fill(); } yield; }
  g.strokeStyle = c.street; g.globalAlpha = .75; // the streets are the dark between the houses. None is ever lit from end to end
  for (const [kind, wide, least] of [["L", 8, .5], ["M", 15, .9], ["H", 20, 1.1]]) { if (kind === "L" && m > 14) continue; g.lineWidth = Math.max(wide, least * m); for (const some of lines.streets[kind]) { g.stroke(some); yield; } }
  g.globalAlpha = 1; g.fillStyle = c.water; g.fill(lines.water, "evenodd"); yield;
  if (!rough) {
    g.save(); g.clip(lines.water, "evenodd");
    shallows(g, view, lines.shore, c.deep); yield;
    if (m < 8) { glitter(g, view, c.moon, places); yield; }
    g.strokeStyle = c.roofs[0]; g.lineWidth = Math.max(22, 2.2 * m); for (const some of [...lines.streets.H, ...lines.streets.M]) { g.stroke(some); yield; } // the bridges
    g.restore();
  }
  g.strokeStyle = c.shore; g.globalAlpha = .6; g.lineWidth = Math.max(1, .75 * m); g.stroke(lines.water); g.globalAlpha = 1; yield;
  if (!rough) { yield* stand(g, view, town.squares(levelOf(m), ...boxOf(view, 60)), c); yield* air(g, view, c); }
  g.restore();
}
/** The houses, the low ones first and then the higher ones by themselves, from the north to the south. */
function* stand(g, view, squares, c) {
  const { m } = view, all = [], [x0, y0, x1, y1] = boxOf(view, 60), fine = levelOf(m) === "roofs";
  for (const square of squares) { all.push(yield* shapesOf(square, fine)); yield; }
  g.fillStyle = c.shade; g.globalAlpha = .5; for (const { shade } of all) { g.fill(shade); yield; } g.globalAlpha = 1;
  if (m < 9) { g.fillStyle = c.wall; for (const { walls } of all) { g.fill(walls); yield; } }
  const lit = smooth(4, 11, m) * .16; // from high up there's more dark between them: a little more of the moon
  for (let i = 0; i < TONES; i++) { g.fillStyle = mix(mix(c.roofs[0], c.roofs[1], i / (TONES - 1)), c.haze, lit); for (const { roofs } of all) g.fill(roofs[i]); yield; }
  g.strokeStyle = c.moon; g.lineWidth = Math.max(.35, .5 * m);
  if (m < 6) { g.globalAlpha = m < 2.4 ? .22 : .16; for (const { rims } of all) { g.stroke(rims); yield; } g.globalAlpha = 1; }
  let done = 0;
  for (const { house, walls, roof, rim } of all.flatMap(({ high }) => high).sort((a, b) => a.house.foot - b.house.foot)) {
    if (house.x + house.r < x0 || house.x - house.r > x1 || house.foot < y0 || house.top - house.h * TILT > y1) continue;
    g.fillStyle = mix(c.wall, c.tower, smooth(20, 160, house.h) * .3); g.fill(walls);
    g.fillStyle = mix(mix(mix(c.roofs[0], c.roofs[1], clamp(house.luck * .75 + .5)), c.tower, smooth(16, 130, house.h)), c.haze, lit); g.fill(roof); // the higher, the nearer to the moon
    if (house.h > 26 || m < 4.2) { g.globalAlpha = .24; g.stroke(rim); g.globalAlpha = 1; }
    if (++done % 60 === 0) yield;
  }
}
/** Where the houses we know end, the land goes dark, slowly. */
function* air(g, view, c) {
  const [x0, y0, x1, y1] = boxOf(view);
  if (KNOWN.some(([x, y, a, b]) => x0 > x - a && x1 < x + a && y0 > y - b && y1 < y + b)) return;
  wash(g, view, c.end, 12, (x, y) => .92 * smooth(0, 2600, Math.min(...KNOWN.map(([mx, my, a, b]) => Math.hypot(Math.max(0, Math.abs(x - mx) - a), Math.max(0, Math.abs(y - my) - b)))) + 500 * (drift(x, y, 1700, 41) - .5))); yield;
}
/** The water is a little lighter towards the shore. Drawn a sixth of the size and stretched: wide soft lines cost nothing there. */
function shallows(g, view, shore, color) {
  const part = 6, pen = canvas(view.w / part, view.h / part), [x0, y0] = boxOf(view);
  pen.scale(1 / part, 1 / part); toWorld(pen, view); pen.lineJoin = "round"; pen.strokeStyle = color; pen.globalAlpha = .075;
  for (let i = 0; i < 10; i++) { pen.lineWidth = 900 * (1 - i / 10) ** 2 + 16; pen.stroke(shore); }
  g.drawImage(pen.canvas, x0, y0, pen.canvas.width * part * view.m, pen.canvas.height * part * view.m);
}
/** The moon on the harbor: short strokes on the water, close together in the middle of its path. */
function glitter(g, view, color, places) {
  const [x0, y0, x1, y1] = boxOf(view), size = Math.max(9, view.m * 2.6);
  g.strokeStyle = color; g.lineWidth = Math.max(.8, view.m * .42);
  for (const [part, alpha] of [[0, .04], [1, .09], [2, .18]]) {
    g.globalAlpha = alpha; g.beginPath();
    for (let v = Math.floor(y0 / size); v * size < y1; v++) for (let u = Math.floor(x0 / size / 2); u * size * 2 < x1; u++) {
      const x = (u + chance(u, v, 11)) * size * 2, y = (v + chance(u, v, 12)) * size, away = Math.hypot((x - 3300 - y * .3) / 1500, (y - 900) / 4600);
      if (away > 1.15 || chance(u, v, 13) > (1.15 - away) ** 2 * .9 || Math.floor(chance(u, v, 14) * 3) !== part || places.some(({ at }) => at && Math.hypot(at[0] - x, at[1] - y) < 60)) continue;
      const long = size * (.35 + chance(u, v, 15) * 1.1); g.moveTo(x - long / 2, y); g.lineTo(x + long / 2, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}

// ---------- the lights ----------
const fall = away => 1 / (1 + (away / 52) ** 2) * smooth(190, 85, away); // how much of a light still arrives, by the metres: on the walls and edges near it
/** How much the quarter round a place knows of its light, 0 to 1. From close by that's a matter of a few houses, from further off of the streets around: one rule, without a step. */
const quarter = (away, m) => smooth(reachOf(m), 20, away) ** (m > 5 ? 2.4 : 1.6) * smooth(1.6, 7.4, m);
/** One place's light over the city, as far as the houses in front of it let it be seen. crowd: metres to the nearest other place. only: "points", or "glow", all that they light. */
function light(out, view, town, place, crowd, only) {
  const { m } = view, [px, py] = place.at;
  const { visits } = place, [core, main, rim] = hourOf(visits), power = powerOf(visits), level = levelOf(m), house = town.houseAt(level, place.at), half = REACH / m + 30, s = out.canvas.width / view.w, v = { x: px, y: py, m, w: half * 2, h: half * 2 }, g = canvas(half * 2 * s, half * 2 * s);
  g.scale(g.canvas.width / v.w, g.canvas.height / v.h); toWorld(g, v); g.lineCap = g.lineJoin = "round";
  const put = () => out.drawImage(g.canvas, view.w / 2 + (px - view.x) / m - half, view.h / 2 + (py - view.y) / m - half, half * 2, half * 2);
  if (only === "points") { lamps(g, place, house, m); return void put(); }
  let [lx, ly] = place.at, nearest = 1e9; // its door: on the side of the house that looks at the spot we have. The light comes from there
  if (house) for (const { a, b, long, nx, ny } of sidesOf(house)) { const t = clamp(((px - a[0]) * (b[0] - a[0]) + (py - a[1]) * (b[1] - a[1])) / (long * long), .15, .85), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, d = Math.hypot(px - x, py - y) - (ny > .3 ? 3 : 0); if (d < nearest) { nearest = d; lx = x + nx * 3.5; ly = y + ny * 3.5; } }
  const wide = Math.min(house ? 52 : 58, crowd * .42), pool = g.createRadialGradient(lx, ly, 0, lx, ly, wide); // on the ground a small pool, never so wide that two of them meet: that would read as a way somebody walked
  pool.addColorStop(0, main); pool.addColorStop(.18, `${main}B8`); pool.addColorStop(.5, `${rim}50`); pool.addColorStop(1, `${rim}00`); g.fillStyle = pool; g.globalAlpha = .74 * power; g.beginPath(); g.arc(lx, ly, wide, 0, 7); g.fill();
  for (const some of town.trees(px - 120, py - 120, px + 120, py + 120)) for (const { x, y, r, luck } of some) { // leaves, on the side that looks at it
    const away = Math.hypot(x - lx, y - ly) || 1, k = fall(away * .8) * (.35 + luck * .85) * power;
    if (k < .05) continue;
    g.fillStyle = rim; g.globalAlpha = Math.min(.24, k * .3); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = Math.min(.34, k * .44); g.beginPath(); g.arc(x + (lx - x) / away * r * .35, y + (ly - y) / away * r * .35, r * .62, 0, 7); g.fill();
  }
  g.save(); g.clip(town.paths(...boxOf(view)).water, "evenodd"); mirror(g, [lx, ly], place.at, main, power, m); g.restore();
  const mid = mix(rim, main, .5), warm = Array.from({ length: 12 }, () => new Path2D()); // the roofs of the quarter, by how much they catch
  for (const one of town.houses(level, px - REACH, py - REACH, px + REACH, py + REACH)) {
    const lift = one.h * TILT, own = one === house, away = Math.max(0, Math.hypot(one.x - lx, one.y - ly) - one.r * .5), k = fall(away) * power, q = quarter(away, m) * power;
    if (k < .05 && !own) { const on = one.luck > .34 ? q * (.16 + (one.luck - .34) ** 1.4 * 1.15) : q * .1, step = Math.min(11, Math.floor(on * 14)); if (on > .03) roofOf(warm[one.luck > .62 && q > .1 ? step : Math.min(5, step)], one); continue; }
    if (m < 2.6) { g.globalCompositeOperation = "destination-out"; g.globalAlpha = 1; g.beginPath(); wallsOf(g, one); roofOf(g, one); g.fill(); g.globalCompositeOperation = "source-over"; } // whatever it stands in front of is dark there; from further off that's less than a pixel
    const on = own ? 0 : Math.max(k * k * .5 * (.25 + one.luck * 1.1), one.luck > .34 ? q * (.16 + (one.luck - .34) ** 1.4 * 1.15) : q * .1);
    if (on > .015) { g.globalAlpha = Math.min(.22, on * Math.min(1, (700 / one.area) ** .5)); /* a wide roof lies above the light: it catches little of it */ g.fillStyle = one.luck > .62 && q > .1 ? main : rim; g.beginPath(); roofOf(g, one); g.fill(); }
    for (const { a, b, nx, ny, long } of sidesOf(one)) { // lit where they face it: the walls we see, and the edges of the roofs
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, to = Math.hypot(lx - mx, ly - my) || 1, faces = (nx * (lx - mx) + ny * (ly - my)) / to, w = own ? .08 + .9 * clamp(1 - to / 22) : fall(to) * power * clamp(faces * 1.3) * (.55 + one.luck * .55);
      if (ny > .02 && w > .05) { g.globalAlpha = Math.min(1, w); g.fillStyle = own || w > .5 ? main : w > .22 ? mid : rim; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(b[0], b[1] - lift); g.lineTo(a[0], a[1] - lift); g.closePath(); g.fill(); }
      const edge = own ? .75 * clamp(faces + .3) * clamp(1 - to / 18) : w * .8;
      if (edge > .1 && long > 1.5) { g.globalAlpha = Math.min(1, edge); g.strokeStyle = own ? core : main; g.lineWidth = Math.max(.3, (own ? .55 : .42) * m); g.beginPath(); g.moveTo(a[0], a[1] - lift); g.lineTo(b[0], b[1] - lift); g.stroke(); }
    }
  }
  g.globalCompositeOperation = "destination-over"; warm.forEach((path, i) => { g.globalAlpha = (i + .5) / 24; g.fillStyle = i > 5 ? main : rim; g.fill(path); }); g.globalCompositeOperation = "source-over";
  if (!only) lamps(g, place, house, m);
  haloes(out, view, [place], v); out.globalAlpha = 1; put();
  g.canvas.width = 0; // a hundred of these, and a phone runs out of room for canvases
}
/** On water near it a light lies in short strokes, longer towards us. Whoever calls has cut the drawing to the water. */
function mirror(g, [x0, y0], [px, py], color, power, m) {
  g.strokeStyle = color; g.lineWidth = Math.max(1.6, m * .5);
  for (let i = 0; i < 90; i++) { const y = y0 + (chance(i, px) * 1.6 - .5) * 70, x = x0 + (chance(i, py, 2) - .5) * (30 + Math.abs(y - y0) * .5), k = fall(Math.hypot(x - x0, (y - y0) * .6)) * power; if (k < .08) continue; const long = 3 + chance(i, px, 4) * 9; g.globalAlpha = Math.min(.6, k); g.beginPath(); g.moveTo(x - long / 2, y); g.lineTo(x + long / 2, y); g.stroke(); }
}
/** A place you added yourself: a small cross, as with a pen. */
function cross(g, x, y, r) {
  for (const [ink, wide] of [["#04171E", r * 1.5], [HOUR.unknown[0], r * .62]]) { g.strokeStyle = ink; g.lineWidth = wide; g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); }
}
/** Where one of several visits stands round the first, within a circle of one: by chance, the same one each time. In a pattern they'd look counted. */
const strewn = (i, px, py) => { const turn = chance(i, px, 8) * 6.283, far = i && Math.sqrt(chance(i, py, 9)); return [Math.cos(turn) * far, Math.sin(turn) * far]; };
/** How large a point is, in pixels: as large as it can be from close by, and smaller from high up. Many at one place are smaller, so that they stay as many. */
const pointOf = (n, m) => { const near = n > 8 ? 1.3 : n > 3 ? 1.6 : 2; return near + ((n > 5 ? .95 : 1.2) - near) * smooth(3, 8, m) - .35 * smooth(9, 18, m); };
/** One point of light for each time you stopped there, none larger than another: along the house like lit windows, or among the trees. */
function lamps(g, { at: [px, py], visits }, house, m) {
  const n = visits.length, size = pointOf(n, m) * m, spots = [], sides = house && sidesOf(house), round = sides?.reduce((sum, side) => sum + side.long, 0);
  if (house && round / n > 2.1 * size) {
    const lift = house.h * TILT, gap = Math.min(round / n, 3.4 * size);
    let first = 0, from = 0; sides.forEach(({ a, b }, i) => { if (Math.hypot((a[0] + b[0]) / 2 - px, (a[1] + b[1]) / 2 - py) < Math.hypot((sides[first].a[0] + sides[first].b[0]) / 2 - px, (sides[first].a[1] + sides[first].b[1]) / 2 - py)) first = i; }); for (let i = 0; i < first; i++) from += sides[i].long; from += sides[first].long / 2;
    visits.forEach((_, i) => { let t = (from + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) + (i ? chance(i, px, 5) - .5 : 0) * 1.4) * gap + round * 9) % round; const { a, b, long, ny } = sides.find(side => t <= side.long || (t -= side.long, false)) ?? sides[0]; spots.push([a[0] + (b[0] - a[0]) * t / long, a[1] + (b[1] - a[1]) * t / long - lift * (ny > .02 ? .15 + chance(i, py, 6) * .7 : 1)]); }); // like windows: some higher, some lower
  } else visits.forEach((_, i) => { const [dx, dy] = strewn(i, px, py); spots.push([px + dx * 7 * m, py + dy * 7 * m]); }); // never wider than 7 px, however many
  g.globalAlpha = 1;
  spots.forEach(([x, y], i) => {
    const visit = visits[i], [bright, tone] = HOUR[visit.part ?? "unknown"];
    if (visit.byHand) return cross(g, x, y, size * 1.5);
    const halo = g.createRadialGradient(x, y, 0, x, y, size * 3.2); halo.addColorStop(0, `${tone}CC`); halo.addColorStop(.35, `${tone}44`); halo.addColorStop(1, `${tone}00`); g.globalAlpha = 1 / Math.sqrt(n); g.fillStyle = halo; g.beginPath(); g.arc(x, y, size * 3.2, 0, 7); g.fill(); g.globalAlpha = 1;
    g.globalAlpha = .7 + (i ? chance(i, px, 7) * .3 : .3); g.fillStyle = bright; g.beginPath(); g.arc(x, y, size, 0, 7); g.fill();
  });
}
const grains = new Map();
/** A colour broken up into houses: seen from afar a quarter is hundreds of small lights with dark roofs between them, never a patch. It stays on the ground when the view moves. */
function grain(g, color, m) {
  if (!grains.has(color)) { const pen = canvas(96, 96); pen.fillStyle = color; for (let i = 0; i < 48; i++) for (let j = 0; j < 48; j++) { const k = chance(i, j, 77); if (k < .4) continue; pen.globalAlpha = Math.min(1, .18 + (k - .4) ** 1.7 * 1.9); pen.fillRect(i * 2, j * 2, 2, 2); } grains.set(color, pen.canvas); }
  const pattern = g.createPattern(grains.get(color), "repeat"); pattern.setTransform(new DOMMatrix([m * .55, 0, 0, m * .55, 0, 0])); return pattern;
}
/** A little of the light in the air, together for all of them: soft, and where many are close it hardly adds up. `v`: the part of the view they're in. */
function haloes(out, view, places, v = view) {
  const { m } = v, part = 4, pen = canvas(v.w / part, v.h / part), size = 90 + (reachOf(m) - 30) * smooth(2.4, 7.4, m);
  pen.scale(1 / part, 1 / part); pen.globalCompositeOperation = "lighten"; // many close together are no brighter than one
  for (const { at: [px, py], visits } of places) { const x = v.w / 2 + (px - v.x) / m, y = v.h / 2 + (py - v.y) / m, r = size / m + 4, [, main] = hourOf(visits), glow = pen.createRadialGradient(x, y, 0, x, y, r); glow.addColorStop(0, `${main}66`); glow.addColorStop(.4, `${main}20`); glow.addColorStop(1, `${main}00`); pen.fillStyle = glow; pen.beginPath(); pen.arc(x, y, r, 0, 7); pen.fill(); }
  out.save(); out.globalCompositeOperation = "screen"; out.globalAlpha = .28; out.drawImage(pen.canvas, view.w / 2 + (v.x - view.x) / m - v.w / 2, view.h / 2 + (v.y - view.y) / m - v.h / 2, pen.canvas.width * part, pen.canvas.height * part); out.restore();
}
/** From far off: the blocks round these places are warm, grain by grain, and each visit is a light of its own. What several places give a block adds up slowly and never burns out. */
function* far(out, view, town, places, only) {
  const { m } = view, blocks = new Map(), open = [], reach = reachOf(m), high = smooth(9, 18, m), near = 1 - smooth(10, 16, m); let done = 0;
  if (only !== "points") {
    for (const place of places) {
      const { at: [px, py], visits } = place, power = powerOf(visits), hour = hourOf(visits);
      if (!town.houseAt("blocks", place.at, 40)) open.push(place);
      for (const block of town.houses("blocks", px - reach, py - reach, px + reach, py + reach)) { const k = quarter(Math.max(0, Math.hypot(block.x - px, block.y - py) - block.r * .5), m) * power * (.45 + block.luck * .65); if (k < .03) continue; const had = blocks.get(block) ?? { dark: 1, most: 0 }; had.dark *= 1 - k * .7; if (k > had.most) { had.most = k; had.hour = hour; } blocks.set(block, had); }
      if (++done % 8 === 0) yield;
    }
    haloes(out, view, places); yield;
    out.save(); toWorld(out, view); out.lineJoin = "round";
    for (const [block, { dark, hour: [, main, rim] }] of blocks) { const k = Math.min(.7, 1 - dark), roof = new Path2D(); roofOf(roof, block); out.globalAlpha = k * .14 * near; out.fillStyle = rim; out.fill(roof); out.globalAlpha = Math.min(1, k * (.86 + high * .34)); out.fillStyle = grain(out, main, m); out.fill(roof); if (++done % 40 === 0) yield; }
    if (open.length) { // in a park or on a bridge there's no house to be warm: the green and the water are
      const { parks, water } = town.paths(...boxOf(view)), wide = clamp(18 * m, 90, 120); // no wider from high up: it would fill a pond, and that's a selected shape
      for (const [shape, rule] of [[parks, "nonzero"], [water, "evenodd"]]) {
        out.save(); out.clip(shape, rule);
        for (const { at, visits } of open) {
          const [, main, rim] = hourOf(visits), tint = out.createRadialGradient(...at, 0, ...at, wide); tint.addColorStop(0, `${main}80`); tint.addColorStop(.45, `${rim}46`); tint.addColorStop(1, `${rim}00`);
          out.globalAlpha = powerOf(visits); out.fillStyle = tint; out.beginPath(); out.arc(...at, wide, 0, 7); out.fill();
          if (shape === water && m < 12) mirror(out, at, at, main, powerOf(visits), m);
        }
        out.restore(); yield true;
      }
    }
    out.restore();
  }
  if (only !== "glow") for (const { at: [px, py], visits } of places) visits.forEach((visit, i) => {
    const [dx, dy] = strewn(i, px, py), x = view.w / 2 + (px - view.x) / m + dx * 3.4, y = view.h / 2 + (py - view.y) / m + dy * 3.4, [bright, tone] = HOUR[visit.part ?? "unknown"], r = pointOf(visits.length, m);
    if (visit.byHand) { out.lineCap = "round"; return cross(out, x, y, r * 2); }
    out.fillStyle = tone; out.globalAlpha = .3 - high * .1; out.beginPath(); out.arc(x, y, r * 2.4, 0, 7); out.fill(); out.globalAlpha = 1; out.fillStyle = bright; out.beginPath(); out.arc(x, y, r, 0, 7); out.fill();
  });
  yield;
}
/** Whether a place's light can reach into a view. */
const inView = ({ at }, view, near = reachOf(view.m) + 40) => at && Math.abs(at[0] - view.x) < view.w / 2 * view.m + near && Math.abs(at[1] - view.y) < view.h / 2 * view.m + near;
/** Metres from a place to the nearest of the others. */
const crowdOf = (place, places) => Math.min(REACH, ...places.filter(one => one !== place && one.at).map(({ at }) => Math.hypot(at[0] - place.at[0], at[1] - place.at[1])));
/** These places' lights over a view, a step at a time. among: all there are, which keep their pools from meeting. */
export function* lights(g, view, town, places, { among = places, only } = {}) {
  const lit = places.filter(place => inView(place, view));
  if (levelOf(view.m) === "blocks") return yield* far(g, view, town, lit, only);
  for (const place of lit) { light(g, view, town, place, crowdOf(place, among), only); yield true; }
}
/** The city and these places' lights, a step at a time. */
export function* picture(g, view, town, theme, places) { yield* cityOf(g, view, town, theme, { places }); yield* lights(g, view, town, places); }
/** The same in one go, for something small. */
export const paint = (...what) => atOnce(picture(...what));

// ---------- the names ----------
let pen = null;
const ROUND = [[0, 0], ...[14, 26, 38, 52, 68].flatMap(far => Array.from({ length: 16 }, (_, i) => [far * Math.cos(i * Math.PI / 8), far * Math.sin(i * Math.PI / 8)]))]; // where a neighborhood's name may stand, from the middle outwards, in pixels
/**
 * Which names there's room for in a view: [{ key, place: its key, if it's one, text, at, dx, dy, px, look, comes }], dx and dy from the spot they name. They're quieter than the lights, and few:
 * from high up neighborhoods and towns; nearer, a few places with them; close by the places alone, and one that's picked has its name on its card. Where you've been is
 * named first and its name stands in the dark over its lights, never nearer to another neighborhood; it looks like every other. covered: [top, foot, boxes] that something
 * else lies over. isNew(place): its light is only coming on, and its name with it (`comes`). ending: a replay's last picture, which is about this walk: a neighborhood
 * new with it has a larger name, and nothing is named that you haven't walked. guides: [{ name, at, known }], what somebody who puts a place on the map finds the way by.
 */
export function namesOn(places, view, { covered: [top, foot, boxes = []], last, picked = null, isNew = () => false, ending = false, guides = [], face, scale }) {
  pen ??= canvas(1, 1);
  const { m } = view, high = m >= 7.4, close = m < 2.6, few = view.w < 360 ? 1 : 0, taken = [...boxes], heads = [], out = [], sx = x => view.w / 2 + (x - view.x) / m, sy = y => view.h / 2 + (y - view.y) / m;
  const lit = places.filter(place => place.at), here = lit.map(place => ({ place, x: sx(place.at[0]), y: sy(place.at[1]) })).filter(({ x, y }) => x > 0 && x < view.w && y > 0 && y < view.h), been = new Map();
  for (const { place: { area, visits } } of here) if (area) been.set(area, (been.get(area) ?? 0) + visits.length);
  const near = (x, y, w, h, by) => here.filter(spot => spot.x > x - by && spot.x < x + w + by && spot.y > y - by && spot.y < y + h + by).length;
  const fits = (x, y, w, h) => x > 6 && x + w < view.w - 6 && y > top - 4 && y + h < view.h - foot + 6 && !taken.some(([bx, by, bw, bh]) => x < bx + bw && x + w > bx && y < by + bh && y + h > by);
  const areas = [...NAMES.hoods, ...NAMES.towns], strays = ({ name, at: [ax, ay] }, x, y) => { const X = view.x + (x - view.w / 2) * m, Y = view.y + (y - view.h / 2) * m, own = Math.hypot(X - ax, Y - ay); return areas.some(({ name: other, at: [bx, by] }) => other !== name && Math.hypot(X - bx, Y - by) < own); };
  /** Sets a name at the best of its spots: spots(w, h), from `at`; cost(x, y, w, h, i), null where it can't stand. */
  const set = (text, kind, at, px, { spots, cost, key = null, comes = false }) => {
    if (out.some(one => one.text === text)) return; // Jamaica Pond is a place and a water: said once
    const [X, Y] = [sx(at[0]), sy(at[1])], h = (px + 4) * scale;
    const plain = kind === "place" || kind === "guide"; pen.font = `${plain ? "600 " : ""}${px * scale}px ${plain ? face : `"Young Serif"`}`;
    const w = pen.measureText(text).width + 6; let best = null;
    spots(w, h).forEach(([dx, dy], i) => { if (!fits(X + dx, Y + dy, w, h)) return; const its = cost(X + dx, Y + dy, w, h, i); if (its !== null && (!best || its < best.its)) best = { dx, dy, its }; });
    if (!best) return;
    const { dx, dy } = best;
    taken.push([X + dx - 5, Y + dy - 2, w + 10, h + 4]); if (!plain && kind !== "water") heads.push([X + dx + w / 2, Y + dy + h / 2]);
    out.push({ key: kind + text, place: key, text, at, dx: dx + 3, dy, px, comes, look: `is-${kind}${key && key === picked ? " is-picked" : ""}` }); // half its 6 px of air on either side
  };
  const middle = (w, h) => [[-w / 2, -h / 2]], round = (w, h) => ROUND.map(([x, y]) => [x - w / 2, y - h / 2]), size = high ? 15 : 17, enough = 6 - few;
  const its = place => place.visits.some(visit => visit.id === last), order = here.map(({ place }) => place).sort((a, b) => (b.key === picked) - (a.key === picked) || its(b) - its(a) || b.visits.length - a.visits.length || a.name.localeCompare(b.name));
  const named = most => { let n = 0; for (const place of order) { if (n >= most) break; const { length } = out; set(place.name, "place", place.at, 13, { key: place.key, comes: isNew(place), spots: (w, h) => { const by = 9 + 4 / m, X = sx(place.at[0]), mid = clamp(-w / 2, 8 - X, view.w - 8 - w - X); return [[by, -h / 2], [-w - by, -h / 2], [mid, by], [mid, -h - by]]; }, // over or under it, by the edge, it slides in
      cost: (x, y, w, h, i) => near(x, y, w, h, 6) ? null : i }); n += out.length - length; } };
  const yours = [...been].sort((a, b) => b[1] - a[1]).map(([name]) => areas.find(area => area.name === name)).filter(Boolean);
  const hoods = () => {
    for (const area of yours) {
      if (heads.length >= enough) return;
      const own = here.filter(({ place }) => place.area === area.name), [[mx, X], [my, Y]] = ["x", "y"].map(axis => { const all = own.map(spot => spot[axis]).sort((a, b) => a - b), cut = Math.floor(all.length / 6), low = all[cut], high = all.at(-1 - cut); return [(low + high) / 2, (high - low) / 2]; }); // where most of its lights are: one far off doesn't take the name along
      set(area.name, NAMES.towns.includes(area) ? "town" : "area", [view.x + (mx - view.w / 2) * m, view.y + (my - view.h / 2) * m], ending && own.every(({ place }) => isNew(place)) ? 20 : size, { comes: own.every(({ place }) => isNew(place)),
        spots: (w, h) => [[-w / 2, -Y - 24 - h], [-w / 2, Y + 24], [-X - 24 - w, -h / 2], [X + 24, -h / 2], [-X, -Y - 24 - h], [X - w, -Y - 24 - h], ...round(w, h)],
        cost: (x, y, w, h, i) => { const on = near(x, y, w, h, 3); return on > 1 || strays(area, x + w / 2, y + h / 2) ? null : near(x, y, w, h, 22) + on * 6 + i * .05; } }); // where there are lights everywhere it stands where they're fewest
    }
    if (ending) return;
    const away = ({ at: [x, y] }) => Math.hypot(x - view.x, y - view.y), rest = [...NAMES.hoods, ...NAMES.towns].filter(area => !been.has(area.name) && !area.small && Math.abs(area.at[0] - view.x) < view.w / 2 * m && Math.abs(area.at[1] - view.y) < view.h / 2 * m).sort((a, b) => away(a) - away(b));
    for (const area of rest) { // and what's round it says where that is: a few, well apart
      if (heads.length >= enough) return;
      set(area.name, NAMES.towns.includes(area) ? "town" : "area", area.at, size, { spots: here.length ? round : middle, cost: (x, y, w, h, i) => near(x, y, w, h, 22) || strays(area, x + w / 2, y + h / 2) || heads.some(([hx, hy]) => Math.hypot(hx - x - w / 2, (hy - y - h / 2) * 1.6) < 104) ? null : i });
    }
  };
  /** A few places round the middle to find the way by, those people know first. */
  const guide = most => { const far = ({ at: [x, y] }) => Math.hypot(x - view.x, y - view.y); for (const { name, at } of guides.filter(({ at: [x, y] }) => Math.abs(x - view.x) < view.w / 2 * m && Math.abs(y - view.y) < view.h / 2 * m).sort((a, b) => b.known - a.known || far(a) - far(b)).slice(0, 80)) { if (out.length >= most) return; set(name, "guide", at, 13, { spots: middle, cost: (x, y, w, h) => near(x, y, w, h, 4) ? null : 0 }); } };
  if (close) { if (!(picked && m < 1)) named(8 - few); guide(10 - few * 2); if (!out.length && !picked) hoods(); return out; }
  hoods(); if (!high) guide(heads.length + 6);
  if (!high) { named(4 - few); for (const { name, at } of NAMES.waters) set(name, "water", at, 14, { spots: middle, cost: (x, y, w, h) => near(x, y, w, h, 12) ? null : 0 }); }
  return out;
}
