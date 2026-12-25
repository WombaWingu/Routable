// The City Thread: the line on the map is the walk. Change the walk, and it goes along, once, from the shape it has (lib/thread.mjs
// has the rule and its own tests). Here: what is drawn in every painted frame, on the app's own map; the live map's are in live-map.spec.mjs.
import { devices } from "@playwright/test";
import { test, expect } from "./test.mjs";
import { bead, beads, both, bring, button, drawsOnce, found, frames, joins, lengthOf, list, mapAt, offLine, onTheLine, oneWay, opened, penned, pin, plan, runsOut, SECOND, shapes, shownAs, steps, still, strung, suggestion, tap, walk } from "./frames.mjs";

test.beforeEach(async ({ page }) => { await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")); });

/** Changing a walk of four stops: Charles Street, Acorn Street, Louisburg Square, the State House. */
const WALK = "acorn-street-photo-walk";
async function editing(page) {
  await walk(page, WALK);
  await button(page, "Modify").click();
  await expect(page.locator(".editor-stops > li")).toHaveCount(4);
  await still(page);
  await page.waitForTimeout(1000); // the map has framed it, and asked itself again whether all of it shows
}
const change = (page, name) => () => button(page, name).click();

test.describe("on a computer, with the map beside the list", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("a stop taken off: the line pulls straight between its neighbours in one movement, and the map holds still; Undo is the same way back", async ({ page }) => {
    await editing(page);
    for (const [name, stops] of [["Remove Louisburg Square", 3], ["Undo", 4]]) {
      const seen = await frames(page, strung, change(page, name), 900);
      expect(shapes(seen).length, "it moves").toBeGreaterThan(5);
      oneWay(seen.map(({ line }) => lengthOf(line)), .5);
      onTheLine(seen, ["Charles Street", "Acorn Street", "Massachusetts State House"]);
      expect(seen.at(-1).line).toHaveLength(stops);
    }
  });

  // A slow phone still has plenty to do after your tap, before it can draw the first frame. The line's clock starts with that frame, as the
  // browser's own movements do, or most of the way would be gone before anyone sees it move.
  /** From the next change on the map the page is busy for that long, once. */
  const busy = (page, ms) => page.evaluate(ms => new MutationObserver((_, first) => { first.disconnect(); for (const till = performance.now() + ms; performance.now() < till;); })
    .observe(document.querySelector(".map-panel"), { subtree: true, childList: true, attributes: true, attributeFilter: ["points"] }), ms);
  /** How far along something is in the first frame it has moved, of the whole way it goes. */
  const setsOff = values => Math.abs(values.find(value => Math.abs(value - values[0]) > 1) - values[0]) / Math.abs(values.at(-1) - values[0]);
  test("on a slow phone the line still sets off from the shape it had, and a walk's path from your place, with its pins", async ({ page }) => {
    await editing(page);
    await busy(page, 250);
    expect(setsOff((await frames(page, strung, change(page, "Remove Louisburg Square"), 1200)).map(({ line }) => lengthOf(line)))).toBeLessThan(.3);
    await button(page, "Cancel").click();
    await button(page, "All walks").click();
    await plan(page, "Old North Church");
    await busy(page, 450);
    runsOut(await opened(page, () => suggestion(page).click()), ["Old North Church"]);
  });

  test("the arrows: the line lets go of the stop you moved and of no other, though both ways lead to the same order", async ({ page }) => {
    await editing(page);
    const start = "Charles Street", end = "Massachusetts State House";
    for (const [moved, way, stays] of [["Acorn Street", "down", "Louisburg Square"], ["Acorn Street", "up", "Louisburg Square"], ["Louisburg Square", "up", "Acorn Street"]]) {
      const seen = await frames(page, strung, change(page, `Move ${moved} ${way}`), 900);
      onTheLine(seen, [start, stays, end]);
      if (moved !== "Acorn Street") expect(Math.max(...seen.map(({ line, stops }) => offLine(stops[moved], line))), "it has let go of it").toBeGreaterThan(5); // that one lies on the way between the others
    }
    const seen = await frames(page, strung, change(page, "Undo"), 900); // knows which one it takes back
    onTheLine(seen, [start, "Acorn Street", end]);
  });

  test("changes faster than the line: it goes on from where it is, and never lets go of a stop that stays", async ({ page }) => {
    await editing(page);
    const seen = await frames(page, strung, async () => {
      for (const name of ["Remove Louisburg Square", "Undo", "Remove Louisburg Square", "Undo", "Move Louisburg Square up", "Undo", "Remove Louisburg Square", "Undo"]) {
        await button(page, name).click();
        await page.waitForTimeout(90);
      }
    }, 700);
    onTheLine(seen, ["Charles Street", "Acorn Street", "Massachusetts State House"]);
    expect(seen.at(-1).line).toHaveLength(4);
    expect(String(seen.at(-1).line)).toBe(String(seen[0].line));
  });

  test("Modify, Cancel and Save leave the walk's pins where they are: the same ones, with nothing fading over them", async ({ page }) => {
    await walk(page, WALK);
    await expect(page.locator(".map .pin")).toHaveCount(4);
    await page.evaluate(() => { for (const pin of document.querySelectorAll(".map .pin")) pin.mine = true; });
    const pins = () => [...document.querySelectorAll(".map .pin")].map(pin => pin.mine && !pin.inert).join();
    for (const name of ["Modify", "Cancel", "Modify"]) expect(steps(await frames(page, pins, () => button(page, name).click(), 500)), name).toEqual(["true,true,true,true"]);
    await button(page, "Move Louisburg Square up").click();
    await button(page, "Save walk").click();
    await expect(button(page, "Start walk")).toBeVisible();
    expect(await page.evaluate(`(${pins})()`)).toBe("true,true,true,true");
  });

  test("saved, the walk draws its real path over the dashes, once; with Less motion it's simply there", async ({ page }) => {
    await editing(page);
    await button(page, "Move Louisburg Square up").click();
    await page.waitForTimeout(500);
    const seen = await frames(page, penned, change(page, "Save walk"), 1800), { stops } = await page.evaluate(`(${strung})()`);
    drawsOnce(seen, Object.values(stops));
    const whole = seen => { // from its first frame on
      expect(new Set(seen.filter(({ line }) => line.length).map(({ line }) => Math.round(lengthOf(line)))).size).toBe(1);
      return shownAs(seen);
    };
    for (let i = 0; i < 2; i++) { // looked at again, it's simply there
      expect(whole(await frames(page, penned, change(page, "Modify"), 500))).toEqual(["line", "dashes"]);
      expect(whole(await frames(page, penned, change(page, "Cancel"), 700))).toEqual(["dashes", "line"]);
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await button(page, "Modify").click();
    await button(page, "Move Louisburg Square down").click();
    expect(whole(await frames(page, penned, change(page, "Save walk"), 900))).toEqual(["dashes", "line"]);
  });

  test("a stop you add: the line fetches it; the map holds still when it's in sight, and goes to show it once when it isn't", async ({ page }) => {
    await editing(page);
    await button(page, "Remove Louisburg Square").click();
    await page.waitForTimeout(500);
    const add = async name => {
      await page.getByRole("searchbox", { name: "Search places" }).fill(name);
      const found = page.locator(".editor-add-list button", { hasText: name }).first();
      await expect(found).toBeVisible();
      const seen = await frames(page, both(strung, beads), () => found.click(), 1200);
      await expect(page.locator(".editor-undo")).toContainText(`Added ${name}`);
      joins(bead(seen, name));
      return seen;
    };
    await page.getByRole("button", { name: /^Add a stop/ }).click();
    const near = await add("Louisburg Square");
    onTheLine(near, ["Charles Street", "Acorn Street", "Massachusetts State House"]);
    expect(shapes(near).length).toBeGreaterThan(5);
    const far = await add("Old North Church"); // in the North End, nearly a mile away, and on a walk all year
    const before = far[0].stops["Charles Street"], after = far.at(-1).stops["Charles Street"];
    expect(after, "the map has gone").not.toEqual(before);
    expect(steps(far.map(({ stops }) => String(stops["Charles Street"]))), "in one view").toHaveLength(2);
    for (const [x, y] of Object.values(far.at(-1).stops)) { expect(x).toBeGreaterThan(432); expect(x).toBeLessThan(1280); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(720); }
    expect(far.at(-1).line).toHaveLength(5);
  });

  test("numbers: a stop that joins has its pin once the line has set off to it, one that goes fades, the others take their new number in place", async ({ page }) => {
    await editing(page);
    const goes = await frames(page, beads, change(page, "Remove Louisburg Square"), 700), fading = bead(goes, "Louisburg Square", true);
    expect(fading.length, "its picture stays for a moment").toBeGreaterThan(2);
    oneWay(fading.map(pin => pin.seen), .01);
    expect(bead([goes.at(-1)], "Louisburg Square").concat(bead([goes.at(-1)], "Louisburg Square", true))).toEqual([]);
    expect(steps(bead(goes, "Massachusetts State House").map(pin => `${pin.n} ${pin.seen}`))).toEqual(["4 1", "3 1"]);
    joins(bead(await frames(page, beads, change(page, "Undo"), 700), "Louisburg Square"));
  });

  test("while you plan, the line is dashed: not final yet", async ({ page }) => {
    await page.goto("/?walk=acorn-street-photo-walk");
    await expect(button(page, "Start walk")).toBeVisible();
    await expect(page.locator(".route-hit").first()).toBeAttached();
    await expect(page.locator(".route-dashes")).toHaveCount(0);
    await button(page, "Modify").click();
    await expect(page.locator(".route-dashes")).toHaveCount(1);
    expect(await page.locator(".route-dashes").evaluate(line => getComputedStyle(line).strokeDasharray)).toMatch(/^\d/);
    await expect(page.locator(".route-hit"), "there's nothing to open, and the places under it can be tapped").toHaveCount(0);
  });

  test("with Less motion the line, the pins and the rows are simply there", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await editing(page);
    for (const name of ["Remove Louisburg Square", "Undo", "Move Acorn Street down"]) expect(shapes(await frames(page, strung, change(page, name), 500)), name).toHaveLength(2);
  });

  // The line begins on the list, with the places you plan around.
  const NORTH = "Old North Church", PASTRY = "Modern Pastry"; // round the corner from each other: the map has no need to move
  test("a second place you choose: the line runs to it from the first; taken out again, it pulls back", async ({ page }) => {
    await list(page);
    await plan(page, NORTH);
    const row = await found(page, PASTRY, SECOND), comes = (await frames(page, both(strung, beads), () => row.click(), 1200)).filter(({ line }) => line.length);
    const long = comes.map(({ line }) => lengthOf(line)), { line, stops } = comes.at(-1);
    expect(long[0], "it sets off at the first").toBeLessThan(long.at(-1) / 4);
    expect(shapes(comes).length).toBeGreaterThan(5);
    oneWay(long, .5);
    onTheLine(comes, [NORTH]);
    expect(line.map(point => point.map(Math.round))).toEqual([stops[NORTH], stops[PASTRY]].map(point => point.map(Math.round)));
    joins(bead(comes, PASTRY));
    expect(steps(bead(comes, NORTH).map(({ n, seen }) => `${n} ${seen}`))).toEqual(["1 1"]);
    const goes = await frames(page, both(strung, beads), change(page, `Remove ${PASTRY}`), 900), back = goes.map(({ line }) => lengthOf(line));
    expect(shapes(goes).length).toBeGreaterThan(5);
    oneWay(back, .5);
    expect(back.at(-1)).toBe(0);
    onTheLine(goes.filter(({ line }) => line.length), [NORTH]);
    expect(bead(goes, PASTRY, true).length, "its pin fades").toBeGreaterThan(2);
  });

  test("a search while you plan around a place leaves the map with it, on the way there and back", async ({ page }) => {
    await list(page);
    await plan(page, NORTH);
    await page.waitForTimeout(500);
    const was = await page.evaluate(mapAt), field = page.getByRole("searchbox", { name: "Search walks and places" });
    await bring(field);
    await field.fill("Harvard"); // its walks are across the river
    await page.waitForTimeout(700);
    expect(await page.evaluate(mapAt)).toBe(was);
    await page.getByLabel("Clear search").click();
    await page.waitForTimeout(700);
    expect(await page.evaluate(mapAt)).toBe(was);
  });

  test("the first place you choose is a 1 on the map and in the list in the same frame, and its pin comes up where it stands", async ({ page }) => {
    await list(page);
    const row = await found(page, NORTH), said = () => ({ said: document.querySelector("#start-here-title .anchor-badge")?.textContent ?? "" });
    const seen = await frames(page, both(beads, said), () => row.click(), 900);
    for (const { pins, said } of seen) expect(pins.map(pin => pin.n).join()).toBe(said);
    expect(seen.at(-1).said).toBe("1");
    const its = bead(seen, NORTH).map(pin => pin.seen);
    expect(steps(its).length, "it comes up").toBeGreaterThan(3);
    oneWay(its, .01);
  });

  test("a walk looked at and closed again: your places are still joined, and nothing is drawn a second time", async ({ page }) => {
    await list(page);
    await plan(page, NORTH);
    await plan(page, PASTRY, SECOND);
    const [{ line: before }] = await frames(page, strung, () => {}, 50);
    expect(before).toHaveLength(2);
    await suggestion(page).click();
    await expect(button(page, "Start walk")).toBeVisible();
    await page.waitForTimeout(900);
    const seen = await frames(page, both(strung, beads), change(page, "All walks"), 700), back = seen.filter(({ line }) => line.length);
    expect(new Set(back.map(({ line }) => Math.round(lengthOf(line)))).size).toBe(1);
    for (const name of [NORTH, PASTRY]) expect(steps(bead(back, name).map(({ seen }) => seen))).toEqual([1]);
  });

  test("a suggestion you choose runs out from your place, once: each stop's pin comes as the line gets to it, yours stays", async ({ page }) => {
    await list(page);
    await plan(page, NORTH);
    await page.evaluate(() => { document.querySelector(".map-panel .pin").mine = true; });
    const seen = await opened(page, () => suggestion(page).click());
    runsOut(seen, [NORTH]);
    expect(await pin(page, 1).evaluate(el => el.mine), "the same pin").toBe(true);
    // looked at again, it's simply there
    await button(page, "Modify").click();
    await page.waitForTimeout(300);
    const again = (await frames(page, both(penned, beads), change(page, "Cancel"), 700)).filter(({ line }) => line.length);
    expect(new Set(again.map(({ line }) => Math.round(lengthOf(line)))).size).toBe(1);
  });

  test("with two places chosen it goes over their dashes and on to the rest: no gap between the two at any moment", async ({ page }) => {
    await list(page);
    await plan(page, NORTH);
    await plan(page, PASTRY, SECOND);
    const seen = await opened(page, () => suggestion(page).click());
    runsOut(seen, [NORTH, PASTRY]);
    const { stops } = await page.evaluate(`(${strung})()`);
    for (const { line, dashes } of seen) for (const name of [NORTH, PASTRY]) expect(Math.min(...[line, dashes].filter(part => part.length).map(part => offLine(stops[name], part))), name).toBeLessThan(25);
    expect(lengthOf(seen[0].dashes)).toBeGreaterThan(20);
    expect(seen.at(-1).dashes).toEqual([]);
  });

  test("from where you are, its first stop is where the line begins", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 42.3663, longitude: -71.0544 });
    await list(page);
    await button(page, "Near me").click();
    await expect(suggestion(page)).toBeVisible();
    await still(page);
    runsOut(await opened(page, () => suggestion(page).click()), []);
  });

  test("any other walk you open is simply there, whatever you had chosen", async ({ page }) => {
    await list(page);
    const seen = await opened(page, () => page.locator(".route-card").first().click());
    expect(new Set(seen.map(({ line }) => Math.round(lengthOf(line)))).size).toBe(1);
    for (const { pins } of seen) expect(pins.every(pin => pin.seen === 1)).toBe(true);
  });

  test("added to your places, a third goes on their line: the editor opens with it", async ({ page }) => {
    await list(page);
    await plan(page, NORTH);
    await plan(page, PASTRY, SECOND);
    const field = page.locator("input[type=search]").first();
    await bring(field);
    await field.fill("Mike's Pastry");
    await page.locator(".place-results").getByRole("button", { name: "Mike's Pastry" }).first().click();
    const add = page.locator(".place-actions button", { hasText: "Add to walk" });
    await expect(add).toBeVisible();
    await page.waitForTimeout(600);
    const seen = await frames(page, both(strung, beads), () => add.click(), 1200);
    expect(shapes(seen).length).toBeGreaterThan(5);
    expect(seen.at(-1).line).toHaveLength(3);
    joins(bead(seen, "Mike's Pastry"));
  });

  test("with Less motion the places you choose, and the walk they become, are simply joined", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await list(page);
    await plan(page, NORTH);
    const row = await found(page, PASTRY, SECOND);
    expect(shapes((await frames(page, strung, () => row.click(), 900)).filter(({ line }) => line.length))).toHaveLength(1);
    const seen = await opened(page, () => suggestion(page).click());
    expect(new Set(seen.map(({ line }) => Math.round(lengthOf(line)))).size).toBe(1);
  });
});

