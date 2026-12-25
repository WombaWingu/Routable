// Putting a walk together on the map (NEXT_PUBLIC_PLACES_LAYER): what the founder couldn't do was see what's around once a
// start was chosen. Our own places, made up here (e2e/places-town.mjs), on the app's own map; the same on Google's is in
// e2e/places-layer.citymap.spec.mjs. Which places have a pin is tested in lib/places-layer.test.mjs.
import AxeBuilder from "@axe-core/playwright";
import { expect, PAGE_NOW, test } from "./test.mjs";
import { tap } from "./frames.mjs";
import { calls, GARDEN, serveTown, town } from "./places-town.mjs";

const button = (page, name) => page.getByRole("button", { name, exact: true });
const spots = page => page.locator(".spot"), places = page => button(page, "Places"), card = page => page.locator(".place-profile");
const stops = page => page.locator(".editor-stops strong").allInnerTexts();
/** Where the walk's numbered pins stand on the screen: the same before and after says the map held still. */
const pins = page => page.evaluate(() => [...document.querySelectorAll(".map .pin")].filter(pin => /^Stop \d/.test(pin.getAttribute("aria-label"))).map(pin => { const { left, top } = pin.getBoundingClientRect(); return [pin.getAttribute("aria-label"), Math.round(left), Math.round(top)]; }));
const names = page => page.evaluate(() => [...document.querySelectorAll(".spot")].map(el => el.getAttribute("aria-label")).sort());

test.describe.configure({ mode: "parallel" });
test.use({ viewport: { width: 390, height: 844 } }); // a phone of today, the browser's bars away
test.beforeEach(async ({ page }) => {
  await serveTown(page);
  await page.addInitScript(() => { // nobody is asked where they are for this
    window.__located = 0;
    for (const name of ["getCurrentPosition", "watchPosition"]) navigator.geolocation[name] = () => { window.__located += 1; return 1; };
  });
});
test.afterEach(async ({ page }) => { expect(await page.evaluate(() => window.__located), "looking around never asks where you are").toBe(0); });

async function garden(page, name = "Public Garden") {
  await page.goto("/");
  await button(page, "See the walks").click();
  await button(page, "Pick a place").click();
  await page.getByPlaceholder("Where are you now?").fill(name);
  await page.locator(".place-results").getByRole("button", { name }).first().click();
  await expect(page.getByRole("heading", { name: `Walks from ${name}`, exact: true })).toBeVisible();
}
/** From the start to the map with the places on it, at rest. */
async function lookAround(page, name) {
  await garden(page, name);
  await button(page, "Pick on the map").click();
  await expect(spots(page).first()).toBeVisible();
  await still(page);
}
async function still(page) {
  let was = "";
  await expect.poll(async () => { const now = JSON.stringify([await pins(page), await page.evaluate(() => [scrollY, document.querySelector(".place-profile")?.getBoundingClientRect().top])]), same = now === was; was = now; return same; }, { intervals: [120] }).toBe(true);
  await page.waitForTimeout(200); // the map says where it is 120 ms after it has come to rest
}
/** A pin that nothing lies over, by name or whichever comes first. */
async function free(page, skip = []) {
  return page.evaluate(skip => {
    const seen = el => { const box = el.querySelector(".spot-dot").getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2; return el.contains(document.elementFromPoint(x, y)); };
    return [...document.querySelectorAll(".spot")].filter(el => !skip.includes(el.getAttribute("aria-label")) && seen(el)).map(el => el.getAttribute("aria-label"));
  }, skip);
}
const tapSpot = (page, name) => tap(page.locator(`.spot[aria-label="${name}"] .spot-dot`));
async function add(page, name) {
  await tapSpot(page, name);
  await expect(card(page).getByRole("heading", { name })).toBeVisible();
  await button(page, "Add stop").click();
  await expect(card(page)).toHaveCount(0);
  await still(page);
}
const [LIBRARY, BAKERY, KITCHEN, KETTLE, GALLERY] = ["Paper Lantern Library", "Blue Heron Bakery", "Marigold Kitchen", "Copper Kettle", "Tidewater Gallery"]; // round the garden, all in sight

