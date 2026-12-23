import assert from "node:assert/strict";
import test from "node:test";
import { MONO_STYLE, ROUTE_THEME, lineLooks, placeIconFor, popularMapStops, stopMarker } from "./map-style.mjs";

test("monochrome style hides business icons but keeps parks, attractions and rail stations", () => {
  const rule = (featureType, elementType) => MONO_STYLE.find(r => r.featureType === featureType && r.elementType === elementType);
  assert.deepEqual(rule("poi").stylers, [{ visibility: "off" }]);
  assert.deepEqual(rule("poi.park").stylers, [{ visibility: "on" }]);
  assert.deepEqual(rule("poi.attraction").stylers, [{ visibility: "on" }]);
  assert.deepEqual(rule("transit.station.rail").stylers, [{ visibility: "on" }]);
});

test("place types map to category icons", () => {
  assert.equal(placeIconFor("italian_restaurant"), "restaurant");
  assert.equal(placeIconFor("city_park"), "park");
  assert.equal(placeIconFor("botanical_garden"), "park");
  assert.equal(placeIconFor("art_museum"), "museum");
  assert.equal(placeIconFor("book_store"), "books");
  assert.equal(placeIconFor("pastry_shop"), "bakery", "a pastry shop is a bakery, not shopping");
  assert.equal(placeIconFor("cafe"), "cafe");
  assert.equal(placeIconFor("brewery"), "bar");
  assert.equal(placeIconFor("farmers_market"), "shopping");
  assert.equal(placeIconFor("subway_station"), "train");
  assert.equal(placeIconFor("route", "Newbury Street"), "street");
});

test("stops without a usable type get an icon from their name, else a place pin", () => {
  assert.equal(placeIconFor(null, "Newbury Street"), "street");
  assert.equal(placeIconFor(null, "Acorn Street"), "street");
  assert.equal(placeIconFor(null, "Davis Square"), "street");
  assert.equal(placeIconFor(null, "South End dinner"), "restaurant");
  assert.equal(placeIconFor(null, "Harvard Square coffee"), "cafe");
  assert.equal(placeIconFor(null, "Newbury Street galleries"), "museum");
  assert.equal(placeIconFor(null, "Charles River Esplanade"), "park");
  assert.equal(placeIconFor(null, "Long Wharf"), "water");
  assert.equal(placeIconFor("intersection", "Seaport Harborwalk"), "water", "vague Google type: use the name");
  assert.equal(placeIconFor("sports_school", "Piers Park"), "park");
  assert.equal(placeIconFor("local_government_office", "Massachusetts State House"), "landmark");
  assert.equal(placeIconFor(null, "Somewhere"), "place");
});

