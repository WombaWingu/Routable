// Our list of Boston's places, from the raw open data and people's corrections (docs/architecture/places.md). Reads files, asks nobody.
//   PYTHON=<python with duckdb> node scripts/places/build.mjs --raw <folder fetch.py filled> --out <private folder> [--app public/places/boston.json] [--first]
// Reads from --out, when they're there: ledger.json (who is who), corrections.json (people's), sites.json (what places' own pages say),
// boston.json (the last good list, to compare). Writes there: boston.json (what the app reads), boston.audit.json (who said what, and
// when), ledger.json, curated.json (our walks' places: where, by what), queue.json (what waits for a person), report.md.
// The same raw files and the same --out files give the same bytes: no clock, the day is the newest source's.
// It stops, and writes nothing, if a file isn't named in sources.json or its licence isn't one we may keep and change, if more than
// 5% of the last list would go, or a neighborhood would be left empty (rule 7), unless a person says why with --accept "…", which the
// audit keeps. --first: there's no ledger yet; never otherwise.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ourId } from "../../lib/open-places.mjs";
import { PLACE_FACTS } from "../../lib/place-facts.mjs";
import { resolveStops, stopsOf } from "./curated.mjs";
import { NEIGHBORHOODS } from "../../lib/area-labels.mjs";
import { nameKey } from "../../lib/visits.mjs";
import { fromStatePlane, grid, inside as insideAny, landFor, metres, outlineFinder, pointFor, polygons } from "./geo.mjs";
import { KINDS } from "./kinds.mjs";
import { assignNumbers, EMPTY_LEDGER, mergedInto } from "./ledger.mjs";
import { addressKey, alike, firmName, plain, sameName, sameOwner, signName, words } from "./names.mjs";

export class Refusal extends Error {}
const refuse = message => { throw new Refusal(message); };

// ---------- what may come in (rule 3) ----------
const ALLOWED = [[/^overture-places\.parquet$/, /CDLA-Permissive-2\.0|Apache-2\.0|CC0-1\.0/], [/\.(json|geojson)$/, /^PDDL 1\.0 \(public domain\)/]];
const RECORD_LICENCES = new Set(["CDLA-Permissive-2.0", "Apache-2.0", "CC0-1.0"]);
/** A raw file's bytes, if sources.json names it, under a licence we may keep and change, with the checksum it says. */
export function openSource(raw, sources, name) {
  const about = sources[name];
  if (!about) refuse(`${name} isn't named in sources.json`);
  if (!ALLOWED.some(([file, licence]) => file.test(name) && licence.test(about.licence ?? ""))) refuse(`${name}: "${about.licence}" isn't a licence on the allowed list`);
  const body = readFileSync(join(raw, name));
  if (createHash("sha256").update(body).digest("hex") !== about.sha256) refuse(`${name} isn't the file sources.json describes (checksum)`);
  return body;
}

// ---------- Overture's categories, the most specific first: null is never proposed ----------
const OVERTURE = {
  restaurant: "restaurant", american_restaurant: "restaurant", vegetarian_or_vegan_restaurant: "restaurant", meat_restaurant: "restaurant",
  italian_restaurant: "cuisine", asian_restaurant: "cuisine", european_restaurant: "cuisine", latin_american_restaurant: "cuisine", middle_eastern_restaurant: "cuisine",
  african_restaurant: "cuisine", international_fusion_restaurant: "cuisine", tapas_bar: "cuisine", pizza_restaurant: "pizza", seafood_restaurant: "seafood", steakhouse: "steakhouse",
  breakfast_and_brunch_restaurant: "breakfast", diner: "breakfast", burger_restaurant: "quick", chicken_restaurant: "quick", taco_restaurant: "quick", sandwich_shop: "quick",
  delicatessen: "quick", casual_eatery: "quick", bagel_shop: "bagels", bar_and_grill_restaurant: "bar", gastropub: "bar", alcoholic_beverage_venue: "bar",
  salad_bar: null, cafeteria: null, buffet_restaurant: null, fast_food_restaurant: null, food_truck_stand: null, smoothie_juice_bar: null,
  cafe: "cafe", coffee_shop: "cafe", tea_room: "cafe", non_alcoholic_beverage_venue: "cafe", bakery: "bakery", patisserie: "bakery", cupcake_shop: "bakery",
  dessert_shop: "sweets", ice_cream_shop: "sweets", donut_shop: "donuts", candy_store: "chocolate", chocolatier: "chocolate", bubble_tea_shop: "bubble_tea",
  bookstore: "bookshop", comic_books_store: "records", music_and_dvd_store: "records", second_hand_store: "vintage", antique_store: "vintage",
  gift_shop: "shop", toy_store: "shop", arts_crafts_and_hobby_store: "shop", fashion_boutique: "shop", specialty_foods_store: "food_shop", cheese_shop: "food_shop", farmers_market: null,
  art_museum: "art_museum", contemporary_art_museum: "art_museum", history_museum: "history_museum", museum: "museum", science_museum: "museum", art_gallery: "gallery",
  bowling_alley: "bowling", arcade: "games", miniature_golf_course: "games", pool_hall: "games", rock_climbing_spot: "climbing", ice_skating_rink: "skating", skating_rink: "skating",
  theatre_venue: "stage", music_venue: "stage", comedy_club: "stage", jazz_and_blues_venue: "stage", performing_arts_venue: "stage", movie_theater: "cinema",
};
const kindOf = path => { for (const step of [...path].reverse()) if (step in OVERTURE) return OVERTURE[step]; return undefined; };
const FOOD = new Set(["restaurant", "cuisine", "pizza", "seafood", "steakhouse", "breakfast", "quick", "bar", "cafe", "bakery", "bagels", "donuts", "sweets", "chocolate", "bubble_tea", "food_shop"]);
// What a venue's entertainment licence must allow for it to vouch for that kind (the city's unit types), and the licensing board's.
const PUTS_ON = { stage: ["Theatre", "Stage Play", "Floor Show", "Concert", "Instrumental/Vocal", "Vocal"], cinema: ["Movie Picture Screen"], skating: ["Skating Rinks"],
  games: ["Auto Amusement Device/Game", "Board Game", "Table Games", "Ping Pong Table", "Lawn Games", "Video Game"], bowling: [], climbing: [] };
const BOARD = { bowling: ["Bowling Alley"], games: ["Billiards/Sippio"] };

// Names that aren't somewhere to send a person, whatever the list calls them (the research's reading of forty walks).
const NOT_FOOD = /\b(fridge|pantry|food bank|catering)\b/i, NOT_A_STOP = /\b(fram(e|es|ing|ers?)|fitness|auditorium|kids r kids)\b/i;
const PLAY = /\b(playground|play area|tot lot|fields?|courts?|recreation complex|stadium)\b/i, SCRAP = /\b(rotary|circle|lawns|plantings|outbound|inbound|garage|greenspace|access area|visitor ctr)\b/i;
const OPEN_SPACE_SKIP = /interchange|easement|entrance|campus|grounds|parking|island (?!park)|portal|\bramp|median|hillside|hospital|parkway$|highway|boulevard|avenue$|\bdrive\b|arborway|jamaicaway|school|h\.s\.|triangle|station mall|housing|police|\bbus\b|yard|center$|quadrangle|oval/i;
const OPEN_SPACE = { "Parks, Playgrounds & Athletic Fields": [1, "park"], "Parks, Plgds & Athl Flds": [1, "park"], "Malls, Squares & Plazas": [0.3, "square"],
  "Urban Wilds & Natural Areas": [2, "wild"], "Parkways, Reservations & Beaches": [2, "beach_or_park"], "Cemeteries & Burying Grounds": [0.3, "cemetery"] };
