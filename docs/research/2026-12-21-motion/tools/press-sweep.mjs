// Which controls answer a finger, and which stay still. Forces :active on every visible control and on what holds it, as a
// real press does (Chrome DevTools protocol), and asks four things: does anything change, does the change ease or jump, can it be seen, and can its words
// still be read. Usage: node press-sweep.mjs [base url] [out.json] [recipe.css] [less] [dark]
// With a recipe, the open page is edited the way the specification asks (nothing on disk changes): the app's own :active
// rules go, and a control's own transition gets var(--press-ease) where it had `transform`.
import { readFileSync, writeFileSync } from "node:fs";
import { launch, openPage } from "./motion-recorder.mjs";
import { COMPLETIONS } from "./seed.mjs";

const base = process.argv[2] ?? "http://localhost:3037", out = process.argv[3], recipe = process.argv[4]?.endsWith(".css") && readFileSync(process.argv[4], "utf8"), less = process.argv.includes("less"), dark = process.argv.includes("dark");
const PROPS = ["transform", "scale", "background-image", "background-color", "box-shadow", "border-top-color", "color", "opacity", "filter"];
const CONTROL = "button, a[href], [role=button], select, label.chip, summary";
const NOON = (() => { const d = new Date(); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() !== 6); d.setUTCHours(17, 0, 0, 0); return d; })();

async function sweep(page, screen) {
  if (recipe) {
    await page.evaluate(() => {
      const walk = owner => { for (let i = owner.cssRules.length - 1; i >= 0; i--) { const rule = owner.cssRules[i]; if (rule.selectorText?.includes(":active") && rule.selectorText !== ".map:active") owner.deleteRule(i); else if (rule.cssRules?.length && !rule.selectorText) walk(rule); } };
      for (const sheet of document.styleSheets) walk(sheet); });
    for (const selector of await page.evaluate(control => { const done = []; // the control's own transitions
      const walk = owner => { for (const rule of owner.cssRules) { const own = rule.style?.getPropertyValue("transition"); if (rule.cssRules?.length && !rule.selectorText) walk(rule);
        else if (own && own !== "none" && !own.includes("--press-ease") && !/:(after|before|:)/.test(rule.selectorText) && [...document.querySelectorAll(rule.selectorText.replace(/:hover|:focus-visible/g, ""))].some(el => el.matches(control + ", .activity-open"))) {
          const rest = own.split(/,(?![^(]*\))/).map(part => part.trim()).filter(part => !/^(transform|scale|filter) /.test(part)); rule.style.setProperty("transition", ["var(--press-ease)", ...rest].join(", ")); done.push(rule.selectorText); } } };
      for (const sheet of document.styleSheets) walk(sheet); return done; }, CONTROL)) edited.add(selector);
    await page.addStyleTag({ content: recipe });
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  await page.evaluate(control => { let n = 0; for (const el of document.querySelectorAll(control)) {
    const box = el.getBoundingClientRect(); if (box.width > 8 && box.height > 8 && !el.disabled && getComputedStyle(el).visibility !== "hidden" && !el.closest("nextjs-portal, .api-monitor, [inert]")) el.dataset.sweep = ++n; } }, CONTROL);
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "[data-sweep]" });
  const above = await page.evaluate(() => { let n = 0; return [...document.querySelectorAll("[data-sweep]")].map(el => { const up = []; for (let e = el.parentElement; e && e !== document.body && up.length < 4; e = e.parentElement) up.push(e.dataset.up ??= String(++n)); return up; }); });
  const order = await page.evaluate(() => [...document.querySelectorAll("[data-up]")].map(e => e.dataset.up)), upIds = (await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "[data-up]" })).nodeIds;
  const names = await page.evaluate(() => [...document.querySelectorAll("[data-sweep]")].map(el => el.classList.length ? `${el.localName}.${[...el.classList].join(".")}` : `${el.localName} in .${el.parentElement.closest("[class]").classList[0]}`));
  const holders = above.map(up => up.map(key => upIds[order.indexOf(key)]));
  const look = nodeId => cdp.send("CSS.getComputedStyleForNode", { nodeId }).then(({ computedStyle }) => Object.fromEntries(computedStyle.filter(item => PROPS.includes(item.name)).map(item => [item.name, seen(item.value)])));
  const seen = value => value === "1" || /^linear-gradient\(rgba\(\d+, \d+, \d+, 0\)/.test(value) ? "none" : value; // full size and a clear tint: nothing to see
  const force = (at, on) => Promise.all([nodeIds[at], ...holders[at]].map(nodeId => cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: on ? ["active"] : [] })));
  // First with its transitions running, slowed so they can be caught: which properties ease?
  await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: .02 });
  const easing = []; for (const i of nodeIds.keys()) { await force(i, true);
    easing.push(await page.evaluate(n => { const el = document.querySelector(`[data-sweep="${n}"]`), up = []; for (let e = el.parentElement; e && e !== document.body && up.length < 4; e = e.parentElement) up.push(e); return [...[el, ...el.querySelectorAll("*")].slice(0, 7), ...up].flatMap(e => e.getAnimations().filter(a => a.transitionProperty).map(a => a.transitionProperty)); }, i + 1)); await force(i, false); }
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 });
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important}" }); // then the end state
  const rows = [];
  for (const [at, nodeId] of nodeIds.entries()) {
    const kids = await cdp.send("DOM.querySelectorAll", { nodeId, selector: "*" }).then(r => r.nodeIds.slice(0, 6));
    const before = await Promise.all([nodeId, ...kids, ...holders[at]].map(look)), rest = await page.evaluate(paint, at + 1);
    await force(at, true);
    const after = await Promise.all([nodeId, ...kids, ...holders[at]].map(look)), down = await page.evaluate(paint, at + 1);
    await force(at, false);
    const changed = [...new Set(before.flatMap((style, i) => PROPS.filter(p => style[p] !== after[i][p])))];
    const jumps = changed.filter(p => !easing[at].includes(p) && !(p === "border-top-color" && easing[at].some(e => e.startsWith("border")))); // border colours are named by side
    const shade = Math.round(10 * Math.max(...rest.grounds.map((a, i) => Math.hypot(...a.map((v, j) => v - (down.grounds[i] ?? a)[j]))))) / 10; // CIELAB: about 2 is the least an eye can tell apart
    rows.push({ screen, jumps, shade, gives: Math.round(10 * Math.max(...rest.sizes.map((size, i) => size - down.sizes[i]))) / 10, words: down.words, was: rest.words, control: names[at], changed });
  }
  await page.evaluate(() => { for (const el of document.querySelectorAll("[data-sweep], [data-up]")) { delete el.dataset.sweep; delete el.dataset.up; } });
  await cdp.detach();
  return rows;
}

