import { test, expect, readable, keptHere } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { button, list, plan, still, suggestion, tab, tap } from "./frames.mjs";
// X1 (re-review 2026-12-19): a walk you saved, your own version or a friend's walk saved for later, can be walked.
// Start walk leads its bar as on any walk; Delete walk stays one tap away, with its confirm.

const stops = [{ id: "google:pa", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "google:pb", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
const kept = {
  "your own version": { id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", outingId: null, description: "x", stops, path: stops.map(s => s.point) },
  "a friend's walk saved for later": { id: "saved:8a6f", title: "Harbor afternoon", area: "Saved walk", category: "Custom walk", symbol: "route", description: "Saved from a shared link.", stops, path: stops.map(s => s.point) },
};

for (const [what, walk] of Object.entries(kept)) {
  test(`X1: ${what} can be started from its page; Delete walk is one tap away with its confirm`, async ({ page }) => {
    await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); }, walk);
    await page.goto("/");
    await page.getByRole("button", { name: new RegExp(`^${walk.title} ${walk.area}`) }).click();
    const bar = page.locator("#sheet .plan-bar");
    await expect(bar.locator(".plan-primary")).toHaveText("Start walk");
    await expect(bar.getByRole("button", { name: "Modify" })).toBeVisible();
    // the sheet has landed (snapping is off while it moves): a scroll meanwhile is pulled back
    await expect.poll(() => page.evaluate(() => [scrollY, document.documentElement.style.scrollSnapType])).toEqual([0, ""]);
    await page.mouse.move(200, 600); // scroll to the end of its page as a finger would (a scroll from code snaps back to peek)
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 300);
    await expect(page.getByRole("button", { name: "Delete walk" })).toBeInViewport();
    const del = await page.getByRole("button", { name: "Delete walk" }).boundingBox();
    await page.mouse.click(del.x + del.width / 2, del.y + del.height / 2); // one tap, then the same confirm as before
    await expect(page.getByRole("alertdialog", { name: /Delete this walk\?/ })).toBeVisible();
    const cancel = page.getByRole("button", { name: "Cancel" });
    await expect(cancel).toBeFocused(); // the safe choice, in view above the bar
    const [box, barBox] = [await cancel.boundingBox(), await bar.boundingBox()];
    expect(box.y + box.height).toBeLessThanOrEqual(barBox.y);
    await cancel.click();
    await bar.getByRole("button", { name: "Start walk" }).click();
    await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete walk" })).toHaveCount(0); // never mid-walk
  });
}

// K1 (QA pass 3, WCAG 2.4.11): by keyboard alone, Delete walk and then its whole confirm stay clear of the plan bar,
// at a phone's size and at 320 wide with 200% text.
const clearOfBar = loc => loc.evaluate(el => {
  const r = el.getBoundingClientRect(), bar = document.querySelector("#sheet .plan-bar").getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { inView: r.top >= 0 && r.bottom <= innerHeight, aboveBar: r.bottom <= bar.top + 0.5, onTop: el === top || el.contains(top) };
});
const clear = { inView: true, aboveBar: true, onTop: true };
for (const [w, h, size] of [[390, 844, 100], [320, 568, 200]]) {
  test(`K1: by keyboard at ${w} wide with ${size}% text, Delete walk and its confirm stay clear of the bar`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const walk = kept["your own version"];
    await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); }, walk);
    await page.goto("/");
    if (size !== 100) await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
    await page.getByRole("button", { name: /^Harbor Your walk/ }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#sheet .plan-bar .plan-primary")).toHaveText("Start walk");
    await page.waitForFunction(() => !document.getAnimations().some(a => a.playState === "running")); // the sheet has risen
    const del = page.getByRole("button", { name: "Delete walk" });
    for (let i = 0; i < 60 && !(await del.evaluate(el => el === document.activeElement).catch(() => false)); i++) await page.keyboard.press("Tab");
    await expect(del).toBeFocused();
    expect(await clearOfBar(del)).toEqual(clear);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expect.poll(() => clearOfBar(page.getByRole("alertdialog"))).toEqual(clear); // the question and both answers
    for (const name of ["Cancel", /^Delete$/]) expect(await clearOfBar(page.getByRole("button", { name }))).toEqual(clear);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /^Delete$/ })).toBeFocused();
    expect(await clearOfBar(page.getByRole("button", { name: /^Delete$/ }))).toEqual(clear);
  });
}

