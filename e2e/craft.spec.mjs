import { test, expect } from "./test.mjs";
import { partlyCovered, walk } from "./frames.mjs";

// Checkpoint A of the experience brief: the two visual defects at their cause, and the everyday movements as facts
// (what ends up where), not as timings.

async function home(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect(page.locator(".route-card").first()).toBeVisible();
}
const overlap = page => page.evaluate(() => document.querySelector(".map-panel").getBoundingClientRect().bottom - document.querySelector(".bottom-sheet").getBoundingClientRect().top);

for (const theme of ["light", "dark"]) test(`the map runs under the sheet's rounded corners at every resting place (${theme})`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: theme });
  await home(page);
  await expect.poll(() => overlap(page)).toBeGreaterThanOrEqual(20); // peek
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => overlap(page)).toBeGreaterThanOrEqual(20); // closed: the map ended exactly at the sheet here
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
  await expect.poll(() => overlap(page)).toBeGreaterThanOrEqual(20);
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect.poll(() => overlap(page)).toBeGreaterThanOrEqual(20); // walking
  await page.getByRole("button", { name: "I’m here" }).click();
  await expect.poll(() => overlap(page)).toBeGreaterThanOrEqual(20); // arrived
});

test("Start here: every suggested stop has a picture, and drawn artwork when Google has none", async ({ page }) => {
  await home(page);
  await page.getByRole("searchbox", { name: "Search walks and places" }).or(page.getByLabel("Search walks and places")).first().fill("Public Garden");
  await page.locator(".place-results li button").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Start here" }).click();
  const thumbs = page.locator(".keep-going-thumb");
  await expect(thumbs.first()).toBeVisible({ timeout: 10_000 });
  for (const thumb of await thumbs.all()) await expect(thumb.locator(".boston-art")).toHaveCount(1); // never an empty square
});

test("going back from a walk finds the list where you left it, on the same card", async ({ page }) => {
  await home(page);
  const card = page.locator(".route-card").nth(6);
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const y = await page.evaluate(() => window.scrollY), id = await card.getAttribute("data-walk");
  await card.click();
  await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(y, -1);
  await expect(page.locator(`.route-card[data-walk="${id}"]`)).toBeFocused();
});

test("dragging a stop makes room for it; undo, rapid moves and a remove settle with nothing left behind", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Modify" }).click();
  const names = () => page.locator(".editor-stops > li:not([inert]) .editor-stop-text strong").allTextContents(); // one that's taken off fades for a moment
  const before = await names();
  await page.locator(".editor-stops").evaluate(el => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(500);
  const grip = await page.locator(".editor-grip").first().boundingBox();
  await page.mouse.move(grip.x + 8, grip.y + 8);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(grip.x + 8, grip.y + 8 + i * 12);
  await expect.poll(() => page.locator(".editor-stops > li").nth(1).evaluate(li => li.style.transform)).toContain("translateY(-"); // its neighbour stepped aside
  await page.mouse.up();
  await expect.poll(names).not.toEqual(before);
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: `Move ${before[0]} up` }).click({ timeout: 1000 }).catch(() => {});
  expect((await names())[0]).toBe(before[0]);
  await page.getByRole("button", { name: `Remove ${before[1]}` }).click();
  expect(await names()).not.toContain(before[1]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => page.locator(".editor-stops").evaluate(ol => [...ol.children].every(li => !li.style.transform && !li.getAnimations().length))).toBe(true);
});

test("the finished walk is saved before the finish moves, and a double tap saves it once", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    await page.getByRole("button", { name: "I’m here" }).click();
    if (await page.getByRole("button", { name: "Finish the walk" }).isVisible()) break;
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  // read before the next frame is drawn: nothing has moved yet
  const saved = await page.getByRole("button", { name: "Finish the walk" }).evaluate(async button => {
    button.click(); button.click();
    await new Promise(requestAnimationFrame);
    const records = Object.keys(localStorage).filter(key => key.startsWith("rt2:guest:i:walk:")).map(key => JSON.parse(localStorage.getItem(key)).v); // one per walk (E2E_ITEM_SYNC=on)
    const kept = records.length ? records : JSON.parse(localStorage.getItem("routable-profile")).completions;
    return kept.filter(item => item.walkId === "esplanade-sunset-loop").length;
  });
  expect(saved).toBe(1);
  await expect(page.getByRole("button", { name: "Replay your journey" })).toBeVisible();
  await expect(page.locator(".replay")).toHaveCount(0); // offered, never started for you
});

test("a photo opens from its thumbnail and Back closes only the photo", async ({ page }) => {
  await page.goto("/dev/walk-moments");
  await page.locator(".photo-open").first().click();
  const viewer = page.locator(".photo-viewer");
  await expect(viewer).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape"); // a second one in the same moment does nothing more
  await expect(viewer).toHaveCount(0);
  await expect(page.locator(".photo-open").nth(1)).toBeFocused();
});

test.describe("on a wide screen, where the tabs stand at the map's foot", () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  test("a walk opened: nothing lies over a stop", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
    await walk(page, "rainy-fenway-museum-day");
    await page.waitForTimeout(1000); // the map asks itself again whether all of it shows
    expect(await page.locator(".map-panel button.pin").count()).toBeGreaterThan(2);
    expect(await partlyCovered(page)).toEqual([]);
  });
});