// Runs in the page: the colour behind the control and behind each thing in it, its size on screen, and its least readable words.
function paint(n) {
  const el = document.querySelector(`[data-sweep="${n}"]`), rgba = text => { const v = (text.match(/[\d.]+/g) ?? []).map(Number); return text.startsWith("color(srgb") ? [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1] : [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0, v[3] ?? (v.length ? 1 : 0)]; };
  const over = (top, under) => { const a = top[3] + under[3] * (1 - top[3]); return a ? [0, 1, 2].map(i => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a) : [0, 0, 0, 0]; };
  const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, lum = c => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
  // What the screen shows at a node: `ink` on its own ground, through every filter and fade above it.
  const shown = (node, ink = [0, 0, 0, 0]) => { let c = ink; for (let e = node; e; e = e.parentElement) { const s = getComputedStyle(e), k = Number(s.filter.match(/brightness\(([\d.]+)\)/)?.[1] ?? 1); const disk = s.backgroundImage.match(/^radial-gradient\(.*?(rgba?\([^)]*\))/); if (disk) c = over(c, rgba(disk[1])); c = over(c, rgba(s.backgroundColor)); c = [...c.slice(0, 3).map(v => Math.min(255, v * k)), c[3] * s.opacity]; } return over(c, [255, 255, 255, 1]); };
  const picture = e => e.localName === "img" || (e.localName === "svg" && e.getBoundingClientRect().width > 60) ? [128, 128, 128, 1] : undefined; // a picture hides what is behind it
  const lab = c => { const [r, g, b] = c.slice(0, 3).map(lin), f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const all = [el, ...el.querySelectorAll("*")].slice(0, 40).filter(e => getComputedStyle(e).display !== "none" && e.getClientRects().length), says = all.filter(e => [...e.childNodes].some(t => t.nodeType === 3 && t.data.trim()) && !/^(option|style)$/i.test(e.tagName) && getComputedStyle(e).clipPath === "none" && e.getBoundingClientRect().width > 2);
  const read = says.map(e => { const [a, b] = [lum(shown(e, rgba(getComputedStyle(e).color))), lum(shown(e))]; return { ratio: Math.round(100 * (Math.max(a, b) + .05) / (Math.min(a, b) + .05)) / 100, text: e.textContent.trim().slice(0, 24), photo: Boolean(e.closest(".route-card-media, .walk-hero, .walk-hero-open")) }; }).filter(w => !w.photo).sort((a, b) => a.ratio - b.ratio)[0];
  return { grounds: all.map(e => lab(shown(e, picture(e)))), sizes: all.slice(0, 3).map(e => { const box = e.getBoundingClientRect(); return Math.max(box.width, box.height); }), words: read ?? null };
}

const edited = new Set(), browser = await launch(), rows = [];
const setup = async page => {
  await page.clock.setFixedTime(NOON);
  await page.addInitScript(completions => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions, ranking: [] })); }, COMPLETIONS);
};
const visit = async (name, url, steps) => {
  const { page, context } = await openPage(browser, { base, setup, context: { geolocation: { latitude: 42.3601, longitude: -71.0589 }, permissions: ["geolocation"], ...less && { reducedMotion: "reduce" }, ...dark && { colorScheme: "dark" } } });
  page.setDefaultTimeout(8000);
  try { await page.goto(url); await page.locator(".opening").waitFor({ state: "hidden" }).catch(() => {}); await page.waitForTimeout(600); await steps?.(page); await page.waitForTimeout(700); rows.push(...await sweep(page, name)); }
  catch (failure) { console.error(`${name}: ${failure.message.split("\n")[0]}`); }
  await context.close();
};
const nav = (page, name) => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name, exact: true }).click();
await Promise.all([
  visit("Find a walk", "/"),
  visit("Filters open", "/", page => page.getByRole("button", { name: /^Filters/ }).click()),
  visit("Suggested walks", "/", async page => { await page.getByRole("button", { name: "Near me" }).click(); await page.locator(".start-here ul button").first().waitFor(); }),
]);
await Promise.all([
  visit("A walk", "/?walk=esplanade-sunset-loop"),
  visit("Editing", "/?walk=esplanade-sunset-loop", page => page.getByRole("button", { name: "Modify" }).click()),
  visit("Walking", "/?walk=esplanade-sunset-loop", page => page.getByRole("button", { name: "Start walk" }).click()),
]);
await Promise.all([
  visit("Place card", "/?walk=esplanade-sunset-loop", async page => { await page.locator(".plan-stop button").first().click(); await page.locator("dialog.place-profile[open]").waitFor(); }),
  visit("Me", "/", page => nav(page, "Me")),
  visit("Settings", "/", page => nav(page, "Settings")),
]);
await browser.close();
const kinds = new Map();
for (const row of rows) { const key = row.control + (row.changed.length ? "" : " silent"), was = kinds.get(key); if (!was) { kinds.set(key, { ...row, screens: [row.screen], count: 1 }); continue; }
  was.count++; was.screens = [...new Set([...was.screens, row.screen])]; was.changed = [...new Set([...was.changed, ...row.changed])]; was.jumps = [...new Set([...was.jumps, ...row.jumps])];
  was.shade = Math.min(was.shade, row.shade); if (row.words && (!was.words || row.words.ratio < was.words.ratio)) { was.words = row.words; was.was = row.was; } }
