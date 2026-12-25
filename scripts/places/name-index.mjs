// The names of places round Boston and where they are, for the places people add to a walk themselves (lib/place-names.mjs). Reads files, asks nobody.
//   PYTHON=<python with duckdb> node scripts/places/name-index.mjs --raw <folder fetch.py filled> [--check]
// Writes public/places/names/00.json to ff.json: { core, or core|kind: our own list's number, or where it is }: two numbers a place (pack), and an odd one at the end where that's
// only about there. First our own list, the neighborhoods and squares as the app's maps have them, and the stops of our walks that have only a light; then Overture's places in our
// box, closed ones too, since a walk may be from last year. Two of one name within 150 m are one place; more than six of them say nothing about where. A park or a museum on our own
// list is the one, whatever stray points of its name there are. Same input, same files.
//
// Nobody's private name: Overture also has trainers, photographers, tutors and advisors under their own names, at home as often as not. So it's only kinds of place somebody stops at
// on a walk (KINDS), nothing that names a trade (TRADE), and nothing that reads like a person (isPerson) unless a word in it says it's a place. It costs some shops that have only
// their owner's name: those stay without a light until somebody puts them on the map.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NEIGHBORHOODS } from "../../lib/area-labels.mjs";
import { coreName, fileOf, fits, isArea, isOrdinary, NO_KIND, pack, partsOf } from "../../lib/place-names.mjs";
import { readPlaces } from "../../lib/open-places.mjs";
import { nameKey } from "../../lib/visits.mjs";
import { openSource } from "./build.mjs";
import { metres } from "./geo.mjs";

const NEAR = 150, MOST = 6;
/** Overture's own words, of any step on the way to a place's kind. No squares: it has Harvard Square in Central Square. */
const KINDS = new Set(`food_and_drink grocery_store specialty_foods_store butcher_shop food_and_beverage_store beer_wine_spirits_store liquor_store fishmonger seafood_market produce_store asian_grocery_store cheese_shop organic_grocery_store international_grocery_store herb_and_spice_store
  patisserie_cake_shop pasta_store olive_oil_store kosher_grocery_store market shopping_mall department_store second_hand_store clothing_store womens_clothing_store mens_clothing_store shoe_store fashion_boutique bookstore academic_bookstore comic_books_store music_and_dvd_store
  vinyl_record_store books_music_and_video_store toy_store gift_shop souvenir_store flowers_and_gifts_store florist arts_crafts_and_hobby_store hobby_shop art_supply_store cards_and_stationery_store newspaper_and_magazines_store bike_store sporting_goods_store outdoor_store video_game_store
  pop_up_store home_goods_store geographic_entities park playground historic_site memorial_site recreational_trail_or_path campground public_fountain sculpture_statue sculpture_park museum library cultural_center movie_theater stadium_arena music_venue theatre_venue performing_arts_venue
  comedy_club jazz_and_blues_venue opera_and_ballet dinner_theater karaoke_venue auditorium exhibition_and_trade_fair_venue festival_venue animal_attraction science_attraction amusement_attraction escape_room arcade dance_club baseball_field swimming_pool tennis_court ice_skating_rink
  golf_course skate_park bowling_alley basketball_court soccer_field rock_climbing_spot rock_climbing_gym skating_rink roller_skating_rink boating_place sailing_area sport_field sports_complex miniature_golf_course pool_hall pool_billiards rowing_club sailing_club golf_club
  place_of_worship college_university campus_building student_union hotel resort hostel inn lodge train_station metro_station light_rail_and_subway_station ferry_service airport airport_terminal`.split(/\s+/));
