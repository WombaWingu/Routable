import { bring, button, frames, likeSafari, slowly, steps, swiping, tap } from "./frames.mjs";
import { ANA, BACK_BAY, BEN, CY, dialog, expect, NORTH_END, openFeed, phone, test, town, wake } from "./social-town.mjs";

// The approved motion language, "Carry" (docs/research/2026-12-21-motion/specifications.md, M1): the picture and the name
// you touched come along to a friend's walk, and go home when you leave.

/** Ana's Feed with one walk of Ben's in it, held still. */
async function feed(browser, { title = "Swan boats", photo = true, look = "friends", options, stops = BACK_BAY } = {}) {
  const sb = await town(), id = await sb.share(BEN, { title, area: "Back Bay", stops, audience: "public" });
  if (photo) await sb.photograph(BEN, id);
  const { page, flags } = await phone(browser, sb, ANA, options);
  await openFeed(page);
  if (look === "community") await button(page, "Community").click();
  await expect(page.locator(".share-card")).toHaveCount(1);
  if (photo) await expect.poll(() => page.locator(".share-media img").evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await atRest(page);
  return { page, sb, flags, id, card: page.locator(".share-media"), walk: dialog(page, title) };
}
const atRest = page => expect.poll(() => page.evaluate(() => document.getAnimations().filter(item => item.playState === "running").length)).toBe(0);

/** One frame, as facts: where the picture and the name are seen, on the page and on their card, and what covers what. */
const seen = () => {
  const page = document.querySelector("dialog.page-sheet[open]"), card = document.querySelector(".share-card"), px = Math.round;
  const box = ({ left, top, right, bottom }) => ({ left: px(left), top: px(top), right: px(right), bottom: px(bottom) });
  const clear = el => { let sum = 1; for (let at = el; at; at = at.parentElement) sum *= getComputedStyle(at).opacity; return Math.round(sum * 100) / 100; };
  const alpha = color => { const parts = color.match(/[\d.]+/g).map(Number); return color.includes("/") || parts.length > 3 ? parts.at(-1) : color === "transparent" ? 0 : 1; };
  const whole = (el, { width, height }) => { const art = el.querySelector("img, svg"), { width: w, height: h } = art.viewBox?.baseVal ?? { width: art.naturalWidth, height: art.naturalHeight }; return Math.max(width, height * w / h); }; // how wide all of it would be
  const line = el => { const words = document.createRange(); words.selectNodeContents(el); const [first] = words.getClientRects(); return { left: px(first.left), middle: px(first.top + first.height / 2), width: px(first.width) }; };
  const frame = card?.querySelector(".share-media > span"), named = card?.querySelector("h3 button");
  const there = card && { ...box(frame.getBoundingClientRect()), whole: px(whole(frame, frame.getBoundingClientRect())), clear: clear(frame), name: { ...line(named), clear: clear(named) } };
  if (!page) return { there };
  const hero = page.querySelector(".page-sheet-hero"), at = hero.getBoundingClientRect(), style = getComputedStyle(hero), k = at.width / hero.offsetWidth;
  const [t, r = t, b = t, l = r] = (/inset\(([^)]*?)(?: round|\))/.exec(style.clipPath)?.[1] ?? "0").split(" ").map(parseFloat);
  const title = page.querySelector("h2"), art = hero.querySelector("img, svg"), clipped = getComputedStyle(page, "::backdrop");
  return { there, here: { left: px(at.left + l * k), top: px(at.top + t * k), right: px(at.right - r * k), bottom: px(at.bottom - b * k), whole: px(whole(hero, { width: hero.offsetWidth, height: hero.offsetHeight }) * k), clear: clear(hero),
    painted: art.tagName !== "IMG" || art.complete && art.naturalWidth > 0, name: { ...line(title), clear: clear(title) } },
    paper: Math.round(alpha(getComputedStyle(page).backgroundColor) * clear(page) * 100) / 100, rest: clear(page.querySelector(".share-by")), dark: alpha(clipped.backgroundColor) * clipped.opacity * (1 - alpha(getComputedStyle(page).backgroundColor)) };
};
const near = (a, b, slack = 4) => ["left", "top", "right", "bottom", "whole"].every(side => Math.abs(a[side] - b[side]) <= slack);
const nameNear = (a, b, slack = 3) => ["left", "middle", "width"].every(side => Math.abs(a[side] - b[side]) <= slack);
/** The frames that show a page with its picture in. Playwright keeps the browser's caches off, so here a photo is asked for
 *  a second time and misses the first frames; Chromium and Safari have it at once, whatever its headers say (measured). */
