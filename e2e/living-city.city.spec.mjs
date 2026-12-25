// Your Boston as lights: in Me, over the whole screen, and at the end of a replay (NEXT_PUBLIC_LIVING_CITY). The places and the walks are made
// up (e2e/places-town.mjs). What gets a light and what's said is tested in lib/visits.test.mjs and lib/living-city.test.mjs; here it's what a
// person sees, and what happens when something doesn't come.
import AxeBuilder from "@axe-core/playwright";
import { ourId } from "../lib/open-places.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { button, finger, frames, steps, tab, tap } from "./frames.mjs";
import { serveTown, town } from "./places-town.mjs";
import { expect, keptHere, PAGE_NOW, test } from "./test.mjs";

test.describe.configure({ mode: "parallel" });
test.use({ viewport: { width: 390, height: 844 } });

const YOUR_MAP = "routable.yourMap.v1";
const OUTSIDE = [[950, "Painted Door Books", 42.3731, -71.1171, "bookshop", "Cambridge", "confirmed", 0], [951, "Starling Hall", 42.3966, -71.1230, "cinema", "Somerville", "confirmed", 0], [952, "Kelp Shack", 42.4235, -70.9839, "quick", "Revere", "confirmed", 0]];
const city = { ...town(), places: [...town().places, ...OUTSIDE] }, listed = new Map(city.places.map(([n, name, lat, lng]) => [name, { name, note: "", point: [lat, lng], placeId: ourId(n) }]));
const at = name => listed.get(name) ?? { name, note: "", point: [42.3478, -71.0867], placeId: `google-${name}` }; // Google's: a place our list doesn't have
const done = (id, title, day, places, more = {}) => ({ id, walkId: id, title, area: "", category: "Sights", status: "completed", completedAt: `${day}T22:30:00.000Z`, endedAt: `${day}T22:30:00.000Z`, miles: 1.2, minutes: 40,
  stops: places.length, walked: places.map(at), path: places.map(name => at(name).point), ...more });
const garden = done("w-garden", "Garden and Gallery", "2026-12-12", ["The Gardener's Pond", "Copperplate Gallery"]);
const downtown = done("w-downtown", "Kettle and Ledger", "2026-12-05", ["Brass Kettle Café", "Old Ledger Books"]);
const cannoli = done("w-cannoli", "Cannoli and a Square", "2026-11-20", ["Saint Ilario Cannoli Works", "Paul's Lantern Square"]);