const NOT_OPEN_SPACE_OWNER = new Set(["Private", "BHA", "MassDOT", "Boston Water & Sewer Commission"]);
// Doors that aren't for the public, as the research found them in the city's inspections (experiment 25).
export const DOORS = [["behind security at the airport", l => /\bterminal rd\b|^1 harborside dr/i.test(l.address)], ["inside the ballpark, or by its gates for game days", l => /^4\s+jersey st|\byawkey\b/i.test(l.address)], ["inside the arena", l => /^150\s+causeway st|legends wa?y?\b/i.test(l.address)],
  ["a college's or a museum's own dining room", l => /universit|college|@ ?emerson|@ ?b\.u\.|museum/i.test(l.names.join(" "))]];
const GOOGLE = ["lat", "lng", "point", "route", "hours", "primaryType", "priceLevel", "rating", "photos", "reviews", "placeId"];
// Chains. Two rules: a brand Overture names, or six or more places under one sign's name in our box (Boston and the towns around it:
// Tatte, Flour and Dunkin' go that way). Then this list, for brands with branches far beyond Boston whose names vary too much to count
// (Legal's are "Legal Sea Foods - Harborside", "Legal Harborside", "Legal C Bar"), or that have fewer than six here. A name with two or
// three places, all of them here (Santarpio's, Pammy's), is a local group, not a chain. Counts: Overture's places in our box, 24 Dec 2026.
const CHAINS = [
  [/^honeygrow\b/i, "honeygrow: a chain from Philadelphia, branches in several states; 4 in our box"],
  [/^legal (sea ?foods|harborside|c bar|on the mystic|crossing|test kitchen)\b/i, "Legal Sea Foods: a New England chain under several names; 26 in our box"],
  [/\bbuffalo wild wings\b/i, "Buffalo Wild Wings: a national chain; 1 in our box"],
  [/\bgong ?cha\b/i, "Gong Cha: an international tea chain; 18 in our box under several spellings"],
  [/^hey ?tea\b/i, "HeyTea: an international tea chain; 4 in our box"],
  [/\blandwer\b/i, "Cafe Landwer: an international chain; 3 in our box"],
  [/^bb\.q\b|^bbq chicken$/i, "bb.q Chicken: an international chain; 11 in our box (with its dot, or the whole name: BBQ Joint isn't it)"],
  // Read name by name on 24 Dec 2026 (all 1,641 that could be suggested), each against its own site or its licence. What each brand is,
  // is general knowledge, not a source's: a row here that's wrong goes out by a person's word. Groups of a few places in a few cities
  // (Blue Ribbon, Hawksmoor, Totto Ramen, Momosan, Eventide, Swingers) stay on the list.
  [/^(eataly|salt (&|and) straw|olive garden|maggiano'?s|del frisco'?s|wolfgang'?s steakhouse|elephant (&|and) castle|sugar factory|cinnabon|the peach cobbler factory|froyo ?world|kong dog)\b/i, "a national chain"],
  [/^capital one caf/i, "Capital One Café: a bank's, in many cities"],
  [/\b(courtyard (by )?marriott|double ?tree|holiday inn|hampton inn|residence inn|embassy suites|best western)\b/i, "a hotel chain's own dining room"],
  [/^genji( sushi( bar)?)?$/i, "Genji: the sushi counter inside Whole Foods"],
  [/^(tiger sugar|happy lemon|coco bubble tea|vivi bubble tea|yi ?fang|machi machi|molly tea|tsaocaa|hey! i am yogost|teazzi|matcha cafe maiko|nana'?s green tea|bambu|cotti coffee)\b|\bone zo$/i, "a tea or coffee chain in many cities"],
  [/^(la maison du chocolat|venchi|van leeuwen|uncle tetsu)\b/i, "a sweets chain in many cities"],
  [/^(7th street burger|all'?antico vinaio|naya$|for five coffee)/i, "a chain from another city with many branches"],
  [/^(da long yi|happy lamb|ygf malatang|zhengxin|hokkaido ramen santouka|kajiken|friendship bbq)\b/i, "an international restaurant chain"],
  [/^(boloco|bon me|flour bakery|tasty burger|emack (&|and) bolio'?s|pressed cafe|saloniki|comella'?s|pavement coffeehouse)\b|^pavement$/i, "a local chain: six or more places by its own site, under names that vary"],
];
/** Why a name is a chain's, or null. (A brand Overture names, and six of one name, are the build's own two tests.) */
export const chainOf = name => CHAINS.find(([test]) => test.test(name))?.[1] ?? null;
// A park this long and thin (a corridor, a riverbank, a mall along an avenue) has no one point to send a person to: its pin can be five
// kilometres from its other end. metres: its longest line, and its area over that.
export const isStrip = (span, width) => span > 400 && width < 40 || span > 900 && width < 80;
/** Two places to eat at one door, one of them known only from the licensing board: usually whoever was there before. [[it, the other], …] */
export function sameDoor(places) {
  const doors = Map.groupBy(places.filter(c => c.witnesses?.length && addressKey(c.licence?.address ?? c.street)), c => addressKey(c.licence?.address ?? c.street));
  return [...doors.values()].flatMap(there => { const found = there.find(c => c.licence); return found ? there.filter(c => !c.licence).map(c => [c, found]) : []; });
}
// Not for the public: inside a hospital, a school, a college or a company, by what its licence calls it.
const INSIDE = /\bhospital\b|\bmedical center\b|universit|\bcollege\b|\bschool\b|\bacademy\b|\bcampus\b|@ ?(b\.?u\.?|mit|harvard|northeastern|suffolk|emerson|simmons|wentworth|berklee)\b|\(g\.s\.u\.\)/i;
const CATERER = /\b(flik|sodexo|aramark|bon app[eé]tit management|restaurant associates|compass group|guckenheimer|levy premium|canteen vending|unidine|morrison|chartwells|fooda|eurest)\b/i; // a licence holder's, never a sign's
// A kitchen that makes food to sell elsewhere, by what its licence says; a unit in a shared building only leaves the question open.
const PRODUCTION = /commissary|prep (&|and) storage|@ ?cwk\b|commonwealth kitchen|production kitchen|main (bq )?kitchen/i;
// A kitchen shared by many, or one that makes food to sell elsewhere, by a unit its licence names.
const SHARED_KITCHEN = /lower level|\(lower\)|\blower\b|\bK-?\d{2,3}\b|kitchen ?(no\.?|#) ?\d+/i;
const CROWDED = 8; // licences at one address from which it may be a shared kitchen
/** Buildings where makers rent a kitchen, by address: CommonWealth Kitchen's, and any with eight licences or more where most name a unit. [key, how many] */
export function sharedKitchens(licences) {
  const doors = Map.groupBy(licences.filter(l => addressKey(l.address)), l => addressKey(l.address));
  return new Map([...doors].filter(([key, there]) => key === "196 quincy st" || there.length >= CROWDED && there.filter(l => SHARED_KITCHEN.test(l.names.join(" "))).length > there.length / 2).map(([key, there]) => [key, there.length]));
}
const LIQUOR = /\b(liquors?|wine cellar|wines? (&|and) spirits|spirits|package store|beer (&|and) wine)\b/i;
const CAMPUS = /^(college_university|university|college|hospital)$/; // and a dining hall: Overture's cafeteria named so
/** Buildings that are a college's or a hospital's, by address: one with a dining hall, or where more than a fifth of what Overture knows (and more than one) is theirs. An office tower with a college's desk in it isn't. */
export function theirBuildings(overture) {
  const doors = Map.groupBy(overture.filter(r => addressKey(r.street)), r => addressKey(r.street)), theirs = r => CAMPUS.test(r.what ?? "") || /universit|\bcollege\b|\bhospital\b/i.test(r.name);
  return new Map([...doors].flatMap(([key, there]) => {
    const hall = there.find(r => r.what === "cafeteria" && /dining hall/i.test(r.name)), own = there.filter(theirs);
    return hall ? [[key, hall.name]] : own.length > 1 && own.length > there.length / 5 ? [[key, own[0].name]] : [];
  }));
}
const SPORTY = /league|field|court|stadium|baseball|softball|soccer|football|basketball|tennis|track|athletic|sports_club|playground/;
const MINOR_ACRES = 1; // under it, a green is a stop only when a person has checked it (examples in docs/architecture/places.md)
const YEAR_MS = 365 * 86_400_000;

const round = v => +v.toFixed(5), at = (lat, lng) => [round(lat), round(lng)];
const squareMetres = polys => Math.abs(polys.reduce((sum, poly) => sum + poly[0].reduce((s, [x, y], i) => { const [px, py] = poly[0][i ? i - 1 : poly[0].length - 1]; return s + (px * 82300) * (y * 111132) - (x * 82300) * (py * 111132); }, 0) / 2, 0));
const sortBy = (list, key) => [...list].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
const DAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
/** "Mon 10-18; Tue 12-20; … Sun closed" as Google's periods. */
export function hoursFrom(text) {
  const t = s => { const [h, m = 0] = s.split(":").map(Number); return { hour: h, minute: m }; };
  return { periods: text.split(";").map(part => part.trim().split(/\s+/)).filter(([, span]) => span !== "closed").map(([day, span]) => {
    const [from, to] = span.split("-"), close = t(to), late = close.hour >= 24; // "9-26": until 2 am
    return { open: { day: DAYS[day], ...t(from) }, close: { day: late ? (DAYS[day] + 1) % 7 : DAYS[day], hour: close.hour % 24, minute: close.minute } };
  }) };
}
/** Why a new list would do harm beside the last one, or null: more than 5% of its places gone, or a neighborhood left empty. now: [[n, neighborhood]]. */
export function wouldHurt(last, now) {
  const kept = new Set(now.map(([n]) => n)), gone = last.places.filter(row => !kept.has(row[0])).length;
  if (gone > 0.05 * last.places.length) return `${gone} of the last list's ${last.places.length} places would go (more than 5%)`;
  const emptied = [...new Set(last.places.map(row => row[5]).filter(Boolean))].filter(hood => !now.some(([, h]) => h === hood)).sort();
  return emptied.length ? `${emptied.join(", ")} would have no place left` : null;
}
/**
 * What a page read gives a place for the list's day: its hours (the season's, when the page gives a season's: "11-01" to "04-14"),
 * and its dated closures still to come, Boston days, both ends included.
 */
export function pagedFacts(info, url, day) {
  const md = day.slice(5), season = info.seasons?.find(([from, to]) => from <= to ? md >= from && md <= to : md >= from || md <= to);
  const hours = season?.[2] ?? info.hours, closed = (info.closures ?? []).filter(([, to]) => to >= day);
  return { ...(hours && { hours: hoursFrom(hours), hoursBy: url }), ...(closed.length && { closed, closedBy: url }) };
}
/** The founder's checks: the rows of lib/place-facts.mjs with a ✓, by Google's id. */
export const founderChecked = text => new Set([...text.matchAll(/"([^"]+)":\s*\[[^\]]*\],?\s*\/\/[^\n]*✓/g)].map(m => m[1]));

export function build({ raw, out, first = false, accept = null, python = process.env.PYTHON ?? "python3" }) {
  const sources = JSON.parse(readFileSync(join(raw, "sources.json"), "utf8")), read = name => JSON.parse(openSource(raw, sources, name));
  const day = Object.values(sources).map(s => s.read).sort().at(-1), release = sources["overture-places.parquet"].release;
  const own = name => existsSync(join(out, name)) ? JSON.parse(readFileSync(join(out, name), "utf8")) : null;
  const fromPage = ([, , , url, , info]) => pagedFacts(info, url, day);
  const ledger = own("ledger.json") ?? (first ? EMPTY_LEDGER : refuse("no ledger.json in --out: without it every place would get a new id. --first only for the very first build"));
  const corrections = own("corrections.json")?.rows ?? [], sites = own("sites.json")?.rows ?? [], last = own("boston.json");
  for (const [, name, , url, seenOn] of sites) if (sources[url]?.kind !== "page" || sources[url].read !== seenOn) refuse(`${name}: its page (${url}) isn't named in sources.json as read on ${seenOn} (node scripts/places/pages.mjs)`);
  const said = new Map(), why = {}, waits = [], tally = (reason, n = 1) => { why[reason] = (why[reason] ?? 0) + n; };
  const note = (key, field, value, by) => { const s = said.get(key) ?? {}; s[field] = { value, by }; said.set(key, s); };

  // ---------- the city's outlines ----------
  const hoods = read("neighborhoods.geojson").features.map(f => [f.properties.name, polygons(f.geometry)]), hoodOf = outlineFinder(hoods);
  const area = point => hoodOf(point);

  // ---------- Overture ----------
  openSource(raw, sources, "overture-places.parquet");
  const rows = execFileSync(python, ["-I", join(dirname(new URL(import.meta.url).pathname), "overture.py"), join(raw, "overture-places.parquet")], { encoding: "utf8", maxBuffer: 1 << 30 })
    .trim().split("\n").map(line => JSON.parse(line));
  const chainName = name => [...words(signName(name))].sort().join(" "), named = new Map();
  for (const r of rows) named.set(chainName(r.name), (named.get(chainName(r.name)) ?? 0) + 1);
  const everyOverture = [], candidates = [];
  for (const r of rows) {
    const point = at(r.lat, r.lng), hood = area(point), kind = kindOf(r.path), licences = [...new Set(r.licences)];
    const row = { key: `overture:${r.id}`, name: r.name, at: point, kind, what: r.kind, top: r.path[0] ?? null, conf: r.conf ?? 0, site: r.site, street: r.street, town: r.town, hood, licences, datasets: r.datasets };
    if (r.status === "permanently_closed") { tally("Overture says it closed for good"); continue; }
    if (!licences.every(l => RECORD_LICENCES.has(l))) { tally("a record under a licence we may not keep"); continue; }
    everyOverture.push(row);
    if (kind === undefined || kind === null) { tally("not a kind of place we'd send someone to"); continue; }
    if (r.status === "temporarily_closed") { tally("Overture says it's closed for now"); continue; }
    if (!hood) { tally("outside Boston"); continue; }
    if (r.brand || named.get(chainName(r.name)) >= 6 || chainOf(r.name) || chainOf(signName(r.name))) { tally("a chain"); continue; }
    if ((FOOD.has(kind) ? NOT_FOOD : NOT_A_STOP).test(r.name)) { tally("a name that isn't a place to go (a food bank, a framer, a gym)"); continue; }
    candidates.push({ ...row, aliases: [] });
  }
  // the same place twice: alike names within 75 m; the surest stays
  const kept = [], near = grid([], 80), seen = [];
  for (const c of sortBy(candidates, c => `${(2 - c.conf).toFixed(6)}${c.key}`)) {
    const twin = seen.find(s => metres(s.at, c.at) <= 75 && alike(words(s.name), words(c.name)));
    if (twin) { twin.aliases.push(c.key); tally("Overture has it twice"); continue; }
    seen.push(c); kept.push(c);
  }
  void near;

  // ---------- second witnesses ----------
  const located = (text) => { const m = /(-?[\d.]+)\s*,\s*(-?[\d.]+)/.exec(text ?? ""); return m && +m[1] > 42 ? at(+m[1], +m[2]) : null; };
  const inspections = read("inspections.json").filter(r => r.licstatus === "Active" && located(r.location) && /^(Eating|Retail Food)/.test(r.descript ?? ""))
    .map(r => ({ key: `licence:${r.licenseno}`, names: [r.businessname, r.dbaname].filter(Boolean), firm: r.businessname, trade: r.dbaname || r.businessname, at: located(r.location), address: (r.address ?? "").replace(/\s+/g, " ").trim(), result: r.result, last: (r.resultdttm ?? "").slice(0, 10), kitchen: /^Eating/.test(r.descript) }));
  const crowd = new Map(), halls = new Set(everyOverture.filter(r => /^(food_court|farmers_market)$/.test(r.what ?? "") || /food hall|public market|marketplace/i.test(r.name)).map(r => addressKey(r.street)).filter(Boolean));
  for (const l of inspections) crowd.set(addressKey(l.address), (crowd.get(addressKey(l.address)) ?? 0) + 1);
  const campus = theirBuildings(everyOverture), shared = sharedKitchens(inspections);
  const stale = new Date(new Date(`${day}T12:00:00Z`).getTime() - YEAR_MS).toISOString().slice(0, 10);
  const numbered = new Map();
  for (const l of inspections) if (/\bK-?\d{3}\b|kitchen ?#? ?\d{3}/i.test(l.names.join(" "))) numbered.set(l.address, (numbered.get(l.address) ?? 0) + 1);
  DOORS.push(["a delivery kitchen: five or more numbered kitchens at one address", l => numbered.get(l.address) >= 5]);
  const foodList = read("food-licences.json").filter(r => +r.latitude > 42).map(r => ({ names: [r.businessname, r.dbaname].filter(Boolean), at: at(+r.latitude, +r.longitude), year: +r.license_add_dt_tm.slice(0, 4) }));
  const board = read("licensing-board.json").filter(r => r.status === "Active").map(r => ({ key: `board:${r.license_num}`, names: [r.business_name, r.dba_name].filter(Boolean), firm: r.business_name, trade: r.dba_name || r.business_name, at: fromStatePlane(+r.gpsx, +r.gpsy), category: r.license_category, type: r.license_type })).filter(r => r.at);
  const shows = read("entertainment.json").filter(r => r.status === "Active").map(r => ({ key: `entertainment:${r.license_num}`, names: [r.business_name, r.dba_name].filter(Boolean), firm: r.business_name, trade: r.dba_name || r.business_name, at: fromStatePlane(+r.gpsx, +r.gpsy), unit: r.unit_type, address: r.address })).filter(r => r.at);
  const gInspections = grid(inspections), gFood = grid(foodList), gBoard = grid(board), gShows = grid(shows);
  // a licence vouches for a place by the name it trades under; a match on the company's name alone, when it trades as something else, waits for a person
  const named_ = (c, l) => l.trade ? sameOwner(words(c.name), words(l.trade)) : 0, firmOnly = [];
  const witness = (g, c, r, keep = () => true) => {
    const near = g.near(c.at, r).filter(keep), order = (a, b) => b.same - a.same || metres(a.l.at, c.at) - metres(b.l.at, c.at) || (a.l.key < b.l.key ? -1 : 1);
    const hit = near.map(l => ({ l, same: named_(c, l) })).filter(h => h.same).sort(order)[0]?.l;
    if (!hit) { const firm = near.find(l => l.firm && l.firm !== l.trade && sameOwner(words(c.name), words(l.firm))); if (firm) firmOnly.push([c, firm]); }
    return hit ?? null;
  };
  const out_ = [], placesByKey = new Map();
  for (const c of kept) {
    c.witnesses = [];
    if (FOOD.has(c.kind)) {
      const lic = witness(gInspections, c, 150), cv = lic ? null : witness(gBoard, c, 150, l => l.category === "Common Victualler");
      const club = witness(gBoard, c, 60, l => l.category === "Club"), liquor = witness(gBoard, c, 60, l => /^Retail/.test(l.type ?? ""));
      if (club) { out_.push([c, `a members' club (the licensing board's ${club.type})`]); continue; }
      if (["food_shop", "shop", "chocolate"].includes(c.kind) && LIQUOR.test(c.name)) { out_.push([c, "a liquor shop, by its name"]); continue; }
      if (LIQUOR.test(c.name)) { waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: "its name says it sells liquor: a liquor shop with a counter, or somewhere to eat? a person decides" }); continue; }
      if (c.kind === "food_shop" && liquor && sameName(c.name, liquor.trade)) { waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: `it holds the licensing board's ${liquor.type} licence, to sell alcohol to take away: a liquor shop or a food shop? a person decides` }); continue; }
      const door = DOORS.find(([, test]) => lic && test(lic) || test({ address: c.street ?? "", names: [] })); // by its licence's address or its own: settled before anybody is asked about it
      if (door) { out_.push([c, door[0]]); continue; }
      const said = [c.name, ...(lic ?? cv)?.names ?? []].join(" | "), licensed = ((lic ?? cv)?.names ?? []).join(" | ");
      if (INSIDE.test(licensed)) { out_.push([c, "inside a hospital, a school or a college, by its licence: for its patients, staff or students"]); continue; }
      if (INSIDE.test(c.name)) { waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: "its name puts it in a hospital, a school or a college: open to the public? a person decides" }); continue; }
      if (CATERER.test((lic ?? cv)?.firm ?? "")) { out_.push([c, "a company's own dining room: its licence is a contract caterer's"]); continue; }
      if (PRODUCTION.test(said)) { out_.push([c, "a production kitchen, by its licence"]); continue; }
      if (SHARED_KITCHEN.test(licensed)) { waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: `its licence names a unit (${licensed}): a stall in a food hall, or a kitchen in a shared building? a person decides` }); continue; }
      const where = addressKey(lic?.address ?? c.street);
      if ((lic ?? cv) && campus.has(where)) { waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: `in a building that's a college's or a hospital's (${campus.get(where)}): open to the public, or for those inside? a person decides` }); continue; }
      if (lic && shared.has(addressKey(lic.address))) { waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: `one of ${shared.get(addressKey(lic.address))} licences at ${lic.address}, where makers share kitchens: is there a door for the public? a person decides` }); continue; }
      if (/\s@\s/.test(said)) { waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: `its licence puts it inside somewhere else (${said}): open to the public? a person decides` }); continue; }
      if (lic) {
        if (lic.result === "HE_OutBus") { out_.push([c, "the last inspection found it out of business"]); continue; }
        if (["HE_VolClos", "HE_TSOP", "HE_Closure"].includes(lic.result)) { waits.push({ key: c.key, name: c.name, why: `shut at the last inspection (${lic.last}), until it passes again` }); continue; }
        if (lic.last < stale) { waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: `its last inspection was on ${lic.last || "no day"}, more than a year before this list: a person checks it's still there` }); tally("a last inspection more than a year old"); continue; }
        c.witnesses.push({ by: "the city's food inspections", key: lic.key, seen: lic.last, name: lic.names.join(" / ") });
        c.licence = lic; c.at = lic.at; c.atBy = "the city's position for its licence"; c.hood = area(lic.at) ?? c.hood; // the city's point first (PLACE-INTELLIGENCE, who wins)
        const years = gFood.near(lic.at, 30).filter(f => f.names.some(n => sameOwner(words(n), words(lic.names.at(-1))))).map(f => f.year);
        if (years.length) c.since = Math.min(...years);
      } else if (cv) c.witnesses.push({ by: "the licensing board's restaurant licence", key: cv.key, name: cv.names.join(" / ") });
    } else if (c.kind in PUTS_ON) {
      const show = witness(gShows, c, 150, l => PUTS_ON[c.kind].includes(l.unit)), licensed = witness(gBoard, c, 150, l => (BOARD[c.kind] ?? []).includes(l.type));
      for (const [l, by] of [[show, `the city's entertainment licence (${show?.unit})`], [licensed, `the licensing board (${licensed?.type})`]]) if (l) c.witnesses.push({ by, key: l.key, name: l.names.join(" / ") });
    }
  }
  for (const [c, reason] of out_) { tally(reason); note(c.key, "out", reason, "build"); }
  for (const [c, l] of firmOnly) if (!c.witnesses.length && !out_.some(([o]) => o === c)) waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: `the licence of ${l.firm} is close by, and it trades as ${l.trade}: a person says whether that's this place` });
  for (const [c, other] of sameDoor(kept.filter(c => FOOD.has(c.kind) && !out_.some(([o]) => o === c)))) if (!halls.has(addressKey(other.licence.address)) && !(crowd.get(addressKey(other.licence.address)) >= CROWDED)) {
    c.gone = true; tally("at one door with a place an inspector found there");
    waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, why: `only the licensing board knows it, and the city's inspectors found ${other.name} at the same door (${other.licence.last}): still there? a person decides` });
  }
  // two places on one licence are one: the one whose name the licence carries stays
  const byLicence = Map.groupBy(kept.filter(c => !c.gone && c.witnesses?.[0]?.key), c => c.witnesses[0].key);
  for (const [, group] of byLicence) if (group.length > 1) {
    const [stay, ...rest] = sortBy(group, c => `${(2 - (c.licence ? named_(c, c.licence) : sameOwner(words(c.name), words(c.witnesses[0].name.split(" / ").at(-1))))).toFixed(4)}${(2 - c.conf).toFixed(6)}${c.key}`);
    for (const c of rest) { stay.aliases.push(c.key, ...c.aliases); c.gone = true; tally("one licence, two names: one place"); }
  }

  // ---------- the city's own public places ----------
  const city = [], siteFor = (kind, name) => sites.find(([k, n, , , , info]) => k === kind && (n === name || info.was === name));
  const parts = new Map();
  for (const f of read("open-space.geojson").features) {
    const p = f.properties, name = p.SITE_NAME.trim().replace(/\s+(I{1,3}|IV|V)$/, "");
    if (!name) continue;
    parts.set(name, [...(parts.get(name) ?? []), { p, polys: polygons(f.geometry) }]);
  }
  const everyCity = [], gOverture = grid(everyOverture, 200), water = read("water.geojson").features.flatMap(f => polygons(f.geometry));
  // what's in it, by Overture's places inside its outline: only fields, courts and leagues, and it's more likely ball fields than a park to visit
  const onlyFields = (polys, point, span) => { const inside_ = gOverture.near(point, span / 2 + 50).filter(r => r.what && !/^(park|dog_park|public_plaza|geographic_entities)$/.test(r.what) && insideAny(r.at, polys));
    return inside_.length > 0 && inside_.every(r => SPORTY.test(r.what)) ? inside_.map(r => r.name) : null; };
  // Two parts of one name a kilometre apart are two places of that name (Winthrop Square downtown, and the one in Charlestown), not one long one.
  // shortcut: the bigger keeps the name and the smaller isn't on the list, until a person asks for it.
  const namesakes = group => { const [a, b] = group; return group.length === 2 && metres(pointFor(a.polys), pointFor(b.polys)) > 1000 ? [(a.p.ACRES ?? 0) >= (b.p.ACRES ?? 0) ? a : b] : group; };
  for (const [layerName, group] of sortBy([...parts].map(([name, group]) => [name, namesakes(group)]), ([name]) => name)) {
    const name = layerName.split("_")[0].trim(); // "Boston Nature Center_Visitor Ctr": the place, before the part the city adds after an underscore
    const acres = group.reduce((sum, { p }) => sum + (p.ACRES ?? 0), 0), { p } = group.reduce((a, b) => (a.p.ACRES ?? 0) >= (b.p.ACRES ?? 0) ? a : b), [min, rule] = OPEN_SPACE[p.TypeLong] ?? [Infinity, "park"];
    const point = landFor(group.flatMap(g => g.polys), water), key = `open-space:${layerName}`, city_ = p.OWNERSHIP.trim() === "City of Boston" && [p.OS_Mngmnt, p.OS_Own_Jur, p.AgncyJuris].some(v => /BPRD/.test(v ?? ""));
    let kind = rule === "beach_or_park" ? (/beach/i.test(name) ? "beach" : acres >= 10 ? "big_park" : "park") : rule === "park" && acres >= 10 ? "big_park" : rule;
    if (rule === "cemetery") kind = /burying/i.test(name) || siteFor("burying_ground", name) ? "burying_ground" : "cemetery";
    if (!point) { waits.push({ key, name, kind, why: "its middle is in the water, and there's no ground in its outline near it: a person says where you'd stand" }); continue; }
    const polys = group.flatMap(g => g.polys), corners = polys.flatMap(poly => poly[0]), span = Math.round(metres([Math.min(...corners.map(c => c[1])), Math.min(...corners.map(c => c[0]))], [Math.max(...corners.map(c => c[1])), Math.max(...corners.map(c => c[0]))]));
    const place = { key, name, at: point, kind, layer: "open space", hood: area(point), acres: Math.round(acres * 10) / 10, owner: p.OWNERSHIP.trim(), entry: city_ ? "city" : null, span, width: Math.round(acres * 4047 / Math.max(span, 1)),
      ...(["park", "big_park", "square", "wild", "beach"].includes(kind) && acres < MINOR_ACRES && { minor: true }) };
    if (["park", "big_park", "square"].includes(kind) && isStrip(place.span, place.width)) place.minor = true; // a beach is walked along: any point of it will do
    everyCity.push(place);
    // the tests read the city's own name, whole: what passed them before still does
    const skip = !OPEN_SPACE[p.TypeLong] ? `not a kind of open space we'd send someone to (${p.TypeLong.trim() || "no kind"})` : kind === "burying_ground" ? (siteFor("burying_ground", name)?.[5].closed ?? (siteFor("burying_ground", name) ? null : "a burying ground the city doesn't list as open"))
      : kind === "cemetery" && !/forest hills|mt\.? hope|mount hope/i.test(layerName) ? "a cemetery, not somewhere the city invites a walk"
      : /\bzoo\b/i.test(layerName) ? "a zoo: a gate and a ticket" : /\b(street|road)$/i.test(layerName) ? "a scrap of land named after a street"
      : p.DISTRICT?.trim() === "Harbor Islands" ? "on the harbor islands: a boat away" : acres < min ? "too small to be a stop"
      : !["burying_ground", "cemetery"].includes(kind) && OPEN_SPACE_SKIP.test(layerName) ? "not a park to visit (a campus, a ramp, a median)"
      : !["burying_ground", "cemetery"].includes(kind) && NOT_OPEN_SPACE_OWNER.has(p.OWNERSHIP.trim()) ? `land owned by ${p.OWNERSHIP.trim()}`
      : kind === "wild" && !["City of Boston", "Commonwealth of Massachusetts"].includes(p.OWNERSHIP.trim()) ? "an urban wild that isn't public land"
      : ["park", "big_park"].includes(kind) && PLAY.test(layerName) ? "a ball field, a court or a playground" : SCRAP.test(layerName) ? "a scrap of land by a road" : !place.hood ? "outside Boston" : null;
    if (skip) { tally(skip); continue; }
    const fields = ["park", "big_park"].includes(kind) && acres < 10 ? onlyFields(polys, point, span) : null;
    if (fields) { waits.push({ key, name, kind, hood: place.hood, why: `everything a source names inside it is a field, a court or a league (${fields.join(", ")}): a park to visit, or ball fields? a person decides` }); continue; }
    const site = ["burying_ground", "cemetery"].includes(kind) ? siteFor(kind, name) : null, paged = site && fromPage(site);
    city.push({ ...place, name: site?.[5].name ?? name, witnesses: [{ by: "the city's map of open space", key }, ...(site ? [{ by: kind === "cemetery" ? "its own page" : "the city's page", url: site[3], seen: site[4] }] : [])], ...paged });
  }
  for (const f of read("libraries.geojson").features) {
    const branch = f.properties.BRANCH, site = siteFor("library", branch), point = at(f.geometry.coordinates[1], f.geometry.coordinates[0]), key = `library:${branch}`;
    const name = site?.[5].name ?? `${site?.[1] ?? branch} Library`;
    everyCity.push({ key, name, at: point, kind: "library", layer: "library", hood: area(point), street: site?.[2]?.split(",")[0] });
    if (!site) { waits.push({ key, name, why: "on the city's map of libraries; the library's own list wasn't read for it" }); continue; }
    if (site[5].closed) { tally(`a library that's closed (${site[5].closed})`); note(key, "out", site[5].closed, site[3]); continue; }
    // the city's map and the library's page at different addresses: Overture's library at the page's address, when it's far from the city's point
    const there = addressKey(site[2].split(",")[0]) !== addressKey(f.properties.ST_ADDRESS) ? everyOverture.find(r => /library/i.test(r.name) && addressKey(r.street) === addressKey(site[2].split(",")[0])) : null;
    const moved = there && metres(there.at, point) > 100 ? there : null;
    city.push({ key, name, at: moved?.at ?? point, kind: "library", layer: "library", hood: area(moved?.at ?? point), address: site[2], access: "walk-in", ...fromPage(site), ...(moved && { atBy: `Overture's library at the address its page gives (${site[2]}); the city's map has ${f.properties.ST_ADDRESS}` }),
      witnesses: [{ by: "the city's map of libraries", key }, { by: "the library's own page", url: site[3], seen: site[4] }] });
  }
  // a library missing from the city's map, found by Overture at the address the library gives
  for (const [kind, branch, address, url, seenOn, info] of sites) if (kind === "library" && !info.closed && !city.some(c => c.key === `library:${branch}` || c.key === `library:${info.was}`)) {
    const match = everyOverture.find(r => addressKey(r.street) === addressKey(address.split(",")[0]) && /library/i.test(r.name));
    if (!match) { waits.push({ key: `library:${branch}`, name: branch, why: "the library lists it; no source of ours places it" }); continue; }
    city.push({ key: `library:${branch}`, name: info.name ?? `${branch} Library`, at: match.at, kind: "library", layer: "library", hood: area(match.at), address, ...fromPage([kind, branch, address, url, seenOn, info]), access: "walk-in", aliases: [match.key],
      witnesses: [{ by: "Overture's place at that address", key: match.key }, { by: "the library's own page", url, seen: seenOn }] });
    everyCity.push({ key: `library:${branch}`, name: info.name ?? `${branch} Library`, at: match.at, kind: "library", layer: "library", hood: area(match.at), street: address.split(",")[0] });
  }
  const designated = [];
  for (const f of read("landmarks.geojson").features) {
    const p = f.properties, name = (p.Name_of_Pr ?? "").trim(), point = pointFor(polygons(f.geometry)), key = `landmark:${p.Petition ?? name}`;
    if (!name) continue;
    everyCity.push({ key, name, at: point, kind: "landmark", layer: "landmark", hood: area(point) });
    const skip = p.F8 !== "Yes" ? "a landmark petition the city hasn't decided" : /demolish/i.test(p.Areas_Desi ?? "") ? "a landmark that was demolished" : /^\d|^Sidewalk Clock|^Boston Public Library|Burying Ground/i.test(name) ? "a landmark that's a clock, a bare address or on the list as something else"
      : /^\s*interior/i.test(p.Areas_Desi ?? "") ? "a landmark for its inside only" : squareMetres(polygons(f.geometry)) > 40000 ? "a landmark that's a whole park or district: its parks are on the list themselves" : null;
    if (skip) { tally(skip); continue; }
    designated.push({ key, name, at: point, kind: "landmark", layer: "landmark", hood: area(point), access: "outside", witnesses: [{ by: "the city's designated landmarks", key }] });
  }
  const museums = kept.filter(c => ["museum", "art_museum", "history_museum"].includes(c.kind));
  for (const l of designated) {
    const twin = [...city, ...museums].find(q => metres(q.at, l.at) < (q.layer === "open space" ? 1200 : 120) && alike(words(q.name), words(l.name)) >= 0.75);
    if (twin) { tally("a landmark we have already as a park, a museum or a library"); continue; }
    if (l.hood) city.push(l);
  }

  // ---------- what places say on their own pages ----------
  for (const [kind, name, address, url, seenOn, info] of sites) {
    if (["library", "burying_ground", "cemetery"].includes(kind)) continue; // read with the city's own places, above
    const c = kept.find(k => k.key === info.key) ?? kept.find(k => alike(words(k.name), words(name)) >= 0.75 && (!address || addressKey(k.street) === addressKey(address.split(",")[0])));
    if (!c) { waits.push({ key: info.key ?? `site:${url}`, name, why: "its own page was read, and our list doesn't have it" }); continue; }
    if (info.unclear) { waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, site: url, why: `its own page was read (${seenOn}): ${info.unclear}` }); continue; }
    if (info.closed) { c.gone = true; tally("its own page says it's closed"); note(c.key, "out", info.closed, url); waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, site: url, why: `closed, its own page says (${seenOn}): ${info.closed}` }); continue; }
    c.witnesses.push({ by: "its own page", url, seen: seenOn, says: info.says });
    if (info.access !== undefined) c.access = info.access;
    Object.assign(c, fromPage([kind, name, address, url, seenOn, info]));
    if (info.seasonal) { c.gone = true; waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, site: url, why: `open for a season whose dates we don't know (${info.seasonal}): a person writes its months` }); continue; }
  }

  // ---------- trust, and what waits ----------
  const list = [];
  for (const c of kept) {
    if (c.gone || out_.some(([o]) => o === c)) continue;
    if (c.witnesses.length) list.push({ ...c, trust: "confirmed" });
    else if (!FOOD.has(c.kind) && c.conf >= 0.96) waits.push({ key: c.key, name: c.name, kind: c.kind, hood: c.hood, site: c.site, why: "only Overture knows it: its own page, or a person, can confirm it" });
    else tally(FOOD.has(c.kind) ? "food with no licence of its own nearby: one source" : "one source, and not sure enough");
  }
  list.push(...city.map(c => ({ ...c, trust: "confirmed", conf: 1, aliases: c.aliases ?? [] })));

  // ---------- people's corrections (rule 6), then the founder's checks ----------
  const byKey = new Map();
  for (const p of list) for (const k of [p.key, ...p.aliases]) byKey.set(k, p);
  for (const row of sortBy(corrections, r => `${r.key}${r.on}${r.do}`)) {
    const p = byKey.get(row.key);
    if (!p) continue;
    if (row.do === "out") { p.gone = `${row.why} (${row.by}, ${row.on})`; tally("taken out by a correction"); }
    else if (row.do === "hold") { p.gone = true; waits.push({ key: p.key, name: p.name, kind: p.kind, hood: p.hood, why: `${row.why} (${row.by}, ${row.on})` }); }
    else if (row.do === "name") {
      // a person's word stands; the research's and an assistant's only where the data bears it out: the source's name cut, or the licence's trading name
      const ground = !/research|assistant/i.test(row.by) ? row.why : row.value === signName(p.name) ? "the source's name, its company's ending or branch cut"
        : p.licence && plain(row.value) === plain(signName(p.licence.trade)) ? "the licence's trading name" : null;
      if (!ground) { tally("a rename the research gave no ground for: the source's own name stays"); continue; }
      note(p.key, "name", row.value, `${row.by}, ${row.on}: ${ground}`); p.name = row.value; p.named = true;
    }
    else if (row.do === "kind" && KINDS[row.value]) { p.kind = row.value; note(p.key, "kind", row.value, `${row.by}, ${row.on}`); }
    else if (row.do === "access") { p.access = row.value; note(p.key, "access", row.value, `${row.by}, ${row.on}`); }
    else if (row.do === "area") { p.hood = row.value; note(p.key, "area", row.value, `${row.by}, ${row.on}: ${row.why}`); }
    else if (row.do === "move") { p.at = row.value; p.movedBy = `${row.by}, ${row.on}`; }
    else if (row.do === "fine" && !/assistant|script|build|research/i.test(row.by)) { p.trust = "checked"; p.checkedOn = row.on; p.checkedBy = row.by; }
  }
  let places = list.filter(p => !p.gone);
  for (const p of places) if (!p.named) {
    const sign = firmName(p.name) && p.licence ? signName(p.licence.names.at(-1)) : signName(p.name);
    if (sign && sign !== p.name) { note(p.key, "name", sign, firmName(p.name) && p.licence ? "the licence's trading name" : "the sign's name: branch and company cut"); p.name = sign; }
  }
  // a chain known only once it has the name on its sign
  for (const p of places) if (p.trust !== "checked" && chainOf(p.name)) { p.gone = true; tally("a chain"); note(p.key, "out", chainOf(p.name), "build"); }
  places = places.filter(p => !p.gone);

  // ---------- our walks' places ----------
  const lines = new Map();
  for (const f of read("streets.geojson").features) {
    const pr = f.properties, name = plain(`${pr.st_name ?? ""} ${pr.st_type ?? ""}`).trim(), hood = plain(pr.nbhd_l ?? ""), c = f.geometry.coordinates;
    if (!name || f.geometry.type !== "LineString") continue;
    const length = c.slice(1).reduce((sum, p, i) => sum + metres([p[1], p[0]], [c[i][1], c[i][0]]), 0), mid = c[Math.floor(c.length / 2)];
    const group = lines.get(`${name}|${hood}`) ?? { name, hoods: [hood], metres: 0, mids: [] };
    group.metres += length; group.mids.push([mid[1], mid[0], length]); lines.set(`${name}|${hood}`, group);
  }
  const streets = new Map(), streetLines = new Map();
  for (const f of read("streets.geojson").features) {
    const pr = f.properties, name = plain(`${pr.st_name ?? ""} ${pr.st_type ?? ""}`).trim();
    if (name && f.geometry.type === "LineString") streetLines.set(name, [...(streetLines.get(name) ?? []), f.geometry.coordinates.map(([lng, lat]) => [lat, lng])]);
  }
  for (const g of lines.values()) {
    const total = g.mids.reduce((s, m) => s + m[2], 0), centre = [g.mids.reduce((s, m) => s + m[0] * m[2], 0) / total, g.mids.reduce((s, m) => s + m[1] * m[2], 0) / total];
    const nearest = g.mids.reduce((a, b) => metres(a, centre) <= metres(b, centre) ? a : b);
    streets.set(g.name, [...(streets.get(g.name) ?? []), { metres: g.metres, at: at(nearest[0], nearest[1]), hoods: g.hoods }]);
  }
  const routes = JSON.parse(readFileSync(new URL("../../public/routes.json", import.meta.url), "utf8")), stops = stopsOf(routes);
  const curated = resolveStops(stops, { overture: everyOverture, city: everyCity.filter(c => c.hood), addresses: read("addresses.json").found, streets, streetLines, categoryOf: id => PLACE_FACTS.get(id)?.category ?? null });
  const checkedByFounder = founderChecked(readFileSync(new URL("../../lib/place-facts.mjs", import.meta.url), "utf8"));
  const FOUNDER_KIND = { restaurant: "restaurant", cafe: "cafe", museum: "museum", park: "park", theater: "stage", neighborhood: "shop" };
  const same = {};
  for (const r of curated) {
    if (!r.at) continue;
    let p = byKey.get(r.key);
    if (p?.gone) p = null;
    // already on the list under another source's key: the same name, close by our own positions
    p ??= places.find(q => !q.gone && metres(q.at, r.at) <= 100 && [r.name, ...r.queries.map(x => x.split(",")[0])].some(n => sameName(n, q.name))) ?? null;
    if (!p) {
      const ov = everyOverture.find(o => o.key === r.key), c = everyCity.find(o => o.key === r.key), facts = r.placeId && PLACE_FACTS.get(r.placeId);
      // what it is: Overture's kind, the city's (but a museum the city lists as a landmark is the founder's museum), the founder's, or just a place
      const founder = FOUNDER_KIND[facts?.category], foodClash = FOOD.has(ov?.kind) && facts && !["restaurant", "cafe"].includes(facts.category); // a market Overture calls a donut shop
      const kind = (ov?.kind && KINDS[ov.kind] && !foodClash ? ov.kind : null) ?? (c && c.layer !== "landmark" ? c.kind : null) ?? (r.by === "street" ? "street" : founder) ?? c?.kind ?? "place";
      p = { key: r.key, name: c?.name ?? r.name, at: r.at, kind, hood: area(r.at), town: ov?.town, trust: "listed", aliases: [], witnesses: r.evidence.map(by => ({ by })), listed: true };
      places.push(p); byKey.set(r.key, p);
    }
    p.walks = [...new Set([...(p.walks ?? []), ...r.walks])];
    if (r.placeId) {
      same[r.placeId] = p;
      if (checkedByFounder.has(r.placeId)) {
        const { category, ...facts } = PLACE_FACTS.get(r.placeId);
        Object.assign(p, { trust: "checked", checkedOn: "2026-12-22", checkedBy: "the founder (lib/place-facts.mjs, Op 99)", facts });
      }
    }
  }

  // ---------- where a light goes ----------
  // A stop of ours without a position: a long street, a mall, or a place the sources name a little differently. Somebody's dated word (a "light" row)
  // says which of the sources' places it is, or its middle. Near enough for a light on a map of the whole city, and for nothing else.
  const lights = {}, middleOf = lines => { const ends = lines.flat(), centre = [0, 1].map(i => ends.reduce((sum, p) => sum + p[i], 0) / ends.length); return ends.reduce((a, b) => metres(a, centre) <= metres(b, centre) ? a : b); };
  for (const row of corrections.filter(r => r.do === "light")) {
    const [, kind, name] = /^(street|label):(.+)$/.exec(row.key) ?? [], stretch = kind === "street" ? (streetLines.get(name) ?? []).filter(line => !row.in || area(line[Math.floor(line.length / 2)]) === row.in) : [];
    const spot = kind === "street" ? stretch.length && middleOf(stretch) : kind === "label" ? NEIGHBORHOODS.find(label => label.name === name)?.point : (everyOverture.find(o => o.key === row.key) ?? everyCity.find(o => o.key === row.key))?.at;
    if (!spot) refuse(`no source has ${row.key}, which ${row.by} gave for the light of ${row.name}`);
    for (const r of curated) if (r.name === row.name && !same[r.placeId]) lights[r.placeId ?? nameKey(r.name)] = [...at(...spot), area(spot) ?? "", ...(row.about ? [1] : [])]; // 1: long or wide, so it's only about there
  }

  // ---------- who is who ----------
  places = sortBy(places, p => p.key);
  const named2 = n => { if (n.length > 80 || /https?:|www\.|[<>{}@\u0000-\u001f]/i.test(n)) return false; return true; };
  for (const p of places) if (!named2(p.name)) { p.gone = true; waits.push({ key: p.key, name: p.name.slice(0, 80), why: "a name with a link, odd characters or more than 80 of them" }); }
  places = places.filter(p => !p.gone);
  const ids = assignNumbers(places.map(p => ({ keys: [p.key, ...sortBy(p.aliases, a => a)], name: p.name, at: p.at })), ledger, day);
  places.forEach((p, i) => { p.n = ids.numbers[i]; });

  // ---------- would this list hurt? (rule 7) ----------
  const hurt = last && wouldHurt(last, places.map(p => [p.n, p.hood ?? p.town ?? ""]));
  if (hurt && !accept) refuse(`${hurt}: the last good list stays (a person who means it: --accept "why")`);

  // Names more than one place round here goes by (Overture's in our box, a second one more than 300 m off): a stop known only by such a name could be
  // either, so it's never taken for ours (lib/open-places.mjs, `named`).
  const spots = Map.groupBy(rows, r => chainName(r.name)), shared_ = p => (spots.get(chainName(p.name)) ?? []).some(r => metres([r.lat, r.lng], p.at) > 300);

  // ---------- the file ----------
  const rowOf = p => {
    const more = {};
    if (p.address ?? p.street) more.address = p.address ?? p.street;
    if (p.hours) more.hours = p.hours;
    if (p.checkedOn) more.checkedOn = p.checkedOn;
    if (p.facts) more.facts = p.facts;
    if (p.access !== undefined && p.access !== KINDS[p.kind].access) more.access = p.access;
    if (p.entry) more.entry = p.entry;
    if (p.closed) more.closed = p.closed;
    if (p.minor && p.trust !== "checked") more.minor = true;
    return [p.n, p.name, p.at[0], p.at[1], p.kind, p.hood ?? p.town ?? "", p.trust, p.since ?? 0, ...(Object.keys(more).length ? [more] : [])];
  };
  const file = { v: 2, built: day, release, credits: ["Places: Overture Maps Foundation (CDLA-Permissive-2.0, Apache-2.0, CC0-1.0)", "City of Boston open data (PDDL, public domain)", "Library hours: Boston Public Library"],
    kinds: KINDS, places: sortBy(places, p => `${p.hood ?? p.town ?? ""}|${(p.at[0] + 1).toFixed(5)}|${p.n}`).map(rowOf), // neighbors together: it packs smaller
    same: Object.fromEntries([...sortBy(Object.entries(same), ([id]) => id).map(([id, p]) => [id, p.n]), ...Object.entries(mergedInto(ids.ledger)).map(([n, into]) => [ourId(+n), +into])]),
    lights: Object.fromEntries(sortBy(Object.entries(lights), ([id]) => id)), shared: places.filter(shared_).map(p => p.n).sort((a, b) => a - b) };
  for (const row of file.places) if (row.length > 9 || typeof row[2] !== "number" || Object.keys(row[8] ?? {}).some(k => GOOGLE.includes(k) && k !== "hours")) refuse(`a row of the wrong shape: ${row[1]}`);
  for (const p of places) if (p.hours && !p.hoursBy && !p.checkedOn) refuse(`hours for ${p.name} with nobody to say where they came from`);
  const audit = { built: day, release, ...(hurt && { accepted: { hurt, why: accept } }), sources: Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, { who: v.who, licence: v.licence, read: v.read, sha256: v.sha256 }])),
    places: Object.fromEntries(sortBy(places, p => p.n).map(p => [p.n, { keys: [p.key, ...p.aliases], kind: p.kind, trust: p.trust, witnesses: p.witnesses ?? [], said: said.get(p.key) ?? {},
      at: p.movedBy ?? p.atBy ?? (p.layer ? `the city's ${p.layer}` : p.listed ? p.witnesses[0]?.by : "Overture"), ...(p.closedBy && { closed: [p.closed, p.closedBy] }), ...(p.acres != null && { acres: p.acres }), ...(p.hoursBy && { hours: p.hoursBy }), ...(p.checkedBy && { checked: [p.checkedBy, p.checkedOn] }),
      ...(p.walks && { walks: p.walks }), ...(p.conf < 1 && { overture: { conf: +p.conf.toFixed(3), what: p.what, site: p.site, datasets: p.datasets } }), ...(p.entry && { entry: "the city's parks rule, 6 am to 11:30 pm (boston.gov, Parks rules and regulations, section 1(f), read 24 Dec 2026)" }) }])) };
  return { file, audit, ledger: ids.ledger, ids, curated: curated.map(r => ({ ...r, n: r.at ? byKey.get(r.key)?.n ?? null : null })), waits: sortBy(waits, w => w.key), why, places, day, stops };
}

