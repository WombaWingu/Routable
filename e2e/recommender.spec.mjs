// The recommender's surfaces after Near me or Pick a place (the first screen's are in e2e/for-you.spec.mjs): walks from
// here or from a place, today's choices beside them, what you like, and the honest ways out when nothing fits. The maths is
// tested in lib/itinerary.test.mjs and lib/itinerary-data.test.mjs; here it's what a person sees and what is kept.
import AxeBuilder from "@axe-core/playwright";
import { CITY, expect, shotPath, test } from "./test.mjs";

test.use({ geolocation: { latitude: 42.3641, longitude: -71.0542 }, permissions: ["geolocation"] }); // the North End

const cards = page => page.locator(".start-here ul:not(.editor-add-list) > li > button");
const titles = page => cards(page).locator(".keep-going-head strong").allInnerTexts();
const chip = (page, name) => page.getByRole("combobox", { name });
const TIME = "Time, start to finish", COST = "Cost for each person, roughly", MOOD = "In the mood for";
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile") ?? "{}").preferences ?? null);
const calls = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("routable.googleCalls.v2") ?? "null")?.counts ?? {});

async function open(page) {
  await page.goto("/");
  const first = page.getByRole("button", { name: "See the walks" });
  await first.or(page.getByRole("button", { name: "Near me" })).first().waitFor();
  if (await first.isVisible()) await first.click(); // a first visit starts on the welcome
}
async function nearMe(page) {
  await open(page);
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(cards(page)).toHaveCount(3);
}
async function pick(page, name, search = "Where are you now?") {
  await page.getByPlaceholder(search).fill(name);
  await page.locator(".place-results").getByRole("button", { name }).first().click();
}
async function from(page, name) {
  await open(page);
  await page.getByRole("button", { name: "Pick a place" }).click();
  await pick(page, name);
  await expect(page.getByRole("heading", { name: `Walks from ${name}`, exact: true })).toBeVisible();
}

test("nothing asked first: three walks at once, each saying how long, how far and why, and one opens", async ({ page }) => {
  await nearMe(page);
  await expect(page.locator(".start-here")).toContainText("Three walks fit");
  for (const card of await cards(page).all()) await expect(card).toContainText(/About .+ · first stop \d+ min away/);
  expect(new Set(await titles(page)).size).toBe(3);
  await expect(chip(page, TIME)).toHaveValue("");
  await expect(chip(page, TIME).locator("option").first()).toHaveText("About 2 hours"); // what holds, not "any"
  expect(await kept(page)).toBeNull();
  const last = (await titles(page))[0].replace("To ", "");
  await cards(page).first().click();
  await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
  await expect(page.locator(".plan-stops")).toContainText(last);
});

test("today's choices change these walks and nothing else: not what you like, and not the next visit", async ({ page }) => {
  await nearMe(page);
  const before = await titles(page), asked = await calls(page);
  await chip(page, MOOD).focus();
  await chip(page, MOOD).selectOption({ label: "History" });
  await expect(cards(page).first()).toContainText("history, as you asked");
  expect(await titles(page)).not.toEqual(before);
  await expect(chip(page, MOOD)).toBeFocused(); // the list changed under it; the focus didn't
  await chip(page, COST).selectOption({ label: "Free" });
  await expect(page.locator(".outing-note")).toContainText("rough figures");
  await chip(page, TIME).selectOption({ label: "3 hours" });
  await expect(cards(page)).toHaveCount(3);
  expect(await calls(page)).toEqual(asked); // choosing costs nothing
  expect(await kept(page)).toBeNull();
  await page.reload();
  await nearMe(page);
  await expect(chip(page, MOOD)).toHaveValue("");
  expect(await titles(page)).toEqual(before);
});

test("what you like: optional, changes the walks, is remembered, and can be cleared where it was set", async ({ page }) => {
  await nearMe(page);
  const before = await titles(page);
  const row = page.getByRole("button", { name: /^What you like/ });
  await expect(row).toContainText("Nothing picked, so these are a mix");
  await row.click();
  const sheet = page.getByRole("dialog", { name: "What you like" });
  await expect(sheet).toContainText("What you don’t pick still turns up");
  await expect(sheet.getByRole("button", { name: "Clear all" })).toBeDisabled();
  await sheet.getByRole("button", { name: "History", exact: true }).click();
  await sheet.getByRole("group", { name: "Walking" }).getByRole("button", { name: "Short" }).click();
  await sheet.getByRole("button", { name: "Close What you like" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(row).toBeFocused();
  await expect(row).toContainText("History · short walks");
  await expect(cards(page).first()).toContainText("history, which you like");
  expect(await titles(page)).not.toEqual(before);
  await page.reload();
  await nearMe(page);
  await expect(row).toContainText("History · short walks");
  // the same page from Settings, and clearing it brings the mix back
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^What you like/ }).last().click();
  await sheet.getByRole("button", { name: "Clear all" }).click();
  await expect(sheet.getByRole("button", { name: "History", exact: true })).toHaveAttribute("aria-pressed", "false");
  await sheet.getByRole("button", { name: "Close What you like" }).click();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(row).toContainText("Nothing picked");
  expect(await titles(page)).toEqual(before);
});

