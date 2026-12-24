import { readFileSync } from "node:fs";
import { frames, steps, swiping } from "./frames.mjs";
import { ANA, BEN, CY, dialog, expect, nav, NORTH_END, openFeed, phone, seeWalks, test, town } from "./social-town.mjs";

// The approved motion language, "Answer", between people (docs/research/2026-12-21-motion/specifications.md, M4): a button
// that has to wait says so at once, and nothing claims what the server hasn't said yet.
const FRIENDSHIPS = /\/rest\/v1\/friendships/;
/** Holds the answer to a change of a friendship until `let go`, or refuses it. */
async function hold(page, how = "answer") {
  let go; const until = new Promise(done => { go = done; });
  await page.route(FRIENDSHIPS, async route => {
    if (route.request().method() === "GET") return route.fallback();
    await until;
    return how === "refuse" ? route.abort() : route.fallback();
  });
  return go;
}
async function asked(browser) {
  const sb = await town();
  await sb.as(CY, "insert into public.friendships (addressee) values ($1)", [BEN]);
  const { page } = await phone(browser, sb, BEN);
  await openFeed(page);
  return { sb, page };
}
const friendsPage = async page => { await page.getByRole("button", { name: /^Friends · 1/ }).click(); const friends = dialog(page, "Friends"); await expect(friends).toBeVisible(); return friends; };
const cy = where => where.locator(".person", { hasText: "Cy" });

test("Accept says it's asking at once, and Friends only when the server has said yes", async ({ browser }) => {
  const { page } = await asked(browser), friends = await friendsPage(page), answer = await hold(page);
  await friends.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(cy(friends).getByRole("button", { name: "Accepting…" })).toBeVisible();
  await expect(friends.getByRole("heading", { name: "Friends 1" })).toBeVisible(); // Cy isn't one yet
  answer();
  await expect(friends.getByRole("heading", { name: "Friends 2" })).toBeVisible();
  await expect(friends.getByRole("status").filter({ hasText: "You and Cy are friends" })).toHaveCount(1); // said to a screen reader; the row says it to an eye
  await expect(cy(friends).locator(".person-open")).toBeFocused(); // the button is gone; the person isn't
});
test("the person you said yes to goes once from Requests to Friends", async ({ browser }) => {
  const { page } = await asked(browser), friends = await friendsPage(page), answer = await hold(page);
  await friends.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(cy(friends).getByRole("button", { name: "Accepting…" })).toBeVisible();
  const seen = await frames(page, () => { const rows = [...document.querySelectorAll("dialog.page-sheet .person")].filter(row => row.textContent.includes("Cy")); return rows.length === 1 ? Math.round(rows[0].getBoundingClientRect().top) : `${rows.length} of Cy`; }, async () => answer(), 1200);
  const way = steps(seen);
  expect(way.filter(at => typeof at !== "number")).toEqual([]); // never gone, never twice
  expect(way.length).toBeGreaterThan(4); // it travels, it doesn't jump
  const down = way.at(-1) > way[0];
  way.forEach((at, i) => { if (i) expect(down ? at - way[i - 1] : way[i - 1] - at, way.join(" ")).toBeGreaterThanOrEqual(-1); });
});
test("a yes that doesn't get through brings Accept back, with the reason beside it", async ({ browser }) => {
  const { page } = await asked(browser), friends = await friendsPage(page), answer = await hold(page, "refuse");
  await friends.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(cy(friends).getByRole("button", { name: "Accepting…" })).toBeVisible();
  answer();
  await expect(cy(friends).getByRole("alert")).toBeVisible();
  await expect(cy(friends).getByRole("button", { name: "Accept", exact: true })).toBeEnabled();
  await expect(friends.getByRole("heading", { name: "Friends 1" })).toBeVisible();
});
test("on top of the Feed, a quiet line takes the place of the request you said yes to", async ({ browser }) => {
  const { page } = await asked(browser);
  const requests = page.getByRole("region", { name: "Friend requests" });
  await requests.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(requests.getByText("You and Cy are friends")).toBeVisible();
  await expect(requests.locator(".person")).toHaveCount(0);
});
test("Invite says it's asking, then Invited when the server has said yes", async ({ browser }) => {
  const sb = await town();
  await sb.as(ANA, "select public.create_lobby($1, null, $2)", ["Saturday in the North End", JSON.stringify(NORTH_END.slice(0, 2))]);
  const { page } = await phone(browser, sb, ANA);
  let go; const until = new Promise(done => { go = done; });
  await page.route(/invite_to_lobby/, async route => { await until; return route.fallback(); });
  await seeWalks(page);
  await page.locator(".with-friends-open").first().click();
  await page.locator(".lobby-invite").first().click();
  const sheet = dialog(page, "Invite people"), ben = sheet.locator("li", { hasText: "Ben" });
  await ben.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(ben.getByRole("button", { name: "Inviting…" })).toBeVisible();
  await expect(ben.getByText("Invited")).toHaveCount(0);
  go();
  await expect(ben.getByText("Invited")).toBeVisible();
});