/** A guest with these finished walks. Once: a reload finds what the app has kept since. */
async function kept(page, completions, unseen = {}, body = city, { customWalks = [], names } = {}) {
  await serveTown(page, body, names);
  await page.addInitScript(({ completions, customWalks, unseen, YOUR_MAP }) => {
    if (localStorage.getItem("routable-guest-mode")) return;
    localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify({ completions, customWalks, ranking: [] }));
    localStorage.setItem(YOUR_MAP, JSON.stringify({ unseen, spots: {} }));
  }, { completions, customWalks, unseen, YOUR_MAP });
  await page.goto("/");
  await expect(page.locator(".opening")).toBeHidden();
}
const me = page => page.locator(".profile-page"), map = page => me(page).locator(".your-map"), names = (page, where = ".your-map") => page.locator(`${where} .city-names span`);
const waiting = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "{}").unseen ?? {}, YOUR_MAP);
/** How many pixels are as warm as lamplight: none on a city nobody has walked. */
const warmth = (page, where = ".your-map") => page.evaluate(where => [...document.querySelectorAll(`${where} canvas`)].reduce((sum, canvas) => {
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < data.length; i += 4) if (data[i] > 190 && data[i] - data[i + 2] > 45) sum++;
  return sum;
}, 0), where);
async function openMe(page) {
  await tap(tab(page, "Me"));
  await expect(names(page).first()).toBeAttached();
}
const full = page => page.getByRole("dialog", { name: "Your Boston" }), sheet = page => page.locator(".city-sheet");
async function openFull(page) {
  await button(page, "Open your map").click();
  await expect(full(page)).toBeVisible();
  await expect.poll(() => names(page, ".city-view").count()).toBeGreaterThan(0);
}
/** Where the light of a place is on the screen: the brightest spot beside its name. */
const brightest = (page, name) => page.evaluate(name => {
  const label = [...document.querySelectorAll(".city-view .city-names span")].find(el => el.textContent === name).getBoundingClientRect(), canvas = [...document.querySelectorAll(".city-view .city-plates canvas")].at(-1), box = canvas.getBoundingClientRect(), k = canvas.width / box.width;
  const [x0, y0, w, h] = [label.left - 30, label.top - 30, label.width + 60, label.height + 60], { data } = canvas.getContext("2d").getImageData((x0 - box.left) * k, (y0 - box.top) * k, w * k, h * k), across = Math.floor(w * k);
  let best = 0, at = null;
  for (let i = 0; i < data.length; i += 4) { const lit = data[i] + data[i + 1] - data[i + 2] * .3; if (data[i] > 200 && lit > best) { best = lit; at = [x0 + (i / 4 % across) / k, y0 + Math.floor(i / 4 / across) / k]; } }
  return at;
}, name);
/** The same, once it's painted: on a busy computer that takes longer. */
const lightOf = async (page, name) => { let at = null; await expect.poll(async () => { at = await brightest(page, name); return at; }).not.toBeNull(); return at; };
/** How much lighter the cross that closes the map is than what's between its arms, as the screen shows it (0 to 255). */
const cross = async page => page.evaluate(async shot => {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob()), c = new OffscreenCanvas(image.width, image.height).getContext("2d"), k = image.width / 44;
  c.drawImage(image, 0, 0);
  const light = (dx, dy) => { const [r, g, b] = c.getImageData(image.width / 2 + dx * k, image.height / 2 + dy * k, 1, 1).data; return (r + g + b) / 3; };
  return light(0, 0) - Math.max(light(0, -7), light(7, 0), light(0, 7), light(-7, 0));
}, (await page.locator(".city-close").screenshot()).toString("base64"));
const axe = async (page, within) => (await new AxeBuilder({ page }).include(within).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`);

const replay = page => page.locator("dialog.replay"), painted = page => page.waitForFunction(() => document.querySelector(".replay-lights .city-names"));
/** Opens the latest walk's replay from Me. */
async function openReplay(page) {
  await tap(tab(page, "Me"));
  await button(page, "Replay your journey").first().click();
  await expect(replay(page)).toBeVisible();
}

test("nothing of it is asked for before Me opens, and nothing of it is asked of anybody else", async ({ page }) => {
  const asked = [];
  page.on("request", request => asked.push(request.url()));
  await kept(page, [garden, downtown]);
  await page.waitForTimeout(600);
  expect(asked.filter(url => /living-city|\/city\/|places\/boston/.test(url))).toEqual([]);
  await openMe(page);
  await expect.poll(() => asked.filter(url => /\/city\/|places\/boston/.test(url)).map(url => new URL(url).pathname)).toEqual(expect.arrayContaining(["/city/middle.json", "/places/boston.json"]));
});

test("Me has the city itself, a light and a name for each place you stopped at; the neighborhoods, the journeys and the rest are as they were", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openMe(page);
  await expect(names(page).filter({ hasText: "The Gardener's Pond" })).toBeVisible();
  for (const name of ["Copperplate Gallery", "Back Bay", "Downtown"]) await expect(names(page).getByText(name, { exact: true })).toBeVisible();
  await expect.poll(() => warmth(page)).toBeGreaterThan(60);
  await expect(map(page).locator("li"), "the drawn map's pictures").toHaveCount(0);
  await expect(me(page).locator(".hoods li")).toHaveCount(2);
  await expect(me(page).getByRole("heading", { name: "Journeys" })).toBeAttached();
  await expect(me(page).getByText("Two walks since December, through Downtown and Back Bay.")).toBeVisible();
});

test("before any walk it's just Boston: no light, a way to a first walk, and our list isn't even asked for", async ({ page }) => {
  const asked = [];
  page.on("request", request => { if (/places\/boston/.test(request.url())) asked.push(request.url()); });
  await kept(page, []);
  await openMe(page);
  await expect(me(page).getByText("The whole city is here. Each place you stop at gets a light.")).toBeVisible();
  await expect(button(page, "Find a walk")).toBeVisible();
  await page.waitForTimeout(400);
  expect(await warmth(page)).toBe(0);
  expect(asked).toEqual([]);
  await openFull(page);
  await button(page, "Find a walk").last().click();
  await expect(full(page)).toHaveCount(0);
  await expect(me(page)).toHaveCount(0);
});

test("the map opens out of the picture you touched, which stays where it stands; and goes back into it", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openMe(page);
  const box = where => { const canvas = [...document.querySelectorAll(`${where} canvas`)].at(-1)?.getBoundingClientRect(); return canvas && [canvas.left, canvas.top, canvas.width].map(Math.round); };
  await page.evaluate(box => { window.__box = (0, eval)(`(${box})`); }, String(box));
  const seen = (await frames(page, () => ({ was: window.__box(".your-map"), now: window.__box(".city-view"), window: document.querySelector(".city-view") && getComputedStyle(document.querySelector(".city-view")).clipPath }), () => button(page, "Open your map").click(), 900)).filter(({ now }) => now);
  expect(seen[0].now.map((value, i) => Math.abs(value - seen[0].was[i])).every(off => off <= 1), `${seen[0].now} on ${seen[0].was}`).toBe(true);
  expect(seen[0].window, "and nothing is seen round it yet").toMatch(/^inset\((?!0px)/);
  await expect(full(page)).toBeVisible();
  const [left, top, width] = await page.evaluate(() => window.__box(".city-view"));
  expect(left <= 0 && top <= 0 && left + width >= 390, "in the end the city fills the screen").toBe(true);
  await button(page, "Close your map").click();
  await expect(full(page)).toHaveCount(0);
  await expect(button(page, "Open your map")).toBeFocused();
});

test("Back and Escape take one step at a time: a place, the list, the map, and then you're in Me", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openMe(page);
  await openFull(page);
  await page.keyboard.press("Tab");
  await expect(page.locator(".city-view .city-map"), "from the title the next thing is the map").toBeFocused();
  await button(page, "Places").click();
  await expect(sheet(page).getByRole("heading", { name: "Places" })).toBeFocused();
  const row = sheet(page).getByRole("button", { name: /^Brass Kettle Café/ });
  await expect(row).toContainText(`Dec 5${PAGE_NOW.getFullYear() > 2026 ? ", 2026" : ""}, in the evening`);
  await row.click();
  await expect(sheet(page).getByRole("heading", { name: "Brass Kettle Café" })).toBeFocused();
  await expect(sheet(page)).toContainText("Downtown. Once.");
  await expect(sheet(page)).toContainText("Saturday evening, December 5");
  await page.goBack();
  await expect(row).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button(page, "Places")).toBeFocused();
  await expect(full(page)).toBeVisible();
  await page.goBack();
  await expect(full(page)).toHaveCount(0);
  await expect(me(page)).toBeVisible();
  await expect(button(page, "Open your map")).toBeFocused();
});

test("a time you were there opens that walk's own page", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openMe(page);
  await openFull(page);
  await button(page, "Places").click();
  await sheet(page).getByRole("button", { name: /^Copperplate Gallery/ }).click();
  await sheet(page).getByRole("button", { name: /Garden and Gallery/ }).click();
  await expect(full(page)).toHaveCount(0);
  await expect(page.locator(".past-walk, .plan-detail").getByRole("heading", { name: "Garden and Gallery" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => history.state.layers), "nothing of the map is left for Back to close").toBe(1);
});

test("a finger moves the map to the pixel and can catch it; buttons, a wheel and keys do the same, and zero goes back to where it opened", async ({ page }) => {
  await kept(page, [downtown]);
  await openMe(page);
  await openFull(page);
  const spot = name => page.evaluate(name => { const { x, y } = [...document.querySelectorAll(".city-view .city-names span")].find(el => el.textContent === name).getBoundingClientRect(); return [x, y]; }, name);
  const mark = "Brass Kettle Café", settled = async (name = mark) => { let last; await expect.poll(async () => { const now = String(await spot(name)), same = now === last; last = now; return same; }, { intervals: [200] }).toBe(true); return spot(name); };
  const opened = await settled(), touch = await finger(page);
  await touch.down(200, 300); await touch.move(210, 310); await touch.move(240, 350);
  const held = await spot(mark);
  expect([held[0] - opened[0], held[1] - opened[1]].map(Math.round)).toEqual([40, 50]);
  await touch.up();
  await button(page, "Back to where it opened").click();
  expect((await settled()).map(Math.round)).toEqual(opened.map(Math.round));
  const apart = async () => { const [a, b] = [await settled("Brass Kettle Café"), await settled("Old Ledger Books")]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, before = await apart();
  await button(page, "Zoom out").click();
  expect(await apart()).toBeLessThan(before * .8);
  await page.locator(".city-view .city-map").focus();
  await page.keyboard.press("0");
  await expect.poll(async () => (await spot(mark)).map(Math.round)).toEqual(opened.map(Math.round));
  await page.keyboard.press("ArrowDown");
  await expect.poll(async () => Math.round((await spot(mark))[1] - opened[1]), "the map goes up as you look further down").toBe(-70);
  await settled("Old Ledger Books");
  const grown = await page.evaluate(() => { // sent by script: an emulated phone has no wheel of its own
    const apart = () => { const [a, b] = ["Brass Kettle Café", "Old Ledger Books"].map(name => [...document.querySelectorAll(".city-view .city-names span")].find(el => el.textContent === name).getBoundingClientRect()); return Math.hypot(a.x - b.x, a.y - b.y); }, before = apart();
    document.querySelector(".city-view .city-map").dispatchEvent(new WheelEvent("wheel", { deltaY: -120, clientX: 195, clientY: 400, bubbles: true, cancelable: true }));
    return apart() / before;
  });
  expect(grown).toBeGreaterThan(1.2);
});

test("tapping a light says which place it is", async ({ page }) => {
  await kept(page, [garden]);
  await openMe(page);
  await openFull(page);
  await page.waitForTimeout(900);
  await page.touchscreen.tap(...await lightOf(page, "The Gardener's Pond"));
  await expect(sheet(page).getByRole("heading", { name: "The Gardener's Pond" })).toBeVisible();
  await expect(sheet(page).getByText("Back Bay. Once.")).toBeVisible();
});

test("a neighborhood's name on the map opens its page: its portrait, since when, and its places; from a place there, Back finds it again", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openMe(page);
  await openFull(page);
  await page.waitForTimeout(900);
  const touch = async name => { const { x, y, width, height } = await names(page, ".city-view").getByText(name, { exact: true }).boundingBox(); await page.touchscreen.tap(x + width / 2, y + height / 2); };
  await touch("Back Bay");
  await expect(sheet(page).getByRole("heading", { name: "Back Bay" })).toBeFocused();
  await expect(sheet(page).locator(".city-page:visible")).toContainText(`Since December 12${PAGE_NOW.getFullYear() > 2026 ? ", 2026" : ""}.`);
  await expect(sheet(page).locator(".city-art svg")).toBeVisible();
  await sheet(page).getByRole("button", { name: /^Copperplate Gallery/ }).click();
  await expect(sheet(page).getByRole("heading", { name: "Copperplate Gallery" })).toBeFocused();
  await button(page, "Back to Back Bay").click();
  await expect(sheet(page).locator(".city-page:visible").getByRole("button", { name: /^Copperplate Gallery/ }), "on the place you come from").toBeFocused();
  await expect(sheet(page).locator(".city-page:visible").getByRole("button", { name: /^Copperplate Gallery/ })).toBeInViewport();
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(full(page)).toBeVisible();
  await button(page, "Places").click();
  await button(page, "Show on the map: Downtown").click();
  await expect(sheet(page).getByRole("heading", { name: "Downtown" }), "the list has the same pages").toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sheet(page).getByRole("heading", { name: "Places" })).toBeVisible();
});

test("among many lights a name still opens what it says, not the light beside it", async ({ page }) => {
  const many = city.places.filter(([, , , , , area]) => ["North End", "Downtown", "South End", "Fenway", "Back Bay", "Beacon Hill"].includes(area)).map(([, name]) => name);
  await kept(page, [done("w-many", "All Over", "2026-12-12", many)]);
  await openMe(page);
  await openFull(page);
  await page.waitForTimeout(900);
  const areas = await page.evaluate(() => [...document.querySelectorAll(".city-view .city-names .is-area")].map(el => el.textContent)), been = areas.filter(name => city.places.some(([, , , , , area]) => area === name && many.length));
  expect(been.length).toBeGreaterThan(2);
  for (const name of been) {
    const label = names(page, ".city-view").getByText(name, { exact: true });
    await expect(label).toBeVisible();
    const { x, y, width, height } = await label.boundingBox();
    await page.touchscreen.tap(x + width / 2, y + height / 2);
    await expect(sheet(page).locator(".city-page:visible h3")).toHaveText(new RegExp(`^(The )?${name}$`));
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    await button(page, "Back to where it opened").click();
    await page.waitForTimeout(700);
  }
});

test("a place has the photographs taken there, on a walk that stopped there; they open, and Back is on its page again", async ({ page }) => {
  const picture = color => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50"><rect width="40" height="50" fill="${color}"/></svg>`)}`, pond = at("The Gardener's Pond").point, shot = (color, more) => ({ photo: picture(color), at: "2026-12-12T22:00:00.000Z", point: null, from: null, to: null, run: garden.id, prompt: null, ...more });
  await page.addInitScript(album => localStorage.setItem("routable.walkPhotos.v1", JSON.stringify(album)), { "w-garden": { title: "Garden and Gallery", shots: [shot("red", { point: [pond[0] + .0002, pond[1]] }), shot("green", { to: "The Gardener's Pond" }), shot("blue", { to: "Copperplate Gallery" }), shot("gold", { point: pond, run: "another-time" })] } });
  await kept(page, [garden, downtown]);
  await openMe(page);
  await openFull(page);
  await button(page, "Places").click();
  await sheet(page).getByRole("button", { name: /^The Gardener's Pond/ }).click();
  const photos = sheet(page).locator(".city-page:visible .photo-open");
  await expect(photos).toHaveCount(2);
  await photos.first().click();
  await expect(page.locator("dialog.photo-viewer")).toBeVisible();
  await page.goBack();
  await expect(page.locator("dialog.photo-viewer")).toHaveCount(0);
  await expect(sheet(page).getByRole("heading", { name: "The Gardener's Pond" })).toBeVisible();
});

test("a long list is folded into its neighborhoods; from a place picked on the map meanwhile, Back finds the list again", async ({ page }) => {
  const many = city.places.filter(([, , , , , area]) => ["North End", "Downtown", "South End", "Fenway"].includes(area)).slice(0, 16).map(([, name]) => name);
  await kept(page, [done("w-many", "All Over", "2026-12-12", many)]);
  await openMe(page);
  await openFull(page);
  await button(page, "Places").click();
  await expect(sheet(page).getByRole("button", { name: /^Saint Ilario Cannoli Works/ })).toBeHidden();
  await sheet(page).locator("summary").first().click(); // the first is open: folded too
  await sheet(page).locator("summary").filter({ hasText: "North End" }).click();
  await sheet(page).getByRole("button", { name: /^Saint Ilario Cannoli Works/ }).click();
  await expect(sheet(page).getByRole("heading", { name: "Saint Ilario Cannoli Works" })).toBeFocused();
  await page.waitForTimeout(700);
  await page.evaluate(() => { for (let i = 0; i < 3; i++) document.querySelector(".city-view .city-map").dispatchEvent(new WheelEvent("wheel", { deltaY: 120, clientX: 195, clientY: 250, bubbles: true, cancelable: true })); }); // further out, until the next place is in sight
  const next = names(page, ".city-view").and(page.locator(".is-place")).filter({ hasNotText: "Saint Ilario" }).filter({ hasNotText: "Lantern Square" }).filter({ hasNotText: "Pignoli" }).filter({ hasNotText: "Trattoria" }).first(); // a place that isn't in the North End
  await expect(next).toBeVisible();
  const whose = await next.textContent();
  await expect.poll(() => lightOf(page, whose), "painted there").not.toBeNull();
  await page.touchscreen.tap(...await lightOf(page, whose));
  await expect(sheet(page).locator(".city-page:visible h3"), "the place whose light it is").not.toHaveText(/Saint Ilario|Places/);
  await page.keyboard.press("Escape");
  await expect(sheet(page).getByRole("heading", { name: "Places" }), "its neighborhood is folded, so its row can't have the focus").toBeFocused();
});

test("a long list has its first neighborhood open and the others folded, and last, folded too, what isn't on the map; it counts in figures", async ({ page }) => {
  const many = city.places.filter(([, , , , , area]) => ["North End", "Downtown", "South End", "Fenway"].includes(area)).slice(0, 16).map(([, name]) => name);
  await kept(page, [done("w-many", "All Over", "2026-12-12", [...many, "Newbury Lane", "Aunt Rosa’s Kitchen"])]);
  await openMe(page);
  await openFull(page);
  await button(page, "Places").click();
  const groups = await sheet(page).locator("details").evaluateAll(all => all.map(el => [el.querySelector("strong").textContent, el.open, el.querySelector("summary span").textContent]));
  expect(groups.map(([, open]) => open)).toEqual(groups.map((_, i) => !i));
  expect(groups.at(-1)).toEqual(["Not on the map", false, "2 places"]);
  for (const [, , said] of groups) expect(said).toMatch(/^\d+ places?$/);
});

test("a finger that rests before it lifts leaves the map where it is", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openMe(page);
  await openFull(page);
  await page.waitForTimeout(900);
  const touch = await finger(page), at = () => page.evaluate(() => (window.__plate ??= [...document.querySelectorAll(".city-view .city-plates canvas")].at(-1)).style.transform); // the picture that's under the finger
  await touch.down(300, 300);
  for (let x = 285; x >= 200; x -= 17) await touch.move(x, 300);
  await page.waitForTimeout(400);
  const held = await at();
  await touch.up();
  await page.waitForTimeout(80);
  expect(await at()).toBe(held);
});

test("while the city itself is late, its place says so; and a walk whose hour nobody asked for isn't given an afternoon's light", async ({ page }) => {
  await page.route("**/city/middle.json", async route => { await new Promise(then => setTimeout(then, 3500)); await route.continue(); });
  await kept(page, [done("w-hand", "By Hand", "2026-10-03", ["Griddle Corner Diner"], { category: "Logged excursion" })]);
  await tap(tab(page, "Me"));
  const said = () => map(page).evaluate(el => { const { content, opacity } = getComputedStyle(el, "::after"); return [content, opacity]; });
  expect((await said())[1], "nobody is told at once").toBe("0");
  await expect.poll(said).toEqual(['"Your map is on its way."', "1"]);
  await expect(names(page).filter({ hasText: "Griddle Corner Diner" })).toBeVisible();
  await page.waitForTimeout(700);
  expect(await warmth(page)).toBe(0);
});

test("a place we have no spot of our own for has no light, never a guess: it's in the list by name, and the map doesn't dwell on it", async ({ page }) => {
  await kept(page, [done("w-mixed", "Pond and Newbury", "2026-12-12", ["The Gardener's Pond", "Newbury Lane"])]);
  await openMe(page);
  await expect(names(page).filter({ hasText: "Newbury Lane" })).toHaveCount(0);
  await openFull(page);
  await expect(page.getByRole("button", { name: /not on the map/ })).toHaveCount(0);
  await button(page, "Places").click();
  await expect(sheet(page).getByRole("heading", { name: "Not on the map" })).toBeVisible();
  await expect(sheet(page).getByText("We don’t know where these are. Open one to put it on the map.")).toBeVisible();
  await sheet(page).getByRole("button", { name: /^Newbury Lane/ }).click();
  await expect(sheet(page)).toContainText("Once. It isn’t on the map yet: we don’t know where it is.");
  await expect(button(page, "Put it on the map")).toBeVisible();
});

/** A walk added by hand, as Log a past walk keeps it: its places are Google's, by ids our list doesn't have. */
const logged = (id, title, day, stops) => ({ completions: [{ id, walkId: `logged:${id}`, title, area: "Boston", category: "Logged excursion", completedAt: `${day}T17:00:00.000Z`, path: [], miles: 1, minutes: 60, stops: stops.length }],
  customWalks: [{ id: `logged:${id}`, title, area: "Boston", category: "Logged excursion", completedAt: `${day}T17:00:00.000Z`, durationMin: 60, path: [], stops: stops.map((name, i) => ({ id: `google:ChIJ${id}${i}`, placeId: `ChIJ${id}${i}`, name, address: "", note: "", point: [42.35, -71.05] })) }] });
const sunday = logged("sunday", "A Sunday", "2026-12-06", ["Copper Lamp Coffee Co", "Two Moons", "Viewpoint"]), AROUND = { "The Copper Lamp": [42.3531, -71.0714], "Two Moons Bar": [42.3489, -71.0812], "Lone Star": [42.3602, -71.0585] };
const place = page => page.locator(".city-page:not([hidden])").last(), putting = page => page.getByRole("group", { name: /^Put .+ on the map$/ });
/** Opens the list and a place in it, and begins to put it on the map. */
async function putOn(page, name) {
  await openMe(page); await openFull(page);
  await button(page, "Places").click();
  await sheet(page).getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await button(page, "Put it on the map").click();
  await expect(putting(page).getByRole("heading", { name: `Put ${name} on the map` })).toBeFocused();
  await expect(putting(page).getByRole("status")).not.toBeEmpty();
}

test("places added by hand find their light by their names where the walk bears them out; one the open data doesn't know waits for you", async ({ page }) => {
  await kept(page, sunday.completions, {}, city, { customWalks: sunday.customWalks, names: AROUND });
  await openMe(page);
  await expect(names(page).filter({ hasText: "Copper Lamp Coffee Co" })).toBeVisible(); await expect(names(page).filter({ hasText: "Two Moons" })).toBeVisible();
  await openFull(page);
  await button(page, "Places").click();
  await expect(sheet(page).locator(".city-area", { hasText: "Not on the map" }).getByRole("button", { name: /^\w/ })).toHaveText([/^Viewpoint/]);
  await sheet(page).getByRole("button", { name: /^Two Moons/ }).click();
  await expect(place(page)).toContainText("Back Bay. Once. We found it by its name, so it could be another place.");
  await expect(button(page, "Move it")).toBeVisible();
});

test("a place that's known and lies past the map's edge says so, and isn't asked for", async ({ page }) => {
  const shore = logged("shore", "The North Shore", "2026-12-06", ["Heron Rock", "Tern Cliffs"]);
  await kept(page, shore.completions, {}, city, { customWalks: shore.customWalks, names: { "Heron Rock": [42.4302, -70.9302], "Tern Cliffs": [42.4281, -70.9288] } });
  await openMe(page); await openFull(page);
  await button(page, "Two places not on the map").click();
  await sheet(page).getByRole("button", { name: /^Heron Rock/ }).click();
  await expect(place(page)).toContainText("Once. It’s further out than this map goes.");
  await expect(button(page, "Put it on the map")).toHaveCount(0);
});

test("a place nobody knows goes on the map where you say: the map moves under the mark, the line says where that is, and its light is on, also after a reload", async ({ page }) => {
  await kept(page, sunday.completions, {}, city, { customWalks: sunday.customWalks, names: AROUND });
  await putOn(page, "Viewpoint");
  await expect(putting(page)).toContainText("Move the map until the mark stands where it was.");
  await expect(sheet(page)).toHaveAttribute("inert", ""); await expect(page.locator(".city-mark")).toHaveCount(1);
  const mark = () => page.locator(".city-mark").evaluate(el => { const { left, top } = el.getBoundingClientRect(); return [Math.round(left), Math.round(top)]; }), before = await mark(), first = await putting(page).getByRole("status").innerText();
  expect(before[0]).toBe(195); // the middle, and clear of the title and of what's asked
  expect(before[1]).toBeGreaterThan(120); expect(before[1]).toBeLessThan(await putting(page).evaluate(el => el.getBoundingClientRect().top) - 60);
  const touch = await finger(page);
  await touch.down(200, 260); for (let i = 1; i < 8; i++) await touch.move(200 - i * 20, 260 + i * 14); await page.waitForTimeout(120); await touch.up(); // it comes to rest before it's let go
  await expect.poll(() => putting(page).getByRole("status").innerText()).not.toBe(first);
  expect(await mark()).toEqual(before);
  await button(page, "Put it here").click();
  await expect(place(page)).toContainText(/Once\. You put it there\./); await expect(place(page).getByRole("heading", { name: "Viewpoint" })).toBeFocused();
  await expect(page.locator(".city-mark")).toHaveCount(0);
  const spot = () => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).customWalks[0].stops.map(stop => stop.spot ?? null));
  await expect.poll(spot).toEqual([null, null, [expect.any(Number), expect.any(Number), expect.any(Number)]]);
  await page.reload();
  await openMe(page); await openFull(page);
  await button(page, "Places").click();
  await expect(sheet(page).getByRole("heading", { name: "Not on the map" })).toHaveCount(0);
});

test("one name alone is only a guess: the mark stands on it, and it's yours to say; with keys, too. Cancel and Back leave everything as it was", async ({ page }) => {
  const alone = logged("alone", "One Stop", "2026-12-06", ["Lone Star Restaurant", "Viewpoint"]);
  await kept(page, alone.completions, {}, city, { customWalks: alone.customWalks, names: AROUND });
  await putOn(page, "Lone Star Restaurant");
  await expect(putting(page)).toContainText("We think it was here. If not, move the map until the mark stands where it was.");
  await expect(putting(page).getByRole("status")).toContainText(/in Downtown/i);
  await button(page, "Cancel").click();
  await expect(place(page)).toContainText("It isn’t on the map yet"); await expect(button(page, "Put it on the map")).toBeVisible();
  await button(page, "Put it on the map").click(); await expect(putting(page)).toBeVisible();
  await page.goBack();
  await expect(putting(page)).toHaveCount(0); await expect(place(page)).toContainText("It isn’t on the map yet");
  await button(page, "Put it on the map").click();
  const said = putting(page).getByRole("status"); await expect(said).toContainText(/in Downtown/i);
  await page.locator(".city-view .city-map").focus();
  for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowUp");
  await expect(said).toContainText(/in the North End/i);
  await page.keyboard.press("Enter");
  await expect(place(page)).toContainText("The North End. Once. You put it there.");
  await button(page, "Move it").click(); await expect(putting(page)).toContainText("Move the map until the mark stands where it was.");
});

test("the only place of the only walk, and nobody knows it: the line says at once what the mark stands over", async ({ page }) => {
  const only = logged("only", "One Place", "2026-12-06", ["Viewpoint"]);
  await kept(page, only.completions, {}, city, { customWalks: only.customWalks, names: AROUND });
  await openMe(page); await openFull(page); await page.waitForTimeout(1200); // all of it has come to rest
  await button(page, "One place not on the map").click();
  await sheet(page).getByRole("button", { name: /^Viewpoint/ }).click();
  await button(page, "Put it on the map").click();
  await expect(putting(page).getByRole("status")).toContainText(/\w/);
});

test("a place found by its name can be moved, too: it stays one place, on the page you moved it from, and its light goes along", async ({ page }) => {
  const [one, two] = ["one", "two"].map((id, i) => logged(id, `Pond ${id}`, `2026-12-0${i + 5}`, ["The Gardener's Pond", "Copperplate Gallery"])); // both are on our own list, and each walk has other ids for them
  await kept(page, [...two.completions, ...one.completions], {}, city, { customWalks: [...one.customWalks, ...two.customWalks] });
  await openMe(page); await openFull(page);
  await button(page, "Places").click();
  await sheet(page).getByRole("button", { name: /^Copperplate Gallery/ }).click();
  await expect(place(page)).toContainText("Twice. We found it by its name, so it could be another place.");
  await button(page, "Move it").click();
  const said = putting(page).getByRole("status"); await expect(said).toContainText("Copperplate Gallery");
  await page.locator(".city-view .city-map").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowUp");
  await expect(said).not.toContainText("Copperplate Gallery");
  await button(page, "Put it here").click();
  await expect(place(page).getByRole("heading", { name: "Copperplate Gallery" })).toBeFocused();
  await expect(place(page)).toContainText(/Twice\. You put it there\./); await expect(button(page, "Move it")).toBeVisible();
  await page.goBack();
  await expect(sheet(page).getByRole("button", { name: /^Copperplate Gallery/ })).toHaveCount(1);
  await page.reload();
  await openMe(page); await openFull(page);
  await button(page, "Places").click();
  await sheet(page).getByRole("button", { name: /^Copperplate Gallery/ }).click();
  await expect(place(page)).toContainText(/Twice\. You put it there\./);
});

test("the map stops where the mark would leave it, so nothing can be put past its edge; and a spot that lies out there all the same can be put right", async ({ page }) => {
  const [walk] = sunday.customWalks, out = { ...walk, stops: walk.stops.map(stop => stop.name === "Viewpoint" ? { ...stop, spot: [48.85, 2.35, 5] } : stop) }; // from a damaged record
  await kept(page, sunday.completions, {}, city, { customWalks: [out], names: AROUND });
  await openMe(page); await openFull(page);
  await button(page, "Places").click();
  await sheet(page).getByRole("button", { name: /^Viewpoint/ }).click();
  await expect(place(page)).toContainText("It’s further out than this map goes.");
  await button(page, "Put it on the map").click();
  for (let i = 0; i < 5; i++) { await button(page, "Zoom out").click(); await page.waitForTimeout(350); }
  await page.locator(".city-view .city-map").focus();
  for (const key of ["ArrowUp", "ArrowRight"]) for (let i = 0; i < 45; i++) await page.keyboard.press(key);
  await button(page, "Put it here").click();
  await expect(place(page)).toContainText("You put it there."); await expect(button(page, "Move it")).toBeVisible();
  const [lat, lng] = await page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).customWalks[0].stops[2].spot);
  expect(lat).toBeCloseTo(42.4314, 3); expect(lng).toBeCloseTo(-70.969, 2); // the corner of the drawing (EDGE)
});

test("its last walk is deleted on another device while you put a place on the map: you're back at the list, and the map is still there", async ({ page }) => {
  await serveTown(page, city, AROUND);
  const pat = fakeUser("acct-1"), sb = await fakeSupabase(page, { account: pat });
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  sb.db.profile_state.push({ user_id: "acct-1", data: { completions: [garden, ...sunday.completions], customWalks: sunday.customWalks, ranking: [], removed: [] } });
  await page.addInitScript(([key, session]) => { localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); }, [authKey, JSON.stringify(sessionFor(pat))]);
  await page.goto("/");
  await expect.poll(() => keptHere(page).then(({ completions = [] }) => completions.length)).toBe(2);
  sb.db.profile_state[0].data = { completions: [garden], customWalks: [], ranking: [], removed: ["sunday", "logged:sunday"] };
  let answer; const late = new Promise(then => { answer = then; });
  await page.route("**/rest/v1/profile_state*", async route => { await late; await route.fallback(); });
  await page.reload();
  await putOn(page, "Viewpoint");
  answer();
  await expect(putting(page)).toHaveCount(0);
  await expect(sheet(page).getByRole("heading", { name: "Places" })).toBeVisible();
  await expect(sheet(page).getByRole("button", { name: /^The Gardener's Pond/ })).toBeVisible(); await expect(sheet(page).getByRole("button", { name: /^Viewpoint/ })).toHaveCount(0);
  await expect(page.locator(".city-mark")).toHaveCount(0);
});

for (const [what, options] of [["on a small phone with large text", { viewport: { width: 320, height: 568 }, large: true }], ["on a wide screen, beside the list", { viewport: { width: 1280, height: 800 } }], ["on a phone on its side", { viewport: { width: 844, height: 390 } }], ["on its side with large text", { viewport: { width: 844, height: 390 }, large: true }]]) test(`putting a place on the map can be done by everyone: ${what}`, async ({ page }) => {
  await page.setViewportSize(options.viewport);
  await kept(page, sunday.completions, {}, city, { customWalks: sunday.customWalks, names: AROUND });
  await openMe(page); await openFull(page);
  if (options.large) await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  if (options.viewport.width < 760) await button(page, "Places").click(); else await expect(sheet(page).getByRole("heading", { name: "Places" })).toBeVisible();
  await sheet(page).getByRole("button", { name: /^Viewpoint/ }).click();
  await button(page, "Put it on the map").click();
  await expect(putting(page).getByRole("status")).not.toBeEmpty();
  expect(await axe(page, ".city-view")).toEqual([]);
  const box = await putting(page).evaluate(el => { const { top, bottom, left, right } = el.getBoundingClientRect(); return { top, inside: bottom <= innerHeight && left >= 0 && right <= innerWidth, wide: el.scrollWidth - el.clientWidth }; });
  expect(box.inside).toBe(true); expect(box.wide).toBeLessThanOrEqual(0);
  const rect = one => page.locator(one).evaluate(el => { const { top, bottom, left, right } = el.getBoundingClientRect(); return { top, bottom, left, right }; }), [cross, tools, line, bar] = await Promise.all([".city-close", ".city-tools", ".city-under", ".city-put .plan-primary"].map(rect));
  expect(tools.top >= cross.bottom || tools.right <= cross.left, "the buttons keep off the cross").toBe(true);
  const mark = await page.locator(".city-mark").evaluate(el => el.getBoundingClientRect().top); expect(mark).toBeGreaterThan(30); expect(mark, "the whole mark is seen").toBeLessThan(box.top - 20);
  expect(line.top, "and where it stands can be read").toBeGreaterThan(box.top); expect(line.bottom).toBeLessThanOrEqual(bar.top);
  await button(page, "Put it here").click();
  await expect(place(page)).toContainText("You put it there.");
});

test("when no place has a spot, the picture says so and the names are one tap away", async ({ page }) => {
  await kept(page, [done("w-names", "Somewhere Else", "2026-12-12", ["Newbury Lane", "Aunt Rosa’s Kitchen"])]);
  await openMe(page);
  await expect(map(page).getByRole("status")).toContainText("Your places aren’t on the map.");
  expect(await warmth(page)).toBe(0);
  await button(page, "See them").click();
  await expect(sheet(page).getByRole("button", { name: /^Aunt Rosa’s Kitchen/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page, "Two places not on the map").click();
  await expect(sheet(page).getByRole("heading", { name: "Places" })).toBeFocused();
});

for (const [name, title] of [["Painted Door Books", "Cambridge"], ["Kelp Shack", "Revere"]])
  test(`past the city line, in ${title}, a light stands among the town's own roofs`, async ({ page }) => {
    const asked = [];
    page.on("request", request => asked.push(new URL(request.url()).pathname));
    await kept(page, [done("w-out", "Out There", "2026-12-12", [name])]);
    await openMe(page);
    await expect(names(page).getByText(name, { exact: true })).toBeVisible();
    await expect.poll(() => warmth(page)).toBeGreaterThan(20);
    expect(asked.filter(path => /^\/city\/[0-9a-f]{10}\/houses\//.test(path)).length, "the state has whole houses, and no finer").toBeGreaterThan(0);
    expect(asked.filter(path => /^\/city\/[0-9a-f]{10}\/ground\//.test(path)).length, "and its streets and parks, by the square").toBeGreaterThan(0);
  });

test("without the roofs the city and its lights are there all the same; they're asked for again with the next picture", async ({ page }) => {
  let come = false; const asked = [];
  await page.route(/\/city\/[0-9a-f]{10}\//, route => { asked.push(route.request().url()); return come ? route.continue() : route.abort(); });
  await kept(page, [garden, downtown]);
  await openMe(page);
  await expect(names(page).filter({ hasText: "The Gardener's Pond" })).toBeVisible();
  await expect.poll(() => warmth(page)).toBeGreaterThan(20);
  await expect(map(page).getByRole("status"), "a house more or less isn't news").toHaveCount(0);
  const bare = await warmth(page), before = asked.length;
  come = true;
  await openFull(page);
  await button(page, "Zoom in").click();
  await expect.poll(() => asked.length).toBeGreaterThan(before);
  await expect.poll(() => warmth(page, ".city-view")).toBeGreaterThan(bare);
});

test("on a signal so slow that the roofs never come, the lights don't wait for them", async ({ page }) => {
  await page.route(/\/city\/[0-9a-f]{10}\//, () => {});
  await kept(page, [garden, downtown]);
  await openMe(page);
  await expect.poll(() => warmth(page), { timeout: 4000 }).toBeGreaterThan(20);
});

test("the screen changes its height, a phone is turned: the place you picked is still what you see", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openMe(page);
  await openFull(page);
  await button(page, "Places").click();
  await sheet(page).getByRole("button", { name: /^Brass Kettle Café/ }).click();
  await page.waitForTimeout(900);
  for (const size of [{ width: 390, height: 790 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) { await page.setViewportSize(size); await page.waitForTimeout(400); }
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(names(page, ".city-view").getByText("Brass Kettle Café", { exact: true }), "close by, not back at the whole city").toBeVisible();
  await expect(page.locator(".city-view .city-names .is-area")).toHaveCount(0);
});

test("walks from before stops were kept have no lights, and Me says why", async ({ page }) => {
  await kept(page, [{ ...garden, walked: undefined, stops: 2, completedAt: "2026-12-10T22:30:00.000Z", endedAt: undefined }]);
  await openMe(page);
  await expect(map(page).getByRole("status")).toHaveText("Your walks so far didn’t keep where you stopped, so they have no lights.");
  await openFull(page);
  await button(page, "Places").click();
  await expect(sheet(page).getByText("Your walks so far didn’t keep where you stopped. The next ones will be listed here.")).toBeVisible();
});

test("whose roofs and streets they are stands under Credits as well", async ({ page }) => {
  await kept(page, []);
  await tap(tab(page, "Settings"));
  await page.getByRole("button", { name: /^Credits/ }).click();
  await expect(page.getByRole("link", { name: /^MassGIS \(Bureau of Geographic Information\), Commonwealth of Massachusetts EOTSS$/ })).toHaveAttribute("href", /mass\.gov/);
  await expect(page.getByText("The shore, streets, parks and roofs of your Boston")).toBeAttached();
  await expect(page.getByText("The same past the city line")).toBeAttached();
  const licences = page.getByRole("link", { name: /^Overture Maps Foundation and Foursquare, changed by us/ });
  expect(await (await page.request.get(await licences.getAttribute("href"))).text(), "the licences of our list of places, whole, where the list is").toContain("END OF TERMS AND CONDITIONS");
});

test("where the city can't be drawn, Me has the map it had: no file, or no canvas", async ({ page, context }) => {
  for (const spoil of [page => page.route("**/city/middle.json", route => route.abort()), page => page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return kind === "2d" ? null : real.call(this, kind, ...more); }; })]) {
    const one = await context.newPage();
    await one.route(url => url.host && !url.host.startsWith("localhost"), route => route.abort());
    await spoil(one);
    await kept(one, [garden, downtown]);
    await tap(tab(one, "Me"));
    await expect(map(one).locator("li")).toHaveCount(2);
    await expect(map(one).getByRole("button", { name: "Back Bay" })).toBeVisible();
    await one.close();
  }
});

test("a browser that scrambles what's read from a canvas, against tracking, has the map like any other: nothing is read from it", async ({ page }) => {
  await page.addInitScript(() => { CanvasRenderingContext2D.prototype.getImageData = () => { throw new Error("read"); }; });
  await kept(page, [garden, downtown]);
  await openMe(page);
  await expect(names(page).filter({ hasText: "The Gardener's Pond" })).toBeVisible();
});

test("without our list the city is there and says what's missing; Try again brings the lights", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await page.route("**/places/boston.json", route => route.abort());
  await openMe(page);
  await expect(map(page).getByRole("status")).toContainText("Your lights can’t be shown right now.");
  expect(await warmth(page)).toBe(0);
  await openFull(page);
  await button(page, "Places").click();
  await expect(sheet(page).getByRole("button", { name: /^Brass Kettle Café/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.unroute("**/places/boston.json");
  await serveTown(page, city);
  await button(page, "Try again").click();
  await expect(names(page).filter({ hasText: "Brass Kettle Café" })).toBeVisible();
  await expect(map(page).getByRole("status")).toHaveCount(0);
  await expect.poll(() => warmth(page)).toBeGreaterThan(60);
});

// ---------- the end of a replay ----------

test("the replay ends with your map: the stops become lights, one line says what came, and every control works from its first frame", async ({ page }) => {
  await kept(page, [garden, downtown, cannoli], { "Back Bay": garden.id });
  await openReplay(page);
  await painted(page);
  const seen = await frames(page, () => ({ lit: document.querySelector(".replay").dataset.lit ?? null, again: [...document.querySelectorAll(".replay-end:not(.is-unseen) .replay-primary")].some(button => !button.disabled && button.getClientRects().length > 0 && getComputedStyle(button).pointerEvents !== "none"), name: +(document.querySelector(".replay-lights .city-names")?.style.opacity || 0),
    green: +getComputedStyle(document.querySelector(".replay-others")).opacity }), () => page.keyboard.press("End"), 2600);
  const first = seen.findIndex(({ lit }) => lit), played = seen.slice(first);
  expect(played[0].again, "Watch again is there with its first frame").toBe(true);
  expect(played.every(({ green }) => green === 0), "the walk among your others isn't shown a second time in green").toBe(true);
  expect(seen.at(-1).name).toBe(1);
  await expect(replay(page).getByText("Back Bay is on your map.", { exact: true })).toBeVisible();
  await expect(replay(page).getByText("Two places in Back Bay.", { exact: true })).toBeVisible();
  await expect(replay(page).locator(".replay-end").getByText(/walked in/)).toHaveCount(0);
  await expect(replay(page).locator(".city-names span").getByText("Back Bay", { exact: true })).toBeVisible();
  await expect.poll(() => warmth(page, ".replay-lights")).toBeGreaterThan(200);
  await expect(replay(page).getByRole("status")).toContainText("Back Bay is on your map. Two places in Back Bay.");
  await expect(replay(page).locator(".replay-end:not(.is-unseen) .replay-arrival [aria-hidden=true] svg"), "the neighborhood's portrait, beside its line").toHaveCount(1);
});

test("a tap on the picture while the ending plays: all of it is there in a moment", async ({ page }) => {
  await kept(page, [garden, downtown, cannoli], { "Back Bay": garden.id });
  await openReplay(page);
  await painted(page);
  await page.keyboard.press("End");
  await expect(replay(page)).toHaveAttribute("data-lit", "true");
  const name = () => page.evaluate(() => +document.querySelector(".replay-lights .city-names").style.opacity);
  expect(await name()).toBe(0);
  await page.touchscreen.tap(195, 260);
  await expect.poll(name, { timeout: 700 }).toBe(1);
  await expect.poll(() => waiting(page), "its neighborhood has been set in").toEqual({});
});

test("one moment, not two: a neighborhood the replay has set in is simply there in Me; closed before that, Me shows it, once", async ({ page }) => {
  await kept(page, [garden, downtown], { "Back Bay": garden.id });
  // Me plays it as it opens unless it has been seen: so the replay is opened from the walk's own page
  const fromWalk = async () => { await page.goto("/"); await expect(page.locator(".opening")).toBeHidden(); };
  const look = () => ({ news: +(getComputedStyle([...document.querySelectorAll(".your-map .city-names span")].find(el => el.textContent === "Back Bay") ?? document.body).opacity), other: [...document.querySelectorAll(".your-map .city-names span")].some(el => el.textContent === "Downtown"), top: document.querySelector(".profile-page")?.scrollTop });
  const visit = async () => (await frames(page, look, () => tap(tab(page, "Me")), 2600)).filter(({ other }) => other);
  const played = await visit();
  expect(played[0].news).toBe(0);
  expect(played.at(-1).news).toBe(1);
  expect(steps(played.map(({ top }) => top)), "the page stands still meanwhile").toHaveLength(1);
  await expect(me(page).getByRole("status").filter({ hasText: "Back Bay is new on your map." })).toHaveCount(1);
  expect(await waiting(page)).toEqual({});
  await fromWalk();
  expect(steps((await visit()).map(({ news }) => news)), "and never again").toEqual([1]);
});

test("after a finish: the replay sets the neighborhood in and Me stands still; closed early, it's left for Me", async ({ page }) => {
  await kept(page, [downtown], {}, { ...city, same: { ...city.same } });
  const walkIt = async () => {
    await page.goto("/?walk=fens-and-gardens-walk");
    await button(page, "Start walk").click();
    for (;;) {
      await button(page, "I’m here").click();
      const last = button(page, "Finish the walk");
      if (await last.isVisible()) { await last.click(); break; }
      await page.getByRole("button", { name: /^Walk to / }).click();
    }
  };
  await walkIt();
  const { id, walked } = (await keptHere(page)).completions.find(item => item.walkId === "fens-and-gardens-walk"), fresh = await waiting(page);
  expect(Object.values(fresh)).toContain(id);
  test.skip(!walked.some(stop => city.same[stop.placeId]), "none of its stops is on the invented list");
  await button(page, "Replay your journey").click();
  await painted(page);
  await page.keyboard.press("End");
  await page.waitForTimeout(700);
  await page.keyboard.press("Escape");
  expect(await waiting(page), "left before its name came").toEqual(fresh);
  await button(page, "Replay your journey").click();
  await painted(page);
  await page.keyboard.press("End");
  await expect.poll(() => waiting(page)).toEqual({});
});

for (const [what, spoil, walk] of [["our list doesn't come", page => page.route("**/places/boston.json", route => route.abort())], ["our list comes too late", page => page.route("**/places/boston.json", () => {})], ["the city doesn't come", page => page.route("**/city/middle.json", route => route.abort())],
  ["we know where none of its stops is", null, done("w-names", "Somewhere Else", "2026-12-12", ["Newbury Lane", "Aunt Rosa’s Kitchen"])]])
  test(`${what}: the ending is the one there was, and nothing says so`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await kept(page, [walk ?? garden, downtown]);
    await spoil?.(page);
    await openReplay(page);
    await page.waitForTimeout(1200);
    await page.keyboard.press("End");
    await expect(replay(page).getByRole("button", { name: "Watch again" })).toBeVisible();
    await expect(replay(page)).not.toHaveAttribute("data-lit");
    await expect(replay(page).locator(".replay-arrival:visible")).toHaveCount(0);
    await expect(replay(page).locator(".replay-mark")).toBeVisible();
    await expect(replay(page).locator(".replay-others")).toHaveCSS("opacity", "1");
    expect(errors).toEqual([]);
  });

test("Watch again plays the film, and then the lights again; the postcard is the one it was, and coming back from it nothing plays twice", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openReplay(page);
  await painted(page);
  await page.keyboard.press("End");
  await expect(replay(page)).toHaveAttribute("data-lit", "true");
  await page.waitForTimeout(3500);
  await replay(page).getByRole("button", { name: "Make a postcard" }).click();
  await expect(replay(page).getByRole("img", { name: "Postcard: Garden and Gallery" })).toBeVisible();
  const back = await frames(page, () => document.querySelector(".replay-lights .city-names span")?.style.opacity, () => replay(page).getByRole("button", { name: "Back" }).click(), 700);
  expect(steps(back)).toHaveLength(1);
  await replay(page).getByRole("button", { name: "Watch again" }).click();
  await expect(replay(page)).not.toHaveAttribute("data-lit");
  await expect(replay(page).locator(".replay-lights")).toHaveCSS("opacity", "0");
  await expect(replay(page).getByRole("slider", { name: "Replay position" })).toBeVisible();
  await page.keyboard.press("End");
  await expect(replay(page)).toHaveAttribute("data-lit", "true");
});

test.describe("with Less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("nothing travels: the ending's last picture is simply there, the map goes where it's sent at once", async ({ page }) => {
    await kept(page, [garden, downtown], { "Back Bay": garden.id });
    await openReplay(page);
    await painted(page);
    const seen = await frames(page, () => document.querySelector(".replay[data-lit] .replay-lights canvas")?.style.transform, () => page.keyboard.press("End"), 900);
    expect(steps(seen.filter(Boolean))).toHaveLength(1);
    await expect(replay(page).getByText("Back Bay is on your map.", { exact: true })).toBeVisible();
    expect(await waiting(page)).toEqual({});
    await page.keyboard.press("Escape");
    await openFull(page);
    const moved = await frames(page, () => document.querySelector(".city-view .city-names span")?.style.transform, () => button(page, "Zoom out").click(), 700);
    expect(steps(moved).length, "there at once, then the names that fit there").toBeLessThan(5);
  });
});

