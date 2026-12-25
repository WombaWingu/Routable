// Walks from our own list of places, where the walks we made ourselves have nothing near (NEXT_PUBLIC_OPEN_PLACES). The places are made up
// (e2e/places-town.mjs). Which walks come out is tested in lib/more-walks.test.mjs; here it's what a person sees, and what's asked of Google.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./test.mjs";
import { calls, CORNER, serveTown, town } from "./places-town.mjs";

test.describe.configure({ mode: "parallel" });
test.use({ viewport: { width: 390, height: 844 }, geolocation: { latitude: CORNER[0], longitude: CORNER[1] }, permissions: ["geolocation"] });
const button = (page, name) => page.getByRole("button", { name, exact: true }), offers = page => page.locator(".start-here .keep-going-head"), start = page => page.locator(".start-here");
async function nearMe(page) {
  await page.goto("/");
  await button(page, "See the walks").click();
  await button(page, "Near me").click();
  await expect(page.getByRole("heading", { name: "Walks from your location" })).toBeVisible();
}

test("where we have no walk of our own there are three, said to be put together, with what nobody knows; and Google is asked nothing for them", async ({ page }) => {
  await serveTown(page, town(CORNER, "Dorchester"));
  await page.goto("/");
  const before = await calls(page);
  await nearMe(page);
  await expect(offers(page)).toHaveCount(3);
  await expect(start(page)).toContainText("Three walks fit");
  await expect(start(page).getByText("They’re put together from places nearby. We haven’t walked them."), "said once, being true of all three").toHaveCount(1);
  await expect(start(page).locator(".route-why")).toHaveCount(3);
  await expect(start(page).locator(".route-why", { hasText: "We haven’t walked it" }), "and not again on each").toHaveCount(0);
  await expect(start(page)).toContainText(/We don’t know the hours at /);
  await expect(start(page)).not.toContainText(/open when you’d get there/i);
  const { details = 0, nearby = 0 } = await calls(page); // the photos counted are the list's behind it
  expect({ details, nearby }).toEqual({ details: before.details ?? 0, nearby: before.nearby ?? 0 });
  await expect(start(page).locator(".keep-going-stop img"), "their pictures are drawn").toHaveCount(0);
  await expect(page.getByText("Build from here")).toHaveCount(0);
});