test("stop markers: icon with a number badge, plain number without a category, green check when done", () => {
  const svg = marker => decodeURIComponent(marker.url.split(",")[1]);
  const park = stopMarker(2, { icon: "park" });
  assert.match(svg(park), new RegExp(`fill="${ROUTE_THEME.stop}"`));
  assert.match(svg(park), /<path d="M12 22v-6/, "draws the tree");
  assert.match(svg(park), />2<\/text>/, "keeps the stop number as a badge");
  assert.deepEqual(park.anchor, [13, 20], "anchored at the circle's center, below the badge");
  const plain = stopMarker(3);
  assert.equal(plain.width, 22);
  assert.match(svg(plain), />3<\/text>/);
  assert.equal(stopMarker(3, { selected: true }).width, 28);
  const done = svg(stopMarker(2, { icon: "park", done: true }));
  assert.match(done, new RegExp(`fill="${ROUTE_THEME.walked}"`));
  assert.doesNotMatch(done, /<text/);
  assert.equal(stopMarker(2, { icon: "park" }), park, "cached");
});

test("with a walk open, Google's icons are hidden", async () => {
  const { WALK_OPEN_STYLE } = await import("./map-style.mjs");
  assert.ok(WALK_OPEN_STYLE.some(r => !r.featureType && r.elementType === "labels.icon" && r.stylers[0].visibility === "off"));
  assert.ok(WALK_OPEN_STYLE.some(r => r.featureType === "poi.attraction" && r.stylers[0].visibility === "off"));
});

test("exploring hides Google's icons for ours; the fallback shows Google's; area names are ours everywhere", async () => {
  const { EXPLORE_STYLE, EXPLORE_GOOGLE_ICONS_STYLE, WALK_OPEN_STYLE } = await import("./map-style.mjs");
  const hidesAll = style => style.some(r => r.featureType === "poi" && !r.elementType && r.stylers[0].visibility === "off");
  assert.equal(hidesAll(EXPLORE_STYLE), true);
  assert.equal(hidesAll(EXPLORE_GOOGLE_ICONS_STYLE), false);
  assert.ok(!EXPLORE_GOOGLE_ICONS_STYLE.some(r => r.featureType === "poi.park" && r.elementType === "labels.icon"), "park icons show in the fallback");
  for (const style of [EXPLORE_STYLE, EXPLORE_GOOGLE_ICONS_STYLE, WALK_OPEN_STYLE]) {
    assert.ok(style.some(r => r.featureType === "administrative.neighborhood" && r.elementType === "labels" && r.stylers[0].visibility === "off"));
    assert.ok(style.some(r => r.featureType === "road" && r.elementType === "labels" && r.stylers[0].visibility === "off"), "no street names");
    assert.ok(style.some(r => r.featureType === "water" && r.elementType === "labels" && r.stylers[0].visibility === "off"), "water names are ours");
    assert.ok(style.some(r => r.featureType === "road" && r.elementType === "geometry.fill"), "still the monochrome map");
  }
});

test("Google's own place icons wait for zoom 16: zoomed out, the map shows no place icons (20 Dec)", async () => {
  const { styleMode } = await import("./map-style.mjs");
  for (const zoom of [12, 13, 14, 15]) assert.equal(styleMode({ focused: false, ownMarkers: false, zoom }), "explore", `zoom ${zoom}`);
  assert.equal(styleMode({ focused: false, ownMarkers: false, zoom: 16 }), "googleIcons");
  assert.equal(styleMode({ focused: false, ownMarkers: true, zoom: 17 }), "explore", "our markers where the area was searched");
  assert.equal(styleMode({ focused: true, ownMarkers: false, zoom: 18 }), "walkOpen");
});

test("from zoom 15 Google's park and T names give way to ours", async () => {
  const { HIDE_GOOGLE_PARK_T_NAMES } = await import("./map-style.mjs");
  const off = type => HIDE_GOOGLE_PARK_T_NAMES.some(r => r.featureType === type && r.elementType === "labels" && r.stylers[0].visibility === "off");
  assert.ok(off("poi.park"));
  assert.ok(off("transit.station"));
});

test("a favorite walk's stops have pink outlines and badges", async () => {
  const { stopMarker: marker, ROUTE_THEME: theme } = await import("./map-style.mjs");
  const svg = m => decodeURIComponent(m.url.split(",")[1]);
  const pink = svg(marker(2, { icon: "park", favorite: true }));
  assert.match(pink, new RegExp(`stroke="${theme.favorite}"`), "pink ring");
  assert.match(pink, new RegExp(`fill="${theme.favorite}"`), "pink number badge");
  assert.doesNotMatch(svg(marker(2, { icon: "park" })), new RegExp(theme.favorite), "others stay blue");
});

test("popular stops have a halo and overview icons have no number badge", () => {
  const marker = stopMarker(null, { icon: "bakery", popular: true });
  const svg = decodeURIComponent(marker.url.split(",")[1]);
  assert.match(svg, new RegExp(`fill="${ROUTE_THEME.line}" opacity`));
  assert.match(svg, /<path/);
  assert.doesNotMatch(svg, /<text/);
  assert.deepEqual(marker.anchor, [marker.width / 2, marker.height / 2]);
  assert.ok(stopMarker(1, { popular: true }).width > stopMarker(1).width);
});

test("a popular walk's halo has its line's colour: none of the blue is left round a saved one's pins, which would make purple", () => {
  const halo = kind => decodeURIComponent(stopMarker(2, { icon: "park", popular: true, ...kind }).url).match(/fill="([^"]+)" opacity/)[1];
  assert.deepEqual([{}, { favorite: true }, { completed: true, favorite: true }].map(halo), [ROUTE_THEME.line, ROUTE_THEME.favorite, ROUTE_THEME.walked]);
});

