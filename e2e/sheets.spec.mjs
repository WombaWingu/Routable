import { test, expect } from "./test.mjs";
import { bring, button, finger, frames, keyboard, list, oneWay, slowly, steps, still, tab, tap, walk } from "./frames.mjs";

// The approved motion language (docs/research/2026-12-21-motion/specifications.md, M19): what rose from the bottom goes
// back down, whichever way it's closed. Share, Invite and Join are in answer.social.spec.mjs, with people in them.
test.describe.configure({ mode: "parallel" });
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")));

const sheet = page => page.locator(".share-sheet");
const top = () => { const sheet = document.querySelector(".share-sheet"); return sheet ? Math.round(sheet.getBoundingClientRect().top) : "gone"; };
async function open(page, name) {
  await walk(page);
  return rise(page, name);
}
async function rise(page, name = "Add to a list") {
  const opener = button(page, name);
  await bring(opener);
  await tap(opener);
  await expect(sheet(page)).toBeVisible();
  await expect.poll(() => sheet(page).evaluate(el => el.getAnimations().length)).toBe(0); // up, and at rest
  return opener;
}
const beside = page => page.touchscreen.tap(195, 30);
const WAYS = { "its X": page => tap(sheet(page).locator(".sheet-close")), "a tap beside it": beside, Escape: page => page.keyboard.press("Escape"),
  "the browser's Back": page => page.goBack(), "its own button": page => tap(sheet(page).getByRole("button", { name: "Done" })) };
