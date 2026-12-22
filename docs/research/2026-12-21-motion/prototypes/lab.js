// The motion lab's engine. Every movement goes through one scheduler, so a run can be slowed down, stretched, scrubbed to
// any millisecond, interrupted by the next tap, or played with less motion. No libraries: the Web Animations API only,
// which is also what the report recommends for the app.
"use strict";

const LAB = window.LAB = { scenes: [], phones: [], speed: 1, length: 1, feel: "designed", calm: matchMedia("(prefers-reduced-motion: reduce)").matches, night: false, options: {} };
LAB.scene = scene => LAB.scenes.push(scene);

// ---------------------------------------------------------------- the app's tokens (app/motion.js) and the new ones
const DUR = LAB.DUR = { answer: 100, exit: 150, quick: 160, base: 200, moderate: 280, large: 340, map: 420, moment: 900 };
/** A spring as a CSS easing. damping 1 stops without passing its mark; `v` is the speed it starts with, in lengths per run. */
const spring = LAB.spring = (damping = 1, v = 0, w = 8) => {
  const at = t => damping >= 1
    ? 1 - Math.exp(-w * t) * (1 + (w - v) * t)
    : (wd => 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + (damping * w - v) / wd * Math.sin(wd * t)))(w * Math.sqrt(1 - damping ** 2));
  return `linear(${Array.from({ length: 33 }, (_, i) => i === 32 ? 1 : +at(i / 32).toFixed(4)).join(",")})`;
};
const EASE = LAB.EASE = {
  out: "cubic-bezier(0.23, 1, 0.32, 1)", inOut: "cubic-bezier(0.77, 0, 0.175, 1)", drawer: "cubic-bezier(0.32, 0.72, 0, 1)",
  thread: "cubic-bezier(0.35, 0.08, 0.24, 1)", colour: "ease", linear: "linear", builtIn: "ease-out",
};
const EASE_NAMES = new Map([[EASE.out, "ease-out"], [EASE.inOut, "in-out"], [EASE.drawer, "drawer"], [EASE.thread, "thread"], ["ease", "ease"], ["linear", "linear"], ["ease-out", "built-in ease-out"]]);
LAB.FEELS = {
  designed: ["As designed", null], out: ["Strong ease-out", EASE.out], drawer: ["Sheet curve", EASE.drawer],
  still: ["Spring, no overshoot", spring(1)], lively: ["Spring, slight overshoot", spring(.62, 0, 9)], linear: ["Linear", "linear"],
};

// ---------------------------------------------------------------- one run: everything that one action sets moving
const TRAVELS = new Set(["transform", "translate", "scale", "rotate", "clipPath", "width", "height", "left", "top", "strokeDashoffset", "borderRadius"]);

class Take {
  constructor(phone, label) { Object.assign(this, { phone, label, tracks: [], animations: [], draws: [], tidies: [], instant: phone.instant }); }

  /** Moves `el` to the styles in `to`, starting from what is on screen now: so a new tap can redirect it at any moment.
   *  `from` is only where it starts when it was at rest. calm: "cut" (default: it's simply there), "fade", or "keep". */
  move(el, to, { from, via = [], at = 0, for: ms = DUR.base, ease = EASE.out, name = "", calm = "cut" } = {}) {
    if (!el) return this;
    const live = el.__moves ??= {}, seen = getComputedStyle(el), quiet = this.phone.calm && calm !== "keep";
    for (const key of Object.keys(to)) {
      const running = live[key]?.playState === "running" || live[key]?.playState === "paused";
      let start = from?.[key] != null && !running ? from[key] : seen[key];
      let end = to[key], delay = at * LAB.length, length = ms * LAB.length, curve = LAB.FEELS[LAB.feel][1] ?? ease, steps = via;
      live[key]?.cancel(); delete live[key];
      el.style[key] = end;
      if (quiet && TRAVELS.has(key)) continue;
      if (quiet) { delay = 0; length = Math.min(length, DUR.quick); curve = "ease"; steps = []; }
      if (!TRAVELS.has(key) && LAB.feel !== "designed") curve = ease;
      this.#run(el, key, start, end, steps, { duration: length, delay, easing: curve }, name);
    }
    if (quiet && calm === "fade" && !("opacity" in to)) this.#run(el, "opacity", 0, seen.opacity, [], { duration: DUR.quick, delay: 0, easing: "ease" }, name);
    return this;
  }

