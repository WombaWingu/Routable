"use strict";
(() => {
const { CityMap, walk, icon, art, badge, cubic } = PARTS, { DUR, EASE } = LAB, w = walk("esplanade-sunset-loop"), UP = 272, TOP = 48;
const THREAD = cubic(.35, .08, .24, 1), when = f => { let [lo, hi] = [0, 1]; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; THREAD(mid) < f ? lo = mid : hi = mid; } return (lo + hi) / 2; }; // when the drawing line gets there

/** A walk as its own shape, with each stop's place along the line (never before the stop that came before it). */
function shape(d, stops) {
  const n = d.match(/-?[\d.]+/g).map(Number), pts = Array.from({ length: n.length / 2 }, (_, i) => [n[i * 2], n[i * 2 + 1]]), gone = [0]; pts.forEach((q, i) => { if (i) gone.push(gone[i - 1] + Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1])); });
  let after = 0; const at = stops.map((s, k) => { if (!k) return 0; if (k === stops.length - 1) return 1; let best = [Infinity, after]; for (let i = after + 1; i < pts.length; i++) { const far = Math.hypot(pts[i][0] - s[0], pts[i][1] - s[1]); if (far < best[0]) best = [far, i]; } after = best[1]; return gone[after] / gone.at(-1); });
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]); return { d, stops, at, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}
const drawing = (s, width, height, line, dot) => { const k = Math.min(width / s.w, height / s.h), pad = (line / 2 + dot) / k; return `<svg class="walk-drawing" width="${s.w * k + pad * 2 * k}" height="${s.h * k + pad * 2 * k}" viewBox="${s.x - pad} ${s.y - pad} ${s.w + pad * 2} ${s.h + pad * 2}" aria-hidden="true"><path pathLength="1" d="${s.d}" style="stroke-width:${line / k}"/>${s.stops.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${dot / k}" style="stroke-width:${2.5 / k}"/>`).join("")}</svg>`; };
const heroOf = (s, action) => `<button type="button" class="night" data-do="${action}" data-press="link"><span class="night-art">${drawing(s, 118, 100, 5, 4.5)}</span><span class="night-label">${icon("play", 18)}Replay your journey</span></button>`;
Object.assign(PARTS, { shape, drawing, heroOf, when });

LAB.scene({
  id: "finish", group: 3, title: "Finishing a walk",
  lead: "This is the last thing ontheway says about a walk. It should feel like an arrival: your own walk, drawn as you walked it. And it should let you go, because you may be standing outside in the cold.",
  today: "The page rises, the heading fades up at 140 ms, the list at 200, the buttons at 300, and the drawing runs to 1,320. Three layers of entrance on one page. The stops light up on a steady beat while the line doesn't run steadily, so they lag behind it.",
  change: "The page arrives complete: everything can be read and pressed from the first frame. One thing performs, the line, and each stop lights as the line reaches it. The full replay is one tap away and never starts by itself.",
  tries: ["Finish, and tap Done while the line is still drawing.", "Tap Replay your journey, then leave halfway.", "Compare with the version that plays the replay first, twice."],
  versions: [
    { id: "today", name: "Today", note: "Beautiful, in three layers. 1.4 seconds until it's still." },
    { id: "short", name: "One line performs", pick: true, note: "Readable at once. The walk draws itself in under a second." },
    { id: "still", name: "Everything still", note: "Kind and flat. It could be any confirmation page." },
    { id: "auto", name: "The replay plays first", note: "Moving the first time. By the third walk you're looking for Skip." },
  ],
  compare: ["today", "short"],
  demo: [["finish", undefined, 2000], ["replay", undefined, 2600], ["leave", undefined, 700]],
  spec: [["Saved first", "the finish is stored before anything moves"], ["Page", "rises with the card, 340 ms, sheet curve, words already on it"], ["The line", "900 ms from 100 ms, thread curve, the walk's real shape"], ["Each stop", "160 ms, when the line reaches it, from 60%"], ["Buttons", "work from the first frame; leaving ends the drawing"], ["Replay", "only when you ask: the picture opens to the whole screen, 340 ms"], ["Leaving it", "200 ms back into the picture"], ["Seen again", "opened from Me later: no drawing, it's simply there"], ["Less motion", "page fades in 160 ms with the finished drawing"]],
  build(p) {
    const today = p.is === "today", s = shape(w.sketch.d, w.sketch.stops), map = new CityMap(p, { h: UP + 24 }); map.look(map.fit(w.path, { top: 74, bottom: 46, left: 50, right: 50 }));
    map.route(w.path, { colour: "var(--walked)" }); w.stops.forEach((q, i) => map.pin(i, q.at, { n: i + 1 }).el.classList.add("is-done"));
    p.put(`<section class="sheet" style="top:${UP}px;padding:0"><div class="there" style="opacity:1"><div class="there-art">${art("gate")}</div><h2>${w.stops[3].name}</h2><div class="steps">${w.stops.map((_, i) => `${i ? "<i></i>" : ""}<b class="${i === 3 ? "is-on" : "is-past"}">${i + 1}</b>`).join("")}</div><p class="say">${w.stops[3].note}</p></div></section>`);
    p.put(`<div class="bar"><button type="button" class="primary" data-do="finish" data-press="btn">Finish the walk</button></div>`);
    const page = p.put(`<section class="finish" style="top:${TOP}px" hidden>${heroOf(s, "replay")}<div class="finish-head"><h1>You walked Esplanade Sunset Loop</h1><p class="finish-facts">4 stops, 2.2 mi, 1 hr 34 min</p><p class="finish-saved">${icon("check", 15, 2.2)}Saved to your Boston</p></div><div class="finish-ask"><b>Your favorite stop</b>${w.stops.slice(0, 2).map((q, i) => `<div class="ask">${badge(i + 1)}<span><b>${q.name}</b><small>${q.note}</small></span></div>`).join("")}</div></section>`);
    const foot = p.put(`<div class="bar finish-bar" hidden><button type="button" class="secondary" data-do="done" data-press="btn">Done</button><button type="button" class="primary" data-press="btn">${icon("share", 19)}Share this walk</button></div>`);
    const show = p.put(`<section class="theatre" hidden><div class="theatre-art">${drawing(s, 286, 400, 7, 7)}</div><p class="theatre-name"></p><button type="button" class="round" data-do="leave" data-press="round" aria-label="Close the replay">${icon("close", 19)}</button></section>`), said = show.querySelector(".theatre-name"), shutter = show.querySelector("button");
    const line = page.querySelector(".walk-drawing path"), dots = [...page.querySelectorAll("circle")], big = show.querySelector("path"), bigDots = [...show.querySelectorAll("circle")]; let state = "walking"; // walking | done | replay
    const small = `inset(${TOP}px 0px ${p.H - TOP - 182}px 0px round 22px)`, full = "inset(0px 0px 0px 0px round 0px)";

    const draw = (take, path, circles, at, ms, dot, name) => {
      take.move(path, { strokeDashoffset: "0" }, { from: { strokeDashoffset: "1" }, at, for: ms, ease: EASE.thread, name });
      circles.forEach((c, i) => { const t = at + (today && ms > 1000 && ms < 1200 ? 80 + s.at[i] * 820 : when(s.at[i]) * ms); take.move(c, { opacity: 1, transform: "scale(1)" }, { from: { opacity: 0, transform: "scale(.6)" }, at: t, for: dot, name: "Each stop lights" }); });
    };
    function settle(take, at = 0) { // the page itself
      page.hidden = foot.hidden = false; const rise = { transform: `translateY(${UP - TOP}px)` };
      if (p.is === "still") { take.move(page, { opacity: 1 }, { from: { opacity: 0 }, at, for: DUR.quick, ease: "ease", name: "The page fades in", calm: "keep" }); return; }
      if (p.is !== "auto") take.move(page, { transform: "translateY(0px)" }, { from: rise, at, for: DUR.large, ease: EASE.drawer, name: "The page rises", calm: "fade" });
      if (today) { const up = (el, from, ms, name) => take.move(el, { opacity: 1, transform: "translateY(0px)" }, { from: { opacity: 0, transform: "translateY(12px)" }, at: from, for: ms, name });
        up(page.querySelector(".finish-head"), 140, 500, "Heading and facts fade up"); up(page.querySelector(".finish-ask"), 200, 500, "The list fades up"); draw(take, line, dots, 220, 1100, DUR.moderate, "The line draws"); return; }
      if (p.is === "short") draw(take, line, dots, 100, DUR.moment, DUR.quick, "The line draws");
    }
    function play(take, at, ms) { // the replay: the same shape, told slowly
      show.hidden = false; show.inert = false; draw(take, big, bigDots, at, ms, DUR.base, "The walk is retold"); said.textContent = "";
      if (p.calm) { said.innerHTML = w.stops.map((q, i) => `${i + 1} ${q.name}`).join("<br>"); return; }
      w.stops.forEach((q, i) => take.flip(`name${i}`, at + when(s.at[i]) * ms + 1, () => { said.textContent = `${i + 1}  ${q.name}`; }, () => { if (said.textContent.startsWith(i + 1)) said.textContent = i ? `${i}  ${w.stops[i - 1].name}` : ""; }));
    }
    const shut = () => { if (state !== "replay") { show.hidden = true; } };
    return { do: {
      finish() {
        if (state !== "walking") return; const take = p.start("finish"), tell = () => p.focus(page.querySelector("h1"));
        if (p.is === "auto" && !p.calm) { state = "replay"; show.style.clipPath = full; settle(take); p.focus(shutter); const END = 5900 + DUR.moderate; play(take, 300, 5200);
          take.move(show, { opacity: 0 }, { from: { opacity: 0 }, via: [{ opacity: 1, offset: DUR.base / END }, { opacity: 1, offset: 5900 / END }], for: END, ease: "linear", name: "The replay takes over, then the page" }).flip("over", END, () => { if (state === "replay") state = "done"; }, () => {}).tidy(() => { show.hidden = state !== "replay"; show.style.opacity = 1; }); return; }
        state = "done"; settle(take); tell();
      },
      replay() {
        if (state !== "done") return; const take = p.start("replay"); state = "replay"; show.style.opacity = 1;
        take.move(show, { clipPath: full }, { from: { clipPath: small }, for: DUR.large, ease: EASE.drawer, name: "The picture opens out", calm: "fade" }); play(take, 260, 4200); p.focus(shutter);
      },
      leave() { if (state !== "replay") return; const take = p.start("leave"); state = "done"; show.inert = true; p.focus(page.querySelector(".night")); take.move(show, { clipPath: small, opacity: 0 }, { via: [{ opacity: 1, offset: .7 }], for: DUR.base, ease: EASE.drawer, name: "Back into the picture" }).tidy(shut); },
      done() { if (state !== "done") return; const take = p.start("done"); state = "walking"; p.focus(p.$('[data-do="finish"]')); const gone = () => { if (state === "walking") page.hidden = foot.hidden = true; }; take.move(page, { transform: `translateY(${p.H}px)` }, { for: DUR.base, name: "The page leaves", calm: "cut" }).tidy(gone); foot.hidden = true; if (p.calm) gone(); },
    } };
  },
});
})();