test("with a start chosen you can go to the map and see what's around it, and Google is asked nothing", async ({ page }) => {
  await garden(page);
  const before = await calls(page);
  await button(page, "Pick on the map").click();
  await still(page);
  await expect(places(page)).toHaveAttribute("aria-pressed", "true");
  expect((await free(page)).length).toBeGreaterThan(4);
  await expect(page.locator('.pin[aria-label="Stop 1: Public Garden"]')).toBeVisible();
  expect(await calls(page)).toEqual(before);
});

test("twenty times off and on: the walk, the map and its view are as they were, and no pin is left behind", async ({ page }) => {
  await lookAround(page);
  await add(page, BAKERY);
  await add(page, KITCHEN);
  const walk = await stops(page), stand = await pins(page), shown = await names(page), asked = await calls(page);
  await page.evaluate(() => { document.querySelector(".map").__same = true; });
  for (let i = 0; i < 20; i++) await places(page).click();
  await still(page);
  await expect(places(page)).toHaveAttribute("aria-pressed", "true");
  expect(await names(page)).toEqual(shown);
  expect(await stops(page)).toEqual(walk);
  expect(walk).toEqual(["Public Garden", BAKERY, KITCHEN]);
  expect(await pins(page)).toEqual(stand);
  expect(await page.evaluate(() => document.querySelector(".map").__same), "the same map all along").toBe(true);
  expect(await calls(page)).toEqual(asked);
  await places(page).click();
  await expect(spots(page)).toHaveCount(0);
  expect(await stops(page)).toEqual(walk);
  expect(await pins(page)).toEqual(stand);
});

test("five pins, one after the other: the card stays and its words change, nothing is added, and Google is asked nothing", async ({ page }) => {
  await lookAround(page);
  const asked = await calls(page), [first] = await free(page);
  await tapSpot(page, first);
  await expect(card(page).getByRole("heading", { name: first })).toBeVisible();
  await page.evaluate(() => { document.querySelector(".place-profile").__same = true; });
  const seen = [first];
  while (seen.length < 5) {
    await still(page); // the card may still be on its way up, over the next one
    const [next] = await free(page, seen);
    expect(next, `a ${seen.length + 1}th pin to tap beside the card`).toBeTruthy();
    await tapSpot(page, next);
    await expect(card(page).getByRole("heading", { name: next })).toBeVisible();
    await expect(page.locator(`.spot[aria-label="${next}"]`)).toHaveAttribute("aria-pressed", "true");
    seen.push(next);
  }
  expect(await page.evaluate(() => document.querySelector(".place-profile").__same), "one card").toBe(true);
  expect(await calls(page)).toEqual(asked);
  await page.goBack(); // one Back closes it, however many you looked at
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator(".plan-editor")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Walks from Public Garden", exact: true })).toBeAttached();
});

test("a place by the edge of the map, added: the map frames both stops where nothing covers them, the switch neither", async ({ page }) => {
  await page.unroute("**/places/boston.json");
  const list = town(), museum = [990, "The Edge Museum", +(GARDEN[0] + .43 * .00178).toFixed(5), +(GARDEN[1] - 1.54 * .0024).toFixed(5), ...list.places.at(-1).slice(4)];
  await serveTown(page, { ...list, places: [museum] });
  await lookAround(page);
  await tapSpot(page, "The Edge Museum");
  await expect(card(page).getByRole("heading", { name: "The Edge Museum" })).toBeVisible();
  await button(page, "Add stop").click();
  await expect(card(page)).toHaveCount(0);
  await still(page);
  const [foot, sheet] = await page.evaluate(() => [document.querySelector(".places-switch").getBoundingClientRect().bottom, document.querySelector(".bottom-sheet").getBoundingClientRect().top]);
  const stand = await pins(page);
  expect(stand).toHaveLength(2);
  for (const [name, left, top] of stand) { expect(top, name).toBeGreaterThan(foot - 8); expect(top + 30, name).toBeLessThan(sheet); expect(left, name).toBeGreaterThan(0); }
});

test("the card says what a place would mean for the walk, and what nobody knows", async ({ page }) => {
  await lookAround(page);
  await tapSpot(page, BAKERY);
  const facts = card(page).locator(".spot-facts");
  await expect(facts).toContainText(/Stop 2, \d+ min on foot from Public Garden/);
  await expect(facts).toContainText("We don’t know its hours");
  await expect(facts).toContainText("usual for a place like this");
  await expect(facts).toContainText("We haven’t been there.");
  await expect(card(page)).not.toContainText("Place info from Google");
  const link = card(page).getByRole("link", { name: /Hours and photos in Google Maps/ });
  expect(await link.getAttribute("href")).not.toContain("otw_");
});

