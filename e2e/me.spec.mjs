// Me, Your Boston and Settings (docs: DESIGN.md › Me). What's drawn is only what was walked, every page over Me closes with
// Back to where it was opened from, and the choices in Settings hold.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./test.mjs";
import { frames, steps, swiping } from "./frames.mjs";

const stop = (name, point) => ({ id: name, name, point });
const completion = (id, title, area, walked, day, extra = {}) => ({ id, walkId: id, title, area, category: "Sights", completedAt: `${day}T17:00:00.000Z`, miles: 1.2, minutes: 40, stops: walked.length,
  walked, path: walked.map(item => item.point), ...extra });
const harbor = completion("w-harbor", "Harbor and Hanover", "North End", [stop("Christopher Columbus Park", [42.3613, -71.0513]), stop("Paul Revere Mall", [42.3656, -71.0535])], "2026-12-05");
const back = completion("w-back", "Copley and Newbury", "Back Bay", [stop("Copley Square", [42.3499, -71.0765]), stop("Newbury Street", [42.3509, -71.0810])], "2026-11-14");
const PHOTO = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const album = { "w-harbor": { title: "Harbor and Hanover", shots: [1, 2].map(n => ({ photo: PHOTO, at: `2026-12-05T17:0${n}:00.000Z`, point: [42.3656, -71.0535], to: "Paul Revere Mall", run: "w-harbor" })) } };

const open = async (page, { completions = [], photos = {} } = {}, tab = "Me") => {
  await page.addInitScript(({ completions, photos }) => {
    if (localStorage.getItem("routable-guest-mode")) return;
    localStorage.setItem("routable-guest-mode", "1");
    if (completions.length) localStorage.setItem("routable-profile", JSON.stringify({ completions, ranking: [] }));
    localStorage.setItem("routable.walkPhotos.v1", JSON.stringify(photos));
  }, { completions, photos });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: tab, exact: true }).click();
  const dialog = page.locator(".profile-page");
  await expect(dialog).toBeVisible();
  return dialog;
};
const settled = page => page.evaluate(() => Promise.all(document.getAnimations().filter(item => item.effect.getTiming().iterations !== Infinity).map(item => item.finished.catch(() => {}))));

test("on an ordinary visit nothing in Me moves, sixty walks or not", async ({ page }) => {
  await page.addInitScript(() => {
    window.moved = [];
    for (const kind of ["animationstart", "transitionrun"]) document.addEventListener(kind, event => {
      if (event.target.closest?.(".profile-page") && !event.target.matches(".profile-page")) window.moved.push(`${event.target.className?.baseVal ?? event.target.className} ${event.animationName ?? event.propertyName}`); // the page itself arrives
    }, true);
  });
  const sixty = Array.from({ length: 60 }, (_, i) => ({ ...(i % 2 ? harbor : back), id: `w${i}`, completedAt: new Date(Date.UTC(2026, 9, 1 + i)).toISOString() }));
  const me = await open(page, { completions: sixty });
  await expect(me.locator(".your-map li")).toHaveCount(2);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.moved)).toEqual([]);
});

test("Your Boston before any walk: the city, a way to a first walk, and no claim of having been anywhere", async ({ page }) => {
  const me = await open(page);
  await expect(me.getByRole("heading", { name: "Your Boston" })).toBeVisible();
  await expect(me.locator(".your-map li")).toHaveCount(0);
  await expect(me.locator(".hoods")).toHaveCount(0);
  await me.getByRole("button", { name: "Find a walk" }).click();
  await expect(me).toHaveCount(0);
});

test("swiped back from a photo, then from the neighborhood it's in: each is gone at once", async ({ page }) => {
  const me = await open(page, { completions: [harbor, back], photos: album });
  await settled(page);
  await me.locator(".your-map").getByRole("button", { name: "North End" }).click();
  const hood = page.getByRole("dialog", { name: "North End" });
  await hood.locator(".photo-open").first().click();
  await expect(page.locator(".photo-viewer")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.querySelectorAll("dialog[open]").length && document.getAnimations().filter(item => item.playState === "running").length)).toBe(0);
  await page.waitForTimeout(300); // the browser's own steps through its history
  await swiping(page);
  const seen = () => [".photo-viewer", ".neighborhood-page"].map(name => { const box = document.querySelector(name), moved = box?.open && (box.querySelector("img[style], .photo-viewer-stage img") ?? box); return box?.open ? `${getComputedStyle(moved).opacity} ${getComputedStyle(moved).transform}` : "gone"; }).join(", ");
  expect(steps(await frames(page, seen, () => page.goBack(), 500))).toEqual(["1 none, 1 none", "gone, 1 none"]);
  expect(steps(await frames(page, seen, () => page.goBack(), 500))).toEqual(["gone, 1 none", "gone, gone"]);
});