test("the next person on this phone finds nothing of the last one's, with no reload in between", async ({ page }) => {
  await serveTown(page, city);
  const pat = fakeUser("acct-1"), sb = await fakeSupabase(page, { account: pat });
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  sb.db.profile_state.push({ user_id: "acct-1", data: { completions: [garden, downtown], customWalks: [], ranking: [], removed: [] } });
  await page.addInitScript(([key, session]) => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); } }, [authKey, JSON.stringify(sessionFor(pat))]);
  await page.goto("/");
  await expect.poll(() => keptHere(page).then(({ completions = [] }) => completions.length)).toBe(2);
  await openMe(page);
  await expect(names(page).filter({ hasText: "The Gardener's Pond" })).toBeVisible();
  await tab(page, "Settings").click();
  await button(page, "Sign out").click();
  await expect(page.getByText("Signed out. Your walks are in your account.")).toBeVisible();
  await button(page, "See the walks").click();
  await openMe(page);
  await expect(me(page).getByText("The whole city is here. Each place you stop at gets a light.")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(names(page).filter({ hasText: "The Gardener's Pond" })).toHaveCount(0);
  expect(await warmth(page)).toBe(0);
  await openFull(page);
  await expect(button(page, "Places")).toHaveCount(0);
  expect(await warmth(page, ".city-view")).toBe(0);
});