test("a place you pick is 1 from that moment, on the map and in the list; a second is 2; the walk opens in your order", async ({ page }) => {
  await from(page, "Old North Church");
  const pins = page.locator(".map-panel").getByRole("button", { name: /^Stop \d: / });
  await expect(pins).toHaveCount(1);
  await expect(pins).toHaveAttribute("aria-label", "Stop 1: Old North Church");
  await expect(page.locator("#start-here-title .anchor-badge")).toHaveText("1");
  await expect(cards(page).first()).toContainText("next stop");
  await page.getByRole("button", { name: "Add a place you already know" }).click();
  await pick(page, "Faneuil Hall", /Where are you going/);
  await expect(pins).toHaveCount(2);
  await expect(page.locator(".anchor-row")).toContainText(/2\s*Faneuil Hall/);
  const third = await cards(page).first().locator("strong").first().innerText();
  await cards(page).first().click();
  await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
  const text = await page.locator(".plan-stops").innerText();
  const at = ["Old North Church", "Faneuil Hall", third].map(name => text.indexOf(name));
  expect(at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1])), String(at)).toBe(true);
  await expect(pins).toHaveCount(3); // the walk's own pins now, with the same numbers
  expect(await pins.evaluateAll(all => all.map(pin => pin.getAttribute("aria-label")))).toEqual([`Stop 1: Old North Church`, `Stop 2: Faneuil Hall`, `Stop 3: ${third}`]);
});

test("picking a place asks Google only for what you typed: the map framing it searches for nothing around it", async ({ page }) => {
  await open(page);
  await page.waitForTimeout(1500);
  const before = await calls(page);
  await page.getByRole("button", { name: "Pick a place" }).click();
  await pick(page, "Old North Church");
  await expect(page.locator(".map-panel").getByRole("button", { name: "Stop 1: Old North Church" })).toHaveCount(1);
  await page.waitForTimeout(1800); // longer than the map waits before it searches (SETTLE_MS)
  const after = await calls(page);
  expect(after.nearby ?? 0, "nearby searches are $0.032 each").toBe(before.nearby ?? 0);
  expect(after.details ?? 0).toBe(before.details ?? 0);
});

test("nothing fits: it says what's in the way and one button makes room", async ({ page }) => {
  test.skip(CITY, "our own list has walks that fit in an hour there, which is what it's for: e2e/more-walks.city.spec.mjs");
  await from(page, "Boston Public Market");
  const top = () => chip(page, TIME).evaluate(el => Math.round(el.getBoundingClientRect().top)), before = await top();
  await chip(page, TIME).selectOption({ label: "1 hour" });
  await expect(page.locator(".outing-none")).toContainText("Nothing open near Boston Public Market fits in that time.");
  expect(await top(), "what you've just answered stays where it is").toBe(before);
  await page.getByRole("button", { name: "Make it 2 hours" }).click();
  await expect(chip(page, TIME)).toHaveValue("120");
  await expect(cards(page).first()).toBeVisible();
  await chip(page, TIME).selectOption({ label: "1 hour" });
  await chip(page, COST).selectOption({ label: "Free" });
  await page.getByRole("button", { name: "Use the usual limits" }).click();
  await expect(chip(page, TIME)).toHaveValue("");
  await expect(cards(page).first()).toBeVisible();
});

test("from where you stand, a second place that leaves no room for a third: the way on it names is one you have", async ({ page }) => {
  await nearMe(page);
  await chip(page, TIME).selectOption({ label: "1 hour" });
  await page.getByRole("button", { name: "Add a place you already know" }).click();
  await pick(page, "Boston Public Library", /Where are you going/);
  await expect(page.locator(".start-here")).toContainText("Nothing open fits within 15 minutes of Boston Public Library. Remove it and try another place.");
  await expect(page.getByRole("button", { name: "Start with 2 stops" })).toHaveCount(0); // where you stand is no stop
  await page.getByRole("button", { name: "Remove Boston Public Library" }).click();
  await expect(page.getByRole("button", { name: "Add a place you already know" })).toBeVisible();
});

test("a place you chose that's shut when you'd get there stays yours; the swap is only an offer, and keeps your second stop", async ({ page }) => {
  await from(page, "Massachusetts State House"); // closed at weekends
  await expect(page.locator(".outing-shut")).toContainText("Massachusetts State House is closed when you’d get there.");
  await expect(cards(page).first()).toBeVisible(); // still walks from it
  await page.getByRole("button", { name: "Add a place you already know" }).click();
  await pick(page, "Faneuil Hall", /Where are you going/);
  await page.getByRole("button", { name: /^Swap for / }).click();
  await expect(page.locator(".outing-shut")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /^Walks from / })).not.toContainText("Massachusetts State House");
  await expect(page.locator(".anchor-row")).toContainText("Faneuil Hall");
});

