import { test, expect, shotPath } from "./test.mjs";
import { bring, button, finger, found, frames, keyboard, list, oneWay, pin, plan, SECOND, steps, still, tap } from "./frames.mjs";

// Zoomed in on the map, places show as icons; tapping one opens it, and it can start a walk from there.
test("zoomed-in places are tappable and can start a walk", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect(page.locator(".route-card").first()).toBeVisible(); // the walks are in, so the map has framed them
  const map = page.getByRole("region", { name: /Interactive Boston map/ });
  await map.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("+");
  await expect(map.locator(".poi-marker").first()).toBeAttached({ timeout: 10000 });
  // one above the sheet, where a finger can reach it
  const index = await map.locator(".poi-marker").evaluateAll(els => els.findIndex(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return document.elementFromPoint(x + width / 2, y + height / 2)?.closest(".poi-marker") === el;
  }));
  expect(index).toBeGreaterThanOrEqual(0);
  const place = map.locator(".poi-marker").nth(index);
  await page.screenshot({ path: shotPath("2026-12-19-map-places.png") });
  const name = await place.getAttribute("aria-label");
  await place.click();
  const profile = page.getByRole("dialog", { name });
  await expect(profile).toBeVisible();
  await page.screenshot({ path: shotPath("2026-12-19-map-place-open.png") });
  await profile.getByRole("button", { name: "Start here" }).click();
  await expect(profile).toBeHidden();
  await expect(page.getByRole("heading", { name: `Walks from ${name}` })).toBeInViewport();
  await page.waitForTimeout(600); // the sheet's scroll settles
  await page.screenshot({ path: shotPath("2026-12-19-map-place-started.png") });
});

// The place you pick is 1, and what comes begins with it: you can read its name, and nothing slides away under you.
const guest = page => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
const answer = () => { const title = document.querySelector("#start-here-title"); return [title && Math.round(title.getBoundingClientRect().top), Boolean(document.querySelector(".recent-searches"))]; };
for (const [where, options, highest] of [["a phone", {}, 76], ["a wide screen", { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false }, 72]]) test.describe(`on ${where}`, () => {
  test.use(options);
  test("walks from a place you picked: its name with the 1 stays in sight, for the first place and the second", async ({ page }) => {
    await guest(page);
    await list(page);
    for (const [name, ask] of [["Old North Church"], ["Mike's Pastry", SECOND]]) {
      const row = await found(page, name, ask);
      const before = ask ? await page.evaluate(answer) : [null];
      const seen = (await frames(page, answer, () => row.click(), 900)).filter(([top]) => top !== before[0]);
      expect(seen.some(([, recent]) => recent), "recent searches don't flash up over it").toBe(false);
      expect(steps(seen.map(([top]) => top)), `${name}: it takes the results' place at once, and stays`).toHaveLength(1);
      const [[top]] = seen;
      expect(top, name).toBeGreaterThanOrEqual(highest);
      expect(top, "near the top, so there's room for the walks").toBeLessThan(highest + 230);
    }
  });
});

test("recent searches: there while the field is empty and has the focus, and a tap on one still lands", async ({ page }) => {
  await guest(page);
  await list(page);
  await (await found(page, "Old North Church")).click();
  await still(page);
  await button(page, "Pick a place").click();
  const recent = page.locator(".recent-searches");
  await expect(recent).toBeVisible();
  await button(page, "Pick a place").click(); // the field gives up the focus and gets it straight back
  await page.waitForTimeout(400);
  await expect(page.locator("input[type=search]").first()).toBeFocused();
  await expect(recent, "the field has the focus, so they stay").toBeVisible();
  await recent.getByRole("button", { name: "Old North Church", exact: true }).click();
  await expect(page.locator("input[type=search]").first()).toHaveValue("Old North Church");
  await expect(recent).toHaveCount(0);
});

