import { test, expect } from "./test.mjs";
import { THEME_COLOR, THEME_KEY } from "../lib/theme.mjs";

// A phone paints its status bar with the page's theme colour as the page loads: a colour that's right only once the
// app has started left the bar light above a dark app (20 Dec). This records every data-theme value from the first
// parse, and the theme colour in force at every frame (a paint is what carries it to the status bar), picked as
// browsers pick it: the first theme-color meta whose media matches.
function record([key, choice]) {
  localStorage.setItem("routable-guest-mode", "1"); // past the welcome screen, into the app
  if (choice) localStorage.setItem(key, choice);
  const seen = window.__theme = { themes: [], colors: [] };
  new MutationObserver(records => { for (const r of records) seen.themes.push(r.oldValue); })
    .observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["data-theme"] });
  const sample = () => {
    const now = [...document.querySelectorAll('meta[name="theme-color"]')]
      .find(meta => !meta.media || matchMedia(meta.media).matches)?.content;
    if (now && seen.colors.at(-1) !== now) seen.colors.push(now);
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
}

for (const [choice, scheme, want] of [["dark", "light", "dark"], ["light", "dark", "light"], [null, "dark", "dark"]]) {
  test(`${choice ?? "System"} on a ${scheme} phone: page and status bar are ${want} from the first paint`, async ({ page }) => {
    const errors = [];
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(record, [THEME_KEY, choice]);
    await page.goto("/");
    // the first-paint script sets data-theme once; the app sets it again (even to the same value) when it applies
    await page.waitForFunction(() => window.__theme.themes.length >= 2);
    await expect(page.locator("html")).toHaveAttribute("data-theme", want);
    const seen = await page.evaluate(() => window.__theme);
    const themes = [...seen.themes.filter(Boolean), want];
    expect(themes.every(theme => theme === want), `data-theme went ${themes.join(" → ")}`).toBe(true);
    expect(seen.colors, "every theme colour the status bar could have read").toEqual([THEME_COLOR[want]]);
    expect(errors.filter(text => /hydrat/i.test(text)), "no hydration error from the extra meta").toEqual([]);
  });
}
