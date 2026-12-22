"use strict";
(() => {
const { CityMap, walk, drawer } = PARTS, { DUR, EASE } = LAB, w = walk("acorn-street-photo-walk");
const UP = 286, FALL = DUR.large, CATCH = 110, HOLD = 330, PUSH = -150; // the rehearsed finger: catches the sheet 110 ms into its fall, pushes up 150 px in 330 ms, lets go

LAB.scene({
  id: "sheet", group: 1, title: "Catching the sheet",
  lead: "A sheet that moves by itself is a promise that you can also move it. If your finger lands on it mid-way, it has to be in your hand at that instant.",
  today: "While you walk, the sheet ignores a finger that lands during its 340 ms move. In the recording the finger went up 96 px while the sheet went on falling, then hopped 19 px towards it. From its low place it only ever follows a fifth of the way.",
  change: "The sheet can be caught at any moment, from exactly where it is on screen. It follows the finger one to one, pushes back softly past its ends, and when you let go it carries on at your speed to the nearer place.",
  tries: ["Tap the handle, then grab the sheet while it's still moving.", "Flick it up from low down: speed counts, not only distance.", "Pull it past its top."],
  versions: [
    { id: "today", name: "Today", note: "The grab is ignored until the move ends. Then a hop, and a fifth of the way." },
    { id: "caught", name: "Caught", pick: true, note: "In your hand from the first frame. No overshoot when it settles." },
    { id: "bounce", name: "Caught, with bounce", note: "The same, but a large panel wobbles at the end. Lively, and it hides the words for longer." },
  ],
  compare: ["today", "caught"],
  demo: [["rehearse", undefined, 1500], ["handle", undefined, 800], ["handle", undefined, 800]],
  spec: [["Finger down", "stop where it is on screen, no jump"], ["Finger moving", "one to one, no easing"], ["Past the ends", "a fifth of the finger's distance"], ["Letting go", "a spring without overshoot that starts at the finger's speed"], ["Where to", "where 200 ms more of that speed would take it"], ["How long it takes", "by distance, 200 to 420 ms"], ["Handle tapped", "340 ms, sheet curve"], ["Map", "holds still while the sheet moves; one nudge after, only if your next stop is covered"], ["Less motion", "the finger still leads; letting go is a 160 ms fade to rest"]],
  build(p) {
    const map = new CityMap(p), LOW = p.H - 156; map.look(map.fit(w.path, { top: 70, bottom: p.H - UP + 30, left: 62, right: 62 }));
    map.route(w.path); w.stops.forEach((s, i) => map.pin(i, s.at, { n: i + 1 }));
    const sheet = p.put(`<section class="sheet grab" style="top:0;bottom:-200px;transform:translateY(${UP}px)"><button type="button" class="handle" data-do="handle" aria-label="Show less"></button><div class="title-row"><h2>${w.stops[0].name}</h2></div><p class="facts">Your next stop</p><div class="steps">${w.stops.map((s, i) => `${i ? "<i></i>" : ""}<b class="${i ? "" : "is-on"}">${i + 1}</b>`).join("")}</div><div class="post-art">${PARTS.art("storefronts")}</div><p class="say">${w.stops[0].note}</p></section>`);
    p.put(`<div class="bar"><button type="button" class="link end" data-press="link">End</button><button type="button" class="primary" data-press="btn">I'm here</button></div>`);
    const finger = p.put(`<i class="finger" style="opacity:0"></i>`), at = y => { sheet.style.transform = `translateY(${y}px)`; }, now = () => new DOMMatrix(getComputedStyle(sheet).transform).m42;
    const soft = y => y < UP ? UP - (UP - y) * .2 : y > LOW ? LOW + (y - LOW) * .2 : y; let rest = UP, y0 = 0, gone = 0, t0 = 0;
    const settle = (from, v, take) => { // v in px per ms
      const to = from + v * 200 < (UP + LOW) / 2 ? UP : LOW, ms = Math.min(DUR.map, Math.max(DUR.base, Math.abs(to - from) * 1.5)), speed = to === from ? 0 : Math.max(-3, Math.min(14, v * ms / (to - from)));
      rest = to; take.move(sheet, { transform: `translateY(${to}px)` }, { from: { transform: `translateY(${from}px)` }, for: p.is === "bounce" ? ms * 1.6 : ms, ease: p.is === "bounce" ? LAB.spring(.55, speed, 9) : LAB.spring(1, speed), name: "It carries on and settles", calm: "fade" });
    };
    // today's rules (app/page.jsx, dragWalkSheet): the inline transform is written, but a running animation covers it
    const shift = d => d > 0 ? (rest === LOW ? d * .2 : d) : Math.max(-24, d * .2);
    p.drag(sheet, "sheet", {
      start() { gone = 0; t0 = performance.now(); if (p.is === "today") return; y0 = now(); sheet.__moves?.transform?.cancel(); p.drawing.get("sheet")?.stop(); at(y0); },
      move(dx, dy) { gone = dy; at(p.is === "today" ? rest + shift(dy) : soft(y0 + dy)); },
      end(vx, vy) {
        if (p.is !== "today") return settle(now(), vy, p.start("let go"));
        const v = gone / Math.max(1, performance.now() - t0), low = rest === LOW; if (low ? gone < -24 || v < -.11 : gone > 64 || v > .11) rest = low ? UP : LOW;
        p.start("let go").move(sheet, { transform: `translateY(${rest}px)` }, { for: rest === UP ? DUR.large : DUR.base, ease: EASE.drawer, name: "It goes to the other height" });
      },
    });

    // the rehearsal: one finger, the same for every version, so the difference can be scrubbed
    const fall = t => UP + (LOW - UP) * drawer(t / FALL), hand = t => t < CATCH ? 0 : PUSH * Math.min(1, (t - CATCH) / HOLD), END = 1000, y1 = fall(CATCH), OFF = CATCH + HOLD, speed = PUSH / HOLD * 1000;
    const spring = (from, to, t) => { const s = t / 1000, x0 = from - to; if (p.is !== "bounce") { const k = 24; return to + (x0 + (speed + k * x0) * s) * Math.exp(-k * s); } const k = 20, z = .5, d = k * Math.sqrt(1 - z * z); return to + Math.exp(-z * k * s) * (x0 * Math.cos(d * s) + (speed + z * k * x0) / d * Math.sin(d * s)); };
    const low = t => LOW + Math.max(-24, hand(t) * .2);
    const rehearsed = t => t >= END ? UP : p.is === "today" ? (t < FALL ? fall(t) : t < OFF ? low(t) : low(OFF) + (UP - low(OFF)) * drawer((t - OFF) / FALL)) : t < CATCH ? fall(t) : t < OFF ? y1 + hand(t) : spring(y1 + PUSH, UP, t - OFF);
    return { do: {
      handle() { const take = p.start("handle"); rest = rest === UP ? LOW : UP; take.move(sheet, { transform: `translateY(${rest}px)` }, { for: DUR.large, ease: EASE.drawer, name: rest === LOW ? "The sheet goes down" : "The sheet comes up", calm: "fade" }); },
      rehearse() {
        const take = p.start("rehearse"); rest = UP;
        take.draw("sheet", q => { const t = q * END, on = t >= CATCH - 30 && t <= OFF; at(rehearsed(t)); finger.style.opacity = on ? 1 : 0; finger.style.transform = `translate(195px, ${y1 + 24 + hand(t)}px)`; }, { for: END, ease: "linear", name: "A finger catches it 110 ms into its fall", calm: "keep", cut: () => { finger.style.opacity = 0; } });
      },
    } };
  },
});
})();