test.describe("on a phone, where the list covers the map", () => {
  const { defaultBrowserType: _, ...phone } = devices["iPhone 13"];
  test.use(phone);

  test("what you change with the list pulled up, the line does when you can see it: once, as the list comes down", async ({ page }) => {
    await editing(page);
    const remove = button(page, "Remove Louisburg Square"), up = button(page, "Move Massachusetts State House up");
    await bring(remove);
    const covered = await frames(page, strung, async () => { await tap(remove); await page.waitForTimeout(400); await tap(up); }, 700);
    expect(shapes(covered), "nobody can see it, and it waits").toHaveLength(1);
    const seen = await frames(page, strung, () => page.getByRole("button", { name: "Expand or collapse the panel" }).evaluate(el => el.click()), 1500);
    expect(shapes(seen).length).toBeGreaterThan(5);
    expect(seen.at(-1).line).toHaveLength(3);
    onTheLine(seen, ["Charles Street", "Massachusetts State House"]);
    const { line, stops } = seen.at(-1), whole = points => points.map(point => point.map(Math.round));
    expect(whole(line)).toEqual(whole(["Charles Street", "Massachusetts State House", "Acorn Street"].map(name => stops[name])));
  });

  test("a second place you choose in the list: the line runs to it as the map comes back into view, and only then", async ({ page }) => {
    const handle = page.getByRole("button", { name: "Expand or collapse the panel" }), pull = () => handle.evaluate(el => el.click()), up = () => page.evaluate(() => scrollY - document.querySelector(".sheet-peek-mark").offsetTop > 40);
    await list(page);
    await plan(page, "Old North Church");
    const row = await found(page, "Mike's Pastry", SECOND);
    const covered = await frames(page, strung, () => tap(row), 900);
    expect(await up(), "the list is pulled up").toBe(true);
    expect(Math.max(...covered.map(({ line }) => lengthOf(line))), "nobody can see it, and it waits").toBe(0);
    const seen = await frames(page, strung, pull, 1500), lengths = seen.map(({ line }) => lengthOf(line));
    expect(shapes(seen).length).toBeGreaterThan(5);
    oneWay(lengths, .5);
    const { line, stops } = seen.at(-1), whole = points => points.map(point => point.map(Math.round));
    expect(whole(line)).toEqual(whole([stops["Old North Church"], stops["Mike's Pastry"]]));
    await pull(); await still(page);
    expect(await up()).toBe(true);
    expect(shapes(await frames(page, strung, pull, 1200)), "seen once, it's simply there").toHaveLength(1);
  });

  test("with Less motion it doesn't wait", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await editing(page);
    await bring(button(page, "Remove Louisburg Square"));
    await tap(button(page, "Remove Louisburg Square"));
    await page.waitForTimeout(100);
    expect((await page.evaluate(`(${strung})()`)).line).toHaveLength(3);
  });
});
