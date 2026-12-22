"use strict";
(() => {
const { CityMap, walk, icon } = PARTS, { DUR, EASE } = LAB, w = walk("acorn-street-photo-walk");
const HEART = '<path d="M12 20.5s-7.5-4.6-7.5-10.6A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.5 2.8c0 6-7.5 10.6-7.5 10.6z"/>';

LAB.scene({
  id: "save", group: 1, title: "Saving a walk",
  lead: "Saving should feel like keeping something. ontheway already has a lovely idea for it: a saved walk is drawn in rose on the map. Today you can hardly see that happen, because the map jumps at the same moment.",
  today: "The heart pops for 320 ms and a ring bursts for 450. Behind it the live map throws away the walk's lines and pins, draws new ones and re-frames itself, one zoom step out. Saving a walk moves the map from under you.",
  change: "The heart fills. The walk on the map turns rose where it lies. Nothing jumps. The very first time, and only then, the walk's own line comes off the map as a small keepsake and tells you where it went.",
  tries: ["Tap the heart, then take it back halfway.", "Choose The first save, then save twice.", "Look at the map in Today when you tap."],
  versions: [
    { id: "today", name: "Today", note: "A pop, a burst, and the map jumps." },
    { id: "rose", name: "Turns rose in place", pick: true, note: "The heart fills, the walk is rose at once, the map holds still." },
    { id: "first", name: "The first save", note: "Recommended once per person: the line becomes a keepsake that says where to find it." },
  ],
  compare: ["today", "rose", "first"],
  demo: [["heart", undefined, 1500], ["heart", undefined, 1100], ["heart", undefined, 1300]],
  spec: [["Heart fills", "160 ms, from 86% to full size, no overshoot"], ["Walk turns rose", "at once. Crossing from blue to rose would pass through purple, which ontheway doesn't use"], ["Pins", "their ring turns with the line"], ["Camera", "never moves"], ["Taking it back", "the heart empties in 150 ms, the walk is blue at once"], ["First save ever", "line to keepsake 340 ms, stays 4 s or until touched"], ["Said aloud", "Saved. It's in Me, under Saved and next."], ["Less motion", "the heart fades in 160 ms, the keepsake fades in"]],
  build(p) {
    const today = p.is === "today", map = new CityMap(p), fitted = map.fit(w.path, { top: 90, bottom: 262, left: 62, right: 62 }); map.look(fitted);
    const line = map.route(w.path), pins = w.stops.map((s, i) => map.pin(i, s.at, { n: i + 1 }));
    p.put(`<section class="sheet" style="height:246px"><div class="handle"></div><span class="link back">${icon("arrowLeft", 17)}All walks</span><div class="title-row"><h2>${w.name}</h2><button type="button" class="round" data-press="round" aria-label="Share">${icon("share", 19)}</button><button type="button" class="round heart" data-do="heart" data-press="${today ? "" : "round"}" aria-pressed="false" aria-label="Save"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">${HEART}<g class="full">${HEART}</g></svg><i class="burst"></i></button></div><p class="facts">4 stops, ${w.time}, ${w.cost}, ${w.miles} mi walk</p></section>`);
    p.put(`<div class="bar"><button type="button" class="secondary" data-press="btn">Modify</button><button type="button" class="primary" data-press="btn">Start walk</button></div>`);
    const heart = p.$(".heart"), full = p.$(".full"), burst = p.$(".burst"), status = p.put(`<p class="sr" role="status"></p>`); let saved = false, taught = false, note = null;
    const seen = line.stroke, bbox = () => { const pts = w.path.map(a => map.place(a)), xs = pts.map(a => a[0]), ys = pts.map(a => a[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), pts }; };

    function keepsake(take) { // the walk's own line, lifted off the map and set down small
      const b = bbox(), size = 44, k = Math.min(size / b.w, size / b.h);
      note = p.put(`<div class="keepsake"><span class="kept-art"><svg viewBox="0 0 ${b.w} ${b.h}" width="${b.w * k}" height="${b.h * k}" overflow="visible" aria-hidden="true"><g><path d="${b.pts.map((a, i) => `${i ? "L" : "M"}${(a[0] - b.x).toFixed(1)} ${(a[1] - b.y).toFixed(1)}`).join("")}" vector-effect="non-scaling-stroke"/></g></svg></span><span><b>Saved</b><small>It's in Me, under Saved and next.</small></span></div>`);
      const svg = note.querySelector("svg"), to = p.box(svg);
      take.move(note, { opacity: 1 }, { from: { opacity: 0 }, at: 100, for: DUR.quick, ease: "ease", name: "The note appears", calm: "keep" });
      const flight = p.put(`<svg class="flight" width="390" height="${p.H}" aria-hidden="true">${svg.innerHTML}</svg>`); svg.style.visibility = "hidden"; // moved inside its drawing, so the line stays 4 px thick
      take.move(flight.firstElementChild, { transform: `translate(${to.x}px, ${to.y}px) scale(${k})` }, { from: { transform: `translate(${b.x}px, ${b.y}px) scale(1)` }, at: 50, for: DUR.large, ease: EASE.drawer, name: "Its line becomes a keepsake" }).move(flight, { opacity: 1 }, { from: { opacity: 0 }, at: 50, for: DUR.answer, ease: "ease", name: "Its line becomes a keepsake" });
      take.flip("land", 50 + DUR.large, () => { flight.style.visibility = "hidden"; svg.style.visibility = "visible"; }, () => { flight.style.visibility = "visible"; svg.style.visibility = "hidden"; }).tidy(() => flight.remove());
    }
    return { do: { heart() {
      const take = p.start("heart"), rose = "var(--favorite)"; saved = !saved; heart.setAttribute("aria-pressed", saved); status.textContent = saved ? "Saved. It's in Me, under Saved and next." : "Taken off your saved walks.";
      if (note) { const old = note; note = null; take.move(old, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "The note leaves" }).tidy(() => old.remove()); }
      if (today) {
        full.style.opacity = saved ? 1 : 0; if (saved) { take.move(full, { transform: "scale(1)" }, { from: { transform: "scale(.6)" }, via: [{ transform: "scale(1.18)", offset: .55 }], for: 320, name: "The heart pops" }); take.move(burst, { opacity: 0, transform: "scale(1.7)" }, { from: { opacity: .8, transform: "scale(.7)" }, for: 450, ease: EASE.builtIn, name: "A ring bursts" }); }
        seen.style.stroke = saved ? rose : "var(--route)"; map.look(saved ? { ...fitted, z: fitted.z * .5 } : fitted); return; // as recorded: lines and pins remade, camera cut one zoom step out
      }
      take.move(full, { opacity: saved ? 1 : 0 }, { for: saved ? DUR.quick : DUR.exit, ease: "ease", name: saved ? "The heart fills" : "The heart empties", calm: "keep" }); if (saved) take.move(full, { transform: "scale(1)" }, { from: { transform: "scale(.86)" }, for: DUR.quick, name: "The heart fills" });
      seen.style.stroke = saved ? rose : "var(--route)"; pins.forEach(pin => pin.disk.style.setProperty("--stop-ring", saved ? rose : "var(--route)")); // at once: between blue and rose lies purple
      if (p.is === "first" && saved && !taught) { taught = true; keepsake(take); }
    } } };
  },
});
})();
