// The first time you walk in a neighborhood: Me draws the walk that took you there and sets the neighborhood's picture down beside it.
// Once, on the phone you walked with. On any other visit nothing in Me moves (e2e/me.spec.mjs).
import { CITY, expect, keptHere, test } from "./test.mjs";

test.skip(CITY, "where the lights are, a neighborhood's first time is theirs");
import { authKey, fakeSupabase, fakeUser, PROFILE_URL, sessionFor } from "./fake-supabase.mjs";
import { button, frames, slowly, steps, tab, tap } from "./frames.mjs";

const YOUR_MAP = "routable.yourMap.v1";
const stop = (name, point) => ({ id: name, name, point });
const done = (id, title, day, walked) => ({ id, walkId: id, title, area: "", category: "Sights", completedAt: `${day}T17:00:00.000Z`, miles: 1.2, minutes: 40, stops: walked.length, walked, path: walked.map(item => item.point) });
const northEnd = done("w-harbor", "Harbor and Hanover", "2026-12-05", [stop("Christopher Columbus Park", [42.3613, -71.0513]), stop("Paul Revere Mall", [42.3656, -71.0535])]);
const downtown = done("w-square", "Post Office Square", "2026-11-20", [stop("Old State House", [42.3588, -71.0575]), stop("Post Office Square", [42.3563, -71.0555])]);
const backBay = done("w-back", "Copley and Newbury", "2026-12-12", [stop("Copley Square", [42.3499, -71.0765]), stop("Newbury Street", [42.3509, -71.0810]), stop("Hynes", [42.3478, -71.0867])]);

const jamaicaPlain = done("w-jp", "Brewery and Centre Street", "2026-12-13", [stop("Samuel Adams", [42.3143, -71.1035]), stop("Centre Street", [42.3125, -71.1141]), stop("Jamaica Pond", [42.3170, -71.1200])]);
const somerville = done("w-path", "Community Path", "2026-12-14", [stop("Davis Square", [42.3967, -71.1223]), stop("Magoun Square", [42.3935, -71.1065]), stop("Lechmere", [42.3707, -71.0766])]);

/** A guest with these finished walks, and what this phone remembers of their map. Once: a reload finds what the app has kept since. */
async function kept(page, completions, unseen = null, spots = {}) {
  await page.addInitScript(({ completions, unseen, spots, YOUR_MAP }) => {
    if (localStorage.getItem("routable-guest-mode")) return;
    localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify({ completions, ranking: [] }));
    localStorage.setItem(YOUR_MAP, JSON.stringify({ unseen: unseen ?? {}, spots }));
  }, { completions, unseen, spots, YOUR_MAP });
  await page.goto("/");
  await expect(page.locator(".opening")).toBeHidden();
}
const me = page => page.locator(".profile-page");
/** The neighborhoods Me still has to set down: { name: finish }. */
const waiting = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "{}").unseen ?? {}, YOUR_MAP);

