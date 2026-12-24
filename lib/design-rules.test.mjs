// Checks for the code-matchable rules in DESIGN.md (Copy, Motion). If one fails, fix the code, or update
// DESIGN.md first if the rule itself has changed.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

const appDir = new URL("../app/", import.meta.url);
const OLD_NAMES = /\b(plans?|excursions?|outings?)\b/i;
const INTERNAL_VALUES = new Set(["Logged excursion"]); // stored category value, never shown as copy

const withoutComments = source => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");

// Text a person can read: JSX text nodes, and quoted strings that read like a sentence or a label.
function visibleText(source) {
  const code = withoutComments(source);
  const found = [];
  for (const [, text] of code.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) if (!/[;=()[\]]/.test(text)) found.push(text.trim()); // skip code caught between => and <
  for (const [, before, , text] of code.matchAll(/(\w+=)?(["'`])((?:(?!\2)[^\n])* (?:(?!\2)[^\n])*)\2/g)) {
    if (before === "className=" || text.includes("${")) continue;
    found.push(text.trim());
  }
  return found.filter(text => !INTERNAL_VALUES.has(text));
}

test("user-visible copy says 'walk', never plan, excursion or outing (DESIGN.md › Copy)", async () => {
  const offenders = [];
  for (const name of (await readdir(appDir)).filter(file => file.endsWith(".jsx"))) {
    const source = await readFile(new URL(name, appDir), "utf8");
    for (const text of visibleText(source)) if (OLD_NAMES.test(text)) offenders.push(`${name}: "${text}"`);
  }
  assert.deepEqual(offenders, []);
});

// "routable" lives on only in names nobody reads: class names, storage keys, calendar ids.
test("the app calls itself ontheway, all lowercase, and never says 'on ontheway' (DESIGN.md › Copy)", async () => {
  const offenders = [];
  for (const dir of [appDir, new URL("./", import.meta.url)]) {
    for (const name of (await readdir(dir)).filter(file => /\.(jsx?|mjs)$/.test(file) && !file.endsWith(".test.mjs"))) {
      const code = withoutComments(await readFile(new URL(name, dir), "utf8"));
      for (const [line] of code.matchAll(/.*(?:\bRoutable\b|>routable|Ontheway|OnTheWay|\bon ontheway\b).*/g)) offenders.push(`${name}: ${line.trim().slice(0, 120)}`);
    }
  }
  assert.deepEqual(offenders, []);
});

// F6 (durability spec, 2026-12-19): white on the dark theme's light danger red is 2.0:1. A danger fill takes --on-ink,
// which flips with the theme, so its text holds 4.5:1 in light and dark.
test("danger fills use --on-ink text, at 4.5:1 or more in light and dark (DESIGN.md › Color)", async () => {
  const css = await readFile(new URL("styles.css", appDir), "utf8");
  const fills = cssRules(css).filter(rule => /background(-color)?\s*:\s*var\(--danger\)/.test(rule.body) && !/:hover/.test(rule.selector));
  assert.ok(fills.length > 0);
  assert.deepEqual(fills.filter(rule => !/(^|;)\s*color\s*:\s*var\(--on-ink\)/.test(rule.body)).map(rule => rule.selector), []);
  const token = (block, name) => new RegExp(`${block}\\s*\\{[^}]*--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(css)?.[1];
  const luminance = hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  for (const block of [":root", ':root\\[data-theme="dark"\\]']) {
    const [text, fill] = [token(block, "on-ink"), token(block, "danger")];
    assert.ok(text && fill, block);
    assert.ok(contrast(text, fill) >= 4.5, `${block}: ${text} on ${fill} is ${contrast(text, fill).toFixed(1)}:1`);
  }
});

// Errors thrown in lib/ reach the screen through friendlyError, so they follow the same copy rule.
const DEVELOPER_ERRORS = new Set(["routes.json must contain a plans array."]); // a broken data file, not something a person did
test("errors people read from lib/ say 'walk', never plan, excursion or outing (DESIGN.md › Copy)", async () => {
  const libDir = new URL("./", import.meta.url);
  const offenders = [];
  for (const name of (await readdir(libDir)).filter(file => file.endsWith(".mjs") && !file.endsWith(".test.mjs"))) {
    const source = await readFile(new URL(name, libDir), "utf8");
    for (const [, , text] of source.matchAll(/new Error\((["'`])((?:(?!\1).)*)\1/g)) {
      if (OLD_NAMES.test(text) && !DEVELOPER_ERRORS.has(text)) offenders.push(`${name}: "${text}"`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("the Log page calls them photos, never images (review 2026-12-19, L5)", async () => {
  const offenders = visibleText(await readFile(new URL("log-page.jsx", appDir), "utf8")).filter(text => /\bimages?\b/i.test(text));
  assert.deepEqual(offenders, []);
});

test("End's confirm is a plain verb, not a question (DESIGN.md › Copy: buttons are a verb)", async () => {
  const source = await readFile(new URL("plan-detail.jsx", appDir), "utf8");
  // the panel says what's kept, and its buttons are verbs (durability spec §9.1); it replaced the two-tap End button
  const [, title, action, stay] = source.match(/<ConfirmStep calm title="([^"]+)" text=\{ending\.words\} action="([^"]+)" stay="([^"]+)"/);
  assert.deepEqual([title, action, stay], ["End the walk here", "End walk", "Keep walking"]);
});

// Every rule in the stylesheet with the at-rules (@media …) it sits inside.
function cssRules(css) {
  const rules = [];
  const stack = [];
  let buffer = "";
  for (const char of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (char === "{") {
      const prelude = buffer.trim();
      buffer = "";
      if (prelude.startsWith("@")) stack.push(prelude);
      else stack.push({ selector: prelude, body: "" });
    } else if (char === "}") {
      const top = stack.pop();
      if (top && typeof top === "object") {
        top.body = buffer;
        rules.push({ ...top, within: stack.filter(item => typeof item === "string") });
      }
      buffer = "";
    } else buffer += char;
  }
  return rules;
}

test("motion uses the shared curves and gated hovers (DESIGN.md › Motion)", async () => {
  const rules = cssRules(await readFile(new URL("styles.css", appDir), "utf8"));
  const weakEasing = rules.filter(rule => /transition[^;]*\btransform\s+(?:[\d.]+m?s|var\(--dur-[a-z]+\))\s+ease(-in|-in-out)?\b/.test(rule.body))
    .map(rule => rule.selector);
  const ungatedHover = rules.filter(rule => rule.selector.includes(":hover") && /\btransform\s*:(?!\s*none)/.test(rule.body)
    && !rule.within.some(at => /hover:\s*hover/.test(at))).map(rule => rule.selector);
  assert.deepEqual(weakEasing, [], "transform transitions must use var(--ease-out) or var(--ease-drawer)");
  assert.deepEqual(ungatedHover, [], "hover motion must sit inside @media (hover: hover) and (pointer: fine)");
});

// A browser sorts `.a, .b {}` by class and looks at it only where it can fit. A rule whose last part is one :is() or :where()
// of several is tried on every element each time styles are worked out, and the tap that caused it waits: on 22 Dec 2026
// twenty-four of them had made that half as long again. Behind :active it stops at once, so the press keeps its short lists.
test("no rule ends in a list that is tried on every element of the page (DESIGN.md › Motion)", async () => {
  const outside = (text, stop) => { // splits where `stop` stands outside brackets
    const parts = [""];
    let depth = 0;
    for (const char of text) {
      if (/[([]/.test(char)) depth++;
      if (/[)\]]/.test(char) && --depth < 0) break; // the end of the list it stands in
      if (!depth && stop.test(char)) parts.push(""); else parts[parts.length - 1] += char;
    }
    return parts.filter(part => part.trim());
  };
  const rules = cssRules(await readFile(new URL("styles.css", appDir), "utf8"));
  const wide = rules.flatMap(rule => outside(rule.selector, /,/)).filter(selector => {
    const [, list] = /^:(?:is|where)\((.*)/s.exec(outside(selector, /[\s>+~]/).at(-1)) ?? [];
    return list && outside(list, /,/).length > 1;
  });
  assert.deepEqual(wide.map(selector => selector.trim()), [], "write the list out: `.a, .b {}`");
});

// The duration and curve tokens on :root are what app/motion.js hands to code that animates from JavaScript.
test("JavaScript motion uses the same durations and curves as the stylesheet (DESIGN.md › Motion)", async () => {
  const css = await readFile(new URL("styles.css", appDir), "utf8");
  const { DUR, EASE } = await import("../app/motion.js");
  const token = name => new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim();
  assert.equal(`${DUR.answer}ms`, token("dur-answer"));
  assert.equal(`${DUR.quick}ms`, token("dur-quick"));
  assert.equal(`${DUR.base}ms`, token("dur-base"));
  assert.equal(`${DUR.moderate}ms`, token("dur-moderate"));
  assert.equal(`${DUR.large}ms`, token("dur-large"));
  assert.equal(`${DUR.map}ms`, token("dur-map"));
  assert.equal(`${DUR.moment}ms`, token("dur-moment"));
  assert.equal(`${DUR.exit}ms`, token("dur-exit"));
  assert.equal(EASE.out, token("ease-out"));
  assert.equal(EASE.inOut, token("ease-in-out"));
  assert.equal(EASE.drawer, token("ease-drawer"));
});

// :root holds the light values; :root[data-theme="…"] blocks hold another theme's values for the same tokens.
const tokenBlock = selector => /^:root(\[data-theme="[a-z]+"\])?$/.test(selector);

test("colors and font sizes come from the tokens on :root (DESIGN.md › Tokens)", async () => {
  const rules = cssRules(await readFile(new URL("styles.css", appDir), "utf8")).filter(rule => !tokenBlock(rule.selector));
  const rawHex = rules.filter(rule => /#[0-9a-f]{3,8}\b/i.test(rule.body)).map(rule => rule.selector);
  const sizes = rules.flatMap(rule => [...rule.body.matchAll(/font-size\s*:\s*([^;]+)/g)].map(match => [rule.selector, match[1].trim()]));
  const shorthands = rules.flatMap(rule => [...rule.body.matchAll(/(?:^|;)\s*font\s*:\s*([^;]+)/g)].map(match => [rule.selector, match[1].trim()]));
  // a size is a token, a clamp between two tokens, inherit, or (in the font shorthand) absent
  const tokenSize = value => /^(inherit|var\(--text-[a-z0-9]+\)|clamp\(var\(--text-[a-z0-9]+\),\s*[\d.]+vw,\s*var\(--text-[a-z0-9]+\)\))$/.test(value);
  const rawSizes = sizes.filter(([, value]) => !tokenSize(value)).map(([selector, value]) => `${selector}: ${value}`);
  const rawShorthands = shorthands.filter(([, value]) => value !== "inherit" && /\d(px|rem|em|%)/.test(value))
    .map(([selector, value]) => `${selector}: ${value}`);
  assert.deepEqual(rawHex, [], "use a color token (var(--ink), var(--route) …) instead of a hex value");
  assert.deepEqual([...rawSizes, ...rawShorthands], [], "use a type token (var(--text-xs) … var(--text-2xl))");
});

test("type floor: no on-screen size under 13px and no tracked all-caps labels (DESIGN.md › Type)", async () => {
  const css = await readFile(new URL("styles.css", appDir), "utf8");
  const xs = Number(css.match(/--text-xs:\s*([\d.]+)rem/)[1]) * 16;
  assert.ok(xs >= 13, `--text-xs is ${xs}px`);
  assert.doesNotMatch(css, /text-transform:\s*uppercase/, "labels are sentence case");
});

test("copy: no question headings or labels, no exclamation marks (DESIGN.md › Copy)", async () => {
  const offenders = [];
  for (const name of (await readdir(appDir)).filter(file => file.endsWith(".jsx"))) {
    const source = await readFile(new URL(name, appDir), "utf8");
    for (const [tag] of source.matchAll(/<(h[1-6]|legend|label)[^>]*>[^<{]*[?!]\s*</g)) offenders.push(`${name}: ${tag}`);
  }
  assert.deepEqual(offenders, []);
});

test("storage: what's kept here is 'in this browser', or 'on this phone' on a phone, never 'this device' (DESIGN.md › Copy)", async () => {
  const offenders = [];
  for (const name of (await readdir(appDir)).filter(file => file.endsWith(".jsx"))) {
    const source = await readFile(new URL(name, appDir), "utf8");
    for (const text of visibleText(source)) if (/\bthis device\b/i.test(text)) offenders.push(`${name}: "${text}"`);
  }
  assert.deepEqual(offenders, []);
});

// The founder's rule: do not create false social proof. "Popular" rests on completedUsers > 0 (lib/popular.mjs): one
// finish by anyone, test traffic included. Copy says what the data is, never that people like or flock to a walk.
test("no claims of popularity: never 'popular', 'lots of people' or 'people like most' (DESIGN.md › Walking)", async () => {
  const offenders = [];
  for (const name of (await readdir(appDir)).filter(file => file.endsWith(".jsx"))) {
    const source = await readFile(new URL(name, appDir), "utf8");
    for (const text of visibleText(source)) if (/(^|[^-\w])popular\b|lots of people|people (like|love)|like most|trending/i.test(text)) offenders.push(`${name}: "${text}"`);
  }
  assert.deepEqual(offenders, []);
});

test("every dark token is a light token too: dark mode re-values roles, it never adds a second language (DESIGN.md › Color)", async () => {
  const rules = cssRules(await readFile(new URL("styles.css", appDir), "utf8"));
  const names = body => new Set([...body.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(match => match[1]));
  const light = names(rules.find(rule => rule.selector === ":root").body);
  const dark = rules.find(rule => rule.selector === ':root[data-theme="dark"]');
  assert.ok(dark, "a dark token block exists");
  assert.deepEqual([...names(dark.body)].filter(name => !light.has(name)), []);
});

// Finds and Your Boston count only what you did: never "2 of 4 finds", "missed", a percentage or what's "left".
test("finds, finish card and Your Boston never show a denominator, a miss or what's remaining (DESIGN.md › Walking)", async () => {
  const offenders = [];
  for (const name of ["walk-moments.jsx", "profile.jsx", "plan-detail.jsx", "feed.jsx", "nav-banner.jsx", "plan-editor.jsx", "page.jsx"]) {
    const source = await readFile(new URL(name, appDir), "utf8");
    for (const line of source.split("\n")) {
      if (line.trim().startsWith("//")) continue;
      // "{a} of {b}", "${a} of ${b}" and "{a}/{b}" counts: any denominator a person reads, not only finds
      if (/\}\s*of\s*\$?\{[^}]*(length|total|max|count|finds|areas|colors|neighborhoods)/i.test(line) || /\/\$\{[^}]*finds/.test(line)
        || /\}\s*\/\s*\{[^}]*(length|total|max)/i.test(line)) offenders.push(`${name}: ${line.trim()}`);
    }
    for (const text of visibleText(source)) if (/\b(missed|remaining|left to find|still to find)\b|\d+%/i.test(text)) offenders.push(`${name}: "${text}"`);
  }
  assert.deepEqual(offenders, []);
});

// One that doesn't exist says nothing: the declaration is simply dropped, and the text takes the size of what's around it.
test("every variable the stylesheet uses exists, or is set by a script", async () => {
  const css = (await readFile(new URL("styles.css", appDir), "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
  const scripts = (await Promise.all((await readdir(appDir)).filter(file => /\.jsx?$/.test(file)).map(file => readFile(new URL(file, appDir), "utf8")))).join("");
  const missing = new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name).filter(name => !new RegExp(`(^|[;{\\s])${name}\\s*:`).test(css) && !scripts.includes(`"${name}"`)));
  assert.deepEqual([...missing], []);
});

// Done is always the walked green, in the stepper as on the map; a hearted walk keeps its rose ring and heart, never a rose "done".
test("finished stops are never filled with the favorite rose (DESIGN.md › Color: walked green wins)", async () => {
  const rules = cssRules(await readFile(new URL("styles.css", appDir), "utf8"));
  const offenders = rules.filter(rule => /(\.done|is-done)\b/.test(rule.selector) && /background(-color)?\s*:\s*var\(--favorite\)/.test(rule.body))
    .map(rule => rule.selector);
  assert.deepEqual(offenders, []);
});

// Screens spec AC-40 (2026-12-20): what the app sends its team is "usage data", never claimed anonymous (a walk you made
// can be traced to its stops); something the app can't check is "saved", never correct, verified or valid.
test("usage data is never called anonymous, and a code the app can't check is never correct or verified (DESIGN.md › Copy)", async () => {
  const offenders = [];
  for (const name of ["usage.jsx", "page.jsx", "profile.jsx"]) {
    const source = await readFile(new URL(name, appDir), "utf8");
    for (const text of visibleText(source).filter(text => name === "usage.jsx" || /usage data/i.test(text)))
      if (/(?<!isn’t )anonymous|\bthis device\b|\b(verified|correct|valid)\b|[a-z]!(\s|$)/i.test(text)) offenders.push(`${name}: "${text}"`);
  }
  assert.deepEqual(offenders, []);
});