// The keys take half of a phone's screen: on an iPhone 330 px. And Safari doesn't hold the page when something above what you're
// looking at goes, as Chrome does (overflow-anchor).
test.describe("the search on a phone", () => {
  const field = page => page.locator(".route-filter-bar input[type=search]"), top = () => Math.round(document.querySelector(".route-filter-bar").getBoundingClientRect().top);
  test.beforeEach(async ({ page }) => { await guest(page); await list(page); await page.addStyleTag({ content: "* { overflow-anchor: none !important; }" }); });

  for (const [way, open, words, answer] of [
    ["Pick a place", page => tap(button(page, "Pick a place")), "Old North", page => page.locator(".place-results button").first()],
    ["a tap on it", async page => { await bring(field(page)); await tap(field(page)); }, "cannoli", page => page.locator("#more-walks")],
  ]) test(`${way}: it goes to the top, and what it answers is in sight over the keyboard`, async ({ page }) => {
    await open(page);
    await still(page);
    await expect(field(page)).toBeFocused();
    expect(await page.evaluate(top)).toBeLessThan(100);
    await page.keyboard.type(words);
    await expect(answer(page)).toBeVisible();
    await still(page);
    const { y, height } = await answer(page).boundingBox();
    expect(y + height).toBeLessThan(664 - 330);
  });

  test("on an iPhone the browser itself brings it up over the keys, and the app adds nothing to that", async ({ page }) => {
    const keys = await keyboard(page);
    await tap(button(page, "Pick a place"));
    expect(await keys.up()).toBe("lifted");
    await page.waitForTimeout(800); // one of the app's own would be there by now
    expect(Math.abs(await keys.seen() - (664 - 330) / 2)).toBeLessThanOrEqual(1);
  });

  test("on a busy iPhone, whose browser takes that back, the app brings it up", async ({ page }) => {
    const keys = await keyboard(page);
    await tap(button(page, "Pick a place"));
    expect(await keys.up(330, { late: true })).toBe("taken back");
    await expect.poll(async () => Math.abs(await keys.seen() - (664 - 330) / 2)).toBeLessThanOrEqual(1);
  });

  for (const [why, meanwhile] of [
    ["from under a finger that's on the page again", async page => (await finger(page)).down(195, 200)],
    ["once you've left the field", page => field(page).blur()],
  ]) test(`but not ${why}`, async ({ page }) => {
    const keys = await keyboard(page);
    await tap(button(page, "Pick a place"));
    await keys.up(330, { late: true });
    const at = await page.evaluate(() => window.scrollY);
    await meanwhile(page);
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.scrollY)).toBe(at);
  });

  test("the page glides there, up from rest, and back down for a second place", async ({ page }) => {
    const glides = async (name, down) => {
      await still(page);
      await page.evaluate(() => { // the first step there is a jump, and that it's over is sometimes told when the glide is on its way
        const go = window.scrollTo;
        let heard = 0;
        const late = () => {
          if (++heard < 4) return;
          removeEventListener("scroll", late);
          window.__again = 0;
          window.scrollTo = (...to) => { window.__again++; go.apply(window, to); };
          dispatchEvent(new Event("scrollend"));
        };
        addEventListener("scroll", late);
      });
      const way = steps(await frames(page, top, () => tap(button(page, name)), 1000));
      oneWay(way);
      expect(way.at(-1) > way[0], name).toBe(down);
      expect(Math.max(...way.slice(1).map((at, i) => Math.abs(at - way[i]))), `${name}, no cut: ${way}`).toBeLessThan(250);
      expect(await page.evaluate(() => window.__again), `${name}, and it isn't set off a second time on the way`).toBe(0);
      expect(way.at(-1)).toBeGreaterThan(60);
      expect(way.at(-1)).toBeLessThan(100);
    };
    await glides("Pick a place", false);
    await field(page).fill("Old North");
    await page.locator(".place-results button").first().click();
    await glides(SECOND, true);
    await expect(field(page)).toBeFocused();
  });

  test("a finger stops the page on its way there and has it from then on; one that only touches it lets it go on", async ({ page }) => {
    const touch = await finger(page), at = () => page.evaluate(() => Math.round(scrollY)), aside = 5; // beside everything a tap would open
    const caught = async () => {
      await tap(button(page, "Pick a place"));
      await page.waitForFunction(() => scrollY > 300);
      await touch.down(aside, 400);
      await page.waitForTimeout(100);
      const held = await at();
      expect(held).toBeLessThan(900);
      await page.waitForTimeout(800); // past the end of its glide, and past the last moment it's put right
      expect(await at(), "held").toBe(held);
      return held;
    };
    const held = await caught();
    for (const y of [385, 370, 355, 340]) await touch.move(aside, y);
    await expect.poll(at).toBeGreaterThan(held + 30);
    await still(page);
    const pulled = await at();
    await page.waitForTimeout(800);
    expect(await at(), "pulled").toBe(pulled);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), "it snaps again before you let go: that's when Safari settles where it comes to rest").not.toBe("none");
    await touch.up();
    await page.waitForTimeout(800);
    expect(Math.abs(await at() - pulled), "let go").toBeLessThan(30);
    await page.evaluate(() => scrollTo({ top: 212, behavior: "instant" }));
    await still(page);
    await caught();
    await touch.up();
    await still(page);
    expect(await page.evaluate(top)).toBeLessThan(100);
  });

  for (const [name, what, anchor] of [
    ["Pick a place", page => button(page, "Pick a place"), "none"],
    ["the search, in Safari", field, "none"],
    ["the search, in Chrome", field, "auto"], // it holds the page itself as what stands over the field goes; its glide runs on to where that was
  ]) test(`${name}: whoever types at once doesn't stop it, the page glides on from there`, async ({ page }) => {
    await page.addStyleTag({ content: `* { overflow-anchor: ${anchor} !important; }` });
    if (what === field) await bring(field(page));
    const seen = await frames(page, top, async () => {
      const off = page.evaluate(() => new Promise(then => addEventListener("scroll", () => then(), { once: true })));
      await tap(what(page));
      await off;
      await page.keyboard.type("Bos", { delay: 40 });
    }, 1500), way = steps(seen);
    expect(seen.at(-1)).toBeLessThan(100);
    expect(Math.min(...way), `never past the top: ${way}`).toBeGreaterThan(0);
    expect(Math.max(...way.slice(1).map((y, i) => Math.abs(y - way[i]))), `no cut: ${way}`).toBeLessThan(250);
    const off = seen.findIndex(y => y !== seen[0]), stands = seen.findIndex((y, i) => i >= off && y > 100 && seen.slice(i, i + 12).every(other => other === y));
    expect(stands, `no stop on the way: ${seen}`).toBe(-1);
  });

  test("scroll on with a trackpad at once, and nothing takes the page back", async ({ page }) => { // a narrow window on a computer
    await page.evaluate(() => addEventListener("scrollend", event => event.stopImmediatePropagation(), true)); // told only once your fingers are off
    await tap(button(page, "Pick a place"));
    await page.mouse.move(200, 500);
    const seen = await frames(page, () => scrollY, async () => { for (let i = 0; i < 25; i++) { await page.mouse.wheel(0, 20); await page.waitForTimeout(40); } }, 200);
    oneWay(seen);
    expect(seen.at(-1)).toBeGreaterThan(1100);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), "and it snaps again").not.toBe("none");
  });

  test("what begins while a finger holds the page isn't undone as it lifts", async ({ page }) => {
    const touch = await finger(page);
    await tap(page.locator(".sheet-handle"));
    await page.waitForFunction(() => scrollY > 230);
    await touch.down(5, 500);
    await button(page, "Pick a place").focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(top)).toBeLessThan(100);
    await touch.up();
    await page.waitForTimeout(800);
    expect(await page.evaluate(top)).toBeLessThan(100);
  });

  test("a walk you open on the way there stands where it opened", async ({ page }) => {
    await tap(page.locator(".sheet-handle"));
    await page.waitForFunction(() => scrollY > 230);
    await page.locator("[data-walk] [data-walk-title]").first().evaluate(name => name.closest("button").click());
    await expect(button(page, "Start walk")).toBeVisible();
    await still(page);
    const at = await page.evaluate(() => scrollY);
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => scrollY)).toBe(at);
    expect(at, "the map over it").toBeLessThan(330);
  });

  test("a finger that moves the map meanwhile doesn't stop it", async ({ page }) => {
    const touch = await finger(page);
    await tap(button(page, "Pick a place"));
    await touch.down(195, 60);
    for (const y of [90, 120, 150]) await touch.move(195, y);
    await expect.poll(() => page.evaluate(top)).toBeLessThan(100);
    await touch.up();
  });

  test("it stays where it is as you type the first letter, and as you take the last one back", async ({ page }) => {
    await bring(field(page));
    await tap(field(page));
    await still(page);
    const at = await page.evaluate(top);
    for (const key of ["h", "Backspace"]) expect(steps(await frames(page, top, () => page.keyboard.press(key), 500)), `${key}: what stands over it goes or comes, it doesn't`).toEqual([at]);
    await page.keyboard.type("harvard yar"); // hardly anything matches: the page is short
    await still(page);
    expect(await page.evaluate(top)).toBe(at);
    await page.evaluate(() => scrollBy({ top: -90, behavior: "instant" })); // you've gone a little way down
    await still(page);
    const down = await page.evaluate(top);
    expect(down).toBeGreaterThan(at + 40);
    expect(steps(await frames(page, top, () => page.keyboard.press("d"), 700)), "and it leaves you there").toEqual([down]);
    await page.evaluate(by => scrollBy({ top: by, behavior: "instant" }), down - at);
    await still(page);
    expect(steps(await frames(page, top, () => tap(page.getByLabel("Clear search")), 500)), "cleared").toEqual([at]);
    await expect(field(page), "for something else, with the keys still up").toBeFocused();
  });

  test("clearing it leaves the keys down if they were, and with a keyboard you're back in the field", async ({ page }) => {
    await field(page).fill("harvard");
    await still(page);
    await field(page).blur();
    await page.evaluate(() => scrollBy({ top: -90, behavior: "instant" })); // and you've gone a little way down again
    await still(page);
    const at = await page.evaluate(top);
    expect(steps(await frames(page, top, () => tap(page.getByLabel("Clear search")), 700)), "nothing moves for it").toEqual([at]);
    await expect(field(page)).toHaveValue("");
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await field(page).fill("harvard");
    await page.getByLabel("Clear search").focus();
    await page.keyboard.press("Enter");
    await expect(field(page)).toHaveValue("");
    await expect(field(page)).toBeFocused();
  });

  test("with it tapped and the page moved a little, the next tap lands all the same", async ({ page }) => {
    await bring(field(page));
    await tap(field(page));
    await still(page);
    await bring(button(page, "Pick a place"));
    await still(page);
    await tap(button(page, "Pick a place"));
    await expect(field(page)).toHaveAttribute("placeholder", "Where are you now?");
    await expect(field(page)).toBeFocused();
  });
});

