import { ANA, BACK_BAY, BEN, CY, dialog, expect, nav, NORTH_END, openFeed, openTalk, phone, planned, seeWalks, shot, test, town, wake } from "./social-town.mjs";

// What happens when things change under you: someone stops sharing, takes back a request, asks at the same moment, says
// something cruel, or a page is left open. Found by the release-hardening audit, 21 Dec 2026; each failed before its fix.
const community = page => page.getByRole("button", { name: "Community", exact: true }).click();
const titles = page => page.locator(".share-card h3");

test("a walk taken back leaves the Feed wherever it was, also below what you'd scrolled to", async ({ browser }) => {
  const sb = await town(), ids = [];
  for (let i = 1; i <= 23; i++) ids.push(await sb.share(ANA, { title: `Walk ${i}`, area: "North End", stops: NORTH_END }));
  const { page } = await phone(browser, sb, BEN);
  await openFeed(page);
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(titles(page)).toHaveCount(23);
  await expect(page.getByText("You’re all caught up")).toBeVisible();
  await sb.as(ANA, "delete from public.walk_shares where id = $1", [ids[1]]); // Walk 2, on the second page
  await sb.share(ANA, { title: "Walk 24", area: "North End", stops: NORTH_END });
  await wake(page);
  await expect(titles(page).first()).toHaveText("Walk 24");
  await expect(titles(page).filter({ hasText: /^Walk 2$/ })).toHaveCount(0);
  await expect(titles(page)).toHaveCount(23);
});

test("a walk open on your phone says it isn't available once its owner stops sharing it, and takes no more comments", async ({ browser }) => {
  const sb = await town();
  const id = await sb.share(ANA, { title: "Cannoli", area: "North End", stops: NORTH_END });
  const { page } = await phone(browser, sb, BEN);
  await openFeed(page);
  await page.getByRole("button", { name: "Open Cannoli" }).click();
  const walk = dialog(page, "Cannoli");
  await expect(walk.getByLabel("Add a comment")).toBeVisible();
  await sb.as(ANA, "delete from public.walk_shares where id = $1", [id]);
  await walk.getByLabel("Add a comment").fill("Still open?"); await walk.getByLabel("Add a comment").press("Enter");
  const gone = dialog(page, "This walk isn’t available");
  await expect(gone).toBeVisible();
  await shot(page, "walk-gone");
  await page.goBack();
  await expect(dialog(page, "Feed")).toBeVisible();
  await expect(page.locator(".share-card")).toHaveCount(0);

  const other = await sb.share(ANA, { title: "The harbor", area: "North End", stops: NORTH_END });
  await wake(page);
  await page.getByRole("button", { name: "Open The harbor" }).click();
  await expect(dialog(page, "The harbor")).toBeVisible();
  await sb.as(ANA, "delete from public.walk_shares where id = $1", [other]);
  await wake(page); // coming back to the phone is enough
  await expect(gone).toBeVisible();
});

test("two people asking each other at the same moment become friends, not an error", async ({ browser }) => {
  const sb = await town();
  await sb.share(CY, { title: "Reading rooms", area: "Back Bay", stops: BACK_BAY, audience: "public" });
  const { page } = await phone(browser, sb, BEN);
  await openFeed(page); await community(page);
  await page.locator(".share-by", { hasText: "Cy" }).click();
  const cy = dialog(page, "Cy");
  await expect(cy.getByRole("button", { name: "Add friend" })).toBeVisible();
  await sb.as(CY, "insert into public.friendships (addressee) values ($1)", [BEN]); // she asks first; his page doesn't know
  await cy.getByRole("button", { name: "Add friend" }).click();
  await expect(cy.getByRole("button", { name: "Remove friend" })).toBeVisible();
  expect((await sb.db.query("select status from public.friendships where $1 in (requester, addressee)", [CY])).rows).toEqual([{ status: "accepted" }]);
});

