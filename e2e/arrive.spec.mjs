import { test, expect } from "./test.mjs";
import { arriveAnd, bareSpot, bring, button, finger, frames, lengthOf, mapAt, offLine, onTheWayTo, oneWay, rested, share, steps, still, tap, walk, walked } from "./frames.mjs";

// Arriving at a stop: its number turns green, and so does the way there, once, as you walked it, while the card comes up. The map makes room for
// both of them. On our own map; the live one is in live-map.spec.mjs.
test.describe.configure({ mode: "parallel" });
const here = page => tap(button(page, "I’m here")), on = page => tap(page.getByRole("button", { name: /^Walk to / }));
const done = page => page.locator(".map-panel .pin").evaluateAll(pins => pins.filter(pin => pin.querySelector("[data-done]")).map(pin => Number(pin.getAttribute("aria-label").match(/\d+/)[0])));
const far = ([a, b], [c, d]) => Math.hypot(a - c, b - d);
const now = async page => share(await page.evaluate(walked));
const apart = (...at) => { const [a, b] = at.map(all => all.match(/-?\d+/g).map(Number)); return a.length === b.length ? Math.max(...a.map((n, i) => Math.abs(n - b[i]))) : Infinity; };

test("a stop you reach turns green, and the way there once, from the last stop to this one, while the card comes up", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 1);
  expect(await done(page)).toEqual([1]);
  const seen = await frames(page, walked, () => here(page), 1200), part = seen.map(share);
  expect(part[0], "not before you're there").toBe(0);
  expect(steps(part).length, "it grows").toBeGreaterThan(8);
  oneWay(part, .0001);
  expect(part.findIndex(Boolean), "the card sets off first").toBeGreaterThanOrEqual(seen.findIndex(({ edge }) => edge < seen[0].edge));
  const { green, route, stop } = seen.at(-1);
  expect(green).toHaveLength(1);
  expect(far(green[0][0], route[0]), "from the last stop").toBeLessThan(12);
  expect(far(green[0].at(-1), stop), "to this one").toBeLessThan(12);
  for (const point of green[0]) expect(offLine(point, route)).toBeLessThan(.5);
  expect((await done(page)).at(-1)).toBe(2);
  await on(page);
  await still(page);
  await page.waitForTimeout(1100);
  const later = await frames(page, walked, () => here(page), 1200), more = later.map(share);
  expect(more[0], "what you've walked stays").toBeCloseTo(part.at(-1), 3);
  expect(steps(more).length).toBeGreaterThan(8);
  oneWay(more, .0001);
  expect(later.at(-1).green, "a line for each leg").toHaveLength(2);
});

test("the first stop has no way there: only its number turns green", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 0);
  const seen = await frames(page, walked, () => here(page), 900);
  expect(steps(seen.map(share))).toEqual([0]);
  expect(await done(page)).toEqual([1]);
});

test("Undo on the way: the green goes back from where it has got to, and the map with the card", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 1);
  const was = await page.evaluate(mapAt), seen = await frames(page, walked, () => arriveAnd(page, "Undo", .1), 900), part = seen.map(share), most = part.indexOf(Math.max(...part));
  expect(part[most]).toBeGreaterThan(.1);
  oneWay(part.slice(0, most + 1), .0001);
  oneWay(part.slice(most), .0001);
  expect(steps(part.slice(most)).length, "it doesn't just vanish").toBeGreaterThan(4);
  expect(part.at(-1)).toBe(0);
  expect(apart(await page.evaluate(mapAt), was), "where it was: it goes by whole px").toBeLessThanOrEqual(1);
  expect(await done(page)).toEqual([1]);
  await here(page); // and it was no slip after all
  await still(page);
  await page.waitForTimeout(300);
  expect(await now(page)).toBeGreaterThan(part[most]);
});

test("on to the next stop on the way: the green is finished at once, and nothing of it holds you up", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 1);
  const seen = (await frames(page, walked, () => arriveAnd(page, "Walk to", .05), 1000)).map(share), last = seen.at(-1);
  const cut = seen.findIndex(part => part > last - .0001);
  expect(last - seen[cut - 1], "it was still on its way").toBeGreaterThan(.02);
  expect(Math.min(...seen.slice(cut))).toBeCloseTo(last, 3);
  await expect(page.locator("#walk-title")).toHaveText("Hatch Shell");
});

