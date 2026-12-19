import { test, expect } from "./test.mjs";

// A guest walks the whole thing: no account, no location, no photo.
async function walkAll(page) {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    await page.getByRole("button", { name: /^I’m here$/ }).click();
    const finish = page.getByRole("button", { name: "Finish the walk" });
    if (await finish.isVisible()) { await finish.click(); return; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}

test("a guest finishes a walk with no photo and is told it lives on this phone", async ({ page }) => {
  await walkAll(page);
  await expect(page.locator(".finish-saved")).toContainText("Saved on this phone. Sign in to keep it on all your devices.");
  await expect(page.locator(".finish-saved")).not.toContainText("Saved to your Boston"); // never claims a sync that didn't happen
});

test("the finished walk is in history once, and survives a reload", async ({ page }) => {
  await walkAll(page);
  const count = () => page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const value = localStorage.getItem(localStorage.key(i));
      if (value?.includes('"completions"')) return JSON.parse(value).completions.filter(item => item.walkId === "esplanade-sunset-loop").length;
    }
    return -1;
  });
  await expect.poll(count).toBe(1);
  await page.reload();
  await expect.poll(count).toBe(1);
  await page.goto("/"); // the walk's own page hides the tab bar
  await page.getByRole("button", { name: "Profile" }).click();
  await expect(page.getByRole("dialog", { name: "You" }).getByRole("button", { name: "Esplanade Sunset Loop" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "You" })).toContainText("saved in this browser only");
});

test("a reload mid-walk comes back to the same stop, still walking", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to Charles River Esplanade" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Resume walk" }).click();
  await expect(page.locator("#walk-title")).toHaveText("Charles River Esplanade");
  await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
});

test("a finished walk can be deleted from Profile and stays deleted after a reload", async ({ page }) => {
  await walkAll(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Profile" }).click();
  await page.getByRole("dialog", { name: "You" }).getByRole("button", { name: "Esplanade Sunset Loop" }).click();
  page.on("dialog", dialog => dialog.accept());
  for (let i = 0; i < 2; i++) { // a two-tap confirm, or one tap and a browser confirm
    const del = page.getByRole("button", { name: /^Delete/ }).filter({ visible: true }).last();
    if (await del.count()) await del.click();
  }
  await page.reload();
  const left = await page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).completions.length);
  expect(left).toBe(0);
});

test("Download my walks gives readable JSON with the walk; Delete my walk history empties it", async ({ page }) => {
  await walkAll(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Profile" }).click();
  const you = page.getByRole("dialog", { name: "You" });
  const [download] = await Promise.all([page.waitForEvent("download"), you.getByRole("button", { name: "Download my walks" }).click()]);
  const json = JSON.parse(await (await download.createReadStream()).toArray().then(parts => Buffer.concat(parts).toString()));
  expect(json.profile.completions.map(item => item.walkId)).toContain("esplanade-sunset-loop");
  page.on("dialog", dialog => dialog.accept());
  for (let i = 0; i < 2; i++) {
    const del = you.getByRole("button", { name: /Delete/ }).filter({ visible: true }).last();
    if (await del.count()) await del.click();
  }
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).completions.length)).toBe(0);
});

test("where the walk is kept is said above the fold on a phone", async ({ page }) => {
  await walkAll(page);
  const box = await page.locator(".finish-saved").boundingBox();
  expect(box.y + box.height).toBeLessThan(page.viewportSize().height - 80); // above the Done / Share bar
});
