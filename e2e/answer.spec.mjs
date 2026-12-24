import { test, expect } from "./test.mjs";
import { bring, button, finger, frames, keyboard, list, oneWay, slowly, steps, still, tab, tap, walk } from "./frames.mjs";

// The approved motion language (docs/research/2026-12-21-motion/specifications.md), "Answer": whatever you touch shows it
// was touched, in place, before anything else happens (M4). Real fingers and real frames, as in motion.spec.mjs.
test.describe.configure({ mode: "parallel" });
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")));

// ---------- M4: every control answers ----------
const CONTROLS = "button, a[href], summary, select, label.chip";
const SCREENS = {
  "the list": list,
  "the filters": async page => { await list(page); await bring(button(page, "Filters")); await tap(button(page, "Filters")); await expect(page.locator("#filter-panel")).toBeVisible(); },
  "a walk": walk,
  "a walk being changed": async page => { await walk(page); await tap(button(page, "Modify")); await expect(page.locator(".editor-stops")).toBeVisible(); },
  "a place's card": async page => { await walk(page); const stop = page.locator(".plan-stop > button").first(); await bring(stop); await tap(stop); await expect(page.locator("dialog.place-profile")).toBeVisible(); },
  "a walk under way": async page => { await walk(page); await tap(button(page, "Start walk")); await expect(button(page, "I’m here")).toBeVisible(); },
  "the Feed": async page => { await list(page); await tap(tab(page, /^Feed/)); await expect(page.locator(".routable-picks")).toBeVisible(); },
  "Me": async page => { await list(page); await tap(tab(page, /^Me$/)); await expect(page.locator("#profile-name")).toBeVisible(); },
  "Settings": async page => { await list(page); await tap(tab(page, /^Settings$/)); await expect(page.locator(".settings-row").first()).toBeVisible(); },
};
for (const [name, go] of Object.entries(SCREENS)) test(`on ${name}, no control has a transition of its own that forgets the press`, async ({ page }) => {
  await go(page);
  const controls = await page.locator(CONTROLS).evaluateAll(all => all.filter(el => el.checkVisibility() && !el.closest("nextjs-portal, .api-monitor"))
    .map(el => ({ name: `${el.localName}.${el.className}`.slice(0, 80), answers: getComputedStyle(el).transitionProperty.split(", ").includes("scale") })));
  expect(controls.length).toBeGreaterThan(3);
  expect(controls.filter(control => !control.answers).map(control => control.name)).toEqual([]);
});

const KINDS = [
  ["a button", list, page => button(page, "Near me"), .97, "shade"],
  ["a small round button", walk, page => page.locator(".heart-button").first(), .94, "shade"],
  ["a walk's card", list, page => page.locator(".route-card").nth(1), .985, "shade"],
  ["a row", SCREENS.Settings, page => page.locator("button.settings-row, a.settings-row").first(), 1, "tint"],
];
const look = control => control.evaluate(el => { const style = getComputedStyle(el); return { scale: style.scale === "none" ? 1 : Number(style.scale), shade: style.filter, tint: style.backgroundColor }; });
for (const less of [false, true]) test.describe(less ? "with Less motion" : "held down", () => {
  if (less) test.use({ contextOptions: { reducedMotion: "reduce" } });
  for (const [kind, go, find, give, sign] of KINDS) test(`${kind} ${less ? "still darkens, and keeps its size" : "gives by its size, darkens, and comes back"}`, async ({ page }) => {
    await go(page);
    const control = find(page);
    await bring(control);
    const rest = await look(control), box = await control.boundingBox();
    await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3);
    await still(page);
    await page.mouse.down();
    await expect.poll(async () => (await look(control)).scale).toBe(less ? 1 : give);
    await expect.poll(async () => (await look(control))[sign]).not.toBe(rest[sign]);
    await page.mouse.move(2, 2); // let go somewhere else: nothing opens
    await page.mouse.up();
    await expect.poll(() => look(control)).toEqual(rest);
  });
});
test("a control that can't be used doesn't answer", async ({ page }) => {
  await SCREENS["a walk being changed"](page);
  const off = page.locator(".editor-controls button:disabled").first();
  await bring(off);
  const box = await off.boundingBox(), rest = await look(off);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(200);
  expect(await look(off)).toEqual(rest);
  await page.mouse.up();
});

