// Every kind of place on our list, said once: what the map calls it (primaryType, a word lib/map-style.mjs and lib/suggest.mjs
// know), what the card says, who may go in, what such a place is usually good for and its usual hours. All of it comes from
// the kind, so all of it is a guess about any one place (docs/architecture/places.md, rule 4). Our own judgement, from the
// Horizon research's rules (33 types, held against the 38 places the founder checked): 0 to 10, N where the kind can't say.
// A dollar figure is left out where a kind's price would mislead (a museum may be free or $27): unknown, not zero.
const KEYS = ["architecture", "nature", "food", "culture", "entertainment", "history", "shopping", "lively"];
const facts = (a, cost, visitTime) => ({ ...Object.fromEntries(KEYS.flatMap((key, i) => a[i] == null ? [] : [[key, a[i] / 10]])), ...(cost != null && { cost }), visitTime });
const N = null;
/** Google's way of writing a week: the same hours every day (or on the days given), `to` past 24 for after midnight. */
export const week = (from, to, days = [0, 1, 2, 3, 4, 5, 6]) => ({ periods: days.map(day => ({
  open: { day, hour: Math.floor(from), minute: Math.round(from % 1 * 60) },
  close: { day: to >= 24 ? (day + 1) % 7 : day, hour: Math.floor(to) % 24, minute: Math.round(to % 1 * 60) } })) });
const MEAL = week(11.5, 21.5), SHOP = week(11, 18), BAKERY = week(7, 17);

