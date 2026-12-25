import { test, expect, keptHere } from "./test.mjs";
import { fakeSupabase } from "./fake-supabase.mjs";
// R7: a walk in progress comes back after a reload or a reopened tab, wherever it came from (H2, review 2026-12-19).
test.use({ viewport: { width: 390, height: 844 } });

const session = page => page.evaluate(() => JSON.parse(localStorage.getItem("routable.walkSession.v1.guest") ?? "null"));
async function walkToStop2(page) {
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  const next = page.getByRole("button", { name: /^Walk to / });
  const stop2 = (await next.getAttribute("aria-label") ?? await next.textContent()).replace(/^Walk to (next stop, )?/, "");
  await next.click();
  await expect.poll(() => session(page).then(saved => saved?.step)).toBe(1);
  return stop2;
}
async function reloadAndResume(page, walkId) {
  await page.reload();
  await page.getByRole("button", { name: "Resume walk" }).click();
  await expect(page.getByRole("button", { name: "End" })).toBeVisible();
  await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible(); // on the way to stop 2, as before the reload
  expect(await session(page)).toMatchObject({ walkId, step: 1 });
}

test("a suggested walk (Pick a place) in progress comes back after a reload, and Resume restores it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.getByRole("button", { name: /^To Faneuil Hall/ }).click();
  const title = await page.locator("#walk-title").first().textContent();
  const stop2 = await walkToStop2(page);
  const { walkId } = await session(page);
  expect(walkId).toMatch(/^preview:/);
  await reloadAndResume(page, walkId);
  await expect(page.getByText(stop2).first()).toBeAttached();
  expect((await session(page)).walk.title).toBe(title);
});

test("a premade walk in progress is offered back at once, while the list of walks is still on its way", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  const stop2 = await walkToStop2(page);
  let answer;
  const late = new Promise(done => { answer = done; });
  await page.route("**/routes.json", async route => { await late; await route.continue(); });
  await page.goto("/");
  await page.getByRole("button", { name: "Resume walk" }).click({ timeout: 5000 });
  await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
  const came = page.waitForResponse("**/routes.json");
  answer();
  await (await came).finished(); // the list came, behind the walk
  await page.waitForTimeout(500);
  await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible(); // and the walk goes on where it was
  await expect(page.getByText(stop2).first()).toBeAttached();
  expect(await session(page)).toMatchObject({ walkId: "esplanade-sunset-loop", step: 1 });
});

for (const [how, back] of [["Back", page => page.goBack()], ["All walks", page => page.getByRole("button", { name: "All walks" }).click()]])
  test(`${how}, before the list of walks has come after a reload: you stay on the list when it does`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
    await page.goto("/");
    await page.locator('.route-card[data-walk="esplanade-sunset-loop"]').click();
    await walkToStop2(page);
    let answer;
    const late = new Promise(done => { answer = done; });
    await page.route("**/routes.json", async route => { await late; await route.continue(); });
    await page.reload();
    await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible();
    await back(page);
    await expect(page.locator("#walk-title")).toHaveCount(0);
    const came = page.waitForResponse("**/routes.json");
    answer();
    await (await came).finished();
    await expect(page.locator(".route-card").first()).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.locator("#walk-title")).toHaveCount(0);
    await expect(page).not.toHaveURL(/walk=/);
  });

const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11";
const share = { id: SHARE, title: "Harbor afternoon", area: "Downtown", minutes: 25,
  stops: [{ placeId: "ChIJszVjRqJw44kR4cN4jvmDeEg", name: "Long Wharf", point: [42.3601, -71.0505] },
    { placeId: "ChIJPw35rvp544kRmrF_tPSFoiI", name: "Christopher Columbus Park", point: [42.3615, -71.051] },
    { placeId: "ChIJJ6Im5Jhw44kRap5Y5x2_XJw", name: "Paul Revere Mall", point: [42.3657, -71.0526] }] };

test("a walk opened from a friend's share link comes back after a reload, and Resume restores it", async ({ page }) => {
  await fakeSupabase(page, { rpcs: { walk_share_by_link: ({ share_id }) => share_id === SHARE ? [share] : [] } });
  await page.goto(`/?share=${SHARE}`);
  await expect(page.getByRole("heading", { name: "Harbor afternoon" }).first()).toBeVisible();
  expect(await walkToStop2(page)).toBe("Christopher Columbus Park");
  await reloadAndResume(page, `share:${SHARE}`);
  await expect(page.getByText("Christopher Columbus Park").first()).toBeAttached();
});

