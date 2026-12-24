import { ROUTE_THEMES } from "../lib/map-style.mjs";
import { test, expect, keptHere } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, PROFILE_URL, sessionFor } from "./fake-supabase.mjs";
import { bring, button, comesOff, frames, keepsake, list, mapAt, oneWay, peopleFinished, pinColors, plan, slowly, steps, still, suggestion, tap, walk } from "./frames.mjs";

// The first walk you ever save (app/keepsake.jsx): its line comes off the map, small, and lands in a row of the walk's bar
// that says where to find it. Once for a person, not once a phone; after that the heart says enough. On Google's map: live-map.spec.

const heart = page => page.locator(".heart-button").first(), note = page => page.locator(".keepsake:not([inert])");

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")));
const having = (page, profile) => page.addInitScript(profile => localStorage.setItem("routable-profile", JSON.stringify(profile)), { ranking: [], completions: [], ...profile });

test("the first walk you save: its line comes off the map and lands, small, in a row of the walk's bar", async ({ page }) => {
  await walk(page);
  await slowly(page, .2);
  const seen = await frames(page, keepsake, () => tap(heart(page)), 3000), bar = await page.locator(".plan-bar").boundingBox();
  comesOff(seen);
  expect(seen.at(-1).note.box[3]).toBeCloseTo(bar.y, 0);
});

test("the note says what a screen reader hears, stays four seconds, and leaves nothing behind", async ({ page }) => {
  await walk(page);
  const seen = await frames(page, keepsake, async () => {
    await tap(heart(page));
    await expect(note(page).locator("b")).toHaveText("Saved");
    await expect(note(page)).toContainText("It’s in Me, under Saved and next.");
    await expect(page.locator(".plan-title-row [role=status]").last()).toHaveText("Saved. It’s in Me, under Saved and next.");
  }, 5400);
  const up = seen.filter(({ note }) => note), [first] = up, last = up.at(-1);
  expect(last.at - first.at).toBeGreaterThan(3900);
  expect(seen.at(-1).note).toBe(null);
  await expect(page.locator(".keepsake, .keepsake-flight")).toHaveCount(0);
});

test("a touch takes it away", async ({ page }) => {
  await walk(page);
  await tap(heart(page));
  await expect(note(page)).toBeVisible();
  await still(page); // on its way up it's behind the buttons, and they take the tap
  await tap(note(page));
  await expect(page.locator(".keepsake, .keepsake-flight")).toHaveCount(0, { timeout: 1000 });
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
});

test("taken back it leaves at once, on its way as well; saved again, the heart is enough", async ({ page }) => {
  await walk(page);
  await slowly(page, .1);
  const seen = await frames(page, keepsake, async () => { await tap(heart(page)); await page.waitForTimeout(1600); await tap(heart(page)); }, 2600);
  const solid = seen.map(({ copy }) => copy?.solid ?? 0), most = solid.indexOf(Math.max(...solid));
  expect(solid[most]).toBeGreaterThan(.9);
  oneWay(solid.slice(solid.lastIndexOf(solid[most])), .01);
  expect(seen.at(-1)).toMatchObject({ copy: null, note: null });
  await expect(page.locator(".keepsake, .keepsake-flight")).toHaveCount(0);
  const again = await frames(page, keepsake, () => tap(heart(page)), 1500);
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  expect(again.filter(({ copy, note }) => copy || note)).toEqual([]);
});

for (const [who, profile] of [["someone with a saved walk", { favorites: ["freedom-trail-lite"] }], ["someone who had one and took it back", { removed: ["fav:freedom-trail-lite"] }]])
  test(`${who} knows where they go: the heart alone`, async ({ page }) => {
    await having(page, profile);
    await walk(page);
    const seen = await frames(page, keepsake, () => tap(heart(page)), 900);
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    expect(seen.filter(({ copy, note }) => copy || note)).toEqual([]);
  });

test("once your walk history is deleted, the heart alone still does", async ({ page }) => {
  await page.addInitScript(() => { // once: what the app writes after that stays
    if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", JSON.stringify({ favorites: ["freedom-trail-lite"], ranking: [], completions: [{ id: "c1", walkId: "freedom-trail-lite", title: "Freedom Trail Lite", completedAt: "2026-12-12T17:00:00.000Z", miles: 1, minutes: 30, stops: 2 }] }));
  });
  await list(page);
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect(page.locator(".settings-page .plan-notice")).toContainText("deleted");
  await walk(page);
  const seen = await frames(page, keepsake, () => tap(heart(page)), 900);
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  expect(seen.filter(({ copy, note }) => copy || note)).toEqual([]);
});

