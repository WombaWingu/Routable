// The first screen's three walks, picked with the founder's algorithm: a person has to see that they're theirs, why, and
// be able to change them on the spot. The picking itself is tested in lib/for-you.test.mjs.
import AxeBuilder from "@axe-core/playwright";
import { still } from "./frames.mjs";
import { expect, saturdayAt, shotPath, test } from "./test.mjs";

const row = page => page.locator(".right-now"), cards = page => page.locator(".right-now-list > li");
const titles = page => cards(page).locator("strong").allInnerTexts();
const heading = (page, name) => row(page).getByRole("heading", { name, exact: true });
const like = (page, name) => row(page).getByRole("group", { name: "What you like" }).getByRole("button", { name, exact: true });
const calls = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("routable.googleCalls.v2") ?? "null")?.counts ?? {});

async function open(page, profile = null) {
  if (profile) await page.addInitScript(profile => { if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", JSON.stringify(profile)); }, profile);
  await page.goto("/");
  const first = page.getByRole("button", { name: "See the walks" });
  await first.or(page.getByRole("button", { name: "Near me" })).first().waitFor();
  if (await first.isVisible()) await first.click();
  await expect(cards(page)).toHaveCount(3);
}

test("one tap and the three walks are yours: they change in place, say what of yours they have, and cost no Google call", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-19T19:00:00Z")); // on some days one walk is among the three for history and the three for food
  await open(page);
  await expect(heading(page, "What do you like?")).toBeVisible();
  await expect(row(page)).not.toContainText(/picked for you|mostly/i); // nothing is known, so nothing claims to be
  const before = await titles(page);
  await page.waitForTimeout(600); // the first cards' photos
  const asked = await calls(page);
  await like(page, "History").click();
  await expect(heading(page, "Picked for you")).toBeVisible();
  await expect(row(page).getByRole("status")).toHaveText("For history");
  await expect(like(page, "History")).toBeFocused();
  await expect(cards(page).first().locator("small")).toHaveText("Mostly history");
  const history = await titles(page);
  expect(history).not.toEqual(before);
  await expect(cards(page).first().locator("strong")).toBeInViewport(); // brought up from under the tabs
  await still(page); // a button that's still moving, Playwright scrolls to the screen's edge itself
  await like(page, "History").click();
  await like(page, "Food").click();
  await expect(row(page).getByRole("status")).toHaveText("For food");
  await expect(cards(page)).toHaveCount(3); // the old three have faded out
  for (const card of await cards(page).all()) await expect(card.locator("small")).toHaveText(/food/i);
  expect((await titles(page)).filter(title => history.includes(title))).toEqual([]);
  await like(page, "Nature").click();
  await expect(row(page).getByRole("status")).toHaveText("For food and nature");
  await page.waitForTimeout(600);
  expect(await calls(page)).toEqual(asked); // choosing is free
  await page.reload(); // kept, with no Save, wherever this build keeps it
  await expect(row(page).getByRole("status")).toHaveText("For food and nature");
});

test("Done puts the choices away and the whole list in your order; the next visit opens on your walks", async ({ page }) => {
  await open(page);
  const list = page.locator(".route-cards > li [data-walk-title]"), usual = await list.allInnerTexts();
  await like(page, "Nature").click();
  await expect(heading(page, "Picked for you")).toBeVisible();
  await expect(page.locator("#more-walks")).toContainText("what you like first");
  await row(page).getByRole("button", { name: "Done" }).click();
  await expect(like(page, "Nature")).toHaveCount(0);
  const yours = await list.allInnerTexts(), picks = await titles(page);
  expect(yours).not.toEqual(usual);
  expect([...yours].sort()).toEqual([...usual].sort());
  await page.reload();
  await expect(heading(page, "Picked for you")).toBeVisible();
  expect(await titles(page)).toEqual(picks);
  await expect(like(page, "Nature")).toHaveCount(0);
  await row(page).getByRole("button", { name: "Change what you like" }).click();
  await expect(like(page, "Nature")).toHaveAttribute("aria-pressed", "true");
  await like(page, "Nature").click(); // taken back: it's a stranger's screen again
  await expect(heading(page, "What do you like?")).toBeVisible();
});

test("a heart is enough: it says which walk it learned from, Settings can forget it, and your own pick beats it", async ({ page }) => {
  await open(page, { favorites: ["freedom-trail-lite"] });
  await expect(heading(page, "Picked for you")).toBeVisible();
  await expect(row(page).getByRole("status")).toHaveText("Because you hearted Freedom Trail Lite");
  await expect(cards(page).first().locator("small")).toHaveText(/history/i);
  await expect(page.locator("#more-walks")).not.toContainText("what you like first"); // a heart never reshuffles the list
  await row(page).getByRole("button", { name: "Change what you like" }).click();
  await expect(like(page, "History")).toHaveAttribute("aria-pressed", "false"); // learned, not said
  await like(page, "Food").click();
  await expect(row(page).getByRole("status")).toHaveText("For food");
  await like(page, "Food").click();
  await expect(row(page).getByRole("status")).toHaveText("Because you hearted Freedom Trail Lite");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^What ontheway has learned/ }).click();
  const learned = page.getByRole("dialog", { name: "What ontheway has learned" });
  await expect(learned.locator("li").first()).toContainText("Because you hearted Freedom Trail Lite");
  while (await learned.getByRole("button", { name: "Forget this" }).count()) await learned.getByRole("button", { name: "Forget this" }).first().click();
  await expect(learned).toContainText("Nothing yet.");
  await learned.getByRole("button", { name: "Close What ontheway has learned" }).click();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(heading(page, "What do you like?")).toBeVisible();
});

