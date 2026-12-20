// Usage data in a build without NEXT_PUBLIC_ANALYTICS=on, as every dev, preview and e2e build is (playwright.config.mjs's
// first server): nothing is ever sent (docs/designs/2026-12-19-p0-analytics-foundation.md §5). The build that sends is
// e2e/usage.spec.mjs's.
import { expect, test } from "./test.mjs";

const USAGE = /\/rest\/v1\/(rpc\/(log_events|forget_my_analytics)|analytics_installs)/;
const watch = page => { const asked = []; page.on("request", request => { if (USAGE.test(request.url())) asked.push(request.url()); }); return asked; };

test("the link's tester code and team flag are kept and leave the address bar, and nothing is sent", async ({ page }) => {
  const asked = watch(page);
  await page.goto("/?tester=abcdefghij&internal=1");
  await expect(page.getByRole("button", { name: "See the walks" })).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  expect(await page.evaluate(() => [localStorage.getItem("rt2:tester"), localStorage.getItem("rt2:internal")])).toEqual(["abcdefghij", "1"]);
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:q"))).toBeNull();
  expect(asked).toEqual([]);
});
