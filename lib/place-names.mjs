// Where a place is that somebody added by its name. The app's search is Google's, and where Google says a place is may not go on a map of ours. So the
// name is looked up in open data: every name round Boston that at most six places go by, in 256 small files (scripts/places/name-index.mjs). A phone asks
// for the few its names are in, and our own site is all it asks. A name says what, not where: alone it proves nothing (lib/visits.mjs).
// In a file: { "copper kettle": …, "union|bar grill": …, "public garden|=": … }: a core, and the kind its name says, where it says one (partsOf).

import { CITIES, NEIGHBORHOODS } from "./area-labels.mjs";

/** A name as two people might write it: capitals, accents, "the", "&" and "Boston" at its end make no difference. */
export const plainName = name => name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’‘`]/g, "").replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/^the /, "").replace(/ boston$/, "");
const FOOD = "bar|cafe|caffe|coffee|restaurant|ristorante|trattoria|osteria|grill|grille|kitchen|tavern|pub|taproom|lounge|eatery|bistro|brasserie|diner|pizzeria|bakery", SHOP = "shop|shoppe|store|market|holiday market|holiday village|winter village", FIRM = "and|co|company|inc|llc";
const KIND = `(?:${FOOD}|${SHOP}|${FIRM})`, TAIL = new RegExp(` (${KIND})$`), BARE = new RegExp(`^${KIND}$`), says = { caffe: "cafe", ristorante: "restaurant", trattoria: "restaurant", osteria: "restaurant", eatery: "restaurant", grille: "grill", shoppe: "shop" };
const WHERE = new Set([...NEIGHBORHOODS, ...CITIES].map(({ name }) => plainName(name))), BRANCH = new RegExp(` (?:${[...WHERE].sort((a, b) => b.length - a.length).join("|")})$`), firm = new Set(FIRM.split("|"));
/**
 * A name in two: { core, kind }. kind: the words at its end that only say what kind of place it is, "bakery cafe"; core: what's left without them, and without which branch it is.
 * "Central Perk Coffee Co" and "Central Perk" have one core, and so have "Giacomo's" and "Giacomo's North End". Never cut down to a neighborhood alone: "Chinatown Bakery" isn't Chinatown.
 */
export function partsOf(name) {
  let core = plainName(name); const kinds = new Set();
  for (;;) {
    const kind = core.match(TAIL)?.[1], less = core.replace(kind ? TAIL : BRANCH, "");
    if (less === core || less.length < 3 || WHERE.has(less) || BARE.test(less)) return { core, kind: [...kinds].sort().join(" ") };
    if (kind && !firm.has(kind)) kinds.add(says[kind] ?? kind);
    core = less;
  }
}
export const coreName = name => partsOf(name).core;
/** Whether it's a neighborhood's or a town's name, as the app's maps have them. */
export const isArea = core => WHERE.has(core);
/** A park, a museum or a square, in the files: nothing somebody calls a café or a shop is one. */
export const NO_KIND = "=";
/** Whether two places of one core can be the same, by the kind each name says: "Union Market" isn't Union Bar & Grille, and Boston Common Coffee isn't the Common. Where only one of them says, or one says more, they can. */
export function fits(core, a, b) {
  if (a === b) return true;
  if (a === NO_KIND || b === NO_KIND) return false;
  const [one, two] = [a, b].map(kind => kind.split(" ").filter(Boolean)), within = (some, all) => some.every(word => all.includes(word));
  return within(one, two) || within(two, one) || core.includes(" ") && within([...one, ...two], FOOD.split("|"));
}
const ORDINARY = new Set(`a airport and apartment aquarium arcade at bakery bar beach bench bike boat book bookstore breakfast brewery bridge brunch burger burgers bus cafe campus car center cheese chinese chocolate centre church cinema city club coffee common concert corner dad date day dessert diner dinner dog donut donuts dorm drinks dropped
  end espresso ferry finish fish flower food forest fountain friend friends game garden gallery green groceries gym hall harbor harborwalk hill home hotel house ice indian italian japanese juice korean cream island lake library lookout lunch mall market mexican mom monument movie movies mural museum my near nearby night noodle noodles office old our oyster park parking picnic
  pier pin pizza place playground plaza point pond pub record restaurant rink river road room rose sandwich sandwiches school shop shopping skating spot square start statue station stop store street sunset supermarket sushi taco tacos tea terminal thai theater theatre tower town trail train tunnel vintage waterfront view viewpoint walk
  water wharf work`.split(/\s+/));
/** Whether a name says only what a place is, never which one: "Home", "Dog Park". Some business goes by each of them. */
export const isOrdinary = core => core.split(" ").every(word => ORDINARY.has(word));
/** Which of the 256 files a name is in. */
export function fileOf(core) {
  let h = 2166136261;
  for (const letter of core) h = Math.imul(h ^ letter.codePointAt(0), 16777619);
  return ((h ^ h >>> 16) & 255).toString(16).padStart(2, "0");
}
const CORNER = [42.2, -71.25], STEP = 1e4; // positions in ten-thousandths of a degree from here: 11 metres, no finer than the data is
export const pack = ([lat, lng]) => [Math.round((lat - CORNER[0]) * STEP), Math.round((lng - CORNER[1]) * STEP)];
const unpack = (all, i) => [+(CORNER[0] + all[i] / STEP).toFixed(4), +(CORNER[1] + all[i + 1] / STEP).toFixed(4)];

const files = new Map(); // what has been asked for: a promise of what's in it
/**
 * Looks names up: a Map from plainName to { n: our own list's number for it }, or { spots: [[lat, lng], …]: each place round Boston that goes by it, about: it's only
 * about there }; without those that lead nowhere. Never rejects: a file that can't be had leaves its names unknown, and is asked for again the next time.
 */
export async function findNames(names, { fetcher = globalThis.fetch } = {}) {
  const found = new Map(), read = file => {
    if (!files.has(file)) files.set(file, (async () => { const response = await fetcher(`/places/names/${file}.json`, { signal: globalThis.AbortSignal?.timeout?.(8000) }); if (!response.ok) throw new Error(`names/${file}: ${response.status}`); return response.json(); })().catch(() => { files.delete(file); return {}; }));
    return files.get(file);
  };
  await Promise.all([...new Set(names.map(plainName))].filter(plain => plain && !isOrdinary(coreName(plain))).map(async plain => {
    const { core, kind } = partsOf(plain), all = await read(fileOf(core)), alone = `${core}|${NO_KIND}`;
    const its = !kind && Object.hasOwn(all, alone) ? [all[alone]] : Object.entries(all).filter(([key]) => (key === core || key.startsWith(`${core}|`)) && fits(core, key.slice(core.length + 1), kind)).map(([, one]) => one), ours = its.find(one => typeof one === "number");
    if (ours != null) found.set(plain, { n: ours });
    else if (its.length) found.set(plain, { spots: its.flatMap(one => Array.from({ length: one.length >> 1 }, (_, i) => unpack(one, i * 2))), about: its.length === 1 && its[0].length % 2 === 1 });
  }));
  return found;
}
