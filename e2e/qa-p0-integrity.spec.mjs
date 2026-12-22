import { test, expect } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
// QA for fix/p0-integrity (2026-12-19), mocked only: mock Google, in-memory Supabase, no device, no live project.
// Checks the branch's behaviours from the outside, at the journeys' ends. A test marked with defect() pins a defect the
// QA report names: it passes while the defect is there and fails once it's fixed, so the fix removes the mark.
// QA_SHOW_DEFECTS=1 runs them as plain tests, to see each defect's own failure.
test.use({ viewport: { width: 390, height: 844 } });
const defect = why => test.fail(process.env.QA_SHOW_DEFECTS !== "1", why);

const guestSession = page => page.evaluate(() => JSON.parse(localStorage.getItem("routable.walkSession.v1.guest") ?? "null"));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");
const heic = { name: "IMG_7.HEIC", mimeType: "image/heic", buffer: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic\0\0\0\0mif1heic"), Buffer.alloc(64)]) };
const broken = { name: "pier.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not really a jpeg") }; // a JPEG the browser can't open

/** A browser where this account signed in before: its session stored, and AuthGate's "not a guest" choice made.
 *  guestMode null: no routable-guest-mode choice stored (as every other signed-in e2e spec seeds it). expired: the
 *  access token has run out, so the session is refreshed on load (POST /auth/v1/token), as after an hour away. */
async function signIn(page, { guestMode = "0", profile = null, expired = false, everyLoad = false } = {}) {
  const me = fakeUser("acct-1");
  const session = sessionFor(me);
  if (expired) session.expires_at = Math.floor(Date.now() / 1000) - 60;
  const sb = await fakeSupabase(page, { account: me, rpcs: { walk_share_by_link: ({ share_id }) => share_id === SHARE ? [share] : [] } });
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  // the fake inserts on every POST; profile_state is upserted by user_id, so a second save must replace the row
  await page.route(/\/rest\/v1\/profile_state/, async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const row = JSON.parse(route.request().postData() || "{}");
    sb.db.profile_state = sb.db.profile_state.filter(other => other.user_id !== row.user_id).concat(row);
    sb.log.push({ method: "POST", path: "/rest/v1/profile_state", query: "" });
    return route.fulfill({ status: 201, body: "" });
  });
  await page.addInitScript(([key, session, mode, stored, fresh]) => {
    if (fresh) localStorage.clear(); // everyLoad: each load starts from the same stored state (a first signed-in load)
    else if (sessionStorage.getItem("qa-seeded")) return; // seed once: a reload keeps what the app wrote since
    sessionStorage.setItem("qa-seeded", "1");
    localStorage.setItem(key, session);
    if (mode !== null) localStorage.setItem("routable-guest-mode", mode);
    if (stored) localStorage.setItem("routable-profile", stored);
  }, [authKey, JSON.stringify(session), guestMode, profile && JSON.stringify(profile), everyLoad]);
  return sb;
}
const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11";
const share = { id: SHARE, title: "Harbor afternoon", area: "Downtown", minutes: 25,
  stops: [{ placeId: "ChIJszVjRqJw44kR4cN4jvmDeEg", name: "Long Wharf", point: [42.3601, -71.0505] },
    { placeId: "ChIJPw35rvp544kRmrF_tPSFoiI", name: "Christopher Columbus Park", point: [42.3615, -71.051] }] };

