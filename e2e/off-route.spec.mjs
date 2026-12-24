import { readFileSync } from "node:fs";
import { expect, PAGE_NOW, test } from "./test.mjs";
import { destination } from "../lib/nav-camera.mjs";
import { bearing } from "../lib/heading.mjs";
// Following a leg with location on (R6, lib/off-route.mjs), with positions sent by the test. The mock's route is a straight
// line between the two stops. A real phone's GPS is another matter: docs/reviews has the device checklist.
const STOPS = JSON.parse(readFileSync(new URL("../plans.enriched.json", import.meta.url), "utf8")).plans.find(plan => plan.slug === "freedom-trail-lite").stops.map(({ name, lat, lng }) => ({ name, point: [lat, lng] }));
const [FROM, TO] = [STOPS[0].point, STOPS[1].point];
const heading = bearing(FROM, TO);
/** along: meters toward the next stop; aside: meters to the right of the line. */
const spot = (along, aside = 0) => destination(destination(FROM, heading, along), heading + 90, aside);
const shoot = async (page, name) => { if (process.env.LOOK) { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.LOOK}/${name}.png` }); } };
const banner = page => page.locator(".nav-banner"), off = page => page.getByText("You’re off the route.");
const calls = async page => Number((await page.getByRole("button", { name: /^Google mock/ }).textContent()).match(/(\d+) call/)?.[1] ?? 0);

test.use({ viewport: { width: 390, height: 844 }, permissions: ["geolocation"] });
async function be(page, along, aside = 0, accuracy = 8) {
  const [latitude, longitude] = spot(along, aside);
  await page.context().setGeolocation({ latitude, longitude, accuracy });
  await page.waitForTimeout(350); // the watch hears it
}
async function onTheWay(page) {
  await page.addInitScript(() => { // how often the page starts watching
    window.watches = 0;
    const watch = navigator.geolocation.watchPosition.bind(navigator.geolocation);
    Object.defineProperty(navigator.geolocation, "watchPosition", { configurable: true, value: (...args) => { window.watches++; return watch(...args); } });
  });
  await be(page, 0);
  await page.goto("/?walk=freedom-trail-lite");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).first().click();
  await page.getByRole("button", { name: `Walk to next stop, ${STOPS[1].name}` }).click();
  await expect(banner(page)).toContainText("Head toward the next stop");
  for (const along of [40, 60]) await be(page, along);
}
const wander = async page => { for (const aside of [80, 100, 115, 130]) await be(page, 65, aside); };

test("off the route: said in words after a few good fixes, with nothing asked of Google; back on it, it goes", async ({ page }) => {
  await onTheWay(page);
  const before = await calls(page);
  await be(page, 65, 200); // one wild fix
  await be(page, 66, 3);
  await expect(off(page)).toHaveCount(0);
  await wander(page);
  await expect(off(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "New directions" })).toBeVisible();
  await shoot(page, "off-route");
  for (let i = 0; i < 6; i++) await be(page, 65, 131 + i * 3); // however long you stay off it
  expect(await calls(page)).toBe(before);
  for (const aside of [40, 10, 2]) await be(page, 70, aside);
  await expect(off(page)).toHaveCount(0);
  await expect(banner(page)).toContainText("Head toward the next stop");
});

test("with less motion, leaving the route is shown once, as one short dip of light", async ({ page }) => { // three flashes in a third of a second is what this setting is there to prevent
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    window.cues = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) { if (this.closest(".nav-banner")) window.cues.push([Object.keys(frames[0]).join(), options.duration, options.iterations ?? 1]); return animate.call(this, frames, options); };
  });
  await onTheWay(page);
  await page.evaluate(() => { window.cues = []; });
  await wander(page);
  await expect(off(page)).toBeVisible();
  expect(await page.evaluate(() => window.cues)).toEqual([["opacity", 200, 1]]);
});

test("Keep going is quiet for the rest of the detour, and the next one is said again", async ({ page }) => {
  await onTheWay(page);
  await wander(page);
  await page.getByRole("button", { name: "Keep going" }).click();
  await expect(off(page)).toHaveCount(0);
  for (const aside of [140, 150, 160, 170]) await be(page, 70, aside);
  await expect(off(page)).toHaveCount(0);
  for (const aside of [30, 5, 2]) await be(page, 75, aside);
  await wander(page);
  await expect(off(page)).toBeVisible();
});

test("New directions: one request for the tap, from where you are, and you're on a route again", async ({ page }) => {
  await onTheWay(page);
  await wander(page);
  const before = await calls(page);
  await page.getByRole("button", { name: "New directions" }).click();
  await expect(off(page)).toHaveCount(0);
  await expect.poll(() => calls(page)).toBe(before + 1);
  await be(page, 66, 125);
  await be(page, 67, 120);
  await expect(off(page)).toHaveCount(0);
  await expect(banner(page)).toContainText("Head toward the next stop");
  expect(await calls(page)).toBe(before + 1);
  await shoot(page, "new-directions");
});

test("no signal for new directions: it says so, and the old ones stay", async ({ page }) => {
  await onTheWay(page);
  await wander(page);
  await page.getByRole("button", { name: /^Google mock/ }).click();
  await page.getByLabel("Mock answers").selectOption("offline");
  await page.getByRole("button", { name: /^Google mock/ }).click();
  await page.getByRole("button", { name: "New directions" }).click();
  await expect(page.getByText("Couldn’t get new directions. The route on the map still goes there.")).toBeVisible();
  await expect(banner(page)).toContainText("Head toward the next stop");
  await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
});

test("location too rough to follow you by: it says so and hands you the turns", async ({ page }) => {
  await onTheWay(page);
  for (let i = 0; i < 4; i++) await be(page, 70 + i, 0, 2500);
  await expect(banner(page)).toContainText("Your location is only approximate. Tap Next turn below.");
  await expect(page.locator(".plan-bar").getByRole("button", { name: "Next turn" })).toBeVisible();
  await expect(off(page)).toHaveCount(0);
  await be(page, 80);
  await expect(banner(page)).not.toContainText("only approximate");
});

test("location switched off mid-walk: it stops counting down to a turn it can't see, and the walk goes on", async ({ page }) => {
  await onTheWay(page);
  await page.evaluate(() => { // what a browser answers once the permission is taken back
    const watch = navigator.geolocation.watchPosition;
    Object.defineProperty(navigator.geolocation, "watchPosition", { configurable: true, value: (_ok, no) => { setTimeout(() => no({ code: 1 })); return 1; } });
    void watch;
  });
  await page.clock.setFixedTime(new Date(PAGE_NOW.getTime() + 60_000));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // back from Settings
  await expect(banner(page)).toContainText("Location is off. Tap Next turn below.");
  await page.locator(".plan-bar").getByRole("button", { name: "Next turn" }).click();
  await expect(banner(page)).toContainText("Continue to the stop");
  await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
});

test("back from a locked phone: the watch starts over once, only when its last position is old", async ({ page }) => {
  await onTheWay(page);
  const watches = () => page.evaluate(() => window.watches), before = await watches();
  const wake = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await wake();
  expect(await watches()).toBe(before);
  await page.clock.setFixedTime(new Date(PAGE_NOW.getTime() + 120_000));
  await wake();
  await expect.poll(watches).toBe(before + 1);
  await expect(banner(page)).toContainText("Head toward the next stop"); // the same leg, the same step
});
