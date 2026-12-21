import AxeBuilder from "@axe-core/playwright";
import { fakeSupabase } from "./fake-supabase.mjs";
import { test, expect } from "./test.mjs";

// The logo and its opening (app/logo.jsx): in the page's first HTML, still for less motion, gone once the app is here.
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const noScripts = page => page.route(/\/_next\/.*\.js/, route => route.abort()); // the app never arrives: only what the HTML and CSS do
const logo = page => page.locator(".opening").getByRole("img", { name: "ontheway" });
const line = page => page.locator(".opening .logo-line").evaluate(el => ({
  offset: Number.parseFloat(getComputedStyle(el).strokeDashoffset) || 0, moving: el.getAnimations().length,
}));

for (const scheme of ["light", "dark"]) test(`the logo draws itself before the app has loaded, ${scheme}`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: scheme });
  await noScripts(page);
  await page.goto("/");
  await expect(logo(page)).toBeVisible();
  // the strip an iPhone colours its status bar from (e2e/theme.spec.mjs) is the opening's own shade, and over it
  expect(await page.evaluate(() => {
    const strip = getComputedStyle(document.querySelector(".status-edge")), opening = getComputedStyle(document.querySelector(".opening"));
    return [strip.backgroundColor === opening.backgroundColor, Number(strip.zIndex) > Number(opening.zIndex)];
  })).toEqual([true, true]);
  const at = ms => page.evaluate(t => { for (const a of document.querySelector(".opening").getAnimations({ subtree: true })) { a.pause(); a.currentTime = t; } }, ms);
  const drawn = [];
  for (const ms of [120, 450, 800, 1200, 1500, 1800]) {
    await at(ms);
    drawn.push((await line(page)).offset);
    await shot(page, `opening-${scheme}-${ms}`);
  }
  expect(drawn, "always forward, first to last").toEqual([...drawn].sort((a, b) => b - a));
  expect(drawn[0]).toBeGreaterThan(.8);
  expect(drawn.at(-1)).toBe(0);
});

for (const how of ["the phone's setting", "Settings"]) test(`less motion (${how}): the finished logo, from the first paint`, async ({ page }) => {
  if (how === "Settings") await page.addInitScript(() => localStorage.setItem("routable.motion.v1", "reduce"));
  else await page.emulateMedia({ reducedMotion: "reduce" });
  await noScripts(page);
  await page.goto("/");
  await expect(logo(page)).toBeVisible();
  expect(await line(page)).toEqual({ offset: 0, moving: 0 });
  await expect(page.locator(".opening .logo-word")).toHaveCSS("opacity", "1");
});

test("the opening never holds the app back: a tap works the moment the app is there", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    // the first moment "See the walks" exists: is the opening already letting taps through, however much was drawn?
    new MutationObserver((_, watch) => {
      const button = [...document.querySelectorAll("button")].find(el => el.textContent === "See the walks");
      if (!button) return;
      watch.disconnect();
      requestAnimationFrame(() => {
        const opening = document.querySelector(".opening");
        window.__opening = !opening || getComputedStyle(opening).pointerEvents;
      });
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  expect(await page.evaluate(() => window.__opening)).toBe("none");
  await expect(page.locator(".opening")).toHaveCount(0);
});

test("the welcome logo finishes the line, and passes accessibility checks in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await expect(page.locator(".opening")).toHaveCount(0);
    await expect.poll(() => page.locator(".brand .logo-line").evaluate(el => el.getAnimations().some(a => a.playState === "running"))).toBe(false);
    await expect(page.getByRole("img", { name: "ontheway" })).toHaveCount(1);
    await shot(page, `welcome-${scheme}`);
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  }
});

test("a walk you make draws itself on the map once; less motion shows it whole", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  for (const reducedMotion of ["no-preference", "reduce"]) {
    await page.emulateMedia({ reducedMotion });
    await page.getByRole("button", { name: "Modify" }).click();
    await page.getByRole("button", { name: /^Remove / }).last().click(); // saving needs a change
    await page.locator("#sheet .plan-bar button").last().click();
    const made = page.locator(".route-made");
    await expect(made).toHaveCount(1);
    expect(await made.evaluate(el => getComputedStyle(el).animationName)).toBe(reducedMotion === "reduce" ? "none" : "thread-draw");
    await shot(page, `made-${reducedMotion}`);
  }
});

test("every icon the page and the manifest name is there, at the size it says", async ({ page, request }) => {
  await page.goto("/");
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.icons.map(icon => icon.purpose ?? "any")).toEqual(expect.arrayContaining(["any", "maskable", "monochrome"]));
  const head = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"]').evaluateAll(links => links.map(link => ({ src: link.getAttribute("href"), sizes: link.sizes.value })));
  for (const { src, sizes } of [...manifest.icons, ...head]) {
    const answer = await request.get(src);
    expect(answer.status(), src).toBe(200);
    if (src.startsWith("/favicon.ico")) { // Playwright drops pages' own favicon requests: read its size from the file
      const [width, height] = (await answer.body()).subarray(6, 8);
      expect(`${width}x${height}`).toBe(sizes);
      continue;
    }
    const size = await page.evaluate(async url => { const image = new Image(); image.src = url; await image.decode().catch(() => { throw new Error(`can't draw ${url}`); }); return `${image.naturalWidth}x${image.naturalHeight}`; }, src);
    if (/^\d+x\d+$/.test(sizes ?? "")) expect(size, src).toBe(sizes);
  }
});
