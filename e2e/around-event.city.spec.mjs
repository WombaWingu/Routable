// Planning before an event (NEXT_PUBLIC_EVENT_PLANS). The events are made up: the spec answers for the events table, and nothing asks Ticketmaster.
// The search itself is tested in lib/around-event.test.mjs; here it's what a person sees and does.
import AxeBuilder from "@axe-core/playwright";
import { expect, PAGE_NOW, test } from "./test.mjs";
import { calls, GARDEN, serveTown, town } from "./places-town.mjs";

test.describe.configure({ mode: "parallel" });
test.use({ viewport: { width: 390, height: 844 } });
const button = (page, name) => page.getByRole("button", { name, exact: true }), panel = page => page.locator(".start-here"), offers = page => page.locator(".start-here .keep-going-head");
const evening = (hour, minute = 0) => new Date(PAGE_NOW.getTime() + ((hour - 12) * 60 + minute) * 60_000).toISOString(); // tonight, by the pinned Saturday noon
const QUARTET = { id: "11111111-1111-4111-8111-111111111111", source: "manual", name: "Made-up Quartet", kind: "music", starts_at: evening(19, 30), ends_at: null, all_day: false, venue_name: "The Lantern Theater", point: GARDEN, place_id: null, url: null, price_note: null };
/** What the events table answers, until it's told something else. */
async function listings(page, rows) {
  const table = { rows };
  await page.route(/\/rest\/v1\/events/, route => {
    const days = new URL(route.request().url()).searchParams.getAll("starts_at"), [from, to] = ["gte.", "lt."].map(op => Date.parse(days.find(value => value.startsWith(op))?.slice(op.length)));
    return route.fulfill({ json: table.rows.filter(row => Date.parse(row.starts_at) >= from && Date.parse(row.starts_at) < to), headers: { "access-control-allow-origin": "*" } });
  });
  return table;
}
async function planBefore(page) {
  await page.goto("/");
  await button(page, "See the walks").click();
  await button(page, "Walk before it").click();
  await expect(page.getByRole("heading", { name: "Before Made-up Quartet" })).toBeVisible();
}
const minutes = text => { const [, h, m = "0"] = text.match(/^(\d+)(?::(\d+))? pm/); return Number(h) % 12 * 60 + Number(m); };

test("walks that get you to the door a quarter of an hour early, each with the time to start; earlier if you'd like", async ({ page }) => {
  await serveTown(page, town());
  await listings(page, [QUARTET]);
  await page.goto("/");
  const before = await calls(page);
  await planBefore(page);
  await expect(panel(page)).toContainText("7:30 pm at The Lantern Theater");
  await expect(panel(page)).toContainText(/walks? gets? you to the door by 7:15 pm/);
  expect(await offers(page).count()).toBeGreaterThan(0);
  for (const text of await offers(page).locator("strong").allInnerTexts()) { expect(text).toMatch(/^\d+(:\d+)? pm at /); expect(minutes(text)).toBeLessThan(7 * 60 + 15); }
  await expect(panel(page)).toContainText(/ min to the door from the last stop/);
  await expect(button(page, "Add a place you already know")).toHaveCount(0);
  await page.getByLabel("Be there").selectOption({ label: "45 min early" });
  await expect(panel(page)).toContainText("to the door by 6:45 pm");
  const { details = 0, nearby = 0 } = await calls(page);
  expect({ details, nearby }).toEqual({ details: before.details ?? 0, nearby: before.nearby ?? 0 });
  expect(await page.getByLabel("Be there").locator("option").allInnerTexts()).toEqual(["When it starts", "15 min early", "30 min early", "45 min early"]);
});

test("an event so soon that there's no time for a stop says that, not that nothing is near", async ({ page }) => {
  await serveTown(page, town());
  await listings(page, [{ ...QUARTET, starts_at: evening(13, 5) }]);
  await planBefore(page);
  await page.getByLabel("Be there").selectOption({ label: "45 min early" });
  await expect(panel(page)).toContainText("There’s too little time for a stop before it, if you’re to be there that early.");
});

