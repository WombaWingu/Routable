import AxeBuilder from "@axe-core/playwright";
import { ANA, BACK_BAY, BEN, CY, dialog, expect, nav, NORTH_END, openFeed, phone, shot, test, town, wake } from "./social-town.mjs";

// Looking after Community from the app: Ben is on the owner's list, Ana and Cy aren't. Over the real migrations.
const MODERATOR = async sb => { await sb.db.query("insert into private.moderators (user_id) values ($1)", [BEN]); };
const openReports = async page => {
  await nav(page, "Settings").click();
  await page.getByRole("button", { name: /^Reports/ }).click();
  await expect(dialog(page, "Reports")).toBeVisible();
  return dialog(page, "Reports");
};
const caseOf = (reports, title) => reports.locator(".report-cases > li", { has: reports.page().getByRole("heading", { name: title }) });

test("a report reaches the person who looks after Community; hiding it hides it for everyone, and it can be put back", async ({ browser }) => {
  const sb = await town(); await MODERATOR(sb);
  const id = await sb.share(CY, { title: "Reading rooms", area: "Back Bay", stops: BACK_BAY, audience: "public", caption: "Something that isn’t all right" });
  await sb.photograph(CY, id);
  const ana = await phone(browser, sb, ANA), ben = await phone(browser, sb, BEN);
  await openFeed(ana.page);
  await ana.page.getByRole("button", { name: "Community", exact: true }).click();
  const card = ana.page.locator(".share-card", { hasText: "Reading rooms" });
  await card.locator(".share-more summary").click();
  await card.getByRole("button", { name: "Report", exact: true }).click();
  await card.getByRole("button", { name: "Someone’s private details" }).click();
  await expect(card).toContainText("Thanks. We’ll take a look.");

  const reports = await openReports(ben.page), item = caseOf(reports, "Cy’s walk");
  await expect(item).toContainText("Shared with everyone");
  await expect(item).toContainText("Something that isn’t all right");
  await expect(item).toContainText("1 person reported it: someone’s private details.");
  await expect(item).not.toContainText("Ana");
  await expect(item.getByAltText("The photo that was reported")).toBeVisible();
  await shot(ben.page, "reports");
  await item.getByLabel("Note, for the record").fill("A home address in the caption");
  await item.getByRole("button", { name: "Hide the walk" }).click();
  await expect(reports.getByText("The walk is hidden. It’s under Decided if you change your mind.")).toBeFocused();
  await expect(reports.getByText("Nothing is waiting.")).toBeVisible();
  await wake(ana.page);
  await expect(ana.page.locator(".share-card")).toHaveCount(0);

  await reports.getByRole("button", { name: "Decided" }).click();
  await expect(caseOf(reports, "Cy’s walk")).toContainText("Hidden. A home address in the caption");
  await shot(ben.page, "reports-decided");
  await caseOf(reports, "Cy’s walk").getByRole("button", { name: "Put it back" }).click();
  await expect(caseOf(reports, "Cy’s walk")).toContainText("Kept.");
  await wake(ana.page);
  await expect(ana.page.locator(".share-card")).toHaveCount(1);
  await ben.page.goBack();
  await expect(ben.page.getByRole("button", { name: /^Reports/ })).toContainText("Nothing waiting");
});

test("someone can be held back from one of their comments, and let back", async ({ browser }) => {
  const sb = await town(); await MODERATOR(sb);
  const id = await sb.share(ANA, { title: "Cannoli", area: "North End", stops: NORTH_END, audience: "public" });
  const comment = (await sb.as(CY, "insert into public.share_comments (share_id, body) values ($1, 'Something cruel') returning id", [id])).rows[0].id;
  await sb.as(ANA, "insert into public.reports (reported_user, comment_id, reason) values ($1, $2, 'harassment')", [CY, comment]);
  const { page } = await phone(browser, sb, BEN), reports = await openReports(page), item = caseOf(reports, "Cy’s comment");
  await expect(item).toContainText("On “Cannoli”");
  await item.getByRole("button", { name: "Hold Cy back" }).click();
  await expect(item.getByRole("button", { name: "Cancel" })).toBeFocused();
  await item.locator(".confirm-step").getByRole("button", { name: "Hold Cy back" }).click();
  await expect(reports.getByText("Cy is held back.")).toBeVisible();
  await expect(sb.as(CY, "insert into public.share_comments (share_id, body) values ($1, 'Again')", [id])).rejects.toThrow();
  const { page: cy } = await phone(browser, sb, CY); // what they read when they go looking for people
  await openFeed(cy);
  await dialog(cy, "Feed").getByRole("button", { name: /^(Friends ·|Add friends|Find friends|Friends, )/ }).first().click();
  await cy.getByPlaceholder("Search by username").fill("alice_a");
  await cy.getByRole("button", { name: /^Add/ }).first().click();
  await expect(cy.getByText("You can’t add people or edit walks with friends right now.")).toBeVisible();
  await item.getByRole("button", { name: "Let Cy post again" }).click(); // the comment itself is still waiting
  await expect(reports.getByText("Cy can post again.")).toBeVisible();
  await sb.as(CY, "insert into public.share_comments (share_id, body) values ($1, 'Sorry')", [id]);
});

