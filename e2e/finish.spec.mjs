import { test, expect } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";

// A guest walks the whole thing: no account, no location, no photo.
async function walkAll(page) {
  await page.goto("/?walk=esplanade-sunset-loop"); // signed in too: the link survives the planner's remount (D1, F11)
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    await page.getByRole("button", { name: /^I’m here$/ }).click();
    const finish = page.getByRole("button", { name: "Finish the walk" });
    if (await finish.isVisible()) { await finish.click(); return; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}

// X2 (re-review 2026-12-19): a guest's walk is kept by this browser (clearing site data removes it), as Profile says;
// "this phone" is for an account's walk waiting to get online (durability spec, section 11).
test("a guest finishes a walk with no photo and is told it lives in this browser", async ({ page }) => {
  await walkAll(page);
  await expect(page.locator(".finish-saved")).toHaveText("Saved, and only this browser can open it. Sign in to keep it on all your devices.");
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
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "You" }).getByRole("button", { name: "Esplanade Sunset Loop" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "You" })).toContainText("only this browser can open your walks");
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

test("a finished walk can be deleted from Me and stays deleted after a reload", async ({ page }) => {
  await walkAll(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("dialog", { name: "You" }).getByRole("button", { name: "Esplanade Sunset Loop" }).click();
  page.on("dialog", dialog => dialog.accept());
  for (let i = 0; i < 2; i++) { // a two-tap confirm, or one tap and a browser confirm
    const del = page.getByRole("button", { name: /^Remove/ }).filter({ visible: true }).last(); // P3-4: "Remove from your history", then "Remove"
    if (await del.count()) await del.click();
  }
  await page.reload();
  const left = await page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).completions.length);
  expect(left).toBe(0);
});

test("Download my walks gives readable JSON with the walk; Delete my walk history empties it", async ({ page }) => {
  await walkAll(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const you = page.getByRole("dialog", { name: "Settings" });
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
  // where it comes to rest: the finish rises into place first
  await expect.poll(async () => { const box = await page.locator(".finish-saved").boundingBox(); return box.y + box.height; }).toBeLessThan(page.viewportSize().height - 80); // above the Done / Share bar
});

// F3 and N9 (durability spec §9.5, 2026-12-19): signed in, but the account can't be reached. "Saving to your
// account…" lasts at most 3 s; while it's still trying, a calm line with nothing to tap; only once its attempts (about
// 1 s, 4 s and 10 s) have failed, "Couldn't reach your account yet." with Try again.
test("signed in with the account unreachable: Saving for 3 s at most, still trying with nothing to tap, then Try again", async ({ page }) => {
  test.setTimeout(45_000);
  const me = fakeUser("acct-1");
  await fakeSupabase(page, { account: me });
  await page.route(/\/rest\/v1\//, route => route.abort("internetdisconnected")); // the account's data can't be reached
  await page.addInitScript(([key, session]) => localStorage.setItem(key, session), [authKey, JSON.stringify(sessionFor(me))]);
  await walkAll(page);
  const saved = page.locator(".finish-saved");
  await expect(saved).toBeVisible();
  await expect(saved).toHaveText("Saved on this phone. Still saving to your account…", { timeout: 3500 });
  await expect(saved.getByRole("button")).toHaveCount(0); // nothing has failed yet
  await expect(saved).toContainText("Saved on this phone. Couldn’t reach your account yet.", { timeout: 15_000 });
  await page.unroute(/\/rest\/v1\//); // the account is back: Try again reads it and saves the walk
  await saved.getByRole("button", { name: "Try again" }).click();
  await expect(saved).toContainText("Saved to your Boston", { timeout: 6000 });
});

test("signed in with the account reachable: the finish says Saved to your Boston", async ({ page }) => {
  const me = fakeUser("acct-1");
  const sb = await fakeSupabase(page, { account: me });
  await page.addInitScript(([key, session]) => localStorage.setItem(key, session), [authKey, JSON.stringify(sessionFor(me))]);
  await walkAll(page);
  await expect(page.locator(".finish-saved")).toContainText("Saved to your Boston", { timeout: 6000 });
  expect(sb.db.profile_state.length).toBe(1);
});

// Storage wording (durability spec §9 and §11): a guest's walks live "in this browser"; a signed-in walk waiting for its
// account is "on this phone". On a computer it isn't a phone, so there too it's "in this browser".
test.describe("on a computer", () => {
  test.use({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  test("signed in with the account unreachable: the walk is in this browser, never on this phone", async ({ page }) => {
    const me = fakeUser("acct-1");
    await fakeSupabase(page, { account: me });
    await page.route(/\/rest\/v1\//, route => route.abort("internetdisconnected"));
    await page.addInitScript(([key, session]) => localStorage.setItem(key, session), [authKey, JSON.stringify(sessionFor(me))]);
    await walkAll(page);
    await expect(page.locator(".finish-saved")).toHaveText("Saved in this browser. Still saving to your account…", { timeout: 6000 });
  });
});
