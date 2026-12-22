// Writes prototypes/data.js: the pieces of ontheway the prototypes show, taken from the app itself. Real walks and stops
// (public/routes.json), the app's hand-drawn city (lib/boston-shape.mjs), its neighborhood outlines (lib/area-shapes.mjs)
// and its own illustrations (the /dev/art page of a running dev server). No Google data, photos or map tiles.
//   node docs/research/2026-12-21-motion/tools/make-lab-data.mjs [http://localhost:3037]
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BRIDGES, CHARLES, GREENWAYS, HARBOR, ISLANDS, OCEAN, PARKS, PONDS, RIVERS, STREETS } from "../../../../lib/boston-shape.mjs";
import { curve, frameFor } from "../../../../lib/your-map.mjs";
import { sketchRoute } from "../../../../lib/route-sketch.mjs";
import { sceneForArea } from "../../../../lib/area-art.mjs";
import { MARK, MARK_BOX, MARK_WIDTH } from "../../../../lib/brand.mjs";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const site = process.argv[2] ?? "http://localhost:3037";
const plans = Object.values(JSON.parse(readFileSync(`${root}public/routes.json`, "utf8")).plans);

// Metres from the Public Garden: x east, y south.
const ZERO = [42.3545, -71.0725];
const m = ([lat, lng]) => [Math.round((lng - ZERO[1]) * 82180), Math.round((ZERO[0] - lat) * 111200)];
const straight = points => points.map((p, i) => `${i ? "L" : "M"}${m(p).join(" ")}`).join("");
const soft = (points, closed) => curve(points.map(m), closed);

// The smaller streets around the walks shown here, placed by hand so the map reads as the real place. An illustration, like
// the rest of the drawing: Back Bay's grid from two of its corners, then Beacon Hill and Downtown.
const corner = [42.3519, -71.0709], along = [-0.0050, -0.0165], across = [0.00376, -0.00203]; // Boylston at Arlington; to Mass Ave; to Beacon
const grid = (s, t) => [corner[0] + along[0] * s + across[0] * t, corner[1] + along[1] * s + across[1] * t];
const lanes = [
  ...[-.3, 0, .25, .75, 1].map(t => [grid(0, t), grid(1, t)]),                     // St James, Boylston, Newbury, Marlborough, Beacon
  ...[.44, .56].map(t => [grid(0, t), grid(1, t)]),                                // the two sides of Commonwealth Avenue
  ...Array.from({ length: 9 }, (_, i) => [grid(i / 8, i > 5 ? 0 : -.3), grid(i / 8, 1.08)]), // Arlington to Mass Ave
  [[42.3519, -71.0680], [42.3560, -71.0698], [42.3612, -71.0707]],                 // Charles
  [[42.3570, -71.0699], [42.3578, -71.0655]], [[42.3578, -71.0701], [42.3585, -71.0648]], [[42.3586, -71.0702], [42.3594, -71.0653]],
  [[42.3595, -71.0704], [42.3601, -71.0662]], [[42.3598, -71.0682], [42.3603, -71.0640]], [[42.3611, -71.0706], [42.3608, -71.0650], [42.3603, -71.0612]],
  [[42.3571, -71.0690], [42.3606, -71.0697]], [[42.3573, -71.0681], [42.3594, -71.0686]], [[42.3573, -71.0662], [42.3590, -71.0667]],
  [[42.3575, -71.0648], [42.3608, -71.0655]], [[42.3581, -71.0631], [42.3611, -71.0634]],
  [[42.3503, -71.0655], [42.3525, -71.0646], [42.3565, -71.0621], [42.3598, -71.0603]], [[42.3565, -71.0621], [42.3578, -71.0635]], // Tremont, Park
  [[42.3525, -71.0645], [42.3519, -71.0709]], [[42.3564, -71.0621], [42.3553, -71.0604], [42.3530, -71.0565]],
  [[42.3571, -71.0614], [42.3564, -71.0596]], [[42.3577, -71.0604], [42.3573, -71.0584]], [[42.3588, -71.0577], [42.3592, -71.0530]],
  [[42.3603, -71.0600], [42.3601, -71.0560]], [[42.3560, -71.0585], [42.3600, -71.0560]], [[42.3522, -71.0625], [42.3528, -71.0585]],
  [[42.3510, -71.0660], [42.3512, -71.0600]], [[42.3496, -71.0650], [42.3492, -71.0590]],
  [[42.3610, -71.0725], [42.3585, -71.0745], [42.3560, -71.0770], [42.3541, -71.0824], [42.3526, -71.0893], [42.3511, -71.0953]],  // Storrow Drive
  [[42.3620, -71.0560], [42.3648, -71.0540], [42.3670, -71.0530]], [[42.3633, -71.0570], [42.3662, -71.0552], [42.3680, -71.0540]], [[42.3640, -71.0575], [42.3650, -71.0530]],
];
const city = {
  water: [HARBOR, CHARLES].map(shape => soft(shape, true)),
  rivers: RIVERS.map(river => ({ d: soft(river.line), w: river.width })),
  parks: [PARKS[0], PARKS[1]].map(park => soft(park, true)),
  greens: GREENWAYS.map(way => soft(way)),
  ponds: [soft([[42.3547, -71.0701], [42.3541, -71.0695], [42.3534, -71.0697], [42.3535, -71.0703], [42.3542, -71.0705]], true), soft([[42.3563, -71.0660], [42.3562, -71.0654], [42.3559, -71.0655], [42.3560, -71.0661]], true)],
  streets: STREETS.map(street => soft(street)),
  lanes: lanes.map(straight),
  bridges: BRIDGES.map(straight),
  names: [["Beacon Hill", [42.3596, -71.0676], "hood"], ["Back Bay", [42.3511, -71.0800], "hood"], ["Boston Common", [42.3549, -71.0655], "park"], ["Charles River", [42.3577, -71.0800], "water"],
    ["Downtown", [42.3560, -71.0592], "hood"], ["North End", [42.3650, -71.0543], "hood"], ["Public Garden", [42.35332, -71.0706], "park"]].map(([name, at, kind]) => ({ name, at: m(at), kind })),
};

