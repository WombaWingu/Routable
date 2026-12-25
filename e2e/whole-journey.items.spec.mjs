import { ANA, BEN, CY, dialog, expect, nav, openFeed, phone, seeWalks, shot, test, town, wake } from "./social-town.mjs";
import { PAGE_NOW } from "./test.mjs";
// One outing from the first question to the last delete, across everything that was built apart: suggestions, saving, an
// account made on the way, two phones, a friend, a dropped signal, a photo, the finish, the replay, sharing and deleting.
// On the build with every switch of the closed beta on ("items" in playwright.config.mjs), over the real migrations.
// Not covered: Google's own map, Supabase's own sign-in and storage, a real phone.
test.describe.configure({ timeout: 150_000 });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const signal = (page, flags, on) => { flags.offline = !on; return page.evaluate(on => {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => on });
  window.dispatchEvent(new Event(on ? "online" : "offline"));
}, on); };
const picture = page => page.evaluate(() => {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1600, height: 1200 }), g = canvas.getContext("2d");
  g.fillStyle = "#2f6f8f"; g.fillRect(0, 0, 1600, 1200);
  return canvas.toDataURL("image/jpeg", .9).split(",")[1];
}).then(data => ({ name: "IMG_1.jpg", mimeType: "image/jpeg", buffer: Buffer.from(data, "base64") }));
const later = async (page, minutes) => page.clock.setFixedTime(new Date(await page.evaluate(() => Date.now()) + minutes * 60_000));
const google = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("routable.googleCalls.v2") ?? "null")?.counts ?? {});
const home = async page => { await page.getByRole("button", { name: "All walks" }).click(); await expect(nav(page, "Me")).toBeVisible(); };