const LOOSE = new Set(["art_gallery", "event_venue", "lodging", "arts_and_entertainment"]); // half of these are people at home: only with a word that says it's a place
const KEPT = new Set(["Central Perk"]); // a café on Newbury Street the source has no kind for
const PLACE = /\b(?:park|square|house|street|bridge|hall|school|church|chapel|temple|parish|cathedral|shrine|library|field|playground|statue|memorial|monument|grave|museum|theat(?:er|re)|cinema|stage|nightclub|building|gardens?|grill|pizza|pizzeria|tavern|pub|bar|café|cafe|coffee|tea|restaurant|kitchen|burgers?|steakhouse|bbq|seafood|sushi|ramen|noodles?|taqueria|bistro|market|deli|bakery|cakes?|creamery|gelato|chocolates?|donuts|bagels|books|bookstore|records|toys|liquors|wines?|spirits|grocery|provisions|flowers|gallery|galleries|vintage|antiques|boutique|brewery|brewing|river|beach|path|trail|greenway|walkway|esplanade|common|court|arena|stadium|rink|pool|mall|hotel|inn|suites|hostel|lodge|center|centre|place|plaza|tower|wharf|pier|pond|lake|hill|island|farm|station|university|college|institute|creek|marina|landing|docks|auditorium|arboretum|observatory|shoes|shop|florists?|barbecue|club|academy|society)\b/i;
/** What somebody does, or a firm by its papers, not a place somebody goes to; unless there's a word that is one: the Griffin Museum of Photography. */
const TRADE = /\b(?:photograph\w*|photos|headshots?|coach\w*|trainer|consult\w*|law (?:offices?|firm|group)|attorneys?|lawyers?|notary|realt\w*|real estate|insurance|therap\w*|counsel\w*|psycho\w*|acupuncture|massage|tutor\w*|lessons|designers?|dr|dds|dmd|phd|md|cater\w*|dj|interpreter|cleaning|contractor|plumbing|electric\w*|landscap\w*|agency|advisors?|llc|llp|inc|corp|holdings|trust)\b/i;
const FIRST = `aaron abby abigail ada adam adrian adriana agnes ahmed aidan aiden aisha alan albert alberto alejandra alejandro alex alexa alexander alexandra alexis alfred alfredo
  ali alice alicia alina alison allan allison alma alvin alyssa amanda amber amelia amir amit amy ana anastasia andre andrea andres andrew andy angel angela angelica
  angelina angelo anita ann anna anne annette annie anthony antoine antonio april archie ariana ariel arjun arlene arnold arthur arturo asha ashley aubrey audrey aurora
  austin ava barbara barry beatrice becky belinda ben benjamin bernadette bernard bernice bernie beth betsy betty beverly bianca bill billy blake bob bobby bonnie boris
  brad bradley brandon brenda brendan brett brian bridget brittany brooke bruce bruno bryan caitlin caleb calvin cameron camila candace candice carina carl carla carlos
  carly carmen carol carole caroline carolyn carrie casey cassandra catherine cathy cecilia cedric celeste celia cesar chad charlene charles charlie charlotte chelsea
  cheryl chloe chris christian christina christine christopher cindy claire clara clarence claudia clifford colin colleen connie connor constance corey courtney craig
  cristina crystal curtis cynthia daisy dale damian damon dan dana daniel daniela danielle danny daphne darius darlene darren dave david dawn dean debbie deborah debra
  deepak denise dennis derek desmond devin diana diane dick diego dimitri dina dmitri dolores dominic don donald donna doris dorothy doug douglas drew duane dustin
  dylan earl ed eddie edgar edith edna eduardo edward edwin eileen elaine eleanor elena eli elias elijah elisa elisabeth elise eliza elizabeth ella ellen ellie elliot
  emanuel emil emily emma enrique eric erica erik erin ernest esther ethan eugene eva evan evelyn fabian faith farah fatima felicia felix fernando fiona florence
  frances francesca francis francisco frank franklin fred freddie frederick gabriel gabriela gabrielle gail gary gavin gene geoffrey george georgia gerald geraldine
  gerardo gina giovanni giulia gladys glen glenda glenn gloria gordon grace graham grant greg gregory gretchen guadalupe guillermo guy gwen hailey haley hank hannah
  harold harriet harry harvey hassan hazel heather hector heidi helen helena henry herbert hilary hillary holly hope howard hugh hugo ian ibrahim ida igor ilana imani
  ingrid irene iris irma isaac isabel isabella isaiah ivan ivy jack jackie jackson jacob jacqueline jade jaime jake jamal james jamie jan jane janet janice jared
  jasmine jason javier jay jean jeanette jeanne jeff jeffrey jen jenna jennifer jenny jeremiah jeremy jerome jerry jesse jessica jesus jill jim jimmy jo joan joann
  joanna joanne jocelyn jodi jody joe joel johanna john johnny jon jonathan jordan jorge jose josef joseph josephine josh joshua josie joy joyce juan juanita judith
  judy julia julian juliana julie juliet julio june justin kai kara karen kari karina karl kate katelyn katharine katherine kathleen kathryn kathy katie katrina kay
  kayla keisha keith kelley kelly kelsey ken kendra kenneth kenny kerry kevin kim kimberly kirk krista kristen kristin kristina krystal kurt kyle lana lance lara larry
  laura lauren laurie lawrence leah lee leila lena leo leon leonard leslie levenson lewis liam lila lillian lily linda lindsay lindsey lisa liz liza lois lola lorena
  lorenzo loretta lori lorraine louis louise luca lucas lucia lucy luis luisa luke lydia lynn mabel mackenzie madeline madison magaly maggie malcolm mandy manuel mara
  marc marcel marcia marco marcus margaret margarita maria mariah marian marie marilyn marina mario marion marisa marjorie mark marlene marsha marshall martha martin
  marvin mary maryanne mathew matt matthew maura maureen maurice max maxine maya megan meghan melanie melinda melissa melvin mercedes meredith mia micah michael micheal
  michele michelle miguel mike mila mildred miles milton mindy miranda miriam misty mitchell mohamed mohammad mohammed molly mona monica monique morgan muhammad nadia
  nancy naomi natalia natalie natasha nathan nathaniel neil nelson nguyen nguyễn nicholas nick nicola nicole nikki nina noah noel nora norma norman olga oliver olivia
  omar oscar owen pablo paige pamela pat patrice patricia patrick patty paul paula paulina pauline pearl pedro peggy penelope penny perry peter phil philip phillip
  phyllis pierre polly priscilla priya rachel rafael raj ralph ramon randall randy raquel raul ray raymond reba rebecca reggie regina renee rhonda ricardo richard rick
  ricky riley rita rob robert roberta roberto robin rodney roger roland ron ronald ronnie rosa rosalie rose rosemary ross roxanne roy ruben ruby russell ruth ryan
  sabrina sadie sally sam samantha samuel sandra sandy sara sarah saul scott sean sebastian selena sergio seth shane shannon sharon shawn sheila shelby shelley sheri
  sherry shirley sienna simon simone sofia sonia sophia sophie spencer stacey stacy stanley stella stephanie stephen steve steven stewart stuart sue susan suzanne
  sydney syed sylvia tamara tammy tanya tara taylor ted teresa terrence terri terry tess theo theodore theresa thomas tiffany tim timothy tina toby todd tom tomas tommy
  toni tony tracey traci tracy tran travis trevor troy trần tyler valentina valerie vanessa vera veronica vicki vicky victor victoria vincent viola violet virginia
  vivian walter wanda warren wayne wendy wesley whitney will william willie winston xavier yasmin yolanda yvette yvonne zach zachary zoe`.split(/\s+/), TITLED = /,? (?:md|phd|ph\.d|msw|licsw|lmhc|lcsw|pt|dpt|rn|np|dds|dmd|esq|jd|j\.d|cpa|realtor)\.?$/i;