test("a session whose walk can't come back is cleared once the walks have loaded", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("routable.walkSession.v1.guest", JSON.stringify({ walkId: "a-walk-that-is-gone", step: 1, arrived: false, skipped: [], run: null, at: Date.now() }));
  });
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click(); // a first visit starts on the welcome
  await expect.poll(() => session(page)).toBeNull();
});

// L1 (review 2026-12-19): a friend's link opened mid-walk lost to the walk in progress in 3 of 10 runs. The restore
// read the link from the address bar after the share handler had cleared it, so it chose the walk in progress whenever
// that walk was ready first. Holding the share back makes that order certain: the walk in progress must never show.
test("a friend's share link opened while a walk is on opens the friend's walk, never the walk in progress", async ({ page }) => {
  await fakeSupabase(page, { rpcs: { walk_share_by_link: ({ share_id }) => share_id === SHARE ? [share] : [] } });
  await page.route(/walk_share_by_link/, async route => { await new Promise(done => setTimeout(done, 1500)); await route.fallback(); });
  await page.addInitScript(() => {
    localStorage.setItem("routable.walkSession.v1.guest", JSON.stringify({ walkId: "freedom-trail-lite", step: 1, arrived: false,
      skipped: [], run: { activityId: "run-1", startedAt: new Date().toISOString() }, at: Date.now() }));
    window.__seen = []; // every walk page title the sheet shows, in order
    new MutationObserver(() => {
      const title = document.querySelector("#sheet h1, #sheet h2")?.textContent ?? null;
      if (window.__seen.at(-1) !== title) window.__seen.push(title);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await page.goto(`/?share=${SHARE}`);
  await expect(page.getByRole("heading", { name: "Harbor afternoon" }).first()).toBeVisible();
  const seen = await page.evaluate(() => window.__seen);
  expect(seen.filter(title => /Freedom Trail/.test(title ?? ""))).toEqual([]);
  expect((await session(page)).walkId).toBe("freedom-trail-lite"); // still kept for Resume on its own page
});

// M4 (review 2026-12-19): at 320×568 with 200% text, Resume was pushed off-screen while "Start over" stayed. Resume must
// be on screen and come first; the bar wraps instead of clipping.
test.describe("320×568, 200% text", () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test("after a reload, Resume walk is on screen and comes before Start over", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("routable.walkSession.v1.guest", JSON.stringify({ walkId: "freedom-trail-lite",
      step: 1, arrived: false, skipped: [], run: { activityId: "run-1", startedAt: new Date().toISOString() }, at: Date.now() })));
    await page.goto("/?walk=freedom-trail-lite");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const resume = page.getByRole("button", { name: "Resume walk" });
    const startOver = page.getByRole("button", { name: "Start over" });
    await expect(resume).toBeVisible();
    await page.waitForTimeout(400); // the sheet settles after the text grows
    const [r, s] = [await resume.boundingBox(), await startOver.boundingBox()];
    const onScreen = box => box.x >= 0 && box.y >= 0 && box.x + box.width <= 320 && box.y + box.height <= 568;
    expect(onScreen(r), `Resume ${JSON.stringify(r)}`).toBe(true);
    expect(onScreen(s), `Start over ${JSON.stringify(s)}`).toBe(true);
    expect(await resume.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Resume's words aren't clipped").toBe(true);
    expect(r.y + r.height <= s.y + 1 || r.y < s.y, "stacked: Resume above Start over").toBe(true);
    const order = await page.locator(".plan-bar button").allInnerTexts();
    expect(order.indexOf("Resume walk")).toBeLessThan(order.indexOf("Start over")); // read and focused first
  });
});

// O1 (re-review 2026-12-19): at 390 with 200% text Resume walk was the narrower button, on two lines, beside a one-line
// Start over. The main action is never the smaller one: side by side it's the wider, and stacked both are full width.
for (const [width, height, textSize] of [[390, 844, 100], [390, 844, 200], [320, 568, 200]]) {
  test(`${width}px, ${textSize}% text: Resume walk is never narrower than Start over`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.setItem("routable.walkSession.v1.guest", JSON.stringify({ walkId: "freedom-trail-lite",
      step: 1, arrived: false, skipped: [], run: null, at: Date.now() })));
    await page.goto("/?walk=freedom-trail-lite");
    if (textSize !== 100) await page.addStyleTag({ content: `html { font-size: ${textSize}% !important; }` });
    const resume = page.getByRole("button", { name: "Resume walk" });
    await expect(resume).toBeVisible();
    await page.waitForTimeout(400);
    const [r, s] = [await resume.boundingBox(), await page.getByRole("button", { name: "Start over" }).boundingBox()];
    expect(r.width, `Resume ${JSON.stringify(r)}, Start over ${JSON.stringify(s)}`).toBeGreaterThanOrEqual(s.width - 1);
    if (r.width > s.width + 1) expect(Math.abs(r.y - s.y), "side by side when Resume is wider").toBeLessThan(2);
  });
}