// ---------- M19: sheets with people in them go down the way they came ----------
const FREEDOM = JSON.parse(readFileSync(new URL("../plans.enriched.json", import.meta.url), "utf8")).plans.find(plan => plan.slug === "freedom-trail-lite");
const stops = FREEDOM.stops.map(({ placeId, name, lat, lng }) => ({ id: placeId, placeId, name, point: [lat, lng] }));
const walked = { id: "done-1", walkId: FREEDOM.slug, title: "Freedom Trail Lite", area: "Downtown", category: "Sights", completedAt: "2026-12-20T17:00:00.000Z",
  miles: 1.1, minutes: 45, stops: stops.length, walked: stops, path: stops.map(stop => stop.point) };
const sheetTop = () => { const sheet = document.querySelector(".share-sheet"); return sheet ? Math.round(sheet.getBoundingClientRect().top) : "gone"; };
async function goesDown(page, close) {
  await expect.poll(() => page.locator(".share-sheet").evaluate(el => el.getAnimations().length)).toBe(0); // up, and at rest
  const way = steps(await frames(page, sheetTop, close, 1500));
  expect(way.at(-1)).toBe("gone");
  expect(way.length, way.join(" ")).toBeGreaterThan(5);
  way.slice(1, -1).forEach((at, i) => expect(at, way.join(" ")).toBeGreaterThanOrEqual(way[i] - 1));
}
async function inMe(browser) { // Ana, in Me, with one walk she took
  const sb = await town();
  await sb.db.query("insert into public.profile_state (user_id, data) values ($1, $2)", [ANA, JSON.stringify({ completions: [walked] })]);
  const { page } = await phone(browser, sb, ANA);
  await nav(page, "Me").click();
  return page;
}
async function walkedOnce(browser) { // on the page of that walk
  const page = await inMe(browser);
  await page.locator(".profile-page").getByRole("button", { name: /Freedom Trail Lite/ }).first().click();
  await expect(page.locator(".share-open")).toBeVisible();
  return page;
}
test("sharing done, the sheet goes back down", async ({ browser }) => {
  const page = await walkedOnce(browser);
  await page.locator(".share-open").click();
  const sheet = dialog(page, "Share this walk");
  await sheet.getByRole("radio", { name: /^Friends/ }).first().check();
  await goesDown(page, () => sheet.getByRole("button", { name: "Share with friends" }).click());
  await expect(page.locator(".share-open")).toBeFocused();
});
test("from the replay's Share, Back closes the sheet, and the next Back the walk", async ({ browser }) => {
  const page = await walkedOnce(browser);
  await page.getByRole("button", { name: "Replay your journey" }).click();
  await page.getByRole("slider", { name: "Replay position" }).focus();
  await page.keyboard.press("End");
  await page.getByRole("button", { name: "Share with friends" }).last().click();
  await expect(dialog(page, "Share this walk")).toBeVisible();
  await page.waitForTimeout(500); // the browser's own steps through its history
  await page.goBack();
  await expect(dialog(page, "Share this walk")).toHaveCount(0);
  await expect(page.locator(".share-open")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".share-open")).toHaveCount(0);
  await expect(nav(page, "Me")).toBeVisible(); // still in the app
});
test("Share from the replay in Me: Escape closes the sheet, and the next one Me", async ({ browser }) => {
  const page = await inMe(browser), me = page.locator(".profile-page"), replay = me.getByRole("button", { name: /^Replay/ });
  await replay.click();
  await page.getByRole("slider", { name: "Replay position" }).focus();
  await page.keyboard.press("End");
  await page.getByRole("button", { name: "Share with friends" }).last().click();
  await expect(dialog(page, "Share this walk")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page, "Share this walk")).toHaveCount(0);
  await page.waitForTimeout(400);
  await expect(me).toBeVisible();
  await expect(replay).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(me).toHaveCount(0);
});
test("Back closes Invite, and not the walk being planned under it", async ({ browser }) => {
  const sb = await town();
  await sb.as(ANA, "select public.create_lobby($1, null, $2)", ["Saturday in the North End", JSON.stringify(NORTH_END.slice(0, 2))]);
  const { page } = await phone(browser, sb, ANA);
  await seeWalks(page);
  await page.locator(".with-friends-open").first().click();
  await page.locator(".lobby-invite").first().click();
  await expect(dialog(page, "Invite people")).toBeVisible();
  await goesDown(page, () => page.goBack());
  await expect(page.locator(".editor-stops")).toBeVisible();
  await expect(page.locator(".lobby-invite").first()).toBeFocused();
});
test("joined from a link, the sheet goes down over the walk you're now in", async ({ browser }) => {
  const sb = await town();
  const id = (await sb.as(ANA, "select (public.create_lobby($1, null, $2)).id", ["Saturday in the North End", JSON.stringify(NORTH_END.slice(0, 2))])).rows[0].id;
  const token = (await sb.as(ANA, "select (public.set_lobby_link($1, true)).token", [id])).rows[0].token;
  const { page } = await phone(browser, sb, CY);
  await page.goto(`/?lobby=${token}`);
  const sheet = dialog(page, "Saturday in the North End");
  await expect(sheet).toBeVisible();
  await expect(page.locator(".opening")).toBeHidden();
  await goesDown(page, () => sheet.getByRole("button", { name: "Join", exact: true }).click());
  await expect(page.locator(".editor-stops")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".route-card").first()).toBeVisible(); // one Back, out of the walk
});

