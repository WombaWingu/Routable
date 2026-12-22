import { test, expect } from "./test.mjs";
import { bring, button, list, still, tab, tap, walk } from "./frames.mjs";

// The approved motion language (docs/research/2026-12-21-motion/specifications.md), "Answer": whatever you touch shows it
// was touched, in place, before anything else happens (M4). Real fingers and real frames, as in motion.spec.mjs.
test.describe.configure({ mode: "parallel" });
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")));

// ---------- M4: every control answers ----------
const CONTROLS = "button, a[href], summary, select, label.chip";
const SCREENS = {
  "the list": list,
  "the filters": async page => { await list(page); await bring(button(page, "Filters")); await tap(button(page, "Filters")); await expect(page.locator("#filter-panel")).toBeVisible(); },
  "a walk": walk,
  "a walk being changed": async page => { await walk(page); await tap(button(page, "Modify")); await expect(page.locator(".editor-stops")).toBeVisible(); },
  "a place's card": async page => { await walk(page); const stop = page.locator(".plan-stop > button").first(); await bring(stop); await tap(stop); await expect(page.locator("dialog.place-profile")).toBeVisible(); },
  "a walk under way": async page => { await walk(page); await tap(button(page, "Start walk")); await expect(button(page, "I’m here")).toBeVisible(); },
  "the Feed": async page => { await list(page); await tap(tab(page, /^Feed/)); await expect(page.locator(".routable-picks")).toBeVisible(); },
  "Me": async page => { await list(page); await tap(tab(page, /^Me$/)); await expect(page.locator("#profile-name")).toBeVisible(); },
  "Settings": async page => { await list(page); await tap(tab(page, /^Settings$/)); await expect(page.locator(".settings-row").first()).toBeVisible(); },
};
for (const [name, go] of Object.entries(SCREENS)) test(`on ${name}, no control has a transition of its own that forgets the press`, async ({ page }) => {
  await go(page);
  const controls = await page.locator(CONTROLS).evaluateAll(all => all.filter(el => el.checkVisibility() && !el.closest("nextjs-portal, .api-monitor"))
    .map(el => ({ name: `${el.localName}.${el.className}`.slice(0, 80), answers: getComputedStyle(el).transitionProperty.split(", ").includes("scale") })));
  expect(controls.length).toBeGreaterThan(3);
  expect(controls.filter(control => !control.answers).map(control => control.name)).toEqual([]);
});

const KINDS = [
  ["a button", list, page => button(page, "Near me"), .97, "shade"],
  ["a small round button", walk, page => page.locator(".heart-button").first(), .94, "shade"],
  ["a walk's card", list, page => page.locator(".route-card").nth(1), .985, "shade"],
  ["a row", SCREENS.Settings, page => page.locator("button.settings-row, a.settings-row").first(), 1, "tint"],
];
const look = control => control.evaluate(el => { const style = getComputedStyle(el); return { scale: style.scale === "none" ? 1 : Number(style.scale), shade: style.filter, tint: style.backgroundColor }; });
for (const less of [false, true]) test.describe(less ? "with Less motion" : "held down", () => {
  if (less) test.use({ contextOptions: { reducedMotion: "reduce" } });
  for (const [kind, go, find, give, sign] of KINDS) test(`${kind} ${less ? "still darkens, and keeps its size" : "gives by its size, darkens, and comes back"}`, async ({ page }) => {
    await go(page);
    const control = find(page);
    await bring(control);
    const rest = await look(control), box = await control.boundingBox();
    await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3);
    await still(page);
    await page.mouse.down();
    await expect.poll(async () => (await look(control)).scale).toBe(less ? 1 : give);
    await expect.poll(async () => (await look(control))[sign]).not.toBe(rest[sign]);
    await page.mouse.move(2, 2); // let go somewhere else: nothing opens
    await page.mouse.up();
    await expect.poll(() => look(control)).toEqual(rest);
  });
});
test("a control that can't be used doesn't answer", async ({ page }) => {
  await SCREENS["a walk being changed"](page);
  const off = page.locator(".editor-controls button:disabled").first();
  await bring(off);
  const box = await off.boundingBox(), rest = await look(off);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(200);
  expect(await look(off)).toEqual(rest);
  await page.mouse.up();
});