test("a case shows every version that was reported, and a decision from an old page is refused and shown as it stands", async ({ browser }) => {
  const sb = await town(); await MODERATOR(sb);
  await sb.db.query("insert into private.moderators (user_id) values ($1)", [ANA]);
  const id = await sb.share(ANA, { title: "Cannoli", area: "North End", stops: NORTH_END, audience: "public" });
  const comment = (await sb.as(CY, "insert into public.share_comments (share_id, body) values ($1, 'A threat') returning id", [id])).rows[0].id;
  await sb.as(ANA, "insert into public.reports (reported_user, comment_id, reason) values ($1, $2, 'harassment')", [CY, comment]);
  await sb.as(CY, "update public.share_comments set body = 'Lovely walk' where id = $1", [comment]);
  await sb.as(ANA, "insert into public.reports (reported_user, comment_id, reason) values ($1, $2, 'other')", [CY, comment]);
  await sb.as(CY, "insert into public.reports (reported_user, share_id, reason) values ($1, $2, 'spam')", [ANA, id]);

  const ana = await phone(browser, sb, ANA), ben = await phone(browser, sb, BEN);
  const anas = await openReports(ana.page), bens = await openReports(ben.page), item = caseOf(bens, "Cy’s comment");
  await expect(item.locator("blockquote")).toHaveText(["A threat", "Lovely walk"]);
  await expect(item).toContainText("They changed it, and it was reported again:");
  await expect(anas.locator(".report-cases > li")).toHaveCount(1); // the one about her own walk is for someone else
  await expect(bens.locator(".report-cases > li")).toHaveCount(2);
  await shot(ben.page, "reports-versions");

  await caseOf(anas, "Cy’s comment").getByRole("button", { name: "Hide the comment" }).click();
  await expect(anas.getByText("Nothing is waiting.")).toBeVisible();
  await item.getByRole("button", { name: "Keep the comment" }).click(); // Ben's page is from before
  await expect(bens.getByText("This changed while you were looking. Here’s how it stands now.")).toBeFocused();
  await expect(item).toHaveCount(0);
  expect((await sb.db.query("select action from private.moderation_log")).rows).toEqual([{ action: "hidden" }]);
  await bens.getByRole("button", { name: "Decided" }).click();
  await expect(caseOf(bens, "Cy’s comment").locator("blockquote")).toHaveText(["A threat", "Lovely walk"]);
});

test("nobody else sees Reports, and a failed decision says so and loses nothing", async ({ browser }) => {
  const sb = await town(); await MODERATOR(sb);
  await sb.share(CY, { title: "Reading rooms", area: "Back Bay", stops: BACK_BAY, audience: "public" });
  const ana = await phone(browser, sb, ANA);
  await nav(ana.page, "Settings").click();
  await expect(ana.page.getByRole("button", { name: "Blocked people" })).toBeVisible();
  await expect(ana.page.getByRole("button", { name: /^Reports/ })).toHaveCount(0);

  const share = (await sb.db.query("select id from public.walk_shares")).rows[0].id;
  await sb.as(ANA, "insert into public.reports (reported_user, share_id, reason) values ($1, $2, 'spam')", [CY, share]);
  const { page, flags } = await phone(browser, sb, BEN), reports = await openReports(page), item = caseOf(reports, "Cy’s walk");
  await item.getByLabel("Note, for the record").fill("Not spam");
  flags.offline = true;
  await item.getByRole("button", { name: "Keep the walk" }).click();
  await expect(item.getByText("That didn’t go through. Try again.")).toBeVisible();
  await expect(item.getByLabel("Note, for the record")).toHaveValue("Not spam");
  flags.offline = false;
  await item.getByRole("button", { name: "Keep the walk" }).click();
  await expect(reports.getByText("Nothing is waiting.")).toBeVisible();
  expect((await sb.db.query("select action, note from private.moderation_log")).rows).toEqual([{ action: "kept", note: "Not spam" }]);
});

for (const colorScheme of ["light", "dark"]) test(`Reports has no WCAG A/AA violations and fits 320 px, ${colorScheme}`, async ({ browser }) => {
  const sb = await town(); await MODERATOR(sb);
  const id = await sb.share(CY, { title: "A title that goes on for quite a while, as some do", area: "Back Bay", stops: BACK_BAY, audience: "public", caption: "https://example.com/averyveryveryveryveryveryveryveryverylongaddresswithoutaspace" });
  await sb.as(ANA, "insert into public.reports (reported_user, share_id, reason) values ($1, $2, 'spam')", [CY, id]);
  await sb.as(CY, "update public.walk_shares set caption = 'Changed' where id = $1", [id]);
  const { page } = await phone(browser, sb, BEN, { colorScheme, reducedMotion: "reduce", viewport: { width: 320, height: 568 } }), reports = await openReports(page);
  await expect(reports.getByText("They’ve changed it since. It now says:")).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, `reports-${colorScheme}-320`);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).exclude(".leaflet-tile-pane").exclude(".map-tiles").analyze();
  expect(violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.querySelector(".reports-page").scrollWidth <= window.innerWidth)).toBe(true);
});
