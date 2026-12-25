import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./release.mjs", import.meta.url));
/** The script in a folder of its own: with or without the list, and the switches as a file or as the environment. */
async function run({ list = true, licences = list, file = "", env = {} }) {
  const cwd = mkdtempSync(join(tmpdir(), "release-"));
  for (const folder of ["public/places", "out/places/names", "out/city"]) mkdirSync(join(cwd, folder), { recursive: true });
  writeFileSync(join(cwd, "out/city/middle.json"), "{}");
  if (list) for (const folder of ["public/places", "out/places"]) writeFileSync(join(cwd, folder, "boston.json"), "{}");
  if (licences) writeFileSync(join(cwd, "public/places/LICENSES.txt"), "the licences");
  if (file) writeFileSync(join(cwd, ".env.production"), file);
  const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("NEXT_PUBLIC_")));
  const { code, said } = await new Promise(done => execFile(process.execPath, [SCRIPT], { cwd, env: { ...clean, ...env } }, (error, out, err) => done({ code: error?.code ?? 0, said: err })));
  const shipped = existsSync(join(cwd, "out/places/boston.json")), city = existsSync(join(cwd, "out/city/middle.json")) && existsSync(join(cwd, "out/places/names"));
  rmSync(cwd, { recursive: true, force: true });
  return { code, said, shipped, city };
}

test("with every switch off the list isn't in the build, though it lies in public/", async () => {
  assert.deepEqual(await run({}), { code: 0, said: "", shipped: false, city: false });
  assert.equal((await run({ list: false })).code, 0, "and nobody without the list is kept from building");
});

test("a switch that uses the list keeps it, wherever the switch is set", async () => {
  const runs = await Promise.all([{ file: "NEXT_PUBLIC_PLACES_LAYER=on\n" }, { env: { NEXT_PUBLIC_OPEN_PLACES: "checked" } }, { env: { NEXT_PUBLIC_LIVING_CITY: "on" } }].map(run));
  assert.deepEqual(runs.map(({ code, shipped, city }) => [code, shipped, city]), [[0, true, false], [0, true, false], [0, true, true]], "and the drawn city only with the lights");
});

test("places nobody has looked at are never built, nor a switch without its list", async () => {
  const [preview, missing] = await Promise.all([run({ file: "NEXT_PUBLIC_OPEN_PLACES=preview\n" }), run({ list: false, env: { NEXT_PUBLIC_PLACES_LAYER: "on" } })]);
  assert.equal(preview.code, 1); assert.match(preview.said, /nobody has looked at/);
  assert.equal(missing.code, 1); assert.match(missing.said, /isn't here/);
});

test("the list never goes out without the licences of what it's made from", async () => {
  const bare = await run({ licences: false, env: { NEXT_PUBLIC_PLACES_LAYER: "on" } });
  assert.equal(bare.code, 1); assert.match(bare.said, /LICENSES\.txt/);
  const text = readFileSync(new URL("../../public/places/LICENSES.txt", import.meta.url), "utf8"), { release } = JSON.parse(readFileSync(new URL("../../public/places/boston.json", import.meta.url), "utf8"));
  for (const words of [`release ${release}`, "CHANGED BY ONTHEWAY", "so long as the Data Recipient makes available the text of this agreement", "Foursquare Labs, Inc. All rights reserved.", "Apache License\n                           Version 2.0, January 2004", "END OF TERMS AND CONDITIONS"]) assert(text.includes(words), words);
});
