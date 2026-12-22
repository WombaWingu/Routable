"use strict";
(() => {
const { CityMap, walk, words, minutes, cubic } = PARTS, { DUR, EASE } = LAB, w = walk("acorn-street-photo-walk"), icon = PARTS.icon;
const PITCH = 64, START = w.stops.map((s, i) => ({ id: "cals"[i], name: s.name.replace("Massachusetts ", ""), at: s.at }));
const POOL = { pond: { id: "pond", name: "Frog Pond", at: [557, -177] }, pizza: { id: "pizza", name: "Scrappie's Pizzeria", at: [195, -306] } }, PLACE = { pond: 9, pizza: 1 }; // where the app puts them: at the end, or on the way
const LIFTED = "0 10px 26px rgba(27, 42, 74, 0.24)", FLAT = "0 0 0 rgba(27, 42, 74, 0)";

function editor(p) {
  const today = p.is === "today", table = p.is === "table", live = p.is === "live", map = new CityMap(p, { h: 300 }), say = kind => today ? "" : kind;
  let stops = START.slice(), gone = null, held = null;
  const frame = () => map.fit(stops.map(s => s.at), { top: 56, bottom: 56, left: 96, right: 56 }); map.look(frame());
  const route = map.route(stops.map(s => s.at), { draft: true }); route.knots = stops;
  const pinFor = (s, n) => { const pin = map.pin(s.id, s.at, { n, action: `add:${s.id}`, press: "pin", label: n ? s.name : `Add ${s.name}` }); if (!n) { pin.el.classList.add("is-maybe"); pin.text.textContent = "+"; } if (POOL[s.id]) pin.el.append(LAB.html(`<span class="pin-name">${s.name}</span>`)); return pin; };
  stops.forEach((s, i) => pinFor(s, i + 1)); Object.values(POOL).forEach(s => pinFor(s, 0));
  p.put(`<section class="sheet edit"><p class="editing">Modifying ${w.name}</p><p class="total"></p><ol class="rows"></ol></section>`);
  const save = p.put(`<div class="bar"><button type="button" class="secondary" data-press="btn">Cancel</button><button type="button" class="primary" disabled data-press="btn">No changes yet</button></div>`).lastElementChild;
  const list = p.$(".rows"), rows = new Map(); let toast = null;
  const row = s => { const el = LAB.html(`<li class="erow"><span class="leg">${icon("route", 13)}<span class="leg-min"></span></span><div class="erow-in"><b class="badge" data-arg="${s.id}"><span>0</span></b><b class="erow-name">${s.name}</b><button type="button" data-do="up:${s.id}" data-press="${say("round")}" aria-label="Move ${s.name} up">${icon("chevronUp", 17)}</button><button type="button" data-do="down:${s.id}" data-press="${say("round")}" aria-label="Move ${s.name} down">${icon("chevronDown", 17)}</button><button type="button" class="off" data-do="remove:${s.id}" data-press="${say("round")}" aria-label="Remove ${s.name}">${icon("close", 17)}</button></div></li>`); rows.set(s.id, el); list.append(el); p.drag(el.querySelector(".badge"), "row", hand); return el; };

  const useful = (id, dir) => p.focus([dir, dir === "up" ? "down" : "up"].map(d => rows.get(id)?.querySelector(`[data-do^="${d}"]`)).find(b => b && !b.disabled)); // the arrow you pressed, or its twin once the stop is at the end
  /** Rows, numbers, walking times and totals, for the order as it is now. */
  function arrange(take, { at = 0, ms = DUR.base, skip = null, name = "Rows make room" } = {}) {
    stops.forEach((s, i) => {
      const el = rows.get(s.id), leg = el.querySelector(".leg");
      if (s.id !== skip) take.move(el, { transform: `translateY(${i * PITCH}px)` }, { at, for: ms, name });
      words(take, el.querySelector(".badge span"), String(i + 1), { at, name: "Numbers that changed" }); if (!held) leg.style.opacity = i ? 1 : 0; if (i) words(take, leg.querySelector(".leg-min"), `${minutes(stops[i - 1].at, s.at)} min walk`, { at, name: "Numbers that changed" });
      el.querySelector('[data-do^="up"]').disabled = !i; el.querySelector('[data-do^="down"]').disabled = i === stops.length - 1;
    });
    total(take, at);
  }
  function total(take, at = 0) {
    words(take, p.$(".total"), `${stops.length} stops, about ${stops.reduce((sum, s, i) => i ? sum + minutes(stops[i - 1].at, s.at) : 0, 0)} min walking`, { at, name: "Numbers that changed" });
    const changed = stops.map(s => s.id).join() !== "c,a,l,s", say = on => { save.disabled = !on; save.textContent = on ? "Save changes" : "No changes yet"; };
    if (changed === save.disabled) today ? say(changed) : take.flip("save", at, () => say(changed), () => say(!changed));
  }
  const number = (take, at = 0, skip) => stops.forEach((s, i) => { const pin = map.pins.get(s.id); if (s.id !== skip && !pin.el.classList.contains("is-maybe")) words(take, pin.text, String(i + 1), { at, name: "Numbers that changed" }); });
  /** What the live map does today after any edit: lines and pins thrown away, made again, and the map re-framed. */
  function remake() { route.set(stops.map(s => s.at)); route.knots = stops; route.shape = null; stops.forEach((s, i) => { const pin = map.pins.get(s.id) ?? pinFor(s, i + 1); pin.el.classList.remove("is-maybe"); pin.text.textContent = i + 1; }); for (const [id, pin] of [...map.pins]) if (!stops.some(s => s.id === id)) { if (POOL[id]) { pin.el.classList.add("is-maybe"); pin.text.textContent = "+"; } else map.unpin(id); } map.look(frame()); }
  const say_off = (take, name) => { toast?.remove(); toast = p.put(`<div class="offnote" role="status"><span>${name} is off the walk</span><button type="button" data-do="undo" data-press="link">Undo</button></div>`); if (!today) take.move(toast, { opacity: 1, transform: "translateY(0px)" }, { from: { opacity: 0, transform: "translateY(8px)" }, name: "Undo is offered", calm: "fade" }); };
  const hush = take => { if (!toast) return; const old = toast; toast = null; if (today) return old.remove(); take.move(old, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "Undo leaves" }).tidy(() => old.remove()); };

  function join(take, s, i) { // a stop comes onto the walk: added, put in between, or brought back
    const end = i >= stops.length; stops = stops.slice(); stops.splice(i, 0, s); hush(take); i = stops.indexOf(s);
    const el = row(s); el.style.transform = `translateY(${i * PITCH}px)`;
    if (today) { arrange(take); remake(); take.move(el, { opacity: 1, transform: `translateY(${i * PITCH}px)` }, { from: { opacity: 0, transform: `translateY(${i * PITCH + 10}px)` }, for: DUR.moderate, name: "The new row comes in", calm: "fade" }).move(el.firstElementChild.nextElementSibling, { backgroundColor: "rgba(10,127,149,0)" }, { from: { backgroundColor: "rgba(10,127,149,.2)" }, for: 900, ease: "ease", name: "The new row glows", calm: "keep" }); return; }
    const pin = map.pins.get(s.id) ?? pinFor(s, 0), land = end ? 200 : 150; pin.el.style.zIndex = 3;
    if (table) { // set down like a pin on a paper map, then the whole route is drawn over
      pin.el.classList.remove("is-maybe"); pin.text.textContent = i + 1; take.move(pin.disk, { transform: "translateY(0px) scale(1)" }, { from: { transform: "translateY(-64px) scale(1.25)" }, for: 460, ease: LAB.spring(.5, 0, 10), name: "The pin is dropped" });
      route.run(take, stops.map(x => x.at), { at: 300, for: 700, name: "The whole line draws again" }); route.knots = stops; route.shape = null; number(take, 160);
    } else {
      route.string(take, stops, { for: DUR.large, name: end ? "The line runs on to it" : "The line bends to take it in" });
      take.flip("land", land, () => { pin.el.classList.remove("is-maybe"); pin.text.textContent = pin.text.dataset.words = String(i + 1); }, () => { pin.el.classList.add("is-maybe"); pin.text.textContent = "+"; });
      take.move(pin.disk, { transform: "scale(1)" }, { from: { transform: "scale(1)" }, via: [{ transform: "scale(.8)", offset: .01 }], at: land, for: DUR.quick, name: "It takes its number" }); number(take, land, s.id);
    }
    arrange(take, { skip: s.id });
    take.move(el, { opacity: 1, transform: `translateY(${i * PITCH}px)` }, { from: { opacity: 0, transform: `translateY(${i * PITCH + 8}px)` }, at: 50, name: "Its row opens", calm: "fade" });
  }

  function restring(take, moved, at = 0) { if (today) { p.instant || !at ? remake() : take.flip("remake", at, remake, () => {}); return; } route.string(take, stops, { at, moved, name: "The line lets go of it there and fetches it here" }); number(take, at); }

  // dragging a number
  const lift = (take, id, on) => { const el = rows.get(id); el.style.zIndex = on ? 5 : ""; const how = { for: on ? DUR.answer : DUR.quick, name: on ? "It lifts under the finger" : "It's set down" }; take.move(el.querySelector(".erow-in"), { transform: on ? "scale(1.03)" : "scale(1)" }, how).move(el.querySelector(".erow-in"), { boxShadow: on ? LIFTED : FLAT }, { ...how, calm: "keep" }); legs(take, on ? id : null); };
  const legs = (take, carried, at = 0) => stops.forEach((s, i) => take.move(rows.get(s.id).querySelector(".leg"), { opacity: !i || (carried && (!today || s.id === carried)) ? 0 : 1 }, { at, for: DUR.quick, ease: "ease", name: carried ? "Walking times step back" : "They return, worked out again" }));
  const place = (id, i) => { const s = stops.find(x => x.id === id), rest = stops.filter(x => x.id !== id); rest.splice(i, 0, s); stops = rest; };
  const hand = {
    start(id) { if (!rows.has(id)) return; const el = rows.get(id), take = p.start("lift"); held = { id, y: new DOMMatrix(getComputedStyle(el).transform).m42, before: stops }; el.__moves?.transform?.cancel(); lift(take, id, true); }, // caught where it is, even on its way somewhere
    move(dx, dy) { if (!held) return; const end = (stops.length - 1) * PITCH, y = held.y + dy, soft = y < 0 ? y * .2 : y > end ? end + (y - end) * .2 : y, i = Math.max(0, Math.min(stops.length - 1, Math.round(y / PITCH))); rows.get(held.id).style.transform = `translateY(${soft}px)`; if (stops[i].id !== held.id) { place(held.id, i); const take = p.start("pass"); arrange(take, { skip: held.id, name: "Neighbours make way" }); if (live) { route.string(take, stops, { for: 240, moved: held.id, name: "The line follows at every step" }); number(take); } } },
    end(vx, vy, cancelled) { if (!held) return; const { id, before } = held; held = null; if (cancelled) stops = before; const moved = before.map(s => s.id).join() !== stops.map(s => s.id).join(), take = p.start("set down"); lift(take, id, false); arrange(take, { name: "It goes to its place" }); if (moved && !live) restring(take, id); if (cancelled && live) route.string(take, stops, { moved: id }); },
  };
  stops.forEach(row); arrange(Object.assign(p.start("open"), { instant: true })); p.take = null;
  const finger = p.put(`<i class="finger" style="opacity:0"></i>`), curve = cubic(.45, .05, .3, 1);

  return { do: {
    add(id) { if (stops.length >= 5 || stops.some(s => s.id === id) || !POOL[id]) return; join(p.start("add"), POOL[id], Math.min(PLACE[id], stops.length)); gone = null; },
    remove(id) {
      if (stops.length <= 2) return; const i = stops.findIndex(s => s.id === id), s = stops[i], take = p.start("remove"), el = rows.get(id), pin = map.pins.get(id); if (i < 0) return;
      gone = { s, i }; stops = stops.filter(x => x !== s); rows.delete(id); say_off(take, s.name); p.focus(toast.querySelector("button"));
      if (today) { el.remove(); arrange(take); remake(); return; }
      take.move(el, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "Its row goes" }).tidy(() => el.remove()); el.inert = true; arrange(take, { name: "The rows close up" });
      if (table) { take.move(pin.disk, { transform: "translateY(-50px) scale(1.2)", opacity: 0 }, { for: DUR.base, name: "The pin is pulled out" }).tidy(() => { pin.disk.style.transform = ""; pin.disk.style.opacity = ""; }); route.run(take, stops.map(x => x.at), { at: 120, for: 700, name: "The whole line draws again" }); route.knots = stops; route.shape = null; }
      else route.string(take, stops, { for: DUR.moderate, name: "The line pulls straight" });
      if (POOL[id]) take.restyle(pin.disk, () => { pin.el.classList.add("is-maybe"); pin.text.textContent = "+"; }, ["backgroundColor", "color", "boxShadow"], { name: "It's a suggestion again" }); else { take.move(pin.el, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "Its pin goes" }); map.pins.delete(id); take.tidy(() => pin.el.remove()); }
      number(take);
    },
    undo() { if (!gone) return; const { s, i } = gone; gone = null; join(p.start("undo"), s, i); p.focus(rows.get(s.id).querySelector(".off")); },
    up(id) { const i = stops.findIndex(s => s.id === id); if (i < 1) return; place(id, i - 1); const take = p.start("up"); arrange(take, { name: "The rows trade places" }); restring(take, id); useful(id, "up"); },
    down(id) { const i = stops.findIndex(s => s.id === id); if (i < 0 || i > stops.length - 2) return; place(id, i + 1); const take = p.start("down"); arrange(take, { name: "The rows trade places" }); restring(take, id); useful(id, "down"); },
    /** The same drag, rehearsed, so it can be replayed and scrubbed: "s:1" carries State House to second place. */
    carry(arg) {
      const [id, to] = arg.split(":"), from = stops.findIndex(s => s.id === id), order = stops.slice(), n = Math.abs(to - from), dir = Math.sign(to - from); if (from < 0 || !n) return;
      const take = p.start("carry"), el = rows.get(id), LIFT = DUR.answer, GO = 300 + n * 150, OFF = LIFT + GO, END = OFF + DUR.quick, time = e => { let [a, b] = [0, 1]; for (let k = 0; k < 20; k++) { const m = (a + b) / 2; curve(m) < e ? a = m : b = m; } return LIFT + a * GO; };
      const cross = Array.from({ length: n }, (_, k) => time((k + .5) / n)), badge = el.querySelector(".badge span"), y0 = from * PITCH, y1 = to * PITCH, top = 300 + 76 - 24 + 26; el.style.zIndex = 5;
      take.move(el.querySelector(".leg"), { opacity: 0 }, { for: DUR.quick, ease: "ease" }); place(id, +to);
      cross.forEach((at, k) => { const other = order[from + dir * (k + 1)], i = from + dir * k; take.move(rows.get(other.id), { transform: `translateY(${i * PITCH}px)` }, { at, for: DUR.base, name: "Neighbours make way" }); if (!today) words(take, rows.get(other.id).querySelector(".badge span"), String(i + 1), { at, name: "Numbers that changed" }); });
      take.draw("carry", q => { const t = q * END, y = t < LIFT ? y0 : t < OFF ? y0 + (y1 + dir * 9 - y0) * curve((t - LIFT) / GO) : y1 + dir * 9 * (1 - PARTS.out((t - OFF) / DUR.quick)), k = cross.filter(c => t >= c).length; el.style.transform = `translateY(${y}px)`; if (!today) { badge.textContent = from + dir * k + 1; badge.dataset.words = badge.textContent; } finger.style.opacity = t > 20 && t < OFF ? 1 : 0; finger.style.transform = `translate(31px, ${top + y}px)`; el.style.zIndex = t < END ? 5 : ""; }, { for: END, ease: "linear", name: "You carry it", calm: "keep", cut: next => { finger.style.opacity = 0; if (rows.has(id)) lift(next, id, false); } });
      for (const [to, rest, up, calm] of [["transform", "scale(1)", "scale(1.03)", "cut"], ["boxShadow", FLAT, LIFTED, "keep"]]) take.move(el.querySelector(".erow-in"), { [to]: rest }, { from: { [to]: rest }, via: [{ [to]: up, offset: DUR.answer / END }, { [to]: up, offset: OFF / END }], for: END, ease: "linear", name: "It lifts, and is set down", calm });
      if (today) take.flip("remake", OFF, () => { arrange(Object.assign(new take.constructor(p, ""), { instant: true })); remake(); }, () => { route.set(order.map(s => s.at)); });
      else {
        if (live) { const orders = cross.map((_, k) => { const o = order.filter(s => s.id !== id); o.splice(from + dir * (k + 1), 0, order[from]); return o; }), points = t => cross.reduce((shape, c, k) => { const e = PARTS.drawer((t - c) / 240); return e <= 0 ? shape : shape.map((a, i) => [a[0] + (orders[k][i].at[0] - a[0]) * e, a[1] + (orders[k][i].at[1] - a[1]) * e]); }, order.map(s => s.at)); take.draw("line", q => route.set(points(q * (cross.at(-1) + 240))), { for: cross.at(-1) + 240, ease: "linear", name: "The line follows at every step" }); route.knots = stops; route.shape = null; number(take, cross.at(-1)); }
        else restring(take, id, OFF);
        stops.forEach((s, i) => { const el = rows.get(s.id); if (i) words(take, el.querySelector(".leg-min"), `${minutes(stops[i - 1].at, s.at)} min walk`); el.querySelector('[data-do^="up"]').disabled = !i; el.querySelector('[data-do^="down"]').disabled = i === stops.length - 1; });
        stops.forEach((s, i) => take.move(rows.get(s.id).querySelector(".leg"), { opacity: i ? 1 : 0 }, { from: { opacity: 1 }, via: [{ opacity: 0, offset: DUR.quick / (OFF + DUR.quick) }, { opacity: 0, offset: OFF / (OFF + DUR.quick) }], for: OFF + DUR.quick, ease: "linear", name: "Walking times step back, then return", calm: "keep" }));
        total(take, OFF);
      }
    },
  } };
}

