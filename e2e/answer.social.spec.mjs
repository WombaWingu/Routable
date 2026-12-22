import { frames, steps } from "./frames.mjs";
import { ANA, BEN, CY, dialog, expect, NORTH_END, openFeed, phone, seeWalks, test, town } from "./social-town.mjs";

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
