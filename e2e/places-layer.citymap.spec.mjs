// The places on Google's map, which is what people see (e2e/places-layer.city.spec.mjs has the same on the app's own): what the app
// asks of it, with a stand-in in Google's place (e2e/fake-google-map.js). Nothing reaches Google. How the real map looks isn't shown here.
import { expect, test } from "./test.mjs";
import { standInForGoogle, tap } from "./frames.mjs";
import { calls, CORNER, serveTown, town } from "./places-town.mjs";

test.describe.configure({ mode: "parallel" });
test.use({ viewport: { width: 390, height: 844 } });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const spots = page => page.locator(".spot"), card = page => page.locator(".place-profile");
const stops = page => page.locator(".editor-stops strong").allInnerTexts();
const BAKERY = "Blue Heron Bakery", LIBRARY = "Paper Lantern Library";
/** Where a pin or a place stands on the screen. (The map's own middle moves as the sheet makes it shorter; what's on it mustn't.) */
const at = (page, what) => page.evaluate(what => { const box = document.querySelector(what).getBoundingClientRect(); return [Math.round(box.left + box.width / 2), Math.round(box.top + box.height / 2)]; }, what);
/** Every camera call and every map made since it was last asked, and the view. */
const camera = page => page.evaluate(() => { const map = window.__map.live, c = map.getCenter(), calls = window.__map.calls.splice(0).map(call => call.what).filter(what => /fitBounds|setZoom|setCenter|panTo|panBy|moveCamera/.test(what));
  return { calls, view: `z${map.z} ${c.lat().toFixed(4)},${c.lng().toFixed(4)}`, maps: window.__map.maps.length }; });

test.beforeEach(async ({ page }) => {
  await standInForGoogle(page);
  await serveTown(page);
  await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
});
async function lookAround(page) {
  await page.goto("/");
  await page.waitForFunction(() => window.__map?.live?.items.size > 3);
  await button(page, "Pick a place").click();
  await page.getByPlaceholder("Where are you now?").fill("Public Garden");
  await page.locator(".place-results").getByRole("button", { name: "Public Garden" }).first().click();
  await button(page, "Pick on the map").click();
  await expect(spots(page).first()).toBeVisible();
  await page.waitForTimeout(700);
}
const tapSpot = (page, name) => tap(page.locator(`.spot[aria-label="${name}"] .spot-dot`));
async function add(page, name) {
  await tapSpot(page, name);
  await expect(card(page).getByRole("heading", { name })).toBeVisible();
  await button(page, "Add stop").click();
  await expect(card(page)).toHaveCount(0);
  await page.waitForTimeout(700);
}

test("places round your start, none of them searched for: Google's own icons and its paid search step aside while ours are there", async ({ page }) => {
  await lookAround(page);
  expect(await spots(page).count()).toBeGreaterThan(5);
  await expect(button(page, "Search this area")).toHaveCount(0);
  expect(Object.keys(await calls(page)).filter(kind => /nearby/i.test(kind)), "no nearby search").toEqual([]);
  await button(page, "Places").click();
  await expect(spots(page)).toHaveCount(0);
  await expect(button(page, "Search this area"), "put away, the map is as it was").toBeVisible();
});

test("twenty times off and on: one map, and its camera isn't asked for anything", async ({ page }) => {
  await lookAround(page);
  await add(page, BAKERY);
  const { view, maps } = await camera(page), walk = await stops(page), shown = await spots(page).count();
  for (let i = 0; i < 20; i++) await button(page, "Places").click();
  await page.waitForTimeout(500);
  expect(await camera(page)).toEqual({ calls: [], view, maps });
  expect(maps).toBe(1);
  expect(await stops(page)).toEqual(walk);
  await expect(spots(page)).toHaveCount(shown);
});