// K1's other half: opening a walk moves the sheet from code. That move used to land twice (at scrollend and again at a
// timeout, or at the next scroll's end when nothing moved), pulling any scroll made since, by keyboard focus or a
// finger, back to the top of the walk.
test("K1: a scroll made just after a walk opens stays where it was put", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const walk = kept["your own version"];
  await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); }, walk);
  await page.goto("/");
  await page.getByRole("button", { name: /^Harbor Your walk/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#sheet .plan-bar .plan-primary")).toHaveText("Start walk");
  await page.evaluate(() => new Promise(done => { let frames = 4; const tick = () => --frames ? requestAnimationFrame(tick) : done(); requestAnimationFrame(tick); })); // the sheet's own move (two frames after opening) has run
  await page.getByRole("button", { name: "Delete walk" }).focus(); // the page scrolls to it at once
  const y = await page.evaluate(() => scrollY);
  expect(y).toBeGreaterThan(0);
  await page.waitForTimeout(1000); // past the move's own timeout
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

// QA pass 3: after a delete by keyboard, focus fell to the page body. It lands on the list's heading, in view.
test("a walk deleted by keyboard leaves focus on the list's heading, not the page body", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const walk = kept["your own version"];
  await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); }, walk);
  await page.goto("/");
  await page.getByRole("button", { name: /^Harbor Your walk/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#sheet .plan-bar .plan-primary")).toHaveText("Start walk");
  const del = page.getByRole("button", { name: "Delete walk" });
  for (let i = 0; i < 60 && !(await del.evaluate(el => el === document.activeElement).catch(() => false)); i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter"); // Delete
  await expect(page.getByRole("button", { name: /^Harbor Your walk/ })).toHaveCount(0);
  const heading = page.getByRole("heading", { name: "Find a walk", level: 1 });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await page.keyboard.press("Tab"); // and the list carries on from there
  await expect(page.locator(":focus")).toBeVisible();
});

// P3-4 (re-check of pass 3): a past walk opened from Profile had a red "Delete walk" (or "Delete activity") as its main
// action and no way to start it, looking just like a saved walk's page where those words delete the walk itself. Its bar
// is for walking it again; taking it out of your history sits at the end of its page, as on a saved walk (X1).
const takenOn = { completedAt: "2026-12-12T17:00:00.000Z", miles: 1.5, minutes: 60, stops: 2 };
const THAT_YEAR = new Date("2026-12-26T17:00:00.000Z"); // for tests that read the day: from January it's "Dec 12, 2026"
const past = {
  "a catalogue walk": { done: { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Esplanade", category: "Waterfront", ...takenOn }, customWalks: [] },
  "your own version": { done: { id: "done-2", walkId: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", ...takenOn }, customWalks: [kept["your own version"]] },
};
for (const [what, { done, customWalks }] of Object.entries(past)) {
  test(`P3-4: ${what} you took, opened from Profile: Walk it again leads; Remove from your history is at the end of its page`, async ({ page }) => {
    await page.clock.setFixedTime(THAT_YEAR);
    await page.addInitScript(([done, customWalks]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("routable-guest-mode", "1");
      localStorage.setItem("routable-profile", JSON.stringify({ completions: [done], customWalks, ranking: [done.walkId] }));
    }, [done, customWalks]);
    await page.goto("/");
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
    await page.getByRole("dialog", { name: "You" }).getByRole("button", { name: done.title }).first().click();
    const bar = page.locator("#sheet .plan-bar");
    await expect(bar.locator(".plan-primary")).toHaveText("Walk it again");
    await expect(bar.getByRole("button", { name: "Modify" })).toBeVisible();
    await expect(bar.locator(".activity-delete-button")).toHaveCount(0); // nothing destructive in the bar
    await expect(page.getByRole("button", { name: /^Delete (walk|activity)$/ })).toHaveCount(0); // not the saved walk's words
    await page.mouse.move(200, 600);
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 300);
    const remove = page.getByRole("button", { name: "Remove from your history" });
    await expect(remove).toBeInViewport();
    const box = await remove.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole("alertdialog", { name: "Remove your Dec 12 walk from your history? This can’t be undone." })).toBeVisible(); // pass 5: names the day
    const cancel = page.getByRole("button", { name: "Cancel" });
    await expect(cancel).toBeFocused();
    const [cancelBox, barBox] = [await cancel.boundingBox(), await bar.boundingBox()];
    expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(barBox.y);
    await cancel.click();
    await bar.getByRole("button", { name: "Walk it again" }).click();
    await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
  });

  test(`P3-4: removing ${what} from your history takes only that walk you took`, async ({ page }) => {
    await page.addInitScript(([done, customWalks]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("routable-guest-mode", "1");
      localStorage.setItem("routable-profile", JSON.stringify({ completions: [done], customWalks, ranking: [done.walkId] }));
    }, [done, customWalks]);
    await page.goto("/");
    await expect(page.locator("#more-walks")).toContainText(/\d walks/); // before them it opens from its own record, and as they come its page is another
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
    await page.getByRole("dialog", { name: "You" }).getByRole("button", { name: done.title }).first().click();
    await page.getByRole("button", { name: "Remove from your history" }).click();
    await page.getByRole("button", { name: /^Remove$/ }).click();
    await expect(page.getByRole("dialog", { name: "You" })).toBeVisible(); // pass 5: back on Profile, where it was opened
    const stored = await keptHere(page);
    expect(stored.completions).toEqual([]);
    expect(stored.customWalks.map(walk => walk.id)).toEqual(customWalks.map(walk => walk.id)); // the walk itself stays
  });
}

// P3-10 (re-check of pass 3): on a desktop, the confirm sat 4 px under the walk's bar once Delete walk was scrolled into view.
test.describe("on a desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  for (const how of ["scrolled into view", "by keyboard"]) test(`P3-10: Delete walk (${how}) and its confirm stay clear of the bar`, async ({ page }) => {
    const walk = kept["your own version"];
    await page.addInitScript(walk => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk] })); }, walk);
    await page.goto(`/?walk=${encodeURIComponent(walk.id)}`);
    await expect(page.locator("#walk-title")).toHaveText(walk.title);
    await page.waitForTimeout(600);
    const del = page.getByRole("button", { name: "Delete walk" });
    if (how === "by keyboard") { await del.focus(); await del.press("Enter"); }
    else { await del.scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await del.click(); }
    const confirm = page.getByRole("alertdialog", { name: /Delete this walk\?/ });
    await expect(confirm).toBeVisible();
    await page.waitForTimeout(400);
    const [box, bar] = [await confirm.boundingBox(), await page.locator("#sheet .plan-bar").boundingBox()];
    expect(box.y + box.height, "the confirm ends above the bar").toBeLessThanOrEqual(bar.y);
    expect(box.y).toBeGreaterThanOrEqual(0);
  });
});