/** Whether a name looks like a private person's: "Ada Example", "Example, Ada", "Ada Example Studio" or with a title. Not where a word says it's a place, or that it isn't a name: "Bobby from Boston", "Sam LaGrassa's". */
export function isPerson(full) {
  const name = full.replace(/(?: -)? boston$/i, "").replace(/,? (?:&|and)? ?(?:inc|llc|ltd|co|corp|associates?|studios?|designs?|art|arts|fine arts?|paintings?|jewelry|collection)\.?$/i, "").trim(), first = `(?:${FIRST.join("|")})`;
  return TITLED.test(name) || !PLACE.test(name) && !/['’]s?$|\b(?:from|of|the|by|at|on|in|and|with|for)\b|[&+]/i.test(name)
    && (new RegExp(`^(?:mrs?\\.? |ms\\.? )?${first}(?: \\p{L}\\.?)? \\p{L}[\\p{L}'’-]+(?: \\p{L}[\\p{L}'’-]+)?$`, "iu").test(name) || new RegExp(`^\\p{L}[\\p{L}'’-]+(?:, ${first}\\b| ${first} ${first}$)|^(?:chef )?\\p{L}\\.? \\p{L}{3,}$`, "iu").test(name));
}
/** rows: [{ name, at: [lat, lng], sure: the surer come first, sells: it's a café or a shop, n: its number if it's ours, only: no other place goes by its name, about }]. Returns a Map: a core, or core|kind -> what's kept of it. */
export function index(rows) {
  const said = new Map(), named = rows.map(row => { const { core, kind } = partsOf(row.name); return { ...row, core, kind: kind || (row.sells ? "" : NO_KIND) }; }).filter(row => /\p{L}{2}|\d{2}/u.test(row.core) && !isOrdinary(row.core));
  for (const all of Map.groupBy(named, row => `${row.core}|${row.kind === NO_KIND}`).values()) {
    const places = [], { core } = all[0];
    for (const row of all.sort((a, b) => b.sure - a.sure || a.at[0] - b.at[0] || a.at[1] - b.at[1])) { const same = places.find(one => metres(one.at, row.at) <= NEAR && fits(core, one.kind, row.kind)); if (!same) places.push(row); else if (!row.kind) same.kind = ""; }
    const [first] = places, one = places.length === 1 || first.only && !places.some((row, i) => i && row.only && !(row.about && first.about)), key = kind => kind ? `${core}|${kind}` : core; // of a street's two middles, either
    if (one) said.set(key(first.kind), first.n ?? [...pack(first.at), ...(first.about ? [1] : [])]);
    else if (places.length <= MOST) for (const [kind, some] of Map.groupBy(places, row => row.kind)) said.set(key(kind), some.flatMap(row => pack(row.at)));
  }
  return said;
}
/** Somebody vouches that people go there: it has a site of its own, or others have been there and said so. A page the source itself doubts is a person's as often as not ("restaurant", confidence 0.4), and so is a firm that's only registered. */
const isVouched = ({ conf, site, datasets = [] }) => (conf ?? 1) >= .5 && Boolean(site || !datasets.includes("BrightQuery"));
const BRANCHES = new Set(["restaurant", "cuisine", "pizza", "seafood", "steakhouse", "breakfast", "quick", "bar", "cafe", "bakery", "bagels", "donuts", "sweets", "chocolate", "bubble_tea", "food_shop", "bookshop", "records", "vintage", "shop"]); // kinds that open a second one
/** The rows of our own list ("Public Garden", and "Boston Public Garden" for it), of the neighborhoods, of our walks' lights, and of Overture. */
export function rowsFrom({ list, plans, overture }) {
  const lit = new Map(plans.flatMap(plan => plan.stops).map(stop => [stop.placeId ?? nameKey(stop.name), stop.name]).filter(([id]) => list.lights.has(id)));
  const ours = list.places.map(place => ({ name: place.name, at: [place.lat, place.lng], sure: 3, sells: BRANCHES.has(place.kind), n: Number(place.placeId.replace(/\D/g, "")), only: !BRANCHES.has(place.kind) }));
  const kept = ({ name, path = [], kind, ...row }) => KEPT.has(name) || isVouched(row) && (!TRADE.test(name) || PLACE.test(name)) && !isArea(coreName(name)) && !isPerson(name) && (path.some(step => KINDS.has(step)) || LOOSE.has(kind) && PLACE.test(name));
  return [...ours, ...ours.filter(row => row.only).map(row => ({ ...row, name: `Boston ${row.name}` })), ...NEIGHBORHOODS.map(({ name, point }) => ({ name, at: point, sure: 2.5, about: true, only: true })),
    ...[...lit].map(([id, name]) => { const [lat, lng, , about] = list.lights.get(id); return { name, at: [lat, lng], sure: 2, about: Boolean(about), only: true }; }),
    ...overture.filter(kept).map(({ name, lat, lng, conf, path }) => ({ name, at: [lat, lng], sure: conf ?? 0, sells: ["food_and_drink", "shopping"].includes(path?.[0] ?? "food_and_drink") }))];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const raw = process.argv[process.argv.indexOf("--raw") + 1], here = dirname(fileURLToPath(import.meta.url)), app = join(here, "../.."), out = join(app, "public/places/names");
  openSource(raw, JSON.parse(readFileSync(join(raw, "sources.json"), "utf8")), "overture-places.parquet");
  const overture = execFileSync(process.env.PYTHON ?? "python3", ["-I", join(here, "overture.py"), join(raw, "overture-places.parquet")], { encoding: "utf8", maxBuffer: 1 << 30 }).trim().split("\n").map(line => JSON.parse(line));
  const list = readPlaces(JSON.parse(readFileSync(join(app, "public/places/boston.json"), "utf8"))), { plans } = JSON.parse(readFileSync(join(app, "public/routes.json"), "utf8"));
  const said = index(rowsFrom({ list, plans, overture })), files = new Map(Array.from({ length: 256 }, (_, i) => [i.toString(16).padStart(2, "0"), []]));
  for (const [key, value] of [...said].sort(([a], [b]) => a < b ? -1 : 1)) files.get(fileOf(key.split("|")[0])).push([key, value]);
  const bodies = [...files].map(([name, entries]) => [`${name}.json`, JSON.stringify(Object.fromEntries(entries))]);
  if (process.argv.includes("--check")) { for (const [name, body] of bodies) if (readFileSync(join(out, name), "utf8") !== body) throw new Error(`names/${name} isn't what this input gives`); console.log("the same files"); }
  else { if (existsSync(out)) for (const name of readdirSync(out)) rmSync(join(out, name)); mkdirSync(out, { recursive: true }); for (const [name, body] of bodies) writeFileSync(join(out, name), body); }
  console.log(`${said.size} names, ${bodies.reduce((sum, [, body]) => sum + body.length, 0) / 1000 | 0} KB in ${bodies.length} files, the largest ${Math.max(...bodies.map(([, body]) => body.length)) / 1000} KB`);
}
