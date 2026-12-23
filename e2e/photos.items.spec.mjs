import AxeBuilder from "@axe-core/playwright";
import { expect, nav, phone, shot, test } from "./social-town.mjs";
import { socialDb } from "./social-db.mjs";
import { ids } from "../supabase/tests/pglite.mjs";
// Walk photos kept in the account, as a person sees it, over the real migrations. The queue race by race is in
// supabase/tests/journey-photos.test.mjs. Not covered: Supabase Storage itself, and a real phone's camera.
test.describe.configure({ timeout: 90_000 });
const { A: ME } = ids, WALK = "esplanade-sunset-loop";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const online = page => page.evaluate(() => window.dispatchEvent(new Event("online")));
const files = async sb => (await sb.db.query("select name from storage.objects where bucket_id = 'activity-photos' order by name")).rows.map(row => row.name);
const memories = async sb => (await sb.db.query("select value from public.profile_items where kind = 'memory' and not deleted")).rows.map(row => row.value);
const album = page => page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("routable.walkPhotos")).flatMap(([, album]) => Object.values(JSON.parse(album)).flatMap(entry => entry.shots)).length);

/** A photo as a phone's camera writes it: a real JPEG with its place in the file's own notes. */
async function fromCamera(page, color) {
  const jpeg = Buffer.from(await page.evaluate(color => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1600, height: 1200 }), g = canvas.getContext("2d");
    g.fillStyle = color; g.fillRect(0, 0, 1600, 1200);
    return canvas.toDataURL("image/jpeg", .9).split(",")[1];
  }, color), "base64");
  const note = Buffer.from("Exif\0\0GPS 42.3551,-71.0799");
  const exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0, note.length + 2]), note]);
  return { name: "IMG_1.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]) };
}
/** Walks past the first stop, takes these photos on the way to the second, and ends there. */
async function walkWithPhotos(page, colors = ["#2f6f8f"], { end = true } = {}) {
  await page.goto(`/?walk=${WALK}`);
  await page.getByRole("button", { name: /^(Start walk|Start over)$/ }).click(); // Start over: the last time on it was just now
  await button(page, "I’m here").click();
  await page.getByRole("button", { name: /^Walk to / }).click();
  for (const color of colors) {
    await page.clock.setFixedTime(new Date(await page.evaluate(() => Date.now()) + 60_000));
    await page.locator(".snap input[type=file]").setInputFiles(await fromCamera(page, color));
    await expect(page.locator(".snap-roll")).toContainText(`${colors.indexOf(color) + 1} on the roll`);
  }
  if (end) await endWalk(page);
}
async function endWalk(page) {
  await button(page, "End").click();
  await button(page, "End walk").click();
  await expect(page.locator(".finish")).toBeVisible();
}
const settings = async page => { await nav(page, "Settings").click(); await page.getByRole("button", { name: /^Walk photos/ }).click(); return page.getByRole("dialog", { name: "Walk photos" }); };
const clean = async (page, what) => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.map(v => `${v.id}: ${v.nodes[0].target}`), what).toEqual([]);

test("asked once, sent only after yes, without the place; there on the laptop, deleted there, gone here", async ({ browser }) => {
  const sb = await socialDb(), iphone = await phone(browser, sb, ME);
  await walkWithPhotos(iphone.page, ["#2f6f8f", "#c46a3a"]);
  const ask = iphone.page.getByRole("group", { name: "Keep your walk photos in your account?" });
  await expect(ask).toContainText("only you can see them");
  await ask.scrollIntoViewIfNeeded();
  await shot(iphone.page, "keep-ask");
  await clean(iphone.page, "the question");
  await iphone.page.waitForTimeout(2500); // longer than a save waits
  expect(await files(sb), "nothing before the answer").toEqual([]);
  await button(iphone.page, "Keep them").click();
  const line = iphone.page.locator(".keep-photos");
  await expect(line).toHaveText("Your photos are in your account. Only you can see them.", { timeout: 10_000 });
  await expect(line).toBeFocused();
  await shot(iphone.page, "keep-done");
  expect(iphone.sent).toHaveLength(2);
  for (const { name, body } of iphone.sent) {
    expect(name.startsWith(`${ME}/`)).toBe(true);
    expect(body.includes("GPS 42.3551"), "the file's own notes went with the redraw").toBe(false);
    expect(body.length).toBeLessThan(620 * 1024);
  }
  await expect.poll(() => memories(sb)).toHaveLength(2);
  const kept = await memories(sb);
  expect(JSON.stringify(kept)).not.toMatch(/point|42\.\d{3}/);

  const laptop = await phone(browser, sb, ME);
  await nav(laptop.page, "Me").click();
  const roll = laptop.page.locator(".photographs .photo-open");
  await expect(roll).toHaveCount(2, { timeout: 10_000 });
  expect(await album(laptop.page), "shown, not copied into this browser").toBe(0);
  await roll.first().scrollIntoViewIfNeeded();
  await shot(laptop.page, "laptop-photographs");
  await roll.first().click();
  await button(laptop.page, "Delete photo").click();
  const viewer = laptop.page.locator(".photo-viewer");
  await expect(viewer.getByRole("group", { name: "Delete photo" })).toContainText("from your account and every phone you sign in on");
  await shot(laptop.page, "delete-photo");
  await clean(laptop.page, "the viewer's question");
  const [ink, words] = await viewer.locator(".confirm-step").evaluate(el => [getComputedStyle(el.querySelector("p")).color, getComputedStyle(el.querySelector("button:last-child")).color]);
  expect(words, "Cancel is in the page's ink, not the viewer's white (axe can't judge it over a picture)").toBe(ink);
  await laptop.page.keyboard.press("Escape");
  await expect(viewer, "Escape takes back the question, not the photo").toBeVisible();
  await expect(button(laptop.page, "Delete photo")).toBeFocused();
  await button(laptop.page, "Delete photo").click();
  await viewer.locator(".confirm-step .is-danger").click();
  await expect(viewer.getByRole("status")).toContainText("Photo deleted.");
  await laptop.page.keyboard.press("Escape");
  await expect(roll).toHaveCount(1);
  await expect.poll(() => files(sb), { timeout: 10_000 }).toHaveLength(1);
  await online(iphone.page);
  await expect(iphone.page.locator(".finish-roll .photo-open")).toHaveCount(1, { timeout: 10_000 });
  expect(await album(iphone.page)).toBe(1);
  await iphone.page.waitForTimeout(2500);
  expect(await files(sb), "the phone doesn't send it back").toHaveLength(1);
});