// Pass 5 (research R14 1–3, re-check L4): a delete says which walk and what it takes, and you land back where you were
// with one quiet line saying what went.
const seed = (page, profile) => page.addInitScript(profile => {
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("routable-guest-mode", "1");
  localStorage.setItem("routable-profile", JSON.stringify(profile));
}, profile);
const openFromProfile = async (page, title, nth = 0) => {
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("dialog", { name: "You" }).getByRole("button", { name: title }).nth(nth).click();
};
const twice = [
  { id: "done-12", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Esplanade", category: "Waterfront", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.5, minutes: 60, stops: 4 },
  { id: "done-05", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Esplanade", category: "Waterfront", completedAt: "2026-12-05T17:00:00.000Z", miles: 2.2, minutes: 70, stops: 4 },
];

test("a past walk says when you walked it; its confirm names that day; Remove lands back on Profile and says what went", async ({ page }) => {
  await page.clock.setFixedTime(THAT_YEAR);
  await seed(page, { completions: twice, ranking: ["esplanade-sunset-loop"] });
  await page.goto("/");
  await openFromProfile(page, "Esplanade Sunset Loop", 0); // newest first: Dec 12
  await expect(page.getByText("You walked this Dec 12 · 1.5 mi")).toBeVisible();
  await page.getByRole("button", { name: "Remove from your history" }).click();
  await expect(page.getByRole("alertdialog", { name: /^Remove your Dec 12 walk from your history\?/ })).toBeVisible();
  await page.getByRole("button", { name: /^Remove$/ }).click();
  const profile = page.getByRole("dialog", { name: "You" });
  await expect(profile).toBeVisible(); // back where you were
  const line = profile.getByRole("status").filter({ hasText: "Removed your Dec 12 walk from your history." });
  await expect(line).toBeVisible();
  await expect(line).toBeFocused();
  await expect(profile.getByRole("button", { name: "Esplanade Sunset Loop" })).toHaveCount(1); // Dec 5 stays
  const stored = await keptHere(page);
  expect(stored.completions.map(item => item.id)).toEqual(["done-05"]);
});

test("a saved walk's confirm says the walks you took on it stay; deleting it from the list says so there", async ({ page }) => {
  const walk = kept["your own version"];
  await seed(page, { customWalks: [walk], completions: [{ ...twice[0], id: "done-h", walkId: walk.id, title: "Harbor", area: "Your walk", category: "Custom walk" }] });
  await page.goto("/");
  await page.getByRole("button", { name: /^Harbor Your walk/ }).click();
  await page.getByRole("button", { name: "Delete walk" }).click();
  await expect(page.getByRole("alertdialog", { name: /^Delete this walk\?/ })).toContainText("The walks you took on it stay in your history.");
  await page.getByRole("button", { name: /^Delete$/ }).click();
  await expect(page.getByRole("heading", { name: "Find a walk", level: 1 })).toBeFocused(); // as before (focus after delete)
  const line = page.locator("#sheet").getByRole("status").filter({ hasText: "Deleted Harbor." });
  await expect(line).toBeVisible();
  await expect.poll(() => readable(line)).toBe(true); // not under the tab bar
});

test("a logged walk's delete confirm says its photos and shares go too", async ({ page }) => {
  const stops = kept["your own version"].stops;
  const logged = { id: "logged:1", title: "Harbor stroll", area: "Waterfront", category: "Logged excursion", symbol: "route", description: "x",
    stops, path: stops.map(stop => stop.point), activityId: null, photoPaths: [] };
  await seed(page, { customWalks: [logged], completions: [{ ...twice[0], id: "done-l", walkId: logged.id, title: "Harbor stroll", area: "Waterfront", category: "Logged excursion" }] });
  await page.goto("/");
  await openFromProfile(page, "Harbor stroll");
  await page.getByRole("button", { name: "Delete walk" }).click();
  await expect(page.getByRole("alertdialog", { name: /^Delete this walk\?/ })).toContainText("Its photos and anything you shared from it go too.");
  await page.getByRole("button", { name: /^Delete$/ }).click();
  await expect(page.getByRole("dialog", { name: "You" }).getByRole("status").filter({ hasText: "Deleted Harbor stroll." })).toBeVisible();
});

// M2 (re-check of pass 4): a walk you took on a walk that's gone (your saved walk deleted since, a catalogue walk
// retired) did nothing when tapped in Profile. Decision 10 keeps past walks, so it opens a view of its own record:
// no "Walk it again" with no walk to walk, and Remove from your history.
test("M2: a past walk whose walk no longer exists opens from its record, and can be removed", async ({ page }) => {
  await page.clock.setFixedTime(THAT_YEAR);
  const gone = { ...twice[0], id: "done-gone", walkId: "custom:gone", title: "Harbor at dusk", area: "Your walk", category: "Custom walk",
    comments: "Windy on the pier", path: [[42.3601, -71.0505], [42.3588, -71.0493]] };
  await seed(page, { completions: [gone], customWalks: [] });
  await page.goto("/");
  await openFromProfile(page, "Harbor at dusk");
  const sheet = page.locator("#sheet");
  await expect(sheet.getByRole("heading", { name: "Harbor at dusk" })).toBeVisible();
  await expect(sheet).toContainText("Dec 12");
  await expect(sheet).toContainText("1.5 mi");
  await expect(sheet).toContainText("Windy on the pier");
  await expect(page.getByRole("button", { name: /Walk it again|Start walk/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove from your history" }).click();
  await page.getByRole("button", { name: /^Remove$/ }).click();
  await expect(page.getByRole("dialog", { name: "You" }).getByRole("status").filter({ hasText: "Removed your Dec 12 walk from your history." })).toBeVisible();
  const stored = await keptHere(page);
  expect(stored.completions).toEqual([]);
  expect(stored.removed).toContain("done-gone");
});

// B2 (review of pass 5): that view called a walk "no longer in Routable" while the walks were loading (and ever after),
// when they couldn't load, and for a friend's or a link's walk that's still shared.
const RECORD_ONLY = "Only your record of this walk is here.";
const freedom = { ...twice[0], id: "done-ft", walkId: "freedom-trail-lite", title: "Freedom Trail Lite", area: "Downtown", category: "Landmarks" }; // in routes.json, not among the built-in walks
for (const [what, walkId, says] of [
  ["a walk you saved, deleted since", "custom:gone", "This walk is no longer in ontheway"],
  ["a friend's walk you saved, then let go", "saved:8a6f", RECORD_ONLY], // the Feed may still offer it
  ["a catalogue walk that was retired", "retired-walk", "This walk is no longer in ontheway"],
  ["a friend's or a link's walk", "share:0b9d2f5e-1c2a-4b8e-9f00-123456789abc", RECORD_ONLY],
  ["a suggestion", "preview:abc", RECORD_ONLY],
]) test(`B2: ${what}, opened from Profile, says only what's known`, async ({ page }) => {
  await seed(page, { completions: [{ ...twice[0], walkId, title: "Harbor at dusk" }] });
  await page.goto("/");
  await openFromProfile(page, "Harbor at dusk");
  await expect(page.locator(".past-walk-gone")).toContainText(says);
  if (says === RECORD_ONLY) await expect(page.locator("#sheet")).not.toContainText("no longer");
});

test("B2: when the walks can't load, a past walk isn't called gone", async ({ page }) => {
  await page.route(/\/routes\.json/, route => route.abort());
  await seed(page, { completions: [freedom] });
  await page.goto("/");
  await expect(page.locator("#sheet")).toContainText("Showing built-in walks.");
  await openFromProfile(page, "Freedom Trail Lite");
  await expect(page.locator(".past-walk-gone")).toHaveText(RECORD_ONLY);
});

test("B2: opened before the walks have loaded, a past walk moves to its own page when they do, as the same past walk", async ({ page }) => {
  let load;
  const held = new Promise(done => { load = done; });
  await page.route(/\/routes\.json/, async route => { await held; await route.continue(); });
  await seed(page, { completions: [freedom, { ...freedom, id: "done-ft-05", completedAt: "2026-12-05T17:00:00.000Z" }] });
  await page.goto("/");
  await openFromProfile(page, "Freedom Trail Lite", 0);
  await expect(page.locator(".past-walk-gone")).toHaveText(RECORD_ONLY);
  load();
  await expect(page.getByRole("button", { name: "Walk it again" })).toBeVisible();
  await expect(page.locator(".past-walk")).toHaveCount(0);
  await expect(page.locator(".plan-walked")).toContainText("Dec 12");
  await expect(page.locator("#walk-title")).toBeFocused(); // it was on the record's heading, which is gone
  expect(new URL(page.url()).searchParams.get("walk")).toBe("freedom-trail-lite");
  await page.getByRole("button", { name: "Remove from your history" }).click();
  await page.getByRole("button", { name: /^Remove$/ }).click();
  await expect(page.getByRole("dialog", { name: "You" })).toBeVisible(); // still the walk Profile opened
  expect(await keptHere(page).then(profile => profile.completions.map(item => item.id))).toEqual(["done-ft-05"]);
});

// B3 (review of pass 5): the map behind that view zoomed to where you walked and drew the nearby catalogue walks there.
for (const [what, path] of [["its own path", [[42.3601, -71.0505], [42.3610, -71.0520], [42.3657, -71.0526]]], ["nothing, with no path kept", undefined]]) {
  test(`B3: a past walk opened from its record: the map draws ${what}, and no other walk`, async ({ page }) => {
    await seed(page, { completions: [{ ...twice[0], walkId: "custom:gone", title: "Harbor at dusk", path }] });
    await page.goto("/");
    const lines = page.locator(".map-panel .route-hit");
    await expect.poll(() => lines.count()).toBeGreaterThan(5); // the list's walks
    await openFromProfile(page, "Harbor at dusk");
    await expect(page.locator(".past-walk")).toBeVisible();
    await expect(lines).toHaveCount(path ? 1 : 0);
    await expect(page.locator(".map-panel :is(.pin, .poi-marker)")).toHaveCount(0); // nor another walk's stops, or places
    if (path) {
      const drawn = await lines.evaluate(el => el.getAttribute("points").trim().split(/\s+/).length);
      expect(drawn).toBe(path.length);
      await expect.poll(async () => { // in the part of the map you can see, once the sheet has settled
        const [line, sheet] = [await lines.boundingBox(), await page.locator("#sheet").boundingBox()];
        return line.y > 0 && line.y + line.height < sheet.y;
      }).toBe(true);
    }
    await page.getByRole("button", { name: "All walks" }).click();
    await expect.poll(() => lines.count()).toBeGreaterThan(5); // and the list's walks are back
  });
}

// Review of pass 5: on a phone, which time you walked it was under the bar when the page opened, so two past walks on the
// same walk opened to the same screen. It's above the title, as on a logged walk.
for (const [w, h, text] of [[390, 844, 100], [390, 664, 100], [320, 568, 100], [320, 568, 200]]) test(`a past catalogue walk shows its date when it opens, at ${w}x${h} with ${text}% text`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await seed(page, { completions: twice });
  await page.goto("/");
  if (text !== 100) await page.addStyleTag({ content: `html { font-size: ${text}% !important; }` });
  for (const [nth, day] of [[0, "Dec 12"], [1, "Dec 5"]]) {
    await openFromProfile(page, "Esplanade Sunset Loop", nth);
    const [date, title] = [page.locator("#sheet").getByText(`You walked this ${day}`), page.locator("#walk-title")];
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0); // at rest, as it opens
    await expect.poll(() => readable(date)).toBe(true);
    await expect(title).toHaveAccessibleDescription(new RegExp(`^You walked this ${day}`)); // focus lands on the title, after it
    await expect.poll(() => page.evaluate(line => { // one read: the sheet may still be moving between two
      const box = css => document.querySelector(css).getBoundingClientRect(), title = box("#walk-title").top;
      return { dateAbove: box(".plan-walked").bottom <= title, titleShows: box("#sheet .plan-bar").top - title > line };
    }, 28 * text / 100)).toEqual({ dateAbove: true, titleShows: true });
    await page.getByRole("button", { name: "All walks" }).click();
  }
});

// Review of pass 5: on a past walk, "Get directions" started the walk. It's the same button as on any walk.
test("Get directions on a past walk opens directions to its first stop, and Back is still that past walk", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 42.3601, longitude: -71.0589 });
  await seed(page, { completions: twice });
  await page.goto("/");
  await openFromProfile(page, "Esplanade Sunset Loop", 0);
  await page.getByRole("button", { name: /^Get directions/ }).click();
  await expect(page.locator("#directions-title")).toHaveText(/^To /);
  await expect(page.getByRole("button", { name: "End", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("routable.walkSession.v1.guest") ?? "null"))).toBe(null); // no walk started
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByText("You walked this Dec 12")).toBeVisible();
  await expect(page.getByRole("button", { name: "Walk it again" })).toBeVisible();
});

