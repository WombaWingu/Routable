import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { areaAt } from "./area-shapes.mjs";
import { NEIGHBORHOODS } from "./area-labels.mjs";
import { sceneForArea } from "./area-art.mjs";
import { nearestArea } from "./excursion-card-meta.mjs";
import { areasOf } from "./your-boston.mjs";

const { plans } = JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url)));
// the catalogue's own words for where a walk is, as the neighborhoods Your Boston can name
const SAYS = { "Downtown Waterfront": ["Downtown"], "Boston Common": ["Downtown", "Beacon Hill"], "Downtown Crossing": ["Downtown"], Esplanade: ["Back Bay", "Beacon Hill"],
  "Boston Common / Back Bay": ["Downtown", "Back Bay"], "Fort Point": ["Seaport"], "Harvard Square": ["Cambridge"], Kendall: ["Cambridge"], "Union Square, Somerville": ["Somerville"],
  "BU / Esplanade": ["Back Bay", "Fenway"], "Fenway/Kenmore": ["Fenway"], "Seaport/Fort Point": ["Seaport"], Cambridgeport: ["Cambridge"], "Central Square": ["Cambridge"],
  "Inman Square": ["Cambridge"], "Brookline Village": ["Brookline"], "North End/Charlestown": ["North End", "Charlestown"] };
const pointsOf = plan => plan.stops.filter(stop => Number.isFinite(stop.lat)).map(stop => [stop.lat, stop.lng]);

test("every catalogue walk is credited to the neighborhood its own card names", () => {
  for (const plan of plans) {
    const named = pointsOf(plan).map(areaAt).filter(Boolean), says = SAYS[plan.neighborhood] ?? [plan.neighborhood];
    if (named.length) assert.ok(named.some(name => says.includes(name)), `${plan.slug}: ${plan.neighborhood}, not ${[...new Set(named)]}`);
  }
});

test("places people know are where people say they are", () => {
  const known = { "North End": [[42.3642, -71.0542], [42.3663, -71.0544]], Downtown: [[42.3602, -71.0551], [42.3617, -71.0575], [42.3523, -71.0552], [42.3592, -71.0491]], "Beacon Hill": [[42.3588, -71.0638], [42.3576, -71.0689]],
    "West End": [[42.3632, -71.0686], [42.3662, -71.0621]], "Back Bay": [[42.3492, -71.0787], [42.3471, -71.0825]], "South End": [[42.3411, -71.0664], [42.3440, -71.0722]], Chinatown: [[42.3512, -71.0598]],
    "South Boston": [[42.3417, -71.0568], [42.3381, -71.0128]], Seaport: [[42.3528, -71.0433], [42.3522, -71.0513]], Fenway: [[42.3467, -71.0972], [42.3381, -71.0991]], Roxbury: [[42.3290, -71.0840]],
    "Jamaica Plain": [[42.3147, -71.1032], [42.3172, -71.1203]], Dorchester: [[42.3163, -71.0342], [42.2850, -71.0640]], Allston: [[42.3535, -71.1320], [42.3668, -71.1270]], Brighton: [[42.3490, -71.1530]],
    Charlestown: [[42.3764, -71.0608]], "East Boston": [[42.3695, -71.0393]], Cambridge: [[42.3736, -71.1190], [42.3610, -71.0878], [42.3884, -71.1191], [42.3553, -71.1139]], Somerville: [[42.3967, -71.1226], [42.3809, -71.0983]], Brookline: [[42.3426, -71.1217]] };
  for (const [name, points] of Object.entries(known)) for (const point of points) assert.equal(areaAt(point), name, String(point));
});

test("nothing is claimed for the river, the harbor or somewhere off the map; a card still gets the closest name", () => {
  for (const point of [[42.3547, -71.0914], [42.3570, -71.0300], [42.1, -71.5], null, [NaN, 1]]) assert.equal(areaAt(point), null);
  assert.equal(nearestArea([42.3547, -71.0914]), "Cambridge");
  assert.deepEqual(areasOf({ walked: [{ point: [42.3547, -71.0914] }, { point: [42.3492, -71.0787] }] }, new Map()), ["Back Bay"]);
});

test("each neighborhood on the map has its label inside its own outline, and a drawing", () => {
  const PART = { "Kendall Square": "Cambridge", "Central Square": "Cambridge", "Harvard Square": "Cambridge", "Inman Square": "Cambridge", "Davis Square": "Somerville", "Union Square": "Somerville", "Assembly Row": "Somerville", "Coolidge Corner": "Brookline" };
  for (const { name, point } of NEIGHBORHOODS) { assert.equal(areaAt(point), PART[name] ?? name, name); assert.notEqual(sceneForArea(name), "harbor", name); }
});