// N2, N3, N10 (re-review 2026-12-19): a resumed walk records what it would have without the reload.
const profileOf = page => keptHere(page);
async function finishWalk(page) {
  for (;;) {
    const finish = page.getByRole("button", { name: "Finish the walk" });
    if (await finish.isVisible()) { await finish.click(); return; }
    const here = page.getByRole("button", { name: /^I’m here$/ });
    if (await here.isVisible()) { await here.click(); continue; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}

test("N2: a suggested walk resumed after a reload records its route's distance, as it would have without the reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.getByRole("button", { name: /^To Faneuil Hall/ }).click();
  const miles = Number((await page.locator(".plan-meta").first().textContent()).match(/([\d.]+) mi walk/)[1]);
  await walkToStop2(page);
  const { walk: kept } = await session(page);
  expect(kept.path?.length).toBeGreaterThan(1); // its route's line (the mock's line runs stop to stop)
  await page.reload();
  await expect(page.locator(".plan-meta").first()).toContainText(`${miles} mi walk`); // the same walk page as before
  await page.getByRole("button", { name: "Resume walk" }).click();
  await finishWalk(page);
  await expect(page.locator(".finish-saved")).toBeVisible();
  const [done] = (await profileOf(page)).completions;
  expect(done.miles).toBe(miles);
  expect(done.path).toEqual(kept.path);
});

// N10 (still counted as a link walk) is walk_started.origin now, in e2e/usage.spec.mjs: the walk log isn't written (wiring commit 9).
test("N2, N3: a friend's link walk resumed after a reload keeps its length and its heart saves it; no walk log is written", async ({ page }) => {
  const writes = [];
  await fakeSupabase(page, { rpcs: { walk_share_by_link: ({ share_id }) => share_id === SHARE ? [share] : [] } });
  await page.route(/\/rest\/v1\/walk_events/, route => { writes.push(route.request().method()); return route.fulfill({ status: 201, body: "" }); });
  await page.goto(`/?share=${SHARE}`);
  await expect(page.getByText(/25 min with stops/).first()).toBeVisible();
  await walkToStop2(page);
  await page.reload();
  await expect(page.getByText(/25 min with stops/).first()).toBeVisible(); // N2: durationMin kept
  await page.getByRole("button", { name: "Add Harbor afternoon to favorites" }).click();
  await expect.poll(() => profileOf(page).then(profile => (profile.customWalks ?? []).map(walk => walk.id))).toEqual([`saved:${SHARE}`]); // N3
  await page.getByRole("button", { name: "Resume walk" }).click();
  await finishWalk(page);
  expect(writes).toEqual([]);                                   // the start, long before, wrote one until wiring commit 9
});

// P3-8 (re-check of pass 3): a Pick a place walk set no origin of its own, so it took the previous walk's ("link"
// here, "catalogue" by default). It's a suggestion in its kept session; in the usage data, walk_started.origin
// (e2e/usage.spec.mjs), since the walk log isn't written (wiring commit 9).
test("P3-8: a Pick a place walk opened after a link walk is counted as a suggestion", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop"); // a link walk first
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await page.getByRole("button", { name: "All walks" }).click();
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.getByRole("button", { name: /^To / }).first().click();
  await walkToStop2(page);
  expect((await session(page)).origin).toBe("suggestion");
});