const arriving = way => way.filter(({ here }) => here?.painted);
/** Nothing you looked at is ever there twice, or not at all. */
function once(way, what) {
  for (const { there, here, paper } of way) {
    const [a, b] = what === "name" ? [there?.name, here?.name] : [there, here];
    const under = a ? a.clear * (1 - (paper ?? 0)) : 0, over = b?.clear ?? 0, same = b && (what === "name" ? nameNear(a, b) : near(a, b, 6));
    if (!same) expect(Math.min(under, over), `${what} twice: ${JSON.stringify({ a, b, paper })}`).toBeLessThan(.12);
    expect(Math.max(under, over), `${what} gone: ${JSON.stringify({ a, b, paper })}`).toBeGreaterThan(.85);
  }
}

for (const [kind, set] of [["a photo", {}], ["a drawn route", { photo: false }], ["a photo in Community", { look: "community" }]]) {
  test(`${kind}: its picture comes along to the walk's page, the same part of it at the same size`, async ({ browser }) => {
    const { page, card, walk } = await feed(browser, set), before = (await page.evaluate(seen)).there;
    await slowly(page, .25);
    const all = await frames(page, seen, () => tap(card), 2000), way = arriving(all), { here: first } = all.find(({ here }) => here);
    expect(way.length).toBeGreaterThan(6);
    expect(near({ ...first, whole: first.painted ? first.whole : before.whole }, before, 8), JSON.stringify([before, first])).toBe(true); // 8: the finger still holds it a little smaller
    expect(way.every(({ dark }) => dark < .05), "the screen never goes dark").toBe(true);
    once(way, "picture");
    const tops = way.map(({ here }) => here.top);
    tops.forEach((top, i) => { if (i) expect(top, tops.join(" ")).toBeLessThanOrEqual(tops[i - 1] + 1); });
    expect(way.at(-1)).toMatchObject({ paper: 1, rest: 1, here: { left: 0, top: 0, right: 390, clear: 1 } });
    await expect(walk).toBeVisible();
  });
  test(`${kind}: it goes home when you leave, and the card you opened has the focus`, async ({ browser }) => {
    const { page, card, walk } = await feed(browser, set), before = (await page.evaluate(seen)).there;
    await tap(card);
    await expect(walk).toBeVisible();
    await atRest(page);
    await slowly(page, .25);
    const way = await frames(page, seen, () => tap(walk.getByRole("button", { name: /^Close/ })), 1400), out = way.filter(({ here }) => here);
    expect(out.length).toBeGreaterThan(6);
    expect(near(out.at(-1).here, before, 3), JSON.stringify([before, out.at(-1).here])).toBe(true);
    expect(way.every(({ dark = 0 }) => dark < .05), "the screen never goes dark").toBe(true);
    once(way, "picture");
    expect(way.at(-1)).toEqual({ there: before });
    await expect(card).toBeFocused();
  });
}

