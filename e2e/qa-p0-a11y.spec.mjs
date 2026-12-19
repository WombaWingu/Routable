import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
// QA for fix/p0-integrity (2026-12-19), mocked only: WCAG 2.1 A/AA (axe) and the keyboard path on the surfaces this
// branch changed, light and dark. The map canvas is third-party tiles, not ours: excluded, as in a11y.spec.mjs.

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");
const heic = { name: "IMG_7.HEIC", mimeType: "image/heic", buffer: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic\0\0\0\0mif1heic"), Buffer.alloc(64)]) };
const resumable = page => page.addInitScript(() => localStorage.setItem("routable.walkSession.v1.guest", JSON.stringify({ walkId: "freedom-trail-lite",
  step: 1, arrived: false, skipped: [], run: null, at: Date.now() })));
async function signIn(page) {
  const me = fakeUser("acct-1");
  const sb = await fakeSupabase(page, { account: me });
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  await page.addInitScript(([key, session]) => { localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); }, [authKey, JSON.stringify(sessionFor(me))]);
  return sb;
}
async function walkAll(page) {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    await page.getByRole("button", { name: /^I’m here$/ }).click();
    const done = page.getByRole("button", { name: "Finish the walk" });
    if (await done.isVisible()) { await done.click(); return; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}
async function toLogDetails(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Log a past walk" }).click();
  await page.getByRole("textbox", { name: "Name your walk" }).fill("Harbor loop");
  await page.getByRole("textbox", { name: "1. Starting place" }).fill("Boston Common");
  await page.getByRole("button", { name: /Mock Boston Common/ }).evaluate(el => el.click());
  await page.getByRole("textbox", { name: "2. Next stop" }).fill("Faneuil Hall");
  await page.getByRole("button", { name: /Mock Faneuil Hall/ }).evaluate(el => el.click());
  const details = page.getByRole("button", { name: "Add details" });
  await expect(details).toBeEnabled();
  await details.evaluate(el => el.click());
  await expect(page.getByRole("heading", { name: "Add walk details" })).toBeVisible();
}

const surfaces = {
  "walk page with Resume": async page => { await resumable(page); await page.goto("/?walk=freedom-trail-lite"); await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible(); },
  "Resume at 320×568, 200% text": async page => {
    await page.setViewportSize({ width: 320, height: 568 });
    await resumable(page); await page.goto("/?walk=freedom-trail-lite");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible();
  },
  "End's confirm": async page => {
    await page.goto("/?walk=esplanade-sunset-loop");
    await page.getByRole("button", { name: "Start walk" }).click();
    await page.getByRole("button", { name: "End", exact: true }).click();
    await expect(page.getByRole("button", { name: "End walk", exact: true })).toBeVisible();
  },
  "walk-ended toast": async page => {
    await page.goto("/?walk=esplanade-sunset-loop");
    await page.getByRole("button", { name: "Start walk" }).click();
    await page.getByRole("button", { name: "End", exact: true }).click();
    await page.getByRole("button", { name: "End walk", exact: true }).click();
    await expect(page.locator(".arrival-toast")).toBeVisible();
  },
  "finish, account unreachable": async page => {
    await signIn(page);
    await page.route(/\/rest\/v1\//, route => route.abort("internetdisconnected"));
    await walkAll(page);
    await expect(page.locator(".finish-saved")).toContainText("Couldn’t reach your account", { timeout: 3500 });
  },
  "Log page, a HEIC refused": async page => {
    await toLogDetails(page);
    await page.locator(".log-photo-picker input[type=file]").setInputFiles([heic, { name: "harbor.png", mimeType: "image/png", buffer: png }]);
    await expect(page.getByRole("img", { name: "Photo 1 of 1" })).toBeVisible();
  },
  "profile picture refused": async page => {
    await signIn(page);
    await page.goto("/");
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
    await page.getByRole("button", { name: "Edit profile" }).click();
    await page.locator(".profile-avatar-upload input[type=file]").setInputFiles(heic);
    await expect(page.getByRole("alert").filter({ hasText: /HEIC/ })).toBeVisible();
  },
  "Delete walk confirm": async page => {
    const stops = [{ id: "a", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "b", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
    await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); },
      { id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", outingId: null, description: "x", stops, path: stops.map(s => s.point) });
    await page.goto("/");
    await page.getByRole("button", { name: /^Harbor Your walk/ }).click();
    await page.getByRole("button", { name: "Delete walk" }).click();
    await expect(page.getByRole("button", { name: /^Delete$/ })).toBeVisible();
  },
};

for (const scheme of ["light", "dark"]) for (const [name, open] of Object.entries(surfaces)) {
  test(`QA a11y: ${name}, ${scheme}: no WCAG A/AA violations`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await open(page);
    await page.waitForTimeout(600);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .exclude(".leaflet-tile-pane").exclude(".map-tiles").analyze();
    expect(violations.map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
}

// WCAG contrast of the danger fills' text, measured rather than read off the tokens
const ratio = (fg, bg) => {
  const lum = rgb => { const [r, g, b] = rgb.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
};
for (const scheme of ["light", "dark"]) test(`QA contrast: Delete's danger fill is readable, ${scheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme });
  await surfaces["Delete walk confirm"](page);
  const button = page.getByRole("button", { name: /^Delete$/ });
  const { color, background } = await button.evaluate(el => ({ color: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor }));
  expect(ratio(color, background), `${color} on ${background}`).toBeGreaterThanOrEqual(4.5);
});

test.describe("keyboard", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("End, then End walk, by keyboard alone: the walk ends and the toast names the stop", async ({ page }) => {
    await page.goto("/?walk=esplanade-sunset-loop");
    await page.getByRole("button", { name: "Start walk" }).click();
    await page.getByRole("button", { name: "End", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "End walk", exact: true })).toBeFocused(); // the same button, now asking
    await page.keyboard.press("Enter");
    await expect(page.locator(".arrival-toast span")).toHaveText(/^Walk ended at /);
  });

  test("Log page: Add photos and each Remove photo N are reachable by Tab and say what they do", async ({ page }) => {
    await toLogDetails(page);
    await page.locator(".log-photo-picker input[type=file]").setInputFiles([{ name: "a.png", mimeType: "image/png", buffer: png }, { name: "b.png", mimeType: "image/png", buffer: png }]);
    await expect(page.getByRole("img", { name: "Photo 2 of 2" })).toBeVisible();
    const reached = [];
    await page.locator(".log-photo-picker input[type=file]").focus();
    reached.push(await page.evaluate(() => document.activeElement?.type));
    for (let i = 0; i < 2; i++) { await page.keyboard.press("Tab"); reached.push(await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))); }
    expect(reached).toEqual(["file", "Remove photo 1", "Remove photo 2"]);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("img", { name: "Photo 1 of 1" })).toBeVisible();
  });
});