test("one outing, from what you like to a delete that stays deleted", async ({ browser }) => {
  const sb = await town(), step = (name, fn) => test.step(name, fn);
  const { page, flags } = await phone(browser, sb, ANA, { guest: true, geolocation: { latitude: 42.3641, longitude: -71.0542 }, permissions: ["geolocation"] });
  page.setDefaultTimeout(10_000);
  const asked = []; // every request this phone makes to the account's server; the first page load isn't in it
  page.on("request", request => { const url = new URL(request.url()); if (/supabase/.test(url.hostname) && request.method() !== "OPTIONS")
    asked.push(`${request.method()} ${url.pathname.replace(/^\/(rest|auth|storage)\/v1\//, "$1/").replace(/^(storage\/object\/(sign\/)?[a-z-]+).*/, "$1")}`); });
  const kept = async (kind, who = ANA) => (await sb.db.query("select value from public.profile_items where user_id = $1 and kind = $2 and not deleted", [who, kind])).rows.map(row => row.value);
  const walks = async () => (await kept("walk")).map(walk => walk.title);
  const card = on => on.locator(".route-card").filter({ hasText: title }).first(); // walks you made are in the list with the rest
  let title, laptop, ben, lobby, names;

  await step("1. a guest says what they like and builds a suggested walk", async () => {
    await button(page, "See the walks").click();
    await button(page, "Near me").click();
    const cards = page.locator(".start-here ul:not(.editor-add-list) > li > button");
    await expect(cards).toHaveCount(3);
    await page.getByRole("button", { name: /^What you like/ }).click();
    await dialog(page, "What you like").getByRole("button", { name: "History" }).click();
    await page.keyboard.press("Escape");
    await expect(cards).toHaveCount(3);
    await shot(page, "journey-01-suggested");
    await cards.first().click();
    await expect(button(page, "Start walk")).toBeVisible();
  });

  await step("3 and 4. they change it while the map is still moving to it, and save on a slow connection", async () => {
    await button(page, "Modify").click(); // straight away: the map is on its way to the new walk
    await page.getByRole("button", { name: /^Remove / }).nth(1).click();
    await button(page, "Save walk").click();
    await expect(page.getByText("Walk saved.")).toBeVisible();
    title = await page.locator("#walk-title").innerText();
    expect(title).not.toContain("your version"); // of a suggestion there's no other
    names = await page.locator(".plan-stops").innerText();
    await shot(page, "journey-04-saved");
  });

  await step("2. they make an account, and the walk and what they like come with them", async () => {
    await home(page);
    await nav(page, "Settings").click();
    await page.getByRole("button", { name: /^Sign in or create an account/ }).click();
    await button(page, "Create an account instead").click();
    await page.getByLabel("Display name").fill("Ana");
    await page.getByLabel(/^Username/).fill("ana_new");
    await page.getByLabel("Email").fill("ana@example.invalid");
    await page.getByLabel(/^Password/).fill("a-long-password");
    flags.lateAnswer = 1500;
    await page.locator("form").getByRole("button", { name: "Create an account", exact: true }).click();
    await expect(nav(page, /^Feed/)).toBeVisible();
    await expect.poll(async () => (await kept("custom")).map(walk => walk.title), { timeout: 15_000 }).toEqual([title]);
    expect((await kept("setting")).map(value => JSON.stringify(value)).join()).toContain("history");
    flags.lateAnswer = 0;
    await shot(page, "journey-02-account");
  });

  await step("5. the same walk is on their laptop", async () => {
    laptop = await phone(browser, sb, ANA);
    laptop.page.setDefaultTimeout(10_000);
    await seeWalks(laptop.page);
    await expect(card(laptop.page)).toBeVisible();
    await shot(laptop.page, "journey-05-laptop");
  });

  await step("6 to 8. a friend is asked along, suggests a place, and the walk takes it in", async () => {
    await nav(page, "Map").click();
    await seeWalks(page);
    await card(page).click();
    await page.locator(".with-friends-link").click();
    const ask = dialog(page, "Invite people");
    await ask.getByRole("button", { name: "Invite" }).click();
    await expect(ask.getByText("Invited", { exact: true })).toBeVisible();
    await ask.getByRole("button", { name: "Done" }).click();
    lobby = (await sb.db.query("select id, title, stops from public.lobbies")).rows[0];
    ben = await phone(browser, sb, BEN);
    ben.page.setDefaultTimeout(10_000);
    await seeWalks(ben.page);
    await ben.page.getByRole("button", { name: /^(Join|Accept)/ }).first().click();
    const talk = async who => { await who.locator(".talk-open").first().click(); return dialog(who, lobby.title); };
    const his = await talk(ben.page);
    await his.getByRole("button", { name: "Suggest a place" }).click();
    await his.locator(".editor-add-list button").first().click();
    await expect(his.locator(".suggested:not([inert])")).toHaveCount(1);
    await wake(page);
    const hers = await talk(page);
    await hers.getByRole("button", { name: "Add to the walk" }).click();
    await expect(hers.locator(".suggested:not([inert])")).toHaveAttribute("data-status", "added");
    const stops = (await sb.db.query("select stops from public.lobbies")).rows[0].stops;
    expect(stops.length).toBe(lobby.stops.length + 1);
    lobby.stops = stops;
    await shot(page, "journey-07-added");
    await page.keyboard.press("Escape");
    await expect(page.locator(".editor-stops")).toContainText(stops.at(-1).name);
    title = `${stops[0].name} to ${stops.at(-1).name}`; // it ends somewhere else now, and so does its name, on both phones
    await expect.poll(async () => (await sb.db.query("select title from public.lobbies")).rows[0].title).toBe(title);
    await shot(page, "journey-08-route");
  });

  await step("9. the walk begins", async () => {
    await button(page, "Walk this").click();
    await button(page, "Start walk").click();
    await expect(button(page, "I’m here")).toBeVisible();
    await expect(page.locator("#sheet")).toContainText(lobby.stops[0].name);
  });

  await step("10. the phone loses where it is, and the walk goes on", async () => {
    await page.context().setGeolocation(null);
    await page.waitForTimeout(500);
    await button(page, "I’m here").click();
    await page.getByRole("button", { name: /^Walk to / }).click();
    await shot(page, "journey-10-no-place");
  });

  await step("11 to 13. a photo with no signal, a reload, and the walk is picked up where it was", async () => {
    await signal(page, flags, false);
    await later(page, 6);
    await page.locator(".snap input[type=file]").setInputFiles(await picture(page));
    await expect(page.locator(".snap-roll")).toContainText("1 on the roll");
    await page.reload();
    await shot(page, "journey-12-reloaded");
    await button(page, "Resume walk").click();
    await expect(page.locator(".snap-roll")).toContainText("1 on the roll");
  });

  await step("14 and 15. the next stop is skipped, and the walk is finished at the last", async () => {
    await expect(button(page, "I’m here")).toBeVisible();
    await shot(page, "journey-13-resumed");
    const card = page.getByRole("button", { name: "Show the card" }); // on the way, the map has the screen
    if (await card.isVisible()) await card.click();
    await page.getByRole("button", { name: /^Stops ·/ }).click();
    const skip = page.locator(".walk-stops").getByRole("button", { name: /^Skip / });
    await expect(skip).toHaveAttribute("aria-label", `Skip ${lobby.stops[1].name}`);
    await skip.click();
    await button(page, "I’m here").click();
    await button(page, "Finish the walk").click();
    await expect(page.locator(".finish")).toBeVisible();
    await shot(page, "journey-15-finish");
await expect(page.locator(".finish")).toContainText("2 stops"); // the skipped one isn't one of them
    await expect(page.locator(".finish")).not.toContainText(lobby.stops[1].name);
    await expect(page.locator(".finish")).toContainText("Browse the market hall"); // known again after a walk that carried only names
  });

  const files = async () => (await sb.db.query("select name from storage.objects where bucket_id = 'activity-photos'")).rows.length;
  await step("16 and 17. the signal comes back: the walk is saved, and the photo once they say so", async () => {
    expect(await kept("walk"), "nothing got out without a signal").toEqual([]);
    await signal(page, flags, true);
    await expect(page.locator(".finish-saved").first()).toContainText("Saved to your Boston", { timeout: 15_000 });
    await expect.poll(walks).toEqual([title]);
    await page.waitForTimeout(2500);
    expect(await files(), "no photo leaves before the answer").toBe(0);
    await button(page, "Keep them").click();
    await expect(page.locator(".keep-photos")).toContainText("Only you can see", { timeout: 15_000 });
    await expect.poll(files).toBe(1);
    const [walk] = await kept("walk");
    expect(walk.walked.map(stop => stop.name)).toEqual([lobby.stops[0].name, lobby.stops[2].name]);
    expect(walk).toMatchObject({ status: "completed", visited: [0, 2], skipped: [1] });
    // the whole outing's paid Google calls on this phone, so a change that asks for more is seen here
    const paid = await google(page);
    expect(paid.nearby ?? 0, "nothing searches around by itself").toBe(0);
    expect(paid.routes).toBeLessThanOrEqual(6);
    const counts = Object.entries(Object.groupBy(asked, what => what)).map(([what, all]) => `${all.length} × ${what}`).sort((a, b) => parseInt(b) - parseInt(a));
    await test.info().attach("requests", { body: JSON.stringify({ paid, asked: asked.length, counts }, null, 1), contentType: "application/json" });
    if (process.env.SHOW) console.log(JSON.stringify({ paid, asked: asked.length, counts }, null, 1));
    // sitting still asks for nothing: no polling in someone's pocket
    const still = asked.length;
    await page.waitForTimeout(5000);
    expect(asked.slice(still)).toEqual([]);
  });

  await step("18. Your Boston has the places they were at, not the one they skipped", async () => {
    await button(page, "See your Boston").click();
    const boston = page.locator(".profile-page");
    await expect(boston).toContainText(`One walk in ${PAGE_NOW.toLocaleString("en-US", { month: "long", timeZone: "America/New_York" })}, through the North End and Downtown.`);
    await expect(boston).toContainText("2 stops");
    await expect(boston.locator(".photographs .photo-open")).toHaveCount(1);
    await shot(page, "journey-18-your-boston");
  });

  await step("19. the replay tells the same walk", async () => {
    await page.locator(".profile-page").getByRole("button", { name: "Replay your journey" }).click();
    const replay = dialog(page, `Replay of ${title}`);
    await expect(replay).toBeVisible();
    await expect(replay.locator(".replay-stop")).toHaveCount(2);
    await page.getByRole("slider", { name: "Replay position" }).focus();
    for (let i = 0; i < 12 && !await button(page, "Watch again").first().isVisible(); i++) {
      await expect(replay).not.toContainText(lobby.stops[1].name);
      await page.keyboard.press("ArrowRight");
    }
    await page.keyboard.press("End");
    await expect(replay).toContainText("2 stops");
    await shot(page, "journey-19-replay");
    await page.keyboard.press("Escape");
    await expect(replay).toHaveCount(0);
  });

  const shares = async who => (await sb.as(who, "select title, stops from public.walk_shares")).rows;
  await step("20 and 21. shared with friends, seen by a friend and by no one else, then taken back", async () => {
    await page.locator(".profile-page .feed-list").getByRole("button", { name: new RegExp(title) }).first().click();
    await page.locator(".share-open").click();
    const sheet = dialog(page, "Share this walk");
    await sheet.getByRole("radio", { name: /^Friends/ }).first().check();
    await sheet.getByRole("button", { name: "Share with friends" }).click();
    await expect(sheet).toHaveCount(0);
    expect((await shares(BEN)).map(share => share.stops.map(stop => stop.name))).toEqual([[lobby.stops[0].name, lobby.stops[2].name]]); // where they were, not what was planned
    expect(await shares(CY)).toEqual([]);
    await ben.page.goto("/");
    await openFeed(ben.page);
    const seen = dialog(ben.page, "Feed").locator(".share-card").filter({ hasText: title });
    await expect(seen).toHaveCount(1);
    await expect(seen).not.toContainText(lobby.stops[1].name);
    await shot(ben.page, "journey-20-friend");
    await page.goto("/");
    await openFeed(page);
    await page.getByLabel(`More for ${title}`).click();
    await button(page, "Stop sharing").click();
    await page.locator(".share-menu .confirm-step").getByRole("button", { name: "Stop sharing" }).click();
    await expect.poll(async () => (await shares(BEN)).length).toBe(0);
    await wake(ben.page);
    await expect(seen).toHaveCount(0);
    expect(await walks(), "it's still theirs").toEqual([title]);
  });

  await step("22 and 23. deleted here with its photo, gone from the laptop that was away, and it stays gone", async () => {
    await wake(laptop.page);
    await nav(laptop.page, "Me").click();
    await expect(laptop.page.locator(".profile-page")).toContainText(title, { timeout: 15_000 });
    await signal(laptop.page, laptop.flags, false);
    await nav(page, "Me").click();
    await page.locator(".profile-page .feed-list").getByRole("button", { name: new RegExp(title) }).first().click();
    await button(page, "Remove from your history").click();
    await expect(page.getByRole("alertdialog")).toContainText("Photos taken on the way are deleted too.");
    await button(page, "Remove").click();
    await expect.poll(walks).toEqual([]);
    await expect.poll(files).toBe(0);
    await signal(laptop.page, laptop.flags, true);
    await expect(laptop.page.locator(".profile-page")).not.toContainText(title, { timeout: 15_000 });
    await laptop.page.reload();
    await page.waitForTimeout(3000); // longer than a save waits: neither phone brings it back
    expect(await walks()).toEqual([]);
    expect(await kept("memory")).toEqual([]);
    expect(await files()).toBe(0);
    await shot(laptop.page, "journey-23-gone");
  });
});