//  kind               primaryType                 the card says              access       arc nat foo cul ent his sho liv   $   min  usual hours
const ROWS = [
  ["restaurant",       "restaurant",               "Restaurant",              "walk-in",   [N, 0, 8, 3, 1, N, 0, 6],      28, 60,  MEAL],
  ["cuisine",          "restaurant",               "Restaurant",              "walk-in",   [N, 0, 8, 5, 1, N, 0, 6],      22, 60,  MEAL],
  ["pizza",            "pizza_restaurant",         "Pizza",                   "walk-in",   [N, 0, 8, 2, 1, N, 0, 6],      15, 40,  week(11, 22)],
  ["seafood",          "seafood_restaurant",       "Seafood",                 "walk-in",   [N, 0, 8, 3, 1, N, 0, 6],      45, 75,  MEAL],
  ["steakhouse",       "steak_house",              "Steakhouse",              "walk-in",   [N, 0, 9, 2, 1, N, 0, 6],      85, 90,  MEAL],
  ["breakfast",        "breakfast_restaurant",     "Breakfast and lunch",     "walk-in",   [N, 0, 8, 3, 0, N, 0, 6],      18, 45,  week(7, 15)],
  ["quick",            "sandwich_shop",            "Quick food",              "walk-in",   [N, 0, 7, 3, 0, N, 0, 5],      14, 30,  week(11, 20)],
  ["bar",              "bar",                      "Bar",                     "walk-in",   [N, 0, 6, 3, 5, N, 0, 8],      20, 60,  week(16, 24)],
  ["cafe",             "cafe",                     "Café",                    "walk-in",   [N, 0, 8, 3, 0, N, 0, 5],       8, 25,  BAKERY],
  ["bakery",           "bakery",                   "Bakery",                  "walk-in",   [N, 0, 9, 3, 0, N, 0, 5],       7, 15,  BAKERY],
  ["bagels",           "bakery",                   "Bagels",                  "walk-in",   [N, 0, 8, 2, 0, N, 0, 5],       9, 15,  BAKERY],
  ["donuts",           "donut_shop",               "Donuts",                  "walk-in",   [N, 0, 8, 2, 0, N, 0, 5],       6, 15,  BAKERY],
  ["sweets",           "ice_cream_shop",           "Ice cream and sweets",    "walk-in",   [N, 0, 8, 2, 1, N, 0, 6],       7, 15,  week(12, 21)],
  ["chocolate",        "chocolate_shop",           "Chocolate and candy",     "walk-in",   [N, 0, 8, 2, 1, N, 3, 5],       8, 15,  SHOP],
  ["bubble_tea",       "tea_house",                "Bubble tea",              "walk-in",   [N, 0, 7, 2, 1, N, 0, 6],       7, 15,  week(12, 21)],
  ["bookshop",         "book_store",               "Bookshop",                "walk-in",   [N, 0, 0, 8, 1, 3, 9, 4],       0, 30,  SHOP],
  ["records",          "store",                    "Records and comics",      "walk-in",   [N, 0, 0, 6, 3, 1, 9, 4],       0, 25,  SHOP],
  ["vintage",          "store",                    "Vintage and second-hand", "walk-in",   [N, 0, 0, 5, 3, 4, 9, 4],       0, 30,  SHOP],
  ["shop",             "store",                    "Shop",                    "walk-in",   [N, 0, 0, 2, 1, N, 8, 4],       0, 20,  SHOP],
  ["food_shop",        "store",                    "Food shop",               "walk-in",   [N, 0, 8, 3, 0, N, 7, 4],       8, 15,  SHOP],
  ["museum",           "museum",                   "Museum",                  N,           [5, 0, 0, 9, 3, 5, 2, 4],       N, 75,  week(10, 17)],
  ["art_museum",       "museum",                   "Art museum",              N,           [7, 0, 0, 10, 1, 4, 1, 4],      N, 75,  week(10, 17)],
  ["history_museum",   "museum",                   "History museum",          N,           [6, 0, 0, 8, 1, 9, 1, 3],       N, 60,  week(10, 17)],
  ["gallery",          "art_gallery",              "Gallery",                 N,           [N, 0, 0, 8, 1, N, 1, 3],       0, 25,  week(11, 18)],
  ["library",          "library",                  "Library",                 "walk-in",   [5, 0, 0, 8, 0, 4, 0, 3],       0, 25,  N],
  ["landmark",         "historical_landmark",      "Landmark",                "outside",   [8, 0, 0, 5, 0, 8, 0, N],       0, 10,  N],
  ["park",             "park",                     "Park",                    "grounds",   [2, 7, 0, 1, 1, N, 0, 4],       0, 20,  N],
  ["big_park",         "park",                     "Park",                    "grounds",   [2, 9, 0, 2, 1, N, 0, 4],       0, 40,  N],
  ["beach",            "beach",                    "Beach",                   "grounds",   [1, 9, 0, 1, 1, N, 0, 5],       0, 40,  N],
  ["wild",             "natural_feature",          "Urban wild",              "grounds",   [0, 9, 0, 1, 0, N, 0, 1],       0, 30,  N],
  ["burying_ground",   "cemetery",                 "Burying ground",          "grounds",   [5, 8, 0, 3, 0, 9, 0, 1],       0, 25,  N],
  ["cemetery",         "cemetery",                 "Cemetery",                "grounds",   [5, 8, 0, 3, 0, 9, 0, 1],       0, 35,  N],
  ["square",           "plaza",                    "Square",                  "grounds",   [5, 4, 0, 3, 1, N, 0, 6],       0, 10,  N],
  ["bowling",          "sports_activity_location", "Bowling",                 "admission", [N, 0, 1, 1, 9, N, 0, 7],      18, 75,  week(12, 22)],
  ["games",            "sports_activity_location", "Games",                   "admission", [N, 0, 1, 1, 9, N, 0, 7],      15, 60,  week(12, 22)],
  ["skating",          "sports_activity_location", "Skating",                 "admission", [N, 2, 0, 1, 9, N, 0, 7],      15, 60,  N],
  ["climbing",         "sports_activity_location", "Climbing",                "admission", [N, 0, 0, 1, 8, N, 0, 5],      30, 90,  N],
  ["stage",            "performing_arts_theater",  "Stage",                   "event",     [N, 0, 1, 8, 10, N, 0, 6],     N, 120, N],
  ["cinema",           "movie_theater",            "Cinema",                  "event",     [N, 0, 1, 7, 9, N, 0, 5],      15, 120, N],
  // Only for a stop of our own walks that our sources place but can't type: a short street, or a place no list says what it is.
  ["street",           "route",                    "Street",                  "grounds",   [N, 0, N, N, N, N, N, N],       0, 15,  N],
  ["place",            "point_of_interest",        "Place",                   N,           [N, N, N, N, N, N, N, N],       N, 30,  N],
];
// A stage or a screen is somewhere to go when something is on: never a stop without its event (lib/open-places.mjs, mayRecommend).
const EVENT = new Set(["stage", "cinema"]);

// Kinds the map can draw but the suggestions can't group: never in a walk we suggest (lib/open-places.mjs, mayRecommend).
export const VAGUE = new Set(["street", "place"]);
/** kind -> { type, say, access, facts, usual, event }: what lib/open-places.mjs reads from the file, once for every place of that kind. */
export const KINDS = Object.fromEntries(ROWS.map(([kind, type, say, access, a, cost, min, usual]) =>
  [kind, { type, say, access, facts: facts(a, cost, min), ...(usual && { usual }), ...(EVENT.has(kind) && { event: true }), ...(VAGUE.has(kind) && { vague: true }) }]));