test("a walk kept for tonight and opened too late says so and what still gets you there; changed, it's a walk like any other", async ({ page }) => {
  await serveTown(page, town());
  await listings(page, [QUARTET]);
  await planBefore(page);
  await offers(page).first().click();
  const walk = page.locator(".plan-detail");
  await expect(walk).toContainText("Good at that time");
  await walk.locator(".heart-button").first().click();
  const reopen = async hours => { // hours after noon
    await page.evaluate(at => sessionStorage.setItem("__later", at), hours * 3600_000);
    await page.goto("/");
    await page.locator(".bottom-nav button", { hasText: "Me" }).click();
    await page.locator(".coming-up").getByRole("button", { name: /Before Made-up Quartet/ }).click();
  };
  await page.addInitScript(() => { const later = Number(sessionStorage.getItem("__later") ?? 0); const at = Date.now() + later; globalThis.Date = new Proxy(Date, { construct: (Then, given) => new Then(...given.length ? given : [at]), get: (Then, key) => key === "now" ? () => at : Then[key] }); });
  await reopen(6.2);
  await expect(walk).toContainText(/This was timed from \d+(:\d+)? pm\. Begin at stop [23], .+, to be at The Lantern Theater by 7:15 pm\./);
  await expect(walk, "its hours were for another time").not.toContainText(/Good at that time|Good now|Hours unknown/);
  await reopen(7.2);
  await expect(walk).toContainText("It’s too late for this walk. Go straight to The Lantern Theater to be there by 7:15 pm.");
  const first = await walk.locator(".plan-stops strong").first().innerText();
  await button(page, "Modify").click();
  await expect(page.locator(".plan-editor input").first()).toHaveValue(`${first} to The Lantern Theater`);
});

test("the walk ends at the event, says when to start, and one you've kept says when the event has moved or gone", async ({ page }) => {
  await serveTown(page, town());
  const table = await listings(page, [QUARTET]);
  await planBefore(page);
  await offers(page).first().click();
  const walk = page.locator(".plan-detail");
  await expect(walk.getByRole("heading", { name: "Before Made-up Quartet" })).toBeVisible();
  await expect(walk.locator(".plan-stops strong").last()).toHaveText("The Lantern Theater");
  await expect(walk).toContainText(/Be at .+ at \d+(:\d+)? pm, and at The Lantern Theater by 7:15 pm/);
  await walk.locator(".heart-button").first().click();
  const reopen = async () => { // kept, it's in Me
    await page.goto("/");
    await page.locator(".bottom-nav button", { hasText: "Me" }).click();
    await page.locator(".coming-up").getByRole("button", { name: /Before Made-up Quartet/ }).click();
    await expect(walk.getByRole("heading", { name: "Before Made-up Quartet" })).toBeVisible();
  };
  table.rows = [{ ...QUARTET, starts_at: evening(20) }];
  await reopen();
  await expect(walk.getByText("Made-up Quartet now starts at 8:00 pm, not 7:30 pm.")).toBeVisible();
  await expect(walk).toContainText(/Be at .+ at \d+(:\d+)? pm, and at The Lantern Theater by 7:15 pm/); // your plan is as you left it
  table.rows = [];
  await reopen();
  await expect(walk.getByText("Made-up Quartet isn’t listed any more. It may be off or on another day, so check before you go.")).toBeVisible();
});

// That Try again then finds the walks was seen on a production build (24 Dec 2026): this server never fetches a piece of code twice.
test("when what it needs can't be had, it says that, not that nothing is near", async ({ page }) => {
  await serveTown(page, town());
  await listings(page, [QUARTET]);
  await page.route(/list-kit/, route => route.abort());
  await planBefore(page);
  await expect(panel(page).getByRole("alert")).toHaveText(/^Couldn’t load the places nearby\. Check your connection\. Try again$/);
  await expect(panel(page)).not.toContainText("We don’t know of anything");
});

test("the events can't be loaded: nothing is said about one, and the walks are all there", async ({ page }) => {
  await page.route(/\/rest\/v1\/events/, route => route.abort());
  await page.goto("/");
  await button(page, "See the walks").click();
  await expect(page.locator(".route-card").first()).toBeVisible();
  await expect(page.getByText("On this day")).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"]) test(`at 320 px, ${colorScheme}: nothing runs off the side, and no WCAG A or AA violations`, async ({ page }) => {
  await page.emulateMedia({ colorScheme });
  await page.setViewportSize({ width: 320, height: 568 });
  await serveTown(page, town());
  await listings(page, [QUARTET]);
  await planBefore(page);
  await expect(offers(page).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.waitForFunction(() => !document.getAnimations().some(({ playState, effect }) => playState === "running" && effect.getComputedTiming().endTime !== Infinity));
  expect((await new AxeBuilder({ page }).include(".start-here").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.map(({ id, nodes }) => `${id}: ${nodes[0].target}`)).toEqual([]);
});