LAB.scene({
  id: "add", group: 2, title: "Adding, removing, undoing a stop",
  lead: "This is where someone makes a walk their own. The line on the map is the walk, so when a stop joins, the line should go and fetch it.",
  today: "The list handles it well: the new row comes in and its neighbours move over. The map doesn't. Every edit throws away the whole route, makes it again and re-frames the view, so you can't see what your change did.",
  change: "The line runs on from your last stop, or bends to take in a stop on the way. Take one off and the line pulls straight; undo, and it goes back. The map keeps its place, and only the times that changed move.",
  tries: ["Tap a plus on the map. Then take the stop off again with its cross.", "Add Scrappie's Pizzeria and watch the line bend between 1 and 2.", "Remove, undo, remove again, faster than it can finish."],
  versions: [
    { id: "today", name: "Today", note: "The map is thrown away and drawn again." },
    { id: "thread", name: "The line joins it", pick: true, note: "The line runs on, bends, or pulls straight. The map holds still." },
    { id: "table", name: "Pin first, then the whole line", note: "The pin is dropped and the route is redrawn from the start. Charming once; a second of waiting each time." },
  ],
  compare: ["today", "thread"],
  demo: [["add", "pond", 1100], ["remove", "pond", 1000], ["add", "pizza", 1200], ["remove", "l", 1100], ["undo", undefined, 1200]],
  spec: [["Added at the end", "line runs on from the last stop, 340 ms, thread curve"], ["Its number", "lands at 200 ms, 160 ms"], ["Put in between", "line bends out to it, 340 ms"], ["Removed", "row out in 100 ms, line pulls straight in 280 ms"], ["Undo", "the same movement back. Focus is on it as soon as a stop goes"], ["Rows", "make room in 200 ms, all together"], ["Times and totals", "only those that changed, 160 ms"], ["Camera", "still, unless the new stop is out of sight: then one 420 ms move"], ["While you plan", "straight dashes, as today: no path is asked for until you save"], ["Saved", "the real path draws once over the dashes, 900 ms, as today in 1,100"], ["Less motion", "line and rows change at once, the new row fades in"]],
  build: editor,
});
LAB.scene({
  id: "reorder", group: 2, title: "Changing the order",
  lead: "Dragging a stop up the list should feel like moving beads on a string. The list is under your thumb; the map tells you, once, what the new order means on the ground.",
  today: "The drag itself is good: the row lifts, neighbours make way in 200 ms. On letting go the map is remade and re-framed in one step, and the numbers all change at once.",
  change: "Same drag, with the number on the row changing as you pass each neighbour. When you let go, the line lets go of that one stop in its old place and fetches it in its new one. It never leaves the others.",
  tries: ["Drag a number up or down the list.", "Let go between two rows.", "Compare with the version where the map follows every step."],
  versions: [
    { id: "today", name: "Today", note: "A good drag, and a map that starts over." },
    { id: "thread", name: "Re-strung once", pick: true, note: "The line moves when you've decided, not while you're deciding." },
    { id: "live", name: "Re-strung at every step", note: "The line follows as you pass each neighbour. Vivid, but it pulls the eye off your thumb." },
  ],
  compare: ["today", "thread"],
  demo: [["carry", "s:1", 1900], ["down", "s", 900], ["carry", "c:3", 2100]],
  spec: [["Lift", "100 ms: scale 1.03 and a shadow"], ["Following", "one to one; a fifth past the ends"], ["Neighbours", "200 ms, ease-out, each as you pass its middle"], ["Numbers", "change as you pass"], ["Walking times", "step back in 160 ms while you carry, return worked out again"], ["Letting go", "160 ms to its place"], ["Line", "once, 340 ms: off the stop's old place and on at its new one, all other stops still on it"], ["Cancelled", "back to where it was, 200 ms, line untouched"], ["Up and down buttons", "rows trade places in 200 ms, same line movement; at the end, focus goes to the other arrow"], ["Less motion", "the finger still leads; rows and line change at once"]],
  build: editor,
});
})();
