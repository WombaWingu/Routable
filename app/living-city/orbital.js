// How your Boston looks: the city from a plane coming home, straight down, true to scale, under the moon, by day and by night alike. A light
// doesn't glow on its own. It shows the roofs, the trees or the water that are really round the place, so no two are alike, and there's never
// anything between them: the way you went isn't known (docs/architecture/living-city.md).

import { clamp, NAMES } from "../../lib/living-city.mjs";
import { atOnce, canvas, chance, drift, HALF, parts } from "./town.js";

const SKIES = { // "light" is an hour earlier, for the light theme: the moon is brighter, and it's still night
  dark: { water: "#03141B", deep: "#0E4351", land: "#0A2A34", beyond: "#071F28", street: "#04171E", lane: "#0F3540", park: "#08272A", rows: "#174854", roofs: ["#0F3440", "#15434F", "#1C515E", "#28646F"], trees: ["#0D3738", "#174B4A"], shore: "#4B93A3", moon: "#A6D6DF" },
  light: { water: "#0B3240", deep: "#21687A", land: "#1A4F5F", beyond: "#154451", street: "#0D3541", lane: "#1E5B6B", park: "#17494C", rows: "#2B7080", roofs: ["#205C6B", "#296C7B", "#337C8B", "#42909D"], trees: ["#1B5958", "#277371"], shore: "#7CBECB", moon: "#D3EEF2" },
};
// The colour of a light: the time of day its walk ended, pale in the morning and deep at night. Near the place, further off, and at the rim.
const HOUR = {
  morning: ["#FFF6DD", "#F4D494", "#B08A52"], afternoon: ["#FFEFC4", "#F2BE62", "#A87432"],
  evening: ["#FFE4AE", "#EFA23E", "#9C5C22"], night: ["#FFD596", "#E08530", "#8C4719"],
  unknown: ["#F6F3E9", "#CFC9BA", "#827C6E"], // you added it by hand, and nobody asked for the hour
};
const REACH = 215; // metres of the city a light shows
const NEAR = 17.5; // metres to a pixel: closer than this the houses are drawn, one by one and then a few for a row
const grown = m => m < 5.6 ? 1 : m < 8.8 ? 1.8 : 4;

/** A view is { x, y, m, w, h }: the metres in its middle, metres to a pixel, and its size in pixels. */
export const boxOf = (view, more = 0) => [view.x - view.w / 2 * view.m - more, view.y - view.h / 2 * view.m - more, view.x + view.w / 2 * view.m + more, view.y + view.h / 2 * view.m + more];
const toWorld = (g, view) => { g.scale(1 / view.m, 1 / view.m); g.translate(view.w / 2 * view.m - view.x, view.h / 2 * view.m - view.y); };
const quad = (g, { x, y, ux, uy, w, d }, p0 = -.5, p1 = .5, q0 = -.5, q1 = .5) => {
  const at = (p, q) => [x + ux * w * p - uy * d * q, y + uy * w * p + ux * d * q];
  g.moveTo(...at(p0, q0)); g.lineTo(...at(p1, q0)); g.lineTo(...at(p1, q1)); g.lineTo(...at(p0, q1)); g.closePath();
};