test("a place you add becomes a stop where it stands: the map holds still, the line comes to it, and it has one pin", async ({ page }) => {
  await lookAround(page);
  await tapSpot(page, BAKERY);
  await expect(card(page).getByRole("heading", { name: BAKERY })).toBeVisible();
  await expect(page.locator(`.spot[aria-label="${BAKERY}"]`)).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(700); // the map has made room for it beside the card
  const start = '.pin[aria-label="Stop 1: Public Garden"] img', stood = await at(page, start), place = await at(page, `.spot[aria-label="${BAKERY}"] .spot-dot`);
  await camera(page);
  await tap(button(page, "Add stop"));
  await expect.poll(() => stops(page)).toEqual(["Public Garden", BAKERY]);
  await page.waitForTimeout(900);
  expect((await camera(page)).calls, "the camera only goes along with the map's new height").toEqual(["moveCamera"]);
  expect(await at(page, start)).toEqual(stood);
  const [x, y] = await at(page, `.pin[aria-label="Stop 2: ${BAKERY}"] img`);
  expect(Math.hypot(x - place[0], y - place[1])).toBeLessThan(8); // a stop's picture has its number at one corner
  await expect(page.locator(`.spot[aria-label="${BAKERY}"]`)).toHaveCount(0);
  await add(page, LIBRARY);
  expect(await at(page, start), "nor for the next").toEqual(stood);
  await expect.poll(() => stops(page)).toEqual(["Public Garden", BAKERY, LIBRARY]);
});

test("without our list the places of our own walks are there all the same, on the map their positions came from", async ({ page }) => {
  await page.unroute("**/places/boston.json");
  await page.route("**/places/boston.json", route => route.fulfill({ status: 503 }));
  await lookAround(page);
  await expect(page.locator(".places-note")).toContainText("Some places didn’t load.");
  expect(await spots(page).count()).toBeGreaterThan(3);
});

test("a stop's name and pin have the map first, and Google's name stays in sight", async ({ page }) => {
  await lookAround(page);
  await add(page, BAKERY);
  const over = await page.evaluate(() => {
    const box = el => el.getBoundingClientRect(), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const stops = [...document.querySelectorAll(".stop-label, .pin img")].map(box).filter(b => b.width);
    return [...document.querySelectorAll(".spot-dot")].filter(dot => dot.checkVisibility({ visibilityProperty: true }) && stops.some(stop => hit(box(dot), stop))).map(dot => dot.parentElement.getAttribute("aria-label"));
  });
  expect(over).toEqual([]);
  const credit = page.locator('.gm-style a[href*="google"]').first(), toggle = await button(page, "Places").boundingBox();
  await expect(credit).toBeVisible();
  const name = await credit.boundingBox();
  expect(name.y > toggle.y + toggle.height || name.y + name.height < toggle.y).toBe(true);
});

test("put away and reloaded, the switch is still there to bring them back; and the walks offered are only our own", async ({ page }) => {
  await lookAround(page);
  await button(page, "Places").click();
  await expect(spots(page)).toHaveCount(0);
  await page.reload();
  await page.waitForFunction(() => window.__map?.live?.items.size > 3);
  await button(page, "Pick a place").click();
  await page.getByPlaceholder("Where are you now?").fill("Public Garden");
  await page.locator(".place-results").getByRole("button", { name: "Public Garden" }).first().click();
  await expect(page.locator(".route-card").first()).toBeVisible();
  await expect(page.getByText(/we haven’t walked/i)).toHaveCount(0);
  await expect(button(page, "Places")).toHaveAttribute("aria-pressed", "false");
  await button(page, "Pick on the map").click();
  await button(page, "Places").click();
  await expect(spots(page).first()).toBeVisible();
});

test("from where you're standing, Google's map comes to you as well, once, and shows where that is", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: CORNER[0], longitude: CORNER[1] });
  await serveTown(page, town(CORNER, "Dorchester"));
  await page.goto("/");
  await page.waitForFunction(() => window.__map?.live?.items.size > 3);
  await button(page, "Near me").click();
  await expect(page.getByRole("heading", { name: "Walks from your location" })).toBeVisible();
  await expect(page.locator(".location-dot")).toBeVisible();
  const where = () => page.evaluate(() => { const c = window.__map.live.getCenter(); return [c.lat(), c.lng(), window.__map.live.getZoom()]; });
  await expect.poll(async () => { const [lat, lng, zoom] = await where(); return Math.abs(lat - CORNER[0]) < .004 && Math.abs(lng - CORNER[1]) < .004 && zoom >= 15; }).toBe(true);
  await button(page, "Pick on the map").click();
  await expect(spots(page).first()).toBeVisible();
  await page.evaluate(() => window.__map.live.panBy(300, 0)); // yours from then on
  const moved = await where();
  await page.waitForTimeout(900);
  expect(await where()).toEqual(moved);
});