// O1 (re-check of pass 4): a logged walk's "Delete walk" was a filled red button beside Modify, louder than anything
// else on its page. It's now the quiet outlined control at the end of the page, as "Remove from your history" is.
for (const [w, h, text] of [[390, 844, 100], [320, 568, 200]]) test(`O1: a logged walk's Delete walk is quiet, outlined and last on its page at ${w} wide with ${text}% text`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  const stops = kept["your own version"].stops;
  const logged = { id: "logged:1", title: "Harbor stroll", area: "Waterfront", category: "Logged excursion", symbol: "route", description: "x",
    stops, path: stops.map(stop => stop.point), activityId: null, photoPaths: [] };
  await seed(page, { customWalks: [logged], completions: [{ ...twice[0], id: "done-l", walkId: logged.id, title: "Harbor stroll", area: "Waterfront", category: "Logged excursion" }] });
  await page.goto("/");
  if (text !== 100) await page.addStyleTag({ content: `html { font-size: ${text}% !important; }` });
  await openFromProfile(page, "Harbor stroll");
  const del = page.getByRole("button", { name: "Delete walk" });
  await del.scrollIntoViewIfNeeded();
  const look = await del.evaluate(el => {
    const style = getComputedStyle(el), danger = getComputedStyle(document.documentElement).getPropertyValue("--danger").trim();
    const probe = document.createElement("i"); probe.style.color = danger; document.body.append(probe);
    const dangerRgb = getComputedStyle(probe).color; probe.remove();
    const box = el.getBoundingClientRect();
    const buttons = [...document.querySelectorAll("#sheet button")];
    return { border: style.borderTopWidth, background: style.backgroundColor, color: style.color, dangerRgb,
      last: buttons.at(-1) === el, onTop: document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === el };
  });
  expect(look.border).toBe("1px");
  expect(look.background).not.toBe(look.dangerRgb); // not a filled red button
  expect(look.color).toBe(look.dangerRgb); // its words say it deletes
  expect(look.last).toBe(true);
  expect(look.onTop).toBe(true); // clear of the tab bar
  await expect(page.getByRole("button", { name: "Modify" })).toBeVisible(); // still there, before it
});

