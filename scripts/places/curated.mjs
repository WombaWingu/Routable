// Our own position for the places in our ready-made walks (public/routes.json), found from what our walks' research wrote
// about each stop: its name, and the street address in its `query` ("Mike's Pastry, 300 Hanover St, Boston, MA"). Held against
// Overture's names and addresses, the city's address points and its parks, squares, libraries and landmarks.
// A stop's lat, lng, point and the walk's route came from Google: they're never read here, not even to choose between two
// places or to check an answer (docs/architecture/places.md, rule 2). What's ambiguous stays unresolved, for a person.
import { addressKey, describes, plain, sameName, sameNameAlone } from "./names.mjs";
import { metres, toLines } from "./geo.mjs";

/** The stops of our walks as the place list may know them: id, name, the research's words for where, and which walks. Nothing else is read. */
export function stopsOf(routes) {
  const byId = new Map();
  for (const walk of routes.plans) {
    const { slug } = walk;
    for (const stop of walk.stops) {
      const { placeId = null, name, query = "" } = stop;
      const key = placeId ?? `${slug}:${name}`, seen = byId.get(key) ?? { placeId, name, queries: [], walks: [] };
      if (!seen.queries.includes(query)) seen.queries.push(query);
      if (!seen.walks.includes(slug)) seen.walks.push(slug);
      byId.set(key, seen);
    }
  }
  return [...byId.values()];
}

const IN_BOSTON = new Set(["boston", "east boston", "south boston", "jamaica plain", "charlestown", "dorchester", "roxbury", "brighton", "allston", "west roxbury", "roslindale", "mattapan", "hyde park", "mission hill", "back bay", "beacon hill", "north end", "south end", "seaport", "chinatown", "fenway", "downtown", "west end"]);
/** "Mike's Pastry, 300 Hanover St, Boston, MA" -> { name, street: "300 hanover st", area, town: "boston", inBoston }. */
export function readQuery(query) {
  const parts = query.split(",").map(part => part.trim().replace(/\s+MA(\s+\d{5})?$/i, "").replace(/^MA(\s+\d{5})?$/i, "")).filter(Boolean);
  const at = parts.findIndex(part => /^\d+[A-Za-z]?(-\d+)?\s+\S/.test(part)), street = at >= 0 ? addressKey(parts[at].replace(/\s+(floor|fl|suite|ste|unit)\b.*$/i, "")) : null;
  const rest = parts.filter((_, i) => i !== at && i !== 0), town = plain(rest.at(-1) ?? (at === 0 ? "" : parts.length > 1 ? parts.at(-1) : ""));
  return { name: at === 0 ? null : parts[0], street, area: rest.length > 1 ? rest[0] : null, town, inBoston: IN_BOSTON.has(town) };
}

const pointsAgree = (points, within) => points.every(p => metres(p, points[0]) <= within);
const mean = points => [0, 1].map(i => +(points.reduce((sum, p) => sum + p[i], 0) / points.length).toFixed(5));
const STREETY = /\b(street|st|avenue|ave|road|rd|boulevard|blvd|row|way|lane|drive|dr|parkway|pkwy|bridge)$/i;
const LAYERS = ["open space", "library", "landmark"];
// The research's words for a neighborhood, as the city's outlines name it.
const HOODS = Object.fromEntries(["Allston", "Back Bay", "Bay Village", "Beacon Hill", "Brighton", "Charlestown", "Chinatown", "Dorchester", "Downtown", "East Boston", "Fenway",
  "Hyde Park", "Jamaica Plain", "Leather District", "Longwood", "Mattapan", "Mission Hill", "North End", "Roslindale", "Roxbury", "South Boston", "South End", "West End", "West Roxbury"]
  .map(name => [plain(name), name]).concat([["seaport", "South Boston Waterfront"], ["south boston waterfront", "South Boston Waterfront"]]));
// Which of Overture's top categories can be the founder's kind of place.
const FITS = { park: top => !["food_and_drink", "shopping", "lodging", "services_and_business", "health_care"].includes(top), restaurant: top => !["health_care", "education"].includes(top),
  cafe: top => !["health_care", "education"].includes(top), museum: top => top !== "food_and_drink" };

