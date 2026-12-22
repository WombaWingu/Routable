"use strict";
(() => {
const { CityMap, D, walk, card, icon } = PARTS, { DUR, EASE } = LAB, GAP = 210; // the list's sheet rests this far down; the page scrolls from there, as in the app
const ids = ["freedom-trail-lite", "library-and-lit-crawl", "acorn-street-photo-walk", "common-tree-lighting-night", "comm-ave-mall-winter-lights", "cannoli-showdown", "newbury-street-window-walk", "esplanade-sunset-loop", "beacon-hill-pizza-and-frog-pond", "downtown-book-dig"];
// What the app itself painted when one of the first walks in the list was opened (Chromium, 390 x 760): ms after the tap, the sheet's top, the
// name's top and left, its size, and how much of the rest shows. At rest: 476, 550, 18, 1, 1. Its sheet was 1,555 px long.
const SEEN = [[51, -760, 346, 113, .57, 0], [61, -764, 190, 99, .63, 0], [78, -767, -7, 81, .72, 0], [94, -766, -254, 58, .82, 0], [111, -757, -432, 41, .9, 0], [128, -738, -504, 33, .93, 0], [144, -701, -518, 28, .95, 0], [160, -642, -492, 25, .97, 0], [178, -548, -420, 23, .98, 0], [194, -413, -301, 21, .98, 0], [211, -263, -164, 20, .99, .18], [228, -136, -45, 20, .99, .55], [245, -36, 49, 19, 1, .78], [261, 43, 123, 19, 1, .89], [278, 107, 185, 18, 1, .95], [311, 205, 279, 18, 1, 1], [344, 276, 350, 18, 1, 1], [379, 330, 404, 18, 1, 1], [412, 371, 445, 18, 1, 1], [444, 403, 477, 18, 1, 1], [478, 427, 501, 18, 1, 1], [511, 446, 520, 18, 1, 1], [561, 464, 538, 18, 1, 1], [611, 474, 548, 18, 1, 1], [644, 476, 550, 18, 1, 1]];

LAB.scene({
  id: "open", group: 1, title: "Opening a walk, and coming back",
  lead: "Every visit goes through this door. The walk you tapped should be the thing that carries you: its name moves to where it will stay, and behind it the map is already showing the way.",
  today: "The phone on the left replays what the app really did with a walk near the top of the list. The page is swapped while it's still scrolled, so the walk's sheet starts far above the screen and slides down from there, and the name goes with it: up to 518 px off the top, and only at rest after 640 ms. In between, the screen is blank for about 150 ms, and the map frames the walk twice. Further down the list it's over sooner, but the page starts thousands of pixels higher. Coming back is instant, which is right. But it often loses your place in the list; that isn't shown here.",
  change: "The sheet starts where your eye is and goes straight down to its resting place, and the name goes straight to the title. The list is gone in the first frame and the map is framed behind the sheet, so nobody sees it jump. Coming back is as quick as today, and the card you left is tinted for a moment so your eye finds it.",
  tries: ["Scroll the list, then tap any card.", "Tap All walks while the walk is still opening.", "Set the speed to a tenth and watch the name."],
  versions: [
    { id: "today", name: "Today", note: "Replayed from a recording of the app: the name shoots off the top, then everything drops in." },
    { id: "carry", name: "The name carries you", pick: true, note: "One thing moves across, the rest is already there. Tried on the running app too." },
    { id: "grow", name: "The card grows", note: "The card itself becomes the sheet. Handsome, but heavier: the old list has to stay alive behind it, and it hides the map longer." },
  ],
  compare: ["today", "carry"],
  demo: [["open", "comm-ave-mall-winter-lights", 1400], ["back", undefined, 1300], ["open", "acorn-street-photo-walk", 1200]],
  spec: [["Sheet", "from the top of the screen to its rest in 340 ms, sheet curve"], ["Name", "card to title in the same 340 ms, scale .57 to 1"], ["The walk's details", "in from 150 ms, once the name has passed, 160 ms, all together"], ["List, tab bar, other routes", "gone in the first frame"], ["Camera", "one fit to the walk, behind the sheet, nothing after it"], ["Back", "at once, in the same place; the card you left is tinted for 900 ms"], ["Keyboard and VoiceOver", "focus goes to the walk's name, and back to its card"], ["Less motion", "160 ms fade, the tint stays"]],
  build(p) {
    const today = p.is === "today", press = today ? "" : "card", say = kind => press && kind, map = new CityMap(p, { cam: { x: 330, y: 40, z: .2 }, h: Math.round(p.H * .63) + 22 }), all = map.cam;
    const lines = new Map(D.walks.map(w => [w.id, map.route(w.path, { width: 5, faint: true })]));
    const page = p.put(`<div class="scroll-page" data-scrolls><section class="sheet in-page" style="margin-top:${GAP}px"><div class="handle"></div><div class="find"><button type="button" class="field" data-press="${say("btn")}">${icon("search", 18)}Walks, places</button><button type="button" class="filters" data-press="${say("btn")}">${icon("sliders", 16)}Filters</button></div><div class="list-head"><h2>Walks in Boston</h2><span>${D.tally.length} walks</span></div><ul class="cards">${ids.map(id => card(walk(id), press)).join("")}</ul></section></div>`);
    const sheet = p.put(`<section class="sheet detail" inert><div class="handle"></div><button type="button" class="link back" data-do="back" data-press="${say("link")}">${icon("arrowLeft", 17)}All walks</button><div class="title-row"><h2></h2><span class="round">${icon("share", 19)}</span><span class="round">${icon("heart", 20)}</span></div><div class="rest"></div></section>`);
    const bar = p.put(`<div class="bar" inert><button type="button" class="secondary" data-press="btn">Modify</button><button type="button" class="primary" data-press="btn">Start walk</button></div>`), tabs = LAB.html(PARTS.tabbar("Map")); p.root.append(tabs);
    const list = p.$(".in-page"), title = sheet.querySelector("h2"), rest = sheet.querySelector(".rest"), others = [sheet.querySelector(".back"), rest, ...sheet.querySelectorAll(".round"), bar]; page.scrollTop = GAP + 170;
    let on = null, pins = [], fitted = null;
    /** The page as it is with a walk open, or with the list: swapped in one frame, as React does. */
    const show = w => {
      page.style.visibility = w ? "hidden" : "visible"; sheet.style.visibility = bar.style.visibility = w ? "visible" : "hidden"; tabs.hidden = Boolean(w);
      lines.forEach((l, id) => { l.el.style.opacity = !w ? .35 : id === w.id ? 1 : 0; l.stroke.style.strokeWidth = w?.id === id ? "6px" : "5px"; }); pins.forEach(pin => { pin.el.style.visibility = w ? "visible" : "hidden"; }); map.look(w ? fitted : all);
    }; show(null);
    const drop = () => pins.splice(0).forEach(pin => map.unpin(pin.id));

    return { do: {
      open(id) {
        if (on) return;
        const take = p.start("open"), w = on = walk(id), own = p.$(`[data-walk="${id}"] .card`), from = p.box(own.querySelector(".card-title")), box = p.box(own), old = Math.max(0, p.box(list).y);
        title.textContent = w.name; rest.innerHTML = `<p class="strong">${w.area}</p><p>Meet at <b>${w.station}</b></p><p class="facts">${w.stops.length} stops, ${w.time}, ${w.cost}, ${w.miles} mi walk</p>`;
        const top = p.H - 80 - 14 - (rest.offsetTop + rest.offsetHeight), height = today ? 1555 : p.H + 200; Object.assign(sheet.style, { top: `${top}px`, height: `${height}px` }); // where the sheet will rest
        drop(); pins = w.stops.map((s, i) => map.pin(`${id}${i}`, s.at, { n: i + 1 })); map.lines.append(lines.get(id).el);
        const room = bottom => map.fit(w.path, { top: 90, bottom, left: 56, right: 56 }), good = room(map.h - top + 40); fitted = today ? room(236) : good; // today the room for the sheet is measured while it's still far away
        page.inert = true; sheet.inert = bar.inert = false;
        if (today) {
          take.flip("swap", 50, () => show(w), () => show(null));
          take.draw("page", q => {
            const t = 51 + q * 593, i = Math.max(1, SEEN.findIndex(r => r[0] >= t)), [a, b] = [SEEN[i - 1], SEEN[i]], k = (t - a[0]) / (b[0] - a[0]), [, s, y, x, size, seen] = a.map((v, j) => v + (b[j] - v) * k), left = (1 - size) / .43; // left: how much of its way the name still has to go
            sheet.style.transform = `translateY(${s - 476}px)`; title.style.transform = `translate(${x - 18 + (from.x - 113) * left}px, ${y - s - 74 + (from.y - 346) * left}px) scale(${size})`; others.forEach(el => { el.style.opacity = seen; });
          }, { at: 51, for: 593, ease: "linear", name: "The page flies in from above" });
          take.flip("frame", 430, () => map.look(good)); return; // and again, once the sheet is nearly there
        }
        const lasts = p.is === "grow" ? 380 : DUR.large, aim = y => `translate(${from.x - title.offsetLeft}px, ${from.y - y - title.offsetTop}px) scale(.57)`; show(w); p.focus(title); // today nothing has the focus once the list has gone
        if (p.is === "grow") {
          page.style.visibility = "visible"; take.move(page, { opacity: 0 }, { for: DUR.base, ease: "ease", name: "The list fades behind it" }).tidy(() => { if (on) page.style.visibility = "hidden"; });
          take.move(sheet, { transform: "translateY(0px)", clipPath: "inset(0px 0px 0px 0px round 22px)" }, { from: { transform: `translateY(${box.y - top}px)`, clipPath: `inset(0px 18px ${height - box.h}px 18px round 14px)` }, for: lasts, ease: EASE.drawer, name: "The card becomes the sheet", calm: "fade" });
          take.move(title, { transform: "translate(0px, 0px) scale(1)" }, { from: { transform: aim(box.y) }, for: lasts, ease: EASE.drawer, name: "The card becomes the sheet" });
        } else {
          take.move(sheet, { transform: "translateY(0px)" }, { from: { transform: `translateY(${old - top}px)` }, for: lasts, ease: EASE.drawer, name: "The sheet goes to its place", calm: "fade" });
          take.move(title, { transform: "translate(0px, 0px) scale(1)" }, { from: { transform: aim(old) }, for: lasts, ease: EASE.drawer, name: "The name goes with it" });
        }
        others.forEach(el => take.move(el, { opacity: 1 }, { from: { opacity: 0 }, at: 150, for: DUR.quick, ease: "ease", name: "The walk's details and buttons" }));
        if (old > 60) { map.look(all); map.fly(take, fitted, { name: "One fit to the walk" }); } // only seen when the list wasn't scrolled over the map
      },
      back() {
        if (!on) return;
        const take = p.start("back"), own = p.$(`[data-walk="${on.id}"] .card`); on = null; page.inert = false; sheet.inert = bar.inert = true;
        for (const el of [sheet, title]) take.move(el, { transform: "none" }, { for: 0 }); if (p.is === "grow") { take.move(sheet, { clipPath: "none" }, { for: 0 }); take.move(page, { opacity: 1 }, { for: 0 }); } others.forEach(el => take.move(el, { opacity: 1 }, { for: 0 })); show(null); p.focus(own);
        if (!today) { const look = getComputedStyle(p.root); take.move(own, { backgroundColor: look.getPropertyValue("--surface").trim() }, { from: { backgroundColor: look.getPropertyValue("--accent-soft").trim() }, for: DUR.moment, ease: "ease", name: "Where you were", calm: "keep" }); }
      },
    } };
  },
});
})();