test("taken with no signal, the page reloaded, the walk picked up again: every photo gets there, on its own walk", async ({ browser }) => {
  const sb = await socialDb(), { page, flags } = await phone(browser, sb, ME);
  await walkWithPhotos(page, ["#2f6f8f"]);
  await button(page, "Keep them").click();
  await expect.poll(() => files(sb), { timeout: 10_000 }).toHaveLength(1);
  flags.offline = true;
  await page.evaluate(() => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false }));
  await walkWithPhotos(page, ["#c46a3a"], { end: false });
  await page.reload(); // the phone dropped the page mid-walk
  await button(page, "Resume walk").click();
  await endWalk(page);
  expect(await album(page)).toBe(2);
  expect(await files(sb)).toHaveLength(1);
  flags.offline = false;
  await online(page);
  await expect.poll(() => files(sb), { timeout: 15_000 }).toHaveLength(2);
  await expect.poll(async () => new Set((await memories(sb)).map(value => value.walk)).size, "two times on the same walk, a photo each").toBe(2);
});

test("not now keeps them here; Settings turns it on, and off again only after saying what goes", async ({ browser }) => {
  const sb = await socialDb(), { page } = await phone(browser, sb, ME);
  await walkWithPhotos(page);
  await button(page, "Not now").click();
  await expect(page.locator(".keep-photos")).toHaveText("Your photos stay in this browser. You can change that in Settings.");
  await button(page, "Done").click();
  let sheet = await settings(page);
  await shot(page, "settings-off");
  await clean(page, "the page in Settings");
  expect(await files(sb)).toEqual([]);
  await sheet.getByRole("button", { name: "In my account" }).click();
  await expect(sheet.getByRole("status")).toHaveText("1 photo in your account.", { timeout: 10_000 });

  const laptop = await phone(browser, sb, ME); // has none of its own
  sheet = await settings(laptop.page);
  await sheet.getByRole("button", { name: "In this browser" }).click();
  const sure = sheet.getByRole("group", { name: "Delete from my account" });
  await expect(sure).toContainText("This deletes 1 photo from your account. Each phone keeps the ones taken on it. One isn’t in this browser, so save it first.");
  await shot(laptop.page, "settings-turn-off");
  await clean(laptop.page, "turning it off");
  const [saved] = await Promise.all([laptop.page.waitForEvent("download"), sure.getByRole("button", { name: "Save 1 photo" }).click()]);
  expect(saved.suggestedFilename()).toBe("ontheway-1.jpg");
  await sure.getByRole("button", { name: "Delete from my account" }).click();
  await expect.poll(() => files(sb), { timeout: 10_000 }).toEqual([]);
  await online(page);
  await page.waitForTimeout(2500);
  expect(await album(page), "the phone that took it keeps it").toBe(1);
  expect(await files(sb), "and doesn't send it again").toEqual([]);
});

test("signing out asks about photos only this browser has, never about ones the account has", async ({ browser }) => {
  const sb = await socialDb(), { page } = await phone(browser, sb, ME);
  await walkWithPhotos(page);
  await button(page, "Not now").click();
  await button(page, "Done").click();
  await nav(page, "Settings").click();
  await button(page, "Sign out").click();
  await expect(page.getByText("A photo from your walks is kept only in this browser. Save it before you sign out.")).toBeVisible({ timeout: 10_000 });
  await button(page, "Cancel").click();
  await page.getByRole("button", { name: /^Walk photos/ }).click();
  await page.getByRole("button", { name: "In my account" }).click();
  await expect(page.getByRole("dialog", { name: "Walk photos" }).getByRole("status")).toHaveText("1 photo in your account.", { timeout: 10_000 });
  await page.keyboard.press("Escape");
  await button(page, "Sign out").click();
  await expect(page.getByText("Signed out. Your walks are in your account.")).toBeVisible({ timeout: 10_000 });
  expect(await files(sb)).toHaveLength(1);
  expect(await album(page)).toBe(0);
});

for (const [answer, sent] of [["Keep them", 1], ["Not now", 0]]) test(`a walk deleted says its photos go with it, and they do (${answer})`, async ({ browser }) => {
  const sb = await socialDb(), { page } = await phone(browser, sb, ME);
  await walkWithPhotos(page);
  await button(page, answer).click();
  await expect.poll(() => files(sb), { timeout: 10_000 }).toHaveLength(sent);
  await button(page, "Done").click();
  await nav(page, "Me").click();
  await page.locator(".profile-page .feed-list").getByRole("button", { name: /Esplanade Sunset Loop/ }).first().click();
  await button(page, "Remove from your history").click();
  await expect(page.locator(".confirm-step, .activity-delete-confirm").first()).toContainText("Photos taken on the way are deleted too.");
  await button(page, "Remove").click();
  await expect.poll(() => files(sb), { timeout: 10_000 }).toEqual([]);
  await expect.poll(() => album(page)).toBe(0);
});