// Phones throw a tab away and load it again when you come back. The entries of what was open are still in its history then, so one Back
// still closes one layer and the next one leaves the app; and the list is where you left it.
const suggested = async page => {
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.getByRole("button", { name: /^To Faneuil Hall/ }).click();
};
const esplanade = page => page.locator('.route-card[data-walk="esplanade-sunset-loop"]').click();
const onList = page => expect(page.locator("#walk-title")).toHaveCount(0);
for (const [what, open, shown, backs] of [
  ["a walk's page", esplanade, page => expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop"), 1],
  ["a sheet over a walk's page", async page => { await esplanade(page); await page.getByRole("button", { name: "Pick a day", exact: true }).click(); await expect(page.getByRole("dialog")).toBeVisible(); },
    page => expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop"), 1],
  ["Me", page => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me" }).click(), onList, 0],
  ["a walk in progress", async page => { await esplanade(page); await walkToStop2(page); }, page => expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible(), 1],
  ["a suggested walk in progress", async page => { await suggested(page); await walkToStop2(page); }, page => expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible(), 1],
  ["the editor", async page => { await esplanade(page); await page.getByRole("button", { name: "Modify" }).click(); await expect(page.locator(".plan-bar").getByRole("button", { name: "Cancel" })).toBeVisible(); },
    page => expect(page.locator(".plan-bar").getByRole("button", { name: "Cancel" })).toBeVisible(), 2],
]) test(`after a reload with ${what} open, one Back closes one layer, and the next leaves the app`, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
  await page.goto("about:blank");
  await page.goto("/");
  await expect(page.locator(".route-card").first()).toBeVisible();
  await open(page);
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.locator(".route-card, #walk-title, .plan-bar").first()).toBeVisible();
  await shown(page);
  await page.waitForTimeout(500);
  for (let left = backs; left; left--) {
    await page.goBack();
    if (left > 1) await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop"); else await onList(page);
    await page.waitForTimeout(300);
  }
  await expect(page).not.toHaveURL(/walk=/);
  await page.goBack();
  expect(page.url()).toBe("about:blank");
});
const atCard = page => page.evaluate(() => Math.round(document.activeElement.closest(".route-card")?.getBoundingClientRect().top ?? -1));
for (const [what, before, meanwhile] of [
  ["", async () => {}, page => page.reload()],
  [", without the search you had", page => page.getByRole("searchbox", { name: "Search walks and places" }).fill("garden"), page => page.reload()],
  [", under the day you've given it", async () => {}, async page => {
    await page.getByRole("button", { name: "Pick a day", exact: true }).click();
    await page.locator(".day-chips").first().getByRole("button").nth(1).click();
    await page.getByRole("button", { name: "Save the day" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }],
]) test(`${what.includes("day") ? "" : "after a reload, "}Back finds the list where you left it, on the same card${what}; Forward, the walk`, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
  await page.goto("/");
  await expect(page.locator(".route-card").first()).toBeVisible();
  await before(page);
  await page.waitForTimeout(800);
  const card = page.locator(".route-card").nth(3), id = await card.getAttribute("data-walk");
  await card.evaluate(el => window.scrollTo({ top: scrollY + el.getBoundingClientRect().top - 300, behavior: "instant" }));
  await page.waitForTimeout(400);
  const left = Math.round((await card.boundingBox()).y);
  await card.click();
  await expect(page).toHaveURL(new RegExp(`walk=${id}`));
  await page.waitForTimeout(500);
  await meanwhile(page);
  await expect(page.locator("#walk-title")).toBeVisible();
  await page.waitForTimeout(500);
  await page.goBack();
  await onList(page);
  await expect(page.locator(`.route-card[data-walk="${id}"]`)).toBeFocused();
  await expect.poll(async () => Math.abs(await atCard(page) - left)).toBeLessThanOrEqual(2);
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`walk=${id}`));
  await expect(page.locator("#walk-title")).toBeVisible();
});

// The sheet you closed leaves its entry ahead of the walk's. Forward used to count as Back there: the walk closed, and the next Back opened it again.
test("Forward after a sheet you've closed changes nothing, and Back still leads to the list, then out", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
  await page.goto("about:blank");
  await page.goto("/");
  await page.locator(".route-card").nth(2).click();
  await expect(page.locator("#walk-title")).toBeVisible();
  await page.getByRole("button", { name: "Pick a day", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.waitForTimeout(300);
  for (let i = 0; i < 2; i++) {
    await page.goForward();
    await page.waitForTimeout(500);
    await expect(page.locator("#walk-title")).toBeVisible();
    await expect(page).toHaveURL(/walk=/);
  }
  await page.goBack();
  await onList(page);
  await page.waitForTimeout(300);
  await page.goBack();
  expect(page.url()).toBe("about:blank");
});
