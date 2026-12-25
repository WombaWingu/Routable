// What a build may carry of our own list of places (docs/architecture/places.md). `npm run build` runs this twice: before Next, to refuse
// what must never be released; after it, to take the list, and the drawn city, out of an app that doesn't use them (public/ is copied whole, whatever the switches say).
import { existsSync, rmSync } from "node:fs";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error: console.error }); // the files Next itself reads
const { livingCityOn, openPlaces, placesLayerOn } = await import("../../lib/features.mjs");
const used = placesLayerOn || livingCityOn || openPlaces !== "off", FILE = "public/places/boston.json", LICENCES = "public/places/LICENSES.txt";
const refuse = why => { console.error(`Not built: ${why}`); process.exit(1); };

if (openPlaces === "preview") refuse("NEXT_PUBLIC_OPEN_PLACES=preview suggests places nobody has looked at. It is for `npm run dev`; a release has \"checked\", or nothing.");
if (used && !existsSync(FILE)) refuse(`a switch that needs our own list of places is on, and ${FILE} isn't here (docs/architecture/places.md).`);
if (used && !existsSync(LICENCES)) refuse(`${LICENCES} isn't beside our own list of places. Two of the licences it's made under ask that their text goes wherever the list goes.`);
if (!used) rmSync("out/places", { recursive: true, force: true });
if (!livingCityOn) for (const folder of ["out/city", "out/places/names"]) rmSync(folder, { recursive: true, force: true }); // the drawn city of your lights (scripts/city), and the names of what you add to it