test("one of them opens as a walk you can start; its page says the same about its hours, and what sort of place each stop is", async ({ page }) => {
  await serveTown(page, town(CORNER, "Dorchester"));
  await nearMe(page);
  await offers(page).first().click();
  await expect(button(page, "Start walk")).toBeVisible();
  const page_ = page.locator(".plan-detail");
  await expect(page_.locator(".plan-hours")).toHaveText(/^We don’t know the hours at .+, so check before you go$/);
  await expect(page_).toContainText("Put together from places nearby. We haven’t walked it.");
  await expect(page_).not.toContainText("Good now");
  await expect(page_.locator(".plan-stops small").first()).toContainText(/ in Dorchester/);
  await button(page, "Start walk").click();
  await expect(page.getByRole("button", { name: /^(I’m here|I'm here)$/ })).toBeVisible();
});

test("from where you're standing, the map comes to you: you're on it, and what's around is around you, not downtown", async ({ page }) => {
  await serveTown(page, town(CORNER, "Dorchester"));
  await nearMe(page);
  await button(page, "Pick on the map").click();
  await expect(page.locator(".map .gps")).toBeVisible();
  await expect(page.locator(".map .spot").first()).toBeVisible();
  const rows = await page.locator(".places-nearby li small").allInnerTexts();
  expect(rows.length).toBeGreaterThan(2);
  for (const text of rows) expect(Number(/(\d+) min away/.exec(text)[1]), text).toBeLessThan(12);
});

test("a place you search for comes from our own list first, asks Google nothing more, and three walks start there", async ({ page }) => {
  await serveTown(page, town(CORNER, "Dorchester"));
  await page.goto("/");
  await button(page, "See the walks").click();
  await button(page, "Pick a place").click();
  await page.getByPlaceholder("Where are you now?").fill("Paper Lantern");
  const result = page.locator(".place-results").getByRole("button", { name: /Paper Lantern Library/ }).first();
  await expect(result).toContainText("Library in Dorchester");
  const before = await calls(page);
  await result.click();
  await expect(page.getByRole("heading", { name: "Walks from Paper Lantern Library" })).toBeVisible();
  await expect(offers(page)).toHaveCount(3);
  await expect(start(page).locator(".keep-going-stop").filter({ hasText: "Paper Lantern Library" })).toHaveCount(0);
  expect((await calls(page)).details ?? 0, "we know where it is").toBe(before.details ?? 0);
});

test("Google's name stands beside what Google found, and not beside what's ours", async ({ page }) => {
  await serveTown(page, town(CORNER, "Dorchester"));
  await page.goto("/");
  await button(page, "See the walks").click();
  const search = page.locator(".route-filter-bar input[type=search]");
  await search.fill("Pa");
  await expect(page.locator(".place-results li").first()).toBeVisible();
  await expect(page.locator(".google-credit")).toHaveCount(0);
  await search.fill("Pastry");
  await expect(page.locator(".google-credit")).toHaveText(/from Google Maps$/);
});

test("while the list is on its way it says so, and nothing is shown first and swapped after; when it can't be had, it's as it was without it", async ({ page }) => {
  let go;
  await page.route("**/places/boston.json", async route => { await new Promise(done => { go = done; }); await route.fulfill({ json: town(CORNER, "Dorchester") }); });
  await nearMe(page);
  await expect(start(page)).toContainText("Looking…");
  await expect(offers(page)).toHaveCount(0);
  go();
  await expect(offers(page)).toHaveCount(3);
});
test("a list that takes its time doesn't hold back a walk of our own for long, nor one that was there a moment ago", async ({ page }) => {
  let go;
  await page.route("**/places/boston.json", async route => { await new Promise(done => { go = done; }); await route.fulfill({ json: town(CORNER, "Dorchester") }); });
  await page.goto("/");
  await page.evaluate(() => { window.__line = []; new MutationObserver(() => { const panel = document.querySelector(".start-here"); if (!panel) return; const from = panel.querySelector("h3").innerText.replace(/^\d?\s*Walks from /, ""), now = panel.textContent.includes("Looking…") ? `${from}: looking` : panel.querySelector(".keep-going-head") ? `${from}: a walk` : null; if (now && window.__line.at(-1) !== now) window.__line.push(now); }).observe(document, { childList: true, subtree: true, characterData: true }); });
  const pick = async name => { await button(page, "Pick a place").click(); await page.getByPlaceholder("Where are you now?").fill(name); await page.locator(".place-results").getByRole("button", { name }).first().click(); await expect(offers(page)).toHaveCount(1, { timeout: 4000 }); };
  await button(page, "See the walks").click();
  await pick("Jamaica Pond"); // one walk of ours in every season
  await pick("Samuel Adams Boston Brewery");
  await expect.poll(() => page.evaluate(() => window.__line), { message: "at each start it looks, then shows", timeout: 4000 }).toEqual(["Jamaica Pond: looking", "Jamaica Pond: a walk", "Samuel Adams Boston Brewery: looking", "Samuel Adams Boston Brewery: a walk"]);
  go();
  await expect(offers(page).first()).toBeVisible();
});
/** Notes on the page what the panel shows, each time it's something else. */
const watch = page => page.evaluate(() => { window.__line = []; new MutationObserver(() => { const panel = document.querySelector(".start-here"); if (!panel) return; const now = panel.textContent.includes("Looking…") ? "looking" : panel.querySelector(".build-here") ? "none" : panel.querySelector(".keep-going-head") ? "walks" : null; if (now && window.__line.at(-1) !== now) window.__line.push(now); }).observe(document, { childList: true, subtree: true, characterData: true }); });
test("where nobody has a walk it looks once and then says so: never that, then looking, then that again", async ({ page, context }) => {
  await context.setGeolocation({ latitude: 42.4473, longitude: -71.2245 }); // Lexington, past every place of ours
  await page.route("**/places/boston.json", async route => { await new Promise(done => setTimeout(done, 700)); await route.fulfill({ json: town(CORNER, "Dorchester") }); });
  await page.goto("/");
  await button(page, "See the walks").click();
  await page.waitForTimeout(1500); // the code is here by now, and the list has yet to be asked for
  await watch(page);
  await button(page, "Near me").click();
  await expect(start(page).getByRole("status").filter({ hasText: "Looking…" })).toBeVisible();
  await start(page).getByRole("status").evaluate(line => { line.same = true; });
  await expect(page.locator(".build-here").first()).toBeVisible();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__line)).toEqual(["looking", "none"]);
  expect(await start(page).getByRole("status").filter({ hasText: "There’s no ontheway walk near you" }).evaluate(line => line.same), "the line that was looking says it: a new one, put there with its words in it, isn't read out").toBe(true);
});
test("a list that couldn't be had is asked for again at the next start, which looks until it answers: an earlier failure isn't its answer", async ({ page }) => {
  let down = true;
  await page.route("**/places/boston.json", route => down ? route.abort() : route.fulfill({ json: town(CORNER, "Dorchester") }));
  await nearMe(page);
  await expect(page.locator(".build-here").first()).toBeVisible();
  await button(page, "Clear starting point").click();
  down = false;
  await watch(page);
  await button(page, "Near me").click();
  await expect(offers(page)).toHaveCount(3);
  await expect.poll(() => page.evaluate(() => window.__line)).toEqual(["looking", "walks"]);
});
test("no list to be had: what there was without it, and no error", async ({ page }) => {
  await page.route("**/places/boston.json", route => route.abort());
  await nearMe(page);
  await expect(start(page)).not.toContainText("Looking…");
  await expect(offers(page)).toHaveCount(0);
  await expect(start(page).getByRole("alert")).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"]) test(`at 320 px, ${colorScheme}: nothing runs off the side, and no WCAG A or AA violations`, async ({ page }) => {
  await page.emulateMedia({ colorScheme });
  await page.setViewportSize({ width: 320, height: 568 });
  await serveTown(page, town(CORNER, "Dorchester"));
  await nearMe(page);
  await expect(offers(page)).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.waitForFunction(() => !document.getAnimations().some(({ playState, effect }) => playState === "running" && effect.getComputedTiming().endTime !== Infinity));
  expect((await new AxeBuilder({ page }).include(".start-here").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.map(({ id, nodes }) => `${id}: ${nodes[0].target}`)).toEqual([]);
});