test("accepting a request that was taken back says so, and it goes", async ({ browser }) => {
  const sb = await town();
  await sb.as(CY, "insert into public.friendships (addressee) values ($1)", [BEN]);
  const { page } = await phone(browser, sb, BEN);
  await openFeed(page);
  await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
  await sb.as(CY, "delete from public.friendships where addressee = $1", [BEN]);
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByText("They took that request back.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);
});

test("one walk that can't be drawn doesn't end Community for everyone", async ({ browser }) => {
  const sb = await town();
  await sb.db.query("delete from private.action_counts");
  for (let i = 1; i <= 9; i++) await sb.share(CY, { title: `Old ${i}`, area: "Back Bay", stops: BACK_BAY, audience: "public" });
  for (let i = 1; i <= 9; i++) await sb.share(ANA, { title: `New ${i}`, area: "North End", stops: NORTH_END, audience: "public" });
  await sb.share(BEN, { title: "Broken", area: null, stops: [{ name: "\t", placeId: "x", point: [42, -71] }], audience: "public" });
  for (let i = 1; i <= 5; i++) await sb.share(BEN, { title: `Ben ${i}`, area: "North End", stops: NORTH_END, audience: "public" });
  const { page } = await phone(browser, sb, BEN);
  await openFeed(page); await community(page);
  await expect(titles(page)).toHaveCount(19);
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(titles(page)).toHaveCount(23);
});

test("someone who says something cruel on your walk can be blocked from what they said, with no page of their own", async ({ browser }) => {
  const sb = await town();
  const id = await sb.share(ANA, { title: "Cannoli", area: "North End", stops: NORTH_END, audience: "public" });
  await sb.as(CY, "insert into public.share_comments (share_id, body) values ($1, 'Something cruel')", [id]);
  await sb.as(BEN, "insert into public.share_comments (share_id, body) values ($1, 'Lovely')", [id]);
  const ana = await phone(browser, sb, ANA), ben = await phone(browser, sb, BEN);
  await openFeed(ana.page);
  await ana.page.getByRole("button", { name: "2 comments", exact: true }).click();
  const walk = dialog(ana.page, "Cannoli"), cruel = walk.locator(".comments li", { hasText: "Something cruel" });
  await cruel.getByRole("button", { name: "Report or block" }).click();
  await shot(ana.page, "comment-report");
  await cruel.getByRole("button", { name: "Harassment" }).click();
  await expect(cruel).toContainText("Thanks. We’ll take a look.");
  await cruel.getByRole("button", { name: "Block Cy" }).click();
  await expect(cruel.getByRole("button", { name: "Cancel" })).toBeFocused(); // it asks first
  await shot(ana.page, "comment-block");
  await cruel.getByRole("button", { name: "Block Cy" }).click();
  await expect(walk.locator(".comments li")).toHaveCount(1);
  await openFeed(ben.page);
  await ben.page.getByRole("button", { name: "1 comment", exact: true }).click(); // gone for her friend too
  await expect(dialog(ben.page, "Cannoli").locator(".comments")).not.toContainText("cruel");
});

test("photos get a new link once the old one has run out", async ({ browser }) => {
  const sb = await town();
  await sb.photograph(ANA, await sb.share(ANA, { title: "Swan boats", area: "Back Bay", stops: BACK_BAY }));
  const { page } = await phone(browser, sb, BEN);
  let signed = 0;
  page.on("request", request => { if (request.method() === "POST" && request.url().includes("/object/sign/share-photos")) signed++; });
  await openFeed(page);
  await expect(page.locator(".share-card img").first()).toBeVisible();
  expect(signed).toBe(1);
  await wake(page); await page.waitForTimeout(300);
  expect(signed).toBe(1); // still good: not asked for again
  await page.clock.setFixedTime(new Date(await page.evaluate(() => Date.now()) + 11 * 60_000));
  await wake(page);
  await expect.poll(() => signed).toBe(2);
});

test("taking someone off a walk asks first, and the list follows at once", async ({ browser }) => {
  const sb = await town(); await planned(sb, { ownerOnly: false });
  const { page } = await phone(browser, sb, ANA);
  await seeWalks(page);
  await page.locator(".with-friends-open").first().click();
  await page.getByRole("button", { name: "Remove Ben" }).click();
  await expect(page.getByText("They won’t see this walk or its conversation, and can’t join it again unless you invite them.")).toBeVisible();
  await shot(page, "lobby-remove");
  await page.locator(".lobby-bar .confirm-step").getByRole("button", { name: "Remove Ben" }).click();
  await expect(page.locator(".lobby-people li")).toHaveCount(1);
});

test("two quick taps on Edit with friends start one walk, not two", async ({ browser }) => {
  const sb = await town(), { page, flags } = await phone(browser, sb, ANA);
  await seeWalks(page);
  await page.locator(".route-card").first().click();
  const edit = page.locator(".with-friends-link");
  await expect(edit).toBeVisible();
  flags.slow = 200;
  await edit.evaluate(button => { button.click(); button.click(); });
  await expect(dialog(page, "Invite people")).toBeVisible();
  expect((await sb.db.query("select count(*)::int as n from public.lobbies")).rows[0].n).toBe(1);
});

test("blocking someone you're planning with, from what they said: they leave your walk, or you leave theirs", async ({ browser }) => {
  const sb = await town(), id = await planned(sb);
  await sb.as(ANA, "select public.send_lobby_message($1, $2, 'From Ana')", [crypto.randomUUID(), id]);
  await sb.as(BEN, "select public.send_lobby_message($1, $2, 'From Ben')", [crypto.randomUUID(), id]);
  const { page } = await phone(browser, sb, BEN), talk = await openTalk(page);
  await talk.getByRole("button", { name: "Report or block Ana’s message" }).click();
  await talk.getByRole("button", { name: "Block Ana", exact: true }).click();
  await expect(talk.getByText("You’ll leave this walk, and they can’t find or add you.")).toBeVisible();
  await talk.getByRole("button", { name: "Block Ana", exact: true }).click();
  await expect(talk).toHaveCount(0);
  await expect(page.getByText("You left that walk.")).toBeVisible();
  expect((await sb.db.query("select count(*)::int as n from public.lobby_members where user_id = $1", [BEN])).rows[0].n).toBe(0);
});

test("an account deleted on the server leaves this browser signed out, even when the sign-out call fails after it", async ({ browser }) => {
  const sb = await town(), { page } = await phone(browser, sb, BEN);
  await page.route(/\/auth\/v1\/logout/, route => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await nav(page, "Settings").click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0);
  await expect(page.getByText("Couldn’t delete your account")).toHaveCount(0);
  expect((await sb.db.query("select count(*)::int as n from auth.users where id = $1", [BEN])).rows[0].n).toBe(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.includes("auth-token")))).toEqual([]);
});

