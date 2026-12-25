// Usage data as production sends it (docs/plan/2026-12-20-analytics-wiring.md; docs/designs/2026-12-20-analytics-screens.md),
// on the server built with NEXT_PUBLIC_ANALYTICS=on, opened as ontheway.one on this machine (e2e/usage.mjs). Nothing
// leaves the machine: every Supabase request is answered on the page.
import AxeBuilder from "@axe-core/playwright";
import { authKey, fakeUser, openAsAccount, sessionFor } from "./fake-supabase.mjs";
import { ITEMS, keptHere } from "./test.mjs";
import { alreadyTold, expect, SENTENCE, test, timeTheLine, usagePage, usageServer } from "./usage.mjs";

test.use(usagePage);

// ---- commit 3: the app open, the link flags, signing in and out --------------------------------------------------------------
test("the app open goes once, with the link's tester code and team flag, which leave the address bar", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?tester=abcdefghij&internal=1");
  await expect(page.getByRole("button", { name: "See the walks" })).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  await expect.poll(names).toEqual(expect.arrayContaining(["app_opened", "tester_code_entered"]));
  await page.waitForTimeout(500);
  expect(names().filter(name => name === "app_opened")).toHaveLength(1);   // React runs the first effect twice in development
  const opened = server.sent.find(event => event.name === "app_opened");
  expect([opened.props.entry, opened.props.first_on_device, opened.tester, opened.internal]).toEqual(["direct", true, "abcdefghij", true]);
  expect(server.sent.find(event => event.name === "tester_code_entered").props).toEqual({ via: "link" });
});

test("a walk link is a share_link app open", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await expect.poll(names).toContain("app_opened");
  expect(server.sent.find(event => event.name === "app_opened").props.entry).toBe("share_link");
});

test("signing in: what waited goes first as a visitor's, then this browser is linked to the account once", async ({ page }) => {
  const me = fakeUser("acct-1");
  const sb = await usageServer(page, { account: me });
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill("acct-1@example.test");
  await page.getByLabel("Password").fill("test-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
  await expect.poll(() => sb.log.filter(entry => entry.path === "/rest/v1/analytics_installs" && entry.method === "POST").length).toBe(1);
  expect(sb.server.calls[0]).toEqual({ names: ["app_opened"], withKey: true });   // never under the account (F34)
});

test("signing out: the queue goes under the session first; the tester code goes, the switch and the line stay as they were", async ({ page }) => {
  const me = fakeUser("acct-1");
  const sb = await usageServer(page, { account: me });
  await alreadyTold(page);
  await page.addInitScript(([key, session]) => {
    if (sessionStorage.getItem("e2e-started")) return;
    sessionStorage.setItem("e2e-started", "1");
    localStorage.setItem(key, session);
    localStorage.setItem("rt2:tester", "abcdefghij");
    localStorage.setItem("rt2:analytics:forget", JSON.stringify([{ id: "x", who: "someone-else", install: null }]));
  }, [authKey, JSON.stringify(sessionFor(me))]);
  await openAsAccount(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: "See the walks" })).toBeVisible();
  const kept = await page.evaluate(() => ["rt2:tester", "rt2:analytics:told", "rt2:analytics:forget"].map(key => localStorage.getItem(key)));
  expect(kept[0]).toBeNull();
  expect(kept.slice(1)).toEqual(["1", expect.stringContaining("someone-else")]);
  expect(sb.server.sent.map(event => event.name)).toEqual(expect.arrayContaining(["signout_started"]));
});

// ---- commit 4: "Delete my walk history" takes the usage data too (screens spec §1, §3.4; AC-36, AC-41 to AC-46) ------------
const DONE = { guest: "Your walk history is deleted from this browser.", account: "Your walk history is deleted from your account and this browser." };
const OWED = { guest: "Your usage data couldn’t be deleted just now, so ontheway tries again whenever it’s open here.",
  account: "Your usage data couldn’t be deleted just now, so ontheway tries again whenever you’re signed in here." };
const walked = { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z",
  miles: 1.2, minutes: 30, stops: 3, path: [] };
/** A browser with one finished walk (a guest's, or the account's when `me` is given) whose usage data has been sent. */
async function withHistory(page, me = null) {
  await page.addInitScript(([key, session, profile]) => {
    if (sessionStorage.getItem("e2e-seeded")) return;
    sessionStorage.setItem("e2e-seeded", "1");
    if (session) localStorage.setItem(key, session);
    localStorage.setItem("routable-profile", profile);
    localStorage.setItem("rt2:analytics:told", "1");
  }, [authKey, me ? JSON.stringify(sessionFor(me)) : null, JSON.stringify({ completions: [walked], ...(me ? { owner: me.id } : {}) })]);
}
async function deleteHistory(page) {
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  const confirm = page.getByRole("group", { name: "Delete my walk history" });
  await expect(confirm).toContainText("It also deletes the usage data sent about you so far. It can’t be undone."); // AC-36
  await confirm.getByRole("button", { name: "Delete my walk history" }).click();
}
const line = page => page.locator(".settings-page .plan-notice");
const HISTORY_GOES = ITEMS ? /\/rest\/v1\/rpc\/reset_walk_history/ : /\/rest\/v1\/walk_events/; // what the delete asks of the account

test("AC-42: a guest's delete the server confirms: the first sentence alone, with its check mark, and focus on it", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await withHistory(page);
  await page.goto("/");
  await expect.poll(names).toContain("app_opened");
  await deleteHistory(page);
  await expect(line(page)).toHaveText(DONE.guest);
  await expect(line(page)).toHaveAttribute("role", "status");
  await expect(line(page).locator("svg")).toHaveCount(1);
  await expect(line(page)).toBeFocused();
  expect(server.erases).toHaveLength(1);
  expect(server.erases[0].p_install).toBe(await page.evaluate(() => localStorage.getItem("rt2:install")));
});

