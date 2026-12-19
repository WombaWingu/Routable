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
  await expect(page.locator(".finish-kept")).toContainText("Saved on this phone. Sign in to keep it on all your devices.");
  await expect(page.locator(".finish-kept")).not.toContainText("Saved to your Boston"); // never claims a sync that didn't happen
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
  await expect(page.getByText("Esplanade Sunset Loop").first()).toBeVisible();
});