// "Chinatown bakery", "Seaport dinner", "Nearby brewery or cafe": a choice of places the walk leaves to you, not a place.
const CHOICE = new Set("cafe cafes coffee bakery dinner lunch brunch food taqueria brewery bar restaurant".split(" "));
const isChoice = name => { const all = plain(name).match(/[a-z0-9]+/g) ?? []; return all.some(w => CHOICE.has(w)) && all.every(w => CHOICE.has(w) || describes(w) || STREETY.test(w) || ["the", "a", "and"].includes(w)); };

/**
 * Each stop's own position, or why there's none. stops: from stopsOf. sources: { overture: [{ key, name, at, street, town, hood, top, conf }],
 * city: [{ key, name, at, kind, layer, street? }] (in Boston), addresses: the city's points [{ full_address, mailing_neighborhood, POINT_X, POINT_Y }],
 * streets: name -> [{ metres, at, hoods }], the city's streets of that name, one a neighborhood, categoryOf: the founder's kind for
 * a stop (lib/place-facts.mjs, ours), so a park is never matched to a restaurant of the same name }.
 * Returns [{ placeId, name, queries, walks, at, key, by, evidence, unresolved }], in the stops' order.
 * Two names are the same place only when what's left of them, once the words that say where or what are gone, is the same,
 * give or take one word ("Giacomo's" and "Giacomos Boston North End"; never "Old North Church" and "Old North Illuminated").
 */