const order = value => JSON.stringify(value) + "\n";
if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
  const raw = arg("--raw"), out = arg("--out"), app = arg("--app");
  if (!raw || !out) { console.error("node scripts/places/build.mjs --raw <folder> --out <folder> [--app public/places/boston.json] [--first]"); process.exit(2); }
  try {
    const got = build({ raw, out, first: process.argv.includes("--first"), accept: arg("--accept") });
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, "boston.json"), order(got.file));
    writeFileSync(join(out, "boston.audit.json"), JSON.stringify(got.audit, null, 1) + "\n");
    writeFileSync(join(out, "ledger.json"), JSON.stringify(got.ledger, null, 1) + "\n");
    writeFileSync(join(out, "curated.json"), JSON.stringify(got.curated, null, 1) + "\n");
    writeFileSync(join(out, "queue.json"), JSON.stringify(got.waits, null, 1) + "\n");
    if (app) { mkdirSync(dirname(app), { recursive: true }); copyFileSync(join(out, "boston.json"), app); }
    const t = got.file.places.reduce((s, r) => ({ ...s, [r[6]]: (s[r[6]] ?? 0) + 1 }), {});
    console.log(`${got.file.places.length} places (${Object.entries(t).map(([k, v]) => `${v} ${k}`).join(", ")}); new ${got.ids.born.length}, gone ${got.ids.retired.length}, merged ${got.ids.merged.length}; ${got.waits.length} wait for a person; built ${got.day}`);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    console.error(`Not built: ${error.message}`); process.exit(1);
  }
}