// ---------- M7: a tab is on from the moment you touch it ----------
// which tabs look chosen (dark, with the bar under the label), and which page is really there
const tabsNow = () => [...document.querySelectorAll(".bottom-nav-button")].map(tab => `${tab.textContent.replace(/\d+\+?$/, "")}${Number(getComputedStyle(tab, "::after").opacity) > .5 && getComputedStyle(tab, "::after").content !== "none" ? "*" : ""}${tab.ariaCurrent ? "=" : ""}`).join(" ");
const middle = async what => { const box = await what.boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; };
test("the tab under your finger is on before you lift it, and the one you leave is off", async ({ page }) => {
  await list(page);
  const touch = await finger(page), at = await middle(tab(page, /^Me$/));
  const held = await frames(page, tabsNow, () => touch.down(...at), 400);
  expect(steps(held).at(-1)).toBe("Map= Feed Me* Settings"); // the page itself waits for the finger
  const lifted = await frames(page, tabsNow, () => touch.up(), 700);
  expect(steps(lifted)).toEqual(["Map= Feed Me* Settings", "Map Feed Me*= Settings"]); // never off again in between
  await expect(page.locator("[data-touched]")).toHaveCount(0);
});
test("sliding off a tab puts the marks back", async ({ page }) => {
  await list(page);
  const touch = await finger(page), [x, y] = await middle(tab(page, /^Settings$/));
  await touch.down(x, y);
  await expect.poll(() => page.evaluate(tabsNow)).toBe("Map= Feed Me Settings*");
  for (let i = 1; i <= 6; i++) await touch.move(x, y - i * 20);
  await touch.up();
  await expect.poll(() => page.evaluate(tabsNow)).toBe("Map*= Feed Me Settings");
});
test("letting go over another tab opens neither, and says so", async ({ page }) => {
  await list(page);
  const from = await middle(tab(page, /^Feed/)), to = await middle(tab(page, /^Settings$/));
  await page.mouse.move(...from); await page.mouse.down();
  await expect.poll(() => page.evaluate(tabsNow)).toBe("Map= Feed* Me Settings");
  await page.mouse.move(...to, { steps: 4 }); await page.mouse.up();
  await expect.poll(() => page.evaluate(tabsNow)).toBe("Map*= Feed Me Settings");
});
test("two tabs in quick succession: the last one touched is on", async ({ page }) => {
  await list(page);
  await tap(tab(page, /^Feed/)); await tap(tab(page, /^Me$/));
  await expect.poll(() => page.evaluate(tabsNow)).toBe("Map Feed Me*= Settings");
  await page.waitForTimeout(600);
  expect(await page.evaluate(tabsNow)).toBe("Map Feed Me*= Settings");
});
test("a keyboard changes tab too, and the tab bar tells a screen reader only what is true", async ({ page }) => {
  await list(page);
  await tab(page, /^Settings$/).focus();
  const seen = await frames(page, tabsNow, () => page.keyboard.press("Enter"), 600);
  expect(steps(seen).at(-1)).toBe("Map Feed Me Settings*=");
  await expect(page.locator(".bottom-nav [aria-current=page]")).toHaveCount(1);
});
// ---------- M7: the bar steps aside for a walk's own buttons ----------
const bar = () => { const nav = document.querySelector(".bottom-nav"), box = nav.getBoundingClientRect(), style = getComputedStyle(nav); return style.display === "none" ? "gone" : style.visibility === "hidden" ? innerHeight : Math.round(Math.min(box.top, innerHeight)); };
for (const less of [false, true]) test.describe(less ? "with Less motion, the tab bar" : "the tab bar", () => {
  if (less) test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("goes down as a walk opens and comes back up with the list", async ({ page }) => {
    await list(page);
    const card = page.locator(".route-card").first();
    await bring(card);
    const off = steps(await frames(page, bar, () => tap(card)));
    if (less) expect(off).toHaveLength(2); else { expect(off.length, off.join(" ")).toBeGreaterThan(3); oneWay(off); }
    expect(off.at(-1)).toBe(await page.evaluate(() => innerHeight));
    await expect(tab(page, /^Me$/)).toBeHidden(); // nothing of it can be reached while it's away
    const back = steps(await frames(page, bar, () => tap(button(page, "All walks"))));
    if (less) expect(back).toHaveLength(2); else oneWay(back); // how much of it is seen depends on how long the list takes to draw
    await expect(tab(page, /^Me$/)).toBeVisible();
  });
});
test("on its way out the tab bar takes no taps", async ({ page }) => {
  await list(page);
  const card = page.locator(".route-card").first();
  await bring(card);
  const [x, y] = await middle(tab(page, /^Feed/));
  const under = await frames(page, `() => { const away = document.querySelector(".plan-bar"), hit = document.elementFromPoint(${x}, ${y}); return !away ? "still the list" : hit?.closest(".bottom-nav") ? "a tab" : "the walk"; }`, () => tap(card), 500);
  expect(steps(under)).toEqual(["still the list", "the walk"]);
});
test("while a phone's keyboard is up the tab bar is away, and it's back with the keys gone, also if the field keeps the focus", async ({ page }) => {
  await list(page);
  const keys = await keyboard(page), search = page.getByLabel("Search walks and places");
  await bring(search);
  await tap(search);
  await still(page);
  await expect(search).toBeFocused();
  await expect(tab(page, /^Me$/)).toBeVisible(); // a field with the focus is no keyboard: there may be one on a cable
  await keys.up();
  await expect(tab(page, /^Me$/)).toBeHidden(); // it lay across the keyboard's edge
  await page.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event("resize")); }); // Android's Back
  await expect(search).toBeFocused();
  await expect(tab(page, /^Me$/)).toBeVisible();
  await keys.up();
  await expect(tab(page, /^Me$/)).toBeHidden();
  await keys.down();
  await expect(tab(page, /^Me$/)).toBeVisible();
});