export function resolveStops(stops, sources) {
  const lines = sources.streetLines ?? new Map(), named = name => lines.get(plain(name).replace(/\bstreet$/, "st").replace(/\bavenue$/, "ave")) ?? [];
  // Where the walk's own words put a stop, when they name a street but no number ("Fort Point Channel, Congress St"): an answer more
  // than 250 m from that street is somewhere else, and stays unresolved.
  return resolveEach(stops, sources).map(r => {
    const street = r.at && r.by !== "street" && readQuery(r.queries[0] ?? "").area, near = street && STREETY.test(street) ? named(street) : []; // a bridge carries its avenue under another name
    const off = near.length ? Math.round(toLines(r.at, near)) : 0;
    return off > 250 ? { ...r, at: null, key: null, by: null, unresolved: `${off} m from ${street}, where the walk's own words put it: ${r.evidence.join("; ")} is somewhere else` } : r;
  });
}
function resolveEach(stops, { overture, city, addresses, streets, categoryOf = () => null }) {
  const index = (rows, street) => { const map = new Map(); for (const row of rows) { const key = addressKey(street(row)); if (key) map.set(key, [...(map.get(key) ?? []), row]); } return map; };
  const samAt = index(addresses.map(row => ({ full_address: row.full_address, at: [+row.POINT_Y, +row.POINT_X], hood: plain(row.mailing_neighborhood) })), row => row.full_address);
  const ovAt = index(overture, row => row.street), cityAt = index(city.filter(row => row.street), row => row.street);
  return stops.map(stop => {
    const q = readQuery(stop.queries[0] ?? ""), names = [...new Set([stop.name, q.name].filter(Boolean))];
    const out = (unresolved, evidence = []) => ({ ...stop, at: null, key: null, by: null, evidence, unresolved });
    const found = (at, by, key, evidence) => ({ ...stop, at, key, by, evidence, unresolved: null });
    if (!q.town && !q.street) return out("its research gives no town or address");
    if (isChoice(stop.name)) return out("a choice of places, not one place: its name says where and what, not whose");
    const hood = HOODS[plain(q.area)] ?? null, fits = FITS[categoryOf(stop.placeId)] ?? (() => true);
    const inTown = row => (q.inBoston ? Boolean(row.hood) && (!hood || row.hood === hood) : plain(row.town) === q.town) && fits(row.top);
    const here = [q.area, q.town].filter(Boolean).join(" "), strong = row => names.some(name => sameName(name, row.name)), alone = (row, which = names) => which.some(name => sameNameAlone(name, row.name, here));
    // 1. the city's own public places, by name, the stop's own name first ("Fan Pier Harborwalk" before "Fan Pier Park")
    if (q.inBoston) for (const name of names) {
      const hits = city.filter(row => sameNameAlone(name, row.name, here) && (!hood || row.hood === hood));
      if (!hits.length) continue;
      const layer = LAYERS.find(l => hits.some(row => row.layer === l)), mine = hits.filter(row => row.layer === layer);
      if (!pointsAgree(mine.map(row => row.at), 150)) return out(`the city has more than one ${name}: ${mine.map(row => row.name).join(", ")}`);
      const one = sortKeys(mine)[0];
      // a strip (a harborwalk, a mall along an avenue): long and narrow, so its middle is no more the stop than any other point of it
      if (one.span > 400 && one.width < 40 && !q.street) return out(`the city's ${one.name} is a strip ${one.span} m long and about ${one.width} m wide: no one point of it is the stop`);
      return found(one.at, one.layer, one.key, [`the city's ${one.layer}: ${one.name}`]);
    }
    // 2. a street address: the city's point for it, and the place of that name there
    if (q.street) {
      const all = q.inBoston ? samAt.get(q.street) ?? [] : [], mailed = all.filter(p => p.hood === q.town), sam = mailed.length || q.town !== "boston" ? mailed : all;
      const point = sam.length ? mean(sam.map(p => p.at)) : null, close = point ? city.filter(row => metres(row.at, point) <= 250 && strong(row)) : [];
      const there = [...(cityAt.get(q.street) ?? []).filter(row => q.inBoston), ...close, ...(ovAt.get(q.street) ?? []).filter(row => strong(row) && inTown(row))];
      const tie = there.length && pointsAgree(there.map(row => row.at), 60) ? sortKeys(there)[0] : null;
      if (sam.length && !pointsAgree(sam.map(p => p.at), 120)) return out(`the city has the address ${q.street} in more than one place`);
      if (sam.length) {
        const at = mean(sam.map(p => p.at)), agree = tie && metres(tie.at, at) <= 100;
        return found(at, "address", agree ? tie.key : `address:${q.street}`, [`the city's address point for ${q.street}`, ...(agree ? [`${tie.layer ? `the city's ${tie.layer}` : "Overture"}: ${tie.name} at the same address`] : tie ? [`${tie.name} at that address is ${Math.round(metres(tie.at, at))} m from its point: a person looks`] : [])]);
      }
      if (tie) return found(tie.at, tie.layer ?? "overture", tie.key, [`Overture: ${tie.name} at ${tie.street}${tie.town ? `, ${tie.town}` : ""}`]);
      if (there.length) return out(`more than one ${stop.name} at ${q.street}`);
    }
    // 3. a short street, by the city's own centre line; a long one is no one point
    const streetName = names.find(name => STREETY.test(name));
    if (streetName) {
      const bridge = /bridge$/i.test(streetName), lines = q.inBoston ? streets.get(plain(streetName).replace(/\bstreet$/, "st").replace(/\bavenue$/, "ave").replace(/\bbridge$/, "brg")) ?? [] : [];
      const byArea = lines.filter(line => q.area && line.hoods.includes(plain(q.area))), here = byArea.length ? byArea : lines.filter(line => line.hoods.includes(q.town));
      if (here.length > 1) return out(`the city has a ${streetName} in ${here.length} places, and the research doesn't say which`);
      if (here.length && here[0].metres <= (bridge ? 1200 : 400)) return found(here[0].at, "street", `street:${plain(streetName)}:${here[0].hoods[0]}`, [`the middle of the city's centre line for ${streetName}${bridge ? " (Boston's part of it)" : ""}, ${Math.round(here[0].metres)} m long`]);
      if (here.length) return out(`a street ${Math.round(here[0].metres / 100) / 10} km long: no one point is it, until somebody draws the stretch`);
      if (names.every(name => STREETY.test(name))) return out(`a street${q.inBoston ? "" : " outside Boston"} the city's centre lines don't give one point for`);
    }
    // 4. a name and a town, no address: only when there's exactly one of that name there
    const named = overture.filter(row => alone(row, names.filter(name => !STREETY.test(name))) && inTown(row));
    if (named.length && pointsAgree(named.map(row => row.at), 150)) {
      const best = sortKeys(named)[0];
      return found(best.at, "overture", best.key, [`Overture: the only ${best.name} in ${q.town}${q.street ? " (not at the research's address)" : " (the research gave no address)"}`]);
    }
    if (named.length) return out(`more than one ${stop.name} in ${hood ?? q.town}, and no address to choose by`);
    return out(q.inBoston ? "no source of ours names it" : `outside Boston, and Overture has no ${stop.name} in ${q.town || "that town"}`);
  });
}
const sortKeys = rows => [...rows].sort((a, b) => (b.conf ?? 1) - (a.conf ?? 1) || (a.key < b.key ? -1 : 1));
