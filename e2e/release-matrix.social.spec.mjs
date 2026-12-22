import { readFileSync } from "node:fs";
import { ANA, BEN, CY, dialog, expect, nav, NORTH_END, openFeed, phone, seeWalks, test, wake } from "./social-town.mjs";
import { socialDb } from "./social-db.mjs";

// The release's own walk-through: four accounts on four phones, start to finish, each step done in the app. After every
// "can't", the same thing is tried straight at the database as that account, past anything the app hides.
const DEE = "00000000-0000-4000-8000-00000000000d";
const TITLE = "Freedom Trail Lite", STOPS = JSON.parse(readFileSync(new URL("../plans.enriched.json", import.meta.url), "utf8")).plans.find(plan => plan.slug === "freedom-trail-lite").stops
  .map(({ placeId, name, lat, lng }) => ({ id: placeId, placeId, name, point: [lat, lng] }));
const walked = { id: "done-1", walkId: "freedom-trail-lite", title: TITLE, area: "Downtown", category: "Sights", completedAt: "2026-12-20T17:00:00.000Z",
  miles: 1.1, minutes: 45, stops: STOPS.length, walked: STOPS, path: STOPS.map(stop => stop.point) };

test("release matrix: two friends, a stranger and a moderator, from the first request to a deleted account", async ({ browser }) => {
  test.setTimeout(120000);
  const sb = await socialDb(), step = test.step;
  for (const [id, name] of [[ANA, "Ana"], [BEN, "Ben"]]) await sb.db.query("update public.profiles set display_name = $2 where id = $1", [id, name]);
  await sb.person(CY, "Cy", "cy_c"); await sb.person(DEE, "Dee", "dee_d");
  await sb.db.query("insert into private.moderators (user_id) values ($1)", [DEE]);
  await sb.db.query("insert into public.profile_state (user_id, data) values ($1, $2)", [ANA, JSON.stringify({ completions: [walked] })]);
  const slow = page => { page.setDefaultTimeout(8000); return page; }; // a step that can't be done says which
  const names = Object.fromEntries((await sb.db.query("select id, username from public.profiles")).rows.map(row => [row.id, row.username]));
  const [ana, ben, cy, dee] = (await Promise.all([ANA, BEN, CY, DEE].map(id => phone(browser, sb, id)))).map(({ page }) => slow(page));
  const count = async (who, sql, args = []) => (await sb.as(who, `select count(*)::int as n from ${sql}`, args)).rows[0].n;
  const refused = (who, sql, args = []) => expect(sb.as(who, sql, args)).rejects.toThrow();
  const card = (page, title = TITLE) => page.locator(".share-card", { hasText: title });
  const side = (page, name) => dialog(page, "Feed").getByRole("button", { name, exact: true }).click();
  let share, lobby;

  await step("1. Ana asks Ben", async () => {
    await openFeed(ana);
    await dialog(ana, "Feed").getByRole("button", { name: /^(Friends ·|Add friends|Find friends|Friends, )/ }).first().click();
    await ana.getByPlaceholder("Search by username").fill(names[BEN]);
    await ana.getByRole("button", { name: /^Add/ }).first().click();
    await expect.poll(() => count(BEN, "public.friendships where status = 'pending'")).toBe(1);
    await sb.as(ANA, "update public.friendships set status = 'accepted'"); // she can't accept for him: nothing changes
    expect(await count(BEN, "public.friendships where status = 'pending'")).toBe(1);
    expect(await count(CY, "public.friendships")).toBe(0);
    await ana.goBack();
  });
  await step("2. Ben accepts", async () => {
    await openFeed(ben);
    await ben.getByRole("button", { name: "Accept" }).click();
    await expect.poll(() => count(ANA, "public.friendships where status = 'accepted'")).toBe(1);
  });
  await step("3. Ana shares a walk with friends", async () => {
    await wake(ana); await nav(ana, "Me").click();
    await ana.locator(".profile-page").getByRole("button", { name: new RegExp(TITLE) }).first().click();
    await ana.locator(".share-open").click();
    const sheet = dialog(ana, "Share this walk");
    await sheet.getByRole("radio", { name: /^Friends/ }).first().check();
    await sheet.getByRole("button", { name: "Share with friends" }).click();
    await expect(sheet).toHaveCount(0);
    share = (await sb.db.query("select id, audience from public.walk_shares")).rows[0];
    expect(share.audience).toBe("friends");
  });
  await step("4. Ben can open it", async () => {
    await wake(ben);
    await card(ben).getByRole("button", { name: `Open ${TITLE}` }).click();
    await expect(dialog(ben, TITLE)).toContainText(STOPS[1].name);
    await ben.goBack();
  });
  await step("5. Cy can't", async () => {
    await openFeed(cy); await side(cy, "Community");
    await expect(card(cy)).toHaveCount(0);
    expect(await count(CY, "public.walk_shares")).toBe(0);
    expect(await count(CY, "public.shared_walks('one', $1)", [share.id])).toBe(0);
    await refused(CY, "insert into public.share_comments (share_id, body) values ($1, 'x')", [share.id]);
    await refused(CY, "insert into public.share_reactions (share_id) values ($1)", [share.id]);
  });
  await ana.goBack(); // out of the walk's page, to where the tabs are
  if (!(await nav(ana, /^Feed/).isVisible())) await ana.goBack();
  await openFeed(ana);
  const audience = async (name, says) => {
    await wake(ana);
    await card(ana).getByRole("button", { name: `Open ${TITLE}` }).click();
    const mine = dialog(ana, TITLE);
    await mine.getByRole("button", { name: "Edit", exact: true }).click();
    await mine.getByRole("radio", { name }).check();
    await mine.getByRole("button", { name: "Save", exact: true }).last().click();
    await expect(mine).toContainText(says);
    await ana.goBack();
  };
  await step("6 and 7. Ana opens it to everyone, then to friends again; Cy's access follows both times", async () => {
    await audience(/^Everyone/, "Everyone with an account can see this.");
    await wake(cy); await expect(card(cy)).toHaveCount(1);
    await card(cy).getByRole("button", { name: `Open ${TITLE}` }).click();
    await dialog(cy, TITLE).getByLabel("Add a comment").fill("Something cruel");
    await dialog(cy, TITLE).getByLabel("Add a comment").press("Enter");
    await expect.poll(() => count(BEN, "public.share_comments")).toBe(1);
    await cy.goBack();
    await audience(/^Friends Friends see/, "Friends can see this.");
    await wake(cy); await expect(card(cy)).toHaveCount(0);
    expect(await count(CY, "public.shared_walks('one', $1)", [share.id])).toBe(0);
    await wake(ben); await expect(card(ben)).toHaveCount(1);
    expect(await count(BEN, "public.share_talk($1)", [share.id])).toBe(0); // what Cy said goes from view with Cy
    await audience(/^Everyone/, "Everyone with an account can see this.");
  });
  await step("8. Ana and Ben make a walk together", async () => {
    await nav(ana, "Map").click(); await seeWalks(ana);
    await ana.locator(".route-card").first().click();
    await ana.locator(".with-friends-link").click();
    await dialog(ana, "Invite people").getByRole("button", { name: "Invite" }).click();
    await expect(dialog(ana, "Invite people").getByText("Invited", { exact: true })).toBeVisible();
    await dialog(ana, "Invite people").getByRole("button", { name: "Done" }).click();
    lobby = (await sb.db.query("select id, title, stops from public.lobbies")).rows[0];
    await nav(ben, "Map").click(); await wake(ben); await seeWalks(ben);
    await ben.getByRole("button", { name: /^(Join|Accept)/ }).first().click();
    await expect.poll(async () => (await sb.db.query("select count(*)::int as n from public.lobby_members where status = 'joined'")).rows[0].n).toBe(2);
    await refused(CY, "select public.accept_lobby_invite($1)", [lobby.id]);
    expect(await count(CY, "public.lobbies")).toBe(0);
  });
  const talk = async page => { await page.locator(".talk-open").first().click(); const there = dialog(page, lobby.title); await expect(there.getByLabel("Message")).toBeVisible(); return there; };
  await step("9 and 10. Both write; Ben suggests a place twice; it's added once", async () => {
    const hers = await talk(ana), his = await talk(ben);
    await hers.getByLabel("Message").fill("Ten o’clock?"); await hers.getByLabel("Message").press("Enter");
    await his.getByLabel("Message").fill("Ten is good."); await his.getByLabel("Message").press("Enter");
    for (let i = 0; i < 2; i += 1) {
      await his.getByRole("button", { name: "Suggest a place" }).click();
      await his.locator(".editor-add-list button").first().click();
      await expect(his.locator(".suggested")).toHaveCount(1);
    }
    await wake(ana);
    await expect(hers.locator(".talk")).toContainText("Ten is good.");
    await hers.getByRole("button", { name: "Add to the walk" }).evaluate(button => { button.click(); button.click(); });
    await expect(hers.locator(".suggested")).toHaveAttribute("data-status", "added");
    const after = (await sb.db.query("select stops from public.lobbies where id = $1", [lobby.id])).rows[0].stops;
    expect(after.length).toBe(lobby.stops.length + 1);
    expect(new Set(after.map(stop => stop.placeId ?? stop.name)).size).toBe(after.length);
    await refused(CY, "select public.send_lobby_message(gen_random_uuid(), $1, 'hello')", [lobby.id]);
    expect(await count(CY, "public.lobby_messages")).toBe(0);
  });
  await step("11 and 12. Ana takes Ben off; what he could read, he can't", async () => {
    await ana.goBack();
    await ana.getByRole("button", { name: "Remove Ben" }).click();
    await ana.locator(".confirm-step").getByRole("button", { name: "Remove Ben" }).click();
    await expect(ana.locator(".lobby-people li")).toHaveCount(1);
    await wake(ben);
    await expect(ben.getByText("You were removed from that walk, or it ended.")).toBeVisible();
    expect(await count(BEN, "public.lobby_messages")).toBe(0);
    expect(await count(BEN, "public.lobbies")).toBe(0);
    await refused(BEN, "select public.send_lobby_message(gen_random_uuid(), $1, 'still here?')", [lobby.id]);
    await refused(BEN, "select public.accept_lobby_invite($1)", [lobby.id]);
  });
  await step("13. Ben reports what Cy said", async () => {
    await openFeed(ben); await wake(ben);
    await card(ben).getByRole("button", { name: `Open ${TITLE}` }).click();
    const page = dialog(ben, TITLE);
    await page.getByRole("button", { name: "Report or block" }).click();
    await page.getByRole("button", { name: "Harassment" }).click();
    await expect(page).toContainText("Thanks. We’ll take a look.");
    await ben.goBack();
    for (const who of [ANA, BEN, CY]) { expect(await count(who, "public.reports").catch(() => 0)).toBe(0); await refused(who, "select * from public.report_cases('open')"); }
  });
  await step("14. Dee looks and hides it", async () => {
    const comment = (await sb.db.query("select id from public.share_comments")).rows[0].id;
    await refused(CY, "select public.decide_report('comment', $1, false)", [comment]);
    await nav(dee, "Settings").click();
    await dee.getByRole("button", { name: /^Reports/ }).click();
    const reports = dialog(dee, "Reports");
    await expect(reports).toContainText("Something cruel");
    await expect(reports).not.toContainText("Ben");
    await reports.getByRole("button", { name: "Hide the comment" }).click();
    await expect(reports.getByText("Nothing is waiting.")).toBeVisible();
    expect(await count(BEN, "public.share_talk($1)", [share.id])).toBe(0);
    expect(await count(CY, "public.share_talk($1)", [share.id])).toBe(1); // still there for who wrote it
  });
  await step("15. Ana blocks Cy; an open Community shows Cy nothing of hers", async () => {
    expect(await count(CY, "public.shared_walks('community')")).toBe(1);
    await sb.share(CY, { title: "Cy’s loop", area: "North End", stops: NORTH_END, audience: "public" });
    await ana.goBack();
    await openFeed(ana); await side(ana, "Community"); await wake(ana);
    await ana.getByLabel("More for Cy’s loop").click();
    await ana.getByRole("button", { name: "Block", exact: true }).click();
    await ana.getByRole("button", { name: "Block Cy" }).click();
    await expect(card(ana, "Cy’s loop")).toHaveCount(0);
    await wake(cy); await expect(card(cy)).toHaveCount(0);
    expect(await count(CY, "public.walk_shares where owner = $1", [ANA])).toBe(0);
    expect(await count(CY, "public.search_people($1)", [names[ANA]])).toBe(0);
    await refused(CY, "insert into public.friendships (addressee) values ($1)", [ANA]);
    await refused(CY, "insert into public.share_comments (share_id, body) values ($1, 'x')", [share.id]);
  });
  await step("16. Ana deletes her account", async () => {
    await nav(ana, "Settings").click();
    await ana.getByRole("button", { name: "Delete my account" }).click();
    await ana.locator(".confirm-step").getByRole("button", { name: "Delete my account" }).click();
    await expect.poll(async () => (await sb.db.query("select count(*)::int as n from auth.users where id = $1", [ANA])).rows[0].n).toBe(0);
    for (const table of ["walk_shares where owner", "lobbies where owner", "friendships where $1 in (requester, addressee) and requester", "blocks where blocker", "lobby_messages where author", "profile_state where user_id", "profiles where id"])
      expect((await sb.db.query(`select count(*)::int as n from public.${table} = $1`, [ANA])).rows[0].n, table).toBe(0);
  });
  await step("17. Everyone else goes on", async () => {
    await wake(ben); await expect(card(ben)).toHaveCount(0);
    await expect(dialog(ben, "Feed")).toBeVisible();
    await side(ben, "Community"); await expect(card(ben, "Cy’s loop")).toHaveCount(1);
    await openFeed(cy).catch(() => {}); await wake(cy); await expect(card(cy, "Cy’s loop")).toHaveCount(1);
    await sb.as(BEN, "insert into public.friendships (addressee) values ($1)", [CY]);
    await dee.getByRole("dialog", { name: "Reports" }).getByRole("button", { name: "Decided" }).click();
    const decided = dialog(dee, "Reports").locator(".report-cases > li"); // the record of Cy's comment outlives the walk it was on
    await expect(decided).toHaveCount(1);
    await expect(decided).toContainText("Something cruel"); await expect(decided).toContainText("They’ve deleted it since.");
    await expect(dialog(dee, "Reports").getByRole("alert")).toHaveCount(0);
  });
});