test("a tab held just after another was tapped stays on under the finger", async ({ page }) => {
  await list(page);
  await tap(tab(page, /^Feed/));
  await expect(tab(page, /^Feed/)).toHaveAttribute("aria-current", "page");
  const touch = await finger(page);
  const held = await frames(page, tabsNow, async () => touch.down(...await middle(tab(page, /^Me$/))), 900);
  expect(steps(held).at(-1)).toBe("Map Feed= Me* Settings");
  await touch.up();
});

// ---------- M6: the filters: only the numbers that changed move ----------
const counts = page => page.locator("#filter-panel .chip-count").evaluateAll(all => all.map(el => el.innerText.trim()));
const chip = (page, name) => page.locator("#filter-panel .chip", { hasText: name });
async function moreFilters(page) { await SCREENS["the filters"](page); await bring(button(page, "More filters")); await tap(button(page, "More filters")); await still(page); }
test("a chip moves the numbers it changed, and no others", async ({ page }) => {
  await moreFilters(page);
  const was = await counts(page), one = chip(page, "Under 1½ h");
  await bring(one);
  const seen = await frames(page, () => [...document.querySelectorAll("#filter-panel .chip-count")].map(el => [...el.querySelectorAll("*")].some(part => { const now = getComputedStyle(part); return now.opacity !== "1" || now.transform !== "none"; }) ? 1 : 0).join(""), () => tap(one), 500);
  const now = await counts(page), changed = now.map((count, i) => count === was[i] ? 0 : 1);
  expect(changed).toContain(0); expect(changed).toContain(1);
  expect(now.map((_, i) => seen.some(frame => frame[i] === "1") ? 1 : 0)).toEqual(changed);
  await expect(page.getByRole("button", { name: `Free ${now[(await page.locator("#filter-panel .chip").allInnerTexts()).findIndex(text => text.startsWith("Free"))]}`, exact: true })).toHaveCount(1); // heard as before
});
test("however many numbers a chip changes, the browser works its styles out only a few times", async ({ page }) => {
  await moreFilters(page);
  const was = await counts(page), browser = await page.context().newCDPSession(page);
  await browser.send("Performance.enable");
  const worked = async () => (await browser.send("Performance.getMetrics")).metrics.find(one => one.name === "RecalcStyleCount").value;
  const before = await worked();
  await page.evaluate(() => [...document.querySelectorAll("#filter-panel .chip-tag")].find(el => el.textContent.startsWith("Under 1½ h")).click()); // the tap's own task, no frame after it
  const during = await worked() - before, now = await counts(page);
  expect(now.filter((count, i) => count !== was[i]).length, "it changes many").toBeGreaterThan(12);
  expect(during, "a style read after each write is what makes a tap slow").toBeLessThan(6);
});

