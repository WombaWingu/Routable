// Records what actually moves in the app. Drives a page with Playwright and logs, for every action, each CSS transition,
// CSS animation, Web Animation and smooth scroll that starts because of it: on what, which property, how long, which curve.
// Used by audit.mjs (the app) and check-prototypes.mjs (the prototypes). Never talks to Google or a real Supabase project.
import { readFileSync } from "node:fs";
import { chromium, devices } from "@playwright/test";

/** Runs in the page before anything else. */
function instrument() {
  const log = window.__motion = [];
  const name = el => {
    if (!(el instanceof Element)) return String(el);
    const cls = [...el.classList].slice(0, 3).join(".");
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${cls ? `.${cls}` : ""}`;
  };
  const push = item => log.push({ t: Math.round(performance.now()), ...item });
  const timing = (el, test) => { const a = el.getAnimations?.().find(test); const t = a?.effect?.getTiming(); return t ? { ms: Math.round(t.duration), delay: Math.round(t.delay), ease: t.easing } : {}; };
  document.addEventListener("transitionrun", e => push({ kind: "transition", on: name(e.target) + (e.pseudoElement || ""), what: e.propertyName, ...timing(e.target, a => a.transitionProperty === e.propertyName) }), true);
  document.addEventListener("transitioncancel", e => push({ kind: "cancelled", on: name(e.target) + (e.pseudoElement || ""), what: e.propertyName }), true);
  document.addEventListener("animationstart", e => {
    const s = getComputedStyle(e.target, e.pseudoElement || null), i = s.animationName.split(", ").indexOf(e.animationName);
    push({ kind: "keyframes", on: name(e.target) + (e.pseudoElement || ""), what: e.animationName, ms: Math.round(parseFloat(s.animationDuration.split(", ").at(i)) * 1000), delay: Math.round(parseFloat(s.animationDelay.split(", ").at(i)) * 1000), ease: s.animationTimingFunction });
  }, true);
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (frames, options) {
    const list = Array.isArray(frames) ? frames : [frames], o = typeof options === "number" ? { duration: options } : options ?? {};
    push({ kind: "waapi", on: name(this), what: [...new Set(list.flatMap(f => Object.keys(f ?? {})))].filter(k => !["offset", "easing", "composite"].includes(k)).join("+"), ms: Math.round(o.duration ?? 0), delay: Math.round(o.delay ?? 0), ease: o.easing ?? "linear" });
    return animate.call(this, frames, options);
  };
  for (const key of ["scrollTo", "scrollIntoView"]) for (const proto of [Element.prototype, window]) {
    const was = proto[key];
    if (typeof was === "function") proto[key] = function (...args) { if (args[0]?.behavior === "smooth") push({ kind: "smooth scroll", on: this === window ? "window" : name(this), what: key }); return was.apply(this, args); };
  }
  const start = document.startViewTransition;
  if (start) document.startViewTransition = function (...args) { push({ kind: "view transition", on: "document", what: "" }); return start.apply(this, args); };
}

const BLOCK = /googleapis\.com|gstatic\.com|google\.com|ggpht\.com|googleusercontent\.com/;
const TILES = /^https:\/\/(tile\.openstreetmap\.org|basemaps\.cartocdn\.com)\//;
const TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN48ewhAAVpArB44nOfAAAAAElFTkSuQmCC", "base64");

export const PHONE = { ...devices["iPhone 13"], defaultBrowserType: undefined, viewport: { width: 390, height: 760 } };

export async function launch() { return chromium.launch(); }

/** A person taps a button where they see it. Playwright's click() first scrolls a sticky button "into view" (412 px at Start
 *  walk), and the app then measures from there. So tap it where it is, and scroll only when it's off the screen or covered. */
function tapInPlace(page) {
  const proto = Object.getPrototypeOf(page.locator("html")), click = proto.click;
  if (proto.tapsInPlace) return;
  proto.tapsInPlace = true;
  proto.click = async function (options) {
    await this.waitFor();
    const at = await this.evaluate(el => new Promise(done => {
      let last = "", frames = 0, still = 0;
      const look = () => {
        const b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, over = document.elementFromPoint(x, y);
        still = last === `${x},${y}` ? still + 1 : 0; // still for 100 ms: nobody taps a button that is on the move
        if (still > 5 && !el.disabled && over && el.contains(over)) return done({ x, y, touch: navigator.maxTouchPoints > 0 });
        last = `${x},${y}`;
        if (++frames === 12) el.scrollIntoView({ block: "center" }); // off the screen, or under the bar
        if (frames > 60) done(null); else requestAnimationFrame(look);
      };
      look();
    }));
    if (!at) return click.call(this, options);
    this.page().tappedAt = Date.now();
    return at.touch ? this.page().touchscreen.tap(at.x, at.y) : this.page().mouse.click(at.x, at.y);
  };
}

/** Answers the app's request for Google's map script with e2e/fake-google-map.js. For the app in live mode with a made-up key. */
export async function standInForGoogle(page) {
  const read = path => readFileSync(new URL(path, import.meta.url), "utf8"), mock = read("../../../../lib/google-mock.mjs").replace(/^export /gm, "").replace(/^import .*$/gm, "");
  await page.route(/^https:\/\/maps\.googleapis\.com\/maps\/api\/js/, route => route.fulfill({ contentType: "text/javascript", body: `(() => { ${mock}\nwindow.__mockLibraries = LIBRARIES; })();\n${read("../../../../e2e/fake-google-map.js")}` }));
}

/** A phone-sized page with the recorder in it. Anything that would reach Google is refused and counted. */
export async function openPage(browser, { base, context: options = {}, setup = null } = {}) {
  const context = await browser.newContext({ ...PHONE, baseURL: base, ...options });
  const page = await context.newPage();
  tapInPlace(page);
  const refused = [];
  await page.route(BLOCK, route => { refused.push(route.request().url()); return route.abort(); });
  await page.route(TILES, route => route.fulfill({ contentType: "image/png", body: TILE }));
  await page.addInitScript(instrument);
  await setup?.(page, context);
  return { page, context, refused };
}

/** The app's clock says noon next Saturday and runs on from there: what a walk's button says depends on opening hours. Only the date is moved.
 *  page.clock would put its own timers and frames in place of the browser's, and those are what we measure. */
export function atNoon(page) {
  const noon = new Date(); do noon.setUTCDate(noon.getUTCDate() + 1); while (noon.getUTCDay() !== 6); noon.setUTCHours(17, 0, 0, 0);
  return page.addInitScript(shift => { window.Date = new Proxy(Date, { construct: (Real, given) => given.length ? new Real(...given) : new Real(Real.now() + shift), get: (Real, key) => key === "now" ? () => Real.now() + shift : Reflect.get(Real, key) }); }, noon - Date.now());
}

/** Runs one action and returns what moved in the next `wait` ms, one line per different movement. */
export async function moved(page, action, wait = 900) {
  await page.evaluate(() => { if (window.__motion) window.__motion.length = 0; }); // nothing is recorded on the blank page before the first load
  await action();
  await page.waitForTimeout(wait);
  const raw = await page.evaluate(() => window.__motion?.slice() ?? []);
  const seen = new Map();
  for (const item of raw) {
    const key = [item.kind, item.on, item.what, item.ms, item.delay, item.ease].join("|");
    seen.set(key, { ...item, times: (seen.get(key)?.times ?? 0) + 1 });
  }
  return [...seen.values()];
}

/** Frames of an action as JPEGs with the time each was painted, from the browser's own screencast. */
export async function film(page, action, ms = 900) {
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    frames.push({ at: metadata.timestamp * 1000, data });
    await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 82, everyNthFrame: 1 });
  await page.waitForTimeout(120);
  const began = Date.now();
  page.tappedAt = 0;
  await action();
  const start = page.tappedAt || began; // 0 ms is the finger, not the search for the button
  await page.waitForTimeout(ms);
  await cdp.send("Page.stopScreencast").catch(() => {});
  await cdp.detach().catch(() => {});
  return frames.map(frame => ({ ...frame, at: Math.round(frame.at - start) }));
}

/** Lays chosen moments of a film side by side with their times, or with a label of their own, as one picture. */
export async function strip(browser, frames, times, path, { title = "", width = 230 } = {}) {
  const pick = times.map(t => ({ t, frame: frames.filter(f => f.at <= t + 8).at(-1) ?? frames[0] })).filter(item => item.frame);
  const page = await browser.newPage({ viewport: { width: 40 + pick.length * (width + 12), height: 800 }, deviceScaleFactor: 1.5 });
  await page.setContent(`<!doctype html><body style="margin:0;padding:18px 20px;display:inline-block;background:#F8F7F2;font:600 13px/1.3 'Avenir Next',system-ui;color:#212320">
    ${title ? `<div style="font-size:15px;margin-bottom:12px">${title}</div>` : ""}<div style="display:flex;gap:12px">${pick.map(({ t, frame }) =>
    `<figure style="margin:0;width:${width}px"><img style="display:block;width:100%;border-radius:12px;box-shadow:0 0 0 1px #E7E6DF" src="data:image/jpeg;base64,${frame.data}"><figcaption style="margin-top:7px;font-weight:500;color:#4E524A">${frame.label ?? (t < 0 ? "before" : `${t} ms`)}</figcaption></figure>`).join("")}</div></body>`);
  await page.locator("body").screenshot({ path, type: path.endsWith(".png") ? "png" : "jpeg", ...(path.endsWith(".png") ? {} : { quality: 86 }) });
  await page.close();
}