for (const [what, options] of [["light", { colorScheme: "light" }], ["dark, on a small phone", { colorScheme: "dark", viewport: { width: 320, height: 568 } }], ["light, on a wide screen", { colorScheme: "light", viewport: { width: 1280, height: 800 }, isMobile: false }]]) test.describe(what, () => {
  test.use(options);
  test(`${what}: Me, the map, the list, a place and the key can be used by everyone, and nothing is wider than the screen`, async ({ page }) => {
    await kept(page, [garden, downtown, cannoli, done("w-hand", "By Hand", "2026-10-03", ["Griddle Corner Diner", "Newbury Lane"], { category: "Logged excursion" })]);
    await tab(page, "Me").click();
    await expect(names(page).first()).toBeAttached();
    expect(await axe(page, ".your-boston")).toEqual([]);
    await openFull(page);
    await page.waitForTimeout(500);
    expect(await axe(page, ".city-view")).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll(".city-view button")].filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.closest(".city-sheet")).filter(el => { const { x, y, width, height } = el.getBoundingClientRect(); return !el.contains(document.elementFromPoint(x + width / 2, y + height / 2)); }).map(el => el.textContent || el.getAttribute("aria-label"))), "nothing lies over a button").toEqual([]);
    expect(await cross(page), "the cross can be seen").toBeGreaterThan(100);
    const list = button(page, "Places");
    if (await list.isVisible()) await list.click();
    await sheet(page).getByRole("button", { name: /^Griddle Corner Diner/ }).click();
    await expect(sheet(page).getByText("By Hand, added by you")).toBeVisible();
    await page.waitForTimeout(500);
    expect(await axe(page, ".city-view")).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(sheet(page).getByRole("heading", { name: "Places" })).toBeVisible();
    if (options.viewport?.width !== 1280) await page.keyboard.press("Escape");
    await button(page, "Key").click();
    await expect(sheet(page).getByRole("heading", { name: "What a light means" })).toBeFocused();
    await expect(sheet(page).getByText(/MassGIS \(Bureau of Geographic Information\), Commonwealth of Massachusetts EOTSS/), "whose roofs they are, as the state asks").toBeAttached();
    await page.waitForTimeout(500);
    expect(await axe(page, ".city-view")).toEqual([]);
    expect(await page.evaluate(() => [document.documentElement, document.querySelector(".city-sheet"), document.querySelector(".profile-page")].every(el => el.scrollWidth <= el.clientWidth))).toBe(true);
  });
});

