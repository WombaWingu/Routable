// The first time you walk in a neighborhood: Me draws the walk that took you there and sets the neighborhood's picture down beside it.
// Once, on the phone you walked with. On any other visit nothing in Me moves (e2e/me.spec.mjs).
import { expect, keptHere, test } from "./test.mjs";
import { button, frames, slowly, steps, tab, tap } from "./frames.mjs";

const UNSEEN = "routable.unseenAreas.v1";
const stop = (name, point) => ({ id: name, name, point });
const done = (id, title, day, walked) => ({ id, walkId: id, title, area: "", category: "Sights", completedAt: `${day}T17:00:00.000Z`, miles: 1.2, minutes: 40, stops: walked.length, walked, path: walked.map(item => item.point) });
const northEnd = done("w-harbor", "Harbor and Hanover", "2026-12-05", [stop("Christopher Columbus Park", [42.3613, -71.0513]), stop("Paul Revere Mall", [42.3656, -71.0535])]);
const downtown = done("w-square", "Post Office Square", "2026-11-20", [stop("Old State House", [42.3588, -71.0575]), stop("Post Office Square", [42.3563, -71.0555])]);
const backBay = done("w-back", "Copley and Newbury", "2026-12-12", [stop("Copley Square", [42.3499, -71.0765]), stop("Newbury Street", [42.3509, -71.0810]), stop("Hynes", [42.3478, -71.0867])]);

/** A guest with these finished walks, and what Me hasn't set down yet. Once: a reload finds what the app has kept since. */
async function kept(page, completions, unseen = null) {
  await page.addInitScript(({ completions, unseen, UNSEEN }) => {
    if (localStorage.getItem("routable-guest-mode")) return;
    localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify({ completions, ranking: [] }));
    if (unseen) localStorage.setItem(UNSEEN, JSON.stringify(unseen));
  }, { completions, unseen, UNSEEN });
  await page.goto("/");
  await expect(page.locator(".opening")).toBeHidden();
}
const me = page => page.locator(".profile-page");
const waiting = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null"), UNSEEN);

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
  expect(await waiting(page)).toBeNull();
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

for (const [what, width, height] of [["a phone", 390, 664], ["a small phone", 320, 568], ["a phone on its side", 844, 390]]) test.describe(what, () => {
  test.use({ viewport: { width, height } });
  test(`on ${what} the new walk and its picture are in sight from the first frame, clear of the tabs`, async ({ page }) => {
    await kept(page, [backBay, northEnd, downtown], { "Back Bay": backBay.id });
    await slowly(page);
    const list = await page.evaluate(() => scrollY);
    await tap(tab(page, "Me"));
    await expect(me(page).locator(".your-map li")).toHaveCount(3);
    const { tabs, top, line, picture, under, head } = await page.evaluate(() => {
      const box = el => { const { top, bottom } = el.getBoundingClientRect(); return [top, bottom]; }, spot = document.querySelector(".your-map li.is-new-place");
      return { tabs: document.querySelector(".bottom-nav").getBoundingClientRect().top, top: 0, line: box(document.querySelector(".your-map .is-new-way")), picture: [box(spot.querySelector(".your-map-art"))[0], box(spot.querySelector(".your-map-name"))[1]], under: scrollY,
        head: [...document.querySelectorAll(".me-head > *, .your-boston-head > *")].map(el => [el.textContent.slice(0, 20), ...box(el)]) };
    });
    for (const [upper, lower] of [line, picture]) { expect(upper).toBeGreaterThanOrEqual(top); expect(lower).toBeLessThanOrEqual(tabs); }
    for (const [words, upper, lower] of head) expect(upper >= 0 || lower <= 0, `"${words}" isn't cut in half at the top (${upper} to ${lower})`).toBe(true);
    expect(under, "the list under it stays where it was").toBe(list);
  });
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
  expect(await waiting(page)).toBeNull();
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
  expect(await waiting(page)).toBeNull();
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