/** For `frames`: how much of each new line is drawn, every picture's place and how much of it shows, and where the page stands. */
const boston = () => {
  const page = document.querySelector(".profile-page"), map = page?.querySelector(".your-map");
  if (!map) return null;
  const round = value => Math.round(value * 10) / 10;
  return {
    drawn: [...map.querySelectorAll(".is-new-way")].map(line => { const { strokeDashoffset, opacity } = getComputedStyle(line); return +opacity ? 1 - parseFloat(strokeDashoffset) : 0; }),
    pictures: Object.fromEntries([...map.querySelectorAll("li button")].map(picture => { const { x, y, width } = picture.getBoundingClientRect(); return [picture.getAttribute("aria-label"), { at: [round(x), round(y), round(width)], shows: round(+getComputedStyle(picture).opacity) }]; })),
    page: [round(map.getBoundingClientRect().top), page.scrollTop, scrollY].join(" "),
  };
};
const visit = async (page, ms = 1700) => (await frames(page, boston, () => tap(tab(page, "Me")), ms)).filter(Boolean);
/** On from where you are to the walk's end. */
async function finish(page) {
  for (;;) {
    await button(page, "I’m here").click();
    const last = button(page, "Finish the walk");
    if (await last.isVisible()) return last.click();
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}
const still = seen => { expect(steps(seen.map(frame => JSON.stringify(frame)))).toHaveLength(1); };

test("the walk that took you there draws itself, the neighborhood's picture is set down as it ends, and nothing else moves", async ({ page }) => {
  await kept(page, [backBay, northEnd, downtown], { "Back Bay": backBay.id });
  const seen = await visit(page), part = seen.map(({ drawn }) => Math.min(1, ...drawn)), last = seen.at(-1); // once it has played, a line like any other
  expect(seen[0].drawn.length, "the line and the pale edge under it").toBe(2);
  expect(part[0]).toBe(0);
  expect(part.every((value, i) => !i || value >= part[i - 1] - 1e-6), `it only ever grows: ${part}`).toBe(true);
  expect(steps(part).length).toBeGreaterThan(6);
  expect(part.at(-1)).toBe(1);
  const comes = seen.findIndex(({ pictures }) => pictures["Back Bay"].shows > 0);
  expect(part[comes], "the picture comes as the line reaches its end").toBeGreaterThan(.9);
  expect(seen[comes].pictures["Back Bay"].at[1], "from a little above").toBeLessThan(last.pictures["Back Bay"].at[1]);
  expect(last.pictures["Back Bay"].shows).toBe(1);
  for (const name of ["North End", "Downtown"]) expect(steps(seen.map(({ pictures }) => JSON.stringify(pictures[name]))), name).toHaveLength(1);
  expect(steps(seen.map(frame => frame.page)), "the page stands where it stood").toHaveLength(1);
  await expect(me(page).getByRole("status").filter({ hasText: "Back Bay is new on your map" })).toHaveCount(1);
  expect(await waiting(page)).toEqual({});
  await expect(me(page).locator(".is-new-way, .is-new-place"), "it leaves nothing behind that could start it again").toHaveCount(0);
});

test("once: the next visit and a reload find it simply there", async ({ page }) => {
  await kept(page, [backBay, northEnd], { "Back Bay": backBay.id });
  await visit(page, 300); // and leaving early is no reason to play it again
  await tap(tab(page, "Map"));
  const again = await visit(page, 900);
  still(again);
  expect(again[0].drawn).toEqual([]);
  expect(again[0].pictures["Back Bay"].shows).toBe(1);
  await page.reload();
  await expect(page.locator(".opening")).toBeHidden();
  still(await visit(page, 900));
});

for (const [what, width, height] of [["a phone", 390, 664], ["a small phone", 320, 568], ["a phone on its side", 844, 390]]) for (const walk of [backBay, jamaicaPlain, somerville]) test.describe(what, () => {
  test.use({ viewport: { width, height } });
  test(`on ${what} the new walk and its picture come to rest in sight, clear of the tabs: ${walk.title}`, async ({ page }) => {
    const others = [northEnd, downtown], names = { "w-back": "Back Bay", "w-jp": "Jamaica Plain", "w-path": "Somerville" };
    await kept(page, [walk, ...others], { [names[walk.id]]: walk.id });
    const list = await page.evaluate(() => scrollY), seen = await visit(page); // it has played, and rests
    const { tabs, line, picture, under, head } = await page.evaluate(name => {
      const box = el => { const { top, bottom } = el.getBoundingClientRect(); return [top, bottom]; }, spot = [...document.querySelectorAll(".your-map li")].find(li => li.querySelector("button").getAttribute("aria-label") === name), label = spot.querySelector(".your-map-name");
      return { tabs: document.querySelector(".bottom-nav").getBoundingClientRect().top, line: box(document.querySelector(".your-map svg g[fill=none] path")), picture: [box(spot)[0], label.offsetHeight ? box(label)[1] : box(spot)[1]], under: scrollY,
        head: [...document.querySelectorAll(".me-head > *, .your-boston-head > *")].map(el => [el.textContent.slice(0, 20), ...box(el)]) };
    }, names[walk.id]);
    for (const [upper, lower] of [line, picture]) { expect(upper).toBeGreaterThanOrEqual(0); expect(lower).toBeLessThanOrEqual(tabs); }
    for (const [words, upper, lower] of head) expect(upper >= 0 || lower < 1, `"${words}" isn't cut in half at the top (${upper} to ${lower})`).toBe(true);
    expect(steps(seen.map(frame => frame.page)), "and the page was there from the first frame").toHaveLength(1);
    expect(under, "the list under it stays where it was").toBe(list);
  });
});

test("two finishes before you look: both walks draw themselves, and neither ends up under a picture", async ({ page }) => {
  await kept(page, [somerville, jamaicaPlain, northEnd, downtown], { Somerville: somerville.id, "Jamaica Plain": jamaicaPlain.id });
  const seen = await visit(page);
  expect(seen[0].drawn).toHaveLength(4);
  const covered = await page.evaluate(() => [...document.querySelectorAll(".your-map svg g[fill=none]:not([stroke-width]) path")].slice(0, 2).map(line => {
    const long = line.getTotalLength(), at = line.getScreenCTM(), pictures = [...document.querySelectorAll(".your-map li")].map(li => li.getBoundingClientRect());
    return Array.from({ length: 60 }, (_, i) => line.getPointAtLength(long * i / 59).matrixTransform(at)).filter(({ x, y }) => pictures.some(box => Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y) < box.width / 2)).length;
  }));
  expect(covered).toEqual([0, 0]);
});