test("the replay opens undisturbed: the ending is painted once the film runs, and each stop waits where its light will be", async ({ page }) => {
  await kept(page, [{ ...garden, walked: garden.walked.map(stop => ({ ...stop, point: [stop.point[0] + .004, stop.point[1]] })) }, downtown, cannoli]); // where the film has its stops is 440 m off our own spots
  await openReplay(page);
  await page.waitForTimeout(700);
  await expect(page.locator(".replay-end.is-unseen, .replay-lights canvas")).toHaveCount(0);
  await painted(page);
  await page.keyboard.press("End");
  const off = await page.evaluate(() => new Promise(then => { // in every frame: from each stop still to be seen to its light, once that comes on
    const out = [], from = performance.now(), there = el => +el.style.opacity > 0, spot = el => new DOMMatrix(getComputedStyle(el).transform);
    const look = () => {
      const lamps = [...document.querySelectorAll(".replay-lights canvas")].slice(3); // after the city, twice, and the lights from before
      [...document.querySelectorAll(".replay-lights i")].forEach((el, i) => { if (there(el) && there(lamps[i])) out.push(Math.hypot(spot(lamps[i]).e - spot(el).e, spot(lamps[i]).f - spot(el).f)); });
      if (performance.now() - from < 1500) requestAnimationFrame(look); else then(out);
    };
    requestAnimationFrame(look);
  }));
  expect(off.length).toBeGreaterThan(5);
  expect(Math.max(...off)).toBeLessThan(1);
});