for (const colorScheme of ["light", "dark"]) for (const width of [320, 390]) {
  test(`the suggestions and What you like at ${width} px, ${colorScheme}: no WCAG A/AA violations, nothing cut off`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const check = async within => {
      await page.waitForTimeout(400);
      const { violations } = await new AxeBuilder({ page }).include(within).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`)).toEqual([]);
      const wide = await page.locator(within).evaluate(el => [el, ...el.querySelectorAll("button, label, p")].filter(e => e.getBoundingClientRect().right > innerWidth + 1 || (e.matches("button, label") && e.scrollWidth > e.clientWidth + 1)).map(e => e.className || e.tagName));
      expect(wide).toEqual([]);
      const small = await page.locator(within).evaluate(el => [...el.querySelectorAll("button:not(.start-here-clear), select")].filter(e => e.offsetParent && Math.round(e.getBoundingClientRect().height) < 42).map(e => e.className || e.tagName));
      expect(small).toEqual([]);
    };
    await nearMe(page);
    await chip(page, MOOD).selectOption({ label: "Shops and markets" });
    await check(".start-here");
    await page.locator(".start-here-head").evaluate(el => el.scrollIntoView());
    await page.screenshot({ path: shotPath(`2026-12-22-picks-${width}-${colorScheme}.png`) });
    await page.getByRole("button", { name: /^What you like/ }).click();
    await page.getByRole("button", { name: "Nature", exact: true }).click();
    await check("dialog[open]");
    await page.screenshot({ path: shotPath(`2026-12-22-likes-${width}-${colorScheme}.png`) });
  });
}

test("a new set takes the old one's place as one group, however fast you change your mind", async ({ page }) => {
  await nearMe(page);
  const swap = () => page.evaluate(() => new Promise(done => {
    const seen = [], watch = new MutationObserver(() => seen.push(document.querySelector(".outing-swap").children.length));
    watch.observe(document.querySelector(".outing-swap"), { childList: true });
    setTimeout(() => { watch.disconnect(); done(seen); }, 700);
  }));
  const [seen] = await Promise.all([swap(), chip(page, MOOD).selectOption({ label: "Food" })]);
  expect(seen.at(-1), "the old set has gone").toBe(1);
  expect(Math.max(...seen)).toBe(2);
  // changed again and again before it settles: only the last answer is left
  for (const label of ["History", "Nature", "Food", "History"]) await chip(page, MOOD).selectOption({ label });
  await expect(cards(page).first()).toContainText("history, as you asked");
  await expect(page.locator(".outing-swap > *")).toHaveCount(1);
});

// ---------- what the independent review of the candidate found (Op 93) ----------
test("two places you chose are still there after a search for a third, and that third joins them", async ({ page }) => {
  await from(page, "Old North Church");
  await page.getByRole("button", { name: "Add a place you already know" }).click();
  await pick(page, "Mike's Pastry", "Where are you going after Old North Church?");
  await expect(page.getByRole("heading", { name: "A third stop" })).toBeVisible();
  const search = page.getByPlaceholder("Walks, places"), panel = page.getByRole("region", { name: /^Walks from Old North Church/ });
  await search.fill("cannoli");
  await expect(panel).toHaveCount(0); // it steps aside for what you're looking for
  await search.fill("");
  await expect(panel).toContainText("Mike's Pastry");
  await search.fill("Paul Revere House");
  await page.locator(".place-results").getByRole("button", { name: "Paul Revere House" }).first().click();
  await page.locator(".place-actions button", { hasText: "Add to walk" }).click();
  await expect(page.locator(".editor-stops > li")).toHaveCount(3);
  for (const name of ["Old North Church", "Mike's Pastry", "Paul Revere House"]) await expect(page.locator(".editor-stops")).toContainText(name);
});

test("after a reload in the middle of a suggested walk, its page still knows the hours", async ({ page }) => {
  await nearMe(page);
  await cards(page).first().click();
  await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
  const hours = page.locator(".plan-hours"), said = await hours.innerText();
  expect(said).not.toContain("Hours unknown");
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible();
  await expect(hours).toHaveText(said);
});

// Which places, not how many: a photo loads when its card comes near the screen, so the number depends on how fast you tap.
test("Near me again and again pays for no photo twice", async ({ page }) => {
  await nearMe(page);
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Clear starting point" }).click();
    if (i % 2) await page.waitForTimeout(600); // the other cards' photos get their chance
    await page.getByRole("button", { name: "Near me" }).click();
    await expect(cards(page)).toHaveCount(3);
  }
  await page.waitForTimeout(500);
  const asked = await page.evaluate(() => globalThis.routableMockAsked);
  expect(asked.length).toBeGreaterThan(1);
  expect(asked.filter((one, i) => asked.indexOf(one) !== i)).toEqual([]);
});
