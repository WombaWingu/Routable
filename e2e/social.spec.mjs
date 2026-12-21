import AxeBuilder from "@axe-core/playwright";
import { test, expect, PAGE_NOW } from "./test.mjs";
import { socialDb } from "./social-db.mjs";
import { ids } from "../supabase/tests/pglite.mjs";

// The Feed, people's pages, comments and the conversation on a walk, as separate accounts on separate phones, over the
// real migrations. Ana and Ben are friends; Cy is a stranger to both. SHOTS=<folder> keeps pictures of what was tested.
const { A: ANA, B: BEN } = ids, CY = "00000000-0000-4000-8000-00000000000c";
const place = (placeId, name, lat, lng) => ({ placeId, name, point: [lat, lng] });
const NORTH_END = [place("ChIJ-pastry", "Modern Pastry", 42.3632, -71.0546), place("ChIJ-church", "Old North Church", 42.3663, -71.0544), place("ChIJ-hill", "Copp’s Hill Terrace", 42.3676, -71.0561)];
const BACK_BAY = [place("ChIJ-library", "Boston Public Library", 42.3493, -71.0782), place("ChIJ-garden", "Public Garden", 42.3541, -71.0704)];

const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(450); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const wake = page => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // coming back to the tab asks again
const nav = (page, name) => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name });
const dialog = (page, name) => page.getByRole("dialog", { name, exact: true });