test("AC-41, AC-44, AC-45: the erase doesn't answer: the walks go, the first sentence is up within a second, the second joins when it fails, and nothing comes back", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await withHistory(page);
  await page.goto("/");
  await expect.poll(names).toContain("app_opened");
  let answer;
  server.eraseHang = new Promise(resolve => { answer = resolve; });
  await deleteHistory(page);
  await expect(line(page)).toHaveText(DONE.guest, { timeout: 1500 });       // AC-44: it can't wait for the erase
  await expect(page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" })).toHaveCount(0); // nothing left to delete
  await expect(line(page)).toBeFocused();
  server.eraseStatus = 503; answer();
  await expect(line(page)).toHaveText(`${DONE.guest} ${OWED.guest}`);       // AC-41
  await expect(line(page).locator("svg")).toHaveCount(0);
  await expect(line(page).locator("button")).toHaveCount(0);
  await expect(line(page)).toBeFocused();                                   // AC-44: focus stays where it is
  await expect(line(page)).toBeInViewport();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:forget") ?? "[]").length)).toBe(1);
  server.eraseStatus = null;                                                // AC-45: the retry gets through while it's up
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => server.erases.length).toBe(2);
  await expect(line(page)).toHaveText(`${DONE.guest} ${OWED.guest}`);
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
  await expect(line(page)).toHaveCount(0);
});

for (const via of ["online", "start"]) {
  test(`AC-37: a guest's erase that failed is asked again at the next ${via}, before any usage data goes; nothing from before the delete is ever sent`, async ({ page }) => {
    const { server } = await usageServer(page);
    await withHistory(page);
    server.offline = true;                                                 // what the open records waits, and the erase fails
    await page.goto("/");
    await page.locator(".route-card").first().click();
    await page.getByRole("button", { name: "All walks" }).click();
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").map(entry => entry.e.event_id));
    expect(before.length).toBeGreaterThan(0);
    await deleteHistory(page);
    await expect(line(page)).toHaveText(`${DONE.guest} ${OWED.guest}`);
    const order = [];
    page.on("request", request => { const m = /rpc\/(log_events|forget_my_analytics)$/.exec(request.url()); if (m) order.push(m[1]); });
    server.offline = false;
    if (via === "online") await page.evaluate(() => window.dispatchEvent(new Event("online")));
    else await page.reload();                                              // the next start: a new app open waits behind it
    await expect.poll(() => order.includes("log_events")).toBe(true);
    expect(order[0]).toBe("forget_my_analytics");
    expect(server.sent.filter(event => before.includes(event.event_id))).toEqual([]);
  });
}

test("AC-43: signed in, the walks go and forget_my_analytics answers 503: both signed-in sentences", async ({ page }) => {
  const me = fakeUser("acct-1");
  const { server, names } = await usageServer(page, { account: me });
  await withHistory(page, me);
  await page.goto("/");
  await expect.poll(names).toContain("app_opened");
  server.eraseStatus = 503;
  await deleteHistory(page);
  await expect(line(page)).toHaveText(`${DONE.account} ${OWED.account}`);
  await expect(line(page)).toBeFocused();
});

test("AC-46: the walks themselves can't be deleted: nothing is, today's error shows, and this line doesn't", async ({ page }) => {
  const me = fakeUser("acct-1");
  const { server, names } = await usageServer(page, { account: me });
  await withHistory(page, me);
  await page.goto("/");
  await expect.poll(names).toContain("app_opened");
  await page.route(HISTORY_GOES, route => route.abort("internetdisconnected"));
  await deleteHistory(page);
  await expect(page.locator(".settings-page [role=alert]")).toHaveText(ITEMS ? "Couldn’t delete your history from your account, so nothing was deleted. Try again." // in one go, or not at all
    : "Couldn’t delete all of your history, so some of it is still there. Try again.");
  await expect(line(page)).toHaveCount(0);
  expect(server.erases).toHaveLength(0);
  expect(await keptHere(page).then(profile => profile.completions.length)).toBe(1);
});

// ---- commit 5: Profile's "Usage data" row and its tester code (screens spec §3.2, §3.3; AC-19 to AC-35) ---------------------
const ON_WORDS = "Turning this off sends one last note with today’s date, so you aren’t counted as someone who left. After that, no usage data is sent.";
const OFF_WORDS = "No usage data is sent from this browser. Any other phone or browser has its own switch, and clearing this site’s data turns this back on.";
const WAITING = "One last note, with the date you turned it off, is still waiting. It goes once ontheway is open and can connect.";
/** Settings from the list, past Welcome when it shows (a guest's first visit in this browser). */
async function toSettings(page) {
  const [see, profile] = [page.getByRole("button", { name: "See the walks" }), nav(page).getByRole("button", { name: "Settings" })];
  await expect(see.or(profile)).toBeVisible();
  if (await see.isVisible()) await see.click();
  await profile.click();
}
async function openUsage(page) {
  await page.goto("/");
  await toSettings(page);
  const row = page.locator("details.usage");
  await row.locator("> summary").click();
  return row;
}
const usageValue = row => row.locator("> summary .usage-value");
const switchButton = (row, name) => row.getByRole("group", { name: "Usage data" }).getByRole("button", { name, exact: true });
const nav = page => page.getByRole("navigation", { name: "Primary navigation" });
async function aboveTabs(page, locator) {
  const [box, bar] = [await locator.boundingBox(), await nav(page).boundingBox()];
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
}

