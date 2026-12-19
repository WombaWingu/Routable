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
