// The list beside the map as you change a walk (M8, "Join"): each row goes from where you saw it to its new place, and you can take hold of
// it on the way. Its line on the map is in thread.spec.mjs.
import { devices } from "@playwright/test";
import { test, expect } from "./test.mjs";
import { bring, button, finger, frames, oneWay, slowly, steps, still, strung, tap, walk } from "./frames.mjs";

const { defaultBrowserType: _, ...phone } = devices["iPhone 13"];
test.use(phone);
test.beforeEach(async ({ page }) => { await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")); });

const NAMES = ["Charles Street", "Acorn Street", "Louisburg Square", "Massachusetts State House"];
async function editing(page) {
  await walk(page, "acorn-street-photo-walk");
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops > li")).toHaveCount(4);
  await still(page);
}
/** For `frames`: each stop's card, by name: where it is on the screen, how much of it shows, its number; what stands under the list; the walking times. */
const rows = () => ({
  cards: Object.fromEntries([...document.querySelectorAll(".editor-stops > li")].map(li => {
    const card = li.querySelector(".editor-stop"), { top, height } = card.getBoundingClientRect();
    return [`${card.querySelector("strong").textContent}${li.inert ? " (leaving)" : ""}`, { at: top + height / 2, seen: +getComputedStyle(li).opacity, number: card.querySelector(".stop-badge .count > span:not([aria-hidden])")?.textContent ?? card.querySelector(".stop-badge").textContent }];
  })),
  over: document.querySelector(".editor-title").getBoundingClientRect().top, under: document.querySelector(".editor-add").getBoundingClientRect().top,
  times: [...document.querySelectorAll(".editor-stops .editor-leg")].filter(leg => leg.textContent).map(leg => +getComputedStyle(leg).opacity),
});
const at = (seen, name) => seen.map(({ cards }) => cards[name]?.at).filter(value => value !== undefined);
const order = page => page.locator(".editor-stops > li:not([inert]) strong").allTextContents();
const numbers = page => page.locator(".editor-stops > li:not([inert]) .stop-badge").evaluateAll(all => all.map(el => (el.querySelector(".count > span:not([aria-hidden])") ?? el).textContent));
/** Goes from its first place to its last in small steps: with everything ten times slower no frame may take it far. */
function glides(values, slack = 1) {
  oneWay(values, slack);
  expect(Math.max(...values.slice(1).map((value, i) => Math.abs(value - values[i]))), "no jump on the way").toBeLessThan(9);
}

test("a stop taken off: its row fades where it stood, the others and what's under them close up from where they were", async ({ page }) => {
  await editing(page);
  await bring(page.locator(".editor-stop").first());
  await slowly(page);
  const seen = await frames(page, rows, () => tap(button(page, "Remove Acorn Street")), 2600), leaving = seen.map(({ cards }) => cards["Acorn Street (leaving)"]).filter(Boolean);
  expect(leaving.length).toBeGreaterThan(10);
  expect(steps(leaving.map(({ at }) => Math.round(at))), "it doesn't travel").toHaveLength(1);
  oneWay(leaving.map(({ seen }) => seen), .001);
  expect(steps(at(seen, "Charles Street")), "nothing above it moves").toHaveLength(1);
  for (const name of ["Louisburg Square", "Massachusetts State House"]) glides(at(seen, name));
  glides(seen.map(({ under }) => under));
  expect(Object.keys(seen.at(-1).cards)).toEqual(["Charles Street", "Louisburg Square", "Massachusetts State House"]);
});

test("at the list's very end, where the page gets too short for where you are: all of it comes down together", async ({ page }) => {
  await editing(page);
  await page.evaluate(() => scrollTo(0, 9999));
  await still(page);
  await slowly(page);
  const seen = await frames(page, rows, () => tap(button(page, "Remove Louisburg Square")), 2600);
  expect(seen.at(-1).over - seen[0].over, "it does get too short").toBeGreaterThan(30);
  glides(seen.map(({ over }) => over));
  for (const name of ["Charles Street", "Acorn Street", "Massachusetts State House"]) glides(at(seen, name));
  glides(seen.map(({ under }) => under));
});

test("the first stop taken off, or changing places: the next card comes up from where it was, though its walking time goes", async ({ page }) => {
  await editing(page);
  await bring(page.locator(".editor-stop").first());
  await slowly(page);
  const swap = await frames(page, rows, () => tap(button(page, "Move Charles Street down")), 2600);
  for (const name of ["Charles Street", "Acorn Street"]) glides(at(swap, name));
  const over = swap.filter(({ cards }) => cards["Charles Street"].number === "2").map(({ times }) => times[0]);
  expect(over[0], "it has a walking time over it now, which fades in").toBeLessThan(.2);
  oneWay(over, .001);
  const gone = await frames(page, rows, () => tap(button(page, "Remove Acorn Street")), 2600);
  for (const name of NAMES.filter(name => name !== "Acorn Street")) glides(at(gone, name));
});

test("a stop that comes back rises into the room the others make for it", async ({ page }) => {
  await editing(page);
  await bring(page.locator(".editor-stop").first());
  await tap(button(page, "Remove Acorn Street"));
  await still(page);
  await slowly(page);
  const seen = await frames(page, rows, () => tap(button(page, "Undo")), 3200), card = seen.map(({ cards }) => cards["Acorn Street"]).filter(Boolean);
  expect(card[0].seen, "the others go first").toBe(0);
  oneWay(card.map(({ seen }) => seen), .001);
  expect(Math.round(card[0].at - card.at(-1).at)).toBe(8);
  oneWay(card.map(({ at }) => at));
  for (const name of ["Louisburg Square", "Massachusetts State House"]) glides(at(seen, name));
  glides(seen.map(({ under }) => under));
});

test("the note about your change comes up with the bar's edge, and fades where it stood; the buttons under it stand still", async ({ page }) => {
  const foot = () => {
    const bar = document.querySelector(".plan-editor .plan-bar"), { bottom, height } = bar.getBoundingClientRect(), note = bar.querySelector(".editor-undo");
    const middle = el => { const { top, height } = el.getBoundingClientRect(); return top + height / 2; };
    return { edge: bottom - height * new DOMMatrixReadOnly(getComputedStyle(bar, "::before").transform).d, note: note && { at: middle(note), seen: +getComputedStyle(note).opacity }, buttons: String([...bar.querySelectorAll(":scope > button")].map(middle)) };
  };
  await editing(page);
  await bring(page.locator(".editor-stop").first());
  await slowly(page);
  const comes = await frames(page, foot, () => tap(button(page, "Remove Acorn Street")), 2600), rising = comes.map(({ note }) => note).filter(Boolean);
  expect(comes[0].edge - comes.at(-1).edge, "room for the note").toBeGreaterThan(40);
  glides(comes.map(({ edge }) => edge));
  expect(rising[0].seen).toBeLessThan(.2);
  oneWay(rising.map(({ seen }) => seen), .001);
  expect(Math.round(rising[0].at - rising.at(-1).at)).toBeGreaterThan(5);
  oneWay(rising.map(({ at }) => at));
  const goes = await frames(page, foot, () => tap(button(page, "Undo")), 2600), fading = goes.map(({ note }) => note).filter(Boolean).slice(2);
  glides(goes.map(({ edge }) => edge));
  expect(fading.length).toBeGreaterThan(10);
  expect(steps(fading.map(({ at }) => Math.round(at))), "it doesn't travel").toHaveLength(1);
  oneWay(fading.map(({ seen }) => seen), .001);
  expect(goes.at(-1).note, "nothing is left of it").toBeNull();
  expect(goes.at(-1).edge).toBeCloseTo(comes[0].edge, 0);
  expect(steps([...comes, ...goes].map(({ buttons }) => buttons))).toHaveLength(1);
});

test("taps faster than the rows: each goes on from where it is, and all of it ends where it belongs", async ({ page }) => {
  await editing(page);
  await slowly(page, .25);
  const seen = await frames(page, rows, async () => {
    for (const name of ["Remove Acorn Street", "Undo", "Move Louisburg Square up", "Undo", "Remove Acorn Street", "Undo"]) { await button(page, name).evaluate(el => el.click()); await page.waitForTimeout(120); }
  }, 1800);
  for (const name of ["Louisburg Square", "Massachusetts State House"]) expect(Math.max(...at(seen, name).slice(1).map((value, i) => Math.abs(value - at(seen, name)[i])))).toBeLessThan(30);
  await still(page);
  expect(await order(page)).toEqual(NAMES);
  await expect.poll(() => page.locator(".editor-stops").evaluate(ol => [...ol.children].every(li => !li.style.transform && !li.getAnimations().length && !li.inert))).toBe(true);
});

test.describe("dragging a stop by its number", () => {
  const grip = async (page, nth) => { const box = await page.locator(".editor-grip").nth(nth).boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; };
  const pitch = async page => { const [a, b] = await Promise.all([1, 2].map(nth => grip(page, nth))); return b[1] - a[1]; };

  test("numbers change as you pass, the walking times step back; the line on the map moves once, after you let go", async ({ page }) => {
    await editing(page);
    await bring(page.locator(".editor-stop").nth(2));
    const touch = await finger(page), [x, y] = await grip(page, 3), step = await pitch(page);
    await touch.down(x, y);
    for (let i = 1; i <= 10; i++) await touch.move(x, y - step * i / 10);
    await expect.poll(() => numbers(page), "one passed").toEqual(["1", "2", "4", "3"]);
    for (let i = 1; i <= 10; i++) await touch.move(x, y - step - step * i / 10);
    await expect.poll(() => numbers(page), "two passed").toEqual(["1", "3", "4", "2"]);
    await expect.poll(async () => (await page.evaluate(`(${rows})()`)).times).toEqual([0, 0, 0]);
    expect(await order(page), "nothing has changed yet").toEqual(NAMES);
    expect((await page.evaluate(`(${strung})()`)).line).toHaveLength(4);
    await expect(page.locator(".editor-undo")).toHaveCount(0);
    await touch.up();
    await expect.poll(() => order(page)).toEqual(["Charles Street", "Massachusetts State House", "Acorn Street", "Louisburg Square"]);
    await expect(page.locator(".editor-undo")).toContainText("Moved Massachusetts State House to stop 2");
    expect(await numbers(page)).toEqual(["1", "2", "3", "4"]);
    await expect.poll(async () => (await page.evaluate(`(${rows})()`)).times).toEqual([1, 1, 1]);
  });

  test("it lies under the finger one to one, and past either end gives a fifth", async ({ page }) => {
    await editing(page);
    await bring(page.locator(".editor-stop").nth(1));
    const touch = await finger(page), middle = nth => page.locator(".editor-stop").nth(nth).evaluate(el => { const { top, height } = el.getBoundingClientRect(); return top + height / 2; });
    const [x, y] = await grip(page, 1), [first, own] = [await middle(0), await middle(1)];
    await touch.down(x, y);
    for (const dy of [-10, -30, first - own]) { await touch.move(x, y + dy); await expect.poll(() => middle(1)).toBeCloseTo(own + dy, 0); }
    await touch.move(x, y + (first - own) - 50);
    await expect.poll(() => middle(1)).toBeCloseTo(first - 10, 0);
    await touch.move(x, y);
    await touch.up();
    await still(page);
    expect(await order(page)).toEqual(NAMES);
    await expect(page.locator(".editor-undo")).toHaveCount(0);
  });

  test("let go, it lands from where the finger left it, and can be caught again before it's there", async ({ page }) => {
    await editing(page);
    await bring(page.locator(".editor-stop").nth(2));
    const touch = await finger(page), [x, y] = await grip(page, 3), step = await pitch(page);
    await slowly(page);
    await touch.down(x, y);
    for (let i = 1; i <= 6; i++) await touch.move(x, y - step * 1.3 * i / 6);
    const landing = at(await frames(page, rows, () => touch.up(), 500), "Massachusetts State House");
    glides(landing);
    expect(Math.abs(landing.at(-1) - landing[0]), "it's still on its way").toBeLessThan(step * .3);
    const [, now] = await grip(page, 2), place = async () => (await page.evaluate(`(${rows})()`)).cards["Massachusetts State House"].at;
    await touch.down(x, now);
    const held = await place();
    expect(Math.abs(held - landing.at(-1)), "it doesn't jump").toBeLessThan(9);
    await page.waitForTimeout(300);
    expect(await place(), "it waits under the finger").toBeCloseTo(held, 0);
    await touch.move(x, now + 6);
    await expect.poll(place).toBeCloseTo(held + 6, 0);
    await touch.up();
    await slowly(page, 1);
    await still(page);
    expect(await order(page)).toEqual(["Charles Street", "Acorn Street", "Massachusetts State House", "Louisburg Square"]);
  });

  test("taken away by the system, everything is as before, and the next touch moves nothing by itself", async ({ page }) => {
    await editing(page);
    await bring(page.locator(".editor-stop").nth(2));
    const touch = await finger(page), [x, y] = await grip(page, 3), step = await pitch(page);
    const seen = await frames(page, strung, async () => {
      await touch.down(x, y);
      for (let i = 1; i <= 8; i++) await touch.move(x, y - step * 1.2 * i / 8);
      await touch.taken();
    }, 700);
    expect(steps(seen.map(({ line }) => String(line))), "the line never moved").toHaveLength(1);
    await still(page);
    expect(await order(page)).toEqual(NAMES);
    expect(await numbers(page)).toEqual(["1", "2", "3", "4"]);
    expect((await page.evaluate(`(${rows})()`)).times).toEqual([1, 1, 1]);
    await touch.down(x, y);
    await touch.up();
    await page.waitForTimeout(300);
    expect(await order(page)).toEqual(NAMES);
    await expect(page.locator(".editor-undo")).toHaveCount(0);
  });
});

test.describe("with a keyboard", () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  const press = async (page, name) => { await button(page, name).focus(); await page.keyboard.press("Enter"); };

  test("the focus stays on what you use; when that's gone it's on what you'd use next", async ({ page }) => {
    await walk(page, "acorn-street-photo-walk");
    await button(page, "Modify").click();
    await expect(page.locator(".editor-stops > li")).toHaveCount(4);
    await press(page, "Move Charles Street down");
    await expect(button(page, "Move Charles Street down")).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(button(page, "Move Charles Street up"), "at the end: the other arrow").toBeFocused();
    await press(page, "Remove Acorn Street");
    await expect(button(page, "Undo")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(button(page, "Undo"), "there's more to take back").toBeFocused();
    for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
    await expect(button(page, "Move Charles Street down"), "all taken back, nothing came back: the first row").toBeFocused();
    await press(page, "Remove Louisburg Square");
    await page.keyboard.press("Enter");
    await expect(button(page, "Remove Louisburg Square"), "it came back").toBeFocused();
    await page.getByRole("button", { name: /^Add a stop/ }).click();
    const idea = page.locator(".editor-add-list button").first();
    await idea.focus();
    await page.keyboard.press("Enter");
    await expect(button(page, "Undo")).toBeFocused();
  });
});

test.describe("with Less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("rows are where they belong at once; one that comes back fades in", async ({ page }) => {
    await editing(page);
    await bring(page.locator(".editor-stop").first());
    const off = await frames(page, rows, () => tap(button(page, "Remove Acorn Street")), 500);
    for (const name of ["Louisburg Square", "Massachusetts State House"]) expect(steps(at(off, name).map(Math.round))).toHaveLength(2);
    expect(off.some(({ cards }) => cards["Acorn Street (leaving)"])).toBe(false);
    const back = await frames(page, rows, () => tap(button(page, "Undo")), 500), card = back.map(({ cards }) => cards["Acorn Street"]).filter(Boolean);
    expect(steps(card.map(({ at }) => Math.round(at)))).toHaveLength(1);
    expect(card[0].seen).toBeLessThan(.5);
    expect(card.at(-1).seen).toBe(1);
  });
});