test("overview highlights only stops from visible popular walks and deduplicates shared places", () => {
  const stop = { placeId: "one", point: [42.36, -71.05] };
  const walks = [
    { id: "first", stops: [stop] },
    { id: "second", stops: [stop, { placeId: "two", point: [42.35, -71.06] }] },
    { id: "unranked", stops: [{ placeId: "three", point: [42.37, -71.04] }] },
  ];
  assert.deepEqual(popularMapStops(walks, new Set(["first", "second"])).map(({ key, walkId }) => [key, walkId]),
    [["one", "first"], ["two", "second"]]);
  assert.deepEqual(popularMapStops(walks, new Set()), []);
});

test("a hearted walk marks its first stop with a heart, so favorites don't rely on color alone", () => {
  const svgOf = (marker) => decodeURIComponent(marker.url.split(",")[1]);
  assert.match(svgOf(stopMarker(1, { favorite: true })), /fav-heart/);
  assert.doesNotMatch(svgOf(stopMarker(2, { favorite: true })), /fav-heart/);
  assert.doesNotMatch(svgOf(stopMarker(1)), /fav-heart/);
});

test("a finished walk's stops are drawn in the walked green, and its heart stays rose", () => {
  const svg = decodeURIComponent(stopMarker(1, { completed: true, favorite: true, popular: true }).url);
  assert.match(svg, new RegExp(ROUTE_THEME.walked));
  assert.match(svg, new RegExp(`fav-heart[^>]*fill="${ROUTE_THEME.favorite}"`));
  assert.doesNotMatch(decodeURIComponent(stopMarker(1, {}).url), new RegExp(ROUTE_THEME.walked));
});

test("a walk's line, the same on both maps: green once walked, else rose once saved, else blue; those two and the open one at full strength", () => {
  const { line, favorite, walked, dimOpacity, draftOpacity } = ROUTE_THEME, look = kind => lineLooks(kind, ROUTE_THEME);
  assert.deepEqual([{}, { favorite: true }, { completed: true }, { favorite: true, completed: true }].map(kind => look(kind).color), [line, favorite, walked, walked]);
  assert.deepEqual([{}, { active: true }, { popular: true }, { favorite: true }, { completed: true }, { draft: true }].map(kind => look(kind).opacity), [dimOpacity, 1, 1, 1, 1, draftOpacity]);
  const kinds = [{}, { popular: true }, { favorite: true, popular: true }, { completed: true, favorite: true }, { draft: true }, { active: true }], up = kinds.map(kind => look(kind).z);
  assert.deepEqual([...up].sort((a, b) => a - b), up, "from the ground up");
});

test("dark map: same rules as light, re-valued, never the light colors", async () => {
  const { MAP_STYLES, MONO_STYLE, DARK_MONO_STYLE } = await import("./map-style.mjs");
  const shape = style => style.map(rule => `${rule.featureType}|${rule.elementType}|${rule.stylers.map(s => Object.keys(s)).join()}`);
  assert.deepEqual(shape(DARK_MONO_STYLE), shape(MONO_STYLE), "every light rule has its dark twin, in order");
  for (const mode of ["explore", "googleIcons", "walkOpen"]) assert.deepEqual(shape(MAP_STYLES.dark[mode]), shape(MAP_STYLES.light[mode]));
  const roads = DARK_MONO_STYLE.find(r => r.featureType === "road" && r.elementType === "geometry.fill");
  assert.notEqual(roads.stylers[0].color, "#FFFFFF");
});

test("dark stop markers use the night palette and are cached apart from light ones", async () => {
  const { ROUTE_THEMES } = await import("./map-style.mjs");
  const svg = marker => decodeURIComponent(marker.url.split(",")[1]);
  const light = stopMarker(4, { icon: "park" }), dark = stopMarker(4, { icon: "park", theme: "dark" });
  assert.notEqual(light, dark);
  assert.match(svg(dark), new RegExp(`stroke="${ROUTE_THEMES.dark.stopRing}"`));
  assert.match(svg(dark), new RegExp(`fill="${ROUTE_THEMES.dark.stop}"`), "the navy stop stays");
  assert.match(svg(stopMarker(2, { done: true, theme: "dark" })), new RegExp(`stroke="${ROUTE_THEMES.dark.onLine}"`), "dark check on the light green");
});