// A place of Google's: its name is known at once, where it is only when Google answers. Your choice is there from the first moment.
test.describe("a place Google still has to say the whereabouts of", () => {
  const REVERE = "Mock Paul Revere House", TRINITY = "Mock Trinity Church";
  const mock = (page, scenario) => page.evaluate(name => { globalThis.routableMockScenario = name; }, scenario);
  /** Its row in Google's results, ready to be tapped, with Google in the state the test needs. */
  async function google(page, name, scenario, ask) {
    await found(page, name.replace("Mock ", ""), ask);
    await mock(page, scenario);
    return page.locator(".place-results button", { hasText: name }).first();
  }
  const cards = page => page.locator(".start-here .outing-swap > :not([inert]) ul > li > button"); // not the picture of the old ones, on its way out
  const seen = () => ({ title: document.querySelector("#start-here-title")?.textContent ?? "", top: Math.round(document.querySelector("#start-here-title")?.getBoundingClientRect().top ?? 0),
    second: document.querySelector(".anchor-row")?.textContent ?? "", focus: document.activeElement?.id || document.activeElement?.className, cards: document.querySelectorAll(".start-here .outing-swap > :not([inert]) ul > li > button").length,
    said: Number(getComputedStyle(document.querySelector(".is-looking") ?? document.body).opacity),
    next: document.querySelector(".add-anchor")?.disabled ? "waits" : "ready", dim: Number(getComputedStyle(document.querySelector(".add-anchor") ?? document.body).opacity),
    round: [".add-anchor", ".outing-pickers", ".outing-swap"].map(name => Math.round(document.querySelector(name)?.getBoundingClientRect().top ?? 0)).join() });
  test.beforeEach(async ({ page }) => { await guest(page); await list(page); });

  test("the first: its name and its 1 are there long before the walks are, and don't move when they come", async ({ page }) => {
    const row = await google(page, REVERE, "slow");
    const all = await frames(page, seen, async () => { await row.click(); await page.evaluate(() => { window.__status = document.querySelector(".is-looking"); }); }, 3200), first = all.findIndex(({ title }) => title);
    expect(all[first]).toMatchObject({ title: `1Walks from ${REVERE}`, cards: 0 });
    expect([all[first].next, all[first].dim], "the next place is asked for once this one is found; a quick answer doesn't make the button flicker").toEqual(["waits", 1]);
    expect(all.at(-1).next).toBe("ready");
    expect(all.findIndex(({ cards }) => cards) - first, "the walks come much later").toBeGreaterThan(60);
    expect(steps(all.slice(first).map(({ top }) => top)), "it stays where it is").toHaveLength(1);
    expect(steps(all.slice(first).map(({ round }) => round)), "and so does all that stands over the walks: it's there from the tap").toHaveLength(1);
    expect(all.at(-1)).toMatchObject({ cards: 3, focus: "start-here-title" });
    expect(await page.locator(".start-here [role=status]").first().evaluate(el => el === window.__status), "the same line says it, so a screen reader hears it change").toBe(true);
    await expect(pin(page, 1)).toHaveAccessibleName(`Stop 1: ${REVERE}`);
  });

  test("the second: its row with its 2, too; and it says that it's looking", async ({ page }) => {
    await plan(page, "Old North Church");
    const row = await google(page, TRINITY, "slow", SECOND);
    const all = await frames(page, seen, () => row.click(), 1200), first = all.findIndex(({ second }) => second);
    expect(all[first]).toMatchObject({ title: "1Walks from Old North Church", cards: 0 });
    expect(all[first].second).toContain(`2${TRINITY}`);
    expect(all[first + 3].said, "the word waits a moment: mostly the answer is there before it").toBeLessThan(.1);
    await expect(page.locator(".start-here").getByRole("status").filter({ hasText: "Looking…" })).toBeInViewport();
    const [height, below] = await page.evaluate(() => [".anchor-row", ".outing-swap"].map(name => document.querySelector(name).getBoundingClientRect()[name === ".anchor-row" ? "height" : "top"]));
    await expect(cards(page).first()).toBeVisible();
    await expect(pin(page, 2)).toHaveAccessibleName(`Stop 2: ${TRINITY}`);
    await expect(page.getByRole("heading", { name: "A third stop" })).toBeFocused();
    expect(await page.evaluate(() => [".anchor-row", ".outing-swap"].map(name => document.querySelector(name).getBoundingClientRect()[name === ".anchor-row" ? "height" : "top"])), "nothing you were reading moves").toEqual([height, below]);
  });

  test("you go on meanwhile: a late answer changes nothing you've moved on from", async ({ page }) => {
    const title = page.locator("#start-here-title"), search = page.locator("input[type=search]").first();
    await (await google(page, REVERE, "slow")).click();
    await expect(title).toBeVisible();
    await button(page, "Clear starting point").click(); // taken out again
    await page.waitForTimeout(2800);
    await expect(title).toHaveCount(0);
    await mock(page, null);
    await (await google(page, "Mock Harbor Books", "slow")).click();
    await search.fill("cannoli"); // looking for something else: it steps aside, and what you type stays
    await page.waitForTimeout(2800);
    await expect(search).toHaveValue("cannoli");
    await search.fill("");
    await expect(title).toHaveText("1Walks from Mock Harbor Books");
    await expect(cards(page)).toHaveCount(3);
    await mock(page, null);
    await (await google(page, TRINITY, "slow")).click();
    await expect(title).toHaveText(`1Walks from ${TRINITY}`);
    await page.locator(".route-card").first().click(); // a walk opened: it stays open
    await expect(button(page, "Start walk")).toBeVisible();
    await page.waitForTimeout(2800);
    await expect(button(page, "Start walk")).toBeVisible();
  });

  test("Near me while it's looking: your location comes, whoever answers first", async ({ page }) => {
    await page.evaluate(() => { navigator.geolocation.getCurrentPosition = there => setTimeout(() => there({ coords: { latitude: 42.3641, longitude: -71.0542, accuracy: 10 } }), 3500); });
    await (await google(page, REVERE, "slow")).click();
    await expect(page.locator("#start-here-title")).toBeVisible();
    await button(page, "Near me").click();
    await expect(cards(page), "Google has answered").toHaveCount(3);
    await expect(page.locator("#start-here-title")).toHaveText("Walks from your location", { timeout: 6000 });
  });

  test("Near me while it's looking, and you take the place out again: your location still comes", async ({ page }) => {
    await page.evaluate(() => { navigator.geolocation.getCurrentPosition = there => setTimeout(() => there({ coords: { latitude: 42.3641, longitude: -71.0542, accuracy: 10 } }), 1200); });
    await (await google(page, REVERE, "slow")).click();
    await expect(page.locator("#start-here-title")).toBeVisible();
    await button(page, "Near me").click();
    await button(page, "Clear starting point").click();
    await expect(page.locator("#start-here-title")).toHaveCount(0);
    await expect(page.locator("#start-here-title")).toHaveText("Walks from your location", { timeout: 4000 });
  });

  test("it can't be found: said where you're looking, and you can go on from there", async ({ page }) => {
    await (await google(page, REVERE, "403")).click();
    await expect(page.getByRole("alert").filter({ hasText: `Couldn’t find ${REVERE} on the map. Try another place.` })).toBeInViewport();
    await expect(page.locator("#start-here-title")).toHaveCount(0);
    await expect(button(page, "Pick a place")).toBeInViewport();
    await expect(page.locator("#what-now-title")).toBeFocused();
    await mock(page, null);
    await plan(page, "Old North Church");
    await (await google(page, TRINITY, "403", SECOND)).click();
    await expect(page.locator(".start-here").getByRole("alert")).toHaveText(`Couldn’t find ${TRINITY} on the map. Try another place.`);
    await expect(page.locator(".start-here").getByRole("alert")).toBeInViewport();
    await expect(page.locator(".anchor-row")).toHaveCount(0);
    await expect(page.locator("#start-here-title")).toBeFocused();
    await expect(cards(page), "the walks from the first are back").toHaveCount(3);
  });
});

test("the place you start from, picked again as the second: it says so, where you're looking", async ({ page }) => {
  await guest(page);
  await list(page);
  await plan(page, "Old North Church");
  await (await found(page, "Old North Church", SECOND)).click();
  await expect(page.locator(".start-here").getByRole("alert")).toHaveText("Old North Church is already on your walk.");
  await expect(page.locator(".start-here").getByRole("alert")).toBeInViewport();
});

test("Near me takes its time and you pick a place meanwhile: the place stays", async ({ page }) => {
  await guest(page);
  await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = there => setTimeout(() => there({ coords: { latitude: 42.3641, longitude: -71.0542, accuracy: 10 } }), 5000); });
  await list(page);
  await button(page, "Near me").click();
  await plan(page, "Old North Church");
  await expect(button(page, "Near me"), "your location has come").toBeEnabled({ timeout: 9000 });
  await page.waitForTimeout(300);
  await expect(page.locator("#start-here-title")).toHaveText("1Walks from Old North Church");
});