test("signal lost while deleting an account: it says so, nothing is half-gone, and trying again finishes it", async ({ browser }) => {
  const sb = await town(), { page, flags } = await phone(browser, sb, BEN);
  await sb.share(BEN, { title: "Ben’s walk", area: "North End", stops: NORTH_END });
  await nav(page, "Settings").click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  flags.offline = true;
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("Couldn’t delete your account. Try again.")).toBeVisible();
  expect((await sb.db.query("select (select count(*) from auth.users where id = $1)::int as users, (select count(*) from public.walk_shares where owner = $1)::int as walks", [BEN])).rows[0]).toEqual({ users: 1, walks: 1 });
  flags.offline = false;
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0);
  expect((await sb.db.query("select count(*)::int as n from auth.users where id = $1", [BEN])).rows[0].n).toBe(0);
});

test("two tabs: what one does, the other sees when you go back to it", async ({ browser }) => {
  const sb = await town();
  await sb.as(CY, "insert into public.friendships (addressee) values ($1)", [BEN]);
  const { page } = await phone(browser, sb, BEN), other = await page.context().newPage();
  await sb.open(other, BEN); await other.goto("/");
  await openFeed(page); await openFeed(other);
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);
  await other.getByRole("button", { name: "Accept" }).click(); // hasn't heard yet: already friends, so nothing goes wrong
  await expect(other.getByRole("button", { name: "Accept" })).toHaveCount(0);
  await expect(other.locator(".editor-error")).toHaveCount(0);
  expect((await sb.db.query("select count(*)::int as n from public.friendships where status = 'accepted' and $1 in (requester, addressee)", [CY])).rows[0].n).toBe(1);
});

test("a dropped connection in the Feed keeps what you were reading, says so, and Retry brings the rest", async ({ browser }) => {
  const sb = await town();
  await sb.share(ANA, { title: "Cannoli", area: "North End", stops: NORTH_END });
  const { page, flags } = await phone(browser, sb, BEN);
  await openFeed(page);
  await expect(page.locator(".share-card")).toHaveCount(1);
  await sb.share(ANA, { title: "The harbor", area: "North End", stops: NORTH_END });
  flags.offline = true;
  await wake(page);
  await expect(page.getByText("Couldn’t load shared walks.")).toBeVisible();
  await expect(page.locator(".share-card")).toHaveCount(1);
  flags.offline = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator(".share-card")).toHaveCount(2);
  await expect(page.getByText("Couldn’t load shared walks.")).toHaveCount(0);
});