test("six chips as fast as they can be tapped: every number ends right and whole", async ({ page }) => {
  await SCREENS["the filters"](page);
  await bring(chip(page, "Over 2½ h"));
  for (const name of ["Under 1½ h", "1½–2½ h", "Free", "$$", "Free", "Under 1½ h"]) await tap(chip(page, name));
  await expect.poll(() => page.locator("#filter-panel .count, .filter-show .count").evaluateAll(all => all.every(el => el.children.length === 1 && getComputedStyle(el.firstChild).opacity === "1" && !el.getAnimations({ subtree: true }).length))).toBe(true); // the old numbers are gone
  const left = await page.locator(".route-card").count();
  await expect(page.locator(".filter-show")).toHaveText(`Show ${left} walks`);
  await expect(page.locator("#more-walks")).toContainText(`${left} walks`);
});
const under = () => Math.round(document.querySelector(".list-head").getBoundingClientRect().top - document.querySelector(".route-filter-bar").getBoundingClientRect().top);
for (const less of [false, true]) test.describe(less ? "with Less motion, the filters" : "the filters", () => {
  if (less) test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("the list makes room for the panel, and closes up after it", async ({ page }) => {
    await list(page);
    await bring(button(page, "Filters"));
    for (const [what, where] of [["opening", button(page, "Filters")], ["closing", page.locator(".filter-show")]]) {
      const way = await frames(page, under, () => tap(where), 700);
      if (less) expect(steps(way), what).toHaveLength(2); else { expect(steps(way).length, what).toBeGreaterThan(3); oneWay(way); }
    }
    await expect(page.locator("#filter-panel")).toBeHidden();
  });
  test("the panel fades away where it stood", async ({ page }) => {
    await SCREENS["the filters"](page);
    const seen = await frames(page, () => { const panel = [...document.querySelectorAll(".filter-panel")].find(el => el.checkVisibility()); return panel ? Number(getComputedStyle(panel).opacity) : -1; }, () => tap(page.locator(".filter-show")), 500);
    expect(seen.at(-1)).toBe(-1);
    expect(seen.some(alpha => alpha > 0 && alpha < 1)).toBe(true);
  });
});
for (const less of [false, true]) test(less ? "with Less motion the panel, the rest of it and the badge only fade" : "the panel comes from its button, and the badge arrives", async ({ page }) => {
  if (less) await page.emulateMedia({ reducedMotion: "reduce" });
  await list(page);
  await bring(button(page, "Filters"));
  const look = selector => page.evaluate(wanted => { window.__wanted = wanted; }, selector);
  const seen = async (selector, act) => {
    await look(selector);
    return (await frames(page, () => { const el = [...document.querySelectorAll(window.__wanted)].find(one => one.checkVisibility()), now = el && getComputedStyle(el); return now ? `${Number(now.opacity) < 1 ? "faint" : "whole"} ${now.translate === "none" && now.scale === "none" ? "still" : "moving"}` : "-"; }, act, 500)).filter(one => one !== "-");
  };
  const arrives = less ? ["faint still", "whole still"] : ["faint moving", "whole still"];
  const both = found => arrives.every(one => found.includes(one)) && (!less || !found.some(one => one.endsWith("moving")));
  expect(both(await seen(".filter-panel", () => tap(button(page, "Filters"))))).toBe(true);
  await bring(button(page, "More filters"));
  expect(both(await seen("#filter-more", () => tap(button(page, "More filters"))))).toBe(true);
  await bring(chip(page, "Free"));
  expect(both(await seen(".filter-toggle .filter-badge", () => tap(chip(page, "Free"))))).toBe(true);
});
test("closed halfway through opening, the list turns round where it is", async ({ page }) => {
  await list(page);
  await bring(button(page, "Filters"));
  await slowly(page);
  let tall;
  const way = await frames(page, under, async () => {
    await tap(button(page, "Filters"));
    tall = await page.locator("#filter-panel").evaluate(el => el.offsetHeight);
    await page.waitForTimeout(500);
    await tap(button(page, "Filters"));
  }, 2000);
  const furthest = Math.max(...way), turn = way.indexOf(furthest);
  expect(furthest - way[0]).toBeGreaterThan(20);
  expect(furthest - way[0]).toBeLessThan(tall - 20); // it never got all the way down
  expect(steps(way.slice(turn)).length).toBeGreaterThan(4);
  oneWay(way.slice(0, turn + 1));
  oneWay(way.slice(turn));
  expect(way.at(-1)).toBe(way[0]);
});
for (const wide of [false, true]) test.describe(wide ? "on a wide screen" : "on a phone", () => {
  if (wide) test.use({ viewport: { width: 1280, height: 800 } });
  test("Show shows the walks from their first, however far the panel was scrolled", async ({ page }) => {
    await moreFilters(page);
    await bring(page.locator("#filter-panel fieldset").last());
    expect(await page.locator(".route-filter-bar").evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(-100);
    await tap(page.locator(".filter-show"));
    await still(page);
    await expect(page.locator("#more-walks")).toBeInViewport({ ratio: 1 });
    await expect(button(page, "Filters")).toBeInViewport({ ratio: 1 });
  });
});
test("after Show, the focus is on Filters", async ({ page }) => {
  await SCREENS["the filters"](page);
  await tap(page.locator(".filter-show"));
  await expect(button(page, "Filters")).toBeFocused();
});
test("a chip leaves the map where it was", async ({ page }) => {
  await SCREENS["the filters"](page);
  const lines = () => page.locator(".map-panel .route-layer .route-hit").evaluateAll(all => all.map(line => line.getAttribute("points")));
  const was = await lines();
  await bring(chip(page, "Free"));
  await tap(chip(page, "Free"));
  await expect.poll(async () => (await lines()).length).toBeLessThan(was.length);
  expect((await lines()).filter(line => !was.includes(line))).toEqual([]);
});

// ---------- M15: search ----------
const slowGoogle = page => page.evaluate(() => { globalThis.routableMockScenario = "slow"; }); // 2.5 s to answer
const tops = "() => [...document.querySelectorAll('.place-results li')].map(row => Math.round(row.getBoundingClientRect().top + scrollY)).join(' ')";
test("picking a place, your own places stay where they are while Google's names load, and the rows are kept", async ({ page }) => {
  await list(page);
  await slowGoogle(page);
  await tap(button(page, "Pick a place"));
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  const rows = page.locator(".place-results li");
  await expect(rows.first()).toContainText("Boston Common");
  await still(page);
  const own = await rows.locator("button").count();
  await expect(rows).toHaveCount(own + 2);
  const kept = await rows.evaluateAll(all => all.map(row => ({ top: Math.round(row.getBoundingClientRect().top), tall: Math.round(row.getBoundingClientRect().height) })));
  await expect(page.locator(".place-results")).toContainText("Mock Boston Common", { timeout: 6000 });
  const now = await rows.evaluateAll(all => all.map(row => ({ top: Math.round(row.getBoundingClientRect().top), tall: Math.round(row.getBoundingClientRect().height) })));
  expect(now.slice(0, own + 1)).toEqual(kept.slice(0, own + 1)); // yours, and the first of Google's in the first grey row
});
test("searching the list, what you're about to tap doesn't move when Google's names come", async ({ page }) => {
  await list(page);
  await slowGoogle(page);
  await page.getByRole("searchbox", { name: "Search walks and places" }).fill("Boston Common");
  await expect(page.locator(".place-results li").first()).toBeVisible();
  const before = (await page.evaluate(`(${tops})()`)).split(" ");
  await expect(page.locator(".place-results")).toContainText("Mock Boston Common", { timeout: 6000 });
  expect((await page.evaluate(`(${tops})()`)).split(" ").slice(0, before.length)).toEqual(before);
});
test("a search nobody can answer says so once, and only when Google has answered", async ({ page }) => {
  await list(page);
  await page.evaluate(() => { globalThis.routableMockScenario = "empty"; });
  await tap(button(page, "Pick a place"));
  const search = page.getByRole("searchbox", { name: "Where are you now?" });
  const said = await frames(page, "() => document.querySelector('.route-list')?.textContent.includes('No places match') ?? false", () => search.fill("Zzyzx"), 1200);
  expect(steps(said)).toEqual([false, true]);
  expect(said.indexOf(true)).toBeGreaterThan(10); // not before it has been asked
  await expect(page.locator(".route-list")).toContainText("Try a street or a landmark nearby."); // and a way on
});
test("adding a stop, the planner doesn't say there's nothing while it's still asking", async ({ page }) => {
  await walk(page);
  await slowGoogle(page);
  await tap(button(page, "Modify"));
  const add = page.locator("button.editor-add");
  await bring(add);
  await tap(add);
  await page.locator(".editor-add-search input").fill("Zzyzx cafe");
  const list = page.locator(".editor-add-list");
  await expect(list.locator("li")).toHaveCount(2); // two grey rows
  await expect(list).not.toContainText("No places match");
  const tall = () => list.locator("li > *").first().evaluate(row => row.clientHeight), kept = await tall();
  await expect(list).toContainText("Mock Zzyzx cafe", { timeout: 6000 });
  expect(await tall()).toBe(kept);
});
test("in the planner, at the end of the page, nothing you see moves when Google's answer is a short one", async ({ page }) => {
  await walk(page);
  await tap(button(page, "Modify"));
  await bring(page.locator("button.editor-add"));
  await tap(page.locator("button.editor-add"));
  await expect(page.locator(".editor-add-panel")).toBeVisible();
  await still(page);
  await slowGoogle(page);
  const top = "() => Math.round(document.querySelector('.editor-add-search').getBoundingClientRect().top)";
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: "instant" }));
  await still(page);
  const seen = await frames(page, top, () => page.locator(".editor-add-search input").pressSequentially("Public", { delay: 40 }), 3600);
  await expect(page.locator(".editor-add-list")).toContainText("Mock Public");
  expect(steps(seen)).toHaveLength(1); // the field you type in, from the first letter to the last answer
});