test("the full view opens onto a whole city: round the picture from Me it goes on at once, in a few strokes until it's painted", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openMe(page);
  await page.waitForTimeout(700);
  await page.evaluate(() => { const Real = window.MessageChannel; window.MessageChannel = class extends Real { constructor() { super(); const post = this.port2.postMessage.bind(this.port2); this.port2.postMessage = what => { if (document.querySelectorAll(".city-view .city-plates canvas").length < 2) post(what); }; } }; }); // the real painting stands still as soon as something lies round it
  await button(page, "Open your map").click();
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => { const { left, top, right, bottom } = document.querySelector(".city-view .city-map").getBoundingClientRect(); return [...document.querySelectorAll(".city-view .city-plates canvas")].some(canvas => { const box = canvas.getBoundingClientRect(); return box.left <= left && box.top <= top && box.right >= right && box.bottom >= bottom; }); })).toBe(true);
});

for (const [when, ms] of [["plays", 700], ["rests", 3600]]) test(`a phone turned while the ending ${when}: on its side there's no room for the map, and upright it's there again at once, not painted anew`, async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openReplay(page);
  await painted(page);
  await page.keyboard.press("End");
  await page.waitForTimeout(ms);
  const lights = page.locator(".replay-lights canvas");
  await expect(lights.first()).toBeVisible();
  await page.evaluate(() => { window.MessageChannel = class { port1 = {}; port2 = { postMessage() {} }; }; }); // from here on nothing gets painted
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(lights.first(), "nothing is left of the upright one").toBeHidden();
  await expect(replay(page).getByRole("button", { name: "Watch again" })).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(lights.first()).toBeVisible({ timeout: 1000 });
  const { x, width } = await lights.first().boundingBox();
  expect(x).toBeLessThanOrEqual(0); expect(x + width).toBeGreaterThanOrEqual(390);
  await expect.poll(() => warmth(page, ".replay-lights")).toBeGreaterThan(200);
});

