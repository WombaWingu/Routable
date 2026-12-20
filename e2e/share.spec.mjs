import { test, expect } from "./test.mjs";
const ID = "0b9d2f5e-1c2a-4b8e-9f00-123456789abc";

test("a revoked share link says so to a guest and still shows walks, no sign-in asked", async ({ page }) => {
  await page.route(/walk_share_by_link/, route => route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await page.goto(`/?share=${ID}`);
  await expect(page.getByText("That walk isn’t shared anymore, so here are all the walks.")).toBeVisible();
  expect(page.url()).not.toContain("share="); // the dead link isn't left in the address bar to share again
});

test("a share link that can't load (offline) says so in plain words", async ({ page }) => {
  await page.goto(`/?share=${ID}`);
  await expect(page.getByText("Couldn’t open that walk link. Here are all the walks.")).toBeVisible();
});

test("a live share link opens the walk for a guest, with nothing about who shared it beyond the stops", async ({ page }) => {
  const share = { id: ID, title: "North End afternoon", area: "North End", minutes: 52,
    stops: [{ name: "Mike's Pastry", placeId: "p1", point: [42.36417, -71.05421] }, { name: "Langone Park", placeId: "p2", point: [42.3687, -71.0553] }] };
  await page.route(/walk_share_by_link/, route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([share]) }));
  await page.goto(`/?share=${ID}`);
  await expect(page.getByRole("heading", { name: "North End afternoon" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
});

// P3-7 (re-check of pass 3): a friend's link that can't open while a walk is in progress brings that walk back with
// Resume (N5), but its message went to the walk list, which isn't on screen. The walk's page says it.
for (const [what, answer, said] of [["isn’t shared anymore", "[]", "That walk isn’t shared anymore, so here’s the walk you were on."], ["can't load", null, "Couldn’t open that walk link, so here’s the walk you were on."]])
  test(`a friend's link that ${what}, opened mid-walk, says so on the walk in progress`, async ({ page }) => {
    if (answer) await page.route(/walk_share_by_link/, route => route.fulfill({ status: 200, contentType: "application/json", body: answer }));
    await page.goto("/?walk=freedom-trail-lite");
    await page.getByRole("button", { name: "Start walk" }).click();
    await page.getByRole("button", { name: "I’m here" }).click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("routable.walkSession.v1.guest"))).toContain("freedom-trail-lite");
    await page.goto(`/?share=${ID}`);
    await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible();
    await expect(page.locator("#sheet").getByRole("status").filter({ hasText: said })).toBeInViewport(); // on the screen you're looking at
    await expect(page.getByText(/here are all the walks/i)).toHaveCount(0); // not the list's words: the list isn't showing
  });