let contexts = [];
test.afterEach(async () => { await Promise.all(contexts.map(context => context.close())); contexts = []; });
/** A phone of their own, signed in as `id`. */
async function phone(browser, sb, id, options = {}) {
  const context = await browser.newContext({ ...test.info().project.use, ...options });
  contexts.push(context);
  const page = await context.newPage();
  await page.clock.setFixedTime(PAGE_NOW);
  await page.route(/^https:\/\/(tile\.openstreetmap\.org|basemaps\.cartocdn\.com)\//, route => route.abort());
  const net = await sb.open(page, id);
  await page.goto("/");
  await expect(nav(page, /^Feed/)).toBeVisible();
  return { page, ...net };
}
async function town(options) {
  const sb = await socialDb(options);
  await sb.db.query("update public.profiles set display_name = 'Ana' where id = $1", [ANA]);
  await sb.db.query("update public.profiles set display_name = 'Ben' where id = $1", [BEN]);
  await sb.person(CY, "Cy", "cy_c");
  await sb.friends(ANA, BEN);
  return sb;
}
const openFeed = async page => { await nav(page, /^Feed/).click(); await expect(dialog(page, "Feed")).toBeVisible(); };

test("friends and everyone are two different feeds, and each shows only what it may", async ({ browser }) => {
  const sb = await town();
  await sb.share(ANA, { title: "Cannoli, then the harbor", area: "North End", stops: NORTH_END, caption: "Go before ten. The line at Modern is short and the terrace is empty." });
  await sb.share(CY, { title: "A reading room and a pond", area: "Back Bay", stops: BACK_BAY, audience: "public", caption: "Sit under the green lamps first." });
  await sb.share(CY, { title: "Only for Cy’s friends", area: "Back Bay", stops: BACK_BAY });
  const ben = await phone(browser, sb, BEN);
  await openFeed(ben.page);
  await expect(ben.page.locator(".share-card h3")).toHaveText(["Cannoli, then the harbor"]);
  await expect(ben.page.locator(".share-card")).toContainText("Go before ten.");
  await shot(ben.page, "feed-friends");
  await ben.page.getByRole("button", { name: "Community", exact: true }).click();
  await expect(ben.page.locator(".share-card h3")).toHaveText(["A reading room and a pond"]);
  await shot(ben.page, "feed-community");

  // the name opens a page made only of what Cy lets you see
  await ben.page.locator(".share-by", { hasText: "Cy" }).click();
  const cy = dialog(ben.page, "Cy");
  await expect(cy).toContainText("@cy_c");
  await expect(cy.locator(".share-card h3")).toHaveText(["A reading room and a pond"]);
  await expect(cy).not.toContainText("Only for Cy’s friends");
  await shot(ben.page, "person");
  await cy.getByRole("button", { name: "Add friend" }).click();
  await expect(cy.getByRole("button", { name: "Cancel request" })).toBeVisible();
  await ben.page.goBack();
  await expect(cy).toHaveCount(0);
  await expect(dialog(ben.page, "Feed")).toBeVisible(); // Back closes one page, not the Feed
});

test("a card opens into its walk; Back returns to the same place in the Feed", async ({ browser }) => {
  const sb = await town();
  for (let i = 0; i < 6; i++) await sb.share(ANA, { title: `Walk ${i + 1}`, area: "North End", stops: NORTH_END });
  const { page } = await phone(browser, sb, BEN);
  await openFeed(page);
  await expect(page.locator(".share-card")).toHaveCount(6);
  await page.getByRole("button", { name: "Open Walk 3", exact: true }).scrollIntoViewIfNeeded();
  const scroll = () => page.locator(".feed-page").evaluate(feed => feed.scrollTop);
  const before = await scroll();
  expect(before).toBeGreaterThan(300);
  await page.getByRole("button", { name: "Open Walk 3", exact: true }).click();
  const walk = dialog(page, "Walk 3");
  await expect(walk.locator(".shared-stops li")).toHaveCount(3);
  await shot(page, "walk");
  await walk.getByRole("button", { name: "Open Old North Church" }).click(); // one place, over the walk
  await expect(page.locator("dialog[open]").last()).toContainText("Old North Church");
  await page.goBack();
  await expect(page.locator("dialog[open]")).toHaveCount(1); // the place has gone: the walk was there under it all along
  await expect(walk).toBeVisible();
  await page.goBack();
  await expect(walk).toHaveCount(0);
  expect(Math.abs(await scroll() - before)).toBeLessThan(4);
  await nav(page, "Map").click(); // out to the map and back: still where you were
  await openFeed(page);
  await expect.poll(async () => Math.abs(await scroll() - before)).toBeLessThan(4);
});

test("a shared photo opens from its card to its page to full screen, and closes the same way", async ({ browser }) => {
  const sb = await town();
  await sb.photograph(ANA, await sb.share(ANA, { title: "Swan boats", area: "Back Bay", stops: BACK_BAY }));
  await sb.photograph(CY, await sb.share(CY, { title: "Not for Ben", area: "Back Bay", stops: BACK_BAY })); // a stranger's, friends only
  const { page, log } = await phone(browser, sb, BEN);
  await openFeed(page);
  await expect(page.locator(".share-card img").first()).toBeVisible();
  await expect(page.locator(".share-card")).toHaveCount(1);
  await shot(page, "feed-photo");
  await page.getByRole("button", { name: "Open Swan boats" }).click();
  const walk = dialog(page, "Swan boats"), photo = walk.getByRole("button", { name: "Open the photo" });
  await shot(page, "walk-photo");
  await photo.click();
  await expect(page.getByRole("img", { name: "A photo from Ana’s walk, Swan boats" })).toBeVisible();
  await page.goBack();
  await expect(photo).toBeFocused();
  await expect(walk).toBeVisible();
  expect(log.some(entry => JSON.stringify(entry).includes("Not for Ben"))).toBe(false);
});

test("tapping fast settles on the last tap, and a failure puts it back and says so", async ({ browser }) => {
  const sb = await town();
  const id = await sb.share(ANA, { title: "Copp’s Hill", area: "North End", stops: NORTH_END });
  const { page, flags } = await phone(browser, sb, BEN);
  await openFeed(page);
  const react = page.getByRole("button", { name: /^I’d walk this/ });
  flags.slow = 120;
  for (let i = 0; i < 5; i++) await react.click();
  await expect(react).toHaveAttribute("aria-pressed", "true"); // at once, before any answer
  const kept = async () => (await sb.db.query("select count(*)::int as n from public.share_reactions where share_id = $1", [id])).rows[0].n;
  await expect.poll(kept).toBe(1);
  await page.waitForTimeout(500);
  expect(await kept()).toBe(1);
  flags.slow = 0; flags.failWrites = true;
  await react.click();
  await expect(page.locator(".feed-note")).toHaveText("That didn’t save. Try again.");
  await expect(react).toHaveAttribute("aria-pressed", "true");
  flags.failWrites = false;
  await page.getByRole("button", { name: "Save Copp’s Hill for later" }).click();
  await expect(page.locator(".feed-note")).toHaveText("Copp’s Hill is saved to your walks.");
});

test("comments: a failed one waits to be sent again, and the walk’s owner can take any down", async ({ browser }) => {
  const sb = await town();
  await sb.share(ANA, { title: "Cannoli", area: "North End", stops: NORTH_END });
  const ben = await phone(browser, sb, BEN), ana = await phone(browser, sb, ANA);
  await openFeed(ben.page);
  await ben.page.getByRole("button", { name: "Comment", exact: true }).click();
  const walk = dialog(ben.page, "Cannoli"), box = walk.getByLabel("Add a comment");
  ben.flags.failWrites = true;
  await box.fill("Was the terrace open?"); await box.press("Enter");
  await expect(walk.locator(".comments li")).toHaveAttribute("data-state", "failed");
  await shot(ben.page, "comment-failed");
  ben.flags.failWrites = false;
  await walk.getByRole("button", { name: "Send again" }).click();
  await expect(walk.locator(".comments li")).not.toHaveAttribute("data-state", /./);
  await expect(walk.locator(".comments li")).toHaveCount(1);
  await openFeed(ana.page); // hers, on her own Feed
  await ana.page.getByRole("button", { name: "1 comment", exact: true }).click();
  const mine = dialog(ana.page, "Cannoli");
  await expect(mine.locator(".comments")).toContainText("Ben");
  await mine.locator(".comments").getByRole("button", { name: "Delete" }).click();
  await mine.getByRole("button", { name: "Delete comment" }).click();
  await expect(mine.locator(".comments li")).toHaveCount(0);
});

test("changing who can see a walk, and blocking, take effect for the other person", async ({ browser }) => {
  const sb = await town();
  await sb.share(CY, { title: "Reading rooms", area: "Back Bay", stops: BACK_BAY, audience: "public" });
  const cy = await phone(browser, sb, CY), ben = await phone(browser, sb, BEN);
  await openFeed(ben.page);
  await ben.page.getByRole("button", { name: "Community", exact: true }).click();
  await expect(ben.page.locator(".share-card")).toHaveCount(1);
  await openFeed(cy.page);
  await cy.page.getByRole("button", { name: "Community", exact: true }).click();
  await cy.page.getByRole("button", { name: "Open Reading rooms" }).click();
  const mine = dialog(cy.page, "Reading rooms");
  await expect(mine).toContainText("Everyone with an account can see this.");
  await mine.getByRole("button", { name: "Edit", exact: true }).click();
  await mine.getByRole("radio", { name: /^Friends Friends see/ }).check();
  await mine.getByRole("button", { name: "Save", exact: true }).last().click();
  await expect(mine).toContainText("Friends can see this.");
  await wake(ben.page);
  await expect(ben.page.locator(".share-card")).toHaveCount(0);
  await expect(ben.page.getByRole("heading", { name: "A quiet start" })).toBeVisible();
  await shot(ben.page, "community-empty");

  // Ben blocks Ana: her walk goes from his Feed, and his from hers
  await sb.share(ANA, { title: "Ana’s walk", area: "North End", stops: NORTH_END });
  await dialog(ben.page, "Feed").getByRole("button", { name: "Friends", exact: true }).click();
  await wake(ben.page);
  await ben.page.getByLabel("More for Ana’s walk").click();
  await ben.page.getByRole("button", { name: "Block", exact: true }).click();
  await ben.page.getByRole("button", { name: "Block Ana" }).click();
  await expect(ben.page.locator(".share-card")).toHaveCount(0);
  const hers = await sb.as(BEN, "select count(*)::int as n from public.walk_shares where owner = $1", [ANA]);
  expect(hers.rows[0].n).toBe(0);
});

test("with Community closed there is no way to share with everyone, and no empty tab", async ({ browser }) => {
  const sb = await town({ community: false });
  await sb.share(ANA, { title: "Mine", area: "North End", stops: NORTH_END });
  const { page } = await phone(browser, sb, ANA);
  await openFeed(page);
  await expect(page.getByRole("button", { name: "Community", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Open Mine" }).click();
  await dialog(page, "Mine").getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("radio", { name: /^Everyone/ })).toHaveCount(0);
});

/** Ana's walk with Ben in it; Ben may talk and suggest, not change. */
async function planned(sb, { ownerOnly = true } = {}) {
  const id = (await sb.as(ANA, "select (public.create_lobby($1, null, $2)).id", ["Saturday in the North End", JSON.stringify(NORTH_END.slice(0, 2))])).rows[0].id;
  await sb.as(ANA, "select public.invite_to_lobby($1, $2)", [id, BEN]);
  await sb.as(BEN, "select public.accept_lobby_invite($1)", [id]);
  if (ownerOnly) await sb.as(ANA, "select public.set_lobby_editing($1, $2, false)", [id, BEN]);
  return id;
}
async function openTalk(page) {
  const start = page.getByRole("button", { name: "See the walks" });
  if (await start.isVisible()) await start.click();
  await page.locator(".with-friends-open").first().click();
  await page.locator(".talk-open").click();
  await expect(dialog(page, "Saturday in the North End")).toBeVisible();
  return dialog(page, "Saturday in the North End");
}

test("planning together: talk, suggest a place, and the one who may change the walk adds it", async ({ browser }) => {
  const sb = await town(), id = await planned(sb);
  const ana = await phone(browser, sb, ANA), ben = await phone(browser, sb, BEN);
  const hers = await openTalk(ana.page), his = await openTalk(ben.page);
  await hers.getByLabel("Message").fill("Ten by the church?"); await hers.getByLabel("Message").press("Enter");
  await expect(hers.locator(".talk li")).toContainText("Ten by the church?");
  await wake(ben.page);
  await expect(his.locator(".talk")).toContainText("Ten by the church?");

  await sb.as(BEN, "select public.send_lobby_message($1, $2, null, $3)", [crypto.randomUUID(), id, JSON.stringify(NORTH_END[2])]);
  await wake(ana.page); await wake(ben.page);
  await expect(his.locator(".suggested")).toHaveAttribute("data-status", "suggested");
  await expect(his.getByRole("button", { name: "Add to the walk" })).toHaveCount(0); // he can suggest it, not decide it
  await shot(ben.page, "talk-suggested");
  await shot(ana.page, "talk-decide");
  await hers.getByRole("button", { name: "Add to the walk" }).click();
  await expect(hers.locator(".suggested")).toHaveAttribute("data-status", "added");
  await expect(hers.locator(".talk-plan li")).toHaveCount(3); // the walk and the talk, side by side
  await shot(ana.page, "talk-added");
  await wake(ben.page);
  await expect(his.locator(".suggested")).toContainText("added by Ana");
  const walk = await sb.db.query("select jsonb_array_length(stops) as n from public.lobbies where id = $1", [id]);
  expect(walk.rows[0].n).toBe(3);
});

test("suggesting a place from the conversation puts it there once, and turning it down leaves the walk alone", async ({ browser }) => {
  const sb = await town(), id = await planned(sb);
  const ben = await phone(browser, sb, BEN), his = await openTalk(ben.page);
  for (let i = 0; i < 2; i++) { // the same place twice is one suggestion
    await his.getByRole("button", { name: "Suggest a place" }).click();
    await his.locator(".editor-add-list button", { hasText: "Langone Park" }).click();
    await expect(his.locator(".suggested")).toHaveCount(1);
    await expect(his.locator(".suggested")).toHaveAttribute("data-status", "suggested");
  }
  const ana = await phone(browser, sb, ANA), hers = await openTalk(ana.page);
  await hers.getByRole("button", { name: "Not this time" }).click();
  await expect(hers.locator(".suggested")).toContainText("Not this time, said you");
  expect((await sb.db.query("select jsonb_array_length(stops) as n from public.lobbies where id = $1", [id])).rows[0].n).toBe(2);
});

test("a message sent with no signal waits, says so, and goes out when the signal is back", async ({ browser }) => {
  const sb = await town(); await planned(sb);
  const { page, flags } = await phone(browser, sb, BEN), talk = await openTalk(page);
  flags.offline = true;
  await talk.getByLabel("Message").fill("On my way"); await talk.getByLabel("Message").press("Enter");
  await expect(talk.locator(".talk li").last()).toHaveAttribute("data-state", "failed");
  await expect(talk.getByRole("button", { name: "Send again" })).toBeVisible();
  await shot(page, "talk-failed");
  flags.offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(talk.locator(".talk li").last()).not.toHaveAttribute("data-state", /./);
  const { rows } = await sb.db.query("select body from public.lobby_messages");
  expect(rows).toEqual([{ body: "On my way" }]); // once, not twice
});

test("half a message is still there after leaving, and one that didn’t send goes out once there’s signal, wherever you are", async ({ browser }) => {
  const sb = await town(); await planned(sb);
  const { page, flags } = await phone(browser, sb, BEN), talk = await openTalk(page);
  flags.offline = true;
  await talk.getByLabel("Message").fill("Running late"); await talk.getByLabel("Message").press("Enter");
  await expect(talk.locator(".talk li").last()).toHaveAttribute("data-state", "failed");
  await talk.getByLabel("Message").fill("Save me a");
  await page.goBack(); // out of the conversation, then the walk
  await expect(talk).toHaveCount(0);
  await page.goBack();
  await expect(page.locator(".with-friends-open")).toBeVisible();
  flags.offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(async () => (await sb.db.query("select body from public.lobby_messages")).rows).toEqual([{ body: "Running late" }]);
  const again = await openTalk(page);
  await expect(again.getByRole("textbox", { name: "Message" })).toHaveValue("Save me a");
  await expect(again.locator(".talk li")).toHaveCount(1);
});

test("changing a walk together: a failed save is kept and sent, both people’s changes stay, and Back loses nothing", async ({ browser }) => {
  const sb = await town(), id = await planned(sb, { ownerOnly: false });
  const { page, flags } = await phone(browser, sb, BEN);
  const start = page.getByRole("button", { name: "See the walks" });
  if (await start.isVisible()) await start.click();
  await page.locator(".with-friends-open").first().click();
  const stops = async () => (await sb.db.query("select stops from public.lobbies where id = $1", [id])).rows[0].stops.map(stop => stop.name);
  // no signal: he takes a stop out, and it says it isn't saved
  flags.offline = true;
  await page.getByRole("button", { name: /^Remove Modern Pastry/ }).click();
  await expect(page.getByText("Your last change isn’t saved yet.")).toBeVisible();
  await shot(page, "lobby-unsaved");
  // meanwhile Ana adds one
  const { rows: [row] } = await sb.db.query("select version from public.lobbies where id = $1", [id]);
  await sb.as(ANA, "select public.edit_lobby($1, $2, $3, null, $4)", [id, row.version, "Saturday in the North End", JSON.stringify(NORTH_END)]);
  flags.offline = false;
  await page.locator(".lobby-notice").getByRole("button", { name: "Try again" }).click();
  await expect.poll(stops).toEqual(["Old North Church", "Copp’s Hill Terrace"]); // his and hers
  await expect(page.locator(".lobby-notice")).not.toContainText("isn’t saved");
  // a change and Back in the same breath
  await page.getByRole("button", { name: /^Remove Old North Church/ }).click();
  await page.goBack();
  await expect(page.locator(".with-friends-open")).toBeVisible();
  await expect(page.getByText("Edits discarded")).toHaveCount(0);
  await expect.poll(stops).toEqual(["Copp’s Hill Terrace"]);
});

test("someone taken off a walk can’t read or write in it any more", async ({ browser }) => {
  const sb = await town(), id = await planned(sb);
  const { page } = await phone(browser, sb, BEN), talk = await openTalk(page);
  await sb.as(ANA, "select public.remove_from_lobby($1, $2)", [id, BEN]);
  await talk.getByLabel("Message").fill("Still here?"); await talk.getByLabel("Message").press("Enter");
  await expect(talk).toHaveCount(0); // refused: the app looks again, and the walk isn't his any more
  await expect(page.getByText("You were removed from that walk, or it ended.")).toBeVisible();
  expect((await sb.db.query("select count(*)::int as n from public.lobby_messages")).rows[0].n).toBe(0);
});

test("deleting an account asks first, removes it everywhere and clears this browser", async ({ browser }) => {
  const sb = await town();
  await sb.share(BEN, { title: "Ben’s walk", area: "North End", stops: NORTH_END });
  const { page } = await phone(browser, sb, BEN);
  await nav(page, "Settings").click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await shot(page, "delete-account");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0);
  expect((await sb.db.query("select count(*)::int as n from auth.users where id = $1", [BEN])).rows[0].n).toBe(0);
  expect((await sb.db.query("select count(*)::int as n from public.walk_shares where owner = $1", [BEN])).rows[0].n).toBe(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.includes("auth-token")))).toEqual([]);
});

