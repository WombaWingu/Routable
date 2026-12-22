"use strict";
(() => {
const { CityMap, walk, art, icon } = PARTS, { DUR, EASE } = LAB;
const w = walk("acorn-street-photo-walk"), PICTURE = ["storefronts", "bowfronts", "brownstones", "dome"], CARD = 396, SHEET = 214;

const words = i => `<div class="place-words"><h2>${w.stops[i].name}</h2><div class="on-walk"><b>Stop ${i + 1} of ${w.stops.length}</b><span>${w.stops[i].note}</span></div></div>`;
const face = i => `<div class="place-face" data-face="${i}"><div class="place-photo">${art(PICTURE[i])}</div>${words(i)}</div>`;

LAB.scene({
  id: "pins", group: 1, title: "Choosing a place on the map",
  lead: "One of the most repeated moments in the app: touch a pin, see the place. The pin should answer before the card does, and the map should stay yours while the card is up.",
  today: "The pin swaps to a larger one at once and the card slides up over a dimmed map. The card is a modal, so the next pin can't be tapped: that tap only closes the card. When it closes it is simply gone, because React removes it before its 200 ms exit can play. The pin you opened stays large, which is right.",
  change: "The pin grows under your finger, the last one settles back, and the card rises as the second beat. Tap another pin and the card stays; only its words and picture change. The map moves only when the card would cover the pin, and then as little as it can. Closing moves the card alone: the pin stays chosen, so the map still shows where you were.",
  tries: ["Tap a pin, then another before the card has arrived.", "Pin 1 sits low: see how little the map moves to keep it in view.", "Close the card halfway through its way up."],
  versions: [
    { id: "today", name: "Today", note: "An instant swap, a dimmed map, and a card that vanishes." },
    { id: "step", name: "In step", pick: true, note: "The pin answers first, then the card. The map stays live." },
    { id: "number", name: "The number travels", note: "The pin's number flies to the card's title. Clear once, busy by the tenth pin." },
    { id: "tether", name: "A line ties them", note: "A thread runs from the pin to its card. Literal, and one more thing on the map." },
  ],
  compare: ["today", "step"],
  demo: [["select", 1, 1100], ["select", 3, 1100], ["select", 0, 1300], ["close", undefined, 700]],
  spec: [["Pin grows", "26 to 36 px, 160 ms, ease-out"], ["Last pin", "back in 100 ms"], ["Ring", "160 ms, with the pin"], ["Card in", "340 ms, sheet curve"], ["Card out", "200 ms, ease-out. The pin stays chosen, as today"], ["Next place", "words and picture cross in 160 ms, card stays"], ["Map", "least move that uncovers the pin, 420 ms, or none"], ["Less motion", "size, ring and card change at once, 160 ms fade"]],
  build(p) {
    const today = p.is === "today", map = new CityMap(p);
    map.look(map.fit(w.path, { top: 90, bottom: SHEET + 50, left: 62, right: 62 }));
    map.route(w.path);
    const pins = w.stops.map((s, i) => map.pin(i, s.at, { n: i + 1, action: `select:${i}`, label: `${s.name}, stop ${i + 1}` }));
    p.put(`<section class="sheet" style="height:${SHEET}px"><div class="handle"></div><h2>${w.name}</h2><p class="facts">4 stops, ${w.time}, ${w.cost}, ${w.miles} mi walk</p></section>`);
    p.put(`<div class="bar"><button type="button" class="secondary" data-press="btn">Modify</button><button type="button" class="primary" data-press="btn">Start walk</button></div>`);
    const shade = today ? p.put(`<div class="shade" data-do="close" hidden></div>`) : null;
    const place = p.put(`<section class="place" aria-label="Place" style="height:${CARD}px;transform:translateY(${CARD}px)"><div class="place-faces"></div><div class="place-do"><button type="button" class="act is-lead" data-press="${today ? "" : "btn"}"><i>${icon("route", 20)}</i>Directions</button><button type="button" class="act" data-press="${today ? "" : "btn"}"><i>${icon("external", 20)}</i>Website</button><button type="button" class="act" data-press="${today ? "" : "btn"}"><i>${icon("share", 20)}</i>Share</button></div><button type="button" class="place-close" data-do="close" data-press="${today ? "" : "round"}" aria-label="Close place">${icon("close", 18)}</button></section>`);
    const faces = place.querySelector(".place-faces"), tell = () => { place.inert = on === null; p.focus(on === null ? pins[chosen].el.querySelector("button") : faces.lastElementChild.querySelector("h2")); }; place.inert = true; let on = null, chosen = null; // the card that is open, and the pin that stays chosen after it closes
    const tether = p.is === "tether" ? p.put(`<svg class="tether" width="390" height="${p.H}" aria-hidden="true"><path/></svg>`).firstElementChild : null; let tie = 0, end = [0, 0];
    const drawTether = () => { if (!tether) return; const [x, y] = end, floor = p.H - CARD; tether.setAttribute("d", tie <= 0 ? "" : `M${x} ${y + 18}L${x} ${y + 18 + (floor - y - 18) * tie}`); };
    map.onlook = () => { if (tether && on !== null && !moving) { end = map.place(w.stops[on].at); drawTether(); } }; let moving = false;

    const flyNumber = (take, i, up) => { // the shared number, for the version that carries it
      const pin = pins[i], title = { x: 18, y: p.H - CARD + 168 }, cam = map.nudge(w.stops[i].at, { bottom: CARD + 40 }) ?? map.cam, [x, y] = map.place(w.stops[i].at, up ? cam : map.cam);
      const ball = p.put(`<b class="disk flying">${i + 1}</b>`), a = `translate(${x - 13}px, ${y - 13}px)`, b = `translate(${title.x}px, ${title.y}px)`;
      take.move(ball, { transform: up ? b : a }, { from: { transform: up ? a : b }, for: DUR.large, ease: EASE.drawer, name: "The number travels" });
      take.move(pin.text, { opacity: up ? 0 : 1 }, { for: 80, at: up ? 0 : 260 }); take.tidy(() => ball.remove());
    };

    return { do: {
      select(i) {
        if (today && on !== null) return this.close();
        if (on === i) return;
        const take = p.start("select"), before = chosen === i ? null : chosen, first = on === null; on = chosen = i;
        pins.forEach((pin, n) => { pin.el.style.zIndex = n === i ? 3 : 1; });
        if (today) { // as measured: icon swap, shade 200, card 340
          pins.forEach((pin, n) => { pin.disk.style.transform = n === i ? "scale(1.23)" : "scale(1)"; }); faces.innerHTML = face(i); place.style.visibility = "visible"; shade.hidden = false;
          take.move(shade, { opacity: 1 }, { from: { opacity: 0 }, for: DUR.base, ease: "ease", name: "The map dims" });
          take.move(place, { transform: "translateY(0px)" }, { from: { transform: `translateY(${CARD}px)` }, for: DUR.large, ease: EASE.drawer, name: "The card slides up", calm: "fade" });
          tell(); return;
        }
        take.move(pins[i].disk, { transform: "scale(1.38)" }, { for: DUR.quick, name: "The pin grows" })
          .move(pins[i].halo, { opacity: 1, transform: "scale(1)" }, { from: { opacity: 0, transform: "scale(.7)" }, for: DUR.quick, name: "The pin grows" });
        if (before !== null) take.move(pins[before].disk, { transform: "scale(1)" }, { for: DUR.answer, name: "The last one settles" }).move(pins[before].halo, { opacity: 0, transform: "scale(.7)" }, { for: DUR.answer, name: "The last one settles" });
        const old = faces.lastElementChild; faces.insertAdjacentHTML("beforeend", face(i)); const next = faces.lastElementChild;
        if (first) { old?.remove(); take.move(place, { transform: "translateY(0px)" }, { for: DUR.large, ease: EASE.drawer, name: "The card rises", calm: "fade" }); }
        else { take.move(old, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "Words and picture cross" }).move(next, { opacity: 1 }, { from: { opacity: 0 }, for: DUR.quick, ease: "ease", name: "Words and picture cross" }).tidy(() => old.remove()); take.move(place, { transform: "translateY(0px)" }, { for: DUR.base }); }
        const cam = map.nudge(w.stops[i].at, { bottom: CARD + 44 });
        if (p.is === "tether") { const from = first ? map.place(w.stops[i].at) : end, to = map.place(w.stops[i].at, cam ?? map.cam); moving = true; take.draw("tether", q => { end = [from[0] + (to[0] - from[0]) * q, from[1] + (to[1] - from[1]) * q]; tie = first ? q : 1; drawTether(); if (q >= 1) moving = false; }, { at: first ? 200 : 0, for: first ? 200 : 300, ease: EASE.out, name: "The thread reaches the card" }); }
        if (p.is === "number") { if (before !== null) flyNumber(take, before, false); flyNumber(take, i, true); }
        if (cam) map.fly(take, cam, { at: 50, name: "The map uncovers it" }); tell();
      },
      close() {
        if (on === null) return;
        const take = p.start("close");
        if (today) { take.move(place, { transform: `translateY(${CARD}px)` }, { for: 0 }); shade.hidden = true; on = null; tell(); return; }
        take.move(place, { transform: `translateY(${CARD}px)` }, { for: DUR.base, name: "The card drops away", calm: "cut" });
        if (p.is === "tether") { const was = tie; take.draw("tether", q => { tie = was * (1 - q); drawTether(); }, { for: DUR.answer, ease: EASE.out, name: "The thread lets go" }); }
        if (p.is === "number") flyNumber(take, on, false);
        on = null; tell();
      },
    } };
  },
});
})();