test("AC-19, AC-20: one closed row under Privacy and sharing; its controls stay above the tabs by keyboard; Off is described by the last-note sentence", async ({ page }) => {
  await usageServer(page);
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await nav(page).getByRole("button", { name: "Settings" }).click();
  const row = page.locator("details.usage");
  await expect(row).toHaveCount(1);
  await expect(row).not.toHaveAttribute("open");
  expect(await row.evaluate(element => element.closest("section").querySelector("h2").textContent)).toBe("Privacy and sharing");
  await expect(row.locator("> summary")).toHaveText("Usage dataOn");
  await row.locator("> summary").focus();
  await page.keyboard.press("Enter");
  await expect(row).toHaveAttribute("open", "");
  await expect(switchButton(row, "Off")).toHaveAccessibleDescription(ON_WORDS);
  await expect(switchButton(row, "On")).toHaveAttribute("aria-pressed", "true");
  await row.locator(".usage-code > summary").click();
  await row.locator("> summary").focus();
  for (const name of ["On", "Off", /^Tester code/, "Your code", "Save code"]) {   // the keys come fast
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus");
    await expect(focused).toHaveAccessibleName(name);
    await aboveTabs(page, focused);
    expect(await focused.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
  }
});

test("AC-21, AC-24: Off sends exactly one analytics_off and nothing after, a reload included; On again sends again and promises nothing", async ({ page }) => {
  const { names } = await usageServer(page);
  await alreadyTold(page);
  const row = await openUsage(page);
  await expect.poll(names).toContain("app_opened");
  await switchButton(row, "Off").click();
  await expect(switchButton(row, "Off")).toHaveAttribute("aria-pressed", "true");
  await expect(usageValue(row)).toHaveText("Off");
  await expect(row.locator(".usage-state")).toHaveText(OFF_WORDS);
  await expect.poll(() => names().filter(name => name === "analytics_off").length).toBe(1);
  await page.waitForTimeout(1700);
  await expect(row).not.toContainText("still waiting");
  const sent = names().length;
  await page.reload();
  await toSettings(page);
  await expect(usageValue(page.locator("details.usage"))).toHaveText("Off");
  await page.waitForTimeout(800);
  expect(names().length).toBe(sent);                                          // nothing more, the app open included
  await page.locator("details.usage > summary").click();
  await switchButton(page.locator("details.usage"), "On").click();
  await expect(usageValue(page.locator("details.usage"))).toHaveText("On");
  await expect(page.locator("details.usage")).not.toContainText(/fresh|filled|catch up|from now on/i);
  expect(names().filter(name => name === "analytics_off")).toHaveLength(1);
});

test("AC-22: Off with the server failing: the waiting sentence, after a reload too, and it leaves by itself when the note lands", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await alreadyTold(page);
  const row = await openUsage(page);
  await expect.poll(names).toContain("app_opened");
  server.status = 503;
  await switchButton(row, "Off").click();
  await expect(usageValue(row)).toHaveText("Off");
  await expect(row.locator(".usage-state")).toHaveText(`${OFF_WORDS}${WAITING}`, { timeout: 4000 });
  await page.reload();
  await toSettings(page);
  const again = page.locator("details.usage");
  await again.locator("> summary").click();
  await expect(usageValue(again)).toHaveText("Off");
  await expect(again.locator(".usage-state")).toHaveText(`${OFF_WORDS}${WAITING}`);   // at once after a reload
  server.status = null;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => names().filter(name => name === "analytics_off").length).toBe(1);
  await expect(again.locator(".usage-state")).toHaveText(OFF_WORDS);
});

test("AC-23: 'stopping' with no analytics_off left reads as plain Off", async ({ page }) => {
  await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(() => { localStorage.setItem("rt2:analytics", "stopping"); localStorage.removeItem("rt2:analytics:q"); });
  const row = await openUsage(page);
  await expect(usageValue(row)).toHaveText("Off");
  await expect(row.locator(".usage-state")).toHaveText(OFF_WORDS);
});

test.describe("in a European time zone", () => {
  test.use({ timezoneId: "Europe/Paris" });
  test("AC-25: Not sent with the European sentence; Off is kept and sends nothing", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    const row = await openUsage(page);
    await expect(usageValue(row)).toHaveText("Not sent");
    await expect(row.locator(".usage-state")).toHaveText("No usage data is sent from this browser, because its time zone is in Europe. If that changes, your choice here applies.");
    await switchButton(row, "Off").click();
    await expect(usageValue(row)).toHaveText("Off");
    expect(await page.evaluate(() => localStorage.getItem("rt2:analytics"))).toBe("off");
    await page.waitForTimeout(500);
    expect(server.sent).toEqual([]);
  });
});

test("AC-27: storage refuses: the choice springs back and an alert says nothing changed", async ({ page }) => {
  await usageServer(page);
  await alreadyTold(page);
  const row = await openUsage(page);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
  await switchButton(row, "Off").click();
  await expect(row.getByRole("alert")).toHaveText("Couldn’t save that choice in this browser, so nothing changed. Try again.");
  await expect(switchButton(row, "On")).toHaveAttribute("aria-pressed", "true");
});

test("AC-28: another tab switches it off: this one follows without a reload", async ({ page, context }) => {
  await usageServer(page);
  await alreadyTold(page);
  const row = await openUsage(page);
  const other = await context.newPage();
  await usageServer(other);
  await openUsage(other).then(otherRow => switchButton(otherRow, "Off").click());
  await expect(usageValue(row)).toHaveText("Off");
  await expect(switchButton(row, "Off")).toHaveAttribute("aria-pressed", "true");
});

test("AC-29 to AC-33: the tester code: refused, saved, kept, refused by the browser, and idle while nothing is sent", async ({ page }) => {
  const { names } = await usageServer(page);
  await alreadyTold(page);
  const row = await openUsage(page);
  await expect.poll(names).toContain("app_opened");
  const code = row.locator(".usage-code");
  await code.locator("> summary").click();
  await expect(code.locator("> summary")).toHaveText("Tester codeNone");
  const field = code.getByLabel("Your code");
  await expect(field).toHaveValue("");
  await expect(field).not.toHaveAttribute("placeholder");
  await field.fill("pilot01");
  await code.getByRole("button", { name: "Save code" }).click();                       // AC-29
  await expect(code.getByRole("status")).toHaveText("A tester code is ten letters, a to z, and this isn’t one. Nothing was saved.");
  await expect(field).toHaveValue("pilot01");
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  expect(await page.evaluate(() => localStorage.getItem("rt2:tester"))).toBeNull();
  await field.fill("  ABCDEFGHIJ ");
  await field.press("Enter");                                                          // AC-30
  await expect(code.getByRole("status")).toHaveText("Saved: abcdefghij. ontheway can’t check it, so compare it with your personal link.");
  await expect(field).toHaveValue("abcdefghij");
  await expect(code.locator("> summary .usage-value")).toHaveText("abcdefghij");
  expect(await page.evaluate(() => localStorage.getItem("rt2:tester"))).toBe("abcdefghij");
  const queued = () => page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").map(entry => entry.e));
  expect((await queued()).filter(event => event.name === "tester_code_entered")).toEqual([expect.objectContaining({ props: { via: "profile" }, tester: "abcdefghij" })]);
  await expect(row).not.toContainText(/\b(correct|verified|valid)\b/i);
  await field.fill("abcdefghi");
  await code.getByRole("button", { name: "Save code" }).click();                       // AC-31
  await expect(code.getByRole("status")).toHaveText("A tester code is ten letters, a to z, and this isn’t one. Your saved code is still abcdefghij.");
  expect(await page.evaluate(() => localStorage.getItem("rt2:tester"))).toBe("abcdefghij");
  await page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) { if (key === "rt2:tester") throw new DOMException("full", "QuotaExceededError"); return set.call(this, key, value); }; });
  await field.fill("klmnopqrst");
  await code.getByRole("button", { name: "Save code" }).click();                       // AC-32
  await expect(code.getByRole("status")).toHaveText("Couldn’t save the code in this browser. Try again.");
  await expect(code.locator("> summary .usage-value")).toHaveText("abcdefghij");
  await expect(code).not.toContainText("Saved");
  await switchButton(row, "Off").click();                                              // AC-33
  await expect(code).toContainText("No usage data is sent from this browser, so your code isn’t being used.");
  await expect(code.locator("> summary .usage-value")).toHaveText("abcdefghij");
});