// ---------- M3: saving a walk ----------
const heart = page => page.locator(".heart-button").first();
const fill = `() => { const fill = document.querySelector(".heart-fill"); if (!fill) return "no fill"; const { opacity, scale } = getComputedStyle(fill); return [Number(opacity).toFixed(2), scale === "none" ? 1 : Number(scale).toFixed(3), document.querySelector(".heart-button").getAnimations({ subtree: true }).filter(a => a.animationName).length].join(" "); }`;
const read = seen => steps(seen).map(look => look.split(" ").map(Number));
test("saving fills the heart, and nothing bursts or shoots past", async ({ page }) => {
  await walk(page);
  await slowly(page, .3);
  const seen = read(await frames(page, fill, () => tap(heart(page)), 1200));
  expect(seen[0]).toEqual([0, .86, 0]);
  expect(seen.at(-1)).toEqual([1, 1, 0]);
  expect(seen.length).toBeGreaterThan(5);
  oneWay(seen.map(([shows]) => shows), 0);
  oneWay(seen.map(([, size]) => size), 0); // from .86 up to its own size, never past it
  expect(seen.filter(([, , keyframes]) => keyframes)).toEqual([]);
});
test("tapped again on the way, the heart turns round from where it is", async ({ page }) => {
  await walk(page);
  await slowly(page, .1);
  const seen = read(await frames(page, fill, async () => { await tap(heart(page)); await page.waitForTimeout(400); await tap(heart(page)); }, 2500)).map(([shows]) => shows);
  const most = Math.max(...seen);
  expect(most).toBeGreaterThan(.1);
  expect(most).toBeLessThan(1);
  oneWay(seen.slice(0, seen.indexOf(most) + 1), 0);
  oneWay(seen.slice(seen.indexOf(most)), 0);
  expect(seen.at(-1)).toBe(0);
});
const heard = page => page.locator(".plan-title-row [role=status]").last();
test("a screen reader hears where a saved walk went, and there it is", async ({ page }) => {
  await walk(page);
  await expect(heard(page)).toHaveText("");
  await tap(heart(page));
  await expect(heard(page)).toHaveText("Saved. It’s in Me, under Saved and next.");
  await tap(heart(page));
  await expect(heard(page)).toHaveText("");
  await tap(heart(page));
  await tap(button(page, "All walks"));
  await expect(page.locator(".route-card").first()).toBeVisible();
  await still(page);
  await tap(tab(page, /^Me$/));
  await expect(page.locator(".coming-up")).toContainText("Esplanade Sunset Loop");
});
test("a walk you've taken before isn't under Saved and next, so nobody is told it is", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("routable-profile", JSON.stringify({ ranking: [], completions: [{ id: "c1", walkId: "esplanade-sunset-loop",
    title: "Esplanade Sunset Loop", completedAt: "2026-12-12T17:00:00.000Z", miles: 2.2, minutes: 90, stops: 4 }] })));
  await walk(page);
  await tap(heart(page));
  await expect(heard(page)).toHaveText("Saved to your favorites.");
});
test.describe("with Less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("the heart fades in its place", async ({ page }) => {
    await walk(page);
    await slowly(page, .3);
    const seen = read(await frames(page, fill, () => tap(heart(page)), 1200));
    expect(new Set(seen.map(([, size]) => size)).size).toBe(1);
    expect(seen.filter(([shows]) => shows > 0 && shows < 1).length).toBeGreaterThan(3);
  });
});