test("three at once are all named, and while a picture isn't there yet no key finds it", async ({ page }) => {
  const far = done("w-far", "Three towns", "2026-12-15", [stop("Copley Square", [42.3499, -71.0765]), stop("Frog Pond", [42.3560, -71.0660]), stop("Acorn Street", [42.3576, -71.0689]), stop("Davis Square", [42.3967, -71.1223])]);
  await kept(page, [far, northEnd], { "Back Bay": far.id, Downtown: far.id, "Beacon Hill": far.id, Somerville: far.id });
  await slowly(page, .05);
  await tab(page, "Me").click();
  await expect(me(page).locator("li.is-new-place")).toHaveCount(4);
  expect(await page.evaluate(() => [...document.querySelectorAll("li.is-new-place button")].map(button => { button.focus(); return document.activeElement === button; }))).toEqual([false, false, false, false]);
  await expect(me(page).getByRole("status").filter({ hasText: "are new on your map." })).toHaveText(/^(?=.*Back Bay)(?=.*Downtown)(?=.*Beacon Hill)(?=.*Somerville).* and .*are new on your map\.$/);
});

test("the map is there as you left it: a picture stands where it stood, on the next visit and after a reload", async ({ page }) => {
  await kept(page, [backBay, northEnd, downtown], null, { "North End": [.62, .1] });
  const at = async () => (await visit(page, 500)).at(-1).pictures;
  const first = await at();
  await tab(page, "Map").click();
  expect(await at()).toEqual(first);
  await page.evaluate(key => localStorage.removeItem(key), YOUR_MAP);
  await page.reload();
  await expect(page.locator(".opening")).toBeHidden();
  expect((await at())["North End"].at, "without that it would choose another spot").not.toEqual(first["North End"].at);
});

test("a phone turned on its side and back finds the map as it was, now and at the next visit", async ({ page }) => {
  await kept(page, [backBay, northEnd, downtown]);
  const { width, height } = page.viewportSize(), at = () => page.evaluate(boston).then(({ pictures }) => pictures);
  await visit(page, 500);
  const before = await at();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => at().then(now => now["North End"].at[2])).not.toBe(before["North End"].at[2]);
  await page.setViewportSize({ width, height });
  await expect.poll(at).toEqual(before);
  await tab(page, "Map").click();
  expect((await visit(page, 500)).at(-1).pictures).toEqual(before);
});

test("with large text the names give way to the row under the map before they hide what you've walked", async ({ page }) => {
  await kept(page, [backBay, northEnd, downtown]);
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await tab(page, "Me").click();
  await expect(me(page).locator(".your-map li")).toHaveCount(3);
  await expect(me(page).locator(".your-map-name").first()).toBeHidden();
  expect((await me(page).locator(".hoods strong").allTextContents()).sort()).toEqual(["Back Bay", "Downtown", "North End"]);
});

test("signed in, a neighborhood is only new once your account has answered: until then it waits", async ({ page }) => {
  const person = fakeUser("acct-1"), sb = await fakeSupabase(page, { account: person }), before = done("w-old", "Newbury Street", "2026-11-02", [stop("Copley Square", [42.3499, -71.0765]), stop("Newbury Street", [42.3509, -71.0810])]);
  let answer;
  const answers = new Promise(then => { answer = then; });
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  sb.db.profile_state.push({ user_id: "acct-1", data: { completions: [before] } }); // this account walked in Back Bay long ago
  await page.route(PROFILE_URL, async route => { await answers; await route.fallback(); });
  await page.addInitScript(([key, session, profile, map, mapKey]) => {
    if (localStorage.getItem("routable-guest-mode")) return;
    localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); localStorage.setItem("routable-profile", profile); localStorage.setItem(mapKey, map);
  }, [authKey, JSON.stringify(sessionFor(person)), JSON.stringify({ completions: [backBay, northEnd], ranking: [], owner: "acct-1" }), JSON.stringify({ unseen: { "Back Bay": backBay.id }, spots: {} }), `${YOUR_MAP}:acct-1`]);
  await page.goto("/");
  await expect(page.locator(".opening")).toBeHidden();
  still(await visit(page, 1500));
  await expect(me(page).getByText("new on your map")).toHaveCount(0);
  await tab(page, "Map").click();
  answer();
  await expect.poll(() => keptHere(page).then(({ completions }) => completions.length), { timeout: 15_000 }).toBe(3);
  still(await visit(page, 1500)); // and now it's known that it isn't new
  await expect(me(page).getByText("new on your map")).toHaveCount(0);
});