test("a walk suggested around your places can be the first: its line comes off the map as well", async ({ page }) => {
  await list(page);
  await plan(page, "Mock Museum (no photos)");
  await tap(suggestion(page));
  await expect(button(page, "Start walk")).toBeVisible();
  await still(page);
  await page.waitForTimeout(1200); // its walk has run out
  await slowly(page, .2);
  const seen = await frames(page, keepsake, () => tap(heart(page)), 3000);
  comesOff(seen);
  expect(seen.at(-1).words, "in the film: a busy computer comes too late to ask the page").toContain("It’s in Me, under Saved and next.");
});

/** Signed in, on a phone with nothing of theirs yet: what their account has kept, and when it answers. */
async function newPhone(page, kept, answers = Promise.resolve()) {
  const me = fakeUser("acct-1"), sb = await fakeSupabase(page, { account: me });
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  sb.db.profile_state.push({ user_id: "acct-1", data: kept });
  await page.route(PROFILE_URL, async route => { await answers; await route.fallback(); });
  await page.addInitScript(([key, session]) => { localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); }, [authKey, JSON.stringify(sessionFor(me))]);
  await walk(page);
}
const old = { id: "c1", walkId: "freedom-trail-lite", title: "Freedom Trail Lite", completedAt: "2026-12-12T17:00:00.000Z", miles: 1, minutes: 30, stops: 2 }; // to see that the account has answered
const answered = page => expect.poll(() => keptHere(page).then(({ completions }) => completions?.length ?? 0), { timeout: 15_000 }).toBe(1);

for (const [who, kept, notes] of [["with nothing saved yet the note is for you, too", {}, 1], ["on a second phone the heart is enough", { favorites: ["freedom-trail-lite"] }, 0]])
  test(`signed in: ${who}`, async ({ page }) => {
    await newPhone(page, { completions: [old], ...kept });
    await answered(page);
    const seen = await frames(page, keepsake, () => tap(heart(page)), 900);
    await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
    expect(steps(seen.map(({ note }) => note ? 1 : 0)).at(-1)).toBe(notes);
  });

test("signed in, before your account has answered: nobody knows whether it's your first, so nothing is made of it", async ({ page }) => {
  let answer;
  await newPhone(page, { completions: [old] }, new Promise(done => { answer = done; }));
  const seen = await frames(page, keepsake, async () => { await tap(heart(page)); await page.waitForTimeout(400); answer(); await answered(page); }, 900);
  expect(seen.filter(({ copy, note }) => copy || note)).toEqual([]);
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
});

test("a walk you've taken isn't under Saved and next, and the note doesn't say so", async ({ page }) => {
  await having(page, { completions: [{ id: "c1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", completedAt: "2026-12-12T17:00:00.000Z", miles: 2.2, minutes: 90, stops: 4 }] });
  await walk(page);
  await tap(heart(page));
  await expect(note(page)).toHaveText("Saved to your favorites.");
});

test("with the page pulled up over the map nothing flies out from behind it: the note brings its drawing", async ({ page }) => {
  await walk(page);
  await tap(page.locator(".sheet-handle"));
  await still(page);
  await slowly(page, .2);
  const seen = await frames(page, keepsake, () => tap(heart(page)), 1800);
  expect(seen.filter(({ copy }) => copy)).toEqual([]);
  expect(seen.filter(({ note, art }) => note && !art)).toEqual([]);
  expect(seen.at(-1).note.solid).toBe(1);
});

test("setting off with the note still up: it goes, and stays gone when you're back on the walk's page", async ({ page }) => {
  await walk(page);
  await tap(heart(page));
  await expect(note(page)).toBeVisible();
  await tap(button(page, "Start walk"));
  await expect(button(page, "I’m here")).toBeVisible();
  await expect(page.locator(".keepsake, .keepsake-flight")).toHaveCount(0, { timeout: 1000 });
  const seen = await frames(page, keepsake, async () => {
    await still(page);
    await tap(button(page, "End"));
    await still(page);
    await tap(button(page, "End walk"));
    await expect(button(page, "Resume walk")).toBeVisible();
  }, 1500);
  expect(seen.filter(({ copy, note }) => copy || note)).toEqual([]);
});