test("tapped on an iPhone, the card you opened has the focus afterwards too", async ({ browser }) => {
  const { page, card, walk } = await feed(browser);
  await likeSafari(page);
  await tap(card);
  await expect(walk).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(walk).toHaveCount(0);
  await expect(card).toBeFocused();
});
test("a stop of a friend's walk opens its card over the walk's page, not beside a map nobody sees; Back closes the card alone, and the stop has the focus", async ({ browser }) => {
  const { page, card, walk } = await feed(browser);
  await tap(card);
  await expect(walk).toBeVisible();
  await atRest(page);
  const stop = walk.locator(".shared-stops button").first(), place = page.locator("dialog.place-profile");
  await bring(stop);
  await tap(stop);
  await expect(place).toBeVisible();
  expect(await place.evaluate(el => el.matches(":modal"))).toBe(true);
  await atRest(page);
  await page.goBack();
  await expect(place).toHaveCount(0);
  await expect(walk).toBeVisible();
  await expect(stop).toBeFocused();
});
test("the walk's name comes along with its picture, and goes home with it", async ({ browser }) => {
  const { page, card, walk } = await feed(browser), before = (await page.evaluate(seen)).there;
  await slowly(page, .25);
  const there = (await frames(page, seen, () => tap(card), 2000)).filter(({ here }) => here);
  expect(nameNear(there[0].here.name, before.name, 4), JSON.stringify([before.name, there[0].here.name])).toBe(true);
  once(there, "name");
  expect(there.at(-1).here.name.width).toBeGreaterThan(before.name.width * 1.15);
  const back = await frames(page, seen, () => tap(walk.getByRole("button", { name: /^Close/ })), 1400);
  expect(nameNear(back.filter(({ here }) => here).at(-1).here.name, before.name)).toBe(true);
  once(back, "name");
});
test("a name that needs another line on the page comes in with the rest instead", async ({ browser }) => {
  const { page, card } = await feed(browser, { title: "Copley and Newbury" });
  await slowly(page, .25);
  const way = (await frames(page, seen, () => tap(card), 2000)).filter(({ here }) => here);
  expect(new Set(way.map(({ here }) => `${here.name.left} ${here.name.middle}`)).size).toBe(1); // it doesn't travel
  way.forEach(({ here, rest }) => expect(Math.abs(here.name.clear - rest)).toBeLessThan(.05));
});
test("closed while it's still opening, the picture turns round where it is", async ({ browser }) => {
  const { page, card } = await feed(browser), before = (await page.evaluate(seen)).there;
  await slowly(page, .1);
  const way = (await frames(page, seen, async () => { await tap(card); await page.waitForTimeout(500); await page.keyboard.press("Escape"); }, 2600)).filter(({ here }) => here), tops = way.map(({ here }) => here.top);
  const turn = tops.indexOf(Math.min(...tops));
  expect(tops[turn], "it had set off").toBeLessThan(before.top - 20);
  expect(tops[turn], "and hadn't arrived").toBeGreaterThan(4);
  tops.forEach((top, i) => { if (i > turn) expect(top, tops.join(" ")).toBeGreaterThanOrEqual(tops[i - 1] - 1); });
  expect(near(way.at(-1).here, before, 3), JSON.stringify([before, way.at(-1).here])).toBe(true);
  once(way, "picture");
  await expect(page.locator("dialog.page-sheet")).toHaveCount(0);
  expect((await page.evaluate(seen)).there).toEqual(before);
});
for (const [why, away] of [
  ["its card has scrolled out of sight", page => page.evaluate(() => { document.querySelector(".feed-list").style.marginTop = "1400px"; })],
  ["you've read on, past the picture", page => page.evaluate(() => { const page = document.querySelector("dialog.page-sheet .page-sheet-scroll"); page.lastElementChild.style.minHeight = "1800px"; page.scrollTop = 900; })],
]) test(`${why}: nothing flies, the page fades`, async ({ browser }) => {
  const { page, card, walk } = await feed(browser);
  await tap(card);
  await expect(walk).toBeVisible();
  await atRest(page);
  await away(page);
  const way = steps((await frames(page, () => { const hero = document.querySelector("dialog.page-sheet[open] .page-sheet-hero"); return hero ? getComputedStyle(hero).transform : "gone"; }, () => page.keyboard.press("Escape"), 700)));
  expect(way).toEqual(["none", "gone"]);
});
test("with Less motion nothing travels, there or back: the page fades in and out", async ({ browser }) => {
  const { page, card, walk } = await feed(browser, { options: { reducedMotion: "reduce" } });
  const still = () => { const page = document.querySelector("dialog.page-sheet[open]"); return page ? [page, ...page.querySelectorAll(".page-sheet-hero, .page-sheet-body, h2")].map(el => getComputedStyle(el).transform).join() : "gone"; };
  const way = [...await frames(page, still, () => tap(card), 700), ...await frames(page, still, () => tap(walk.getByRole("button", { name: /^Close/ })), 700)];
  expect([...new Set(way)].sort()).toEqual(["gone", "none,none,none,none"]);
});
test("swiped back from a friend's walk, the Feed is simply there", async ({ browser }) => {
  const { page, card, walk } = await feed(browser), before = (await page.evaluate(seen)).there;
  await tap(card);
  await expect(walk).toBeVisible();
  await atRest(page);
  await page.waitForTimeout(300); // the browser's own steps through its history
  await swiping(page);
  const way = await frames(page, seen, () => page.goBack(), 500);
  for (const { here } of way) if (here) expect(here).toMatchObject({ left: 0, top: 0 });
  expect(way.at(-1)).toEqual({ there: before });
});
test("opened at its comments, a walk's page simply comes up: its picture isn't on the screen", async ({ browser }) => {
  const { page, walk } = await feed(browser);
  await bring(button(page, "Comment"));
  const way = await frames(page, () => { const hero = document.querySelector("dialog.page-sheet[open] .page-sheet-hero"); return hero ? getComputedStyle(hero).transform : "closed"; }, () => tap(button(page, "Comment")), 700);
  expect(steps(way)).toEqual(["closed", "none"]);
  await expect(walk.getByLabel("Add a comment")).toBeInViewport();
});
test("on a wide screen a picture the panel would cut off doesn't travel", async ({ browser }) => {
  const wide = { viewport: { width: 1280, height: 860 }, isMobile: false };
  const { page, card, walk } = await feed(browser, { look: "community", options: wide });
  const way = await frames(page, () => { const hero = document.querySelector("dialog.page-sheet[open] .page-sheet-hero"); return hero ? getComputedStyle(hero).transform : "closed"; }, () => card.click(), 700);
  expect(steps(way)).toEqual(["closed", "none"]);
  await expect(walk).toBeVisible();
});