const list = [...kinds.values()].map(({ screen, ...kind }) => kind), say = (title, some, tell) => { console.log(`\n${some.length} ${title}`); for (const k of some) console.log(`  ${k.control.slice(0, 58).padEnd(58)} ×${String(k.count).padEnd(4)} ${tell(k)}`); };
console.log(`${list.length} kinds of control, ${rows.length} controls, on 9 screens${less ? ", Less motion" : ""}${dark ? ", night" : ""}${recipe ? ", with the recipe" : ", as the app is"}`);
say("do nothing when pressed", list.filter(k => !k.changed.length), k => k.screens.join(", "));
say("change without easing", list.filter(k => k.jumps.length), k => k.jumps.join(", "));
say("change too little to see (under 1 px and under 2 of colour)", list.filter(k => k.changed.length && k.gives < 1 && k.shade < 2), k => `${k.gives} px, ${k.shade}`);
say("have words under 4.5:1 while pressed", list.filter(k => k.words?.ratio < 4.5), k => `${k.words.ratio} (${k.was?.ratio} at rest) "${k.words.text}"`);
say("shrink", list.filter(k => k.gives > 0), k => `${k.gives} px`);
if (recipe) console.log(`\n${edited.size} rules had a transition of their own: ${[...edited].join(" · ")}`);
if (out) writeFileSync(out, JSON.stringify(list, null, 1));