for (const colorScheme of ["light", "dark"]) {
  const checker = page => async name => {
    await page.waitForTimeout(400);
    await shot(page, `${name}-${colorScheme}-320`);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).exclude(".leaflet-tile-pane").exclude(".map-tiles").analyze();
    expect(violations.map(v => `${name}: ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} fits 320 px`).toBe(true);
  };
  const small = { colorScheme, reducedMotion: "reduce", viewport: { width: 320, height: 568 } };

  test(`the conversation has no WCAG A/AA violations at 320 px, ${colorScheme}`, async ({ browser }) => {
    const sb = await town(), id = await planned(sb);
    await sb.as(BEN, "select public.send_lobby_message($1, $2, null, $3)", [crypto.randomUUID(), id, JSON.stringify(NORTH_END[2])]);
    const { page } = await phone(browser, sb, ANA, small), check = checker(page);
    const talk = await openTalk(page);
    await check("talk");
    await talk.getByRole("button", { name: "Suggest a place" }).click();
    await check("talk-pick");
  });
  test(`the Feed and its pages have no WCAG A/AA violations at 320 px, ${colorScheme}`, async ({ browser }) => {
    const sb = await town();
    await sb.share(ANA, { title: "Cannoli, then the harbor", area: "North End", stops: NORTH_END, caption: "Go before ten." });
    await sb.share(CY, { title: "A reading room and a pond", area: "Back Bay", stops: BACK_BAY, audience: "public" });
    const { page } = await phone(browser, sb, ANA, small), check = checker(page);
    await openFeed(page);
    await check("feed");
    await dialog(page, "Feed").getByRole("button", { name: /^Friends ·/ }).click();
    await check("friends");
    await page.goBack();
    await page.getByRole("button", { name: "Community", exact: true }).click();
    await check("community");
    await page.getByRole("button", { name: "Open A reading room and a pond" }).click();
    await check("walk");
    await dialog(page, "A reading room and a pond").locator(".share-by").click();
    await check("person");
  });
}
