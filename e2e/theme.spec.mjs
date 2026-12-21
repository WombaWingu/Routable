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

// iOS 26 doesn't take the status bar colour from theme-color: WebKit (LocalFrameView::fixedContainerEdges) hit-tests
// 4px inside the top edge at its centre, ignoring pointer-events and anything not fixed or sticky, and uses the one
// background colour between that element and its fixed or sticky box, which must span the width and be over 10px deep.
// On the live map that chain ended in Google's grey map div, so the bar stayed light under every theme (20 Dec).
function topEdge() {
  const all = document.createElement("style");
  all.textContent = "*{pointer-events:auto!important}";
  document.head.append(all);
  const stack = document.elementsFromPoint(innerWidth / 2, 4);
  all.remove();
  const pinnedBox = el => {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      if (/fixed|sticky/.test(getComputedStyle(e).position)) return e;
    }
    return null;
  };
  const hit = stack.find(pinnedBox);
  if (!hit) return null;
  const box = pinnedBox(hit), colours = new Set();
  for (let e = hit; e; e = e.parentElement) {
    const colour = getComputedStyle(e).backgroundColor;
    if (!/^transparent$|^rgba\(.*, 0\)$/.test(colour)) colours.add(colour);
    if (e === box) break;
  }
  const { width, height } = box.getBoundingClientRect();
  return { spansWidth: width >= 0.9 * (innerWidth - 8), deep: height > 10, colours: [...colours] };
}
const bar = theme => ({ spansWidth: true, deep: true,
  colours: [`rgb(${THEME_COLOR[theme].match(/\w\w/g).map(pair => parseInt(pair, 16)).join(", ")})`] });

for (const [choice, scheme] of [["dark", "light"], ["light", "dark"]]) {
  const other = choice === "dark" ? "light" : "dark";
  test(`${choice} on a ${scheme} phone: the bar iOS samples above the map is ${choice}, and follows a switch`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(([key, value]) => {
      localStorage.setItem("routable-guest-mode", "1");
      localStorage.setItem(key, value);
    }, [THEME_KEY, choice]);
    await page.goto("/");
    await expect(page.locator(".map-panel .map")).toBeVisible();
    // the mock map has no Google div: add one as Google paints it, grey unless told otherwise
    await page.evaluate(() => {
      const google = document.createElement("div");
      google.style.cssText = "position: absolute; inset: 0; z-index: 9; background-color: rgb(229, 227, 223)";
      document.querySelector(".map-panel .map").append(google);
    });
    // the bar is the Find a walk sheet's shade, so the sheet pulled up to the top runs straight into it (20 Dec)
    const sheet = () => page.locator(".bottom-sheet").evaluate(element => getComputedStyle(element).backgroundColor);
    expect(await page.evaluate(topEdge)).toEqual(bar(choice));
    expect(bar(choice).colours).toEqual([await sheet()]);
    await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, other); // as Appearance does
    expect(await page.evaluate(topEdge)).toEqual(bar(other));
    expect(bar(other).colours).toEqual([await sheet()]);
    // pulled past either end, the sheet stops: a bounce would show the empty page behind it
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY)).toBe("none");
  });
}

// the sign-in screen is the dark harbor in either theme, so its bar carries on the harbor, not the theme
for (const scheme of ["light", "dark"]) {
  test(`on a ${scheme} phone the welcome screen's bar carries on its dark harbor`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await expect(page.locator("#welcome-title")).toBeVisible();
    const harbor = await page.locator("main.welcome").evaluate(main => getComputedStyle(main).backgroundColor);
    expect(await page.evaluate(topEdge)).toEqual({ spansWidth: true, deep: true, colours: [harbor] });
  });
}
