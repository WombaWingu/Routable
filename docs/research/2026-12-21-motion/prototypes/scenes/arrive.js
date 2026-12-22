"use strict";
(() => {
const { CityMap, walk, words, part, near, art } = PARTS, { DUR, EASE } = LAB, w = walk("acorn-street-photo-walk"), ART = ["storefronts", "bowfronts", "brownstones", "dome"];
const AT = w.stops.map((s, i) => i === 0 ? 0 : i === 3 ? 1 : near(w.path, s.at)), LOW = 606, UP = 290;

LAB.scene({
  id: "arrive", group: 2, title: "Arriving at a stop",
  lead: "You're outside, holding a phone in a cold hand, looking at a street. This happens four or five times on every walk, so it has to be kind and quick, and it must never be mistaken for a direction.",
  today: "The card comes up in 340 ms, its photo fades in, and the walked part of the route turns green in one frame behind it. A small dark note at the top says you've arrived, and offers Undo.",
  change: "One thing is added: the stretch you've just walked turns green in the direction you walked it, once, while the card rises. The number you reached turns green with it. Everything else about walking stays as calm as it is.",
  tries: ["Tap I'm here, then Walk to next stop, all the way to the State House.", "Use Undo while the green is still running.", "Compare with the version that cheers, three stops in a row."],
  versions: [
    { id: "today", name: "Today", note: "Clear and calm. The walked part changes in one frame." },
    { id: "green", name: "The stretch turns green", pick: true, note: "In under half a second, along the way you came." },
    { id: "cheer", name: "A little cheer", note: "The pin hops and a ring goes out. Pleasant at the first stop, in the way by the third." },
  ],
  compare: ["today", "green"],
  demo: [["here", undefined, 1500], ["next", undefined, 1300], ["here", undefined, 1500]],
  spec: [["Your number", "turns green, 160 ms, at once"], ["The stretch you walked", "turns green along its length, 420 ms, thread curve"], ["Card up", "340 ms, sheet curve, with its photo and words already on it after 100"], ["Arrived note", "200 ms, says it aloud, offers Undo"], ["Walk to next stop", "card down in 200 ms, then the map frames the next stretch in 420 ms"], ["While you walk", "only the instruction changes, as today"], ["Buzz", "none on iPhone in a browser; one short tick on Android, as today"], ["Less motion", "green at once, card fades up in 160 ms"]],
  build(p) {
    const today = p.is === "today", map = new CityMap(p, { h: LOW + 24 }); let at = 1, here = false; // walking towards stop 2
    const frame = i => map.fit(part(w.path, AT[Math.max(0, i - 1)], AT[i]).concat([w.stops[i].at]), { top: 84, bottom: LOW - UP + 60, left: 90, right: 90, max: 1.05 });
    map.look(frame(1)); map.route(w.path); const walked = map.route(w.path, { colour: "var(--walked)" }); walked.set(w.path, 0, AT[0]);
    const pins = w.stops.map((s, i) => map.pin(i, s.at, { n: i + 1 })); pins[0].el.classList.add("is-done");
    const sheet = p.put(`<section class="sheet" style="top:0;bottom:-200px;transform:translateY(${LOW}px)"><div class="handle"></div><div class="going"><b class="badge big"><span>2</span></b><span><h3></h3><small>Your next stop</small></span></div><div class="there"><div class="there-art"></div><h2></h2><div class="steps">${w.stops.map((s, i) => `${i ? "<i></i>" : ""}<b data-step="${i}">${i + 1}</b>`).join("")}</div><p class="say"></p></div></section>`);
    const bar = p.put(`<div class="bar walkbar"><button type="button" class="link end" data-press="link">End</button><button type="button" class="primary" data-do="here" data-press="btn">I'm here</button></div>`), go = bar.lastElementChild, going = p.$(".going"), there = p.$(".there"), dot = map.pin("me", w.stops[1].at, { kind: "me" }); let note = null;
    const place = i => { const [x, y] = part(w.path, 0, Math.max(.001, AT[i] - .035)).at(-1); dot.at = [x, y]; map.look(map.cam); };
    const fill = () => { p.$(".going h3").textContent = w.stops[at].name; p.$(".big span").textContent = at + 1; p.$(".there h2").textContent = w.stops[at].name; p.$(".there-art").innerHTML = art(ART[at]); p.$(".say").textContent = w.stops[at].note; p.$$("[data-step]").forEach((el, i) => { el.classList.toggle("is-on", i === at); el.classList.toggle("is-past", i < at); }); };
    const label = (text, action) => { go.textContent = text; go.dataset.do = action; };
    const drop = take => { if (!note) return; const old = note; note = null; take.move(old, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "The note leaves" }).tidy(() => old.remove()); };
    fill(); place(1); there.style.opacity = 0;
    return { do: {
      here() {
        if (here) return; const take = p.start("here"); here = true; label(at < 3 ? "Walk to next stop" : "Finish the walk", at < 3 ? "next" : "none");
        const from = AT[at - 1], to = AT[at], pin = pins[at];
        if (today) { walked.set(w.path, 0, to); pin.el.classList.add("is-done"); }
        else { take.restyle(pin.disk, () => pin.el.classList.add("is-done"), ["backgroundColor", "boxShadow"], { for: DUR.quick, name: "Your number turns green" }); take.draw("green", q => walked.set(w.path, 0, from + (to - from) * q), { at: 50, for: DUR.map, name: "The stretch you walked turns green" }); }
        if (p.is === "cheer") take.move(pin.disk, { transform: "translateY(0px)" }, { from: { transform: "translateY(0px)" }, via: [{ transform: "translateY(-22px)", offset: .3 }, { transform: "translateY(0px)", offset: .6 }, { transform: "translateY(-7px)", offset: .78 }], for: 700, name: "The pin hops" }).move(pin.halo, { opacity: 0, transform: "scale(2.6)" }, { from: { opacity: 1, transform: "scale(.6)" }, at: 200, for: 800, name: "A ring goes out" });
        take.move(sheet, { transform: `translateY(${UP}px)` }, { for: DUR.large, ease: EASE.drawer, name: "The card comes up", calm: "fade" }).move(going, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "The card comes up" }).move(there, { opacity: 1 }, { from: { opacity: 0 }, at: today ? 60 : 0, for: today ? DUR.moderate : DUR.answer, ease: "ease", name: "Its photo and words" });
        note = p.put(`<div class="toast" role="status"><span>Arrived at ${w.stops[at].name.replace("Massachusetts ", "")}</span><button type="button" class="link" data-do="undo" data-press="link">Undo</button></div>`); take.move(note, { opacity: 1, transform: "translateY(0px)" }, { from: { opacity: 0, transform: "translateY(-10px)" }, at: today ? 200 : 100, name: "Arrived, with Undo", calm: "fade" });
      },
      undo() { if (!here) return; const take = p.start("undo"); here = false; label("I'm here", "here"); const from = AT[at - 1], to = AT[at]; drop(take); p.focus(go); if (today) { walked.set(w.path, 0, from); pins[at].el.classList.remove("is-done"); } else { take.restyle(pins[at].disk, () => pins[at].el.classList.remove("is-done"), ["backgroundColor", "boxShadow"], { name: "It goes back" }); take.draw("green", q => walked.set(w.path, 0, to + (from - to) * q), { for: DUR.base, ease: EASE.out, name: "It goes back" }); } take.move(sheet, { transform: `translateY(${LOW}px)` }, { for: DUR.base, ease: EASE.drawer, name: "The card goes down", calm: "fade" }).move(there, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "The card goes down" }).move(going, { opacity: 1 }, { at: DUR.answer, for: DUR.quick, ease: "ease", name: "The card goes down" }); },
      next() {
        if (!here || at > 2) return; const take = p.start("next"); here = false; at += 1; label("I'm here", "here"); drop(take);
        take.move(there, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "The card goes down" }).move(sheet, { transform: `translateY(${LOW}px)` }, { for: DUR.base, ease: EASE.drawer, name: "The card goes down", calm: "fade" }); if (p.instant || p.calm) fill(); else take.flip("fill", DUR.answer, fill, () => {});
        take.move(going, { opacity: 1 }, { from: { opacity: 0 }, at: DUR.answer, for: DUR.quick, ease: "ease", name: "Your next stop" });
        const cam = frame(at); map.fly(take, cam, { at: 100, name: "The map frames the next stretch" }); if (p.instant || p.calm) place(at); else take.flip("walkon", 100 + DUR.map, () => place(at), () => {});
      },
      none() {},
    } };
  },
});
})();