test("the Feed fetches photos as they come near, not a page of them at once", async ({ browser }) => {
  const sb = await town();
  for (let n = 1; n <= 16; n += 1) await sb.photograph(BEN, await sb.share(BEN, { title: `Walk ${n}`, area: "Back Bay", stops: BACK_BAY }));
  const { page } = await phone(browser, sb, ANA), photos = new Set();
  page.on("request", request => { if (request.method() === "GET" && request.url().includes("/object/sign/share-photos/")) photos.add(request.url()); });
  await openFeed(page);
  await expect(page.locator(".share-card")).toHaveCount(16);
  await expect.poll(() => photos.size).toBeGreaterThan(0);
  await page.waitForTimeout(400);
  expect(photos.size).toBeLessThan(12); // how near is near is the browser's choice
  const last = page.locator(".share-card .share-media img").last();
  await last.scrollIntoViewIfNeeded();
  await expect.poll(() => last.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
});

for (const reducedMotion of ["no-preference", "reduce"]) test(`the menu on a walk in Community lies over the walk after it, motion ${reducedMotion}`, async ({ browser }) => {
  const sb = await town();
  await sb.share(BEN, { title: "Second", area: "North End", stops: NORTH_END, audience: "public" });
  await sb.share(CY, { title: "First", area: "Back Bay", stops: BACK_BAY, audience: "public" });
  const { page } = await phone(browser, sb, ANA, { reducedMotion });
  await openFeed(page); await community(page);
  await page.getByLabel("More for First").click();
  await page.getByRole("button", { name: "Block", exact: true }).click();
  await page.getByRole("button", { name: "Block Cy" }).click({ timeout: 4000 }); // the walk below covered it: blocking wasn't possible
  await expect(page.locator(".share-card")).toHaveCount(1);
  expect((await sb.db.query("select count(*)::int as n from public.blocks")).rows[0].n).toBe(1);
});

test("the page reloaded while a message is on its way: it arrives once, whether or not it had got there", async ({ browser }) => {
  const sb = await town(); await planned(sb);
  const { page, flags } = await phone(browser, sb, BEN), said = async () => (await sb.db.query("select body from public.lobby_messages order by created_at")).rows.map(row => row.body);
  let talk = await openTalk(page);
  // it got there, but the page went before the answer came
  flags.lateAnswer = 4000;
  await talk.getByLabel("Message").fill("At ten?"); await talk.getByLabel("Message").press("Enter");
  await expect.poll(said).toEqual(["At ten?"]);
  await page.reload(); flags.lateAnswer = 0;
  talk = await openTalk(page);
  await expect(talk.locator(".talk li")).toHaveCount(1);
  await wake(page); await page.waitForTimeout(500);
  await expect(talk.locator(".talk li")).toHaveCount(1); expect(await said()).toEqual(["At ten?"]);
  // it hadn't: the reload has to send it
  flags.offline = true;
  const box = talk.getByRole("textbox", { name: "Message" });
  await box.fill("Or eleven"); await box.press("Enter");
  await expect(talk.locator(".talk li").last()).toHaveAttribute("data-state", "failed");
  flags.offline = false;
  await page.reload();
  await expect.poll(said).toEqual(["At ten?", "Or eleven"]);
});

test("a heart you give on one phone, take back on another and give again on the first is on for both", async ({ browser }) => {
  const sb = await town(), heart = page => page.locator(".heart-button").first();
  const [one, two] = (await Promise.all([phone(browser, sb, ANA), phone(browser, sb, ANA)])).map(({ page }) => page);
  for (const page of [one, two]) await page.goto("/?walk=esplanade-sunset-loop");
  const inAccount = async () => (await sb.db.query("select data -> 'favorites' as ids from public.profile_state")).rows[0]?.ids.length === 1;
  for (const [here, there, on] of [[one, two, true], [two, one, false], [one, two, true]]) {
    await heart(here).click();
    await expect.poll(inAccount, { timeout: 8000 }).toBe(on);
    await wake(there);
    for (const page of [there, here]) await expect(heart(page)).toHaveAttribute("aria-pressed", String(on));
  }
});