test("AC-34, AC-35: signed in with a code it says signing out removes it, and after, the value is None", async ({ page }) => {
  const me = fakeUser("acct-1");
  await usageServer(page, { account: me });
  await alreadyTold(page);
  await page.addInitScript(([key, session]) => {
    if (sessionStorage.getItem("e2e-started")) return;
    sessionStorage.setItem("e2e-started", "1");
    localStorage.setItem(key, session);
    localStorage.setItem("rt2:tester", "abcdefghij");
  }, [authKey, JSON.stringify(sessionFor(me))]);
  const row = await openUsage(page);
  const code = row.locator(".usage-code");
  await code.locator("> summary").click();
  await expect(code).toContainText("Signing out removes the code.");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "See the walks" }).click();   // Welcome, once Settings has gone
  await nav(page).getByRole("button", { name: "Settings" }).click();
  await expect(page.locator("details.usage .usage-code > summary .usage-value")).toHaveText("None");
});

// ---- AC-39: axe, light and dark; 320px with 200% text: no sideways scroll, 44px targets, no type under 13px -------------------
// Once everything that's fading in is there: half way it has half its contrast.
const axe = async page => await page.waitForFunction(() => !document.getAnimations().some(({ playState, effect }) => playState === "running" && effect.getComputedTiming().endTime !== Infinity))
  && (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
  .exclude(".leaflet-tile-pane").exclude(".map-tiles").analyze()).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`);
async function fits(page, scope) {
  expect(await page.evaluate(() => document.querySelector(".profile-page, html").scrollWidth <= innerWidth)).toBe(true);
  for (const target of await scope.locator("button, summary, input").all()) {
    if (!(await target.isVisible())) continue;
    expect((await target.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  expect(await scope.evaluate(root => Math.min(...[...root.querySelectorAll("*")].filter(el => el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
    .map(el => parseFloat(getComputedStyle(el).fontSize))))).toBeGreaterThanOrEqual(13);
}
for (const scheme of ["light", "dark"]) {
  test(`AC-39: the open row, Off with the note waiting and a refused code, ${scheme}: axe finds nothing`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const { server } = await usageServer(page);
    await alreadyTold(page);
    const row = await openUsage(page);
    await row.locator(".usage-code > summary").click();
    await row.getByLabel("Your code").fill("pilot01");
    await row.getByRole("button", { name: "Save code" }).click();
    await fits(page, row);
    expect(await axe(page)).toEqual([]);
    server.status = 503;
    await switchButton(row, "Off").click();
    await expect(row.locator(".usage-state")).toContainText("still waiting", { timeout: 4000 });
    expect(await axe(page)).toEqual([]);
  });
}
test.describe("320px with 200% text", () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test("AC-39: the open row fits: no sideways scroll, 44px targets, nothing under 13px", async ({ page }) => {
    await usageServer(page);
    await alreadyTold(page);
    await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "200%"; }));
    const row = await openUsage(page);
    await row.locator(".usage-code > summary").click();
    await fits(page, row);
  });
});

// ---- commit 6: the first-launch line (screens spec §3.1; AC-1 to AC-18) -------------------------------------------------------
const notice = page => page.getByRole("region", { name: "Usage data" });
const logged = server => server.sent.length;
/** A new browser on the walk list, past Welcome. */
async function newGuest(page, path = "/") {
  await page.goto(path);
  if (path === "/") await page.getByRole("button", { name: "See the walks" }).click();
}
const sentenceBox = page => notice(page).getByText(SENTENCE);

test("AC-1, AC-15: a new guest's list: the line comes first under the handle, whole and above the tabs, once, in a status that was there before it", async ({ page }) => {
  await usageServer(page);
  await page.addInitScript(() => { window.__statusBefore = null; new MutationObserver(() => {
    const status = document.querySelector("#sheet .usage-notice-status");
    if (status && window.__statusBefore === null) window.__statusBefore = status.textContent; }).observe(document, { childList: true, subtree: true }); });
  await newGuest(page);
  await expect(sentenceBox(page)).toBeVisible();
  expect(await page.evaluate(() => document.querySelector("#sheet > .sheet-handle").nextElementSibling.matches(".usage-notice"))).toBe(true);
  await aboveTabs(page, notice(page));
  await expect(page.getByText(SENTENCE)).toHaveCount(1);
  await expect(page.locator("#sheet [role=status]").filter({ hasText: SENTENCE })).toHaveCount(1);
  expect(await page.evaluate(() => window.__statusBefore)).toBe("");   // the status was in the page, empty, before the sentence
  await expect(notice(page).getByRole("button")).toHaveText(["See what’s sent", "Close"]);
});

test("AC-3, AC-6: nothing goes until the whole sentence has been on screen for a second, then what waited goes; after a reload, no line", async ({ page }) => {
  const { names } = await usageServer(page);
  const times = await timeTheLine(page);
  await newGuest(page);
  await expect(sentenceBox(page)).toBeVisible();
  await expect.poll(names, { timeout: 4000 }).toContain("app_opened");
  const { shown, sent } = await times();
  expect(shown).toBeGreaterThan(0);
  expect(sent - shown).toBeGreaterThanOrEqual(1000);
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:told"))).toBe("1");
  await page.reload();
  await expect(page.locator("#what-now-title")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(notice(page)).toHaveCount(0);
});

test("AC-4: a reload within the second: the line is back and nothing was sent", async ({ page }) => {
  await usageServer(page);
  // the page reloads itself 400 ms after the line is up: from here, a busy computer can be later than the second
  await page.addInitScript(sentence => { const { fetch } = window, again = sessionStorage.getItem("again"); let seen = again;
    new MutationObserver(() => { if (seen || !document.querySelector(".usage-notice")?.textContent.includes(sentence)) return;
      seen = true; setTimeout(() => { sessionStorage.setItem("again", "1"); location.reload(); }, 400); }).observe(document, { childList: true, subtree: true });
    window.fetch = (...all) => { if (!again && /log_events/.test(all[0]?.url ?? all[0])) sessionStorage.setItem("early", "1"); return fetch(...all); }; }, SENTENCE);
  await newGuest(page);
  await page.waitForFunction(() => sessionStorage.getItem("again") === "1" && performance.getEntriesByType("navigation")[0]?.type === "reload");
  await expect(sentenceBox(page)).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("early"))).toBeNull();
});

test("AC-5: a tab in the background never counts; a second after it comes forward, it does", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await page.addInitScript(() => { window.__hidden = true; Object.defineProperty(Document.prototype, "visibilityState", { get: () => window.__hidden ? "hidden" : "visible", configurable: true }); });
  await newGuest(page);
  await expect(sentenceBox(page)).toBeVisible();
  await page.waitForTimeout(1600);
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:told"))).toBeNull();
  expect(names().filter(name => name !== "api_usage")).toEqual([]);   // hiding can flush what's owed; nothing was told yet, so nothing goes
  await page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
  await expect.poll(names, { timeout: 4000 }).toContain("app_opened");
  expect(logged(server)).toBeGreaterThan(0);
});

test("AC-2: from a walk link the line is on the walk's page, and the walk's title is where it is without it", async ({ browser }) => {
  const titleAt = async told => {
    const context = await browser.newContext({ ...usagePage, launchOptions: undefined, baseURL: usagePage.baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    await page.route(/supabase\.co/, route => route.abort());
    await usageServer(page);
    if (told) await alreadyTold(page);
    await page.goto("/?walk=esplanade-sunset-loop");
    await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
    if (!told) await expect(sentenceBox(page)).toBeVisible();
    else await expect(notice(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => scrollY + document.querySelector(".bottom-sheet").getAnimations().length)).toBe(0); // the sheet has come to rest
    const y = (await page.locator("#walk-title").boundingBox()).y;
    await context.close();
    return y;
  };
  expect(Math.abs(await titleAt(false) - await titleAt(true))).toBeLessThanOrEqual(1);
});

test("AC-7, AC-8: not seen yet, it moves to the walk you open, and nothing goes; once seen there, it's gone for good", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.locator(".route-card").first().click();                       // within the second
  await expect(page.locator("#walk-title")).toBeVisible();
  await expect(sentenceBox(page)).toBeVisible();
  expect(logged(server)).toBe(0);
  await expect.poll(names, { timeout: 4000 }).toContain("app_opened");      // seen on the walk's page
  await page.getByRole("button", { name: "All walks" }).click();
  await expect(page.locator("#what-now-title")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(notice(page)).toHaveCount(0);
});

test("AC-9: a walk started before the second is up: no line and nothing sent while walking, events waiting, and the line back after End walk", async ({ page }) => {
  const { server } = await usageServer(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect(notice(page)).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(logged(server)).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").length)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to next stop, Charles River Esplanade" }).click();
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("button", { name: "End walk", exact: true }).click();
  await expect(notice(page)).toHaveCount(0);                                         // never on a finish card, which an ended walk has now too
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(sentenceBox(page)).toBeVisible();
});

test("AC-10, AC-16: Close: what was under it stays put, focus goes to the heading; by keyboard it goes at once", async ({ page }) => {
  await usageServer(page);
  await newGuest(page);
  await expect(sentenceBox(page)).toBeVisible();
  const under = page.locator("#sheet > .sheet-handle + * + *");               // what the sheet shows under the line
  const before = (await under.boundingBox()).y;
  await notice(page).getByRole("button", { name: "Close" }).click();
  await expect(notice(page)).toHaveCount(0);
  expect(Math.abs((await under.boundingBox()).y - before)).toBeLessThanOrEqual(1);
  await expect(page.locator("#what-now-title")).toBeFocused();
  await page.evaluate(() => localStorage.removeItem("rt2:analytics:told"));
  await page.reload();
  await expect(sentenceBox(page)).toBeVisible();
  await page.locator("#sheet > .sheet-handle").focus();
  await page.keyboard.press("Tab");
  await expect(notice(page).getByRole("button", { name: "See what’s sent" })).toBeFocused();
  await page.keyboard.press("Tab");
  const close = notice(page).getByRole("button", { name: "Close" });
  await expect(close).toBeFocused();
  expect(await close.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
  await page.keyboard.press("Enter");
  expect(await page.locator(".usage-notice").count()).toBe(0);              // at once, no fade
  await expect(page.locator("#what-now-title")).toBeFocused();
});

test("AC-11: See what’s sent opens Settings on the row, open, focus on it, the state sentence above the tabs; back, no line and focus on the heading", async ({ page }) => {
  await usageServer(page);
  await newGuest(page);
  await notice(page).getByRole("button", { name: "See what’s sent" }).click();
  const row = page.locator("details.usage");
  await expect(row).toHaveAttribute("open", "");
  await expect(row.locator("> summary")).toBeFocused();
  await aboveTabs(page, row.locator(".usage-state"));
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(page.locator("#what-now-title")).toBeFocused();
  await expect(notice(page)).toHaveCount(0);
});

test("AC-12: someone with three finished walks sees the line once too", async ({ page }) => {
  await usageServer(page);
  await page.addInitScript(() => { if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", JSON.stringify({ completions: [1, 2, 3].map(n =>
    ({ id: `done-${n}`, walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: `2026-12-1${n}T17:00:00.000Z`, miles: 1.2, minutes: 30, stops: 3, path: [] })) })); });
  await page.goto("/");
  await expect(sentenceBox(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rt2:analytics:told")), { timeout: 4000 }).toBe("1");
  await page.reload();
  await expect(page.locator("#what-now-title")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(notice(page)).toHaveCount(0);
});

test("AC-13: a walk link that can't open: its status line shows, the usage line doesn't, and nothing is sent", async ({ page }) => {
  const { server } = await usageServer(page);
  await page.goto("/?walk=no-such-walk");
  await expect(page.getByText("That walk link doesn’t match any walk, so here are all of them.")).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(notice(page)).toHaveCount(0);
  expect(logged(server)).toBe(0);
});

/** Every key usage data keeps in this browser. */
const usageKeys = page => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("rt2:") && !key.startsWith("rt2:guest:")).sort()); // rt2:guest: is where their walks are, one record each
/** Pick a place, open its first walk and start it: the walk whose id is keyed (review W-7). */
async function startSuggested(page) {
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.locator(".start-here").getByRole("button", { name: /^To / }).first().click();
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Start walk" }).click();
  await expect(page.getByRole("button", { name: /^I’m here$/ })).toBeVisible();
  await page.waitForTimeout(500);                                          // the start's walk_id is worked out after the tap
}

test("AC-14: switched off, or storage that refuses writes: no line, nothing queued or sent, and a suggested walk keeps no new key (review V-3)", async ({ page }) => {
  const { server } = await usageServer(page);
  await page.addInitScript(() => localStorage.setItem("rt2:analytics", "off"));
  await newGuest(page);
  await page.waitForTimeout(1500);
  await expect(notice(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:q"))).toBeNull();
  await startSuggested(page);
  expect(await usageKeys(page)).toEqual(["rt2:analytics"]);
  expect(logged(server)).toBe(0);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("routable-guest-mode", "1"); });
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(notice(page)).toHaveCount(0);
  expect(logged(server)).toBe(0);
});

test.describe("AC-14 in Europe", () => {
  test.use({ timezoneId: "Europe/Paris" });
  test("a European time zone: no line, nothing queued or sent", async ({ page }) => {
    const { server } = await usageServer(page);
    await newGuest(page);
    await page.waitForTimeout(1500);
    await expect(notice(page)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:q"))).toBeNull();
    await startSuggested(page);
    expect(await usageKeys(page)).toEqual([]);                             // not the key to a suggested walk's id either (review V-3)
    expect(logged(server)).toBe(0);
  });
});

test("AC-14 before the first-launch line was seen: a suggested walk opened and started keeps no new key and sends nothing; its open and start share an id (review V-3)", async ({ page }) => {
  const { server } = await usageServer(page);
  // the line never gets its second: this browser doesn't keep that it was seen
  await page.addInitScript(() => { const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) { if (key === "rt2:analytics:told") throw new DOMException("full", "QuotaExceededError"); return set.call(this, key, value); }; });
  await newGuest(page);
  const before = await usageKeys(page);
  expect(before).toEqual(["rt2:analytics:q", "rt2:install"]);               // what waits for the line: the app open
  await startSuggested(page);
  expect(await usageKeys(page)).toEqual(before);
  const waiting = await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q")).map(entry => entry.e).filter(event => /^walk_(opened|started)$/.test(event.name)));
  expect(waiting.map(event => event.name)).toEqual(["walk_opened", "walk_started"]);
  expect(waiting[1].props.walk_id).toBe(waiting[0].props.walk_id);
  expect(logged(server)).toBe(0);
});

test("AC-17: reduced motion: only opacity changes on the line, and the chevron turns without a transition", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await usageServer(page);
  await newGuest(page);
  await expect(sentenceBox(page)).toBeVisible();
  expect(await page.locator(".usage-notice").evaluate(element => getComputedStyle(element).transitionProperty)).toBe("opacity");
  await notice(page).getByRole("button", { name: "See what’s sent" }).click();
  expect(await page.locator("details.usage > summary svg:last-child").evaluate(element => getComputedStyle(element).transitionDuration)).toBe("0s");
});

for (const [w, h] of [[1280, 800], [844, 390]]) {
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h } });
    test(`AC-1, AC-18: the line is whole above the tabs${w > 900 ? ", and the map still reaches the bottom of the window" : ""}`, async ({ page }) => {
      await usageServer(page);
      await newGuest(page);
      await expect(sentenceBox(page)).toBeVisible();
      await sentenceBox(page).scrollIntoViewIfNeeded();
      const box = await notice(page).boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(h);
      if (w > 900) expect(await page.locator(".map-panel").evaluate(element => Math.round(element.getBoundingClientRect().bottom))).toBe(h);
    });
  });
}

test.describe("320×568 with 200% text", () => {
  test.use({ viewport: { width: 320, height: 568 } });
  // a guest who comes back (no Welcome): coming from Welcome at this size, the list keeps Welcome's scroll, as it did
  // before the line, so the line starts above the window and waits there unseen, with nothing sent
  test("AC-1, AC-39: the line is whole above the tabs, no sideways scroll, 44px targets", async ({ page }) => {
    await usageServer(page);
    await page.addInitScript(() => { localStorage.setItem("routable-guest-mode", "1");
      document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "200%"; }); });
    await page.goto("/");
    await expect(sentenceBox(page)).toBeVisible();
    await aboveTabs(page, notice(page));
    await fits(page, notice(page));
  });
});

for (const scheme of ["light", "dark"]) {
  test(`AC-39: the line, ${scheme}: axe finds nothing`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await usageServer(page);
    await newGuest(page);
    await expect(sentenceBox(page)).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
}

// ---- commit 7: the walk events (wiring plan, "Where each event is recorded"; analytics spec §7.1) ------------------------------
/** Every event recorded so far, sent or still waiting, in order. */
async function recorded(page, server) {
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").map(entry => entry.e));
  const seen = new Set(server.sent.map(event => event.event_id));
  return [...server.sent, ...queued.filter(event => !seen.has(event.event_id))].sort((a, b) => a.seq - b.seq);
}
const named = (events, name) => events.filter(event => event.name === name).map(event => event.props);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test("walk events: opened from the list, started, ended early, resumed, finished", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to next stop, Charles River Esplanade" }).click();
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("button", { name: "End walk", exact: true }).click();
  await page.getByRole("button", { name: "Resume walk", exact: true }).click(); // on its finish card: a stop was reached
  for (;;) {
    const finish = page.getByRole("button", { name: "Finish the walk" });
    const here = page.getByRole("button", { name: /^I’m here$/ });
    await expect(finish.or(here)).toBeVisible();
    if (await finish.isVisible()) { await finish.click(); break; }
    await here.click();
    if (await finish.isVisible()) { await finish.click(); break; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  await expect(page.locator(".finish-saved")).toBeVisible();
  await expect.poll(async () => named(await recorded(page, server), "walk_ended").length).toBe(2);
  const events = await recorded(page, server);
  expect(named(events, "walk_opened")).toEqual([{ walk_id: "esplanade-sunset-loop", source: "catalogue" }]);
  const [started] = named(events, "walk_started");
  expect(started).toEqual({ walk_session: expect.stringMatching(UUID), walk_id: "esplanade-sunset-loop", source_kind: "premade", origin: "catalogue",
    ms_since_open: expect.any(Number) });
  const [early, done] = named(events, "walk_ended");
  expect(early).toEqual({ walk_session: started.walk_session, status: "ended_early", stops_reached: 1, stops_total: expect.any(Number),
    ms_since_start: expect.any(Number), minutes: expect.any(Number), reason: "user", where: "walk" });
  expect(done).toEqual(expect.objectContaining({ walk_session: started.walk_session, status: "completed", where: "walk", reason: "user" }));
  expect(done.stops_reached).toBe(done.stops_total);
  expect(named(events, "walk_resumed")).toEqual([{ walk_session: started.walk_session, where: "walk_page", minutes_away: "0_1" }]);
  expect(named(events, "walk_started")).toHaveLength(1);                    // resuming isn't a new start
});

test("walk events: a walk link opens and starts as 'link'; a reload mid-walk offers it back", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: /Resume/ }).first()).toBeVisible();
  const events = await recorded(page, server);
  expect(named(events, "walk_opened")).toEqual([{ walk_id: "esplanade-sunset-loop", source: "link" }]);
  expect(named(events, "walk_started")).toEqual([expect.objectContaining({ origin: "link", walk_id: "esplanade-sunset-loop" })]);
  const session = named(events, "walk_started")[0].walk_session;
  expect(named(events, "walk_resume_offered")).toEqual([{ walk_session: session, where: "reload" }]);
  expect(named(events, "app_opened").map(props => props.entry)).toEqual(["share_link", "direct"]);   // the reload isn't a shared link
});

test("walk events: opening a walk and going back records one walk_opened, with the walk's slug", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.locator(".route-card").first().click();
  await page.getByRole("button", { name: "All walks" }).click();
  const events = async () => named(await recorded(page, server), "walk_opened");
  await expect.poll(async () => (await events()).length).toBe(1);
  await page.waitForTimeout(300);
  expect(await events()).toEqual([{ walk_id: expect.stringMatching(/^[a-z0-9]+(-[a-z0-9]+)*$/), source: "catalogue" }]);
});

test("walk events: deleting walk history while a walk is on records its start again once the erase took the one sent", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });                 // Settings is at hand while a walk is on
  const { server, names } = await usageServer(page);
  await withHistory(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  // send what waits, asked again each time: walk_started waits for its walk_id's hash, so a single ask can come first
  await expect.poll(async () => { await page.evaluate(() => window.dispatchEvent(new Event("online"))); return names(); }).toContain("walk_started");
  const [first] = server.sent.filter(event => event.name === "walk_started");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect(page.locator(".settings-page .plan-notice")).toHaveText("Your walk history is deleted from this browser.");
  const again = (await recorded(page, server)).filter(event => event.name === "walk_started" && event.event_id !== first.event_id);
  expect(again.map(event => event.props)).toEqual([first.props]);            // same walk_session and props, a new event
});

// ---- commit 8: the other events (wiring plan, "Where each event is recorded") ---------------------------------------------------
test("other events: the list is browsed once with its suggestions, the Feed opens, a heart saves, a planned day, a past walk viewed", async ({ page }) => {
  const { server } = await usageServer(page);
  await withHistory(page);
  await page.goto("/");
  await expect(page.locator("#what-now-title")).toBeVisible();
  // the list and the three picks are recorded once they've been on screen for a second (review M2); the picks start under the tabs
  await page.locator(".right-now-list").evaluate(el => el.scrollIntoView({ block: "center" }));
  await expect.poll(async () => named(await recorded(page, server), "suggestions_shown").length).toBe(1);
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: /^Feed/ }).click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Map" }).click();
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await page.getByRole("button", { name: "Add Esplanade Sunset Loop to favorites" }).click();
  await page.getByRole("button", { name: "Pick a day", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator(".day-chips").first().getByRole("button").nth(1).click();   // the day after today
  await sheet.getByRole("button", { name: "3 pm" }).click();
  await sheet.getByRole("button", { name: "Save the day" }).click();
  await page.getByRole("button", { name: "All walks" }).click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me" }).click();
  await page.locator(".profile-page .feed-list").getByRole("button", { name: "Esplanade Sunset Loop" }).first().click();
  await expect.poll(async () => named(await recorded(page, server), "memory_viewed").length).toBe(1);
  const events = await recorded(page, server);
  expect(named(events, "walks_browsed")).toEqual([{ surface: "list", result_count: expect.any(Number), filters_on: false }]);
  expect(named(events, "suggestions_shown")).toEqual(expect.arrayContaining([{ surface: "right_now", count: expect.any(Number), via: "view" }]));
  expect(named(events, "feed_opened")).toEqual([{}]);
  expect(named(events, "saved")).toEqual([{ what: "favorite", where: "walk", walk_id: "esplanade-sunset-loop" }]);
  expect(named(events, "plan_saved")).toEqual([{ days_ahead: 1, walk_id: "esplanade-sunset-loop" }]);
  expect(named(events, "memory_viewed")).toEqual([{ surface: "past_walk", age_bucket: expect.stringMatching(/^(0_1|2_7|8_30|31_plus)$/) }]);
});

test("other events: Delete my walk history done, without how much went (decision 5); its opening went with the rest", async ({ page }) => {
  const { server } = await usageServer(page);
  await withHistory(page);
  await page.goto("/");
  await deleteHistory(page);
  await expect(page.locator(".settings-page .plan-notice")).toHaveText("Your walk history is deleted from this browser.");
  const events = await recorded(page, server);
  expect(named(events, "history_delete_opened")).toEqual([]);   // recorded before the delete, so erased with everything else
  expect(named(events, "history_deleted")).toEqual([{ scope: "browser" }]);
});

test("other events: a history delete that fails is history_delete_failed", async ({ page }) => {
  const me = fakeUser("acct-1");
  const { server } = await usageServer(page, { account: me });
  await withHistory(page, me);
  await page.goto("/");
  await page.route(HISTORY_GOES, route => route.abort("internetdisconnected"));
  await deleteHistory(page);
  await expect(page.locator(".settings-page [role=alert]")).toBeVisible();
  const events = await recorded(page, server);
  // what was waiting goes as the delete starts (forgetQueued, the plan's order), even when the walks then can't go
  expect(named(events, "history_delete_opened")).toEqual([]);
  expect(named(events, "history_delete_failed")).toEqual([{ scope: "account", kind: "failed" }]);
});

test("other events: the walks that can't load say so, and that's error_shown", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.route("**/routes.json", route => route.fulfill({ status: 500, body: "" }));
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect(page.getByText(/Showing built-in walks/)).toBeVisible();
  await expect.poll(async () => named(await recorded(page, server), "error_shown")).toEqual([{ area: "sync", kind: "failed", where: "walks" }]);
});

test("other events: a walk link is share_link_opened, a photo on the way is memory_created", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: /^Walk to / }).click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByLabel(/Take a photo|Take another photo/).first().setInputFiles({ name: "stretch.png", mimeType: "image/png", buffer: png });
  await expect(page.locator(".snap-roll")).toContainText("1 on the roll");
  const events = await recorded(page, server);
  const session = named(events, "walk_started")[0].walk_session;
  expect(named(events, "share_link_opened")).toEqual([{ kind: "walk", recipient_state: "guest" }]);
  expect(named(events, "memory_created")).toEqual([{ kind: "photo", phase: "walking", walk_session: session }]);
});

test("other events: a past walk removed from your history is walk_deleted", async ({ page }) => {
  const { server } = await usageServer(page);
  await withHistory(page);
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me" }).click();
  await page.locator(".profile-page .feed-list").getByRole("button", { name: "Esplanade Sunset Loop" }).first().click();
  await page.locator("#sheet").getByRole("button", { name: "Remove from your history" }).click();
  await page.locator(".activity-delete-confirm .activity-delete-button").click();
  await expect.poll(async () => named(await recorded(page, server), "walk_deleted")).toEqual([{ where: "walk", status: "completed", had_photos: false }]);
});

test("other events: Next up is a prompt shown on the list and acted on when tapped", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Pick a day", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator(".day-chips").first().getByRole("button").nth(1).click();
  await sheet.getByRole("button", { name: "3 pm" }).click();
  await sheet.getByRole("button", { name: "Save the day" }).click();
  await page.getByRole("button", { name: "All walks" }).click();
  await page.getByRole("region", { name: "Next up" }).getByRole("button").first().click();
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  const events = await recorded(page, server);
  expect(named(events, "prompt_shown")).toEqual([{ prompt: "next_up", where: "list" }]);
  expect(named(events, "prompt_acted")).toEqual([{ prompt: "next_up", where: "list" }]);
});

test("other events: the finish's From here walks are a prompt, shown once and acted on when one is opened", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    const finish = page.getByRole("button", { name: "Finish the walk" });
    const here = page.getByRole("button", { name: /^I’m here$/ });
    await expect(finish.or(here)).toBeVisible();
    if (await finish.isVisible()) { await finish.click(); break; }
    await here.click();
    if (await finish.isVisible()) { await finish.click(); break; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  const walks = page.locator(".from-here-walks button");
  await expect(walks.first()).toBeVisible();
  await walks.first().click();
  await expect.poll(async () => named(await recorded(page, server), "prompt_acted")).toEqual([{ prompt: "finish_suggestion", where: "finish" }]);
  expect(named(await recorded(page, server), "prompt_shown")).toEqual([{ prompt: "finish_suggestion", where: "finish" }]);
});

// ---- commit 9: the walk log isn't written; its origin checks (resume spec N10, P3-8) read walk_started.origin ------------------------
const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11";
const SHARED = { id: SHARE, title: "Harbor afternoon", area: "Downtown", minutes: 25,
  stops: [{ placeId: "ChIJszVjRqJw44kR4cN4jvmDeEg", name: "Long Wharf", point: [42.3601, -71.0505] },
    { placeId: "ChIJPw35rvp544kRmrF_tPSFoiI", name: "Christopher Columbus Park", point: [42.3615, -71.051] },
    { placeId: "ChIJJ6Im5Jhw44kRap5Y5x2_XJw", name: "Paul Revere Mall", point: [42.3657, -71.0526] }] };

test("N10: a friend's link walk resumed after a reload is still a link walk, started once", async ({ page }) => {
  const { server } = await usageServer(page, { rpcs: { walk_share_by_link: ({ share_id }) => share_id === SHARE ? [SHARED] : [] } });
  await alreadyTold(page);
  const writes = [];
  await page.route(/\/rest\/v1\/walk_events/, route => { writes.push(route.request().method()); return route.fulfill({ status: 201, body: "" }); });
  await page.goto(`/?share=${SHARE}`);
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: /^Walk to / }).click();
  await expect.poll(async () => named(await recorded(page, server), "walk_started").length).toBe(1);
  await page.reload();
  await page.getByRole("button", { name: "Resume walk" }).click();
  await expect(page.getByRole("button", { name: "End" })).toBeVisible();
  const events = await recorded(page, server);
  expect(named(events, "walk_started")).toEqual([expect.objectContaining({ origin: "link", source_kind: "shared_copy" })]);
  expect(named(events, "walk_resumed")).toEqual([expect.objectContaining({ where: "reload" })]);
  expect(writes).toEqual([]);
});

test("P3-8: a Pick a place walk opened after a link walk starts as a suggestion", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await page.getByRole("button", { name: "All walks" }).click();
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.getByRole("button", { name: /^To / }).first().click();
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect.poll(async () => named(await recorded(page, server), "walk_started")).toEqual([expect.objectContaining({ origin: "suggestion" })]);
});