for (const [how, close] of Object.entries(WAYS)) test(`closed with ${how}, a sheet goes down the way it came, and the walk under it is as it was`, async ({ page }) => {
  const opener = await open(page), y = await page.evaluate(() => scrollY), height = await page.evaluate(() => innerHeight);
  const way = steps(await frames(page, top, () => close(page), 700));
  expect(way.at(-1)).toBe("gone");
  expect(way.length, `on its way for a while: ${way.join(" ")}`).toBeGreaterThan(5);
  oneWay(way.slice(0, -1));
  expect(way.at(-2)).toBeGreaterThan(height - 60);
  await expect(button(page, "Start walk")).toBeVisible();
  await expect(opener).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(y);
});
test("finishing what a sheet is for sends it back down too", async ({ page }) => {
  await open(page, "Pick a day");
  const way = steps(await frames(page, top, () => tap(sheet(page).getByRole("button", { name: "Save the day" })), 700));
  expect(way.at(-1)).toBe("gone");
  expect(way.length, way.join(" ")).toBeGreaterThan(5);
  await expect(page.getByRole("button", { name: /^Planned for / })).toBeVisible();
});
test("on its way out it's out of the way: the focus is back, and the page takes the next tap", async ({ page }) => {
  const opener = await open(page);
  await slowly(page);
  await tap(sheet(page).locator(".sheet-close"));
  await expect(opener).toBeFocused();
  await expect(sheet(page)).toBeVisible(); // still leaving, at a tenth of its speed
  await tap(page.locator(".back-link").first());
  await expect(page.locator(".route-card").first()).toBeVisible();
});
test("Back twice, quickly, leaves the sheet and then the walk", async ({ page }) => {
  await open(page);
  await page.evaluate(() => { history.back(); setTimeout(() => history.back(), 80); });
  await expect(page.locator(".route-card").first()).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
});
test("closed while it's still coming up, it turns round where it is", async ({ page }) => {
  await walk(page);
  const opener = button(page, "Add to a list");
  await bring(opener);
  await slowly(page);
  const way = steps((await frames(page, top, async () => { await tap(opener); await page.waitForTimeout(700); await page.keyboard.press("Escape"); }, 2400)).filter(at => at !== "gone"));
  const highest = Math.min(...way), turn = way.indexOf(highest), rest = await page.evaluate(() => innerHeight);
  expect(turn, way.join(" ")).toBeGreaterThan(3);
  expect(way.length - turn, way.join(" ")).toBeGreaterThan(3);
  oneWay(way.slice(0, turn + 1));
  oneWay(way.slice(turn));
  expect(rest - highest, "it never got all the way up").toBeGreaterThan(20);
  await expect(sheet(page)).toHaveCount(0);
});
test("Escape at a question on a page takes the question away, not the page; the next one the page", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("routable-profile", JSON.stringify({ favorites: ["acorn-street-photo-walk"] }))); // something to delete
  await list(page);
  await tap(tab(page, "Settings"));
  const settings = page.locator(".settings-page"), asks = settings.getByRole("button", { name: "Delete my walk history" }), question = settings.locator(".confirm-step");
  await asks.focus();
  await page.keyboard.press("Enter");
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(asks).toBeFocused();
  await expect(settings).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
});
test("Back closes Add your event, and nothing with it", async ({ page }) => {
  await list(page);
  await page.getByLabel("Day", { exact: true }).selectOption({ index: 1 });
  const add = button(page, "Add your event");
  await bring(add);
  await tap(add);
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(add).toBeFocused();
});
for (const height of [664, 568]) test(`the tabs are under a sheet that came up from the list, at ${height}: your event is added with a tap on its button`, async ({ page }) => {
  if (height === 568) await page.setViewportSize({ width: 320, height });
  await list(page);
  await page.getByLabel("Day", { exact: true }).selectOption({ index: 1 });
  await rise(page, "Add your event");
  await sheet(page).getByLabel("Name").fill("Comedy night");
  await sheet(page).getByLabel("Where").fill("Old North");
  await tap(sheet(page).getByRole("button", { name: /Old North Church/ }).first());
  await tap(button(sheet(page), "Add event"));
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator(".event-card", { hasText: "Comedy night" })).toBeVisible();
});
test("opened with a finger, a sheet is there to be seen before a keyboard is: its field waits for a tap. Opened with the keys, you can type at once", async ({ page }) => {
  const opener = await open(page), name = sheet(page).getByLabel("New list");
  await expect(sheet(page).locator("h2")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await expect(opener).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(name).toBeFocused();
});
test.describe("an iPhone's keyboard", () => {
  const at = page => page.evaluate(() => scrollY), high = page => page.evaluate(() => document.documentElement.scrollHeight), name = page => sheet(page).getByLabel("New list");
  test("lifts what you type in, and the walk under the sheet stays where it was", async ({ page }) => {
    await walk(page);
    await bring(button(page, "Add to a list"));
    const keys = await keyboard(page), was = await at(page), under = await keys.under();
    expect(under).toBeGreaterThan(100);
    await rise(page);
    for (const off of [41, 1]) { // the first time the app can only guess how high it is
      await tap(name(page));
      expect(await keys.up()).toBe("lifted");
      expect(await keys.under(), "under the sheet's foot there's bare ground, a pixel to spare: Safari rests between two").toBeLessThan(0);
      expect(await keys.down(), "also while the keys go down").toBeLessThan(0);
      expect(Math.abs(await at(page) - was), "and the walk is still").toBeLessThanOrEqual(off);
      await expect.poll(keys.under).toBe(under);
      expect(await at(page)).toBe(was);
    }
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), "and it snaps again").not.toBe("none");
  });
  test("a field that stands high enough stays where it is, and so do the walks behind, whoever gives it the focus", async ({ page }) => {
    await list(page);
    await bring(page.locator(".route-card").nth(8));
    const keys = await keyboard(page), was = await at(page), yours = page.getByLabel("Your name");
    await tap(tab(page, "Me"));
    const app = () => tap(button(page, "Edit profile")), you = () => tap(yours), again = async () => { await tap(button(page, "Cancel")); await app(); };
    for (const [who, focus, high] of [["the app", app, 330], ["a finger", you, 330], ["a finger, lower keys", you, 280], ["the app, lower ones still", again, 230]]) {
      await focus();
      await expect(yours).toBeFocused();
      expect(await keys.up(high)).toBe("lifted");
      if (high === 330) expect(await at(page), `${who}: Safari would scroll them to bring it down to the middle`).toBe(was);
      else expect(await at(page), `${who}: it's measured by the last ones, and half the difference is scrolled`).toBe(was - 25);
      await you(); // once more, to put the cursor elsewhere: nothing is lifted by that
      await keys.down();
      await expect.poll(() => at(page), "and put back").toBe(was);
    }
  });
  test("still up as you go back twice, it doesn't keep the list from where you left it", async ({ page }) => {
    await list(page);
    const chosen = page.locator(".route-card").nth(8), keys = await keyboard(page);
    await bring(chosen);
    const left = await at(page);
    await tap(chosen);
    await expect(button(page, "Start walk")).toBeVisible();
    await still(page);
    await rise(page);
    expect(await at(page)).toBeLessThan(left - 100);
    await tap(name(page));
    await keys.up();
    await page.goBack();
    await page.goBack();
    await expect(chosen).toBeInViewport();
    await keys.down();
    await still(page);
    expect(Math.abs(await at(page) - left)).toBeLessThan(3);
  });
  test("gone without a word, it leaves no page behind that can't be scrolled", async ({ page }) => {
    await open(page);
    const keys = await keyboard(page), under = await keys.under();
    await tap(name(page));
    await page.waitForTimeout(500);
    await name(page).evaluate(field => {
      addEventListener("focusout", event => event.stopImmediatePropagation(), { capture: true, once: true }); // Safari tells nobody that the focus has gone
      field.remove();
    });
    expect(await keys.under()).toBeLessThan(1);
    await page.touchscreen.tap(195, 30);
    expect(await keys.under()).toBe(under);
  });
  test("a finger on a field and no keyboard: the walk behind is soon as long as it was", async ({ page }) => {
    await open(page);
    const keys = await keyboard(page), under = await keys.under(), touch = await finger(page), { x, y } = await name(page).boundingBox();
    await touch.down(x + 90, y + 20);
    expect(await keys.under()).toBeLessThan(0);
    for (const up of [10, 40, 70]) await touch.move(x + 90, y + 20 - up); // it goes on to scroll
    await touch.up();
    await expect.poll(keys.under).toBe(under);
    await tap(name(page)); // they have one on a cable, and type for a while
    await page.waitForTimeout(500);
    expect(await keys.under()).toBeLessThan(0);
    await page.keyboard.press("Tab");
    await expect.poll(keys.under).toBe(under);
    await name(page).click(); // and a mouse
    await expect(name(page)).toBeFocused();
    expect(await keys.under()).toBe(under);
  });
  test("when the browser names its place a little short, the walk isn't put right as you tap: Safari would take its lift back", async ({ page }) => {
    const really = () => page.evaluate(() => document.scrollingElement.scrollTop);
    await open(page);
    const keys = await keyboard(page), was = await really();
    expect(was).toBeGreaterThan(1);
    await tap(name(page));
    await keys.up();
    await keys.down();
    await expect.poll(really).toBe(was);
    await page.evaluate(() => Object.defineProperty(window, "scrollY", { get: () => document.scrollingElement.scrollTop - 1 })); // Safari: up to half a pixel. This browser knows no halves
    await tap(name(page));
    await expect(name(page)).toBeFocused();
    expect(await really()).toBe(was);
  });
  for (const what of ["a field", "its label"]) test(`a finger on ${what}: the walk behind is as long as it's going to be before the field has the focus. Changed later, Safari takes its lift back`, async ({ page }) => {
    await list(page);
    await page.getByLabel("Day", { exact: true }).selectOption({ index: 1 });
    await rise(page, "Add your event");
    const keys = await keyboard(page), was = await high(page);
    await page.evaluate(() => addEventListener("focusin", () => { window.__high = document.documentElement.scrollHeight; }, { once: true, capture: true })); // before anyone else hears of it
    const seen = await frames(page, () => document.documentElement.scrollHeight, async () => {
      for (let twice = 0; twice < 2; twice++) await tap(sheet(page).locator(what === "a field" ? "input" : "label").first()); // a double tap picks a word
      expect(await keys.up()).toBe("lifted");
    }, 900);
    const then = await page.evaluate(() => window.__high);
    expect(then, "nothing of the list shows under the sheet's foot").toBeLessThan(was - 1000);
    expect(steps(seen).at(-1)).toBe(then);
    expect(await high(page), "and it stays so while you type").toBe(then);
    await keys.down();
    await expect.poll(() => high(page)).toBe(was);
  });
  test("a walk that stands at its very end is left alone: changed there, it takes its place anew, and Safari its lift back", async ({ page }) => {
    await open(page);
    const keys = await keyboard(page);
    await page.evaluate(() => { document.documentElement.style.scrollSnapType = "none"; scrollTo({ top: 1e5, behavior: "instant" }); });
    const was = await high(page);
    expect(await keys.under()).toBe(0);
    await tap(name(page));
    await expect(name(page)).toBeFocused();
    expect(await high(page)).toBe(was);
  });
  test("a field too low to be lifted over it says it stands higher, for that one measurement, and nobody sees it move", async ({ page }) => {
    await open(page);
    const keys = await keyboard(page), tall = await page.evaluate(() => innerHeight), middle = () => { const { top, bottom } = document.querySelector(".share-sheet input").getBoundingClientRect(); return (top + bottom) / 2; };
    const stands = await page.evaluate(middle);
    /** Where the field says its middle is once the finger has been heard: that's when Safari asks. */
    const said = async () => {
      expect(steps(await frames(page, middle, () => tap(name(page)), 300)), "and it's seen where it stands").toEqual([stands]);
      return keys.asked();
    };
    expect(stands).toBeGreaterThan(tall - (tall - 330) / 2 + 20);
    expect(Math.abs(await said() - (tall - (tall - 330) / 2)), "the first one is taken to be as high as on nearly every iPhone").toBeLessThan(1);
    await keys.up(230);
    expect(await said(), "with the keys up it's where it is").toBe(stands);
    await keys.down();
    expect(Math.abs(await said() - (tall - (tall - 230) / 2)), "from then on it's known what it leaves").toBeLessThan(1);
    await name(page).blur();
    await name(page).evaluate(field => field.focus());
    expect(Math.abs(await said() - (tall - (tall - 230) / 2)), "and it's the same for one that had the focus before you tap it").toBeLessThan(1);
    await page.evaluate(() => { CSS.supports = () => false; });
    expect(await said(), "any other browser hears where it is").toBe(stands);
    const was = await at(page);
    await page.evaluate(() => {
      for (const [what, is] of Object.entries({ height: innerHeight - 330, offsetTop: 330 })) Object.defineProperty(visualViewport, what, { configurable: true, get: () => is });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await page.waitForTimeout(800);
    expect(await at(page), "and shows it by itself. It goes on telling places by the page: out of sight by its word, it isn't").toBe(was);
  });
  test.describe("with the phone on its side", () => {
    test.use({ viewport: { width: 844, height: 390 } });
    test("nobody knows yet how low the first one is: the walk behind stays as long as it was", async ({ page }) => {
      await open(page);
      const was = await high(page);
      await keyboard(page);
      await tap(name(page));
      await expect(name(page)).toBeFocused();
      expect(await high(page)).toBe(was);
    });
  });
});
test.describe("with Less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("a sheet only fades, both ways", async ({ page }) => {
    await walk(page);
    const opener = button(page, "Add to a list");
    await bring(opener);
    const seen = () => { const sheet = document.querySelector(".share-sheet"); if (!sheet) return "gone"; const now = getComputedStyle(sheet); return `${now.transform} ${Number(now.opacity) < 1 ? "faint" : "whole"}`; };
    expect(steps(await frames(page, seen, () => tap(opener), 500))).toEqual(["gone", "none faint", "none whole"]);
    expect(steps(await frames(page, seen, () => page.keyboard.press("Escape"), 500))).toEqual(["none whole", "none faint", "gone"]);
  });
});
test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test("a sheet comes and goes in the middle, from almost its size", async ({ page }) => {
    await walk(page);
    const seen = () => { const sheet = document.querySelector(".share-sheet"); if (!sheet) return "gone"; const now = getComputedStyle(sheet), size = new DOMMatrix(now.transform); return size.f ? "travels" : size.a < 1 && Number(now.opacity) < 1 ? "between" : "there"; };
    const opener = button(page, "Add to a list");
    await opener.scrollIntoViewIfNeeded();
    expect(steps(await frames(page, seen, () => opener.click(), 600))).toEqual(["gone", "between", "there"]);
    expect(steps(await frames(page, seen, () => page.keyboard.press("Escape"), 600))).toEqual(["there", "between", "gone"]);
  });
});
