import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { THEME_KEY, THEME_SCRIPT, readChoice, resolveTheme } from "./theme.mjs";

test("an explicit choice wins; System follows the phone", () => {
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("sepia", true), "dark", "an unknown value is treated as System");
});

test("blocked or junk storage falls back to System", () => {
  assert.equal(readChoice({ getItem: () => { throw new Error("SecurityError"); } }), "system");
  assert.equal(readChoice({ getItem: () => "sepia" }), "system");
  assert.equal(readChoice({ getItem: key => key === THEME_KEY ? "dark" : null }), "dark");
});

test("the first-paint script resolves the same way, and survives blocked storage", () => {
  const run = (saved, dark, blocked = false) => {
    const root = { dataset: {}, style: {} };
    vm.runInNewContext(THEME_SCRIPT, {
      localStorage: { getItem: () => { if (blocked) throw new Error("blocked"); return saved; } },
      matchMedia: () => ({ matches: dark }),
      document: { documentElement: root },
    });
    return root.dataset.theme;
  };
  assert.equal(run("dark", false), "dark");
  assert.equal(run("light", true), "light");
  assert.equal(run(null, true), "dark");
  assert.equal(run(null, false, true), "light");
  assert.equal(run(null, true, true), "dark");
});
