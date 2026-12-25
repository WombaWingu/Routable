// Names and addresses, compared the way the place list needs: by the name a place trades under, never on a word that only
// says where it is or what it serves. From the Horizon research (experiments 04 and 25), with what its review found built in.

const DROP = new Set("the a an and of at on in by inc llc co corp ltd restaurant ristorante cafe caffe coffee bar grill kitchen house shop store pizza pizzeria bakery boston ma".split(" "));
// A licence matched on these alone is somebody else's: "Libertine North End" took the 2008 licence of "Carmelina's North End".
const WHERE = new Set("north south east west end back bay beacon hill hills fenway kenmore allston brighton dorchester roxbury mattapan roslindale jamaica plain jp hyde park charlestown southie seaport downtown chinatown square sq street st ave avenue corner corners center centre harbor harbour waterfront savin fields uphams ashmont adams maverick orient heights mission longwood city hall newbury boylston washington tremont commonwealth cambridge quincy market station plaza theatre theater district new england massachusetts mass faneuil causeway forest garden harvard kendall davis porter inman union assembly ball lechmere central coolidge row circle cleveland state".split(" "));
const SERVES = new Set("chinese thai sushi mexican italian vietnamese pho japanese korean indian american seafood fish steak burger burgers sandwich sandwiches deli subs sub bagel bagels donuts doughnuts tea boba bubble juice smoothie ice cream gelato yogurt wings chicken bbq noodle noodles ramen taqueria taco tacos tavern pub lounge bistro trattoria diner cuisine food foods express catering eatery creperie pastry cake cakes sweets dessert desserts breakfast mart convenience fresh hotel inn dinner lunch brunch nearby or brewery cafes".split(" "));

