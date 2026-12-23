// Movement as facts, for the specs about it: what is on the screen in every painted frame, and a finger that taps where
// things stand. Lengths aren't tested here, a busy machine stretches them; the tokens are (lib/design-rules.test.mjs).
import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";

/** What `see` (it runs in the page) answers in every painted frame, from just before `action` until `ms` after it.
 *  Asked at the end of the frame, once layout and the app's own observers have run and just before it's painted: the
 *  newest observer hears last. `early` asks as the frame begins, for a page that glides by scrolling: asked later,
 *  Chromium cuts that glide short. */
export async function frames(page, see, action, ms = 900, early = false) {
  await page.evaluate(([see, early]) => new Promise(ready => { // ready once the first frame is in: how it was before the action
    const look = (0, eval)(`(${see})`), seen = window.__frames = [];
    window.__watching = true;
    const read = () => { if (!window.__watching) return; seen.push(look()); ready(); requestAnimationFrame(step); };
    const step = () => { if (early) return read(); const last = new ResizeObserver(() => { last.disconnect(); read(); }); last.observe(document.body); };
    requestAnimationFrame(step);
  }), [String(see), early]);
  await action();
  await page.waitForTimeout(ms);
  return page.evaluate(() => { window.__watching = false; return window.__frames; });
}

/** The same without repeats: each value once, in order. */
export const steps = seen => seen.filter((value, i) => value !== seen[i - 1]);

/** Waits until the page's scroll and the sheet have both stood still for a third of a second. */
export const still = page => page.evaluate(() => new Promise(done => {
  let last = "", same = 0;
  const look = () => {
    const now = `${scrollY} ${document.querySelector(".bottom-sheet")?.getBoundingClientRect().top}`;
    same = now === last ? same + 1 : 0;
    last = now;
    if (same > 20) done(); else requestAnimationFrame(look);
  };
  look();
}));

/** Scrolls something to the middle of the screen, as a person would before touching it. */
export async function bring(what) {
  await what.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await still(what.page());
}