test("on a wide screen what's around the panel dims bit by bit, and clears again", async ({ browser }) => {
  const { page, card, walk } = await feed(browser, { options: { viewport: { width: 1280, height: 860 }, isMobile: false } });
  const dim = () => { const page = document.querySelector("dialog.page-sheet[open]"); return page ? Number(/[\d.]+(?=\))/.exec(getComputedStyle(page, "::backdrop").backgroundColor)[0]) : -1; };
  await slowly(page, .25);
  const on = (await frames(page, dim, () => card.click(), 1600)).filter(alpha => alpha >= 0);
  expect(on[0], on.join(" ")).toBeLessThan(.1);
  expect(steps(on).length, on.join(" ")).toBeGreaterThan(8);
  expect(on.at(-1)).toBe(.5);
  const off = (await frames(page, dim, () => walk.getByRole("button", { name: /^Close/ }).click(), 1400)).filter(alpha => alpha >= 0);
  expect(steps(off).length, off.join(" ")).toBeGreaterThan(8);
  expect(off.at(-1), off.join(" ")).toBeLessThan(.02);
});

// ---------- the Feed itself ----------
/** Which cards came in moving since `watchArrivals`. */
const watchArrivals = page => page.evaluate(() => { window.__arrived = []; document.addEventListener("animationstart", event => { if (event.target.matches?.(".feed-list > li")) window.__arrived.push(event.target.querySelector("h3").textContent); }, true); });
const arrivals = page => page.evaluate(() => window.__arrived.splice(0));