// O3 (re-check of pass 4): opening a walk from Profile by keyboard left focus on the page body, so a keyboard or screen
// reader user started again from the top. It goes to the walk's heading, whichever kind of past walk it is.
for (const [what, walk, done] of [
  ["a catalogue walk", null, twice[0]],
  ["a logged walk", "Logged excursion", { ...twice[0], walkId: "logged:1", title: "Harbor stroll", category: "Logged excursion" }],
  ["a walk that's gone", null, { ...twice[0], walkId: "custom:gone", title: "Harbor at dusk", category: "Custom walk" }],
]) test(`O3: ${what} opened from Profile by keyboard: focus is on its heading`, async ({ page }) => {
  const stops = kept["your own version"].stops;
  await seed(page, { completions: [done], customWalks: walk ? [{ id: done.walkId, title: done.title, area: "Waterfront", category: walk, symbol: "route",
    description: "x", stops, path: stops.map(stop => stop.point), activityId: null, photoPaths: [] }] : [] });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).focus();
  await page.keyboard.press("Enter");
  const card = page.getByRole("dialog", { name: "You" }).getByRole("button", { name: done.title });
  await card.focus();
  await page.keyboard.press("Enter");
  const heading = page.locator("#walk-title");
  await expect(heading).toHaveText(done.title);
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await page.keyboard.press("Tab"); // and the walk's page carries on from there
  expect(await page.evaluate(() => document.querySelector("#sheet").contains(document.activeElement))).toBe(true);
});
// The page of a past walk makes way for the walk's own page once the walks are here. Should they come in the same moment as
// you open it, on a busy phone, the frame that gives the heading the focus may fall anywhere between React's pieces of work.
for (const nth of [1, 2, 3, 4]) test(`O3: the walks arrive as you open one from Profile, and the next frame comes after React's work no. ${nth}: the focus is on the heading that stays`, async ({ page }) => {
  await seed(page, { completions: [twice[0]], customWalks: [] });
  await page.addInitScript(nth => {
    const get = window.fetch, frame = window.requestAnimationFrame, heard = Object.getOwnPropertyDescriptor(MessagePort.prototype, "onmessage");
    let late = null, left = nth;
    window.fetch = async (url, init) => {
      const answer = await get(url, init);
      if (String(url).includes("routes.json")) { await answer.clone().text(); await new Promise(go => { window.__walksCome = () => { late = []; go(); }; }); }
      return answer;
    };
    window.requestAnimationFrame = then => late ? late.push(then) : frame(then);
    Object.defineProperty(MessagePort.prototype, "onmessage", { ...heard, set(work) { heard.set.call(this, event => { // React takes its work from a message to itself
      work(event);
      if (!late || --left) return;
      const due = late;
      late = null;
      window.__came = due.length;
      for (const then of due) then(performance.now());
    }); } });
  }, nth);
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  const card = page.getByRole("dialog", { name: "You" }).getByRole("button", { name: twice[0].title });
  await card.focus();
  await page.waitForFunction(() => window.__walksCome);
  await page.evaluate(() => addEventListener("click", () => window.__walksCome(), { once: true, capture: true }));
  await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 6 }); // so that each piece of work is a message of its own
  await page.keyboard.press("Enter");
  await expect(page.locator("#walk-title[aria-describedby=walk-walked]")).toBeFocused();
  expect(await page.evaluate(() => window.__came)).toBeGreaterThan(0);
});