test("somewhere we know is closed for days says until when, on its card and in the walk it's added to", async ({ page }) => {
  const day = n => new Date(PAGE_NOW.getTime() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/New_York" }), last = new Date(`${day(3)}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  const body = town(), shut = body.places.findIndex(([, name]) => name === BAKERY);
  body.places[shut] = [...body.places[shut].slice(0, 8), { closed: [[day(-1), day(3)]] }];
  await serveTown(page, body);
  await lookAround(page);
  await tapSpot(page, BAKERY);
  await expect(card(page).locator(".spot-facts")).toContainText(`Closed through ${last}`);
  await expect(card(page).locator(".spot-facts")).not.toContainText("We don’t know its hours");
  await button(page, "Add stop").click(); // it says; you decide
  await expect(page.getByText(`${BAKERY} is closed through ${last}.`)).toBeVisible();
});

test("a place of our own walks: what we know, and Google's photos and reviews only when you ask for them", async ({ page }) => {
  await lookAround(page, "Mike's Pastry");
  const row = page.locator(".places-nearby button").first(), name = await row.locator("strong").innerText();
  await row.scrollIntoViewIfNeeded(); // past the suggested walks, whose own photos come as they're seen
  let before;
  await expect.poll(async () => { const was = JSON.stringify(before); before = await calls(page); return JSON.stringify(before) === was; }, { intervals: [400] }).toBe(true);
  expect(town().places.some(place => place[1] === name), "one of our own walks' places").toBe(false);
  await row.click();
  await expect(card(page).getByRole("heading", { name })).toBeVisible();
  await page.waitForTimeout(600); // longer than the card waits before it asks (300 ms)
  expect(await calls(page)).toEqual(before);
  await button(page, "Hours, photos and reviews from Google").click();
  await expect.poll(() => calls(page)).not.toEqual(before);
});

test("a whole walk by hand: a start and three places off the map, taken back, put in after a stop, turned round, saved, and there after a reload", async ({ page }) => {
  test.setTimeout(30_000); // the whole way
  await lookAround(page);
  await add(page, BAKERY);
  await add(page, KITCHEN);
  await expect(page.locator(".editor-undo")).toContainText(`Added ${KITCHEN} as stop 3`);
  await expect(page.locator(`.pin[aria-label="Stop 3: ${KITCHEN}"]`)).toBeVisible();
  await expect(page.locator(`.spot[aria-label="${KITCHEN}"]`), "one place, one pin").toHaveCount(0);
  await tap(button(page, "Undo")); // as a finger does: nothing scrolls
  await expect.poll(() => stops(page)).toEqual(["Public Garden", BAKERY]);
  await still(page);
  await expect(page.locator(`.spot[aria-label="${KITCHEN}"]`), "it's a place to add again").toHaveCount(1);
  await add(page, KITCHEN);
  await add(page, KETTLE);
  expect(await stops(page)).toEqual(["Public Garden", BAKERY, KITCHEN, KETTLE]);
  await expect(page.locator(".plan-check")).toContainText(/About .+ with your stops · about \$\d+ a person/);
  await page.getByRole("button", { name: `Move ${KETTLE} up` }).click();
  await expect.poll(() => stops(page)).toEqual(["Public Garden", BAKERY, KETTLE, KITCHEN]);
  await page.reload();
  await expect.poll(() => stops(page)).toEqual(["Public Garden", BAKERY, KETTLE, KITCHEN]);
  await expect(places(page)).toHaveAttribute("aria-pressed", "true");
  await button(page, "Save walk").click();
  await expect(page.locator("#walk-title")).toBeVisible();
  for (const name of [BAKERY, KETTLE, KITCHEN]) await expect(page.locator(".plan-stops")).toContainText(name);
  await expect(places(page), "on a walk of its own there's nothing to add").toHaveCount(0);
});

test("a stop you choose says where the next one goes", async ({ page }) => {
  await lookAround(page);
  await add(page, BAKERY);
  await add(page, KITCHEN);
  await page.locator('.pin[aria-label="Stop 1: Public Garden"]').click();
  await card(page).getByRole("button", { name: "Close place" }).click();
  await still(page);
  await tapSpot(page, KETTLE);
  await expect(card(page).locator(".spot-facts")).toContainText("Stop 2,");
  await button(page, "Add stop").click();
  await expect.poll(() => stops(page)).toEqual(["Public Garden", KETTLE, BAKERY, KITCHEN]);
});

test("put away they stay away, whatever you do to the walk, also after a reload; and back they come", async ({ page }) => {
  await lookAround(page);
  await add(page, BAKERY);
  await places(page).click();
  await expect(spots(page)).toHaveCount(0);
  await page.getByRole("button", { name: `Move ${BAKERY} up` }).click();
  await expect(spots(page)).toHaveCount(0);
  await page.reload();
  await expect(places(page)).toHaveAttribute("aria-pressed", "false");
  await expect(spots(page)).toHaveCount(0);
  await expect(page.locator(".places-nearby")).toHaveCount(0);
  await places(page).click();
  await expect(spots(page).first()).toBeVisible();
});

test("pushed about and zoomed, the map brings other places and asks Google nothing; too far out it offers to come closer", async ({ page }) => {
  await lookAround(page);
  const before = await calls(page), here = await names(page), map = page.locator(".map");
  await map.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  await still(page);
  expect(await names(page)).not.toEqual(here);
  for (let i = 0; i < 4; i++) await page.keyboard.press("-");
  await still(page);
  await expect(spots(page)).toHaveCount(0);
  await button(page, "Zoom in to see places").click();
  await still(page);
  await expect(page.locator(".places-note")).toBeEmpty();
  expect(await calls(page)).toEqual(before);
});

test("put away, the list has its own way to bring them back, and what the walk comes to is there all the same", async ({ page }) => {
  await lookAround(page);
  await add(page, BAKERY);
  await expect(page.locator(".plan-check")).toContainText(/^About /);
  await places(page).click();
  await page.reload();
  await expect(page.locator(".plan-check")).toContainText(/^About /);
  await expect(spots(page)).toHaveCount(0);
  await button(page, "Add stop").or(page.locator(".editor-add")).first().click();
  await button(page, "Show places on the map").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".places-nearby .editor-add-label"), "the focus goes on to what came").toBeFocused();
  await expect(places(page)).toHaveAttribute("aria-pressed", "true");
  await expect(spots(page).first()).toBeVisible();
});