test("back on the list, or on another walk, there's nothing left of it", async ({ page }) => {
  const opens = async nth => {
    await bring(page.locator(".route-card").nth(nth));
    await tap(page.locator(".route-card").nth(nth));
    await expect(page.locator(".plan-primary")).toBeVisible();
    await still(page);
  };
  await list(page);
  await opens(1);
  await tap(heart(page));
  await expect(note(page)).toBeVisible();
  await tap(button(page, "All walks"));
  await expect(page.locator(".route-card").first()).toBeVisible();
  await still(page);
  await opens(2);
  await expect(page.locator(".keepsake, .keepsake-flight")).toHaveCount(0);
});

test.describe("with Less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("nothing travels: the note fades in, drawing and all", async ({ page }) => {
    await walk(page);
    await slowly(page, .2);
    const seen = await frames(page, keepsake, () => tap(heart(page)), 1800), up = seen.map(({ note }) => note).filter(Boolean);
    expect(seen.filter(({ copy }) => copy)).toEqual([]);
    expect(steps(up.map(({ box }) => String(box)))).toHaveLength(1);
    oneWay(up.map(({ solid }) => solid), .01);
    expect(up.filter(({ solid }) => solid > 0 && solid < 1).length).toBeGreaterThan(3);
    expect(up.at(-1).solid).toBe(1);
  });
});

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  test("the line comes over from the map beside the panel, whole, to the panel's foot", async ({ page }) => {
    await walk(page);
    await slowly(page, .2);
    const flying = comesOff(await frames(page, keepsake, () => heart(page).click(), 3000));
    const panel = await page.locator(".bottom-sheet").boundingBox(), edge = panel.x + panel.width;
    expect(flying[0].box[0]).toBeGreaterThan(edge);
    expect(flying.some(({ box }) => box[0] < edge && box[2] > edge)).toBe(true); // half over its edge, which would cut off what's inside it
    await expect(page.locator(".bottom-sheet .keepsake-flight")).toHaveCount(0);
  });
});

for (const theme of ["light", "dark"]) test(`our own map shows a saved walk in rose, as Google's does (${theme})`, async ({ page }) => {
  await page.addInitScript(theme => localStorage.setItem("routable.theme.v1", theme), theme);
  await walk(page);
  const { line, favorite } = ROUTE_THEMES[theme];
  const colors = `() => document.querySelector(".route-hit").previousElementSibling.getAttribute("stroke") + " " + [...new Set([...[...document.querySelectorAll(".pin-face")].map(pin => getComputedStyle(pin).borderTopColor), getComputedStyle(document.querySelector(".map-key span")).backgroundColor])]`; // its line, its pins' rings, and the line in the map's key
  const rgb = hex => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`, before = await page.evaluate(mapAt);
  const seen = steps(await frames(page, colors, () => tap(heart(page)), 700));
  expect(seen).toEqual([`${line} ${rgb(line)}`, `${favorite} ${rgb(favorite)}`]); // at once: between blue and rose lies purple
  expect(await page.evaluate(mapAt)).toBe(before);
});

for (const [what, kept] of [["favorite", { favorites: ["esplanade-sunset-loop"] }], ["walked", { completions: [{ id: "c1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", completedAt: "2026-12-12T17:00:00.000Z", miles: 2.2, minutes: 90, stops: 4 }] }]])
  test(`among all the walks its stops have its line's color, too: ${what}`, async ({ page }) => {
    await peopleFinished(page);
    await having(page, kept);
    await list(page);
    await expect(page.locator(".map-panel .pin img").first()).toBeAttached();
    const colors = await pinColors(page), { [what]: its, line } = ROUTE_THEMES.light;
    expect([colors.includes(its), colors.includes(line)]).toEqual([true, false]); // no blue halo round it: with rose that's purple
  });

test("on our own map, too, a walk you've walked is green, saved or not, and walked again it turns green anew", async ({ page }) => {
  await having(page, { favorites: ["esplanade-sunset-loop"], completions: [{ id: "c1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", completedAt: "2026-12-12T17:00:00.000Z", miles: 2.2, minutes: 90, stops: 4 }] });
  await walk(page);
  const line = page.locator(".route-layer polyline:has(+ .route-hit)"), { walked, favorite } = ROUTE_THEMES.light;
  await expect(line).toHaveAttribute("stroke", walked);
  await tap(button(page, "Start walk"));
  await expect(button(page, "I’m here")).toBeVisible();
  await expect(line).toHaveAttribute("stroke", favorite);
});