test("with text twice the size on a small phone the key's words have the width to themselves", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await kept(page, [garden]);
  await openMe(page);
  await openFull(page);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await button(page, "Key").click();
  for (const wide of await sheet(page).locator(".city-key span").evaluateAll(all => all.map(el => el.getBoundingClientRect().width / parseFloat(getComputedStyle(el).fontSize)))) expect(wide).toBeGreaterThan(7.5);
});

test("on the smallest phone there's room for the map too, under a title of two lines", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await kept(page, [{ ...garden, title: "Garden, Gallery and the Long Way Home" }, downtown, cannoli], { "Back Bay": garden.id });
  await openReplay(page);
  await painted(page);
  await page.keyboard.press("End");
  await expect(replay(page)).toHaveAttribute("data-lit", "true");
  await expect(replay(page).getByText("Back Bay is on your map.", { exact: true })).toBeVisible();
  await expect(replay(page).locator(".replay-arrival svg").first()).toBeHidden();
});

test("the ending can be used by everyone, also with large text", async ({ page }) => {
  await kept(page, [garden, downtown]);
  await openReplay(page);
  await painted(page);
  await page.keyboard.press("End");
  await expect(replay(page)).toHaveAttribute("data-lit", "true");
  await page.waitForTimeout(3500);
  expect(await axe(page, ".replay")).toEqual([]);
  await expect(replay(page).getByRole("button", { name: "Watch again" })).toBeFocused();
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await expect(replay(page).getByRole("button", { name: "Make a postcard" })).toBeInViewport();
  expect(await page.evaluate(() => document.querySelector(".replay-end").scrollWidth <= document.querySelector(".replay-end").clientWidth)).toBe(true);
});