// A suggested walk is in no list. Its heart kept only its id: "Saved. It's in Me, under Saved and next", and after a
// reload there was nothing there.
test.describe("a suggested walk", () => {
  test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")));
  /** Opens the first walk suggested around a place. Its name. */
  async function open(page) {
    await list(page);
    await plan(page, "Mock Museum (no photos)");
    await tap(suggestion(page));
    await expect(button(page, "Start walk")).toBeVisible();
    await still(page);
    return page.locator("#walk-title").textContent();
  }
  /** Me, on a page loaded anew. */
  async function meAgain(page) {
    await page.goto("/");
    await page.locator(".route-card").first().waitFor();
    await tab(page, "Me").click();
    return page.getByRole("dialog", { name: "You" });
  }
  const heart = page => page.locator(".heart-button").first();
  const kept = page => keptHere(page).then(({ favorites, plans, customWalks }) => [favorites, plans, customWalks].map(list => list.length));

  test("you save is still in Me after a reload, whole; taken back, it's gone from there and stays on its page", async ({ page }) => {
    const name = await open(page), stops = await page.locator(".plan-stop strong").allTextContents();
    expect(stops.length).toBeGreaterThan(1);
    await heart(page).click();
    let me = await meAgain(page);
    await expect(me.locator(".coming-up")).toContainText(name);
    await me.locator(".coming-up").getByRole("button", { name }).click();
    await expect(page.locator("#walk-title")).toHaveText(name);
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".plan-stop strong")).toHaveText(stops);
    await heart(page).click();
    await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#walk-title")).toHaveText(name); // you're still looking at it
    await expect(button(page, "Start walk")).toBeVisible();
    me = await meAgain(page);
    await expect(me).toBeVisible();
    await expect(me).not.toContainText(name);
    expect(await kept(page)).toEqual([0, 0, 0]);
  });

  test("you give a day is still in Me after a reload; the day taken off, it's gone", async ({ page }) => {
    const name = await open(page);
    await button(page, "Pick a day").click();
    await page.locator(".day-chips").first().getByRole("button").nth(1).click(); // the day after today
    await button(page, "Save the day").click();
    let me = await meAgain(page);
    await expect(me.locator(".coming-up")).toContainText(name);
    await me.locator(".coming-up").getByRole("button", { name }).click();
    await expect(page.locator("#walk-title")).toHaveText(name);
    await page.locator(".pick-day-link").click();
    await button(page, "Clear the day").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("#walk-title")).toHaveText(name);
    me = await meAgain(page);
    await expect(me).toBeVisible();
    await expect(me).not.toContainText(name);
    expect(await kept(page)).toEqual([0, 0, 0]);
  });

  test("you give a day and then delete: the day goes with it", async ({ page }) => {
    const name = await open(page);
    await giveDay(page);
    await expect.poll(() => kept(page)).toEqual([0, 1, 1]);
    await button(page, "Delete walk").click();
    await button(page, "Delete").click();
    await expect(page.getByText(`Deleted ${name}.`)).toBeVisible();
    expect(await kept(page)).toEqual([0, 0, 0]);
  });

  // The account keeps what you took back as well. When you gave it again, that won: 1.5 s later the heart was off, and the walk
  // gone from Me and from the account (the independent review, 23 Dec 2026).
  const heartIt = page => heart(page).click();
  const giveDay = async page => {
    await button(page, "Pick a day").click();
    await page.locator(".day-chips").first().getByRole("button").nth(1).click();
    await button(page, "Save the day").click();
  };
  const clearDay = async page => {
    await page.locator(".pick-day-link").click();
    await button(page, "Clear the day").click();
  };
  for (const [what, list, give, takeBack] of [["your heart", "favorites", heartIt, heartIt], ["a day", "plans", giveDay, clearDay]]) {
    test(`with an account: ${what}, taken back and given again, stays, and the walk with it`, async ({ page }) => {
      const me = fakeUser("acct-1"), sb = await fakeSupabase(page, { account: me });
      sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
      sb.db.profile_state.push({ user_id: "acct-1", data: { completions: [{ id: "c1", walkId: "freedom-trail-lite", title: "Freedom Trail Lite", completedAt: "2026-12-12T17:00:00.000Z", miles: 1, minutes: 30, stops: 2 }] } });
      await page.addInitScript(([key, session]) => { localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); }, [authKey, JSON.stringify(sessionFor(me))]);
      await page.goto("/");
      await expect.poll(async () => (await keptHere(page)).completions?.length, { timeout: 10_000 }).toBe(1); // the account has answered
      const name = await open(page), account = () => [list, "customWalks"].map(kind => (sb.db.profile_state[0].data[kind] ?? []).length);
      for (const [turn, there] of [[give, 1], [takeBack, 0], [give, 1]]) {
        await turn(page);
        await expect.poll(account, { timeout: 10_000 }).toEqual([there, there]);
      }
      await page.goto("/");
      await page.locator(".route-card").first().waitFor();
      await tab(page, "Me").click();
      await expect(page.locator(".coming-up")).toContainText(name);
    });
  }
});