test("a stretch you went by bike never turns green: it isn't one you've walked", async ({ page }) => {
  await walk(page);
  const leg = page.locator(".plan-leg").first();
  await bring(leg);
  await tap(leg.getByRole("button", { name: "Options" }));
  await bring(leg);
  await tap(leg.getByRole("button", { name: "Bike" }));
  await expect(leg.locator(".dir-steps li").first()).toBeVisible();
  await onTheWayTo(page, 1);
  await here(page);
  await still(page);
  await page.waitForTimeout(600);
  expect((await page.evaluate(walked)).green).toEqual([]);
  expect((await done(page)).at(-1), "but you're there").toBe(2);
  await on(page);
  await still(page);
  await page.waitForTimeout(1100);
  await here(page);
  await still(page);
  await page.waitForTimeout(600);
  const { green, stop } = await page.evaluate(walked);
  expect(green, "the next one, on foot").toHaveLength(1);
  expect(far(green[0].at(-1), stop)).toBeLessThan(12);
});

test("anywhere else what you've walked is simply there: after a reload, in the other theme, back at a stop you had skipped", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 2);
  const leg = await now(page), simply = async (what, action) => expect(steps((await frames(page, walked, action, 1000)).map(share).map(part => part.toFixed(3))).filter(part => part !== "0.000"), what).toEqual([leg.toFixed(3)]);
  expect(leg).toBeGreaterThan(.05);
  await simply("another theme", () => page.emulateMedia({ colorScheme: "dark" }));
  await page.reload();
  await simply("a reload", async () => { await bring(button(page, "Resume walk")); await tap(button(page, "Resume walk")); });
});

test("a stop you skip isn't reached: the green ends at the last one that is, and the next one brings the way past it as well", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 1);
  await tap(button(page, "Show the card"));
  await still(page);
  await tap(page.getByRole("button", { name: /^Stops ·/ }));
  await still(page);
  await bring(page.getByRole("button", { name: /^Skip / }).first());
  await tap(page.getByRole("button", { name: /^Skip / }).first());
  await still(page);
  await expect(page.locator("#walk-title")).toHaveText("Hatch Shell");
  expect(await now(page)).toBe(0);
  const seen = await frames(page, walked, () => here(page), 1200), part = seen.map(share);
  expect(part[0]).toBe(0);
  oneWay(part, .0001);
  expect(steps(part).length).toBeGreaterThan(8);
  expect(seen.at(-1).green, "both its legs").toHaveLength(2);
  expect((await done(page)).includes(2)).toBe(false);
});

for (const [what, stops] of [["ended early", 1], ["walked to its end", 3]]) test(`a walk ${what} stays green as far as you got`, async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, stops);
  await here(page);
  await still(page);
  await page.waitForTimeout(500);
  const most = await now(page), over = await frames(page, walked, async () => {
    if (stops === 3) return tap(button(page, "Finish the walk"));
    await tap(button(page, "End"));
    await page.locator(".confirm-step").getByRole("button", { name: "End walk" }).click();
  }, 1200);
  expect(most).toBeGreaterThan(stops === 3 ? .99 : .05);
  expect(steps(over.map(share).map(part => part.toFixed(2)))).toEqual([most.toFixed(2)]);
  await expect(page.locator(".finish")).toBeVisible();
});

