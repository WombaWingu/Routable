import AxeBuilder from "@axe-core/playwright";
import { PAGE_NOW, SUPABASE, test, expect, keptHere } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor, asksForProfile } from "./fake-supabase.mjs";

// Journey Replay: a finished walk plays back from its planned route, stops and photos (lib/replay.mjs). Guest data only.
async function walkAll(page) {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    await page.getByRole("button", { name: /^I’m here$/ }).click();
    const finish = page.getByRole("button", { name: "Finish the walk" });
    if (await finish.isVisible()) { await finish.click(); return; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}
const replay = page => page.getByRole("dialog", { name: "Replay of Esplanade Sunset Loop" });

test("a finished walk replays from the finish card, pauses, skips to the end and closes with Back", async ({ page }) => {
  const google = [];
  page.on("request", request => { if (/googleapis|maps\.google|gstatic/.test(request.url())) google.push(request.url()); });
  await walkAll(page);
  await page.getByRole("button", { name: "Replay your journey" }).click();
  await expect(replay(page)).toBeVisible();
  await expect(replay(page)).toContainText("Esplanade Sunset Loop");

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  const at = await page.getByRole("slider", { name: "Replay position" }).getAttribute("aria-valuenow");
  await page.waitForTimeout(500);
  await expect(page.getByRole("slider", { name: "Replay position" })).toHaveAttribute("aria-valuenow", at); // paused stays put

  await page.getByRole("slider", { name: "Replay position" }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("button", { name: "Watch again" }).first()).toBeVisible();
  await expect(replay(page).getByText("The line and distance are the planned route, not a GPS track.").first()).toBeAttached(); // in "How this replay was drawn"
  await expect(replay(page)).toContainText("4 stops"); // facts come from the walk; no time is invented

  // Watch again plays from the start (it used to stop dead at the opening)
  await page.getByRole("button", { name: "Watch again" }).click();
  const slider = page.getByRole("slider", { name: "Replay position" });
  await expect(slider).toBeVisible();
  await expect.poll(async () => Number(await slider.getAttribute("aria-valuenow")), { timeout: 5000 }).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "Pause" })).toBeFocused(); // focus never falls to the page behind

  await page.goBack();
  await expect(replay(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Replay your journey" })).toBeVisible(); // back on the finish card, not further
  expect(google).toEqual([]);
});

