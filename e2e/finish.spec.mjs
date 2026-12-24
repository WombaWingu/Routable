import { test, expect, ITEMS, keptHere } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor, cantReach } from "./fake-supabase.mjs";
import { bring, button, finger, frames, oneWay, rested, steps, still, tap, walk } from "./frames.mjs";

// A guest walks the whole thing: no account, no location, no photo.
async function walkAll(page) {
  await page.goto("/?walk=esplanade-sunset-loop"); // signed in too: the link survives the planner's remount (D1, F11)
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    await page.getByRole("button", { name: /^I’m here$/ }).click();
    const finish = page.getByRole("button", { name: "Finish the walk" });
    if (await finish.isVisible()) { await finish.click(); return; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}

// X2 (re-review 2026-12-19): a guest's walk is kept by this browser (clearing site data removes it), as Profile says;
// "this phone" is for an account's walk waiting to get online (durability spec, section 11).
test("a guest finishes a walk with no photo and is told it lives in this browser", async ({ page }) => {
  await walkAll(page);
  await expect(page.locator(".finish-saved")).toHaveText("Saved, and only this browser can open it. Sign in to keep it on all your devices.");
  await expect(page.locator(".finish-saved")).not.toContainText("Saved to your Boston"); // never claims a sync that didn't happen
});

test("the finished walk is in history once, and survives a reload", async ({ page }) => {
  await walkAll(page);
  const count = () => keptHere(page).then(profile => profile.completions?.filter(item => item.walkId === "esplanade-sunset-loop").length ?? -1);
  await expect.poll(count).toBe(1);
  await page.reload();
  await expect.poll(count).toBe(1);
  await page.goto("/"); // the walk's own page hides the tab bar
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "You" }).getByRole("button", { name: "Esplanade Sunset Loop" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "You" })).toContainText("only this browser can open your walks");
});

test("a reload mid-walk comes back to the same stop, still walking", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to next stop, Charles River Esplanade" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Resume walk" }).click();
  await expect(page.locator("#walk-title")).toHaveText("Charles River Esplanade");
  await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
});