// ---------- a page over the page, and the ways out of it ----------
async function bensPage(browser) { // Ana, on Ben's page, which she opened from Friends
  const { page } = await phone(browser, await town(), ANA);
  await openFeed(page);
  await page.locator(".feed-people").click();
  const friends = dialog(page, "Friends"), ben = dialog(page, "Ben");
  await friends.locator(".person", { hasText: "Ben" }).locator(".person-open").click();
  await expect(ben.getByRole("button", { name: "Remove friend" })).toBeVisible();
  await expect.poll(() => ben.evaluate(el => el.getAnimations().length)).toBe(0);
  await page.waitForTimeout(300); // the browser's own steps through its history
  return { page, friends, ben };
}
const benSeen = () => { const ben = document.querySelector("dialog.person-page"); return ben?.open ? `${getComputedStyle(ben).opacity} ${Math.round(ben.getBoundingClientRect().top)}` : "gone"; };

test("Escape at a question takes the question away, not the page it's on", async ({ browser }) => {
  const { page, ben } = await bensPage(browser);
  await ben.getByRole("button", { name: "Remove friend" }).click();
  await expect(ben.locator(".confirm-step")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ben.locator(".confirm-step")).toHaveCount(0);
  await page.waitForTimeout(400);
  await expect(ben).toBeVisible();
  await expect(ben.getByRole("button", { name: "Remove friend" })).toBeFocused();
});
for (const how of ["Cancel", "Escape"]) test(`a question on someone's page called off with ${how}: the page stays, and the button that asked has the focus`, async ({ browser }) => {
  const { page, ben } = await bensPage(browser);
  for (const [opens, asks] of [["Block", "Block Ben"], ["Report", "Reason for the report"]]) {
    const button = ben.getByRole("button", { name: opens, exact: true }), question = ben.getByRole("group", { name: asks });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => question.evaluate(el => el.contains(document.activeElement)), opens).toBe(true); // it's heard, and Escape is its own
    if (how === "Escape") await page.keyboard.press("Escape"); else await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toHaveCount(0);
    await expect(ben).toBeVisible();
    await expect(button).toBeFocused();
  }
});
test("a report keeps the focus on its reason while it's asked and when it fails; then its answer has it", async ({ browser }) => {
  const { page, ben } = await bensPage(browser), question = ben.getByRole("group", { name: "Reason for the report" }), spam = question.getByRole("button", { name: "Spam" });
  let refuse, sent = 0; const asked = new Promise(done => { refuse = done; });
  await page.route(/\/rest\/v1\/reports/, async route => { if (sent++) return route.fallback(); await asked; await route.abort(); });
  await ben.getByRole("button", { name: "Report", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(spam).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(question.getByRole("button", { name: "Offensive" })).toBeDisabled();
  await page.keyboard.press("Enter"); // pressed again while it waits: nothing more is sent
  await page.waitForTimeout(100);
  await expect(spam).toBeFocused();
  refuse();
  await expect(question.getByRole("alert")).toBeVisible();
  await expect(spam).toBeFocused();
  expect(sent).toBe(1);
  await page.keyboard.press("Enter");
  await expect(ben.getByRole("status").filter({ hasText: "Thanks. We’ll take a look." })).toBeFocused();
});
test("Report in a walk's menu closes the menu: Cancel gives the focus back to the menu's own button", async ({ browser }) => {
  const sb = await town(); await sb.share(BEN, { title: "Cannoli", area: "North End", stops: NORTH_END });
  const { page } = await phone(browser, sb, ANA); await openFeed(page);
  const card = page.locator(".share-card", { hasText: "Cannoli" }), more = card.locator(".share-more summary"), question = card.getByRole("group", { name: "Reason for the report" });
  for (const how of ["Escape", "Cancel"]) {
    await more.focus();
    await page.keyboard.press("Enter");
    await card.getByRole("button", { name: "Report", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(question).toBeFocused();
    if (how === "Escape") await page.keyboard.press("Escape"); else await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toHaveCount(0);
    await expect(dialog(page, "Feed")).toBeVisible();
    await expect(more).toBeFocused();
  }
});
test("swiped back from someone's page: it's gone at once, and Friends is there", async ({ browser }) => {
  const { page, friends } = await bensPage(browser);
  await swiping(page);
  expect(steps(await frames(page, benSeen, () => page.goBack(), 500))).toEqual(["1 0", "gone"]);
  await expect(friends).toBeVisible();
});
test("the phone's own Back, twice and quickly, leaves someone's page and then Friends", async ({ browser }) => {
  const { page, friends, ben } = await bensPage(browser);
  await page.evaluate(() => {
    const ben = document.querySelector("dialog.person-page"), back = refusable => { if (ben.dispatchEvent(new Event("cancel", { cancelable: refusable }))) ben.close(); };
    back(true);
    setTimeout(() => back(false), 60);
  });
  await expect(ben).toHaveCount(0);
  await expect(friends).toHaveCount(0);
  await expect(dialog(page, "Feed")).toBeVisible();
  await expect(page.locator(".feed-people")).toBeFocused();
});
