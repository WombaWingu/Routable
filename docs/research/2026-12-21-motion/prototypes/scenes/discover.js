"use strict";
(() => {
const { D, icon, art, heroOf, shape } = PARTS, { DUR, EASE } = LAB, P = D.paper, NEW = "Back Bay", OLD = ["Beacon Hill", "Downtown", "North End"];
const TODAY = { "Beacon Hill": [154, 202, 76], Downtown: [243, 251, 76], "North End": [273, 154, 76], "Back Bay": [99, 286, 76] }; // as the app sets them down: over the walks
const ASIDE = { "Beacon Hill": [150, 160, 60], Downtown: [274, 296, 60], "North End": [322, 128, 60], "Back Bay": [58, 356, 60] }; // beside them
const BEFORE = "Three walks since October, through Downtown, Beacon Hill and the North End.", AFTER = "Four walks since October, through Back Bay, Downtown, Beacon Hill and one more neighborhood."; let uid = 0;

LAB.scene({
  id: "discover", group: 3, title: "A neighborhood joins Your Boston",
  lead: "The first time you walk somewhere new, the city you've made for yourself gets bigger. It happens a handful of times a year, which is why it can afford to be the most beautiful thing in the app. It must also be true: only what you really walked, and only once.",
  today: "Every time you open Me, all the pictures are set down again and the last walk draws itself again. The moment a neighborhood is new looks the same as any Tuesday. And the pictures sit on top of the walks, so the line is mostly hidden.",
  change: "The walk you just did draws itself on the paper map, once, and as the line comes to its end the neighborhood's picture is set down beside it. Nothing else moves. Next time you open Me, it's all simply there.",
  tries: ["Tap See your Boston, then Map, then Me again.", "Leave while it's still drawing: nothing is lost.", "Compare it with inking the streets or filling the outline, and ask how much of that you walked."],
  versions: [
    { id: "today", name: "Today", note: "The same small show, on every visit." },
    { id: "line", name: "Your walk draws itself", pick: true, note: "Once: the line you walked, then its picture beside it. Nothing you didn't walk." },
    { id: "ink", name: "The streets are inked in", note: "Handsome, but not true. To be seen at all, the ink has to reach about 320 m to either side of your walk." },
    { id: "outline", name: "The outline fills", note: "Simple and clear. But it says you've done all of Back Bay, and you've walked a few streets of it." },
  ],
  compare: ["today", "line"],
  demo: [["see", undefined, 2300], ["tab", "Map", 600], ["tab", "Me", 1600]],
  spec: [["When", "the first time Me opens after a finish that added a neighborhood. Once"], ["Your walk", "draws from its first stop, 900 ms, thread curve"], ["Its picture", "set down beside the walk, 280 ms, as the line comes to its end"], ["Everything else", "still: the other pictures don't move"], ["Leaving early", "it's finished behind you, and never replays"], ["Every other visit", "nothing moves"], ["Said aloud", "Back Bay is new on your map."], ["Less motion", "the line is there, the picture fades in, 160 ms"]],
  build(p) {
    const today = p.is === "today", ink = p.is === "ink", spots = today ? TODAY : ASIDE, id = `inked${uid++}`, all = [...OLD, NEW];
    const fin = p.put(`<section class="finish as-page">${heroOf(shape(P.walks[NEW], [[171.5, 251.6], [65.1, 300.9]]), "none")}<div class="finish-head"><h1>You walked Copley and Newbury</h1><p class="finish-facts">2 stops, 1 mi, 47 min</p><p class="finish-saved">${icon("check", 15, 2.2)}Saved to your Boston</p></div><div class="finish-kept"><b>Back Bay is new on your map</b><button type="button" class="link" data-do="see" data-press="link">See your Boston</button></div><div class="bar"><button type="button" class="secondary" data-press="btn">Done</button><button type="button" class="primary" data-press="btn">${icon("share", 19)}Share this walk</button></div></section>`);
    const me = p.put(`<section class="tabpage mine" hidden><div class="mine-top"><i>Y</i><b>You</b></div><h1>Your Boston</h1><p class="mine-say">${BEFORE}</p><div class="mine-map"><svg viewBox="0 0 390 440" width="390" height="440" aria-hidden="true">
      <defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="390" height="440"><g fill="none" stroke="#FFF" stroke-width="50" stroke-linecap="round" stroke-linejoin="round">${OLD.map(n => `<path d="${P.walks[n]}"/>`).join("")}<path class="inking" pathLength="1" d="${P.walks[NEW]}"/></g></mask></defs>
      <rect width="390" height="440" fill="var(--art-land)"/>${P.land}${ink ? `<g mask="url(#${id})" class="small-streets">${P.lanes}</g>` : ""}${P.streets}${P.water}${p.is === "outline" ? all.map(n => `<path class="hood ${n === NEW ? "is-new" : ""}" d="${P.areas[n].d}"/>`).join("") : ""}
      <g class="ways">${all.map(n => `<path class="${n === NEW ? "is-new" : ""}" pathLength="1" d="${P.walks[n]}"/>`).join("")}</g><g class="ways is-top">${all.map(n => `<path class="${n === NEW ? "is-new" : ""}" pathLength="1" d="${P.walks[n]}"/>`).join("")}</g></svg>
      ${all.map(n => `<div class="spot ${n === NEW ? "is-new" : ""}" style="left:${spots[n][0]}px;top:${spots[n][1]}px;--s:${spots[n][2]}px"><span class="spot-in"><span class="spot-art">${art(P.areas[n].art)}</span><span class="spot-name">${n}</span></span></div>`).join("")}</div></section>`);
    const plain = p.put(`<section class="tabpage" hidden><div class="plain"><h1>Find a walk</h1><small>The map and the list live here.</small></div></section>`), bar = LAB.html(PARTS.tabbar("Me")), told = p.put(`<p class="sr" role="status"></p>`); bar.hidden = true; p.root.append(bar);
    const ways = p.$$(".ways .is-new"), fresh = p.$(".spot.is-new .spot-in"), pics = p.$$(".spot-in"), inking = p.$(".inking"), hood = p.$(".hood.is-new"); let seen = false;
    const page = name => { fin.hidden = true; bar.hidden = false; me.hidden = name !== "Me"; plain.hidden = name === "Me"; bar.querySelectorAll(".tab").forEach(t => t.classList.toggle("is-on", t.dataset.do === `tab:${name}`)); };
    function open(take) {
      p.$(".mine-say").textContent = AFTER;
      if (today) { // every visit, as recorded
        pics.forEach((el, i) => take.move(el, { opacity: 1, transform: "translateY(0px) scale(1)" }, { from: { opacity: 0, transform: "translateY(-10px) scale(.94)" }, at: i * 40, for: DUR.moderate, name: "Every picture is set down" }));
        ways.forEach(el => take.move(el, { strokeDashoffset: "0" }, { from: { strokeDashoffset: "1" }, at: 200, for: 900, ease: EASE.inOut, name: "The last walk draws" })); return;
      }
      if (seen) return; seen = true; told.textContent = "Back Bay is new on your map.";
      ways.forEach(el => take.move(el, { strokeDashoffset: "0" }, { from: { strokeDashoffset: "1" }, at: 200, for: DUR.moment, ease: EASE.thread, name: "Your walk draws itself" }));
      if (ink) { const set = q => { inking.style.strokeDashoffset = String(1 - Math.min(1, q * 1.15)); inking.style.strokeWidth = String(6 + 44 * q); }; take.draw("ink", set, { at: 350, for: DUR.moment, name: "The small streets are inked in" }); }
      if (hood) take.move(hood, { opacity: 1 }, { from: { opacity: 0 }, at: 200, for: 700, ease: "ease", name: "The outline fills" });
      take.move(fresh, { opacity: 1, transform: "translateY(0px) scale(1)" }, { from: { opacity: 0, transform: "translateY(-10px) scale(.94)" }, at: 1000, for: DUR.moderate, name: "Its picture is set down", calm: "fade" });
    }
    return { do: { see() { if (fin.hidden) return; const take = p.start("see"); page("Me"); p.focus(me.querySelector("h1")); open(take); }, tab(name) { if (bar.hidden || !["Map", "Me"].includes(name)) return; const was = !me.hidden; if (was === (name === "Me")) return; const take = p.start("tab"); page(name); if (name === "Me") open(take); }, none() {} } };
  },
});
})();