// ---- walks
const LINE = { Red: "#DA291C", Orange: "#ED8B00", Blue: "#003DA5", Green: "#00843D" };
const hours = min => { const h = Math.round(min / 30) / 2; return `about ${h} ${h === 1 ? "hr" : "hrs"}`; };
const walk = slug => {
  const plan = plans.find(p => p.slug === slug);
  const stops = plan.stops.map(s => ({ name: s.name, note: s.note ?? "", at: m([s.lat, s.lng]) }));
  const path = plan.route?.coordinates?.length > 1 ? plan.route.coordinates.map(([lng, lat]) => m([lat, lng])) : stops.map(s => s.at);
  return { id: slug, name: plan.name, area: plan.neighborhood, time: hours(plan.durationMin), minutes: plan.durationMin, cost: plan.cost === "free" ? "Free" : plan.cost, miles: plan.walkMi,
    station: plan.tStation, line: LINE[plan.tLines?.[0]?.split("-")[0]] ?? LINE.Green, art: sceneForArea(plan.neighborhood.split(/[/,]/)[0].trim()), stops, path,
    sketch: sketchRoute(plan.route?.coordinates?.map(([lng, lat]) => [lat, lng]), plan.stops.map(s => ({ point: [s.lat, s.lng] }))) };
};
const walks = ["acorn-street-photo-walk", "newbury-street-window-walk", "library-and-lit-crawl", "freedom-trail-lite", "first-week-in-boston", "comm-ave-mall-winter-lights", "common-tree-lighting-night",
  "esplanade-sunset-loop", "beacon-hill-pizza-and-frog-pond", "cannoli-showdown", "market-to-harbor", "north-end-evening", "downtown-book-dig", "back-bay-seafood-and-copley-tree", "tree-lights-to-yvonnes", "chinatown-hot-pot-night"].map(walk);