test("a push that begins on a pin moves the map and opens nothing, a place's or a stop's; a tap opens it, and so does the keyboard after a push", async ({ page }) => {
  await lookAround(page);
  await page.addStyleTag({ content: ".api-monitor { display: none !important; }" }); // the development pill lies where the pins go
  const middle = async locator => { const box = await locator.boundingBox(); return [box.x + Math.min(22, box.width / 2), box.y + box.height / 2]; };
  const push = async locator => { const [x, y] = await middle(locator); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 20, y + 10, { steps: 4 }); await page.mouse.move(x + 50, y + 24, { steps: 4 }); await page.mouse.up(); return [x, y]; };
  for (const mark of [page.getByRole("button", { name: /^Stop 1/ }), page.getByRole("button", { name: BAKERY, exact: true })]) {
    const [x] = await push(mark);
    await expect.poll(async () => Math.round((await middle(mark))[0] - x), { message: `pushed from ${await mark.getAttribute("aria-label")}` }).toBeGreaterThan(35);
    await page.waitForTimeout(300);
    await expect(card(page)).toHaveCount(0);
  }
  await page.getByRole("button", { name: BAKERY, exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(card(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await page.mouse.click(...await middle(page.getByRole("button", { name: BAKERY, exact: true })));
  await expect(card(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  const apart = async () => { const [a] = await middle(page.getByRole("button", { name: /^Stop 1/ })), [b] = await middle(page.getByRole("button", { name: BAKERY, exact: true })); return Math.abs(a - b); }, was = await apart();
  await page.mouse.move(...await middle(page.getByRole("button", { name: /^Stop 1/ })));
  await page.mouse.wheel(0, -300);
  await expect.poll(apart, { message: "the wheel over a pin comes closer, as over the ground" }).toBeGreaterThan(was * 1.15);
});

test("without the map: the same places as a list, the nearest first, by the keyboard alone", async ({ page }) => {
  await lookAround(page);
  await add(page, BAKERY);
  await button(page, "Add a stop Nearby, by name, or on the map").click();
  const list = page.getByRole("region", { name: "Places on the map" }), rows = list.getByRole("button");
  await expect(list).toBeVisible();
  const shown = await names(page), listed = await list.locator("strong").allInnerTexts();
  for (const name of listed) expect(shown).toContain(name);
  const minutes = (await list.locator("small").allInnerTexts()).map(text => Number(/(\d+) min from/.exec(text)[1]));
  expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
  await rows.first().focus();
  await page.keyboard.press("Enter");
  await expect(card(page).getByRole("heading", { name: listed[0] })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Add stop")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => stops(page)).toEqual(["Public Garden", BAKERY, listed[0]]);
  expect(await spots(page).first().getAttribute("tabindex"), "a hundred pins aren't a hundred Tab stops").toBe("-1");
});

test("limits you set yourself are held against the walk, in words, and nothing is taken out of it", async ({ page }) => {
  await garden(page);
  await page.getByRole("combobox", { name: "Time, start to finish" }).selectOption({ label: "1 hour" });
  await page.getByRole("combobox", { name: "Cost for each person, roughly" }).selectOption({ label: "Free" });
  await button(page, "Pick on the map").click();
  await still(page);
  await add(page, LIBRARY);
  await add(page, GALLERY);
  const notes = page.locator(".plan-clash");
  await expect(notes.filter({ hasText: "longer than the 1 h you set" })).toBeVisible();
  expect(await stops(page)).toEqual(["Public Garden", LIBRARY, GALLERY]);
  await expect(button(page, "Save walk")).toBeEnabled();
});

for (const [width, size] of [[320, 100], [320, 200], [390, 200]]) test(`at ${width} px with text at ${size}%, the switch, the map's credit and what's wrong with the map keep off one another`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.route(/^https:\/\/(tile\.openstreetmap\.org|basemaps\.cartocdn\.com)\//, route => route.abort()); // no map pictures: the map says so
  await page.addInitScript(size => addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: `html { font-size: ${size}% !important }` }))), size);
  await garden(page);
  await expect(page.locator(".map-notice")).toBeVisible();
  await expect(places(page)).toBeVisible();
  const boxes = await page.evaluate(() => [".places-switch", ".attribution", ".map-notice"].map(what => { const { top, bottom, left, right } = document.querySelector(what).getBoundingClientRect(); return { what, top, bottom, left, right }; }).sort((a, b) => a.top - b.top));
  expect(boxes.map(({ what }) => what)).toEqual([".attribution", ".places-switch", ".map-notice"]);
  for (const [i, box] of boxes.slice(1).entries()) expect(box.top, `${box.what} under ${boxes[i].what}`).toBeGreaterThanOrEqual(boxes[i].bottom);
});

test("when our list can't be had it says so, and nothing is drawn where only Google knows it is; Try again brings them", async ({ page }) => {
  await page.unroute("**/places/boston.json");
  let down = true;
  await page.route("**/places/boston.json", route => down ? route.fulfill({ status: 503 }) : route.fulfill({ json: town() }));
  await garden(page);
  await button(page, "Pick on the map").click();
  await expect(page.locator(".places-note")).toContainText("Some places didn’t load.");
  await expect(spots(page)).toHaveCount(0); // this is the app's own map: on Google's the places of our walks are there (places-layer.citymap)
  down = false;
  await button(page, "Try again").click();
  await expect(page.locator(".places-note")).toBeEmpty();
  expect((await free(page)).length).toBeGreaterThan(4);
});

for (const theme of ["light", "dark"]) for (const width of [320, 390]) test(`the map, the card and the editor at ${width} px, ${theme}: no WCAG A/AA violations, nothing cut off`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
  await page.addInitScript(theme => localStorage.setItem("routable.theme.v1", theme), theme);
  const clean = async what => {
    await page.waitForTimeout(400);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map(({ id, nodes }) => `${what}: ${id} ${nodes[0].target}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), what).toBeLessThanOrEqual(0);
  };
  await lookAround(page);
  await clean("the map");
  const [name] = await free(page); // at 320 px whichever is in sight
  await tapSpot(page, name);
  await expect(card(page).getByRole("heading", { name })).toBeVisible();
  await clean("the card");
  await button(page, "Add stop").click();
  await button(page, "Add a stop Nearby, by name, or on the map").click();
  await clean("the editor");
});