  #run(el, key, start, end, via, timing, name) {
    if (this.instant || timing.duration + timing.delay < 1) return;
    const frames = [{ [key]: start }, ...via.map(v => ({ [key]: v[key], ...(v.offset != null && { offset: v.offset }) })).filter(v => v[key] != null), { [key]: end }];
    const animation = el.animate(frames, { ...timing, fill: "backwards" });
    animation.updatePlaybackRate(LAB.speed);
    (el.__moves ??= {})[key] = animation;
    this.animations.push(animation);
    this.#log(name, key, timing);
  }

  /** A class or attribute changes and `props` cross to their new values: colours, borders, shadows. */
  restyle(el, change, props = ["backgroundColor", "color", "borderColor", "boxShadow"], { at = 0, for: ms = DUR.answer, ease = "ease", name = "" } = {}) {
    const live = el.__moves ??= {}, was = Object.fromEntries(props.map(key => [key, getComputedStyle(el)[key]]));
    props.forEach(key => { live[key]?.cancel(); delete live[key]; });
    el.style.transition = "none"; change(); // the press recipe's own transition would start here and hide the new value
    const now = Object.fromEntries(props.map(key => [key, getComputedStyle(el)[key]])); el.style.transition = "";
    for (const key of props) if (now[key] !== was[key]) this.#run(el, key, was[key], now[key], [], { duration: ms * LAB.length, delay: this.phone.calm ? 0 : at * LAB.length, easing: ease }, name);
    return this;
  }

  /** For what CSS can't move (a route's shape, the camera): calls step(progress 0…1) every frame. The same key replaces itself.
   *  Without `cut` it carries on under the next action; with it, it stops there and cut(nextTake) puts things right. */
  draw(key, step, { at = 0, for: ms = DUR.large, ease = EASE.thread, name = key, calm = "cut", cut } = {}) {
    this.phone.drawing.get(key)?.stop();
    if (this.instant || (this.phone.calm && calm === "cut")) { step(1); return this; }
    const timing = { duration: ms * LAB.length, delay: at * LAB.length, easing: LAB.FEELS[LAB.feel][1] ?? ease };
    const animation = new Animation(new KeyframeEffect(null, null, { ...timing, fill: "both" }), document.timeline);
    const run = { animation, cut, show: () => step(animation.playState === "finished" ? 1 : animation.effect.getComputedTiming().progress ?? 1), stop: () => { animation.cancel(); this.phone.drawing.delete(key); this.draws = this.draws.filter(d => d !== run); } };
    animation.play(); animation.updatePlaybackRate(LAB.speed);
    this.phone.drawing.set(key, run); this.draws.push(run); this.animations.push(animation);
    run.show(); watch(this.phone);
    this.#log(name, "draw", timing);
    return this;
  }

  /** Something that is either on or off from a moment on (a word, a class), so that scrubbing back undoes it. It is already
   *  true and only shown late, so another action makes it show at once: a late change must never land on top of a newer one.
   *  `waits` is for what isn't true yet (a server's answer): that comes when it comes, with less motion too. */
  flip(key, at, on, off = () => {}, { waits = false } = {}) {
    if (this.instant || (this.phone.calm && !waits && at < DUR.map)) { on(); return this; }
    off();
    return this.draw(key, p => (p >= 1 ? on() : off()), { at: Math.max(0, at - 1), for: 1, ease: "linear", name: null, calm: "keep", cut: waits ? undefined : on });
  }

  /** Clears up (an old layer, say) once this run is over and the next one starts. */
  tidy(fn) { if (this.instant) fn(); else this.tidies.push(fn); return this; }

  #log(name, key, { delay, duration, easing }) {
    if (!name) return;
    const row = this.tracks.find(t => t.name === name && Math.abs(t.at - delay) < 1 && Math.abs(t.for - duration) < 1);
    if (row) row.keys.add(key); else this.tracks.push({ name, at: delay, for: duration, ease: EASE_NAMES.get(easing) ?? (easing.startsWith("linear(") ? "spring" : easing), keys: new Set([key]) });
  }
  get total() { return this.animations.reduce((end, a) => { const t = a.effect.getTiming(); return Math.max(end, t.delay + t.duration); }, 0); }
  get now() { return Math.max(0, ...this.animations.map(a => a.currentTime ?? 0)); }
  get running() { return this.animations.some(a => a.playState === "running"); }
  seek(ms) { this.animations.forEach(a => { a.pause(); a.currentTime = ms; }); this.draws.forEach(d => d.show()); }
  play() { this.animations.forEach(a => { if (a.playState === "paused") a.play(); }); watch(this.phone); }
  pace(rate) { this.animations.forEach(a => { if (a.playState !== "finished") a.updatePlaybackRate(rate); }); }
  close() {
    this.play();
    const done = () => this.tidies.splice(0).forEach(fn => fn());
    if (this.running) Promise.allSettled(this.animations.filter(a => a.playState !== "idle").map(a => a.finished)).then(done); else done(); // idle: cancelled by a newer move, and its promise would never settle
  }
}

