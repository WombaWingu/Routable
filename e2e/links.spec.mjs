import { test, expect } from "./test.mjs";
import { fakeSupabase } from "./fake-supabase.mjs";
// Links at load (review 2026-12-19: D3, N5). Your own walk's page has its id in the address bar, so a reload reopens it;
// a friend's link that can't open never hides the walk you're on.
test.use({ viewport: { width: 390, height: 844 } });

const stops = [{ id: "a", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "b", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
const seed = (page, profile, session = null) => page.addInitScript(([stored, walking]) => {
  if (sessionStorage.getItem("seeded")) return; // a reload keeps what the app wrote since
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("routable-guest-mode", "1");
  localStorage.setItem("routable-profile", JSON.stringify(stored));
  if (walking) localStorage.setItem("routable.walkSession.v1.guest", JSON.stringify({ ...walking, at: Date.now() }));
}, [profile, session]);

test("D3: a reload on a friend's walk you saved for later opens it again", async ({ page }) => {
  await seed(page, { customWalks: [{ id: "saved:8a6f", title: "Harbor afternoon", area: "Downtown", category: "Custom walk", symbol: "route",
    description: "Saved from a shared link.", stops, path: stops.map(stop => stop.point) }] });
  await page.goto("/");
  await page.getByRole("button", { name: /^Harbor afternoon/ }).first().click();
  await expect(page).toHaveURL(/[?&]walk=saved(%3A|:)8a6f/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Harbor afternoon" }).first()).toBeVisible();
  await expect(page.getByText("That walk link doesn’t match any walk")).toHaveCount(0);
});

const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11";
const inProgress = { walkId: "freedom-trail-lite", step: 1, arrived: false, skipped: [], run: null };
const suggested = { walkId: "preview:common", step: 1, arrived: false, skipped: [], run: null,
  walk: { id: "preview:common", title: "Common to the Wharf", area: "Downtown", category: "Suggested walk", symbol: "route", description: "", stops } };
for (const why of ["stopped", "failing"]) {
  for (const [what, session, title] of [["a catalogue walk", inProgress, "Freedom Trail Lite"], ["a suggested walk", suggested, "Common to the Wharf"]]) {
    test(`N5: a ${why} share link opened mid-walk still offers ${what} in progress`, async ({ page }) => {
      await fakeSupabase(page, { rpcs: { walk_share_by_link: () => [] } }); // stopped: the share comes back empty
      if (why === "failing") await page.route(/walk_share_by_link/, route => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
      await seed(page, {}, session);
      await page.goto(`/?share=${SHARE}`);
      await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible();
      await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
    });
  }
}
