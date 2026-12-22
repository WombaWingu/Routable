// Runs inside the lab's page: plays one version of one prototype in every way it can be played and says where it ends up
// differently. Used by check-prototypes.mjs (Chromium) and safari.mjs (Safari on an iPhone simulator), so both test the same.
"use strict";
{ // remember every run, not only the last: an interrupted one still has animations to finish
  const start = Phone.prototype.start;
  Phone.prototype.start = function (label) { const take = start.call(this, label); (this.all ??= []).push(take); return take; };
}
window.CHECK = {
  FAIR: { "finish/auto replay": "the replay is already playing by itself, so its button can't be reached yet" }, // differences that are the point

  see() { // what can be seen in the phone: every visible thing, its words, where it is, and its colours
    const phone = LAB.phones[0], out = [], seen = new Map([[phone.root, 1]]), r = v => Math.round(v * 2) / 2;
    for (const el of phone.root.querySelectorAll("*")) {
      const cs = getComputedStyle(el), alpha = (seen.get(el.parentElement) ?? 0) * cs.opacity; seen.set(el, alpha);
      if (alpha < .02 || cs.visibility === "hidden" || cs.display === "none" || el.closest(".sr, defs, .finger, [aria-hidden=true].roll")) continue;
      const b = phone.box(el); if (b.y >= phone.H - .5 || b.y + b.h <= .5 || b.x >= 389.5 || b.x + b.w <= .5 || (!b.w && !b.h)) continue; // off the screen
      const words = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data.trim()).join(" ").trim();
      out.push([el.tagName.toLowerCase(), String(el.className.baseVal ?? el.className).replace(/\s+/g, " ").trim(), words, r(b.x), r(b.y), r(b.w), r(b.h), Math.round(alpha * 50) / 50, cs.backgroundColor, cs.color, el.tagName === "path" ? `${cs.stroke} ${(el.getAttribute("d") ?? "").replace(/\d+\.\d+/g, v => Math.round(v))}`.slice(0, 160) : ""].join("|"));
    }
    return out;
  },

  settle() { // to the end of everything still going, whichever action set it off
    for (const phone of LAB.phones) {
      const finish = a => { try { a.finish(); } catch { a.cancel(); } };
      document.getAnimations().filter(a => phone.root.contains(a.effect?.target)).forEach(finish);
      [...phone.drawing.values()].forEach(run => { finish(run.animation); run.show(); });
      phone.all?.forEach(take => take.animations.forEach(a => { if (a.playState !== "idle") finish(a); })); phone.take?.close(); // also those on things already taken off the page
    }
  },

  /** Lengths and starts in a recommended version that aren't the app's own, unless a finger, a distance, a server or the line itself decides them. */
  offScale(id, version) {
    const own = [0, 1, 100, 150, 160, 200, 280, 340, 420, 900], decided = /finger|You carry it|It lifts|step back|Neighbours|Numbers that changed|server|being built|carries on|Each stop lights|retold/, answer = id === "suggest";
    const { demo } = LAB.scenes.find(s => s.id === id); Object.assign(LAB, { calm: false, night: false, demoRun: null }); LAB.open(id, [version]); for (const [action, arg] of demo) { LAB.do(action, arg, {}); CHECK.settle(); }
    return [...new Set(LAB.phones[0].all.flatMap(take => take.tracks).filter(t => !decided.test(t.name) && (!own.includes(Math.round(t.for)) || (!answer && Math.round(t.at) % 50))).map(t => `${id}/${version} "${t.name}" ${Math.round(t.at)}+${Math.round(t.for)}`))];
  },

  /** With a keyboard: after every step that has a button, the focus is on something you can see and use, and it got there at once. */
  async keeps(id, version, calm = false) {
    const lost = [], live = () => { const el = document.activeElement, cs = el && getComputedStyle(el); return el?.closest(".screen") && !el.disabled && !el.closest("[inert], [hidden]") && cs.visibility !== "hidden" && el.getClientRects().length; };
    Object.assign(LAB, { calm, night: false, demoRun: null }); LAB.open(id, [version]);
    for (const [action, arg] of LAB.scenes.find(s => s.id === id).demo) {
      const el = LAB.phones[0].$(`[data-do="${CSS.escape(arg === undefined ? action : `${action}:${arg}`)}"]`); if (!el) { LAB.do(action, arg); CHECK.settle(); continue; }
      el.focus(); el.click(); await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); if (!live()) lost.push(`${id}/${version}${calm ? ", less motion" : ""}: ${action} leaves the focus nowhere`);
      CHECK.settle(); await new Promise(done => setTimeout(done, 40)); if (!live()) lost.push(`${id}/${version}${calm ? ", less motion" : ""}: once ${action} has settled the focus is nowhere`);
    }
    return lost;
  },

  travelling() { // properties that move something, with two different values
    const same = (a, b) => { try { return new DOMMatrix(a === "none" ? "" : a).toString() === new DOMMatrix(b === "none" ? "" : b).toString(); } catch { return a === b; } };
    return document.getAnimations().filter(a => a.effect?.target?.closest?.(".screen") && a.playState === "running").flatMap(a => { const frames = a.effect.getKeyframes(); return ["transform", "translate", "scale", "rotate", "clipPath", "width", "height", "left", "top", "strokeDashoffset"].filter(k => frames.some(f => f[k] != null && !same(f[k], frames[0][k]))); });
  },

  /** Set, played, interrupted, with less motion, at night. `every`: also after each step of the demo, not only the last. */
  async run(id, version, { every = true } = {}) {
    const scene = LAB.scenes.find(s => s.id === id), demo = scene.demo, problems = [], wait = ms => new Promise(done => setTimeout(done, ms)); let runs = 0;
    const start = (calm = false, night = false) => { Object.assign(LAB, { calm, night, demoRun: null }); LAB.open(id, [version]); }, step = ([action, arg], instant) => LAB.do(action, arg, { instant });
    const settled = async (extra = 0) => { for (let i = 0; i < 2; i++) { CHECK.settle(); await wait(i ? 30 : 30 + extra); } CHECK.settle(); await wait(20); return CHECK.see(); };
    const differ = (a, b) => { const left = new Map(); a.forEach(x => left.set(x, (left.get(x) ?? 0) + 1)); const extra = []; for (const x of b) left.get(x) ? left.set(x, left.get(x) - 1) : extra.push(x); return [...[...left].filter(([, n]) => n > 0).map(([x]) => `gone ${x}`), ...extra.map(x => `new ${x}`)]; };
    for (let n = every ? 1 : demo.length; n <= demo.length; n++) {
      const steps = demo.slice(0, n), late = steps.some(([a]) => a === "save") ? scene.settles ?? 0 : 0, last = n === demo.length; if (steps.some(([a]) => CHECK.FAIR[`${id}/${version} ${a}`])) continue;
      start(); for (const s of steps) step(s, true); const goal = await settled();
      const compare = (how, seen) => { runs += 1; const d = differ(goal, seen); if (d.length) problems.push(`after ${steps.map(s => s[0]).join(", ")} ${how} it ends differently (${d.length}): ${d.slice(0, 3).join(" ; ")}`); };
      if (last) { start(); for (const s of steps) { step(s, false); await wait(16); CHECK.settle(); await wait(16); } compare("played through", await settled(late)); }
      start(); for (const [i, s] of steps.entries()) { step(s, false); await wait([90, 45, 130, 20][i % 4]); } compare("interrupted", await settled(late));
      if (last) {
        start(true); for (const s of steps) { step(s, false); await wait(30); const moving = CHECK.travelling(); if (moving.length) problems.push(`with less motion ${s[0]} still moves ${[...new Set(moving)]}`); CHECK.settle(); await wait(16); } compare("with less motion", await settled(late));
        start(false, true); for (const s of steps) step(s, true);
      }
    }
    return { runs, problems };
  },
};