/** Between two views: the ground glides evenly while the height changes by its own scale, as in the replay (lib/replay.mjs). */
export const between = (a, b, k) => ({ ...a, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, m: a.m * (b.m / a.m) ** k });
/** Sizes a canvas for a view, sharp (`most` of its own pixels to one of the view's) but never more than an iPhone lets one canvas hold; its context draws in the view's own pixels. */
export function sized(canvas, { w, h }, most = 2) {
  const s = Math.min(most, devicePixelRatio || 1, Math.sqrt(12e6 / (w * h))), g = canvas.getContext("2d");
  canvas.width = Math.round(w * s); canvas.height = Math.round(h * s); Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` });
  g.scale(s, s);
  return g;
}

/**
 * The city with nobody's walks on it, a step at a time (`slowly` in town.js). rough: in a few strokes, for the blink before the rest of it is painted:
 * its ground, water, parks and streets, and where the rows of houses stand. A tenth of the work or less, on a canvas a sixteenth the size.
 */
export function* cityOf(g, view, town, theme, rough = false) {
  const c = SKIES[theme], { m } = view, lines = town.paths(...boxOf(view)), near = m < NEAR && !rough, grow = grown(m); // further off, fewer and wider roofs
  yield;
  if (near) yield* town.raise(...boxOf(view, 20), grow);
  const { houses, trees, specks } = near ? town.standing(...boxOf(view, 20), grow) : { specks: rough ? null : dust(view) };
  g.save();
  g.fillStyle = c.beyond; g.fillRect(0, 0, view.w, view.h); yield;
  if (!rough) yield* beyond(g, view, lines, c, specks);
  toWorld(g, view);
  g.lineJoin = g.lineCap = "round";
  g.fillStyle = c.land; g.fill(lines.land, "evenodd");
  if (!near) { // too far off for a house: the rows they stand in, on both sides of each street
    g.strokeStyle = c.rows; g.lineCap = "butt";
    for (const [kind, wide] of [["L", 40], ["M", 48]]) { g.globalAlpha = .8; g.lineWidth = wide; if (m < 20 && !rough) g.setLineDash([24, 7]); for (const some of lines.streets[kind]) { g.stroke(some); yield; } }
    g.setLineDash([]); g.lineCap = "round"; g.globalAlpha = 1;
  }
  g.fillStyle = c.park; g.fill(lines.parks);
  yield;
  g.fillStyle = c.water; g.fill(lines.water, "evenodd"); yield;
  if (!rough) {
    g.save(); g.clip(lines.water, "evenodd");
    shallows(g, view, lines.soft.water, c.deep); yield;
    moonlight(g, view, c); yield;
    g.strokeStyle = c.rows; g.lineWidth = Math.max(26, 2.6 * m); // the bridges, before their roadway
    for (const some of [...lines.streets.H, ...lines.streets.M]) { g.stroke(some); yield; }
    g.restore();
  }
  g.strokeStyle = c.shore; g.globalAlpha = .5; g.lineWidth = .8 * m; g.stroke(lines.water);
  g.strokeStyle = c.street; // the streets are the dark between the roofs. None is ever lit
  for (const [kind, least, alpha] of [["S", .3, .5], ["L", .5, .9], ["M", .8, 1], ["H", 1, .9]]) {
    if (kind === "S" && m > 9) continue;
    g.globalAlpha = alpha; g.lineWidth = Math.max(kind === "H" ? 13 : HALF[kind] * 1.7, least * m); for (const some of lines.streets[kind]) { g.stroke(some); yield; }
  }
  g.globalAlpha = 1;
  if (near) {
    for (const some of parts(houses, 150)) { c.roofs.forEach((color, i) => { g.fillStyle = color; g.beginPath(); for (const house of some) if (Math.floor(house.luck ** 1.3 * 4) === i) quad(g, house, -.47, .47); g.fill(); }); yield; }
    g.fillStyle = c.moon; // the side of a roof the moon is on
    for (const some of parts(houses, 400)) { g.globalAlpha = .2; g.beginPath(); for (const house of some) if (house.luck > .25) quad(g, house, -.47, .47, ...house.ux > 0 ? [-.5, -.05] : [.05, .5]); g.fill(); yield; }
    g.globalAlpha = 1;
    for (const [i, color] of c.trees.entries()) for (const some of parts(trees, 350)) { g.fillStyle = color; g.beginPath(); for (const { x, y, r } of some) { const R = i ? r * .55 : r, X = x + (i ? r * .2 : 0), Y = y - (i ? r * .25 : 0); g.moveTo(X + R, Y); g.arc(X, Y, R, 0, 7); } g.fill(); yield; }
  }
  for (const [x0, y0, x1, y1, box] of [[0, -9400, 0, -8600, [-15000, -15000, 32000, 6400]], [9600, 0, 8500, 0, [8500, -15000, 9000, 33000]], [0, 15400, 0, 14500, [-15000, 14500, 32000, 6000]], [-11200, 0, -10200, 0, [-17000, -15000, 6800, 33000]]]) {
    const edge = g.createLinearGradient(x0, y0, x1, y1); edge.addColorStop(0, c.beyond); edge.addColorStop(1, `${c.beyond}00`); g.fillStyle = edge; g.fillRect(...box); // where the data ends the drawing fades instead of stopping
  }
  g.restore();
}

/**
 * The land past the city line, before Boston's own is painted: the same ground, thinning out, with its main roads and specks for what stands there.
 * Without it Brookline and Cambridge are a hole with a hard edge. We have no streets there, so none are made up.
 */
function* beyond(g, view, lines, c, specks) {
  const part = 8, p = canvas(view.w / part + 1, view.h / part + 1);
  p.scale(1 / part, 1 / part); toWorld(p, view); p.lineJoin = "round"; p.strokeStyle = p.fillStyle = c.land; p.globalAlpha = .16;
  for (let i = 1; i <= 8; i++) { p.lineWidth = i * 460; p.stroke(lines.soft.land); }
  p.globalAlpha = 1; p.fill(lines.soft.land, "evenodd"); yield;
  g.drawImage(p.canvas, 0, 0, p.canvas.width * part, p.canvas.height * part); yield;
  g.fillStyle = c.roofs[2];
  for (const some of parts(specks, 1500)) { for (const { x, y, luck } of some) { const size = .8 + luck * .7; g.fillRect(view.w / 2 + (x - view.x) / view.m, view.h / 2 + (y - view.y) / view.m, size, size); } yield; }
  g.save(); toWorld(g, view); g.lineCap = g.lineJoin = "round"; g.strokeStyle = c.lane; g.lineWidth = Math.max(14, .9 * view.m); g.beginPath();
  for (const road of NAMES.roads) road.forEach(([x, y], i) => { if (!i) return g.moveTo(x, y); const [px, py] = road[i - 1]; g.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); });
  g.stroke(); g.restore(); yield;
}
/** Specks for a whole view, from too far off to know which of them lie in the city or on the water: those are painted over. */
function dust(view) {
  const size = 2 ** Math.round(Math.log2(7 * view.m)), [x0, y0, x1, y1] = boxOf(view), list = [];
  for (let u = Math.floor(x0 / size); u * size < x1; u++) for (let v = Math.floor(y0 / size); v * size < y1; v++) {
    const x = (u + chance(u, v, 21)) * size, y = (v + chance(u, v, 22)) * size;
    if (chance(u, v, 23) < .25 + .9 * drift(x, y, 1100)) list.push({ x, y, luck: chance(u, v, 24) * .7 });
  }
  return list;
}
/** The water is a little lighter towards the shore. Drawn an eighth of the size and stretched: wide soft lines cost nothing there. */
function shallows(g, view, water, color) {
  const part = 8, p = canvas(view.w / part, view.h / part), [x0, y0] = boxOf(view);
  p.scale(1 / part, 1 / part); toWorld(p, view); p.lineJoin = "round"; p.strokeStyle = color;
  for (let i = 0; i < 9; i++) { p.globalAlpha = .06 + i * .008; p.lineWidth = 760 * (1 - i / 9) ** 1.7 + 20; p.stroke(water); }
  g.drawImage(p.canvas, x0, y0, p.canvas.width * part * view.m, p.canvas.height * part * view.m);
}
/** The moon on the harbor: short strokes on the water, close together in the middle of its path. */
function moonlight(g, view, c) {
  const [x0, y0, x1, y1] = boxOf(view), size = Math.max(16, view.m * 3);
  g.strokeStyle = c.moon;
  for (const [part, alpha] of [[0, .1], [1, .22], [2, .42]]) {
    g.globalAlpha = alpha; g.lineWidth = Math.max(1.4, view.m * .5); g.beginPath();
    for (let v = Math.floor(y0 / size); v * size < y1; v++) for (let u = Math.floor(x0 / size / 2); u * size * 2 < x1; u++) {
      const x = (u + chance(u, v, 11)) * size * 2, y = (v + chance(u, v, 12)) * size, away = Math.hypot((x - 3600 - y * .3) / 1700, (y - 900) / 4600);
      if (away > 1 || chance(u, v, 13) > (1 - away) ** 1.6 || Math.floor(chance(u, v, 14) * 3) !== part) continue;
      const long = size * (.3 + chance(u, v, 15)) * (1 - away * .5);
      g.moveTo(x - long / 2, y); g.lineTo(x + long / 2, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}

// ---------- the lights ----------
/** From close by: the roofs, the trees and the water a light falls on, and past the city line the specks. */
function shown(g, view, town, [px, py], strength, [core, main, rim]) {
  const { m } = view, { houses, trees, glints, specks } = town.standing(px - REACH, py - REACH, px + REACH, py + REACH, grown(m)), steps = Array.from({ length: 9 }, () => []);
  const shows = (x, y, luck) => { const k = 1 - Math.hypot(x - px, y - py) / REACH; return k > 0 ? k ** 1.35 * (luck < .2 ? 0 : .4 + luck * .9) : 0; }; // some stay dark: a whole row alight would read as a street somebody walked
  g.save(); toWorld(g, view);
  for (const [draw, list] of [[house => quad(g, house, -.46, .46, -.49, .49), houses], [({ x, y, r }) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); }, trees], [({ x, y, luck }) => { const size = (1.1 + luck * 1.3) * m; g.rect(x - size / 2, y - size / 2, size, size); }, specks]]) {
    for (const step of steps) step.length = 0;
    for (const thing of list) { const k = shows(thing.x, thing.y, thing.luck); if (k > .06) steps[Math.min(8, Math.floor(k * 9))].push(thing); }
    steps.forEach((step, i) => { if (!step.length) return; g.globalAlpha = Math.min(1, (.3 + i / 8 * .8) * strength * (list === trees ? .62 : 1)); g.fillStyle = i > 5 ? core : i > 2 ? main : rim; g.beginPath(); step.forEach(draw); g.fill(); });
  }
  g.lineCap = "round"; g.strokeStyle = main; g.lineWidth = Math.max(2.4, m * .55); // on the water the light lies in short strokes, longer towards us
  for (const { x, y, luck } of glints) { const k = shows(x, py + (y - py) * (y > py ? .6 : 1), luck); if (k < .12) continue; g.globalAlpha = Math.min(1, k * 1.1 * strength); g.beginPath(); g.moveTo(x - 5 - luck * 6, y); g.lineTo(x + 5 + luck * 6, y); g.stroke(); }
  g.restore();
}
/** From further off they're too small to tell apart: grains of light, thick in the middle, and a little of it in the air. */
function grains(g, view, [px, py], strength, [core, main, rim]) {
  const { m } = view, X = view.w / 2 + (px - view.x) / m, Y = view.h / 2 + (py - view.y) / m, far = Math.max(8, REACH * 1.25 / m), air = g.createRadialGradient(X, Y, 0, X, Y, far * 1.3);
  air.addColorStop(0, `${main}52`); air.addColorStop(.45, `${main}1C`); air.addColorStop(1, `${main}00`); g.fillStyle = air; g.globalAlpha = Math.min(1, strength); g.beginPath(); g.arc(X, Y, far * 1.3, 0, 7); g.fill();
  for (let i = 0; i < 17; i++) { const turn = chance(px, py, i) * 6.283, out = chance(py, px, i + 40) ** .8, r = .45 + chance(i, px, py) * .4; g.globalAlpha = Math.min(1, (1 - out * .75) * strength); g.fillStyle = out < .3 ? core : out < .65 ? main : rim; g.fillRect(X + Math.cos(turn) * out * far - r, Y + Math.sin(turn) * out * far - r, r * 2, r * 2); }
  g.globalAlpha = 1;
}
/** A place you added yourself: a small cross, as with a pen. */
function cross(g, x, y, r) {
  g.lineCap = "round";
  for (const [ink, wide] of [["#04171E", r * 1.5], [HOUR.unknown[0], r * .62]]) { g.strokeStyle = ink; g.lineWidth = wide; g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); }
}
/** One place: what its light shows of the city, then a light for each time you stopped there. */
export function light(g, view, town, { at, visits }) {
  const [px, py] = at, { m } = view, hand = visits.every(visit => visit.byHand), color = HOUR[visits.findLast(visit => visit.part)?.part ?? "unknown"];
  if (m > 8.8) grains(g, view, at, hand ? .5 : 1, color); else shown(g, view, town, at, hand ? .55 : 1, color);
  // the lights themselves, in the screen's pixels: a lamp is as small as that from up here. Each keeps to itself: many small lamps, never one large light
  const n = visits.length, apart = Math.min(Math.max(19, 5.6 * m), 150 / Math.sqrt(n)), size = Math.max(1.05, Math.min(2.6, 11.5 / m)) * (n > 1 ? .84 : 1), halo = Math.max(4.4, Math.min(26, 112 / m)) * Math.max(.36, 1 / Math.sqrt(n));
  visits.forEach((visit, i) => {
    const turn = i * 2.399963 + px, far = i ? apart * Math.sqrt(i) : 0, x = view.w / 2 + (px + Math.cos(turn) * far - view.x) / m, y = view.h / 2 + (py + Math.sin(turn) * far - view.y) / m, [core, main] = HOUR[visit.part ?? "unknown"];
    if (visit.byHand) return cross(g, x, y, Math.max(1.8, Math.min(3.6, 17 / m)));
    const glow = g.createRadialGradient(x, y, 0, x, y, halo);
    glow.addColorStop(0, `${main}B0`); glow.addColorStop(.3, `${main}40`); glow.addColorStop(1, `${main}00`);
    g.fillStyle = glow; g.beginPath(); g.arc(x, y, halo, 0, 7); g.fill();
    g.fillStyle = core; g.beginPath(); g.arc(x, y, size, 0, 7); g.fill();
  });
}
/** Whether a place's light can reach into a view. */
export const inView = ({ at }, view, near = 340) => at && Math.abs(at[0] - view.x) < view.w / 2 * view.m + near && Math.abs(at[1] - view.y) < view.h / 2 * view.m + near;
/** The city and these places' lights, a step at a time. */
export function* picture(g, view, town, theme, places) {
  yield* cityOf(g, view, town, theme);
  for (const place of places) if (inView(place, view)) { light(g, view, town, place); yield; }
}
/** The same in one go, for something small. */
export const paint = (...what) => atOnce(picture(...what));

// ---------- the names ----------
let pen = null;
const ROUND = [[0, 0], ...[11, 19, 27, 35, 43].flatMap(far => Array.from({ length: 16 }, (_, i) => [far * Math.cos(i * Math.PI / 8), far * Math.sin(i * Math.PI / 8)]))]; // where a neighborhood's name may stand, from its place outwards, in pixels
/**
 * Which names there's room for in a view, off each other and as far as can be off the lights: [{ key, text, at, dx, dy, px, look, comes }], dx and dy from the spot
 * they name. A name stands near its place or not at all: never nearer to another neighborhood. Among lights there are only so many. Where you've been is
 * named first; then the last walk's places; then the rest of the city from the middle out, and the towns round it. covered: [top, foot, boxes] that something else lies over. isNew(place): its light is only coming on, and its name with it
 * (`comes`). loud: at the end of a replay, how large the name of a new neighborhood is; there only the last walk's places are named.
 */
export function namesOn(places, view, { covered: [top, foot, boxes = []], last, picked = null, isNew = () => false, loud = 0, face, scale }) {
  pen ??= canvas(1, 1);
  const taken = [...boxes], out = [], far = view.m, lit = places.filter(place => place.at), few = lit.length <= 6, been = new Map(), sx = x => view.w / 2 + (x - view.x) / view.m, sy = y => view.h / 2 + (y - view.y) / view.m;
  for (const { area, visits } of lit) been.set(area, (been.get(area) ?? 0) + visits.length);
  const lamps = lit.map(({ at }) => [sx(at[0]), sy(at[1])]), news = new Set([...been.keys()].filter(area => lit.every(place => place.area !== area || isNew(place))));
  const fits = (x, y, w, h) => x > 6 && x + w < view.w - 6 && y > top - 4 && y + h < view.h - foot + 6 && !taken.some(([bx, by, bw, bh]) => x < bx + bw && x + w > bx && y < by + bh && y + h > by);
  const areas = [...NAMES.hoods, ...NAMES.towns], most = lit.length ? clamp(Math.round(view.w * (view.h - top - foot) / 24000), 5, 14) : Infinity;
  const strays = ({ name, at: [ax, ay] }, x, y) => { const X = view.x + (x - view.w / 2) * far, Y = view.y + (y - view.h / 2) * far, own = Math.hypot(X - ax, Y - ay); return areas.some(({ name: other, at: [bx, by] }) => other !== name && Math.hypot(X - bx, Y - by) < own); };
  const set = (item, kind, px, spots) => {
    if (out.length >= most && item.key !== picked || out.some(({ text }) => text === item.name)) return; // Jamaica Pond is a place and a water: said once
    const [X, Y] = [sx(item.at[0]), sy(item.at[1])], text = item.name, comes = kind === "place" ? isNew(item) : news.has(text), size = comes && kind !== "place" && loud || px, h = (size + 4) * scale;
    if (X < 0 || X > view.w || Y < 0 || Y > view.h) return; // out of sight: at the edge, a name would say it's there
    pen.font = `${kind === "place" ? "600 " : ""}${size * scale}px ${kind === "place" ? face : `"Young Serif"`}`;
    const w = pen.measureText(text).width + 6;
    let best = null;
    for (let [dx, dy] of spots(w, h)) {
      if (kind === "place" && Math.abs(dx + w / 2) < 1) dx = clamp(dx, 8 - X, view.w - 8 - w - X); // under or over its light, by the edge, it slides in
      if (!fits(X + dx, Y + dy, w, h) || kind === "area" && !loud && strays(item, X + dx + w / 2, Y + dy + h / 2)) continue;
      const covers = lamps.filter(([x, y]) => x > X + dx - 4 && x < X + dx + w + 4 && y > Y + dy - 4 && y < Y + dy + h + 4).length;
      if (!best || covers < best.covers) best = { dx, dy, covers };
      if (!covers) break;
    }
    if (!best || best.covers > (kind !== "place" && been.has(text) ? 2 : 0)) return; // where you've been most there's hardly a free spot: its name may lie over a light or two
    const { dx, dy } = best, air = kind === "place" || kind === "water" || far < 9 ? 4 : 12;
    taken.push([X + dx - air, Y + dy - air / 2, w + air * 2, h + air]); out.push({ key: kind + text, text, at: item.at, dx: dx + 3, dy, px: size, comes, look: `is-${kind}${kind === "place" || been.has(text) ? " is-yours" : ""}${item.key && item.key === picked ? " is-picked" : ""}` }); // half its 6 px of air on either side
  };
  const middle = (w, h) => [[-w / 2, -h / 2]], round = (w, h) => ROUND.map(([x, y]) => [x - w / 2, y - h / 2]);
  const beside = (w, h) => [[-w / 2, 14], [16, -h / 2], [-w / 2, -h - 15], [-w - 16, -h / 2]], its = place => place.visits.some(visit => visit.id === last), away = ({ at: [x, y] }) => Math.hypot(x - view.x, y - view.y);
  const order = [...lit].sort((a, b) => (b.key === picked) - (a.key === picked) || its(b) - its(a) || b.visits.length - a.visits.length || a.name.localeCompare(b.name)), yours = areas.filter(one => been.has(one.name)).sort((a, b) => been.get(b.name) - been.get(a.name));
  if (loud) for (const one of yours.filter(one => news.has(one.name))) { // its name is what this is about: where it stands, or by its lights if that's out of sight
    const { length } = out, its = lit.filter(place => place.area === one.name).map(place => place.at), mean = axis => its.reduce((sum, at) => sum + at[axis], 0) / its.length;
    set(one, "area", 17, round);
    if (out.length === length) set({ ...one, at: [mean(0), mean(1)] }, "area", 17, (w, h) => [28, 48, 70, 96].flatMap(d => [[-w / 2, d - h / 2], [-w / 2, -d - h / 2], [d, -h / 2], [-w - d, -h / 2]]));
  }
  if (far <= 11 || few) order.filter(place => place.key === picked || (far < 5.6 || few) && !loud || its(place)).forEach(place => set(place, "place", 13, beside)); else if (picked) set(order[0], "place", 13, beside); // all of them only from close by
  if (far > 3.2) yours.filter(one => !loud || !news.has(one.name)).forEach(one => set(one, "area", far > 9 ? 14 : 17, round));
  if (far > 11 && !few) order.filter(its).forEach(place => set(place, "place", 13, beside));
  if (far > 3.2) for (const [kind, list] of [["area", NAMES.hoods], ["town", NAMES.towns]]) list.filter(one => !been.has(one.name) && !one.small).sort((a, b) => away(a) - away(b)).forEach(one => set(one, kind, kind === "town" || far > 9 ? 14 : 17, kind === "town" ? round : middle)); // out there a square may step aside for a light: it's all that says where that is
  for (const water of NAMES.waters) set(water, "water", 14, middle);
  return out;
}