test("two hearts for two different things: both walks are named, each beside what it taught", async ({ page }) => {
  await open(page, { favorites: ["freedom-trail-lite", "cannoli-showdown"] });
  await expect(row(page).getByRole("status")).toHaveText(/^Because you hearted (Freedom Trail Lite and Cannoli Showdown|Cannoli Showdown and Freedom Trail Lite)$/);
  for (const title of await titles(page)) expect(["Freedom Trail Lite", "Cannoli Showdown"]).not.toContain(title); // you know those
});

test("moving on ends choosing: by opening a walk, by naming a start, and scrolling down lets the list have its photos", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 42.3641, longitude: -71.0542 });
  await open(page);
  await like(page, "History").click();
  await expect(row(page).getByRole("button", { name: "Done" })).toBeVisible();
  await page.waitForTimeout(600);
  const asked = await calls(page);
  await page.locator(".route-cards > li").nth(8).scrollIntoViewIfNeeded();
  await expect.poll(async () => (await calls(page)).photos).toBeGreaterThan(asked.photos ?? 0);
  await expect(row(page).getByRole("button", { name: "Done" })).toHaveCount(1); // the choices don't fold up over your head
  await cards(page).first().locator("button").first().click();
  await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
  await page.getByRole("button", { name: "All walks" }).click();
  await expect(heading(page, "Picked for you")).toBeVisible();
  await expect(like(page, "History")).toHaveCount(0);
  await row(page).getByRole("button", { name: "Change what you like" }).click();
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page.locator(".start-here ul:not(.editor-add-list) > li > button")).toHaveCount(3);
  await page.getByRole("button", { name: "Clear starting point" }).press("Enter");
  await expect(page.locator("#what-now-title")).toBeFocused(); // not lost with the button
  await expect(heading(page, "Picked for you")).toBeVisible();
  await expect(like(page, "History")).toHaveCount(0);
});

test("late in the evening it still has three walks, for tomorrow, and says so", async ({ page }) => {
  await page.addInitScript(now => { const Pinned = Date; globalThis.Date = new Proxy(Pinned, { construct: (Real, given) => new Real(...given.length ? given : [now]), get: (Real, key) => key === "now" ? () => now : Real[key] }); }, saturdayAt(22).getTime());
  await open(page, { preferences: { likes: ["history"] } });
  for (const card of await cards(page).all()) await expect(card).toContainText(/tomorrow/);
});

test("Not for me: another of yours takes its place, for good", async ({ page }) => {
  await open(page, { preferences: { likes: ["food"] } });
  const [gone] = await titles(page);
  await cards(page).first().getByRole("button", { name: /^Not for me/ }).press("Enter");
  await expect(heading(page, "Picked for you")).toBeFocused(); // the button went with its card
  await expect(cards(page).locator("strong").filter({ hasText: gone })).toHaveCount(0);
  await expect(cards(page)).toHaveCount(3);
  await page.reload();
  await expect(cards(page)).toHaveCount(3);
  expect(await titles(page)).not.toContain(gone);
});

test("what you like follows you: Near me says which of your walks it learned from", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 42.3641, longitude: -71.0542 });
  await open(page, { favorites: ["freedom-trail-lite"] });
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page.locator(".start-here ul:not(.editor-add-list) > li > button")).toHaveCount(3);
  await expect(page.locator(".start-here ul:not(.editor-add-list) > li").filter({ hasText: "history, like Freedom Trail Lite" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^What you like/ })).toContainText("Because you hearted Freedom Trail Lite");
});

for (const colorScheme of ["light", "dark"]) for (const width of [320, 390]) {
  if (colorScheme === "light") test(`at ${width} px the row of interests shows there's more past the edge, and the last one can be read`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    const chips = row(page).getByRole("group", { name: "What you like" });
    const cut = () => chips.evaluate(el => { const edge = el.getBoundingClientRect().right, fade = 40; return [...el.children].filter(chip => { const box = chip.getBoundingClientRect(); return box.left < edge - 8 && box.right > edge - fade + 1; }).length; });
    expect(await cut()).toBeGreaterThan(0); // one of them fades out: there's more
    await chips.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    expect(await cut()).toBe(0);
  });
  test(`the three walks at ${width} px, ${colorScheme}: no WCAG A/AA violations, nothing cut off, targets a finger can hit`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await open(page);
    const check = async () => {
      await page.waitForTimeout(400);
      const { violations } = await new AxeBuilder({ page }).include(".right-now").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const bad = await row(page).evaluate(el => [...el.querySelectorAll("button")].filter(e => e.offsetParent && (Math.round(e.getBoundingClientRect().height) < 44 || e.scrollWidth > e.clientWidth + 1)).map(e => e.textContent));
      expect(bad).toEqual([]);
    };
    await check();
    await like(page, "History").click();
    await expect(heading(page, "Picked for you")).toBeVisible();
    await check();
    await page.screenshot({ path: shotPath(`2026-12-22-for-you-${width}-${colorScheme}.png`) });
  });
}