async function walkToStop2(page) {
  // "Start now" when the first stop is shut at this hour (a planned day leads then): the same start
  await page.getByRole("button", { name: /^Start (walk|now)$/ }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  const next = page.getByRole("button", { name: /^Walk to / });
  const stop2 = (await next.getAttribute("aria-label")).replace("Walk to ", "");
  await next.click();
  return stop2;
}

test.describe("R7 resume", () => {
  // resume.spec.mjs picks "To Faneuil Hall", which only some hours suggest (it timed out at 16:21 on 2026-12-19).
  // This one takes whichever suggestion Boston Common has now.
  test("a suggested walk (Pick a place), whichever is suggested now, comes back after a reload", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "See the walks" }).click();
    await page.getByRole("button", { name: "Pick a place" }).click();
    await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
    await page.getByRole("button", { name: /^Boston Common On \d+ walks?/ }).first().click();
    await page.getByRole("region", { name: /^Walks from Boston Common/ }).getByRole("button", { name: /^To / }).first().click();
    const title = await page.locator("#walk-title").first().textContent();
    const stop2 = await walkToStop2(page);
    await expect.poll(() => guestSession(page).then(saved => saved?.step)).toBe(1);
    const { walkId } = await guestSession(page);
    expect(walkId).toMatch(/^preview:/);
    await page.reload();
    await page.getByRole("button", { name: "Resume walk" }).click();
    await expect(page.getByRole("button", { name: "End", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
    await expect(page.getByText(stop2).first()).toBeAttached();
    expect(await guestSession(page)).toMatchObject({ walkId, step: 1, walk: { title } });
  });

  test("signed in: a walk in progress comes back after a reload, under the account's own key", async ({ page }) => {
    await signIn(page);
    await page.goto("/?walk=esplanade-sunset-loop");
    await walkToStop2(page);
    const key = "routable.walkSession.v1.acct-1";
    await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? "null")?.step, key)).toBe(1);
    await page.reload();
    await page.getByRole("button", { name: "Resume walk" }).click();
    await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
    expect(await guestSession(page)).toBeNull(); // never under the guest key
  });

  test("a session for a walk that can't come back (no kept copy, unknown id) is cleared, and the list shows", async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem("qa-seeded")) return;
      sessionStorage.setItem("qa-seeded", "1");
      localStorage.setItem("routable-guest-mode", "1");
      localStorage.setItem("routable.walkSession.v1.guest", JSON.stringify({ walkId: "preview:gone", step: 1, arrived: false, skipped: [], run: null, at: Date.now() }));
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Find a walk" })).toBeVisible();
    await expect.poll(() => guestSession(page)).toBeNull();
    await expect(page.getByRole("button", { name: "Resume walk" })).toHaveCount(0);
  });

  test("Resume walk is the first button in the bar and the first Tab stop in it", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("routable.walkSession.v1.guest", JSON.stringify({ walkId: "freedom-trail-lite",
      step: 1, arrived: false, skipped: [], run: null, at: Date.now() })));
    await page.goto("/?walk=freedom-trail-lite");
    await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible();
    expect(await page.locator(".plan-bar button").allInnerTexts()).toEqual(["Resume walk", "Start over"]);
    await page.getByRole("button", { name: "Start over" }).focus();
    await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe("Resume walk");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
  });
});