test("a shared walk rises into the Feed once: not again when you switch sides or come back, only a new one does", async ({ browser }) => {
  const sb = await town();
  for (const title of ["First", "Second"]) await sb.share(BEN, { title, area: "Back Bay", stops: BACK_BAY });
  await sb.share(CY, { title: "Cy's", area: "North End", stops: NORTH_END, audience: "public" });
  const { page } = await phone(browser, sb, ANA);
  await watchArrivals(page);
  await openFeed(page);
  await expect(page.locator(".share-card")).toHaveCount(2);
  await expect.poll(() => page.evaluate(() => window.__arrived.length)).toBe(2);
  await atRest(page);
  await arrivals(page);
  await button(page, "Community").click();
  await expect(page.locator(".share-card")).toHaveCount(1);
  await page.waitForTimeout(400);
  expect(await arrivals(page)).toEqual(["Cy's"]);
  await button(dialog(page, "Feed"), "Friends").click();
  await expect(page.locator(".share-card")).toHaveCount(2);
  await page.waitForTimeout(400);
  expect(await arrivals(page)).toEqual([]);
  await page.locator(".bottom-nav button", { hasText: "Map" }).click();
  await openFeed(page);
  await expect(page.locator(".share-card")).toHaveCount(2);
  await page.waitForTimeout(400);
  expect(await arrivals(page)).toEqual([]);
  await sb.share(BEN, { title: "Third", area: "Back Bay", stops: BACK_BAY });
  await wake(page);
  await expect(page.locator(".share-card")).toHaveCount(3);
  await page.waitForTimeout(400);
  expect(await arrivals(page)).toEqual(["Third"]);
});
test("more walks at the end are simply there, under what you're reading", async ({ browser }) => {
  const sb = await town();
  for (let n = 1; n <= 24; n += 1) await sb.share(BEN, { title: `Walk ${n}`, area: "Back Bay", stops: BACK_BAY });
  const { page } = await phone(browser, sb, ANA);
  await openFeed(page);
  await expect(page.locator(".share-card")).toHaveCount(20);
  await atRest(page);
  await watchArrivals(page);
  await button(page, "Show more").click();
  await expect(page.locator(".share-card")).toHaveCount(24);
  await page.waitForTimeout(500);
  expect(await arrivals(page)).toEqual([]);
});

// ---------- "I'd walk this" ----------
const react = where => where.getByRole("button", { name: /^I’d walk this/ });
const feet = where => react(where).evaluate(el => [...el.querySelectorAll(".share-steps g")].map(foot => Number(getComputedStyle(foot).opacity)));
test("I’d walk this is answered with two footsteps, left and then right, and nothing beside it moves", async ({ browser }) => {
  const { page } = await feed(browser), card = page.locator(".share-card");
  await bring(react(card));
  expect(await feet(card)).toEqual([0, 0]);
  const beside = await button(page, "Comment").boundingBox();
  await slowly(page, .1);
  const way = await frames(page, () => [...document.querySelectorAll(".share-steps g")].map(foot => Number(getComputedStyle(foot).opacity)), () => tap(react(card)), 3200);
  expect(way.some(([left, right]) => left > .3 && right < left - .2), way.join(" | ")).toBe(true);
  expect(way.every(([left, right]) => left >= right - .01)).toBe(true);
  expect(way.at(-1)).toEqual([1, 1]);
  await expect(react(card)).toHaveAccessibleName("I’d walk this 1");
  expect(await button(page, "Comment").boundingBox()).toEqual(beside);
});
test("five quick taps on I’d walk this end as the last one says, feet and count and all", async ({ browser }) => {
  const { page, sb, id } = await feed(browser), card = page.locator(".share-card");
  await bring(react(card));
  for (let i = 0; i < 5; i += 1) await tap(react(card));
  await expect(react(card)).toHaveAttribute("aria-pressed", "true");
  await expect(react(card)).toHaveAccessibleName("I’d walk this 1");
  await expect.poll(() => feet(card)).toEqual([1, 1]);
  await expect.poll(async () => (await sb.db.query("select count(*)::int as n from public.share_reactions where share_id = $1", [id])).rows[0].n).toBe(1);
});
test("a reaction that doesn't get through goes back, and says so where you tapped, also on the walk's page", async ({ browser }) => {
  const { page, flags, card, walk } = await feed(browser), here = page.locator(".share-card");
  flags.failWrites = true;
  await bring(react(here));
  await tap(react(here));
  await expect(here.getByRole("alert")).toHaveText("That didn’t save. Try again.");
  await expect(react(here)).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => feet(here)).toEqual([0, 0]);
  await bring(card);
  await tap(card);
  await expect(walk).toBeVisible();
  await react(walk).click();
  const why = walk.locator(".share-quick").getByRole("alert");
  await expect(why).toHaveText("That didn’t save. Try again.");
  flags.failWrites = false;
  await react(walk).click();
  await expect(react(walk)).toHaveAttribute("aria-pressed", "true");
  await expect(why).toHaveCount(0);
});