test("rapid opening and closing leaves one replay at most and the page usable", async ({ page }) => {
  await walkAll(page);
  const open = page.getByRole("button", { name: "Replay your journey" });
  for (let i = 0; i < 3; i++) {
    await open.click();
    await expect(replay(page)).toBeVisible();
    await page.keyboard.press("Escape");
  }
  await expect(replay(page)).toHaveCount(0);
  await open.click();
  await expect(replay(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Close the replay" }).click();
  await expect(replay(page)).toHaveCount(0);
  await expect(open).toBeVisible();
});

test("with reduced motion the replay holds a still frame and still reaches every control", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await walkAll(page);
  await page.getByRole("button", { name: "Replay your journey" }).click();
  await expect(replay(page)).toHaveAttribute("data-still", "true");
  const camera = () => page.locator(".replay-camera").getAttribute("transform");
  const first = await camera();
  await page.waitForTimeout(700);
  expect(await camera()).toBe(first); // the map does not move
  await page.getByRole("slider", { name: "Replay position" }).focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("button", { name: "Watch again" }).first()).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include(".replay")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`)).toEqual([]);
});

test("Escape closes the replay and leaves Profile open under it", async ({ page }) => {
  await walkAll(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Me", exact: true }).click();
  const replayIt = page.getByRole("button", { name: "Replay your journey" });
  await expect(replayIt).toHaveAccessibleDescription("Esplanade Sunset Loop");
  await replayIt.click();
  await expect(replay(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(replay(page)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "You" })).toBeVisible();
});

test("a skipped stop is never named or counted in the replay", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: /^I’m here$/ }).click(); // at the first stop; skip the second
  await page.getByRole("button", { name: /^Walk to / }).click();
  const card = page.getByRole("button", { name: "Show the card" });
  if (await card.isVisible()) await card.click();
  await page.getByRole("button", { name: /^Stops ·/ }).click();
  const skip = page.getByRole("button", { name: /^Skip / });
  const first = (await skip.getAttribute("aria-label")).slice("Skip ".length);
  await skip.click();
  for (;;) {
    await page.getByRole("button", { name: /^I’m here$/ }).click();
    const finish = page.getByRole("button", { name: "Finish the walk" });
    if (await finish.isVisible()) { await finish.click(); break; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  await page.getByRole("button", { name: "Replay your journey" }).click();
  await expect(page.locator(".replay-stop")).toHaveCount(3);
  await page.getByRole("slider", { name: "Replay position" }).focus();
  for (let i = 0; i < 12; i++) { // every chapter: the skipped stop's name never comes up
    await expect(replay(page)).not.toContainText(first);
    await page.keyboard.press("ArrowRight");
    if (await page.getByRole("button", { name: "Watch again" }).isVisible()) break;
  }
  await expect(replay(page)).toContainText("3 stops");
});

test("if the replay's code can't load, the page stays and says so", async ({ page }) => {
  await page.route(/journey-replay/, route => route.abort()); // offline, or a tab older than the last deploy
  await walkAll(page);
  await page.getByRole("button", { name: "Replay your journey" }).click();
  const failed = page.getByText("The replay didn’t load. Check your connection and try again.");
  await expect(failed).toBeVisible();
  await expect(page.getByRole("button", { name: "Replay your journey" })).toBeVisible(); // the finish card is still there
  await expect(failed).toHaveCount(0, { timeout: 6000 });
  await page.unroute(/journey-replay/);
  // the next tap tries again: it opens, or (dev's chunk loader remembers a failed chunk) says so again; never a broken page
  await page.getByRole("button", { name: "Replay your journey" }).click();
  await expect(replay(page).or(failed)).toBeVisible();
  await expect(page.getByRole("button", { name: "Replay your journey" })).toBeAttached();
});

test("if its code comes only after the tap, the film that starts then is the one that goes on, whatever changes behind it", async ({ page }) => {
  await page.addInitScript(() => { const every = window.setInterval; window.setInterval = (task, ms, ...rest) => { if (ms === 60_000) (window.__minute ??= []).push(task); return every(task, ms, ...rest); }; });
  let come; const code = new Promise(done => { come = done; });
  await page.route(/journey-replay/, async route => { await code; await route.continue(); }); // a slow connection
  await walkAll(page);
  await page.getByRole("button", { name: "Replay your journey" }).click();
  await expect(replay(page)).toHaveCount(0);
  come();
  await expect(replay(page)).toBeVisible();
  await replay(page).evaluate(film => { film.dataset.film = "the first"; });
  expect(await page.evaluate(() => { for (const task of window.__minute) task(); return window.__minute.length; })).toBeGreaterThan(0); // a minute goes by: the page behind is drawn anew
  await page.waitForTimeout(300);
  await expect(replay(page)).toHaveAttribute("data-film", "the first");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Replay your journey" })).toBeFocused();
});

// The social journey: finish a walk signed in, share it with friends, and a friend replays it from their Feed. What goes
// out is the share projection; the friend's replay is built from that alone.
async function signedIn(page, id, name) {
  const me = fakeUser(id);
  const sb = await fakeSupabase(page, { account: me });
  sb.db.profiles.push({ id, display_name: name, username: name.toLowerCase() });
  sb.db.profile_state.push({ user_id: id, data: { completions: [], customWalks: [], ranking: [], removed: [] } });
  sb.db.friendships = [{ requester: "acct-1", addressee: "acct-2", status: "accepted",
    requester_profile: { display_name: "Pat", username: "pat" }, addressee_profile: { display_name: "Sam", username: "sam" } }];
  sb.db.walk_shares = [];
  await page.addInitScript(([key, session]) => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem(key, session); } },
    [authKey, JSON.stringify(sessionFor(me))]);
  return sb;
}

test("a walk shared with friends replays in a friend's Feed from the share alone", async ({ page, browser }) => {
  const pat = await signedIn(page, "acct-1", "Pat");
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect.poll(() => pat.log.some(asksForProfile)).toBe(true);
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: /^I’m here$/ }).click(); // at the first stop; skip the second
  await page.getByRole("button", { name: /^Walk to / }).click();
  const show = page.getByRole("button", { name: "Show the card" });
  if (await show.isVisible()) await show.click();
  await page.getByRole("button", { name: /^Stops ·/ }).click();
  await page.getByRole("button", { name: /^Skip / }).click();
  for (;;) {
    await page.getByRole("button", { name: /^I’m here$/ }).click();
    const finish = page.getByRole("button", { name: "Finish the walk" });
    if (await finish.isVisible()) { await finish.click(); break; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  const done = (await keptHere(page)).completions.at(-1), skipped = { walked: done.walked.map(stop => stop.name), id: done.id };
  await page.locator("#sheet").getByRole("button", { name: "Share with friends" }).click();
  const sheet = page.getByRole("dialog", { name: "Share this walk" });
  await sheet.getByRole("radio", { name: /^Friends Friends see/ }).check();
  await sheet.getByRole("button", { name: "Share with friends" }).click();
  await expect.poll(() => pat.log.some(entry => entry.method === "POST" && entry.path === "/rest/v1/walk_shares")).toBe(true);
  const { id: _, ...sent } = pat.db.walk_shares.at(-1);
  expect(sent.stops.map(stop => stop.name)).toEqual(skipped.walked.filter(Boolean)); // only the stops reached
  expect(Object.keys(sent).sort()).toEqual(["activity_id", "area", "audience", "caption", "minutes", "source_key", "stops", "title"]);

  // Sam, a friend, on their own phone
  const context = await browser.newContext({ ...test.info().project.use });
  const friend = await context.newPage();
  await friend.clock.setFixedTime(PAGE_NOW);
  await friend.route(SUPABASE, route => route.abort());
  await friend.route(/^https:\/\/(tile\.openstreetmap\.org|basemaps\.cartocdn\.com)\//, route => route.abort());
  const sam = await signedIn(friend, "acct-2", "Sam");
  sam.db.walk_shares = [{ ...sent, id: "share-1", owner: "acct-1", shared_on: "2026-12-12", created_at: "2026-12-12T18:00:00Z",
    owner_profile: { display_name: "Pat", username: "pat" } }];
  const leaks = [];
  friend.on("request", request => { if (/storage\/v1\/object|activity_photos|profile_state\?.*acct-1/.test(request.url())) leaks.push(request.url()); });
  await friend.goto("/");
  await friend.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: /^Feed/ }).click();
  const card = friend.locator(".share-card").filter({ hasText: "Esplanade Sunset Loop" });
  await card.getByRole("button", { name: "Open Esplanade Sunset Loop" }).click(); // the card grows into the walk's page
  const walk = friend.getByRole("dialog", { name: "Esplanade Sunset Loop", exact: true });
  await walk.getByRole("button", { name: "Replay the walk" }).click();
  const dialog = friend.getByRole("dialog", { name: "Replay of Esplanade Sunset Loop" });
  await expect(dialog).toBeVisible();
  await friend.getByRole("slider", { name: "Replay position" }).focus();
  await friend.keyboard.press("End");
  await expect(dialog).toContainText(`${skipped.walked.length} stops`);
  await expect(dialog).toContainText("The streets they walked, their times and their other walks stay with them.");
  await expect(dialog.getByRole("button", { name: /postcard/i })).toHaveCount(0); // not Sam's to keep as their own
  await expect(dialog.getByText(/Your Boston/)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Walk this" })).toBeVisible();
  expect(leaks).toEqual([]);
  await friend.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(walk).toBeVisible(); // still there under it, and the Feed under that
  await friend.keyboard.press("Escape");
  await expect(friend.getByRole("heading", { name: "Feed" })).toBeVisible();
  await context.close();
});

test("at the ending, a tap on the walk and Space on the notes or the date box never restart the replay", async ({ page }) => {
  await walkAll(page);
  await page.getByRole("button", { name: "Replay your journey" }).click();
  await page.getByRole("slider", { name: "Replay position" }).focus();
  await page.keyboard.press("End");
  const again = page.getByRole("button", { name: "Watch again" });
  await expect(again).toBeVisible();
  await page.locator(".replay-stage").click({ position: { x: 195, y: 120 } });
  await expect(again).toBeVisible(); // still the ending

  const notes = page.locator(".replay-end:not(.is-unseen) .replay-legend summary"); // the lights measure the words on a copy nobody sees
  await notes.focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".replay-end:not(.is-unseen) .replay-legend")).toHaveAttribute("open", "");
  await expect(again).toBeVisible();

  await page.getByRole("button", { name: "Make a postcard" }).click();
  const date = page.getByRole("checkbox", { name: /Show the date/ });
  await expect(date).toBeFocused();
  await page.keyboard.press("Space");
  await expect(date).toBeChecked();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("group", { name: "Your postcard" })).toBeVisible(); // still the postcard, not a chapter back
  await expect(page.getByRole("img", { name: /^Postcard: Esplanade Sunset Loop, / })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(again).toBeVisible(); // Escape leaves the postcard first
});