/** A finger where the thing stands. Playwright's own tap() may scroll it first, and that hid faults from us. */
export async function tap(what) {
  const box = await what.boundingBox();
  await what.page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

/** A finger that goes down, moves and lifts when you say. Playwright only taps. */
export async function finger(page) {
  const phone = await page.context().newCDPSession(page), send = (type, ...touchPoints) => phone.send("Input.dispatchTouchEvent", { type, touchPoints });
  return { down: (x, y) => send("touchStart", { x, y }), move: (x, y) => send("touchMove", { x, y }), up: () => send("touchEnd"), taken: () => send("touchCancel") };
}

/** Safari's address bar, which Chromium hasn't got: it folds away as the page is scrolled up and opens again at its top. The
 *  window grows and shrinks by its height, and `svh` stays what it was: the stylesheet gets its lengths here. Call it before
 *  the page is opened. */
export async function addressBar(page) {
  const { width, height } = page.viewportSize(), high = more => page.setViewportSize({ width, height: height + more });
  await page.route(/\.css(\?|$)/, async route => {
    const sheet = await route.fetch();
    await route.fulfill({ response: sheet, body: (await sheet.text()).replace(/([\d.]+)svh/g, (_, part) => `${part * height / 100}px`) });
  });
  return { folds: () => high(50), opens: () => high(0) };
}

/** From now on every Back is one the browser has already shown sliding, as Safari's swipe is. */
export const swiping = page => page.evaluate(() => Object.defineProperty(PopStateEvent.prototype, "hasUAVisualTransition", { get: () => true }));

/** From now on a finger is taken as Safari on an iPhone takes it (seen in iOS 27.3): the button it taps gets no focus. The
 *  first thing around it that can have the focus gets it, or nothing does. */
export const likeSafari = page => page.evaluate(() => document.addEventListener("mousedown", event => {
  const around = event.target.closest("button, a, summary")?.parentElement, panel = around?.closest("[tabindex]");
  if (!around) return;
  event.preventDefault();
  if (panel) panel.focus({ preventScroll: true }); else document.activeElement.blur();
}, true));

/** Plays every movement at a tenth of its speed, so a busy machine can still catch one halfway. */
export async function slowly(page, playbackRate = .1) {
  const inspector = await page.context().newCDPSession(page);
  await inspector.send("Animation.enable");
  await inspector.send("Animation.setPlaybackRate", { playbackRate });
}

export const button = (page, name) => page.getByRole("button", { name, exact: true });
export const tab = (page, name) => page.locator(".bottom-nav button", { hasText: name });

/** Opens an address and waits until a finger can touch it: the logo's opening lies over the page, and takes the taps. */
export async function open(page, url, there) {
  await page.goto(url);
  await expect(there).toBeVisible();
  await expect(page.locator(".opening")).toBeHidden();
  await still(page);
}
export const list = page => open(page, "/", page.locator(".route-card").first());
export const walk = (page, id = "esplanade-sunset-loop") => open(page, `/?walk=${id}`, button(page, "Start walk"));

/** For `frames`: how high the map is, and where the walk's pins stand on the screen. */
export const mapAt = () => [document.querySelector(".map-panel").offsetHeight, ...[...document.querySelectorAll(".map-panel .pin")].map(pin => { const { x, y } = pin.getBoundingClientRect(); return `${Math.round(x)},${Math.round(y)}`; })].join(" ");

// ---------- a place's card, on either map ----------
export const pin = (page, n) => page.locator(".map-panel").getByRole("button", { name: new RegExp(`^Stop ${n}: `) });
export const nameOf = async (page, n) => (await pin(page, n).getAttribute("aria-label")).replace(/^Stop \d+: /, "");
export const card = page => page.locator("dialog.place-profile");
export const title = page => page.locator("#place-profile-name");
/** For `frames`: where the card's upper edge is. */
export const cardAt = () => { const card = document.querySelector("dialog.place-profile"); return card?.open ? Math.round(card.getBoundingClientRect().top) : "gone"; };
/** For `frames`: where the sheet's upper edge shows, its own, or further down where it's drawn back like a curtain. */
export const edgeAt = () => { const el = document.querySelector(".bottom-sheet"), cut = parseFloat(getComputedStyle(el).clipPath.match(/inset\((-?[\d.]+)/)?.[1] ?? 0); return Math.round(Math.max(0, el.getBoundingClientRect().top + Math.max(0, cut))); };
/** A place's card is open and has come to rest, and so has the map. */
export async function up(page) {
  await expect(card(page)).toBeVisible();
  await card(page).evaluate(el => Promise.all(el.getAnimations().map(run => run.finished)));
  await still(page);
  await page.waitForTimeout(500); // the map has made room
}
/** A tap on the map where there's nothing else to tap: a finger that lands near a link or a walk's line takes that instead. */
export const bareMap = async page => page.touchscreen.tap(...await page.evaluate(() => {
  const clear = (x, y) => [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.closest(".map-panel .map") && !document.elementFromPoint(x + dx, y + dy).closest("a, button, [role=button], polyline, path"));
  for (let y = 60; y < 240; y += 8) for (let x = 150; x < innerWidth - 60; x += 8) if (clear(x, y)) return [x, y];
}));
/** How many places' details Google has been asked for in this tab. */
export const asked = (page, what = "details") => page.evaluate(what => JSON.parse(sessionStorage.getItem("routable.googleCalls.v2") ?? "{}").counts?.[what] ?? 0, what);
/** How far a marker's ring stands from the middle of its circle, in px. */
export const ringOff = what => what.evaluate(el => {
  const ring = getComputedStyle(el, "::after"), px = name => parseFloat(ring[name]), wide = px("width") + (ring.boxSizing === "border-box" ? 0 : 2 * px("borderLeftWidth"));
  const face = el.querySelector(".pin-face, .poi-dot")?.getBoundingClientRect(), box = el.getBoundingClientRect(), at = name => parseFloat(getComputedStyle(el).getPropertyValue(name));
  const [x, y] = face ? [face.x + face.width / 2 - box.x, face.y + face.height / 2 - box.y] : [at("--x"), at("--y")]; // a picture has a badge or a heart beside its circle
  return Math.hypot(px("left") + px("marginLeft") + wide / 2 - x, px("top") + px("marginTop") + wide / 2 - y);
});

/** Each value lies on the way from the first to the last: nothing jumps there, turns round or shoots past. */
export function oneWay(seen, slack = 2) {
  const way = steps(seen), up = way.at(-1) >= way[0];
  way.forEach((value, i) => { if (i) expect(up ? value - way[i - 1] : way[i - 1] - value, `one way: ${way.join(" ")}`).toBeGreaterThanOrEqual(-slack); });
}

/** The live map without Google: the app's request for Google's script is answered by a stand-in that draws lines and
 *  markers and notes what it's asked to do (window.__map), with the mock's places (`change` edits their code).
 *  test.mjs refuses everything else. */
export async function standInForGoogle(page, change = code => code) {
  const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
  const mock = change(read("../lib/google-mock.mjs").replace(/^export /gm, "").replace(/^import .*$/gm, ""));
  await page.route(/^https:\/\/maps\.googleapis\.com\/maps\/api\/js/, route => route.fulfill({ contentType: "text/javascript",
    body: `(() => { ${mock}\nwindow.__mockLibraries = LIBRARIES; })();\n${read("./fake-google-map.js")}` }));
}
