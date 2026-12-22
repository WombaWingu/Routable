// With a keyboard: after each action, what has the focus? LOST means nothing has it, so a screen reader says nothing about where it is;
// then the next Tab is pressed too, to see where a keyboard goes on from.
// Needs the mock app running (see README). Usage: node where-focus-goes.mjs [base url]
import { atNoon, launch, openPage } from "./motion-recorder.mjs";
import { COMPLETIONS } from "./seed.mjs";

const browser = await launch(), { page } = await openPage(browser, { base: process.argv[2] ?? "http://localhost:3037", setup: async page => { await atNoon(page); await page.addInitScript(completions => {
  localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions, ranking: [] }));
}, COMPLETIONS); } });
page.setDefaultTimeout(6000); let lost = 0;
/** Focuses a control, presses Enter, and says where the focus is once things have settled. */
const press = async (what, target, wait = 900) => {
  await target.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(wait);
  const now = () => page.evaluate(() => { const el = document.activeElement; return !el || el === document.body ? null : `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 48)}"`; });
  const at = await now(); let next = ""; if (!at) { lost += 1; await page.keyboard.press("Tab"); next = `LOST; the next Tab goes to ${await now() ?? "nothing"}`; }
  console.log(`${what.padEnd(34)} ${at ?? next}`);
};
const button = (name, exact = false) => page.getByRole("button", { name, exact }).first();

await page.goto("/"); await page.locator(".opening").waitFor({ state: "hidden" }).catch(() => {}); await page.waitForTimeout(1500);
await press("Open Filters", button(/^Filters/)); await press("Choose a chip", page.locator(".filter-panel .chip-tag:not(:disabled)").first()); await press("Take it off", page.locator(".filter-panel .chip-tag[aria-pressed=true]").first()); await press("Show the walks", page.locator(".filter-show"));
await press("Open a walk", page.locator(".route-card").nth(4), 1400); await press("Save it", page.locator(".heart-button").first()); await press("Open a stop from the list", page.locator(".plan-stop button").first(), 1400); await press("Close the place card", button("Close place")); await press("All walks", button("All walks"), 1200);
await page.goto("/?walk=esplanade-sunset-loop"); await page.waitForTimeout(1500);
await press("Modify", button("Modify"), 1400); const controls = page.locator(".editor-controls button");
await press("Move stop 2 up (it's first now)", controls.nth(3)); await press("Remove stop 2", controls.nth(5)); await press("Undo", page.locator(".editor-undo button")); await press("Undo the last change left", page.locator(".editor-undo button"));
await press("Open Add a stop", page.locator(".editor-add")); await press("Add a suggested stop", page.locator(".editor-add-list button").first(), 1400); await press("Cancel", button("Cancel", true), 1200);
await page.goto("/?walk=esplanade-sunset-loop"); await page.waitForTimeout(1500);
await press("Start walk", button("Start walk"), 1600); await press("I'm here", button("I’m here"), 1200); await press("Undo the arrival", button("Undo", true), 1200); await press("I'm here", button("I’m here"), 1200); await press("Walk to the next stop", button(/^Walk to /), 1400);
for (let i = 0; i < 8 && !(await button("Finish the walk").isVisible()); i++) { await button("I’m here").click(); await button(/^Walk to |^Finish the walk/).waitFor(); if (await button("Finish the walk").isVisible()) break; await button(/^Walk to /).click(); }
await press("Finish the walk", button("Finish the walk"), 2400); await press("Replay your journey", button(/Replay/), 1600); await press("Close the replay", button(/^Close/), 1200);
console.log(`${lost} times lost`); await browser.close();