// frames for draws: one loop for every phone, asleep when nothing is being drawn
const watched = new Set(); let looping = false;
function watch(phone) {
  watched.add(phone);
  if (looping) return;
  looping = true;
  requestAnimationFrame(function frame() {
    for (const p of watched) {
      for (const [key, run] of p.drawing) { run.show(); if (run.animation.playState === "finished") p.drawing.delete(key); }
      if (![...p.drawing.values()].some(run => run.animation.playState === "running")) watched.delete(p);
    }
    if (watched.size) requestAnimationFrame(frame); else looping = false;
  });
}

// ---------------------------------------------------------------- one phone: a scene in one of its versions
class Phone {
  constructor(scene, version) {
    Object.assign(this, { scene, version, is: version.id, drawing: new Map(), drags: new Map(), calm: LAB.calm, instant: false, take: null });
    this.el = html(`<div class="phone"><div class="screen" data-theme="${LAB.night ? "dark" : "light"}" data-version="${version.id}" ${LAB.calm ? "data-calm" : ""}></div></div>`);
    this.root = this.el.firstElementChild;
  }
  get W() { return 390; }
  get H() { return LAB.phoneHeight; }
  /** The build runs once the phone is on the page: scenes measure themselves. */
  open() { this.api = this.scene.build(this) ?? { do: {} }; }
  $(selector) { return this.root.querySelector(selector); }
  $$(selector) { return [...this.root.querySelectorAll(selector)]; }
  put(markup, into = this.root) { const el = html(markup); into.append(el); return el; }
  start(label) {
    this.take?.close(); const next = this.take = new Take(this, label);
    for (const run of [...this.drawing.values()]) if (run.cut) { run.stop(); run.cut(next); }
    return next;
  }
  option(id) { return LAB.options[id] ?? this.scene.options?.find(o => o.id === id)?.values[0][0]; }
  /** Where something is inside the phone, in the phone's own pixels. */
  box(el) { const a = el.getBoundingClientRect(), b = this.root.getBoundingClientRect(), k = b.width / this.root.offsetWidth; return { x: (a.left - b.left) / k, y: (a.top - b.top) / k, w: a.width / k, h: a.height / k }; }
  /** What held the focus has gone or is about to: put it where you are now, at once, never after a movement. Only in the phone
   *  you're using; with `from`, only if that still has it (for an answer that comes later). */
  focus(el, from) { if (this.instant || !el || (from ? document.activeElement !== from : LAB.using !== this)) return; if (!el.matches("button")) el.tabIndex = -1; el.focus({ preventScroll: true }); }
  /** A drag, felt by every phone on show, so two versions can be compared under the same finger. */
  drag(el, id, handlers) { this.drags.set(id, handlers); el.dataset.drag = id; el.style.touchAction = "none"; }
}
function html(markup) { const t = document.createElement("template"); t.innerHTML = markup.trim(); return document.adoptNode(t.content.firstElementChild); } // adopted now: an element still inside the template can't be animated
LAB.html = html;

// ---------------------------------------------------------------- what you do in one phone happens in all of them
LAB.history = [];
LAB.do = (action, arg, { instant = false } = {}) => {
  if (!instant) LAB.history.push([action, arg]);
  for (const phone of LAB.phones) { phone.instant = instant; try { phone.api.do[action]?.(arg); } finally { phone.instant = false; } }
  LAB.shell?.timeline();
};
LAB.seek = ms => LAB.phones.forEach(phone => phone.take?.seek(ms));
LAB.play = () => LAB.phones.forEach(phone => phone.take?.play());

const parse = text => { const [action, ...rest] = text.split(":"); const arg = rest.join(":"); return [action, arg === "" ? undefined : isNaN(arg) ? arg : +arg]; };
document.addEventListener("click", event => {
  const el = event.target.closest?.(".screen [data-do]");
  if (!el || el.disabled || el.getAttribute("aria-disabled") === "true" || LAB.dragged) return;
  LAB.using = LAB.phones.find(p => p.root.contains(el));
  LAB.do(...parse(el.dataset.do)); LAB.using = null;
});