// How the map makes room
for (const [width, height] of [[390, 664], [320, 568]]) for (const id of ["esplanade-sunset-loop", "acorn-street-photo-walk", "uyghur-noodles-and-the-river"])
  test(`at every stop it and the way there show between the note and the card (${width}, ${id})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await walk(page, id);
    await tap(button(page, "Start walk"));
    for (let n = 0; ; n++) {
      await still(page);
      await page.waitForTimeout(500);
      const seen = await frames(page, walked, () => here(page), 1100), { stop: [x, y], top, edge, green } = seen.at(-1);
      const room = edge - top;
      expect(room, "there is some").toBeGreaterThan(60);
      for (const [what, gap] of [["the note", y - top], ["the card", edge - y]]) expect(gap, `stop ${n + 1}: clear of ${what}`).toBeGreaterThanOrEqual(Math.min(44, room / 2) - 1.5);
      expect(x).toBeGreaterThanOrEqual(43);
      expect(x).toBeLessThanOrEqual(width - 43);
      if (n) { // of the leg, a dozen spots along its last 60 px or all there is
        const leg = green.at(-1).toReversed(), shows = ([a, b]) => a >= 0 && a <= width && b >= top && b <= edge;
        let left = Math.min(30, lengthOf(leg)), i = 0;
        while (left > 0 && leg[i + 1]) { left -= far(leg[i], leg[i + 1]); i++; if (left >= 0) expect(shows(leg[i]), `stop ${n + 1}: the way there shows, ${left.toFixed(0)} px left`).toBe(true); }
      }
      if (await button(page, "Finish the walk").isVisible()) break;
      await on(page);
      await still(page);
      await page.waitForTimeout(600);
    }
  });

test("the map comes up once, with the card, at the zoom it had, and stands still from then on", async ({ page }) => {
  await walk(page, "acorn-street-photo-walk");
  await onTheWayTo(page, 1);
  const shape = ({ route }) => route.map(([x, y]) => [x - route[0][0], y - route[0][1]].map(Math.round).join()).join(" ");
  const seen = await frames(page, walked, () => here(page), 1400), low = seen.map(({ route }) => route[0][1]), side = seen.map(({ route }) => route[0][0]);
  expect(new Set(seen.map(shape)).size, "at the same zoom").toBe(1);
  expect(Math.abs(low.at(-1) - low[0]), "the card would have covered it").toBeGreaterThan(20);
  oneWay(low, .01);
  oneWay(side, .01);
  expect(steps(low).length, "it glides").toBeGreaterThan(8);
  expect(steps(low.slice(-20))).toHaveLength(1);
});

test("at a stop the room is only lent: down with the card, up with it again; a map you've moved yourself stays", async ({ page }) => {
  await walk(page, "acorn-street-photo-walk");
  await onTheWayTo(page, 1);
  const was = await page.evaluate(mapAt), toggle = async () => { await tap(page.locator(".sheet-handle")); await still(page); await page.waitForTimeout(500); return page.evaluate(mapAt); };
  await here(page);
  await still(page);
  await page.waitForTimeout(500);
  const room = await page.evaluate(mapAt);
  expect(room).not.toBe(was);
  expect(await toggle(), "with the card down it's as it was").toBe(was);
  expect(await toggle(), "and up").toBe(room);
  const hand = await finger(page), [x, y] = await bareSpot(page);
  await hand.down(x, y);
  for (let i = 1; i <= 8; i++) await hand.move(x, y - i * 8);
  await hand.up();
  const mine = await page.evaluate(mapAt);
  expect(mine).not.toBe(room);
  expect(await toggle()).toBe(mine);
});

test("a map you've dragged elsewhere comes to the stop you say you're at", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 1);
  const hand = await finger(page);
  for (let times = 0; times < 2; times++) {
    await hand.down(40, 300);
    for (let i = 1; i <= 10; i++) await hand.move(40 + i * 32, 300);
    await hand.up();
  }
  await here(page);
  await still(page);
  await page.waitForTimeout(500);
  const { stop, top, edge } = await page.evaluate(walked);
  expect(stop[0]).toBeGreaterThan(40);
  expect(stop[0]).toBeLessThan(350);
  expect(stop[1]).toBeGreaterThan(top + 20);
  expect(stop[1]).toBeLessThan(edge - 20);
});

test("on to the next stop while the map is still making room: it frames the new leg, and nothing pushes it on", async ({ page }) => {
  await walk(page, "acorn-street-photo-walk");
  await onTheWayTo(page, 1);
  const see = () => `${document.querySelector("#walk-title").textContent} ${[...document.querySelectorAll('.map-panel polyline[stroke-width="24"]')].at(-1).getAttribute("points").split(" ")[0]}`;
  const seen = await frames(page, see, () => arriveAnd(page, "Walk to", .02), 1200), on = seen.findIndex(at => at.startsWith("Louisburg Square"));
  expect(steps(seen.slice(0, on)).length, "it was on its way").toBeGreaterThan(2);
  expect(steps(seen.slice(on)).length, "one cut to the new leg").toBeLessThanOrEqual(2);
});

test("with less motion it's all there at once: green, and the map where it belongs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await walk(page, "acorn-street-photo-walk");
  await onTheWayTo(page, 1);
  const seen = await frames(page, walked, () => here(page), 900);
  expect(steps(seen.map(share)).length).toBe(2);
  expect(steps(seen.map(({ route }) => route[0].map(Math.round).join())).length).toBeLessThanOrEqual(2);
  const { stop, top, edge } = seen.at(-1);
  expect(stop[1]).toBeGreaterThan(top);
  expect(stop[1]).toBeLessThan(edge);
});

// What stands on the map as you arrive
test("the turns fade as you arrive, and the note that you have comes up as the card does", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 1);
  const seen = await frames(page, () => {
    const turns = document.querySelector(".nav-banner"), note = document.querySelector(".arrival-toast"), run = note?.getAnimations()[0];
    return { turns: turns ? Number(getComputedStyle(turns).opacity) : 0, reach: Boolean(turns && !turns.inert), note: run && [run.effect.getTiming().delay, run.effect.getTiming().duration, run.effect.getKeyframes()[0].transform] };
  }, () => here(page), 900), turns = seen.map(({ turns }) => turns);
  expect([turns[0], turns.at(-1)]).toEqual([1, 0]);
  expect(steps(turns).length, "they don't vanish in one frame").toBeGreaterThan(3);
  oneWay(turns, .01);
  expect(seen.filter(({ turns, reach }) => reach && turns < 1), "on their way out they're out of reach").toEqual([]);
  expect(seen.find(({ note }) => note).note).toEqual([100, 200, "translate(-50%, 8px)"]);
});

test("the note fades before the turns are back: as you take it back, and as you walk on", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 1);
  const top = () => { const seen = what => Number(getComputedStyle(document.querySelector(what) ?? document.head).opacity) * Boolean(document.querySelector(what)); return [seen(".arrival-toast"), seen(".nav-banner:not([inert])")]; };
  for (const press of ["Undo", /^Walk to /]) {
    await rested(page);
    await here(page);
    await still(page);
    await page.waitForTimeout(300);
    const seen = await frames(page, top, () => tap(page.getByRole("button", { name: press })), 700), note = seen.map(([note]) => note);
    expect([note[0], note.at(-1), seen.at(-1)[1]]).toEqual([1, 0, 1]);
    expect(steps(note).length, "it doesn't vanish in one frame").toBeGreaterThan(3);
    oneWay(note, .01);
    expect(seen.filter(([note, turns]) => note > .1 && turns > .1), "never one over the other").toEqual([]);
  }
});

test("at a stop nothing on the map says that location is off: you've said where you are", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 1);
  await expect(page.locator(".nav-banner")).toContainText(/location/i); // the turns say it on the way
  const says = () => [...document.querySelectorAll(".map-panel .map-notice")].filter(el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(el => el.textContent).join();
  expect(steps(await frames(page, says, () => here(page), 1200))).toEqual([""]);
  await tap(page.locator(".sheet-handle"));
  await still(page);
  await page.waitForTimeout(300);
  expect(await page.evaluate(says)).toBe("");
});

test("the focus goes along: to the stop's name as you arrive, to I'm here as you take that back or walk on", async ({ page }) => {
  await walk(page);
  await button(page, "Start walk").focus();
  await page.keyboard.press("Enter");
  await still(page);
  await expect(button(page, "I’m here")).toBeFocused();
  for (const [press, on] of [[null, page.locator("#walk-title")], [button(page, "Undo"), button(page, "I’m here")], [null, page.locator("#walk-title")], [page.getByRole("button", { name: /^Walk to / }), button(page, "I’m here")]]) {
    if (press) await press.focus();
    await page.keyboard.press("Enter");
    await expect(on).toBeFocused();
    await still(page);
  }
  await expect(page.locator("#walk-title")).toHaveText("Charles River Esplanade");
});

test("walking on in the card's very first frame leaves nothing half done", async ({ page }) => {
  await walk(page);
  await onTheWayTo(page, 1);
  await page.evaluate(() => {
    const press = name => [...document.querySelectorAll(".plan-bar button")].find(el => el.textContent.trim().startsWith(name)).click();
    press("I’m here");
    return new Promise(done => requestAnimationFrame(() => { press("Walk to"); done(); }));
  });
  await expect(page.locator("#walk-title")).toHaveText("Hatch Shell");
  await expect(button(page, "I’m here")).toBeVisible();
  await still(page);
  expect((await page.evaluate(walked)).green).toHaveLength(1);
  expect(await page.locator(".arrival-toast, .nav-banner[inert]").count()).toBe(0);
});

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  test("the map holds still, the stop's photo starts at the panel's top edge, and nothing tells you to drag what can't be dragged", async ({ page }) => {
    await walk(page);
    await button(page, "Start walk").click();
    for (const name of ["I’m here", /^Walk to /]) { await still(page); await page.getByRole("button", { name }).click(); }
    await still(page);
    await page.waitForTimeout(1100);
    const seen = await frames(page, walked, () => button(page, "I’m here").click(), 1200);
    expect(steps(seen.map(({ route }) => String(route[0])))).toHaveLength(1);
    expect(steps(seen.map(share)).length).toBeGreaterThan(8);
    const [photo, panel] = await page.evaluate(() => [".arrival > :first-child", ".bottom-sheet"].map(what => document.querySelector(what).getBoundingClientRect().top));
    expect(photo).toBe(panel);
    await expect(page.locator(".arrival")).not.toContainText("Drag");
  });
  test("a message on the map stands clear of the tabs and of the map's credits", async ({ page }) => {
    await walk(page);
    await button(page, "Start walk").click();
    const message = page.locator(".map-panel .map-notice");
    await expect(message).toContainText(/location/i);
    await still(page);
    const [says, ...others] = await page.evaluate(() => [".map-panel .map-notice", ".bottom-nav", ".map-panel .attribution"].map(what => document.querySelector(what).getBoundingClientRect()).map(({ left, top, right, bottom }) => ({ left, top, right, bottom })));
    for (const other of others) expect(says.bottom <= other.top || says.right <= other.left || says.left >= other.right, JSON.stringify([says, other])).toBe(true);
  });
});
