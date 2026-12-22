"use strict";
(() => {
const { D, CityMap, walk, art, icon } = PARTS, { DUR, EASE } = LAB;

const PAGES = {
  Map: `<div class="map-spot"></div><section class="sheet" style="height:430px"><div class="handle"></div><div class="list-head" style="margin:4px 0 12px"><h2>Find a walk</h2></div><div class="two"><button type="button" class="primary" data-press="btn">${icon("walk", 18)}Near me</button><button type="button" class="secondary" data-press="btn">${icon("arrive", 18)}Pick a place</button></div><p class="small-head">Right now</p><div class="rail-cards">${["cannoli-showdown", "market-to-harbor"].map(id => { const w = walk(id); return `<div class="now"><div>${art(w.art)}</div><b>${w.name}</b><span>${w.area}, ${w.time}</span></div>`; }).join("")}</div></section>`,
  Feed: `<div class="plain"><h1>Feed</h1><div class="segments"><span class="is-on">Friends</span><span>Community</span></div><div class="who"><i>A</i><b>Ana</b><small>Dec 20, Back Bay</small></div><div class="post-art">${art("bowfronts")}</div><h2>Copley and Newbury</h2><small>From Boston Public Library to Public Garden. 2 stops, about 45 min.</small></div>`,
  Me: `<div class="plain"><h1>Your Boston</h1><small class="lead">Three walks since October, through Beacon Hill, Downtown and the North End.</small></div><svg class="paper" viewBox="0 0 ${D.paper.w} ${D.paper.h}" width="390" height="440" aria-hidden="true"><rect width="${D.paper.w}" height="${D.paper.h}" fill="var(--art-land)"/>${D.paper.land}${D.paper.streets}${D.paper.water}</svg>`,
  Settings: `<div class="plain"><h1>Settings</h1>${["Your name and picture", "Walking with", "Look", "Less motion", "What friends can see", "Your data"].map(t => `<div class="set">${t}${icon("chevronRight", 18)}</div>`).join("")}</div>`,
};

LAB.scene({
  id: "tabs", group: 1, title: "Moving between tabs",
  lead: "Four places that are always there, and a change you make on almost every visit. The best movement here is almost none: the tab should know it was touched before the page has had time to arrive.",
  today: "The tab shrinks by 3% under the finger and nothing else happens until the new page is built. That took 48 to 96 ms after the finger lifts on a processor slowed four times, on top of the 80 ms or so the finger is down.",
  change: "The tab takes its colour the moment it's touched. The page is then simply there. If the finger slides away, the colour goes back.",
  tries: ["Press and hold a tab: the recommended one is already on.", "Switch to a slow phone below and compare.", "Go around all four tabs quickly in the version that fades."],
  options: [{ id: "page", name: "The next page takes", values: [["90", "90 ms, a slow phone"], ["20", "20 ms, a new phone"]] }],
  versions: [
    { id: "today", name: "Today", note: "Tab and page change together, once the page is ready." },
    { id: "touch", name: "On touch", pick: true, note: "The tab is on from the first touch. The page doesn't perform." },
    { id: "travel", name: "The bar travels", note: "The mark slides across while a whole new page arrives. Two things to look at." },
    { id: "fade", name: "The page fades", note: "Soft, and 200 ms of waiting, every time." },
  ],
  compare: ["today", "touch"],
  hold: 90,
  demo: [["tab", "Feed", 700], ["tab", "Me", 700], ["tab", "Settings", 700], ["tab", "Map", 700]],
  spec: [["Tab on", "at touch-down, 100 ms colour"], ["Finger slides off", "colour returns, 100 ms"], ["Page", "no transition"], ["Tab bar leaves", "200 ms down, when a walk's own buttons take its place"], ["Tab bar returns", "200 ms up"], ["Less motion", "the same"]],
  build(p) {
    const wait = +p.option("page"), pages = {};
    for (const [name, markup] of Object.entries(PAGES)) { pages[name] = p.put(`<section class="tabpage" data-page="${name}" ${name === "Map" ? "" : "hidden"}>${markup}</section>`); }
    const map = new CityMap(p, { cam: { x: 330, y: 160, z: .19 } }); D.walks.forEach(w => map.route(w.path, { width: 5, faint: true })); pages.Map.querySelector(".map-spot").replaceWith(map.el);
    const bar = LAB.html(PARTS.tabbar("Map")); p.root.append(bar); let on = "Map";
    const slider = p.is === "travel" ? (bar.classList.add("has-slider"), bar.appendChild(LAB.html(`<i class="slider"></i>`))) : null, at = name => `translateX(${["Map", "Feed", "Me", "Settings"].indexOf(name) * 79}px)`;
    if (slider) slider.style.transform = at("Map");
    const light = name => bar.querySelectorAll(".tab").forEach(t => { const me = t.dataset.do === `tab:${name}`; t.classList.toggle("is-on", me); me ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current"); });
    const turn = name => Object.entries(pages).forEach(([n, el]) => { el.hidden = n !== name; });
    return { do: { tab(name) {
      if (name === on) return;
      const was = on, take = p.start("tab"); on = name;
      if (p.is === "today" || p.is === "fade") light(was); else light(name);
      const ready = () => { turn(name); light(name); }, undo = () => { turn(was); if (p.is === "today" || p.is === "fade") light(was); };
      take.flip("page", wait, ready, undo);
      take.draw("wait", () => {}, { for: wait, ease: "linear", name: "The page is being built", calm: "keep" });
      if (p.is === "travel") take.move(slider, { transform: at(name) }, { for: DUR.base, ease: EASE.inOut, name: "The bar slides across" });
      if (p.is === "fade") take.move(pages[name], { opacity: 1 }, { from: { opacity: 0 }, at: wait, for: DUR.base, ease: "ease", name: "The page fades in", calm: "keep" });
    } } };
  },
});
})();