// Signed-in deep links. AuthGate starts a guest planner at once when a link is in the address bar and this browser holds
// no "not a guest" choice; when the account's session then resolves, Planner (keyed by user id) remounts. The guest
// planner has already taken ?walk or ?share off the address bar, so the account's planner opens on the list.
// Measured (mocked, 2026-12-19): ?walk 17 of 20 on the list when an expired token is refreshed at once, 0 of 10 once the
// refresh takes 25 ms or more; ?share 40 of 40 on the list; with routable-guest-mode=0 (a browser that has loaded signed
// in before) 0 of 60 and 0 of 20. Only a first signed-in load can hit it: that load writes routable-guest-mode=0.
test.describe("signed-in deep links", () => {
  const opened = async (page, url, heading) => {
    await page.goto(url);
    await page.waitForTimeout(2000); // the session and the walks have both settled
    return page.getByRole("heading", { name: heading }).first().isVisible();
  };

  test("a browser that has loaded signed in before: ?walk and ?share open their walk, 5 of 5 each", async ({ page }) => {
    await signIn(page, { expired: true, everyLoad: true });
    for (let i = 0; i < 5; i++) expect(await opened(page, "/?walk=esplanade-sunset-loop", "Esplanade Sunset Loop"), `?walk try ${i + 1}`).toBe(true);
    for (let i = 0; i < 5; i++) expect(await opened(page, `/?share=${SHARE}`, "Harbor afternoon"), `?share try ${i + 1}`).toBe(true);
  });

  test("no guest choice stored, token refreshed as the walks load: ?walk opens the walk every time", async ({ page }) => {
    test.setTimeout(90_000);
    // every load is a first one: one signed-in load writes routable-guest-mode=0 and a fresh token, and the race is gone
    await signIn(page, { guestMode: null, expired: true, everyLoad: true });
    const results = [];
    for (let i = 0; i < 8; i++) results.push(await opened(page, "/?walk=esplanade-sunset-loop", "Esplanade Sunset Loop") ? "walk" : "list");
    expect(results).toEqual(Array(8).fill("walk"));
  });

  test("no guest choice stored: a friend's ?share link opens the walk when signed in", async ({ page }) => {
    await signIn(page, { guestMode: null });
    expect(await opened(page, `/?share=${SHARE}`, "Harbor afternoon")).toBe(true);
  });

  // QA-D3: the address bar shows ?walk=custom:… on your own walk's page, but a ?walk link only opens catalogue walks:
  // a reload there lands on the list with "That walk link doesn't match any walk". Guests and accounts alike; the same
  // on the base branch (code reading: the link handler is unchanged).
  test("a reload on your own walk's page opens your walk again", async ({ page }) => {
    const stops = [{ id: "a", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "b", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
    await signIn(page, { profile: { customWalks: [{ id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", outingId: null, description: "x", stops, path: stops.map(s => s.point) }] } });
    await page.goto("/");
    await page.getByRole("button", { name: /^Harbor Your walk/ }).click();
    await expect(page).toHaveURL(/[?&]walk=custom(%3A|:)1/);
    await page.reload();
    await page.waitForTimeout(1500);
    await expect(page.getByText("That walk link doesn’t match any walk")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Harbor" }).first()).toBeVisible();
  });
});

// The same swap with a page open: on a weak signal someone goes in as a guest, opens Settings, and then their account's
// session answers. The account's planner opens on the same page; nothing else of the guest's crosses over.
test.describe("the account's session answers after a page was opened", () => {
  for (const name of ["Settings", "Feed", "Me"]) {
    test(`${name} stays open`, async ({ page }) => {
      await signIn(page, { guestMode: "1", expired: true });
      let answer;
      const held = new Promise(resolve => { answer = resolve; });
      await page.route(/\/auth\/v1\/token/, async route => { await held; return route.fallback(); });
      await page.goto("/");
      await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name }).click();
      const app = page.locator("main.app"), open = { Settings: "settings", Feed: "feed", Me: "profile" }[name];
      await expect(app).toHaveAttribute("data-page", open);
      await app.evaluate(el => { el.dataset.guests = "1"; });
      answer();
      await expect(app).not.toHaveAttribute("data-guests", "1"); // the account's planner has taken over
      await expect(app).toHaveAttribute("data-page", open);
      if (name === "Settings") await expect(page.locator(".settings-page")).toContainText("acct-1@example.test");
    });
  }

  test("signing in from a guest's Settings still lands on the walks", async ({ page }) => {
    await fakeSupabase(page, { account: fakeUser("acct-1") });
    await page.addInitScript(() => { if (!localStorage.getItem("routable-guest-mode")) localStorage.setItem("routable-guest-mode", "1"); });
    await page.goto("/");
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
    await page.locator(".settings-page").getByRole("button", { name: /^Sign in/ }).first().click();
    await page.locator("input[name=email]").fill("acct-1@example.test");
    await page.locator("input[name=password]").fill("made-up-password");
    await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator("main.app")).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("routable-guest-mode"))).toBe("0");
    await expect(page.locator("main.app")).not.toHaveAttribute("data-page");
  });
});

test.describe("save and delete, signed in", () => {
  const SAVED = /Walk saved|Saved on this device only|already have|Couldn’t save/;
  async function modifyAndSave(page) {
    await page.getByRole("button", { name: "Modify" }).click();
    await page.getByRole("button", { name: "Remove Public Garden" }).click();
    await page.locator("#sheet .plan-bar button").last().click();
    const message = page.getByText(SAVED).first();
    await message.waitFor();
    return message.textContent();
  }
  const customWalks = page => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).customWalks);
  const writes = sb => sb.log.filter(entry => entry.method !== "GET" && entry.path.startsWith("/rest/v1/activities"));

  test("Save walk on an account makes one row, says Walk saved once, and a double tap makes no second row", async ({ page }) => {
    const sb = await signIn(page);
    await page.goto("/?walk=esplanade-sunset-loop");
    await page.getByRole("button", { name: "Modify" }).click();
    await page.getByRole("button", { name: "Remove Public Garden" }).click();
    await page.locator("#sheet .plan-bar button").last().dblclick();
    await expect(page.getByText("Walk saved.")).toHaveCount(1);
    await page.waitForTimeout(800);
    expect(sb.db.activities).toHaveLength(1);
    expect(sb.db.activities[0].user_id).toBe("acct-1");
    expect(await customWalks(page)).toHaveLength(1);
    expect((await customWalks(page))[0].outingId).toBe(sb.db.activities[0].id);
  });

  test("when the save can't reach the account, no walk and no Walk saved", async ({ page }) => {
    const sb = await signIn(page);
    await page.goto("/?walk=esplanade-sunset-loop");
    await page.waitForTimeout(500);
    sb.flags.failRest = true;
    const said = await modifyAndSave(page);
    expect(said).not.toContain("Walk saved.");
    expect(sb.db.activities).toHaveLength(0);
    expect(await customWalks(page)).toHaveLength(0);
  });

  test("deleting a walk kept on this device only sends no request", async ({ page }) => {
    const walk = { id: "custom:1", title: "Kept here", area: "Your walk", category: "Custom walk", symbol: "route", outingId: null,
      description: "x", stops: [{ id: "a", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "b", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }],
      path: [[42.3601, -71.0505], [42.3657, -71.0526]] };
    const sb = await signIn(page, { profile: { customWalks: [walk] } });
    sb.db.activities.push({ id: "row-other", user_id: "acct-1", name: "Kept here", status: "planned" }); // same name, saved elsewhere
    await page.goto("/");
    await page.getByRole("button", { name: /^Kept here Your walk/ }).click();
    await page.getByRole("button", { name: "Delete walk" }).click();
    await page.getByRole("button", { name: /^Delete$/ }).last().click();
    await expect.poll(() => customWalks(page).then(walks => walks.length)).toBe(0);
    expect(writes(sb)).toEqual([]);
    expect(sb.db.activities.map(row => row.id)).toEqual(["row-other"]);
  });

  test("deleting a saved walk removes only its own row: not a logged walk or another walk with the same name", async ({ page }) => {
    const stops = [{ id: "a", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "b", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
    const mine = { id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", outingId: "row-1", description: "x", stops, path: stops.map(s => s.point) };
    const other = { ...mine, id: "custom:2", title: "Harbor two", outingId: "row-2" };
    const sb = await signIn(page, { profile: { customWalks: [mine, other] } });
    sb.db.activities.push({ id: "row-1", user_id: "acct-1", name: "Harbor", status: "planned" },
      { id: "row-2", user_id: "acct-1", name: "Harbor two", status: "planned" },
      { id: "row-logged", user_id: "acct-1", name: "Harbor", status: "completed" });
    await page.goto("/");
    await page.getByRole("button", { name: /^Harbor Your walk/ }).click();
    await page.getByRole("button", { name: "Delete walk" }).click();
    await page.getByRole("button", { name: /^Delete$/ }).last().click();
    await expect.poll(() => customWalks(page).then(walks => walks.map(walk => walk.id))).toEqual(["custom:2"]);
    expect(sb.db.activities.map(row => row.id).sort()).toEqual(["row-2", "row-logged"]);
  });
});

test.describe("photos", () => {
  async function toLogDetails(page) {
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
    await page.getByRole("button", { name: "Log a past walk" }).click();
    await page.getByRole("textbox", { name: "Name your walk" }).fill("Harbor loop");
    await page.getByRole("textbox", { name: "1. Starting place" }).fill("Boston Common");
    await page.getByRole("button", { name: /Mock Boston Common/ }).evaluate(el => el.click());
    await page.getByRole("textbox", { name: "2. Next stop" }).fill("Faneuil Hall");
    await page.getByRole("button", { name: /Mock Faneuil Hall/ }).evaluate(el => el.click());
    const details = page.getByRole("button", { name: "Add details" });
    await expect(details).toBeEnabled();
    await details.evaluate(el => el.click());
    await expect(page.getByRole("heading", { name: "Add walk details" })).toBeVisible();
  }
  const serverWrites = sb => sb.log.filter(entry => entry.method !== "GET" && /^\/(rest|storage)\/v1\//.test(entry.path));

  test("Log a walk, signed in: a HEIC and a broken JPEG are refused when picked, by name, and nothing is written", async ({ page }) => {
    const sb = await signIn(page);
    await page.goto("/");
    await toLogDetails(page);
    const before = serverWrites(sb).length;
    await page.locator(".log-photo-picker input[type=file]").setInputFiles([heic, { name: "harbor.png", mimeType: "image/png", buffer: png }, broken]);
    const alert = page.getByRole("alert").filter({ hasText: /\S/ });
    await expect(alert).toContainText("IMG_7.HEIC");
    await expect(alert).toContainText("pier.jpg");
    await expect(page.getByRole("img", { name: "Photo 1 of 1" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove photo 1" })).toBeVisible();
    await page.waitForTimeout(500);
    expect(serverWrites(sb).slice(before)).toEqual([]);
  });

  // regression: photos are now redrawn before any request; a good photo still saves, once, as a JPEG under the account
  test("Log a walk, signed in: after a refusal, Save writes the walk once and uploads only the good photo, as a JPEG", async ({ page }) => {
    const sb = await signIn(page);
    await page.goto("/");
    await toLogDetails(page);
    await page.locator(".log-photo-picker input[type=file]").setInputFiles([heic, { name: "harbor.png", mimeType: "image/png", buffer: png }]);
    await expect(page.getByRole("img", { name: "Photo 1 of 1" })).toBeVisible();
    await page.getByRole("button", { name: "Save walk" }).click();
    await expect.poll(() => sb.log.filter(entry => entry.method === "POST" && entry.path.startsWith("/storage/v1/")).length).toBe(1);
    const upload = sb.log.find(entry => entry.method === "POST" && entry.path.startsWith("/storage/v1/"));
    expect(upload.path).toMatch(/^\/storage\/v1\/object\/activity-photos\/acct-1\/[^/]+\/[0-9a-f-]+\.jpg$/); // never the file's own name
    expect(sb.log.filter(entry => entry.method === "POST" && entry.path === "/rest/v1/activities")).toHaveLength(1);
  });

  test("Log a walk: a broken JPEG on its own is refused by name, with what to add instead", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "See the walks" }).click();
    await toLogDetails(page);
    await page.locator(".log-photo-picker input[type=file]").setInputFiles([broken]);
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("pier.jpg wasn’t added: this browser can’t open it. Add a JPEG or PNG copy instead.");
    await expect(page.getByRole("img", { name: /^Photo / })).toHaveCount(0);
  });

  test("profile picture: a broken JPEG is refused when picked, Save uploads nothing and keeps the picture you had", async ({ page }) => {
    const sb = await signIn(page);
    await page.goto("/");
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
    await page.getByRole("button", { name: "Edit profile" }).click();
    await page.locator(".profile-avatar-upload input[type=file]").setInputFiles(broken);
    // the lead's O3 call (Op 19): the message names the file, as Log a walk does
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("pier.jpg couldn’t be opened. Choose a JPEG copy instead; most photo apps can export one.");
    await expect(page.getByRole("button", { name: "Sailboat" })).toHaveAttribute("aria-pressed", "true");
    expect(sb.log.filter(entry => entry.path.startsWith("/storage/v1/") && entry.method !== "GET")).toEqual([]);
  });

  // regression: the picture is now redrawn before upload; a good one still uploads once, as a JPEG in the account's folder
  test("profile picture: a good photo saves as one JPEG upload under the account's folder", async ({ page }) => {
    const sb = await signIn(page);
    await page.goto("/");
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
    await page.getByRole("button", { name: "Edit profile" }).click();
    await page.locator(".profile-avatar-upload input[type=file]").setInputFiles({ name: "me at the pier.png", mimeType: "image/png", buffer: png });
    await expect(page.getByRole("img", { name: "Custom profile preview" })).toBeVisible();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect.poll(() => sb.log.filter(entry => entry.method === "POST" && entry.path.startsWith("/storage/v1/")).map(entry => entry.path))
      .toEqual([expect.stringMatching(/^\/storage\/v1\/object\/profile-avatars\/acct-1\/[0-9a-f-]+\.jpg$/)]);
  });

  // Defect (QA 2026-12-19, low): the profile picture's file-type message still says "image" (lib/profile-avatar.mjs).
  test("profile picture: a file that isn't a photo is refused in the words the app uses (photo, not image)", async ({ page }) => {
    await signIn(page);
    await page.goto("/");
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
    await page.getByRole("button", { name: "Edit profile" }).click();
    await page.locator(".profile-avatar-upload input[type=file]").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
    const alert = page.getByRole("alert").filter({ hasText: /\S/ });
    await expect(alert).toBeVisible();
    await expect(alert).not.toContainText(/image/i);
  });
});

test.describe("finish card, signed in", () => {
  async function finish(page) {
    await page.goto("/?walk=esplanade-sunset-loop");
    await page.waitForTimeout(3500); // a real walk takes longer than the 3 s limit: start after it has passed
    await page.getByRole("button", { name: /^Start (walk|now)$/ }).click();
    for (;;) {
      await page.getByRole("button", { name: /^I’m here$/ }).click();
      const done = page.getByRole("button", { name: "Finish the walk" });
      if (await done.isVisible()) { await done.click(); return; }
      await page.getByRole("button", { name: /^Walk to / }).click();
    }
  }
  const watchSaved = page => page.addInitScript(() => {
    window.__saved = [];
    new MutationObserver(() => {
      const now = document.querySelector(".finish-saved")?.dataset.saved;
      if (now && window.__saved.at(-1) !== now) window.__saved.push(now);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-saved"] });
  });

  test("an account with walks already: Saving, then Saved to your Boston, never a failure", async ({ page }) => {
    const sb = await signIn(page);
    sb.db.profile_state.push({ user_id: "acct-1", data: { completions: [{ id: "c-old", walkId: "freedom-trail-lite", title: "Freedom Trail Lite", completedAt: "2026-12-01T15:00:00Z" }] } });
    await watchSaved(page);
    await finish(page);
    await expect(page.locator(".finish-saved")).toContainText("Saved to your Boston", { timeout: 6000 });
    expect(await page.evaluate(() => window.__saved)).not.toContain("failed");
  });

  // Defect (QA 2026-12-19, medium): an account's first walk. Its profile had no history, so nothing was saved and the
  // state stayed "saving" from the moment the page opened; the 3 s timer ran out long before the walk ended. On finish it
  // says "Couldn't reach your account" with Try again while the save is going through, then flips to Saved.
  test("an account's first walk, account reachable: the finish never says it couldn't reach the account", async ({ page }) => {
    await signIn(page);
    await watchSaved(page);
    await finish(page);
    await expect(page.locator(".finish-saved")).toContainText("Saved to your Boston", { timeout: 6000 });
    expect(await page.evaluate(() => window.__saved)).not.toContain("failed");
  });

  // Offline, the line says it goes up once the phone is back online, and offers no Try again (the online event retries).
  test("account unreachable and the phone offline: says the walk is on this phone and goes up when back online", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "onLine", { get: () => false, configurable: true }));
    await signIn(page);
    await page.route(/\/rest\/v1\//, route => route.abort("internetdisconnected"));
    await finish(page);
    const saved = page.locator(".finish-saved");
    await expect(saved).toHaveText("Saved on this phone. It goes to your account when you’re back online.", { timeout: 3500 });
    await expect(saved.getByRole("button", { name: "Try again" })).toHaveCount(0);
  });
});

test.describe("copy", () => {
  // QA-D5 (low): at 320 with 200% text the toast needs three lines; it's clamped at two, so the stop name is cut.
  test("the walk-ended toast keeps the whole stop name at 320 with 200% text", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/?walk=esplanade-sunset-loop");
    await page.getByRole("button", { name: "Start walk" }).click();
    await page.getByRole("button", { name: "I’m here" }).click();
    await page.getByRole("button", { name: "Walk to Charles River Esplanade" }).click();
    await page.getByRole("button", { name: "End", exact: true }).click();
    await expect(page.getByRole("button", { name: "End walk", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "End walk", exact: true }).click();
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const text = page.locator(".arrival-toast span");
    await expect(text).toHaveText("Walk ended at Charles River Esplanade");
    await page.waitForTimeout(400);
    const fits = await text.evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1);
    expect(fits, "the stop name is whole at 200% text").toBe(true);
  });

  test("the main surfaces say walk and photos, never outing or images", async ({ page }) => {
    const words = /\b(outings?|images?)\b/i;
    const seen = [];
    const read = async where => {
      const text = await page.evaluate(() => [document.body.innerText,
        ...[...document.querySelectorAll("[aria-label],[alt],[placeholder],[title]")].map(el => [el.getAttribute("aria-label"), el.getAttribute("alt"), el.getAttribute("placeholder"), el.getAttribute("title")].join(" "))].join("\n"));
      const hit = text.split("\n").filter(line => words.test(line));
      if (hit.length) seen.push(`${where}: ${hit.slice(0, 3).join(" | ")}`);
    };
    await signIn(page);
    await page.goto("/");
    await read("home");
    await page.getByRole("button", { name: /^Esplanade Sunset Loop/ }).first().click();
    await read("walk");
    await page.getByRole("button", { name: "Modify" }).click();
    await read("edit");
    await page.goto("/");
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
    await read("profile");
    await page.getByRole("button", { name: "Edit profile" }).click();
    await read("profile edit");
    expect(seen).toEqual([]);
  });
});
