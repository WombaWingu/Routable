import { test, expect } from "./test.mjs";
// X1 (re-review 2026-12-19): a walk you saved, your own version or a friend's walk saved for later, can be walked.
// Start walk leads its bar as on any walk; Delete walk stays one tap away, with its confirm.

const stops = [{ id: "google:pa", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "google:pb", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
const kept = {
  "your own version": { id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", outingId: null, description: "x", stops, path: stops.map(s => s.point) },
  "a friend's walk saved for later": { id: "saved:8a6f", title: "Harbor afternoon", area: "Saved walk", category: "Custom walk", symbol: "route", description: "Saved from a shared link.", stops, path: stops.map(s => s.point) },
};

for (const [what, walk] of Object.entries(kept)) {
  test(`X1: ${what} can be started from its page; Delete walk is one tap away with its confirm`, async ({ page }) => {
    await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); }, walk);
    await page.goto("/");
    await page.getByRole("button", { name: new RegExp(`^${walk.title} ${walk.area}`) }).click();
    const bar = page.locator("#sheet .plan-bar");
    await expect(bar.locator(".plan-primary")).toHaveText("Start walk");
    await expect(bar.getByRole("button", { name: "Modify" })).toBeVisible();
    await page.mouse.move(200, 600); // scroll to the end of its page as a finger would (a scroll from code snaps back to peek)
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 300);
    await expect(page.getByRole("button", { name: "Delete walk" })).toBeInViewport();
    const del = await page.getByRole("button", { name: "Delete walk" }).boundingBox();
    await page.mouse.click(del.x + del.width / 2, del.y + del.height / 2); // one tap, then the same confirm as before
    await expect(page.getByRole("alertdialog", { name: /Delete this walk\?/ })).toBeVisible();
    const cancel = page.getByRole("button", { name: "Cancel" });
    await expect(cancel).toBeFocused(); // the safe choice, in view above the bar
    const [box, barBox] = [await cancel.boundingBox(), await bar.boundingBox()];
    expect(box.y + box.height).toBeLessThanOrEqual(barBox.y);
    await cancel.click();
    await bar.getByRole("button", { name: "Start walk" }).click();
    await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete walk" })).toHaveCount(0); // never mid-walk
  });
}

// K1 (QA pass 3, WCAG 2.4.11): by keyboard alone, Delete walk and then its whole confirm stay clear of the plan bar,
// at a phone's size and at 320 wide with 200% text.
const clearOfBar = loc => loc.evaluate(el => {
  const r = el.getBoundingClientRect(), bar = document.querySelector("#sheet .plan-bar").getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { inView: r.top >= 0 && r.bottom <= innerHeight, aboveBar: r.bottom <= bar.top + 0.5, onTop: el === top || el.contains(top) };
});
const clear = { inView: true, aboveBar: true, onTop: true };
for (const [w, h, size] of [[390, 844, 100], [320, 568, 200]]) {
  test(`K1: by keyboard at ${w} wide with ${size}% text, Delete walk and its confirm stay clear of the bar`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const walk = kept["your own version"];
    await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); }, walk);
    await page.goto("/");
    if (size !== 100) await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
    await page.getByRole("button", { name: /^Harbor Your walk/ }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#sheet .plan-bar .plan-primary")).toHaveText("Start walk");
    await page.waitForFunction(() => !document.getAnimations().some(a => a.playState === "running")); // the sheet has risen
    const del = page.getByRole("button", { name: "Delete walk" });
    for (let i = 0; i < 60 && !(await del.evaluate(el => el === document.activeElement).catch(() => false)); i++) await page.keyboard.press("Tab");
    await expect(del).toBeFocused();
    expect(await clearOfBar(del)).toEqual(clear);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expect.poll(() => clearOfBar(page.getByRole("alertdialog"))).toEqual(clear); // the question and both answers
    for (const name of ["Cancel", /^Delete$/]) expect(await clearOfBar(page.getByRole("button", { name }))).toEqual(clear);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /^Delete$/ })).toBeFocused();
    expect(await clearOfBar(page.getByRole("button", { name: /^Delete$/ }))).toEqual(clear);
  });
}

// K1's other half: opening a walk moves the sheet from code. That move used to land twice (at scrollend and again at a
// timeout, or at the next scroll's end when nothing moved), pulling any scroll made since, by keyboard focus or a
// finger, back to the top of the walk.
test("K1: a scroll made just after a walk opens stays where it was put", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const walk = kept["your own version"];
  await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); }, walk);
  await page.goto("/");
  await page.getByRole("button", { name: /^Harbor Your walk/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#sheet .plan-bar .plan-primary")).toHaveText("Start walk");
  await page.evaluate(() => new Promise(done => { let frames = 4; const tick = () => --frames ? requestAnimationFrame(tick) : done(); requestAnimationFrame(tick); })); // the sheet's own move (two frames after opening) has run
  await page.getByRole("button", { name: "Delete walk" }).focus(); // the page scrolls to it at once
  const y = await page.evaluate(() => scrollY);
  expect(y).toBeGreaterThan(0);
  await page.waitForTimeout(1000); // past the move's own timeout
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

// QA pass 3: after a delete by keyboard, focus fell to the page body. It lands on the list's heading, in view.
test("a walk deleted by keyboard leaves focus on the list's heading, not the page body", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const walk = kept["your own version"];
  await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); }, walk);
  await page.goto("/");
  await page.getByRole("button", { name: /^Harbor Your walk/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#sheet .plan-bar .plan-primary")).toHaveText("Start walk");
  const del = page.getByRole("button", { name: "Delete walk" });
  for (let i = 0; i < 60 && !(await del.evaluate(el => el === document.activeElement).catch(() => false)); i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter"); // Delete
  await expect(page.getByRole("button", { name: /^Harbor Your walk/ })).toHaveCount(0);
  const heading = page.getByRole("heading", { name: "Find a walk", level: 1 });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await page.keyboard.press("Tab"); // and the list carries on from there
  await expect(page.locator(":focus")).toBeVisible();
});
