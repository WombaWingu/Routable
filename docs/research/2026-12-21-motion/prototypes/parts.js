// What the scenes are built from: ontheway's icons, cards and tab bar, a small stand-in for its map (the app's own
// drawing of Boston, never Google's), and the few movements several scenes share.
"use strict";
(() => {
const { DUR, EASE, html } = LAB, D = window.LABDATA;
const walk = id => D.walks.find(w => w.id === id);
const by = (a, b, p) => a + (b - a) * p;

// ---------------------------------------------------------------- icons (app/icons.jsx; the tabs' are Hugeicons, as in the app)
const PATHS = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>', sliders: '<path d="M4 7h10m4 0h2M4 17h4m4 0h8M14 4v6M8 14v6"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="m10 21 2-6 3 3v3m-3-6 1-5-3 1-2 3m5-4 2 3h3"/>', arrowLeft: '<path d="M21 12H4m6-6-6 6 6 6"/>', plus: '<path d="M5 12h14m-7-7v14"/>', check: '<path d="m5 12 4 4L19 6"/>',
  bookmark: '<path d="M6.5 4h11v16L12 16l-5.5 4V4Z"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', chevronDown: '<path d="m6 9 6 6 6-6"/>', chevronUp: '<path d="m6 15 6-6 6 6"/>', chevronRight: '<path d="m9 6 6 6-6 6"/>',
  share: '<path d="M12 15V4m-4.5 4.5L12 4l4.5 4.5M6 12v6.5a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5V12"/>', heart: '<path d="M12 20.5s-7.5-4.6-7.5-10.6A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.5 2.8c0 6-7.5 10.6-7.5 10.6z"/>',
  route: '<circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="5" r="2.5"/><path d="m7 16 4-6 4 3 3-6"/>', play: '<path d="M8 5.5v13a.6.6 0 0 0 .9.5l10.2-6.5a.6.6 0 0 0 0-1L8.9 5a.6.6 0 0 0-.9.5Z"/>', talk: '<path d="M12 5c5 0 8.5 2.9 8.5 6.6S17 18.2 12 18.2c-1 0-2-.1-2.9-.4L4.5 19.8l1.3-3.5c-1.5-1.2-2.3-2.8-2.3-4.7C3.5 7.9 7 5 12 5Z"/>',
  send: '<path d="M12 19.5V5m-6 6 6-6 6 6"/>', locate: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>', arrive: '<path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z"/><circle cx="12" cy="11" r="2"/>',
  train: '<rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 11h12M9 21l1.5-4M15 21l-1.5-4"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>', person: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1-3.5 3.6-5 7-5s6 1.5 7 5"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g>', moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/>', external: '<path d="M6 18 18 6M8 6h10v10"/>', undo: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9"/>',
};
const TAB_PATHS = {
  Map: '<path d="M8 3.34v14.72M15 20.09V5.88"/><path d="M2 15.87V8.39c0-1.22 0-1.83.3-2.32.3-.49.83-.77 1.91-1.31l.47-.24c1.63-.83 2.45-1.24 3.33-1.27.88-.03 1.72.34 3.4 1.07l2.01.88c.78.33 1.17.5 1.58.5.41 0 .8-.17 1.57-.5l1.24-.54c1.89-.83 2.84-1.24 3.51-.79.68.45.68 1.5.68 3.58v7.93c0 1.3 0 1.95-.33 2.46-.33.5-.92.76-2.1 1.27l-1.42.62c-1.55.68-2.33 1.01-3.15 1.01-.82 0-1.6-.33-3.15-1.01L9.4 18.67c-.7-.3-1.04-.45-1.41-.47-.37-.01-.72.11-1.44.35l-.6.2c-1.81.61-2.71.92-3.33.46C2 18.76 2 17.8 2 15.87Z"/>',
  Feed: '<path d="M18.5 20.5c-.23-2.93-2.66-5.25-5.69-5.45L12 15l-.81.03c-3.01.14-5.46 2.57-5.69 5.47"/><circle cx="12" cy="9.25" r="3.25"/><path d="M5.5 8.5A3.25 3.25 0 0 1 8.24 3.5c.45 0 .87.09 1.26.25M18.5 8.5A3.25 3.25 0 0 0 15.76 3.5c-.45 0-.87.09-1.26.25M2 17.5c.09-2.03 1.2-3.8 2.8-4.7M22 17.5c-.09-2.03-1.2-3.8-2.8-4.7"/>',
  Me: '<circle cx="12" cy="7.5" r="4"/><path d="M4.5 20.5c.3-4 3.4-6 7.5-6s7.2 2 7.5 6"/>',
  Settings: '<circle cx="12" cy="12" r="3.5"/><path d="M21 14.1c.53-.14.79-.21.9-.35.1-.13.1-.35.1-.78v-1.94c0-.43 0-.65-.1-.78-.11-.14-.37-.21-.9-.35-1.95-.53-3.17-2.56-2.67-4.5.14-.53.21-.8.15-.95-.07-.16-.26-.27-.64-.48l-1.72-.98c-.37-.21-.56-.32-.72-.3-.17.03-.36.22-.74.59-1.45 1.46-3.87 1.46-5.33 0-.37-.37-.56-.56-.73-.59-.17-.02-.35.09-.72.3l-1.73.98c-.38.21-.57.32-.63.48-.07.15 0 .42.14.95.5 1.94-.72 3.98-2.67 4.5-.52.14-.78.21-.89.35-.1.13-.1.35-.1.78v1.94c0 .43 0 .65.1.78.11.14.37.21.89.35 1.95.53 3.17 2.56 2.67 4.5-.14.53-.21.8-.14.95.06.16.25.27.63.48l1.73.98c.37.21.55.32.72.3.17-.03.36-.22.73-.59 1.46-1.46 3.88-1.46 5.34 0 .37.37.56.56.73.59.17.02.35-.09.73-.3l1.72-.98c.38-.21.57-.32.64-.48.06-.15-.01-.42-.15-.95-.5-1.94.72-3.98 2.67-4.5Z"/>',
};
const icon = (name, size = 20, width = 1.8) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] ?? TAB_PATHS[name]}</svg>`;
const art = name => `<svg class="art" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${D.art[name]}</svg>`;

// ---------------------------------------------------------------- pieces of screens
const tabbar = (current = "Map") => `<nav class="tabbar" aria-label="Main">${["Map", "Feed", "Me", "Settings"].map(t => `<button type="button" class="tab ${t === current ? "is-on" : ""}" data-do="tab:${t}" data-press="tab" ${t === current ? 'aria-current="page"' : ""}>${icon(t, 22, 1.5)}<span>${t}</span></button>`).join("")}</nav>`;
const station = w => `<span class="station" style="background:${w.line}">${icon("train", 13)}${w.station}</span>`;
const card = (w, press = "card", action = "open") => `<li class="card-slot" data-walk="${w.id}"><button type="button" class="card" data-do="${action}:${w.id}" data-press="${press}"><span class="card-media">${art(w.art)}</span><span class="card-body"><b class="card-title">${w.name}</b><span class="card-meta">${w.area}, ${w.time}, ${w.cost}</span>${station(w)}</span></button></li>`;
const badge = n => `<b class="badge"><span>${n}</span></b>`;

/** New words in place of old: only the numbers that changed move, up when they grew and down when they fell. Never a count. */
function words(take, el, next, { at = 0, for: ms = DUR.quick, name = "The number that changed" } = {}) {
  const was = el.dataset.words ?? el.textContent; if (was === next) return;
  el.dataset.words = next;
  if (take.instant || take.phone.is === "today") { el.textContent = next; return; }
  const a = was.split(/(\s+)/), b = next.split(/(\s+)/), num = t => parseFloat(t.replace(/[^\d.]/g, ""));
  el.replaceChildren(...b.map((word, i) => {
    if (word === a[i] || !/\d/.test(word) || !/\d/.test(a[i] ?? "")) return document.createTextNode(word);
    const roll = html(`<span class="roll"><span>${word}</span><span aria-hidden="true">${a[i]}</span></span>`), way = num(word) >= num(a[i]) ? 1 : -1;
    take.move(roll.children[0], { opacity: 1, transform: "translateY(0px)" }, { from: { opacity: 0, transform: `translateY(${7 * way}px)` }, at, for: ms, name });
    take.move(roll.children[1], { opacity: 0, transform: `translateY(${-7 * way}px)` }, { from: { opacity: 1, transform: "translateY(0px)" }, at, for: DUR.answer, name });
    return roll;
  }));
  take.tidy(() => { if (el.dataset.words === next) el.textContent = next; });
}

// ---------------------------------------------------------------- lines
const lengthOf = points => points.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0, 0);
/** The part of a line between two fractions of its length (the app cuts a route the same way: lib/part-of-path.mjs). */
function part(points, from, to) {
  if (from <= 0 && to >= 1) return points;
  const all = lengthOf(points), a = all * Math.max(0, from), b = all * Math.min(1, to), out = []; let gone = 0;
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6, at = d => [by(p[0], q[0], (d - gone) / len), by(p[1], q[1], (d - gone) / len)];
    if (gone + len >= a && gone <= b) { if (!out.length) out.push(at(Math.max(a, gone))); out.push(gone + len <= b ? q : at(b)); }
    gone += len;
  }
  return out;
}
const near = (points, spot) => { // how far along a line (0…1) it passes closest to a spot
  let best = [Infinity, 0], gone = 0; const all = lengthOf(points) || 1;
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6;
    const t = Math.max(0, Math.min(1, ((spot[0] - p[0]) * (q[0] - p[0]) + (spot[1] - p[1]) * (q[1] - p[1])) / len ** 2)), d = Math.hypot(by(p[0], q[0], t) - spot[0], by(p[1], q[1], t) - spot[1]);
    if (d < best[0]) best = [d, (gone + t * len) / all]; gone += len;
  }
  return best[1];
};
const foot = (spot, a, b) => { if (!a || !b) return (a ?? b ?? spot).slice(); const t = Math.max(0, Math.min(1, ((spot[0] - a[0]) * (b[0] - a[0]) + (spot[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1))); return [by(a[0], b[0], t), by(a[1], b[1], t)]; };

class Route {
  constructor(map, points, { colour = "var(--route)", width = 6, faint = false, dashed = false, draft = false, under = false } = {}) {
    this.map = map; this.el = document.createElementNS("http://www.w3.org/2000/svg", "g"); this.el.setAttribute("class", `line ${faint ? "is-faint" : ""} ${dashed ? "is-dashed" : ""} ${draft ? "is-draft" : ""}`);
    this.el.innerHTML = `${faint ? "" : `<path class="casing" style="stroke-width:${width + 4}px"/>`}<path class="stroke" style="stroke:${colour};stroke-width:${width}px"/>`;
    under ? map.lines.prepend(this.el) : map.lines.append(this.el);
    this.stroke = this.el.querySelector(".stroke"); this.set(points);
  }
  set(points, from = 0, to = 1) { this.points = points; const cut = to <= from ? [] : part(points, from, to); const d = cut.length > 1 ? cut.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("") : ""; for (const path of this.el.children) path.setAttribute("d", d); }
  /** Draws itself from one end. */
  run(take, points, options = {}) { take.draw(options.key ?? "line", p => this.set(points, options.from ?? 0, by(options.start ?? 0, options.end ?? 1, p)), { for: DUR.large, name: "The line runs to it", ...options }); return this; }

  /** The thread itself. `stops` are [{ id, at }] in order. Every edit changes one stop: where it comes in, the line bends out
   *  to it; where it was, the line pulls straight. All the others stay on the line the whole time. It starts from the shape on
   *  screen, old bends included, so edits can follow each other at once. */
  string(take, stops, { name = "The line follows", moved, ...options } = {}) {
    const was = this.knots ?? stops, order = (list, but) => list.filter(s => s.id !== but).map(s => s.id).join(), at = new Map(stops.map(s => [s.id, s.at]));
    if (order(was) === order(stops)) moved = null; else moved ??= [...stops, ...was].find(s => order(was, s.id) === order(stops, s.id))?.id;
    const knots = (this.shape ?? was).map(k => ({ id: k.id, at: k.at, old: k.old || k.id === moved })), before = stops[stops.findIndex(s => s.id === moved) - 1]?.id;
    if (at.has(moved)) { const i = before ? knots.findIndex(k => k.id === before && !k.old) + 1 : 0; knots.splice(i, 0, { id: moved, at: foot(at.get(moved), knots[i - 1]?.at, knots[i]?.at) }); }
    const next = (i, step) => { for (let k = i + step; knots[k]; k += step) if (!knots[k].old) return at.get(knots[k].id); }, to = knots.map((k, i) => k.old ? foot(k.at, next(i, -1), next(i, 1)) : at.get(k.id));
    this.knots = stops;
    take.draw("line", p => { this.shape = p >= 1 ? stops : knots.map((k, i) => ({ ...k, at: [by(k.at[0], to[i][0], p), by(k.at[1], to[i][1], p)] })); this.set(this.shape.map(k => k.at)); }, { for: DUR.large, name, ...options });
  }
  remove() { this.el.remove(); }
}

// ---------------------------------------------------------------- the map
class CityMap {
  constructor(phone, { cam = { x: 200, y: -150, z: .3 }, names = true, h = null } = {}) {
    const c = D.city;
    this.phone = phone; this.pins = new Map(); this.h = h ?? phone.H;
    this.el = phone.put(`<div class="map" style="height:${this.h}px"><svg width="390" height="${this.h}" aria-hidden="true"><g class="world">
      <g class="parks">${c.parks.map(d => `<path d="${d}"/>`).join("")}</g><g class="greens">${c.greens.map(d => `<path d="${d}"/>`).join("")}</g>
      <g class="water">${c.water.map(d => `<path d="${d}"/>`).join("")}${c.ponds.map(d => `<path d="${d}"/>`).join("")}</g>
      <g class="lane-edges">${c.lanes.map(d => `<path d="${d}"/>`).join("")}</g><g class="street-edges">${c.streets.concat(c.bridges).map(d => `<path d="${d}"/>`).join("")}</g>
      <g class="lanes">${c.lanes.map(d => `<path d="${d}"/>`).join("")}</g><g class="streets">${c.streets.concat(c.bridges).map(d => `<path d="${d}"/>`).join("")}</g>
      <g class="glow"></g><g class="lines"></g></g></svg><div class="names"></div><div class="pins"></div></div>`);
    this.world = this.el.querySelector(".world"); this.lines = this.el.querySelector(".lines"); this.glow = this.el.querySelector(".glow"); this.pinLayer = this.el.querySelector(".pins");
    this.names = names ? c.names.map(n => { const el = html(`<span class="name is-${n.kind}">${n.name}</span>`); this.el.querySelector(".names").append(el); return { el, at: n.at }; }) : [];
    this.look(cam);
  }
  look(cam) {
    this.cam = { ...cam }; const { x, y, z } = cam;
    this.world.setAttribute("transform", `translate(${195 - x * z} ${this.h / 2 - y * z}) scale(${z})`);
    for (const { el, at } of [...this.names, ...this.pins.values()]) { const [px, py] = this.place(at); el.style.transform = `translate(${px.toFixed(2)}px, ${py.toFixed(2)}px)`; }
    this.onlook?.();
  }
  place([x, y], cam = this.cam) { return [(x - cam.x) * cam.z + 195, (y - cam.y) * cam.z + this.h / 2]; }
  /** The camera that shows all of `points` in the part of the map nothing covers. */
  fit(points, { top = 60, right = 44, bottom = 44, left = 44, max = 1.5 } = {}) {
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const z = Math.min((390 - left - right) / Math.max(1, x1 - x0), (this.h - top - bottom) / Math.max(1, y1 - y0), max);
    return { z, x: (x0 + x1) / 2 - ((left + 390 - right) / 2 - 195) / z, y: (y0 + y1) / 2 - ((top + this.h - bottom) / 2 - this.h / 2) / z };
  }
  /** The smallest move that brings a spot out from under whatever covers it, or null when it can be seen already. */
  nudge(at, { top = 70, right = 40, bottom = 60, left = 40 } = {}, cam = this.cam) {
    const [x, y] = this.place(at, cam), dx = Math.min(0, x - left) + Math.max(0, x - (390 - right)), dy = Math.min(0, y - top) + Math.max(0, y - (this.h - bottom));
    return dx || dy ? { ...cam, x: cam.x + dx / cam.z, y: cam.y + dy / cam.z } : null;
  }
  fly(take, to, options = {}) { const from = { ...this.cam }; take.draw("camera", p => this.look({ x: by(from.x, to.x, p), y: by(from.y, to.y, p), z: from.z * (to.z / from.z) ** p }), { for: DUR.map, ease: EASE.drawer, name: "The map moves", ...options }); }
  route(points, options) { return new Route(this, points, options); }
  pin(id, at, { n = "", kind = "stop", action = null, press = "pin", label = "" } = {}) {
    const el = html(`<div class="pin is-${kind}" data-pin="${id}">${action ? `<button type="button" class="pin-hit" data-do="${action}" data-press="${press}" aria-label="${label}"></button>` : ""}<i class="halo"></i><b class="disk"><span>${n}</span></b></div>`);
    this.pinLayer.append(el); const pin = { id, at, el, disk: el.querySelector(".disk"), halo: el.querySelector(".halo"), text: el.querySelector(".disk span"), n }; this.pins.set(id, pin);
    const [x, y] = this.place(at); el.style.transform = `translate(${x}px, ${y}px)`; return pin;
  }
  unpin(id) { this.pins.get(id)?.el.remove(); this.pins.delete(id); }
}

/** Walking time between two spots, as the app estimates it before Google has answered: straight there at 80 m a minute, and a bit. */
const minutes = (a, b) => Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.3 / 80));

/** cubic-bezier(x1, y1, x2, y2) as a function of time, for movements the lab works out itself. */
const cubic = (x1, y1, x2, y2) => t => { if (t <= 0) return 0; if (t >= 1) return 1; const at = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3; let [lo, hi] = [0, 1]; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; at(x1, x2, mid) < t ? lo = mid : hi = mid; } return at(y1, y2, (lo + hi) / 2); };
const drawer = cubic(.32, .72, 0, 1), out = cubic(.23, 1, .32, 1);

window.PARTS = { cubic, drawer, out, D, walk, by, icon, art, tabbar, station, card, badge, words, part, near, lengthOf, foot, CityMap, minutes };
})();
