"use strict";
(() => {
const { D, card, icon, words } = PARTS, { DUR, EASE } = LAB;
const TIME = [["under", "Under 1½ h", m => m < 90], ["mid", "1½–2½ h", m => m >= 90 && m <= 150], ["over", "Over 2½ h", m => m > 150]], COST = ["Free", "$", "$$", "$$$"];
const fits = (time, cost) => ([m, c]) => (!time.size || TIME.some(([id, , test]) => time.has(id) && test(m))) && (!cost.size || cost.has(c));
const say = n => `${n} ${n === 1 ? "walk" : "walks"}`;

LAB.scene({
  id: "filters", group: 1, title: "Narrowing the list",
  lead: "Filters are tapped three or four at a time. Each tap should land in the chip at once, and the only other thing that should catch your eye is what it changed: the numbers.",
  today: "A chip swaps its colours in one frame, with no answer to the finger, and every count jumps at the same moment. It's quick, but it gives no hint of which numbers moved.",
  change: "The chip gives a little under the finger and takes its colour as you lift. Counts that changed cross to their new digits; counts that didn't stay perfectly still. Nothing slides, nothing bounces.",
  tries: ["Tap Under 1½ h, then Free. Watch only the counts that move.", "Tap five chips as fast as you can. Nothing waits for you to finish.", "Try the version that pops, twice in a row."],
  versions: [
    { id: "today", name: "Today", note: "Everything changes in one frame." },
    { id: "tint", name: "Colour and digits", pick: true, note: "The chip answers. Only the numbers that changed move." },
    { id: "pop", name: "Chips pop", note: "Each chip jumps and draws a tick over its count. Fun once, noise by the third." },
  ],
  compare: ["today", "tint"],
  demo: [["panel", undefined, 700], ["time", "under", 800], ["cost", "Free", 800], ["cost", "Free", 700], ["cost", "$", 800], ["clear", undefined, 800], ["time", "mid", 700], ["panel", undefined, 700]],
  spec: [["Press", "chip to 97% and a little darker, 100 ms in, 160 ms out"], ["Chip colour", "100 ms, ease"], ["Counts", "only those that changed: 7 px and a fade, 160 ms"], ["No walks left", "chip fades to its off look, 100 ms"], ["Panel in", "200 ms, 8 px, from the Filters button"], ["Panel out", "fades in 100 ms while the list closes up in 150 ms"], ["Results", "in place at once, no entrance for the cards"], ["Less motion", "colours cross, numbers swap"]],
  build(p) {
    const today = p.is === "today", chipPress = today ? "" : "chip", time = new Set(), cost = new Set(); let open = false;
    const chip = (kind, id, name) => `<button type="button" class="fchip" data-do="${kind}:${id}" data-press="${chipPress}" aria-pressed="false">${name}<b class="count">0</b>${p.is === "pop" ? `<svg class="tick" viewBox="0 0 14 14" aria-hidden="true"><path d="m2 7.5 3.4 3.5L12 3.5" pathLength="1"/></svg>` : ""}</button>`;
    p.put(`<div class="page" data-scrolls><div class="find"><span class="field">${icon("search", 18)}Walks, places</span><button type="button" class="filters" data-do="panel" data-press="${chipPress}">${icon("sliders", 16)}Filters<b class="how-many"></b></button></div>
      <section class="panel" hidden><h3>Find a walk</h3><p>Time</p><div class="chips">${TIME.map(([id, name]) => chip("time", id, name)).join("")}</div><p>Cost</p><div class="chips">${COST.map(c => chip("cost", c, c)).join("")}</div><div class="panel-do"><button type="button" class="link" data-do="clear" data-press="${chipPress && "link"}">Clear all</button><button type="button" class="primary" data-do="panel" data-press="btn"><span class="total">Show ${say(D.tally.length)}</span></button></div></section>
      <div class="results"><div class="list-head"><h2>Walks in Boston</h2><span class="tell">${say(D.tally.length)}</span></div><ul class="cards"></ul></div></div>`);
    p.root.append(LAB.html(PARTS.tabbar("Map")));
    const panel = p.$(".panel"), results = p.$(".results"), filters = p.$(".filters"), many = p.$(".how-many");

    function show(take) {
      const n = time.size + cost.size, left = D.tally.filter(fits(time, cost)).length;
      for (const el of p.$$(".fchip")) {
        const [kind, id] = el.dataset.do.split(":"), on = (kind === "time" ? time : cost).has(id), was = el.getAttribute("aria-pressed") === "true";
        const count = D.tally.filter(kind === "time" ? fits(new Set([id]), cost) : fits(time, new Set([id]))).length, off = !count && !on;
        if (on !== was || off !== el.disabled) {
          const change = () => { el.setAttribute("aria-pressed", on); el.disabled = off; };
          if (today) change(); else take.restyle(el, change, ["backgroundColor", "color", "borderColor", "opacity"], { name: "The chip takes its colour" });
          if (p.is === "pop" && on !== was) { take.move(el, { transform: "scale(1)" }, { from: { transform: "scale(1)" }, via: [{ transform: "scale(1.09)", offset: .4 }], for: 320, name: "The chip pops" }); take.move(el.querySelector("path"), { strokeDashoffset: on ? "0" : "1" }, { from: { strokeDashoffset: on ? "1" : "0" }, at: on ? 90 : 0, for: 200, name: "A tick draws itself" }); el.classList.toggle("has-tick", on); }
        }
        words(take, el.querySelector(".count"), String(count), { name: "Counts that changed" });
      }
      words(take, p.$(".total"), left ? `Show ${say(left)}` : "No walks left", { name: "Counts that changed" }); words(take, p.$(".tell"), say(left), { name: "Counts that changed" });
      if (Number(many.textContent || 0) !== n) { many.textContent = n || ""; const change = () => filters.classList.toggle("is-on", n > 0); today ? change() : take.restyle(filters, change, ["backgroundColor", "color", "borderColor"], { name: "The chip takes its colour" }); }
      p.$(".cards").innerHTML = D.walks.filter(w => fits(time, cost)([w.minutes, w.cost])).slice(0, 6).map(w => card(w, chipPress && "card", "nothing")).join("");
    }
    show(p.start("open")); p.take = null;
    return { do: {
      panel() {
        const take = p.start("panel"); open = !open; filters.setAttribute("aria-expanded", open); if (!open) p.focus(filters);
        if (today) { panel.hidden = !open; return; }
        if (open) { panel.hidden = false; const h = panel.offsetHeight + 10; take.move(panel, { opacity: 1, transform: "translateY(0px)" }, { from: { opacity: 0, transform: "translateY(-8px)" }, name: "The panel drops in", calm: "fade" }).move(results, { transform: "translateY(0px)" }, { from: { transform: `translateY(${-h}px)` }, name: "The list makes room" }); }
        else { const h = panel.offsetHeight + 10; take.move(panel, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "The panel leaves" }).move(results, { transform: `translateY(${-h}px)` }, { for: DUR.exit, name: "The list closes up" }).tidy(() => { if (!open) { panel.hidden = true; results.style.transform = "translateY(0px)"; } }); }
      },
      time(id) { const take = p.start("time"); time.has(id) ? time.delete(id) : time.add(id); show(take); },
      cost(id) { const take = p.start("cost"); cost.has(id) ? cost.delete(id) : cost.add(id); show(take); },
      clear() { const take = p.start("clear"); time.clear(); cost.clear(); show(take); },
    } };
  },
});
})();
