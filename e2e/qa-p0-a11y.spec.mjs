import AxeBuilder from "@axe-core/playwright";
import { test, expect, ITEMS } from "./test.mjs";
import { authKey, cantReach, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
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
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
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
  // The lead's N9 call (Op 18): within 3 s a line that says it's still saving, with nothing to tap; "Couldn't reach your
  // account yet." with Try again only once its tries are spent, about 9.5 s after the finish. Both states are scanned.
  "finish, account unreachable": async (page, scan) => {
    test.setTimeout(60_000);
    await signIn(page);
    await page.route(/\/rest\/v1\//, cantReach);
    await walkAll(page);
    const finishedAt = Date.now();
    const saved = page.locator(".finish-saved");
    await expect(saved).toHaveText("Saved on this phone. Still saving to your account…", { timeout: 4000 });
    expect(Date.now() - finishedAt, "the still-saving line by about 3 s").toBeLessThan(4000);
    await expect(saved.getByRole("button")).toHaveCount(0);
    await scan();
    await expect(saved).toHaveText("Saved on this phone. Couldn’t reach your account yet.Try again", { timeout: ITEMS ? 15_000 : 12_000 });
    const failedAfter = Date.now() - finishedAt;
    expect(failedAfter, "the failure once the tries are spent, about 9.5 s (one record each: about 11 s)").toBeGreaterThan(ITEMS ? 6000 : 8000);
    await expect(saved.getByRole("button", { name: "Try again" })).toBeVisible();
  },
  "Log page, a HEIC refused": async page => {
    await toLogDetails(page);
    await page.locator(".log-photo-picker input[type=file]").setInputFiles([heic, { name: "harbor.png", mimeType: "image/png", buffer: png }]);
    await expect(page.getByRole("img", { name: "Photo 1 of 1" })).toBeVisible();
  },
  "profile picture refused": async page => {
    await signIn(page);
    await page.goto("/");
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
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
    const scan = async () => {
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .exclude(".leaflet-tile-pane").exclude(".map-tiles").analyze();
      expect(violations.map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    };
    await open(page, scan); // a surface with more than one state scans the earlier ones itself
    await page.waitForTimeout(600);
    await scan();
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

for (const scheme of ["light", "dark"]) test(`Undo is readable in the note about your last change, ${scheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Modify", exact: true }).click();
  await page.getByRole("button", { name: /^Remove / }).first().click();
  const { color, background } = await page.getByRole("button", { name: "Undo", exact: true }).evaluate(el => ({ color: getComputedStyle(el).color, background: getComputedStyle(el.parentElement).backgroundColor }));
  expect(ratio(color, background), `${color} on ${background}`).toBeGreaterThanOrEqual(4.5);
});

test.describe("keyboard", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  // changed with the approved ending (durability spec §9.1): the safe choice has the focus, and what's kept has a finish card
  test("End, then End walk, by keyboard alone: focus is on Keep walking, and the finish card names the stop reached", async ({ page }) => {
    await page.goto("/?walk=esplanade-sunset-loop");
    await page.getByRole("button", { name: "Start walk" }).click();
    await page.getByRole("button", { name: "End", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Keep walking", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "End", exact: true })).toBeFocused(); // kept walking: back where you were
    await page.getByRole("button", { name: "I’m here" }).press("Enter");
    await page.getByRole("button", { name: "End", exact: true }).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "End walk", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(".finish h2")).toHaveText(/^You walked to /);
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
