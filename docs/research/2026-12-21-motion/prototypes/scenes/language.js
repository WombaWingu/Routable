"use strict";
(() => {
const { CityMap, walk, icon, art, words, D } = PARTS, { DUR, EASE, spring } = LAB, w = walk("acorn-street-photo-walk"), S = w.stops, CARD = 184, POND = [557, -177];
const HEART = '<path d="M12 20.5s-7.5-4.6-7.5-10.6A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.5 2.8c0 6-7.5 10.6-7.5 10.6z"/>'; let uid = 0;

LAB.scene({
  id: "language", group: 0, title: "Five ways to move",
  lead: "The same three moments in five languages: touch a place, add it to your walk, save the walk. Play each one five times in a row. The question isn't which is prettiest the first time, but which you'd still like on a cold corner in February.",
  change: "The last one is our recommendation. It takes its manners from the quiet version and its one big idea from the thread: your touch is answered at once, one thing comes along when you go somewhere, the line moves only when a walk really changes, and a few rare moments are kept.",
  tries: ["Tap Frog Pond on the map, add it, then tap the heart.", "Pick Cartographer's table or Living city from the menu above a phone.", "Set the speed to a quarter and look at what moves first."],
  versions: [
    { id: "thread", name: "Thread", note: "Everything joins. A line runs to whatever you touch. It tells the story well, and tells it every time." },
    { id: "quiet", name: "Quiet hand", note: "Everything answers and nothing travels. Precise and fast, and it could be any good app." },
    { id: "table", name: "Cartographer's table", note: "Everything has weight. Pins lift, cards are dealt, the string twangs. Charming, and slow to settle." },
    { id: "city", name: "Living city", note: "The city notices you. Streets light up around your touch. Lovely at night, hard to read, and costly to draw." },
    { id: "ours", name: "Answer, carry, join, keep", pick: true, note: "Quiet for every touch. The line moves only when your walk does." },
  ],
  compare: ["thread", "quiet", "ours"],
  demo: [["select", undefined, 1500], ["add", undefined, 1500], ["keep", undefined, 1500]],
  spec: [["Answer", "every touch, in place: 100 to 160 ms"], ["Carry", "going somewhere: one thing comes along, 200 to 340 ms"], ["Join", "a walk changes: the line moves, 280 to 420 ms"], ["Keep", "rare and once: 900 ms"], ["None of these", "then it doesn't move"]],
  build(p) {
    const is = p.is, map = new CityMap(p), cam = map.fit([S[0].at, S[1].at, S[2].at, POND], { top: 96, bottom: 262, left: 62, right: 76 }); map.look(cam);
    const id = `lamp${uid++}`, first = [S[0].at, S[1].at, S[2].at]; // stops joined in straight lines, as the app does while a walk is being made
    if (is === "city") map.glow.innerHTML = `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="-4000" y="-4000" width="9000" height="9000"><circle cx="${POND[0]}" cy="${POND[1]}" r="0" fill="#FFF"/></mask></defs><g class="lit" mask="url(#${id})">${D.city.streets.concat(D.city.lanes).map(d => `<path class="lit-wide" d="${d}"/>`).join("")}${D.city.streets.concat(D.city.lanes).map(d => `<path class="lit-line" d="${d}"/>`).join("")}</g>`;
    const line = map.route(first), pins = S.slice(0, 3).map((s, i) => map.pin(i, s.at, { n: i + 1 })), pond = map.pin("pond", POND, { n: "", kind: "place", action: "select", label: "Frog Pond" }); pond.el.append(LAB.html(`<span class="pin-name">Frog Pond</span>`));
    const heart = `<button type="button" class="round heart" data-do="keep" data-press="round" aria-pressed="false" aria-label="Save"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">${HEART}<g class="full">${HEART}</g></svg></button>`;
    const base = p.put(`<section class="sheet mini"><div class="title-row"><h2>Around Beacon Hill</h2>${heart}</div><p class="facts total">3 stops, 5 min walking</p></section>`);
    const card = p.put(`<section class="sheet dealt" style="height:${CARD}px" hidden><div class="dealt-top"><span class="card-media">${art("pond")}</span><span><h2>Frog Pond</h2><small>In Boston Common, 4 min from stop 3</small></span></div><button type="button" class="primary" data-do="add" data-press="btn">Add to the walk</button></section>`);
    const tie = is === "thread" ? p.put(`<svg class="tether" width="390" height="${p.H}" aria-hidden="true"><path/></svg>`).firstElementChild : null, full = p.$(".full"), total = p.$(".total"); let state = "start", maybe = null, over = null;
    const [px, py] = map.place(POND), floor = p.H - CARD, reach = q => tie?.setAttribute("d", q <= 0 ? "" : `M${px} ${py + 34}L${px} ${py + 34 + (floor - py - 34) * q}`);
    const lamp = r => map.glow.querySelector("circle")?.setAttribute("r", r), lit = map.glow.querySelector(".lit"), grown = [...first, POND];
    const between = (a, b, q) => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q], ring = (pin, colour) => pin.disk.style.setProperty("--stop-ring", colour);
    const number = (take, at, name = "It becomes stop 4") => { const on = () => { pond.el.className = "pin is-stop"; pond.text.textContent = 4; }; take.flip("four", at, on, () => { pond.el.className = "pin is-place"; pond.text.textContent = ""; }); take.move(pond.disk, { opacity: 1 }, { from: { opacity: .4 }, at, for: DUR.answer, ease: "ease", name, calm: "keep" }); };

    return { do: {
      select() {
        if (state !== "start") return; const take = p.start("select"); state = "chosen"; card.hidden = false; card.style.visibility = "visible"; p.focus(card.querySelector("h2")); const up = { transform: `translateY(${CARD}px)` };
        if (is === "thread") {
          maybe = map.route([S[2].at, POND], { dashed: true }); maybe.run(take, [S[2].at, POND], { key: "maybe", for: 420, name: "A thread runs to the place" });
          take.move(pond.halo, { opacity: 1, transform: "scale(1)" }, { from: { opacity: 0, transform: "scale(.7)" }, at: 380, for: DUR.quick, name: "It reaches the pin" }); take.draw("tie", reach, { at: 420, for: 240, ease: EASE.out, name: "And ties it to the card" }); take.move(card, { transform: "translateY(0px)" }, { from: up, at: 240, for: DUR.large, ease: EASE.drawer, name: "The card comes up", calm: "fade" });
        } else if (is === "quiet") {
          take.move(pond.disk, { transform: "scale(1.3)" }, { for: DUR.answer, name: "The pin answers" }).move(pond.halo, { opacity: 1 }, { from: { opacity: 0 }, for: DUR.answer, ease: "ease", name: "The pin answers" }).move(card, { opacity: 1 }, { from: { opacity: 0 }, for: DUR.answer, ease: "ease", name: "The card is there", calm: "keep" });
        } else if (is === "table") {
          take.move(pond.disk, { transform: "translateY(-16px) scale(1.5)", boxShadow: "inset 0 0 0 2px var(--accent), 0 20px 9px rgb(40 34 32 / .28)" }, { for: 460, ease: spring(.55, 0, 9), name: "The pin is picked up" });
          take.move(card, { transform: "translateY(-14px) rotate(-1.4deg)" }, { from: { transform: `translateY(${CARD + 60}px) rotate(5deg)` }, at: 90, for: 560, ease: spring(.62, 0, 9), name: "A card is dealt", calm: "fade" });
        } else if (is === "city") {
          take.draw("lamp", q => { lamp(620 * q); lit.style.opacity = 1 - .35 * Math.max(0, q - .6) / .4; }, { for: 900, ease: EASE.out, name: "Streets light up around it" }); take.move(pond.disk, { transform: "scale(1.3)" }, { for: DUR.base, name: "The pin glows" }).restyle(pond.disk, () => { pond.disk.style.background = "var(--art-amber)"; }, ["backgroundColor"], { for: DUR.base, name: "The pin glows" });
          take.move(card, { opacity: 1, transform: "translateY(0px)" }, { from: { opacity: 0, transform: "translateY(10px)" }, at: 160, for: DUR.moderate, name: "The card appears" });
        } else {
          take.move(pond.disk, { transform: "scale(1.38)" }, { for: DUR.quick, name: "Answer: the pin grows" }).move(pond.halo, { opacity: 1, transform: "scale(1)" }, { from: { opacity: 0, transform: "scale(.7)" }, for: DUR.quick, name: "Answer: the pin grows" }).move(card, { transform: "translateY(0px)" }, { from: up, for: DUR.large, ease: EASE.drawer, name: "Carry: its card rises", calm: "fade" });
        }
      },
      add() {
        if (state !== "chosen") return; const take = p.start("add"), away = { transform: `translateY(${CARD}px)` }, hide = () => { card.hidden = true; }; state = "added"; p.focus(pond.el.querySelector("button"));
        const say = at => words(take, total, "4 stops, 9 min walking", { at, name: "The numbers that changed" }), run = (ms, at, name, ease = EASE.thread) => take.draw("line", q => line.set(q >= 1 ? grown : [...first, between(S[2].at, POND, q)]), { for: ms, at, name, ease });
        if (is === "thread") {
          run(620, 0, "The thread is pulled tight"); take.draw("tie", q => reach(1 - q), { for: 200, ease: EASE.out, name: "It lets go of the card" }); const old = maybe; take.tidy(() => old.remove()); take.move(old.el, { opacity: 0 }, { at: 420, for: 200, ease: "ease" }); number(take, 520); take.move(pond.halo, { opacity: 0 }, { at: 520, for: DUR.base, ease: "ease" }); take.move(card, away, { at: 120, for: 260, name: "The card goes down", calm: "cut" }).tidy(hide); say(520);
        } else if (is === "quiet") {
          line.set(grown); const extra = map.route([S[2].at, POND]); line.set(first); take.move(extra.el, { opacity: 1 }, { from: { opacity: 0 }, for: DUR.quick, ease: "ease", name: "The line is there", calm: "keep" }).tidy(() => { line.set(grown); extra.remove(); }); number(take, 0); take.move(pond.disk, { transform: "scale(1)" }, { for: DUR.answer }).move(pond.halo, { opacity: 0 }, { for: DUR.answer, ease: "ease" }).move(card, { opacity: 0 }, { for: 90, ease: "ease", name: "The card is gone", calm: "keep" }).tidy(hide); say(0);
        } else if (is === "table") {
          pond.el.className = "pin is-stop"; pond.text.textContent = 4; take.move(pond.disk, { transform: "translateY(0px) scale(1)", boxShadow: "inset 0 0 0 2.5px var(--stop-ring), 0 1px 1px rgb(40 34 32 / 0)" }, { for: 420, ease: spring(.42, 0, 9), name: "The pin is pressed in" });
          take.draw("line", q => { const t = q * 620; if (t < 140) { line.set([...first, between(S[2].at, POND, t / 140)]); return; } if (q >= 1) { line.set(grown); return; } const swing = 34 * Math.exp(-(t - 140) / 130) * Math.cos((t - 140) / 34), [a, b] = [S[2].at, POND], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len; line.set([...first, ...Array.from({ length: 11 }, (_, i) => { const m = between(a, b, (i + 1) / 12), k = swing * Math.sin(Math.PI * (i + 1) / 12); return [m[0] + nx * k, m[1] + ny * k]; }), POND]); }, { at: 60, for: 620, ease: "linear", name: "The string twangs" });
          take.move(card, { transform: "translateY(40px) translateX(-430px) rotate(-16deg)" }, { for: 420, ease: EASE.drawer, name: "The card is swept away", calm: "cut" }).tidy(hide); say(200);
        } else if (is === "city") {
          const beam = map.route([S[2].at, POND], { colour: "var(--art-amber)", width: 14 }); beam.el.style.opacity = .8; beam.run(take, [S[2].at, POND], { key: "beam", for: 700, name: "Light runs down the street" }); run(700, 120, "The line follows the light"); take.move(beam.el, { opacity: 0 }, { at: 620, for: 420, ease: "ease", name: "The light goes out" }).tidy(() => beam.remove());
          pond.disk.style.background = ""; number(take, 640); take.move(pond.disk, { transform: "scale(1)" }, { at: 640, for: DUR.base }); take.move(card, { opacity: 0, transform: "translateY(10px)" }, { for: DUR.base, name: "The card leaves" }).tidy(hide); say(640);
        } else {
          run(DUR.large, 0, "Join: the line runs to it"); take.move(card, away, { for: DUR.base, name: "The card drops away", calm: "cut" }).tidy(hide); number(take, 200); take.move(pond.disk, { transform: "scale(1)" }, { at: 200, for: DUR.quick, name: "It becomes stop 4" }).move(pond.halo, { opacity: 0 }, { at: 200, for: DUR.quick, ease: "ease", name: "It becomes stop 4" }); say(200);
        }
        card.style.visibility = "visible";
      },
      keep() {
        if (state === "chosen") return; const take = p.start("keep"), stops = state === "added" ? [...pins, pond] : pins, path = state === "added" ? grown : first, on = p.$(".heart").getAttribute("aria-pressed") !== "true", blue = "var(--route)", rose = "var(--favorite)"; p.$(".heart").setAttribute("aria-pressed", on); over?.remove(); over = null;
        const later = (key, at, yes, no) => at && !p.calm ? take.flip(key, at, yes, no) : yes(), all = colour => { line.stroke.style.stroke = colour; stops.forEach(pin => ring(pin, colour)); }, turn = at => later("turn", at, () => all(on ? rose : blue), () => all(on ? blue : rose)), fill = (ms, from, name, ease = EASE.out) => take.move(full, { opacity: on ? 1 : 0 }, { for: Math.min(ms, DUR.quick), ease: "ease", name, calm: "keep" }).move(full, { transform: "scale(1) rotate(0deg)" }, { from: { transform: on ? from : "scale(1) rotate(0deg)" }, for: ms, ease, name });
        if (!on || is === "quiet") { fill(DUR.answer, "scale(1) rotate(0deg)", on ? "The heart fills" : "The heart empties"); turn(0); return; }
        if (is === "thread") { fill(DUR.quick, "scale(.86) rotate(0deg)", "The heart fills"); const again = over = map.route(path, { colour: rose }); again.run(take, path, { key: "over", for: 1000, name: "The whole walk is drawn again, in rose" }); stops.forEach((pin, i) => later(`ring${i}`, 1000 * PARTS.when(PARTS.near(path, pin.at)), () => ring(pin, rose), () => ring(pin, blue))); take.tidy(() => { if (over !== again) return; line.stroke.style.stroke = rose; again.remove(); over = null; }); return; }
        if (is === "table") { fill(480, "scale(2.1) rotate(-22deg)", "A stamp comes down", spring(.5, 0, 9)); take.move(base, { transform: "translateY(0px)" }, { from: { transform: "translateY(0px)" }, via: [{ transform: "translateY(5px)", offset: .3 }], at: 90, for: 260, name: "The table gives a little" }); turn(120); return; }
        if (is === "city") { fill(DUR.base, "scale(.8) rotate(0deg)", "The heart fills"); const wide = map.route(path, { colour: "var(--favorite)", width: 34, under: true }); wide.el.style.opacity = 0; take.move(wide.el, { opacity: 0 }, { from: { opacity: 0 }, via: [{ opacity: .45, offset: .35 }], for: 1500, ease: "ease", name: "The neighborhood glows" }).tidy(() => wide.remove()); take.draw("lamp", q => { lamp(620 + 700 * q); lit.style.opacity = .65 * (1 - q * .6); }, { for: 1500, ease: EASE.out, name: "The light spreads" }); turn(200); return; }
        fill(DUR.quick, "scale(.86) rotate(0deg)", "Answer: the heart fills, the walk is rose"); turn(0);
      },
    } };
  },
});
})();
