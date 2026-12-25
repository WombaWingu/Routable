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

/** Waits until the page's scroll, the sheet and the scroll in it have all stood still for a third of a second. */
export const still = page => page.evaluate(() => new Promise(done => {
  let last = "", same = 0;
  const look = () => {
    const panel = document.querySelector(".bottom-sheet"), now = `${scrollY} ${panel?.getBoundingClientRect().top} ${panel?.scrollTop}`;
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

/** An iPhone's keyboard, which Chromium hasn't got, as Safari was seen to bring it up (iOS 27.3). As you tap a field it asks where
 *  its middle is, and lifts that into the middle of what the keys leave of the window: it moves what's visible by as much as
 *  they take, and by what's still missing it scrolls the document, whatever covers that. A page that snaps takes the lift back,
 *  and so does a document with too little left to scroll. As the keys go, it stays where the screen was, as far as it goes: they're
 *  said to be gone as they set off. */
export async function keyboard(page) {
  await page.evaluate(() => {
    const ask = CSS.supports.bind(CSS);
    CSS.supports = (...what) => what[0] === "-webkit-touch-callout" || ask(...what); // an iPhone's browser, and what's in the stylesheet for it alone
    const own = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules]).filter(rule => rule.conditionText?.includes("-webkit-touch-callout")).flatMap(rule => [...rule.cssRules]);
    document.head.append(Object.assign(document.createElement("style"), { textContent: own.map(rule => rule.cssText).join("") }));
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function () { focus.call(this, { preventScroll: true }); }; // there it's the keys that bring it into sight
    for (const type of ["focusin", "click"]) addEventListener(type, () => { // the app has heard it by now
      const { top, bottom } = document.activeElement.getBoundingClientRect();
      window.__middle = (top + bottom) / 2;
    });
    window.__under = () => Math.round(document.querySelector(".app").getBoundingClientRect().bottom + window.__lift - innerHeight) || 0;
    window.__lift = 0;
    Object.defineProperty(visualViewport, "offsetTop", { configurable: true, get: () => window.__lift });
    const box = Element.prototype.getBoundingClientRect; // with the keys up it's measured from the top of what they leave
    Element.prototype.getBoundingClientRect = function () { const { x, y, width, height } = box.call(this); return new DOMRect(x, y - window.__lift, width, height); };
  });
  return {
    up: (keys = 330, { late } = {}) => page.evaluate(([keys, late]) => {
      const rest = innerHeight - keys, lift = window.__middle - rest / 2, along = lift > keys ? lift - keys : Math.min(0, lift);
      Object.defineProperty(visualViewport, "height", { configurable: true, get: () => rest });
      visualViewport.dispatchEvent(new Event("resize"));
      if (late) return "taken back"; // the page's first frame after the tap came too late: then Safari undoes what it did
      if (getComputedStyle(document.documentElement).scrollSnapType !== "none") return "snapped back";
      if (along > document.documentElement.scrollHeight - innerHeight - scrollY + 1) return "past the document's end";
      scrollBy({ top: along, behavior: "instant" });
      window.__lift = Math.max(0, lift - along);
      Object.defineProperty(visualViewport, "height", { configurable: true, get: () => rest - 50 }); // said again as it comes to rest, sometimes with less
      visualViewport.dispatchEvent(new Event("resize"));
      return "lifted";
    }, [keys, late]),
    /** The keyboard's own ✓. Answers with what's `under` while the keys are still on their way down. */
    down: () => page.evaluate(async () => {
      if (document.activeElement.matches("input, textarea")) { document.activeElement.blur(); scrollBy({ top: window.__lift, behavior: "instant" }); }
      delete visualViewport.height;
      window.__lift = 0;
      visualViewport.dispatchEvent(new Event("resize"));
      await new Promise(then => setTimeout(then, 200));
      return window.__under();
    }),
    /** Where the field said its middle was. */
    asked: () => page.evaluate(() => window.__middle),
    /** Where its middle is now, for whoever looks: the browser wants it in the middle of what the keys leave. */
    seen: () => page.evaluate(() => { const { top, bottom } = document.activeElement.getBoundingClientRect(); return Math.round((top + bottom) / 2); }),
    /** How much of the walks there is under the window's lower edge: none, and what shows between a page and the keys is bare ground. */
    under: () => page.evaluate(() => window.__under()),
  };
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
export const bareMap = async page => page.touchscreen.tap(...await bareSpot(page));
/** Where it's bare. */
export const bareSpot = page => page.evaluate(() => {
  const clear = (x, y) => [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.closest(".map-panel .map") && !document.elementFromPoint(x + dx, y + dy).closest("a, button, [role=button], polyline, path"));
  for (let y = 60; y < 240; y += 8) for (let x = 150; x < innerWidth - 60; x += 8) if (clear(x, y)) return [x, y];
});
/** How many places' details Google has been asked for in this tab. */
export const asked = (page, what = "details") => page.evaluate(what => JSON.parse(sessionStorage.getItem("routable.googleCalls.v2") ?? "{}").counts?.[what] ?? 0, what);
/** How far a marker's ring stands from the middle of its circle, in px. */
export const ringOff = what => what.evaluate(el => {
  const ring = getComputedStyle(el, "::after"), px = name => parseFloat(ring[name]), wide = px("width") + (ring.boxSizing === "border-box" ? 0 : 2 * px("borderLeftWidth"));
  const face = el.querySelector(".pin-face, .poi-dot")?.getBoundingClientRect(), box = el.getBoundingClientRect(), at = name => parseFloat(getComputedStyle(el).getPropertyValue(name));
  const [x, y] = face ? [face.x + face.width / 2 - box.x, face.y + face.height / 2 - box.y] : [at("--x"), at("--y")]; // a picture has a badge or a heart beside its circle
  return Math.hypot(px("left") + px("marginLeft") + wide / 2 - x, px("top") + px("marginTop") + wide / 2 - y);
});

// ---------- places you plan around, on the list ----------
export const SECOND = "Add a place you already know";
/** Looks a place up to plan around it. Its row, ready to be tapped. */
export async function found(page, name, ask = "Pick a place") {
  await bring(button(page, ask));
  await button(page, ask).click();
  await still(page); // on a phone the page glides to the field
  await page.locator("input[type=search]").first().fill(name);
  const row = page.locator(".place-results button", { hasText: name }).first();
  await expect(row).toBeVisible({ timeout: 10000 });
  await bring(row);
  return row;
}
export async function plan(page, name, ask) {
  await (await found(page, name, ask)).click();
  await expect(pin(page, ask ? 2 : 1)).toBeAttached();
  await still(page);
}

// ---------- the City Thread, on either map ----------
/** For `frames`: the dashes of the walk being changed, as they're drawn, and where its stops stand, in px of the map. */
export const strung = () => ({
  line: (document.querySelector(".map-panel .route-dashes, .map-panel polyline[stroke-dasharray]")?.getAttribute("points") ?? "").split(" ").filter(Boolean).map(point => point.split(",").map(Number)),
  stops: Object.fromEntries([...document.querySelectorAll(".map-panel .pin:not([inert], [inert] *)")].map(pin => {
    const { left, top } = (pin.style.left ? pin : pin.parentElement).style; // Google's map has each in a box of its own
    return [pin.getAttribute("aria-label").replace(/^Stop \d+: /, ""), [parseFloat(left), parseFloat(top)]];
  })),
});
/** For `frames`: the numbered pins, how much of each is to be seen, and whether it's on its way out. */
export const beads = () => ({ pins: [...document.querySelectorAll(".map-panel .pin[aria-label^='Stop ']")].map(pin => {
  const [, n, name] = pin.getAttribute("aria-label").match(/^Stop (\d+): (.*)/), shown = el => Number(getComputedStyle(el).opacity);
  return { name, n: Number(n), gone: Boolean(pin.closest("[inert]")), seen: shown(pin) * shown(pin.parentElement) };
}) });
/** One stop's pin through the frames in which it's there. */
export const bead = (seen, name, gone = false) => seen.map(({ pins }) => pins.find(pin => pin.name === name && pin.gone === gone)).filter(Boolean);
/** Several of these about the same frame. */
export const both = (...sees) => `() => Object.assign({}, ${sees.map(see => `(${see})()`).join(", ")})`;
/** A pin that joins: nothing of it as the line sets off, then it comes up, once. */
export function joins(pins) {
  const shown = pins.map(pin => pin.seen);
  expect(shown[0], "not before the line").toBe(0);
  expect(steps(shown).length, "it comes up").toBeGreaterThan(3);
  oneWay(shown, .01);
  expect(shown.at(-1)).toBe(1);
}
/** For `frames`: a walk drawing itself: what's there of its line, and the dashes still ahead of it. */
export const penned = () => {
  const points = line => (line?.getAttribute("points") ?? "").split(" ").filter(Boolean).map(point => point.split(",").map(Number));
  const line = document.querySelector(".map-panel .route-hit")?.previousElementSibling ?? [...document.querySelectorAll('.map-panel polyline[stroke-width="6"]:not([stroke-dasharray])')].at(-1);
  return { line: points(line), dashes: points(document.querySelector(".map-panel .route-dashes, .map-panel polyline[stroke-dasharray]")) };
};
/** "line" or "dashes" for each kind of frame in a row: a walk is there as one or the other, never as both and never as neither. */
export const shownAs = seen => steps(seen.map(({ line, dashes }) => [line.length && "line", dashes.length && "dashes"].filter(Boolean).join(" and ") || "nothing"));
/** Saved: the walk's real path draws itself over the dashes once, start to end, and they're gone where it has passed. */
export function drawsOnce(seen, reached) {
  const saved = seen.slice(seen.findIndex(({ line }) => line.length)), long = saved.map(({ line }) => lengthOf(line)), left = saved.map(({ dashes }) => lengthOf(dashes));
  expect(saved.length).toBeGreaterThan(20);
  expect(long[0], "it starts as dashes").toBeLessThan(long.at(-1) / 20);
  for (const [i, value] of long.entries()) if (i) expect(value, "it only gets longer").toBeGreaterThanOrEqual(long[i - 1] - .5);
  for (const [i, value] of left.entries()) if (i) expect(value, "the dashes only get shorter").toBeLessThanOrEqual(left[i - 1] + .5);
  expect(left.at(-1)).toBe(0);
  for (const { line, dashes } of saved) if (dashes.length > 1) for (const stop of reached) // each stop is reached by one or the other, never missed by both
    expect(Math.min(offLine(stop, line), offLine(stop, dashes)), "no gap at a stop").toBeLessThan(25);
}
/** The first of the walks suggested around your places. */
export const suggestion = page => page.locator(".start-here ul:not(.editor-add-list) > li > button").first();
/** Opens a walk: what the map shows in every frame, from the first one its page is there. */
export const opened = async (page, action) => (await frames(page, both(strung, penned, beads, () => ({ open: Boolean(document.querySelector("#walk-title")) })), async () => {
  await action();
  await expect(button(page, "Start walk")).toBeVisible();
}, 1200)).filter(({ open }) => open);
/** A walk put together around your places runs out from them, once: the line from its first stop to its last, and each new pin is there as it gets to it. */
export function runsOut(seen, yours) {
  const long = seen.map(({ line }) => lengthOf(line)), { stops, pins } = seen.at(-1);
  expect(long[0], "it begins at the first stop").toBeLessThan(long.at(-1) / 20);
  expect(steps(long).length, "it runs").toBeGreaterThan(8);
  for (const [i, value] of long.entries()) if (i) expect(value, "it only gets longer").toBeGreaterThanOrEqual(long[i - 1] - .5);
  expect(pins.length).toBeGreaterThan(yours.length);
  for (const { name } of pins) {
    const its = bead(seen, name);
    if (yours.includes(name)) { expect(steps(its.map(pin => pin.seen)), `${name} stays`).toEqual([1]); continue; }
    joins(its);
    const there = seen.find(({ line }) => line.length > 1 && lengthOf(line) > 1 && offLine(stops[name], line) < 12);
    expect(bead([there], name)[0].seen, `the line gets to ${name}`).toBeGreaterThan(.5);
  }
}
// ---------- while you walk, on either map ----------
/** For `frames`: the open walk's line and what's green of it, a line for each leg, in px of the map; the stop you're at or going to (its middle);
 *  what of the map is clear: from the foot of the note that you've arrived to the card's edge. */
export const walked = () => {
  const lines = what => [...document.querySelectorAll(`.map-panel polyline${what}`)].map(line => (line.getAttribute("points") ?? "").split(" ").filter(Boolean).map(point => point.split(",").map(Number)));
  const pin = document.querySelector('.map-panel .pin[aria-pressed="true"]'), face = pin?.querySelector(".pin-face, img")?.getBoundingClientRect(), box = pin?.getBoundingClientRect(), at = name => parseFloat(getComputedStyle(pin).getPropertyValue(name));
  const note = document.querySelector(".arrival-toast"), card = document.querySelector(".bottom-sheet").getBoundingClientRect();
  return { route: lines('[stroke-width="24"]').at(-1) ?? [], green: lines(':is([stroke="#22A06B"], [stroke="#6AA88B"]):not(:has(+ .route-hit))').filter(line => line.length > 1), // over the walk's own line, which is green itself once it's done
    stop: box && (pin.querySelector("img") ? [box.x + at("--x"), box.y + at("--y")] : [face.x + face.width / 2, face.y + face.height / 2]),
    top: note ? note.offsetTop + note.offsetHeight : 0, edge: card.top };
};
/** How much of the walk is green (0 to 1), whatever the map's zoom. */
export const share = ({ green, route }) => green.reduce((sum, line) => sum + lengthOf(line), 0) / (lengthOf(route) || 1);
/** The card is at rest, and its button takes a tap: for its first 350 ms it doesn't, so a double tap can't press the one that has just come in its place. */
export const rested = async page => { await still(page); await page.waitForTimeout(60); };
/** On the way to one of its stops (0: the first), with the card folded to its strip and the map at rest. */
export async function onTheWayTo(page, n) {
  await tap(button(page, "Start walk"));
  for (let i = 0; i < n; i++) for (const name of ["I’m here", /^Walk to /]) { await rested(page); await tap(page.getByRole("button", { name })); }
  await still(page);
  await page.waitForTimeout(1100); // its directions are in, and it has been framed
}
/** Arrives, and when so much of the walk is green taps something in that very frame. A finger from out here would be late. */
export const arriveAnd = (page, name, more) => page.evaluate(([see, name, more]) => new Promise(done => {
  const look = (0, eval)(`(${see})`), long = line => line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0);
  const green = () => { const { green, route } = look(); return green.reduce((sum, line) => sum + long(line), 0) / long(route); }, was = green();
  const press = name => [...document.querySelectorAll("button:not([inert] *)")].find(el => el.textContent.trim().startsWith(name)).click();
  const wait = () => green() > was + more ? (press(name), done()) : requestAnimationFrame(wait);
  press("I’m here");
  requestAnimationFrame(wait);
}), [String(walked), name, more]);

/** People have finished this walk: its line and its pins wear a glow. Before the page is opened. */
export async function peopleFinished(page, id = "esplanade-sunset-loop") {
  const { name, stops } = JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")).plans.find(item => item.slug === id);
  await page.route(/\/rest\/v1\/popular_routes/, route => route.fulfill({ headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    json: [{ id: "r1", name, completed_users: 3, popular_route_stops: stops.map((stop, i) => ({ position: i, places: { google_place_id: stop.placeId } })) }] }));
}
/** The colors in the pins' pictures. */
export const pinColors = page => page.locator(".map-panel .pin img").evaluateAll(pins => [...new Set(pins.flatMap(({ src }) => decodeURIComponent(src).match(/#[0-9A-F]{6}/g)))]);

// ---------- the first walk you ever save (app/keepsake.jsx), on either map ----------
/** For `frames`: the open walk's line, the copy of it that's on its way, the note, and the note's own drawing, each with where it is ([left, top,
 *  right, bottom]), how solid and how wide drawn. What can't be seen is null. */
export const keepsake = () => {
  const see = el => {
    if (!el || getComputedStyle(el).visibility === "hidden") return null;
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return { box: [left, top, right, bottom], solid: Number(getComputedStyle(el).opacity), wide: parseFloat(getComputedStyle(el).strokeWidth) };
  };
  const line = document.querySelector(".map-panel .route-hit")?.previousElementSibling ?? [...document.querySelectorAll('.map-panel polyline[stroke-width="6"]:not([stroke-dasharray])')].at(-1);
  const note = document.querySelector(".keepsake:not([inert])");
  return { at: performance.now(), line: see(line)?.box, copy: see(document.querySelector(".keepsake-flight path")), note: see(note), words: note?.textContent, art: see(note?.querySelector("path")) };
};
/** The copy comes off the line itself, gets smaller and finer all the way, and lands where the note's own drawing takes over. The line stays. */
export function comesOff(seen) {
  const flying = seen.map(({ copy }) => copy).filter(copy => copy?.solid), last = seen.at(-1), apart = (a, b) => Math.max(...a.map((side, i) => Math.abs(side - b[i])));
  expect(apart(flying[0].box, seen[0].line), "it comes off the line itself").toBeLessThan(12);
  expect(last.copy, "it has landed").toBe(null);
  expect(apart(flying.at(-1).box, last.art.box), "where the note draws it").toBeLessThan(1);
  oneWay(flying.map(({ box }) => box[1]));
  oneWay(flying.map(({ box }) => box[2] - box[0]));
  oneWay(flying.map(({ wide }) => wide), .01);
  expect([flying[0].wide > 5.5, flying.at(-1).wide < 2.6]).toEqual([true, true]);
  expect(seen.filter(({ copy, art }) => copy && art), "one drawing at a time").toEqual([]);
  expect(steps(seen.map(({ line }) => String(line))), "the map stays where it is").toHaveLength(1);
  return flying;
}

export const lengthOf = line => line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0);
/** How far a spot is from a line, in px. */
export const offLine = ([x, y], line) => Math.min(...line.map(([a, b], i) => {
  const [c, d] = line[i + 1] ?? [a, b], long = (c - a) ** 2 + (d - b) ** 2, t = long ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / long)) : 0;
  return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - y);
}));
/** These stops stand still, and the line goes through each of them in every frame. */
export function onTheLine(seen, names) {
  for (const name of names) {
    expect(steps(seen.map(({ stops }) => String(stops[name]))), `${name} stands still`).toHaveLength(1);
    expect(Math.max(...seen.map(({ line, stops }) => offLine(stops[name], line))), `the line never leaves ${name}`).toBeLessThan(1);
  }
}
export const shapes = seen => steps(seen.map(({ line }) => String(line)));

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

/** The stops on the map that something lies over, be it only their foot. */
export const partlyCovered = page => page.locator(".map-panel button.pin").evaluateAll(pins => pins.filter(pin => {
  const { x, y, width, height } = pin.querySelector(".pin-face, img").getBoundingClientRect();
  return [y + 2, y + height / 2, y + height - 2].some(at => document.elementFromPoint(x + width / 2, at)?.closest("button") !== pin);
}).map(pin => pin.getAttribute("aria-label")));
