import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./test.mjs";

// WCAG 2.1 A/AA on every main surface, light and dark. The map canvas is third-party tiles, not ours: excluded.
const surfaces = {
  welcome: async page => { await page.goto("/"); },
  home: async page => { await page.goto("/"); await page.getByRole("button", { name: "See the walks" }).click(); },
  walk: async page => { await page.goto("/?walk=esplanade-sunset-loop"); },
  walking: async page => { await page.goto("/?walk=esplanade-sunset-loop"); await page.getByRole("button", { name: "Start walk" }).click(); },
  profile: async page => { await page.goto("/"); await page.getByRole("button", { name: "See the walks" }).click(); await page.getByRole("button", { name: "Me", exact: true }).click(); },
  feed: async page => { await page.goto("/"); await page.getByRole("button", { name: "See the walks" }).click(); await page.getByRole("button", { name: /^Feed/ }).click(); },
  // a place field with its results showing (QA N7)
  "log a past walk": async page => { await surfaces.profile(page); await page.getByRole("button", { name: "Log a past walk" }).click();
    await page.locator(".log-place-search input").first().fill("Boston Common"); await expect(page.locator(".log-place-results button").first()).toBeVisible(); },
};

for (const scheme of ["light", "dark"]) for (const [name, open] of Object.entries(surfaces)) {
  test(`${name}, ${scheme}: no WCAG A/AA violations`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await open(page);
    await page.waitForTimeout(600);
    await expect(page.locator(".opening")).toBeHidden();
    await page.waitForFunction(() => document.getAnimations().every(run => run.playState !== "running" || run.effect.getComputedTiming().iterations === Infinity)); // half faded in, the welcome's words have no contrast yet
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .exclude(".leaflet-tile-pane").exclude(".map-tiles").analyze();
    const summary = violations.map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`);
    expect(summary).toEqual([]);
  });
}