// press: the pressed look comes on touch-down. Inside something that scrolls it waits 50 ms, as a stand-in for the browser, which
// holds :active back by itself when a scroll starts at once (evidence/safari.txt): in the app plain :active is enough
let down = [], downTimer = 0;
const lift = () => { clearTimeout(downTimer); down.splice(0).forEach(el => el.classList.remove("is-down")); };
LAB.down = (el, on = true) => { // the same control in every phone
  const key = el.dataset.do, twins = key ? LAB.phones.flatMap(p => p.$$(`[data-do="${CSS.escape(key)}"]`)) : [el];
  twins.forEach(t => t.classList.toggle("is-down", on)); if (on) down.push(...twins);
};
document.addEventListener("pointerdown", event => {
  const el = event.target.closest?.(".screen [data-press]"); lift();
  if (!el || el.disabled) return;
  const wait = el.closest("[data-scrolls]") && event.pointerType !== "mouse" ? 50 : 0;
  downTimer = setTimeout(() => LAB.down(el), wait);
}, { passive: true });
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, () => setTimeout(lift, 60));

document.addEventListener("pointerdown", event => {
  const el = event.target.closest?.(".screen [data-drag]"); LAB.dragged = false;
  if (!el || event.button) return;
  const [id, arg] = [el.dataset.drag, el.dataset.arg], screen = el.closest(".screen"), k = screen.getBoundingClientRect().width / screen.offsetWidth;
  const each = (step, ...rest) => LAB.phones.forEach(p => p.drags.get(id)?.[step]?.(...rest));
  const x0 = event.clientX, y0 = event.clientY; let trail = [[event.timeStamp, x0, y0]], begun = false;
  const move = e => {
    if (e.pointerId !== event.pointerId) return;
    const dx = (e.clientX - x0) / k, dy = (e.clientY - y0) / k;
    if (!begun && Math.hypot(dx, dy) < 4) return;
    if (!begun) { begun = LAB.dragged = true; lift(); each("start", arg); try { el.setPointerCapture(e.pointerId); } catch { /* released already */ } }
    trail.push([e.timeStamp, e.clientX, e.clientY]); trail = trail.filter(([t]) => e.timeStamp - t < 80);
    each("move", dx, dy);
  };
  const end = e => {
    if (e.pointerId !== event.pointerId) return;
    removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
    if (!begun) { each("tap", arg); return; }
    const [t, x, y] = trail[0], ms = Math.max(1, e.timeStamp - t);
    each("end", (e.clientX - x) / k / ms, (e.clientY - y) / k / ms, e.type === "pointercancel"); // px per ms over the last 80 ms
    LAB.shell?.timeline(); setTimeout(() => { LAB.dragged = false; }, 0);
  };
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  each("down", arg);
});

/** Opens a scene in the given versions, fresh. */
LAB.open = (id, versions) => {
  const scene = LAB.scenes.find(s => s.id === id) ?? LAB.scenes[0];
  const show = (versions?.length ? versions : scene.compare).map(v => scene.versions.find(x => x.id === v)).filter(Boolean);
  LAB.phones.forEach(p => { p.take?.animations.forEach(a => a.cancel()); p.drawing.clear(); });
  Object.assign(LAB, { current: scene, history: [], phones: show.map(version => new Phone(scene, version)) });
  LAB.shell?.stage();
  LAB.phones.forEach(p => p.open());
  LAB.shell?.timeline();
};
LAB.fresh = () => LAB.open(LAB.current.id, LAB.phones.map(p => p.is));
/** Replays the last thing you did, from the state it started in. */
LAB.replay = () => {
  const steps = LAB.history.length ? LAB.history : [LAB.current.demo[0]];
  LAB.fresh();
  steps.slice(0, -1).forEach(([action, arg]) => { LAB.do(action, arg, { instant: true }); LAB.history.push([action, arg]); });
  const [action, arg] = steps.at(-1);
  requestAnimationFrame(() => requestAnimationFrame(() => LAB.do(action, arg)));
};
/** Plays the scene's own sequence; the waits stretch with the speed. */
LAB.demo = async () => {
  LAB.fresh();
  const run = LAB.demoRun = Symbol("demo");
  for (const [action, arg, wait = 900] of LAB.current.demo) {
    await new Promise(done => setTimeout(done, 260));
    if (LAB.demoRun !== run) return;
    const el = LAB.phones[0].$(`[data-do="${CSS.escape(arg === undefined ? action : `${action}:${arg}`)}"]`);
    if (el) { LAB.down(el); setTimeout(lift, LAB.current.hold ?? 110); }
    await new Promise(done => setTimeout(done, LAB.current.hold ?? 70));
    if (LAB.demoRun !== run) return;
    LAB.do(action, arg);
    await new Promise(done => setTimeout(done, wait * LAB.length / LAB.speed));
  }
};