// ---- Your Boston: the paper city in the app's own frame (app/your-map.jsx draws the same shapes)
const W = 390, H = 440;
const S = Function(`${readFileSync(`${root}lib/area-shapes.mjs`, "utf8").match(/const S = \{[\s\S]*?\n\};/)[0]} return S;`)();
const middle = shape => [0, 1].map(i => shape.reduce((sum, p) => sum + p[i], 0) / shape.length);
const been = ["Beacon Hill", "Downtown", "North End"], fresh = "Back Bay";
const line = (slug, frame) => { const plan = plans.find(p => p.slug === slug); return plan.route.coordinates.map(([lng, lat], i) => `${i ? "L" : "M"}${frame.at([lat, lng]).join(" ")}`).join(""); };
const frame = frameFor([...been, fresh].map(name => middle(S[name])), { w: W, h: H });
const paper = (() => {
  const { at, perKm } = frame, wide = metres => +Math.max(2, metres / 1000 * perKm).toFixed(1), cut = (points, closed) => curve(points.map(at), closed);
  const p = (d, rest) => `<path d="${d}" ${rest}/>`;
  return {
    land: PARKS.map(x => p(cut(x, true), `fill="var(--art-park)" stroke="var(--art-park)" stroke-width="${wide(90)}"`)).join("") + GREENWAYS.map(x => p(cut(x), `fill="none" stroke="var(--art-park)" stroke-width="${wide(70)}"`)).join(""),
    streets: STREETS.map(x => p(cut(x), `fill="none" stroke="var(--art-street)" stroke-width="${wide(26) + 1}"`)).join(""),
    lanes: lanes.map(x => p(x.map((q, i) => `${i ? "L" : "M"}${at(q).join(" ")}`).join(""), `fill="none" stroke="var(--art-street)" stroke-width="1.6"`)).join(""),
    water: ["var(--art-shallow)", "var(--art-water)"].map((fill, i) => `<g fill="${fill}" stroke="${fill}">${RIVERS.map(r => p(cut(r.line), `fill="none" stroke-width="${wide(r.width) + (i ? 0 : 5)}"`)).join("")}${[HARBOR, OCEAN, CHARLES].map(x => p(cut(x, true), `stroke-width="${i ? 1 : 6}"`)).join("")}${PONDS.map(q => { const [x, y] = at(q.at); return `<circle cx="${x}" cy="${y}" r="${(q.r / 1000 * perKm).toFixed(1)}" stroke-width="${i ? 0 : 5}"/>`; }).join("")}</g>`).join("")
      + ISLANDS.map(q => { const [x, y] = at(q.at); return `<circle cx="${x}" cy="${y}" r="${(q.r / 1000 * perKm).toFixed(1)}" fill="var(--art-land)" stroke="var(--art-shallow)" stroke-width="4"/>`; }).join("")
      + BRIDGES.map(x => p(x.map((q, i) => `${i ? "L" : "M"}${at(q).join(" ")}`).join(""), `fill="none" stroke="var(--art-land)" stroke-width="${wide(45) + 1.5}"`)).join(""),
    areas: Object.fromEntries([...been, fresh].map(name => [name, { d: S[name].map((q, i) => `${i ? "L" : "M"}${at(q).join(" ")}`).join("") + "Z", at: at(middle(S[name])), art: sceneForArea(name) }])),
    walks: { "Beacon Hill": line("acorn-street-photo-walk", frame), Downtown: line("freedom-trail-lite", frame), "North End": line("cannoli-showdown", frame), "Back Bay": line("comm-ave-mall-winter-lights", frame) },
    perKm: +perKm.toFixed(2), w: W, h: H,
  };
})();

// ---- the app's illustrations
const html = await (await fetch(`${site}/dev/art`)).text();
const names = [...html.matchAll(/<figcaption>([^<]+)<\/figcaption>/g)].map(x => x[1]);
const drawings = [...html.matchAll(/<svg class="boston-art[^>]*>([\s\S]*?)<\/svg>/g)].map(x => x[1]);
if (!names.length || drawings.length !== names.length * 2) throw new Error(`Unexpected art page: ${names.length} names, ${drawings.length} drawings`);
const art = Object.fromEntries(names.map((name, i) => [name, drawings[i * 2].replace(/><\/(rect|circle|path|ellipse|line|polygon|polyline)>/g, "/>")]));

// every live walk's length and cost, so the filter counts in the prototype are the real ones
const tally = plans.filter(plan => plan.status === "active").map(plan => [plan.durationMin, plan.cost === "free" ? "Free" : plan.cost]);

const out = `// Made by tools/make-lab-data.mjs from the app's own files. Don't edit by hand.\nwindow.LABDATA = ${JSON.stringify({ city, walks, tally, paper, art, mark: { d: MARK, box: MARK_BOX, width: MARK_WIDTH } })};\n`;
const file = fileURLToPath(new URL("../prototypes/data.js", import.meta.url));
writeFileSync(file, out);
console.log(`${file}: ${(out.length / 1024).toFixed(0)} kB, ${walks.length} walks, ${names.length} drawings`);
