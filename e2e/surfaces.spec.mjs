import { test, shotPath } from "./test.mjs";
// Evidence for the Phase 6 review: each main surface at phone size, light and dark.
const dir = shotPath("2026-12-19-");
for (const scheme of ["light", "dark"]) test(`surfaces, ${scheme}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme });
  const shot = name => page.screenshot({ path: `${dir}${name}-${scheme}.png` });
  await page.goto("/"); await page.waitForTimeout(500); await shot("welcome");
  await page.getByRole("button", { name: "See the walks" }).click(); await page.waitForTimeout(800); await shot("home");
  await page.goto("/?walk=cannoli-showdown"); await page.waitForTimeout(800); await shot("detail");
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    await page.getByRole("button", { name: /^I’m here$/ }).click();
    const finish = page.getByRole("button", { name: "Finish the walk" });
    if (await finish.isVisible()) { await finish.click(); break; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  await page.waitForTimeout(900); await shot("finish");
  await page.goto("/"); await page.getByRole("button", { name: "Me", exact: true }).click(); await page.waitForTimeout(600); await shot("profile");
  await page.getByRole("button", { name: /^Feed/ }).click(); await page.waitForTimeout(600); await shot("feed");
});
