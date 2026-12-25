// Made-up places round a real start, for the specs about places on the map: thick enough to look around in, the same every time.
// The list itself is e2e/fixtures/places.json, in the format the app reads; the real one is public/places/boston.json.
import { readFileSync } from "node:fs";
import { coreName, fileOf, pack } from "../lib/place-names.mjs";

const file = JSON.parse(readFileSync(new URL("./fixtures/places.json", import.meta.url), "utf8"));
export const GARDEN = [42.3541, -71.0704]; // about the middle of the Public Garden
const NAMES = [["Paper Lantern Library", "library"], ["Blue Heron Bakery", "bakery"], ["Marigold Kitchen", "restaurant"], ["Copper Kettle", "cafe"], ["Tidewater Gallery", "gallery"], ["Sparrow Books", "bookshop"], ["Old Mill Pizza", "pizza"],
  ["Granite Square", "square"], ["Harbor Table", "restaurant"], ["Night Owl Café", "cafe"], ["Little Fern Park", "park"], ["Union Noodle House", "restaurant"], ["Maple Corner Bakery", "bakery"], ["Lantern Grill", "restaurant"], ["Quiet Steps", "square"], ["Second Story Records", "shop"]];
// Where they stand, in steps of about 200 m from the garden, across and up: wide enough apart that each has its pin at zoom 16, and clear of our own walks' places, which go first.
const SPOTS = [[-1, 1], [-0.35, 1.5], [1.1, 0.95], [-1.05, -0.1], [1.2, -0.55], [-0.9, -1.1], [0.15, -1], [1.3, 2], [-1.2, 2.1], [0, 2.2], [2.2, 1.1], [2.3, 0], [2.2, -1.2], [-2.2, 1], [-2.2, -0.2], [-2.1, -1.2]];
/** The fixture with sixteen more round the garden, or round another point. Nobody has been to any of them, and nobody knows their hours. */
export const CORNER = [42.3001, -71.0597]; // Fields Corner, Dorchester: none of our own walks is near it
export function town(at = GARDEN, area = "Back Bay") {
  const kinds = Object.keys(file.kinds), kindOf = want => kinds.find(kind => kind === want) ?? kinds.find(kind => kind.includes(want)) ?? kinds[0];
  const more = NAMES.map(([name, want], i) => [900 + i, name, +(at[0] + SPOTS[i][1] * .00178).toFixed(5), +(at[1] + SPOTS[i][0] * .0024).toFixed(5), kindOf(want), area, "confirmed", 2010]);
  return { ...file, places: [...file.places, ...more] };
}
export const serveTown = (page, body = town(), names = {}) => Promise.all([page.route("**/places/boston.json", route => route.fulfill({ json: body })), serveNames(page, names)]);
/** The names of places round Boston, as scripts/places/name-index.mjs writes them, but only these: { name: [lat, lng], or several of them one after the other }. */
export const serveNames = (page, names) => page.route("**/places/names/*.json", route => route.fulfill({ json: Object.fromEntries(Object.entries(names).map(([name, at]) => [coreName(name), Array.from({ length: at.length / 2 }, (_, i) => pack(at.slice(i * 2, i * 2 + 2))).flat()]).filter(([core]) => route.request().url().endsWith(`/${fileOf(core)}.json`))) }));
/** Everything Google has been asked, by kind of call, as the app counts it (lib/api-budget.mjs). */
export const calls = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("routable.googleCalls.v2") ?? "null")?.counts ?? {});