test("two new neighborhoods in one walk are set down together", async ({ page }) => {
  const both = done("w-common", "Frog Pond", "2026-12-14", [stop("Frog Pond", [42.3560, -71.0660]), stop("Acorn Street", [42.3576, -71.0689]), stop("Old State House", [42.3588, -71.0575])]);
  await kept(page, [both, northEnd], { Downtown: both.id, "Beacon Hill": both.id });
  const seen = await visit(page);
  expect(steps(seen.map(({ pictures }) => pictures.Downtown.shows))).toEqual(steps(seen.map(({ pictures }) => pictures["Beacon Hill"].shows)));
  expect(seen.at(-1).pictures["Beacon Hill"].shows).toBe(1);
  await expect(me(page).getByText("are new on your map")).toHaveCount(1);
});

test("a walk deleted before you looked, or one an older walk of yours was there before: nothing plays", async ({ page }) => {
  const before = done("w-old", "Esplanade", "2026-10-01", [stop("Copley Square", [42.3499, -71.0765]), stop("Newbury Street", [42.3509, -71.0810])]);
  await kept(page, [backBay, northEnd, before], { "Back Bay": backBay.id, Fenway: "gone" });
  still(await visit(page, 900));
  expect(await waiting(page)).toEqual({});
});

test("a finish keeps it for Me, also over a reload, and See your Boston plays it", async ({ page }) => {
  await kept(page, [northEnd]);
  const walkIt = async () => {
    await page.goto("/?walk=library-and-lit-crawl");
    await button(page, "Start walk").click();
    await finish(page);
  };
  await walkIt();
  await expect(page.getByText("Back Bay is new on your map")).toBeVisible();
  const id = (await keptHere(page)).completions.find(item => item.walkId === "library-and-lit-crawl").id;
  expect(await waiting(page)).toEqual({ "Back Bay": id });
  const seen = (await frames(page, boston, () => button(page, "See your Boston").click(), 1700)).filter(Boolean);
  expect([Math.min(...seen[0].drawn), Math.min(1, ...seen.at(-1).drawn), seen.at(-1).pictures["Back Bay"].shows]).toEqual([0, 1, 1]);
  await page.goto("/");
  await expect(page.locator(".opening")).toBeHidden();
  still(await visit(page, 700));
  await walkIt(); // the same walk again: nothing's new
  expect(await waiting(page)).toEqual({});
});

test("a walk you ended and took up again sets down only what it reached since", async ({ page }) => {
  await kept(page, [northEnd]);
  await page.goto("/?walk=porter-to-davis-bookstroll"); // Cambridge first, then Somerville
  await button(page, "Start walk").click();
  await button(page, "I’m here").click();
  await button(page, "End").click();
  await button(page, "End walk").click();
  await expect(page.getByText("Cambridge is new on your map")).toBeVisible();
  expect(Object.keys(await waiting(page))).toEqual(["Cambridge"]);
  await button(page, "See your Boston").click();
  await expect(me(page).getByRole("status").filter({ hasText: "Cambridge is new on your map." })).toHaveCount(1);
  await page.goto("/?walk=porter-to-davis-bookstroll");
  await button(page, "Resume walk").click();
  await page.getByRole("button", { name: /^Walk to / }).click();
  await finish(page);
  expect(Object.keys(await waiting(page))).toEqual(["Somerville"]);
  await button(page, "See your Boston").click();
  await expect(me(page).getByRole("status").filter({ hasText: "Somerville is new on your map." })).toHaveCount(1);
});

test.describe("with Less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("the line is there, and the picture fades in where it stands", async ({ page }) => {
    await kept(page, [backBay, northEnd, downtown], { "Back Bay": backBay.id });
    const seen = await visit(page, 700), shows = steps(seen.map(({ pictures }) => pictures["Back Bay"].shows));
    expect(steps(seen.map(({ drawn }) => Math.min(1, ...drawn)))).toEqual([1]);
    expect(steps(seen.map(({ pictures }) => String(pictures["Back Bay"].at)))).toHaveLength(1);
    expect(shows.length).toBeGreaterThan(2);
    expect(shows.at(-1)).toBe(1);
  });
});