export const plain = text => String(text ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/['’`]/g, "");
/** The words of a name that say whose it is: without accents, "the", "restaurant", "LLC" and the like. */
const known = new Map();
export function words(name) {
  if (known.has(name)) return known.get(name);
  const all = plain(name).match(/[a-z0-9]+/g) ?? [];
  const kept = all.filter(word => !DROP.has(word)), set = new Set(kept.length ? kept : all);
  known.set(name, set);
  return set;
}
const shared = (a, b) => [...a].filter(word => b.has(word));
/** How alike two names are, 0 when they aren't: half their words the same, or all of the shorter one with a real word in it. */
export function alike(a, b) {
  if (!a.size || !b.size) return 0;
  const both = shared(a, b), union = a.size + b.size - both.length;
  const same = both.length / union >= 0.5 || (both.length === Math.min(a.size, b.size) && both.some(word => word.length >= 4)) || [...a].sort().join("") === [...b].sort().join("");
  return same ? both.length / union || 1 : 0;
}
/** alike, and not only on words that say where a place is or what it serves: then it's somebody else's. */
/** A word that says where a place is or what it serves: never enough to know whose it is. */
export const describes = word => WHERE.has(word) || SERVES.has(word);
/**
 * One place's name and another's: the words one has and the other hasn't are all on one side, and at most one of them says more
 * than where or what ("Giacomo's" and "Giacomos Boston North End"; never "Old North Church" and "Old North Illuminated", nor
 * "Boston Public Market" and "Boston Public Garden"). A name of only such words ("Copley Square") must be the very same.
 */
export function sameName(a, b) {
  const x = words(a), y = words(b), only = (p, q) => [...p].filter(word => !q.has(word)), [xo, yo] = [only(x, y), only(y, x)], shared = [...x].filter(word => y.has(word));
  if (!shared.length || (xo.length && yo.length)) return false;
  const extra = xo.length ? xo : yo;
  return shared.some(word => !describes(word)) ? extra.filter(word => !describes(word)).length <= 1 : !extra.length;
}
const FILLER = new Set("the a an and of at on in by inc llc co corp ltd boston ma".split(" "));
const TYPE = new Set("restaurant ristorante cafe caffe coffee bar grill kitchen house shop shoppe store pizza pizzeria bakery park plaza tavern pub bistro eatery trattoria harborwalk".split(" "));
const rawWords = new Map(), raw = name => rawWords.get(name) ?? rawWords.set(name, new Set((plain(name).match(/[a-z0-9]+/g) ?? []).filter(word => !FILLER.has(word)))).get(name);
/**
 * A stop's name and a place's, with no address to back it up: the same words, or one more that only says what kind of place
 * ("Jamaica Pond Park"), or the town the stop is in ("East Boston Piers Park"). A name of only where-and-what words must be the
 * very same ("Davis Square" is not "Davis Square Pizza"). here: the words of the stop's town and neighborhood.
 */
export function sameNameAlone(stop, place, here = "") {
  const x = raw(stop), y = raw(place), near = raw(here);
  const xo = [...x].filter(word => !y.has(word)), yo = [...y].filter(word => !x.has(word));
  if (xo.length && yo.length) return false;
  if (![...x].some(word => !describes(word) && !TYPE.has(word))) return !xo.length && !yo.length;
  return xo.every(word => TYPE.has(word)) && yo.every(word => TYPE.has(word) || near.has(word));
}
export const sameOwner = (a, b) => alike(a, b) && (shared(a, b).some(word => !WHERE.has(word) && !SERVES.has(word)) || [...a].sort().join("") === [...b].sort().join("")) ? alike(a, b) : 0;

const SMALL = new Set(["and", "of", "the", "a", "at", "in", "on"]);
/** The name on the sign: a company's ending and "dba" cut, a branch's "| Charlestown" or " - Boston" cut, SHOUTING made quiet. */
export function signName(name) {
  let s = String(name ?? "").replace(/^.*\bd\/?b\/?a\b\.?\s*/i, "").split(" | ")[0]
    .replace(/\s*-\s*(boston|fenway|seaport|back bay|west roxbury|copley place|kenmore square|brighton|logan|south end|north end|downtown|dorchester|jamaica plain)$/i, "")
    .replace(/\s*\(([^()]*)\)\s*$/, (all, where) => [...words(where)].every(word => WHERE.has(word)) ? "" : all) // "Tea-Do (Boston Chinatown)"
    .replace(/(?<!&\s*),?\s*\b(inc|llc|l\.l\.c|corp|corporation|co|ltd|holdings|enterprises?)\b\.?\s*$/i, "").replace(/\s+/g, " ").trim(); // never "James Hook &"
  if (s && s === s.toUpperCase() && /[A-Z]/.test(s)) s = s.toLowerCase().replace(/[a-z0-9']+/g, (w, i) => i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1));
  return s.replace(/\b([A-Z])\.([a-z])\./g, (_, a, b) => `${a}.${b.toUpperCase()}.`).replace(/\b([DO]['’])([a-z])(?=[a-z]{2})/g, (_, a, b) => a + b.toUpperCase()); // "M.j. O'connor's"
}
/** A company's name where the sign's should be. */
export const firmName = name => /\b(inc|llc|l\.l\.c|corp|ltd|holdings|enterpri[sz]es?|dba)\b\.?/i.test(name ?? "");

const STREET = { street: "st", st: "st", avenue: "ave", ave: "ave", av: "ave", boulevard: "blvd", blvd: "blvd", road: "rd", rd: "rd", place: "pl", pl: "pl", square: "sq", sq: "sq",
  drive: "dr", dr: "dr", court: "ct", ct: "ct", terrace: "ter", ter: "ter", parkway: "pkwy", pkwy: "pkwy", highway: "hwy", hwy: "hwy", wharf: "whf", whf: "whf", lane: "ln", ln: "ln", way: "way", row: "row", park: "park", circle: "cir", cir: "cir" };
/**
 * A street address as one string to compare: "300 Hanover Street" and "300  HANOVER ST" are "300 hanover st". A range keeps its
 * first number ("105-121 Merrimac St" is "105 merrimac st"). null without a number and a street.
 */
export function addressKey(text) {
  const m = plain(text).replace(/[.#]/g, " ").match(/^\s*(\d+)[a-z]?(?:\s*-\s*\d*[a-z]?)?\s+([a-z0-9 ]+?)\s*$/);
  if (!m) return null;
  const parts = m[2].trim().split(/\s+/), last = parts.at(-1);
  if (STREET[last]) parts[parts.length - 1] = STREET[last];
  return parts.length ? `${m[1]} ${parts.join(" ")}` : null;
}
