import { test, expect } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
// M5 and L4 (review 2026-12-19): a photo this browser can't open (a HEIC outside Safari) is refused when it's picked, by
// name and with what to do, on the Log page and for the profile picture; thumbnails are numbered for screen readers.

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");
const heicBytes = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic\0\0\0\0mif1heic"), Buffer.alloc(64)]); // Chromium can't decode it
const photo = { name: "harbor.png", mimeType: "image/png", buffer: png };
const heic = { name: "IMG_7.HEIC", mimeType: "image/heic", buffer: heicBytes };

async function toLogDetails(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Log a past walk" }).click();
  await page.getByRole("textbox", { name: "Name your walk" }).fill("Harbor loop");
  await page.getByRole("textbox", { name: "1. Starting place" }).fill("Boston Common");
  await page.getByRole("button", { name: /Mock Boston Common/ }).evaluate(el => el.click()); // the floating nav can cover it (L3)
  await page.getByRole("textbox", { name: "2. Next stop" }).fill("Faneuil Hall");
  await page.getByRole("button", { name: /Mock Faneuil Hall/ }).evaluate(el => el.click());
  const details = page.getByRole("button", { name: "Add details" });
  await expect(details).toBeEnabled(); // once the route between the stops is drawn
  await details.evaluate(el => el.click());
  await expect(page.getByRole("heading", { name: "Add walk details" })).toBeVisible();
}

test("Log page: a HEIC is refused when picked, by name and with what to do; the photos left are numbered", async ({ page }) => {
  await toLogDetails(page);
  await page.locator(".log-photo-picker input[type=file]").setInputFiles([photo, heic, { ...photo, name: "pier.png" }]);
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("IMG_7.HEIC wasn’t added: this browser can’t open HEIC photos. Add a JPEG copy instead; most photo apps can export one.");
  await expect(page.getByRole("img", { name: /^Photo \d of \d$/ })).toHaveCount(2);
  await expect(page.getByRole("img", { name: "Photo 2 of 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove photo 2" })).toBeVisible();
});

test("Log page: a HEIC the phone gives no type is refused as a HEIC, not as a non-photo", async ({ page }) => {
  await toLogDetails(page);
  await page.locator(".log-photo-picker input[type=file]").setInputFiles([{ ...heic, name: "IMG_8.heic", mimeType: "" }]);
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText(/^IMG_8\.heic wasn’t added: this browser can’t open HEIC photos\./);
  await expect(page.getByRole("img", { name: /^Photo / })).toHaveCount(0);
});

test("profile picture: a HEIC is refused when picked, and Save keeps the picture you had", async ({ page }) => {
  const me = fakeUser("acct-1");
  const sb = await fakeSupabase(page, { account: me });
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  await page.addInitScript(([key, session]) => localStorage.setItem(key, session), [authKey, JSON.stringify(sessionFor(me))]);
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  const input = page.locator(".profile-avatar-upload input[type=file]");
  expect(await input.getAttribute("accept")).not.toMatch(/heic|heif/);
  await input.setInputFiles(heic);
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("That photo is a HEIC file, which this browser can’t open. Choose a JPEG copy instead; most photo apps can export one.");
  await expect(page.getByRole("button", { name: "Sailboat" })).toHaveAttribute("aria-pressed", "true");
});