test("a finished walk can be deleted from Me and stays deleted after a reload", async ({ page }) => {
  await walkAll(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("dialog", { name: "You" }).getByRole("button", { name: "Esplanade Sunset Loop" }).click();
  page.on("dialog", dialog => dialog.accept());
  for (let i = 0; i < 2; i++) { // a two-tap confirm, or one tap and a browser confirm
    const del = page.getByRole("button", { name: /^Remove/ }).filter({ visible: true }).last(); // P3-4: "Remove from your history", then "Remove"
    if (await del.count()) await del.click();
  }
  await page.reload();
  const left = await keptHere(page).then(profile => profile.completions.length);
  expect(left).toBe(0);
});

test("Download my walks gives readable JSON with the walk; Delete my walk history empties it", async ({ page }) => {
  await walkAll(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const you = page.getByRole("dialog", { name: "Settings" });
  const [download] = await Promise.all([page.waitForEvent("download"), you.getByRole("button", { name: "Download my walks" }).click()]);
  const json = JSON.parse(await (await download.createReadStream()).toArray().then(parts => Buffer.concat(parts).toString()));
  expect(json.profile.completions.map(item => item.walkId)).toContain("esplanade-sunset-loop");
  page.on("dialog", dialog => dialog.accept());
  for (let i = 0; i < 2; i++) {
    const del = you.getByRole("button", { name: /Delete/ }).filter({ visible: true }).last();
    if (await del.count()) await del.click();
  }
  await expect.poll(() => keptHere(page).then(profile => profile.completions.length)).toBe(0);
});

test("where the walk is kept is said above the fold on a phone", async ({ page }) => {
  await walkAll(page);
  // where it comes to rest: the finish rises into place first
  await expect.poll(async () => { const box = await page.locator(".finish-saved").boundingBox(); return box.y + box.height; }).toBeLessThan(page.viewportSize().height - 80); // above the Done / Share bar
});

// F3 and N9 (durability spec §9.5, 2026-12-19): signed in, but the account can't be reached. "Saving to your
// account…" lasts at most 3 s; while it's still trying, a calm line with nothing to tap; only once its attempts (about
// 1 s, 4 s and 10 s) have failed, "Couldn't reach your account yet." with Try again.
test("signed in with the account unreachable: Saving for 3 s at most, still trying with nothing to tap, then Try again", async ({ page }) => {
  test.setTimeout(45_000);
  const me = fakeUser("acct-1");
  await fakeSupabase(page, { account: me });
  await page.route(/\/rest\/v1\//, cantReach); // the account's data can't be reached
  await page.addInitScript(([key, session]) => localStorage.setItem(key, session), [authKey, JSON.stringify(sessionFor(me))]);
  await walkAll(page);
  const saved = page.locator(".finish-saved");
  await expect(saved).toBeVisible();
  await expect(saved).toHaveText("Saved on this phone. Still saving to your account…", { timeout: 3500 });
  await expect(saved.getByRole("button")).toHaveCount(0); // nothing has failed yet
  await expect(saved).toContainText("Saved on this phone. Couldn’t reach your account yet.", { timeout: 15_000 });
  await page.unroute(/\/rest\/v1\//); // the account is back: Try again reads it and saves the walk
  await saved.getByRole("button", { name: "Try again" }).click();
  await expect(saved).toContainText("Saved to your Boston", { timeout: 6000 });
});

test("signed in with the account reachable: the finish says Saved to your Boston", async ({ page }) => {
  const me = fakeUser("acct-1");
  const sb = await fakeSupabase(page, { account: me });
  await page.addInitScript(([key, session]) => localStorage.setItem(key, session), [authKey, JSON.stringify(sessionFor(me))]);
  await walkAll(page);
  await expect(page.locator(".finish-saved")).toContainText("Saved to your Boston", { timeout: 6000 });
  expect(sb.db.profile_state.length).toBe(1);
});

// Storage wording (durability spec §9 and §11): a guest's walks live "in this browser"; a signed-in walk waiting for its
// account is "on this phone". On a computer it isn't a phone, so there too it's "in this browser".
test.describe("on a computer", () => {
  test.use({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  test("signed in with the account unreachable: the walk is in this browser, never on this phone", async ({ page }) => {
    const me = fakeUser("acct-1");
    await fakeSupabase(page, { account: me });
    await page.route(/\/rest\/v1\//, cantReach);
    await page.addInitScript(([key, session]) => localStorage.setItem(key, session), [authKey, JSON.stringify(sessionFor(me))]);
    await walkAll(page);
    await expect(page.locator(".finish-saved")).toHaveText("Saved in this browser. Still saving to your account…", { timeout: 6000 });
  });
});

// ---------- how the page comes (docs/research/2026-12-21-motion/specifications.md, M13) ----------
/** Walks on to the last stop's card. */
async function onToTheLast(page) {
  for (;;) {
    await button(page, "I’m here").click();
    if (await button(page, "Finish the walk").isVisible()) return still(page);
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}
async function toTheLast(page, id) {
  await walk(page, id);
  await button(page, "Start walk").click();
  await onToTheLast(page);
}
/** For `frames`: how solid each part of the page is, and how far it stands below the page's top. */
const parts = () => {
  const page = document.querySelector(".finish"), top = page?.getBoundingClientRect().top;
  return !page ? "before" : [".replay-hero", ".finish-head", ".finish-ask", ".finish-facts"].map(part => {
    const el = page.querySelector(part);
    return `${part} ${getComputedStyle(el).opacity} at ${Math.round(el.getBoundingClientRect().top - top)}`;
  }).join(", ");
};

test("the finish comes up as one page: its words and buttons are on it from the first frame, and nothing on it moves by itself", async ({ page }) => {
  await toTheLast(page);
  const seen = steps(await frames(page, parts, () => tap(button(page, "Finish the walk"))));
  expect(seen).toHaveLength(2); // the stop's card, then all of it
  expect(seen[1].match(/ 1 at /g)).toHaveLength(4);
});

test("Done works as soon as the finish shows: a key at once, a finger when the page is up", async ({ page }) => {
  await toTheLast(page);
  await button(page, "Finish the walk").evaluate(async finish => {
    finish.click();
    await new Promise(requestAnimationFrame);
    [...document.querySelectorAll("button")].find(el => el.textContent === "Done").focus();
  });
  await page.keyboard.press("Enter");
  await expect(page.locator(".finish")).toHaveCount(0);
});

for (const [name, across] of [["Done", .15], ["Share this walk", .5]]) test(`a second tap on Finish the walk doesn't press ${name}, which has come in its place`, async ({ page }) => {
  await toTheLast(page);
  await rested(page);
  const { x, y, width, height } = await button(page, "Finish the walk").boundingBox(), touch = await finger(page), at = [x + width * across, y + height / 2];
  for (let i = 0; i < 2; i++) {
    await touch.down(...at);
    await touch.up();
    await page.waitForTimeout(150);
  }
  await rested(page);
  expect(await page.evaluate(at => document.elementFromPoint(...at)?.closest("button")?.textContent, at)).toBe(name); // it was over it
  await expect(page.locator(".finish")).toBeVisible();
  await expect(page.locator(".copy-fallback, .finish-share-status:not(:empty)")).toHaveCount(0);
  await tap(button(page, "Done"));
  await expect(page.locator(".finish")).toHaveCount(0);
});

for (const how of ["key", "finger"]) test(`finishing takes the focus along, to the walk's name (by ${how})`, async ({ page }) => {
  await toTheLast(page);
  await rested(page);
  if (how === "key") { await button(page, "Finish the walk").focus(); await page.keyboard.press("Enter"); }
  else await tap(button(page, "Finish the walk"));
  await expect(page.locator(".finish #walk-title")).toBeFocused();
});

/** The walk's drawing, put to every frame of its run: when the line's end touches each stop's circle, when each stop lights, and when all of it is still. */
const drawing = page => page.locator(".walk-drawing").evaluate(svg => {
  const runs = svg.getAnimations({ subtree: true }), line = svg.querySelector("path"), dots = [...svg.querySelectorAll("circle")], all = line.getTotalLength();
  let from = 0;
  const touch = dots.map(dot => { // where the line first comes nearest to it, the way you walked it, less the circle's own edge
    const far = i => { const at = line.getPointAtLength(all * i / 4000); return Math.hypot(at.x - dot.cx.baseVal.value, at.y - dot.cy.baseVal.value); };
    let near = Infinity;
    for (let i = from; i <= 4000; i++) if (far(i) < near - .3) [near, from] = [far(i), i];
    return from / 4000 - (dot.r.baseVal.value + parseFloat(getComputedStyle(dot).strokeWidth) / 2) / all;
  });
  const reached = [], lit = [];
  for (let frame = 0; frame < 90; frame++) {
    for (const run of runs) { run.pause(); run.currentTime = frame * 1000 / 60; }
    const drawn = 1 - parseFloat(getComputedStyle(line).strokeDashoffset);
    dots.forEach((dot, i) => {
      if (drawn > 0 && drawn >= touch[i]) reached[i] ??= frame;
      if (Number(getComputedStyle(dot).opacity) > 0) lit[i] ??= frame;
    });
  }
  return { reached, lit, ends: Math.max(0, ...runs.map(run => run.effect.getComputedTiming().endTime)), draws: runs.filter(run => run.effect.target === line).length };
});
const together = ({ reached, lit }) => {
  expect(lit).toHaveLength(reached.length);
  reached.forEach((frame, i) => expect(Math.abs(lit[i] - frame), `stop ${i + 1}: touched at frame ${frame}, lit at ${lit[i]}`).toBeLessThanOrEqual(1));
};
for (const [id, how] of [["acorn-street-photo-walk", "a short stretch between two long ones"], ["coolidge-corner-movie-night", "one stretch thirteen times the other"], ["esplanade-sunset-loop", "a line that comes back past itself"]])
  test(`the walk draws itself, and each stop lights as the line touches it: ${how}`, async ({ page }) => {
    await toTheLast(page, id);
    await tap(button(page, "Finish the walk"));
    const seen = await drawing(page);
    expect(seen.draws).toBe(1);
    together(seen);
    expect(seen.ends).toBeLessThanOrEqual(1160); // then all of it is still
  });

test("a stop you skipped isn't in the drawing", async ({ page }) => {
  await walk(page);
  await button(page, "Start walk").click();
  await button(page, "Show the card").click();
  await page.getByRole("button", { name: /^Stops ·/ }).click();
  await page.getByRole("button", { name: /^Skip / }).click();
  await onToTheLast(page);
  await tap(button(page, "Finish the walk"));
  await expect(page.locator(".finish-line")).toContainText("3 stops");
  await expect(page.locator(".walk-drawing circle")).toHaveCount(3);
  const seen = await drawing(page);
  expect(seen.lit[0], "the line passes where the first stop was on its way to the second").toBeGreaterThan(12);
  together(seen);
});

test("with Less motion the drawing is finished when the page comes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toTheLast(page);
  await tap(button(page, "Finish the walk"));
  await expect(page.locator(".walk-drawing")).toBeVisible();
  expect(await page.locator(".finish").evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
});

const asks = page => page.locator(".finish-ask:not([inert]) > button");
/** For `frames`: where what's below your favorite stands, and how solid the list and your favorite are. */
const picking = () => {
  const solid = name => { const el = document.querySelector(`${name}:not([inert])`); return el ? +getComputedStyle(el).opacity : null; };
  return { below: Math.round(document.querySelector(".finish-facts").getBoundingClientRect().top), list: solid(".finish-ask"), yours: solid(".finish-favorite") };
};
test("your favorite stop takes the list's place where it stands: it fades in, what's below closes up, and the focus goes along", async ({ page }) => {
  await toTheLast(page);
  await tap(button(page, "Finish the walk"));
  await bring(asks(page).nth(1));
  const seen = await frames(page, picking, () => tap(asks(page).nth(1))), there = seen.filter(frame => frame.yours !== null);
  expect(there.length).toBeGreaterThan(5);
  expect(there[0].yours, "it comes in").toBeLessThan(.6);
  expect(there.at(-1).yours).toBe(1);
  oneWay(there.map(frame => frame.yours), .01);
  const below = steps(seen.map(frame => frame.below));
  oneWay(below);
  expect(below.length, `what's below goes from ${below[0]} to ${below.at(-1)}, not in one frame`).toBeGreaterThan(4);
  await expect(button(page, "Change")).toBeFocused();
  await button(page, "Change").click();
  await expect(asks(page).nth(1), "back on the stop you had chosen").toBeFocused();
  await button(page, "Skip").click();
  await expect(asks(page)).toHaveCount(0);
  await expect(page.locator("#walk-title")).toBeFocused();
});
test("the stop you picked comes up into sight, picture and name, and what has the focus is never under the buttons", async ({ page }) => {
  await toTheLast(page);
  await tap(button(page, "Finish the walk"));
  await still(page);
  /** How far it is from its foot to the buttons, and from the screen's top to its head. */
  const room = async what => { const { y, height } = await what.boundingBox(), bar = await page.locator(".plan-bar").boundingBox(); return Math.min(y, bar.y - y - height); };
  expect(await room(asks(page).first()), "a tap where the page opens").toBeGreaterThan(0);
  const way = steps(await frames(page, () => Math.round(document.querySelector(".finish-head").getBoundingClientRect().top), () => tap(asks(page).first())));
  oneWay(way);
  expect(way.length, `the page goes along, not in one frame: ${way.join(" ")}`).toBeGreaterThan(5);
  expect(await room(page.locator(".finish-favorite"))).toBeGreaterThan(0);
  await expect(button(page, "Change")).toBeFocused();
  await tap(button(page, "Change"));
  await still(page);
  await expect(asks(page).first()).toBeFocused();
  expect(await room(asks(page).first())).toBeGreaterThan(0);
});