// The same outing with every step cut off, doubled or answered late. What the pieces do alone is in sync.items,
// photos.items and durability; this is what they do to each other.
/** The app opened again, and this tab in it. It may open on the walk you were on, a moment after the tabs show. */
const tab = async (page, name) => { await page.goto("/"); await expect(async () => {
  const back = page.getByRole("button", { name: "All walks" });
  if (await back.isVisible()) await back.click({ timeout: 1000 });
  await nav(page, name).click({ timeout: 1000 });
}).toPass({ timeout: 15_000 }); };

test("the same outing, interrupted at every step: one walk, one photo, one share, and nothing comes back", async ({ browser }) => {
  const sb = await town(), step = (name, fn) => test.step(name, fn);
  const { page, flags } = await phone(browser, sb, ANA, { guest: true });
  page.setDefaultTimeout(10_000);
  const kept = async kind => (await sb.db.query("select value from public.profile_items where user_id = $1 and kind = $2 and not deleted", [ANA, kind])).rows.map(row => row.value);
  const files = async () => (await sb.db.query("select name from storage.objects where bucket_id = 'activity-photos'")).rows.length;
  const shares = async () => (await sb.db.query("select id from public.walk_shares where owner = $1", [ANA])).rows.length;
  const twice = locator => locator.dblclick(); // a thumb that bounces
  const title = "Esplanade Sunset Loop";

  await step("a guest starts with no signal, on two taps", async () => {
    await page.goto("/?walk=esplanade-sunset-loop");
    await signal(page, flags, false);
    await twice(button(page, "Start walk"));
    await page.waitForTimeout(500);
    await expect(button(page, "I’m here"), "the second tap isn't an arrival").toBeVisible();
    await twice(button(page, "I’m here"));
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: /^Walk to / }).click(); // nor is it on to the next stop
    await later(page, 5);
    await page.locator(".snap input[type=file]").setInputFiles(await picture(page));
    await expect(page.locator(".snap-roll")).toContainText("1 on the roll");
  });

  await step("the page goes in the middle, twice, and the walk is there both times", async () => {
    for (let i = 0; i < 2; i++) {
      await page.reload();
      await button(page, "Resume walk").click();
      await expect(button(page, "I’m here")).toBeVisible();
      await expect(page.locator(".snap-roll")).toContainText("1 on the roll");
    }
    await button(page, "End").click();
    await twice(button(page, "End walk"));
    await expect(page.locator(".finish")).toBeVisible();
    await page.reload(); // before anything was sent anywhere
    expect((await kept("walk")).length).toBe(0);
  });

  await step("signing up fails once with no signal, says so, and works the second time; the walk comes along once", async () => {
    await tab(page, "Settings");
    await page.getByRole("button", { name: /^Sign in or create an account/ }).click();
    await button(page, "Create an account instead").click();
    await page.getByLabel("Display name").fill("Ana");
    await page.getByLabel(/^Username/).fill("ana_new");
    await page.getByLabel("Email").fill("ana@example.invalid");
    await page.getByLabel(/^Password/).fill("a-long-password");
    const send = page.locator("form").getByRole("button", { name: "Create an account", exact: true });
    await send.click();
    await expect(page.locator("form").getByRole("alert")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue("ana@example.invalid"); // nothing to type again
    await signal(page, flags, true);
    await send.click();
    await expect(nav(page, /^Feed/)).toBeVisible();
    await expect.poll(async () => (await kept("walk")).map(walk => [walk.title, walk.status]), { timeout: 15_000 }).toEqual([[title, "ended_early"]]);
  });

  await step("photos turned on in Settings while the answers come late, and the page is closed on them: one file", async () => {
    await tab(page, "Settings");
    await page.getByRole("button", { name: /^Walk photos/ }).click();
    flags.lateAnswer = 2000;
    await dialog(page, "Walk photos").getByRole("button", { name: "In my account" }).click();
    await page.waitForTimeout(600); // the file is there by now, and its answer isn't
    await page.reload();
    flags.lateAnswer = 0;
    await expect.poll(files, { timeout: 15_000 }).toBe(1);
    await expect.poll(async () => (await kept("memory")).length, { timeout: 15_000 }).toBe(1);
  });

  await step("shared on two taps while the answer comes late: one share, and one Stop takes it back", async () => {
    await tab(page, "Me");
    await page.locator(".profile-page .feed-list").getByRole("button", { name: new RegExp(title) }).first().click();
    await page.locator(".share-open").click();
    const sheet = dialog(page, "Share this walk");
    await sheet.getByRole("radio", { name: /^Friends/ }).first().check();
    flags.lateAnswer = 1200;
    await twice(sheet.getByRole("button", { name: "Share with friends" }));
    await expect(sheet).toHaveCount(0);
    flags.lateAnswer = 0;
    expect(await shares()).toBe(1);
    await page.goto("/");
    await openFeed(page);
    await page.getByLabel(`More for ${title}`).click();
    await button(page, "Stop sharing").click();
    await twice(page.locator(".share-menu .confirm-step").getByRole("button", { name: "Stop sharing" }));
    await expect.poll(shares).toBe(0);
  });

  await step("deleted with no signal, the page closed, and the signal back later: gone, photo and all", async () => {
    await tab(page, "Me");
    await page.locator(".profile-page .feed-list").getByRole("button", { name: new RegExp(title) }).first().click();
    await signal(page, flags, false);
    await button(page, "Remove from your history").click();
    await twice(button(page, "Remove"));
    await expect(page.locator(".profile-page .feed-list").getByText(title)).toHaveCount(0);
    expect((await kept("walk")).length, "the account hasn't heard yet").toBe(1);
    await page.reload();
    await page.waitForTimeout(500);
    await signal(page, flags, true);
    await expect.poll(async () => (await kept("walk")).length, { timeout: 15_000 }).toBe(0);
    await expect.poll(files, { timeout: 15_000 }).toBe(0);
    await expect.poll(async () => (await kept("memory")).length).toBe(0);
    await page.reload();
    await page.waitForTimeout(2500);
    expect((await kept("walk")).length).toBe(0);
    await expect(page.getByText(title, { exact: true }).and(page.locator(".finish *, .profile-page *"))).toHaveCount(0);
  });
});