test("Your Boston holds only the neighborhoods walked, and a neighborhood's page has its walks and photographs", async ({ page }) => {
  const me = await open(page, { completions: [harbor, back], photos: album });
  await expect(me.locator(".your-boston-head p")).toHaveText(/^Two walks since November, through /);
  const names = await me.locator(".hood strong").allTextContents();
  expect(names.sort()).toEqual(["Back Bay", "North End"]);
  await settled(page);
  const picture = me.locator(".your-map").getByRole("button", { name: "North End" });
  await picture.click();
  const hood = page.getByRole("dialog", { name: "North End" });
  await expect(hood).toContainText("First walked December 5");
  await expect(hood.locator(".walk-row", { hasText: "Harbor and Hanover" })).toBeVisible();
  await expect(hood).not.toContainText("Copley and Newbury");
  await hood.locator(".photo-open").first().click();
  await expect(page.locator(".photo-viewer")).toBeVisible();
  await page.goBack(); // one Back, one layer
  await expect(page.locator(".photo-viewer")).toHaveCount(0);
  await expect(hood).toBeVisible();
  await page.goBack();
  await expect(hood).toHaveCount(0);
  await expect(me).toBeVisible();
  await expect(picture).toBeFocused();
});

test("a stop skipped is not a neighborhood walked", async ({ page }) => {
  const me = await open(page, { completions: [{ ...harbor, stops: 3 }] });
  await expect(me.locator(".hood strong")).toHaveText(["North End"]);
});

test("Settings: less motion holds after a reload, and it stops what moves", async ({ page }) => {
  const settings = await open(page, { completions: [harbor] }, "Settings");
  await settings.getByRole("group", { name: "Motion" }).getByRole("button", { name: "Less" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
  await page.getByRole("button", { name: "Me", exact: true }).click();
  expect(await page.locator(".your-map li").first().evaluate(el => getComputedStyle(el).animationName)).toBe("none");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("group", { name: "Motion" }).getByRole("button", { name: "System" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-motion", "reduce");
});

test("Settings says only what's true for a guest: no sign out, no blocked list, no invented contact or terms", async ({ page }) => {
  const settings = await open(page, {}, "Settings");
  await expect(settings).toContainText("only this browser can open your walks");
  for (const name of [/Sign out/, /Password/, /Blocked/, /Contact/, /Terms/]) await expect(settings.getByRole("button", { name })).toHaveCount(0);
  await expect(settings.getByRole("link")).toHaveCount(0);
  await settings.getByRole("button", { name: /Your location/ }).click();
  await expect(page.getByRole("dialog", { name: "Your location" })).toContainText("Nobody else can see where you are");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Your location" })).toHaveCount(0);
  await expect(settings.getByRole("button", { name: /Your location/ })).toBeFocused();
});

for (const theme of ["light", "dark"]) test(`Me, a neighborhood and Settings pass axe in ${theme}, and fit 320px`, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(value => localStorage.setItem("routable.theme.v1", value), theme);
  const me = await open(page, { completions: [harbor, back], photos: album });
  const check = async selector => {
    await settled(page);
    const { violations } = await new AxeBuilder({ page }).include(selector).analyze();
    expect(violations.map(item => `${item.id}: ${item.nodes[0].target}`)).toEqual([]);
    expect(await page.locator(selector).evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  };
  await check(".profile-page");
  await me.locator(".hood").first().click();
  await check(".page-sheet-scroll");
  await page.goBack();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await check(".settings-page");
});

test("By month sits right under the neighborhoods, and Settings is five panels that fit at 320 with large text", async ({ page }) => {
  const me = await open(page, { completions: [harbor, back] });
  expect(await me.locator(".hoods").evaluate(element => element.nextElementSibling.querySelector("h3").textContent)).toBe("By month");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.locator(".settings-page");
  await expect(settings.locator("h2")).toHaveText(["Account", "Look and feel", "Privacy and sharing", "Your data", "Help and about"]);
  const color = settings.getByRole("group", { name: "Color" });
  await color.getByRole("button", { name: "Dark" }).click();
  await expect(color.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  expect(await settings.evaluate(page => [...page.querySelectorAll("*")].filter(item => item.getClientRects().length && item.getBoundingClientRect().right > 321 && !item.closest(".sr-only")).length)).toBe(0);
});
