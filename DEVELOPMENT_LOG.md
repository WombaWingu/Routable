# ontheway development log

Everything done, newest first: what was asked, what changed, the tests and their real results, commits, database changes, what wasn't checked, and how to undo it. Where things stand **now** is in [PROGRESS.md](PROGRESS.md). How it's built is in [docs/architecture](docs/architecture/README.md).

Entries aren't rewritten when things change later: an "open" item here may be closed by a newer entry. The app was called Routable until 20 December 2026 (Op 50), and older entries keep that name.

**Evidence kinds:** unit · e2e (mock Google) · live Google · production DB (read-only or rolled back) · physical device · real walk · outside tester.
**Four separate claims:** developed · deployed · observed in the real world · shown to create user value.

**An entry says:** what was asked · cause or decision, and what was rejected · what changed · tests and real results · privacy, cost and accessibility where they matter · what wasn't checked · deployed or not, and undo.

**Operation numbers.** One number per entry, taken when the entry is written. Two sessions wrote here at once on 20 and 21 December, so **Op 69, 70 and 71 each exist twice**. Neither set was renumbered, because documents and commits point at both. Cite them with a letter:

| Cite as | Entry | Date |
|---|---|---|
| Op 69a, 70a, 71a | Analytics: the third pass, its review, its QA | 21 Dec |
| Op 69b, 70b, 71b | Journey Replay: motion, finalization, deploy | 20 and 21 Dec |

A plain "Op 70" in an older document means the one its subject fits. Op 72 to 76 on the experience branch became 73 to 77 when it merged. **Op 85** arrived with `feat/recommend`, merged on 22 December. To avoid it happening again: a branch that will merge later writes "Op (branch name)" and takes its number at the merge. The motion work kept its "Op (feat/motion …)" names; Op 104 released it. Op 105 released its last piece, M14. **Next free: 109.**

## Operations

### Op 108 · 2026-12-25 · A light for the places you add yourself, and the towns round Boston with their streets, parks and ponds

**Asked:** the founder, "Yes, add them", to the streets and parks of Cambridge and nine more towns, with a yes to three files of the state's (217 MB) and to publishing "once everything passes"; and from their own iPhone, with a picture of the list in Your Boston: "Can you also fix the not on the map".

**Why places stood there:** a place somebody adds is Google's, and where Google says it is may not go on a map of ours. Our own list has 1,762 places, and a name had to be the very same, next to a stop we knew. So a café with "Coffee Co" behind its name wasn't the café, a market under its short name wasn't the market, and anything not on our list had no chance. Two dozen stops of our own walks had no light either: any bakery in Chinatown, a bridge.

**Changed**
- **Names are looked up:** 20,000 names of places people stop at on a walk and about where they are, out of the open data we already had, in 256 files of 1.5 KB; a phone fetches the ones its names are in. Words that only say what kind of place it is make no difference where one name has them and the other hasn't ("Coffee Co", "Bar"); where both have them they must agree. Nor does a branch.
- **A name alone is still never a light.** The walk has to bear it out: a stop we know near by, or another name that leads to the same corner of town. Of several branches it's the one beside the rest of the walk, or none. What nothing bears out is a guess, for the person to confirm. That's strong evidence and not proof, so the page says it was found by its name, with "Move it" beside that ([measured](docs/architecture/places.md#a-place-you-added-by-its-name)).
- **Put it on the map:** every place without a light has that on its page. The map moves under a pale mark, the places round it have their names, and a line says where the mark is. A guess has the mark on it already. The spot is kept inside the walk's own record: it goes to the account with it, is gone with it, never leaves with a share, and between two phones the later hand wins.
- **People's own names are left out.** The open data has trainers, photographers and advisors under their own names, some of them as "restaurants". The first index had 41,000 names and several hundred people among them. It never left this Mac: found before it was published, and it isn't in the history either.
- **23 more stops of our own walks have a light** (19 places), 198 of 199 in all: the middle of a street, a square, a bridge. Each says it's only about there.
- **Past the city line there's a city:** the state's streets, parks, ponds and rivers in the ten towns, and further out its main streets, into the dark. The Charles goes to Watertown, the Mystic to its lakes; what was drawn by hand is gone. The ground comes in squares of 4 km as somebody looks, so the first file is 51 KB instead of 46, and nobody downtown fetches Newton.

**Tried and dropped:** taking a name for a place as soon as its spelling is the same (it put a restaurant in the wrong end of town); all the ground in one file (100 KB more for everybody); the open data's own squares (it has Harvard Square in Central Square: the app's maps know better).

**Reviewed.** By an independent reviewer, an AI agent that was given none of our reasons, three times. **First "not yet":** "Move it" crashed the map for a place found by its name, a place could be put past the map's edge and never be moved back, and people's own names were in the files; and nine smaller things. **Then "yes", on two conditions:** five names to look up, and a sentence in the notes that was false. **Then, of `486531f`: "Yes, may be published."** Left open, both low: a walk picked on the map in another city, with a bare neighborhood name beside a shop Boston has once near there, lights both; and at twice the text size on a phone on its side the heading's second line goes under the buttons.

**Tests.** On `486531f`, the code that's live: unit tests 1,288 of 1,288 and 7 of 7, the database 17 of 17. Every browser test: the app's own 984 passed, one failed, 26 skipped; friends, sync, the maps and the city 375 of 375. As if it were 30 January 2027, the maps and the city: 208 passed, one failed. Both failures were the tests' own: one compares two positions that are each rounded by themselves, the other looked for a light after a fixed 0.9 seconds while three suites ran at once. Alone each passed every time (24 and 12 runs). Both measurements are mended in `f25875c`, which changes nothing else, and both files ran whole again: 86 of 86, 60 of 60. The drawing and the names are what their sources give (`build.py --check`, `name-index.mjs --check`).

**Not checked:** the new parts on a real phone, a real screen reader. No person has read the 20,000 names. **Database:** nothing. **Undo:** `npx wrangler@4 rollback 4d5d20c8-ced8-41db-89c1-31ec00f7e6fd`; a spot somebody gave stays in their walk, unread.

**Deployed:** by the push of this commit to `main`, on the founder's word. Its version, and what the live site shows, come after it and are added here with the next push.

### Op 107 · 2026-12-25 · The Living City, refined; and everything on `feat/city` is live, switched on

**Asked:** the founder's brief "Project Unfold: The Living City" (Orbital Light is the look; the houses step back, real architecture close by, four levels, the portraits kept, a replay that ends in it, tested at every stage of a life), "and after that you can deploy everything"; then, asked how, "All of it, switched on", with the list of places public for good. And yes to two downloads: the city's roofs, and ten towns' from the state.

**Decided:** three refinements were painted from the same data and compared at a first walk, a neighborhood, a full city and a replay's end. *Relief* won: slate roofs and south walls that step back, so that the light sits in the architecture. *Etching* lost (one silver line round every roof fights the gold) and gave its shoreline. *Harbor fog* lost: it greyed the dark and hid the river.

**Changed**
- **Every roof is real:** 230,799 houses out of the City of Boston's and MassGIS's open data, with the heights the city measured (past the city line they're estimated), in three grades, fetched by the square kilometre a phone looks at. The houses that a rule used to set along the streets are gone.
- **The light is at a door:** in the street, on the walls and leaves that face it; no outline filled, no window made up. One visit is one point of one size.
- **Names** are few, quieter than the lights, and the same wherever you've been or not.
- **It opens** as close as what you've walked lets it: a first walk at street level (650 m across instead of 1,900), a full life never further out than the roofs go.
- **A neighborhood has a page** with its portrait behind its name on the map; **a place has the photographs** taken within 60 m of it.
- **A replay ends in it** in 2.3 s instead of 3.3: the camera pulls away over the real streets with the line still on them, the line lets go, the stops light up, the rest of your city comes round them. A tap has it done at once.
- **Switched on for everyone:** Your Boston as lights, places on the map while you plan, walks before an event, and walks from our own list where ours give fewer than three, only from the 27 places the founder has checked. `public/places/boston.json` is in the repository from here on. **Not on,** because nobody has said yes to them: $30 for an evening, and daylight for our own walks.
- **The list's licences go along with it.** Found on the last look before the release: two of them ask that their text goes wherever the data goes, and a link was all we had. `public/places/LICENSES.txt` has both, Foursquare's notice, and that we changed the data; Credits names Foursquare and links to it; the build refuses the list without it.

**What it must never do** (DESIGN.md › Your Boston as lights): a street lit that nobody can vouch for, a share of the city, a count of what's missing, a streak, a lock. Nothing about you is saved for it or sent. One thing follows from fetching roofs by the square and is written down for the privacy text: the first requests show our host roughly which neighborhoods you've walked in.

**Reviewed** by the Creative Director who chose the refinement (three looks: "Nearly", then "My name on it? Yes", with two corrections, both made), and by an independent reviewer with fresh eyes (first "Not yet": along the city line, coming nearer made the towns' houses vanish, because the finest roofs held Boston's only; then "Yes, switched on for everybody"). Eight findings and two small ones after them, all mended but one that's said in the key: past the city line there are roofs, and no streets, parks or trees yet. They're AI reviewers, not people.

**Tests.** On the commit that went live (`911dfde`; only notes come after it): 1,267 unit tests and 7 guard rails; 17 of 17 on a real Postgres 17; a production build from a clean copy; every browser test for friends, one record per walk, Google's map and everything new, 363 passed; the app's settings, sheets and accounts, 204 passed. The app's own suite as a whole ran on the commit before, which differs only by the licences: 985 passed, 26 skipped (25 of them because what they test is replaced), none failed. What's new, and Google's map, as if it were 30 January: 197 passed. In Safari, in Apple's simulator: Me, the map, a neighborhood, a place, the key, a replay and its ending, no script errors. The founder's algorithm: nothing it uses has changed since its 59,841 answers were compared with the live version's (`514a948`).

**Speed,** at a quarter of an M5's: the picture in Me is there after 0.1 to 0.3 s and finished after 0.6 to 1.2; no step of the painting takes 50 ms; no late frame in a replay's film or its end ([more](docs/architecture/living-city.md#speed)). **Weight:** 448 KB of code in the first load (437.6 before this branch); the map's own 26 KB come only when Me or a replay opens, and its roofs by the square, 3 to 25 files.

**Not checked:** a real phone, a real screen reader, Google's real map with the places on it, Ticketmaster's data. Nobody outside has seen any of it, and nobody has said yet whether the walks from the list are good. **Database:** nothing. **Undo:** `npx wrangler@4 rollback 972d7220-a788-4337-8a70-a14bbcd4bdef`, everything at once and nothing lost; or take one switch's line out of `.env.production` and push.

**Deployed:** pushed to `main` at 20:17:19 UTC as `e533578`, live 95 seconds later as version `4d5d20c8-ced8-41db-89c1-31ec00f7e6fd`. **Checked on the live site,** as a visitor, with Google and the database blocked so nothing was written or billed: the list, its licences, every roof and every walk are the build's, 623 files byte for byte, and the roofs may be kept for good; 54 walks today, 47 on the 28th, 43 in mid-January, none of those to Snowport; Me before a first walk, after five and after a hundred (made up, in that browser only); the map, a neighborhood's page from its name, the key; a replay ending in the city; 83 places round the Public Garden, one looked at and added; a walk before an event of one's own tomorrow, "Three walks get you to the door by 7:15 pm"; Credits; 20 of 20 first visits open; no script errors. The nightly event job runs from `main` as well: without a Ticketmaster key, and with no events picked by hand, it saves nothing. Its first run with this version is on the 26th.

### Op 106 · 2026-12-25 · The walk to Snowport ends with the market

**Asked:** the founder, "Release Snowport", after a question that said what it does and by when. **Why:** the market's last day is 27 December, and "Tea Party to Snowport" was the one walk to it without an end, so from the 28th the app would have gone on sending people there. **Changed:** that walk's dates in `public/routes.json` (6 November to 27 December), the welcome picture's lines, and a test that every walk to the market ends with it. One commit, `a980752`, on top of what was live. No code, switch, address or database change.

**Tests,** on that very commit: 1,085 unit tests and 7 guard rails; every browser test, 1,267 passed, 1 skipped, none failed; a production build. The Postgres suite wasn't run again: nothing it covers changed.

**Deployed:** pushed to `main` at 15:47:49 UTC, live 100 seconds later as version `972d7220-a788-4337-8a70-a14bbcd4bdef`. **Checked on the live site,** as a visitor, with Google and the database blocked so nothing was written or billed: its list is the commit's, byte for byte, with one walk changed and none lost; 54 walks today and on the 27th, 47 on the 28th and 43 in mid-January, none of those to Snowport; a link to the walk says on the 28th that it matches none and shows the others; Feed, Me, Settings and Map open, no script errors. **Not checked:** a phone. **Undo:** `npx wrangler@4 rollback 2a1a05ee-7928-461f-89bb-1a99d71e03db`, and revert the commit; nothing is stored.

### Op (feat/city, 5) · 2026-12-24 · What the second and third independent reviews found

**Two that mattered.** From **Near me**, "Pick on the map" showed the whole city, and coming closer led downtown: the map had only ever gone to a start with a pin, and where you're standing has none. It now comes to you on both maps and shows you on it. And switching the list on changed **our own** walks after dark, because the light rule was a setting for the whole search: now a place brings the rule along when it's searched for beside the list's, and nothing else changes. The comparison with the live version had been made in a state the app never ran in; it's now made before and after the list is used, 59,841 of 59,841 the same.

**Before an event:** the time is when you'd be at the first stop, at least ten minutes from now; a walk kept and opened too late says so and what still gets you there; changed, it's a walk like any other. **On the map:** pins a finger's width apart (three of sixteen places had one), "none here" only when there are none, no name without its pin, the switch one Tab from the top of the page. **In the editor:** the sum whether the places are shown or not, and "usually free" where that's a guess. **After a reload:** a walk under way keeps what our list says of its stops.

**A screen reader** wouldn't have read out the line about usage data with the list switched on: asking for the list's code in the page's first moment made React fill the line as it appeared. It's asked for in a moment of its own now. An old test caught it, in a run of every test with every switch on.

**After dark** nobody is sent anywhere outdoors by a walk from the list: a green the list calls a square, or a park whose hours say 11:30 pm, still came up, 193 stops in 195 evening walks. The model's evening figure fell with it, from 54% of residents with three walks to 36% ([temporal-data.md](docs/architecture/temporal-data.md)). **On the app's own map** a push that began on a pin had never moved it; found while timing the denser map (79 places, a processor six times slower: 17 ms a frame).

**The list,** 1,762 places: a park's pin is on dry land (Jamaica Pond's was 147 m out, four more were in the water); a door is judged by the place's own address as well as its licence's (the ballpark's and the arena's); two hookah lounges, and a local chain under its sign's name, are out. **Lights:** 175 of the 199 stops on our walks have one, 144 before: a dated row says which of the sources' places a mall, a street or a square is, near enough for a light and read by nothing else. Neighborhoods in Me come from the one set of outlines Me already used.

**Your Boston, after its own review.** Two kinds of damaged record took the whole app down when Me opened with the lights on, and two more do that today: Me leaves out what it can't read (`legible`), and whatever goes wrong inside the city, the drawn map takes its place. A stop you searched for or typed finds its light by its name, where no other place round Boston has it and another stop of the same walk, one we know, is within a walk of it: a name alone lit Back Bay for a dinner in New York. "You know this one" only when nothing's new. The whole map opens onto a whole city, names stand near their places or wait, a phone turned and turned back finds the ending as it was, and a replay's first second is its own.

**What's kept, damaged.** The last look by a reviewer found that one of my last commits let a damaged finish take Me down again (a list of stops that's no list). So everything that's kept was damaged in some 1,200 ways, field by field, each opened in a browser. In the live version about 160 do harm; the worst: one empty entry among the walks somebody made opens the app empty, and the next change is saved over everything in that browser. None does here: every reader of what's kept (this browser's copy, the account's, the move to records) drops an empty or broken entry, and words that are none, and keeps the rest (`whole` in `lib/profile-store.mjs`; 4,500 random sound profiles open, save and merge exactly as before). Nobody is known to have such a record.

**The browser tests, in January.** Run as if on 30 January, 35 failed with nothing wrong in the app: they leaned on holiday walks that end on 27 December and 3 January, on a place that's only on one of them, on the month of the wrong clock, and on a third of a card being in view (35% with December's walks, 33% with January's; [the rule](docs/designs/2026-12-19-p0-analytics-foundation.md) is the pilot's, so it stays). They hold on both dates now.

**Reviewed** by three independent reviewers and checked again by two of them; what they couldn't break is in the private record. **Tests:** with the new switches off 1,362 browser tests passed, 1 skipped, none failed; with everything on 1,337 passed, 26 skipped, none failed; as if it were 30 January 1,335 passed with everything on (two more set the page to the real clock on purpose and can't be run that way); 1,261 unit tests and 7 guard rails; 17 of 17 on a real Postgres 17. **Weight, off:** 448.3 KB of code in the first load and 43.5 KB of styles (live 437.6 and 40.7): the bar can be used after 3.04 s instead of 2.97 on slow 4G with a slow processor. The 31 ms in the entry below came from a tool that looked too seldom. **Looked at** in Safari on Apple's simulator. **Not checked:** a phone, a screen reader, Google's real map. **Deployed:** no. **Database:** nothing. **Undo:** each part has its switch; the small mends are commits of their own.

### Op (feat/city, 4) · 2026-12-24 · Your Boston as lights

**What it does** (`NEXT_PUBLIC_LIVING_CITY`, off, and provisional: the founder still chooses the look). In Me, and over the whole screen, Boston from above at night, with a light for each time you stopped somewhere on a walk you finished or ended early. A light shows the roofs, trees or water that are really there. At the end of a replay the walk's stops become lights, the camera draws back, and one line says what came. Every place is also in words, by neighborhood, with how often and when. [How it works](docs/architecture/living-city.md).

**What it doesn't do:** no line between two lights, because nobody knows the way you went; no location asked for; no share, count or streak; nothing saved that wasn't before, so a deleted walk takes its lights along. A light stands only where our own list has the place: 55 of the 199 stops on our walks have no position of ours yet, and those are named in the list instead.

**The city** is drawn from the City of Boston's public-domain layers (`scripts/city/`); the houses are set along the real streets by a rule, and the key says so. Plain canvas, no new library. **If anything is missing or late,** Me has the map it had and the replay its own ending, without a word.

**Tried and dropped:** a watercolour city and a miniature one, both working in a private lab. **Found on the way:** the city's water layer closes its rivers off with straight lines kilometres long past the city line, which looked like broken data; those shapes are out and a test looks for them.

**Tests:** 30 in a browser, 30 unit; the ending's 211 frames at a quarter of this Mac's speed, none over 17 ms; by eye in Safari in Apple's simulator. **Weight, off:** 1.0 KB of code and 1.6 KB of styles in the first load. **Not checked:** a phone, a screen reader, and whether anyone who hasn't seen it understands it. **Deployed:** no. **Database:** nothing. **Undo:** the switch.

### Op (feat/city, 3) · 2026-12-24 · Stops before an event, and an event that changes

**What it does** (`NEXT_PUBLIC_EVENT_PLANS`, off). "Stops before it" beside "Stops after it", on the day's events and your own: up to three walks that end at the door 15 minutes early, or 0, 30 or 45 if you say so, each with the time to set off. The founder's algorithm searches backwards from the door, so every stop is open at its own time and nobody is sent off before now. A kept walk says when its event has moved, isn't listed any more, or hasn't been confirmed for two days. It never changes the walk.

**The import** (`scripts/import-events.mjs`, a nightly job): leaves out what's called off, put off or undated, keeps an end only when it's a real one, says in one line that there's no key instead of failing, and waits 0.6 s between calls. A Ticketmaster event nobody has confirmed for two days isn't listed (`isStale`), or one called off after the job had stopped would look on.

**Tests:** 300 made-up evenings against every order tried forwards, the same answers; the importer 8, reading a day 3, around an event 9; in a browser 5. **Not checked:** Ticketmaster's real data; nothing was asked of them. **Deployed:** no. **Database:** nothing changed.

### Op (feat/city, 2) · 2026-12-24 · Places on the map while you plan, and walks where we have none

**What it does,** each behind its own switch, all off. **Places** (`NEXT_PUBLIC_PLACES_LAYER`): once a start is chosen, and in the editor, what's around it on the map and as a list, to look at and add. Put away and brought back, nothing else moves. Google is asked nothing until someone taps for hours and photos. **Walks from our list** (`NEXT_PUBLIC_OPEN_PLACES`): where our own walks give fewer than three, the rest are put together from places nearby and say so, with every stop whose hours nobody knows. Ours stay first, stop for stop. Four rules hold for those walks only, each with a name that can be left out (`NEXT_PUBLIC_LIST_RULES`); nobody's budget is raised unless a fifth is asked for by name. **Parks only while there's light** (`NEXT_PUBLIC_DAYLIGHT`).

**What everyone gets, switches or not:** stop names on the map that can be read whole or wait (41 of 124 were cut off or covered at 390 px, now none); a walk opened from a link no longer widens the page for a quarter of a second; "Google Maps" under the places it found, as its terms ask; a place search that reaches Mattapan, Hyde Park and all of Dorchester; "Tea Party to Snowport" ends with its market on 27 December.

**Cause of the jolt:** the walk's name flew in from its card in "Right now", which stood off the side of the screen. It flies only from a card that's in sight.

**Weight, everything off:** 8.0 KB more code in the first load and 1.1 KB of styles, 31 ms on slow 4G with a slow processor. All that needs the list is one piece, fetched when asked for (`app/list-kit.jsx`). Moving Settings and "Log a past walk" out as well was tried and undone: 12 KB less, 10 ms sooner, and an early tap on Settings waited 0.45 s instead of 0.02.

**Tests:** 33,705 answers over the whole city the same as the live version's; 500,004 random towns against every order, none different; in a browser 29 on the app's own map and 6 on a stand-in for Google's. With 45 places on the map and the processor six times slower, pushing it about keeps 60 frames a second. **Not checked:** Google's real map, a phone, a screen reader, whether anyone likes the walks. **Deployed:** no. **Undo:** the switches.

### Op (feat/city, 1) · 2026-12-24 · Our own list of Boston's places

**What it is.** 1,769 places from open data (Overture, the City of Boston, the library's own pages), built by one command with no network (`scripts/places/build.mjs`): the same input gives the same file, ids last, and an input that isn't named with its licence and checksum stops it. Two sources that don't share an origin must agree that a place is there and lets people in. Nothing of Google's is in it but ids, which may be kept: positions, names and hours are checked by a test. What nobody knows is missing, never guessed. [How it works](docs/architecture/places.md).

**It isn't in this repository** until its release is approved, and a build refuses to go out with places nobody has checked, or without the list when a switch needs it.

**Tests:** the build, the rules and the reader, 40; an independent review read forty records and found nine it doubted, which became rules; then every name that could be suggested was read. **Not checked:** nobody has been to these places for this. 27 are ones the founder had checked on 22 December. **Deployed:** no.

### Op 105 · 2026-12-24 · A neighborhood's first time is published, with the new map in Me

**The founder said yes to publishing it** ("Release it"), after the film of the finished moment and the map before and after. `d60b95e` pushed to `main` at 19:08:07 UTC on 24 December: a plain fast-forward of seven commits, the entry below (M14) and the notes since Op 104. Cloudflare built it, and ontheway.one served it from 19:09:36, a minute and a half later. Version `2a1a05ee-7928-461f-89bb-1a99d71e03db`.

**Before the push:** the whole browser suite on `5f139c8` (1,267 passed, none failed, 1 skipped), after which only a note changed; unit 1,084 and 7. On `d60b95e` itself: the Postgres 17 tests, 17 of 17, and a build from a clean copy without this Mac's settings. Every changed line searched for keys, addresses and paths of this Mac: none. No database change, no new switch, no new library, no request to Google.

**Checked on the real site, as a guest on an iPhone-sized screen, with a stand-in for Google and our database refused (no bill, no made-up people):** the files carry `0.1.0-d60b95e`. A first walk to its finish, then "See your Boston": the line draws, North End is set down, the page doesn't move, "North End is new on your map." is there for screen readers, and nothing is left to play; the second visit is still. A history through nine neighborhoods, upright and on its side. The everyday round: list, five walks, from place to place, a first save, a walk to its finish, all four tabs. 20 of 20 fresh visits, slowest 1.3 seconds with two other checks running. No page errors, no missing files.

**Not checked then:** this version on a real phone, a screen reader, a real account (nobody had used the database in the first minutes).

**Afterwards, the same day:** asked whether the new map in Me looks right on their iPhone, the founder said "It does". Whether they played the moment itself isn't noted. The real service's logs, read only and as counts, show an iPhone loading the app at 19:45 UTC: 34 requests, none refused. Still not checked: Android, a screen reader, a real walk in a new neighborhood. **Class:** deployed, the map observed on a physical device; not proven valuable. **Database:** nothing changed. **Undo:** `npx wrangler@4 rollback d183d364-dc10-4dda-8ae8-893cd9124899`, and revert on `main`. Loses nothing.

### Op (feat/motion, M14) · 2026-12-24 · A neighborhood's first time on your map

**The founder said "Build it"** after looking at the prototype. The last piece of the approved motion plan; on this Mac only.

**What it does.** The first time you've finished a walk in a neighborhood, "See your Boston" (or Me, whenever you open it next) draws the walk that took you there, 900 ms from its first stop, and sets the neighborhood's picture down beside it as the line ends. Several new ones come together. Once: not at the next visit, not after a reload, not on another phone, and leaving early is no reason to play it again. With Less motion the line is there and the picture fades in. A line for screen readers names them ("Back Bay is new on your map."); no screen reader has been tried. A walk logged by hand doesn't play it: the specification says after a finish.

**The map in Me changes for everybody.** With four or more neighborhoods the pictures stood on their places and hid about two thirds of what you'd walked, so the moment would have played under them. Now each stands beside: hidden are 0 to 3% with up to five neighborhoods and 12 to 31% with seven to sixteen (live: 62 to 68%; 398 made-up histories of the app's own walks, worked out for a screen 390 px wide). In the browser the reviewer measured 33 to 41% with twelve to sixteen, and 63 to 100% live. Each stays near its place, on its own side of its neighbors and where you last saw it. On a phone on its side the map fits the screen, its title beside it.

**An independent review of the first version** (`3a412a0..d289d7a`, one reviewer who got the request and the code, not my reasons): nothing that loses data, one serious point, five to mend, five small, two of taste. **The serious one was mine:** to keep the newest walk clear, that version rearranged the map after every walk. One ordinary walk moved 15% of the pictures, North End once by 157 px to the wrong side of Back Bay. Mended: this phone remembers where they stood, and place and side of town come before uncovering a walk. After an ordinary walk next to nothing moves now (12 of 25,880 pictures, by 17 px at most); when a neighborhood joins, one picture in five steps aside, usually by 19 px. **Also mended:** with two finishes before Me the older walk could end up covered; on a phone on its side the moment could start off the screen; names at 320 px and at 200% text hid the walk; it could play for a neighborhood your account already had, if Me opened before the account answered; a key could land on a picture that wasn't there yet; the line for screen readers left names out; some of these notes claimed too much. **The same reviewer looked again** (`1741916`): all of that gone or stated, and two new points, both mended with a test that failed first (`5f139c8`): a damaged entry in the browser's storage took the whole app down as Me opened, and a phone turned on its side and back moved a picture for good. Their scores: 3 of 4 on what was asked, data, craft and accessibility, 4 on the records. **Left:** with twelve and more neighborhoods it's still a map full of pictures; the dots at the ends of the lines are smaller now.

**Tests and looks.** 22 new browser tests and 8 new unit tests. The whole browser suite on the final code, `5f139c8`: 1,267 passed, none failed, 1 skipped as on `main`. Unit 1,084 of 1,084 and 7 of 7. A production build on a processor slowed four times: Me opens as fast as the live version (4 walks 82 ms of work, live 82; 60 walks 166, live 164), and no frame is missed while anything moves. In Safari in the iPhone simulator, on film: in its place from the first frame, clear of the tabs, and the second visit finds everything where it was. **Not checked:** a real phone, a screen reader, an account on the real service.

**Privacy:** the names of neighborhoods you've walked in, and where their pictures stood, stay in this browser and go with "Delete my walk history" and with signing out. **Cost, database:** nothing. **Class then:** developed; published the same day (Op 105). **Undo:** revert the commits; what the browser remembers is then simply not read.

### Op 104 · 2026-12-24 · The motion work is published, with Op 101 to 103

**The founder said yes to publishing it** ("Release it"). `bbf6e0c` pushed to `main` at 16:41:38 UTC on 24 December: a plain fast-forward of 47 commits, the motion work since `96cb629` (every entry below named "Op (feat/motion …)") and Op 101 to 103. Cloudflare built it, and ontheway.one served it from 16:44:03, two minutes and 25 seconds later. Version `d183d364-dc10-4dda-8ae8-893cd9124899`.

**What people get:** the approved motion language, except the one-time moment for a new neighborhood, and mends for thirteen of the faults listed in `PROGRESS.md`. What that means, what it doesn't, and where it departs from the plan: [the report](docs/reviews/2026-12-24-motion-report.md). No database change, no new switch, no new library, no new kind of Google request.

**Before the push:** the whole browser suite on `a9eb5e0` (1,245 passed, none failed, 1 skipped), after which only notes changed; unit 1,076 and 7. On `bbf6e0c` itself: the Postgres 17 tests, 17 of 17, and a build from a clean copy without this Mac's settings, as Cloudflare makes it. Every changed line searched for keys, addresses and paths of this Mac: none. (The check at the push took a made-up time stamp in `backfill.test.mjs` for a phone number.)

**Checked on the real site, as a guest on an iPhone-sized screen, with Google's real map** (one map load, the ninth of the ten the founder allowed; places, photos, directions, our database and every other address refused): the files carry `0.1.0-bbf6e0c`; five walks opened, no stop under anything and Google's name in sight; from place to place with the card up; the first save says where it went; a walk of three stops, the stretch walked turning green, to its finish; Done, Feed, Me, Settings and Map. No page errors. The same at a computer's width with the stand-in for Google. 20 of 20 fresh visits, slowest 587 ms; every file the page names is there; `/dev/*`, `/terms` and `/privacy` are 404. The app asked for 87 place details and 2 directions; all were stopped on this Mac ([run 9](docs/research/2026-12-21-motion/evidence/live-map.txt)).

**Not checked then:** a real phone, signing in and saving on the real service (its logs showed no visitor in the first minutes after the release; the day before, 345 answers, every one a success), a screen reader, the battery.

**Afterwards, the same day:** asked whether the live site works well on their iPhone, the founder said "It does". Which steps they tried isn't noted. The real service's logs, read only and as counts, show an iPhone between 16:57 and 17:02 UTC: two sign-ins, nine saves of a profile, one walk finished and one deleted, 166 requests, none refused, no database error. Still not checked: Android, a real walk, two devices, a screen reader, the battery. **Class:** deployed, and observed on a physical device; not proven valuable. **Database:** nothing changed. **Undo:** `npx wrangler@4 rollback 7e362f0e-7b7b-4462-937c-b89981de43a0`, and revert on `main`. Loses nothing; the faults come back.

### Op 103 · 2026-12-24 · What one tab keeps stays when another one saves, and Your Boston says a walk's whole time

**The founder asked for both** ("Fix both", 24 December), on this Mac only. Op 102 had found them, and both are live.

**The lost walk.** The tabs of one browser share one text with everything a person keeps, and each wrote its whole copy over it. Someone without an account who finished a walk in one tab and then tapped a heart in the other lost the walk for good. **Now** a tab takes in what another saved when you come back to it, and joins it once more before each save of its own, by the rules two phones already follow (`savedElsewhere` in `lib/profile-store.mjs`, `mergeTabs` in `lib/profile-sync.mjs`, `keep` and `back` in `app/use-saved.js`). A history deleted in one tab stays deleted in both. With one tab open there's nothing to join, and what's written is the same as before (compared).

**The wrong time.** "More walks through North End" said "About 5 min" for an outing of 75 minutes, because it counted only the walking between the stops. It now says what the list and the walk's own page say ("About 1.5 hrs"). Shared walks already did.

**Signing out** counts what the other tab saved too, and names a walk the account doesn't have. The review found one more way to lose one: a walk finished in the other tab while that question was up went with the answer, unnamed. The answer now runs the same check once more, with one more try to save (four seconds at most), and asks again if there's anything it hadn't named (`leaveAccount` in `app/page.jsx`, `takesMore` in `lib/sign-out.mjs`). The next two looks found four gaps in that, closed as well:

- Walks were counted, not compared by name, so one that took the place of another the account had got meanwhile went unnoticed.
- A double tap answered the second question before anyone could read it.
- "Stay signed in" could be tapped while it was signing out, and you were signed out all the same. It's off by then now.
- Beside several walks, a heart or a comment that wasn't saved either wasn't named. That one is in the live app too.

**In all 19 questions of this kind** (`app/confirm-step.jsx`), the main button now takes no tap for its first 350 ms, the rule the walk's own buttons already follow, and a screen reader hears what the question says along with the button that keeps things as they are.

**The first version was thrown away** before it was committed. It let a tab take things in the moment another saved them. Random orders showed that from 500 deletions on, two open tabs then answer each other without end (1,452 of 1,500 orders never came to rest). **Also rejected:** joining at every save, which brings back what the app drops without a mark (a passed day, the rank of a walk with no record left), even with one tab; one rule for tabs and accounts alike, because a guest's deleted history would then empty the account they sign in to; waiting for the sync release, which needs a new backup and its own yes; and closing the sign-out question when you leave the tab, which misses a walk that's still on in the other one.

**What this can't reach:**

- A page still open on the version that's live now. Until it's reloaded, it writes its whole copy over the others, as before.
- Two saves in the same few thousandths of a second: one can still be dropped. One person's taps don't do that.
- A tab that saves without having heard that you came back to it. Browsers tell a page that, but two windows side by side on an iPad or an Android phone weren't tried. It loses no finished walk or planned day and brings nothing deleted back. It can put back a guest's old name or win a whole list, and whatever else it's given right after the history was deleted in the other tab (a heart, a walk of your own, a list) goes with the history.
- What the app drops without writing it down (a passed day, the rank of a walk that's gone) can return once, if the other tab still had it.
- More than 500 deletions: one of the oldest can return in a tab that hadn't heard, and coming back to a tab saves twice though nothing changed.
- Two tabs still share one walk in progress.

**Seen, not changed** (all of it live):

- An account's tab whose session has ended, and a guest's beside it, write over each other. Tried on the live version and on this one, with the same result: a walk finished in the first is gone from the browser once the guest saves something, and only that open tab still has it, until you sign in again there.
- In the other questions, Cancel can still be tapped while the thing is being done, and doesn't stop it. The one that matters is "Delete my account".
- Escape in a question in Settings closes Settings with it. The motion session is mending that.
- A walk planned with friends and marked as walked, which nobody timed, shows "Est. time" with the walking between stops only. The word was chosen for that (it says an estimate).

**Checked** (made-up accounts and data, mock Google, nothing live touched), at `f7bde25` unless it says otherwise:

- Random orders of hearts, finishes, deletes, ranks and saves in two tabs, on `f1163f1` (the joining hasn't changed since). Coming back to a tab before each tap, none of 6,000 ended differently from one tab doing it all. Saving the way the live app does, 1,551 of 3,000 lost a walk and 534 brought something deleted back. In a tab that never heard you came back, none of 7,500 lost a walk, and 4 of 1,500 with 600 old deletions brought one back, which is a limit above.
- Unit and database tests 1,026 of 1,026, guard rails 7 of 7. Every new test was seen failing first.
- The whole browser suite on `4e8af0d`: 831 passed, 1 skipped, none failed. Only the question's words changed after that, so the sign-out, two-tab and account tests ran again: 37 of 37, and 24 of 24 with item saving on.
- An independent review, three times: `3121d7b..ecb96a3`, `abffd56` and `4e8af0d`. Each time "safe to release", with the gaps told above. The last line (`f7bde25`) is what the third look asked for, and hasn't been looked at by anyone else.
- A production build. And the undo below, in a throwaway copy: it gives back exactly the version before.
- Safari's own engine on this Mac (macOS 26.7.3), with a test page, not the app: for the first moment a tap doesn't reach the button, half a second later it does.
- With `feat/motion` (`6d22776`) merged in as a trial: one clash, in `app/use-saved.js`, where this branch's `retrySave` and that one's `neverSaved` both stay. 1,076 of 1,076 unit and database tests, and 259 of 259 browser tests for saving, finishing, deleting, accounts, Your Boston and the walks picked for you.

**Not checked:** a real phone, Safari, two real windows side by side, a real screen reader, the live site.

**Not live.** It goes out with the next release of `feat/personal`. Undo: `git revert f7bde25 4e8af0d abffd56 ecb96a3 f1163f1`; what's stored doesn't change shape.

### Op 102 · 2026-12-23 · What you take back and give again stays, for signed-in people

**Found by** the session doing the motion work, reading the code: a signed-in person's heart is lost if they take it back and give it again. **Seen here** on the live page's code with a made-up account: the third tap's heart goes out by itself after 1.6 seconds, is off after a reload, and so is every later try. It's wider than hearts: a day for a walk, a friend's walk you kept, and "Not for me" once you've shown hidden walks again. In the app since 18 December. Guests aren't affected. How many people met it isn't known: people's own rows weren't looked at for this.

**Cause:** what you take back is kept in a list, so that another phone can't bring it back. The account's list and this phone's were joined at every save, so an entry never left the account's, and whatever is on it goes out of your profile.

**Now** each of these things carries when it was last given or taken back (`turnedAt` in `lib/profile-sync.mjs`), and whichever came last wins. What people took back before this has no time and counts as the older one, so giving it again works for them too. What you made yourself (a walk, an event, a list) can't be given again, so a delete is still final. **Rejected:** letting a heart win whenever one side has it, because a phone that hasn't heard yet would bring back what you deleted; and waiting for the sync release, which has the server's own order, because that needs a new backup and its own yes.

**A second one, same cause:** a walk you finish on the day you planned it for left the phone's days, but the account gave the day back, so Me said "Today" until midnight. That a day is done isn't saved any more. The app works it out from the walks you've finished (`stillPlanned` in `lib/walk-days.mjs`) and gives every screen only the days still ahead. A day you picked for later stays, and so does today if you pick it again after the walk.

**It took four versions, with an independent review after each of the first three.**

- `bf44927` gave only taking back a time. A heart given for the *first* time, on a phone that hadn't heard of the other one's take-back, went out once more.
- `60feeb0` gave giving a time too, but the finish still marked the day as taken back. Finished on a phone that hadn't heard of the day, the walk stayed planned. A day picked for next week went when the walk was finished elsewhere. And a day picked again would have gone after a return to the live version.
- `4a00267` stopped saving that at all. Also, of two days for one walk the one picked last now wins on a phone whose clock is behind. But "Download my walks" was given the screens' list, so the days you've walked were missing from it.
- `b5f56c2` gives the download what's saved. And a walk's page stops saying "Planned for a day" once that day has passed, which the live app does too.

From the same reviews: somebody with nothing but hidden walks never had them saved, and switching item saving off again lost what was given again meanwhile, or refused by the account.

**What this can't reach:**

- A page that's still open on an older version. Until it's reloaded, each time it syncs it can take out something you gave again, and something you took back can return.
- Phones whose clocks disagree by more than the time between a walk and picking its day: today can show too long, or not show again, until midnight.
- Delete a walk you did today, and the day you'd picked for it shows again until midnight.
- Item saving switched on and off again: what one browser deleted shows again on the others until that browser has opened too. It's in the notes for that release.
- As before: a heart given right after "Delete my walk history", on a phone that hadn't heard of it, goes with the rest.

**Along the way:** the check planned for after the sync release would have named everyone who ranked a walk as wrongly moved (`import-check.sql` didn't know `rankedAt`). The made-up database for the browser tests refused the app's second save of a profile, where the real one takes it.

**Seen, not mended** (both told by the motion session, both live):

- As a guest with the app open in two tabs, the older tab's next save wipes what the newer one kept. Op 48 knew it for a delete. Tried now: a walk finished in the newer tab is gone for good after a heart in the older one. The sync release cures it; reading in what the other tab saved, with the same merge as for an account, would cure it sooner.
- "About 5 min" for a walk with several stops, under "More walks through…" in Your Boston: only the walking between them is counted.

**Checked** (made-up accounts and data, mock Google, nothing live touched), at `b5f56c2` unless it says otherwise:

- Two phones, every order of five taps, saves and lost answers, for each of the four kinds of thing (37,500 orders, on `60feeb0`): both phones and the account end as last left. Before giving had a time, some didn't. The reviewer's 8,000 random orders on three phones, on `4a00267`: the same.
- Planned days on three phones, 12,000 random orders of picking, clearing, walking and saving: 859 ended wrong on `60feeb0`, none now. Picking and clearing only, with clocks up to two hours off: 147 of 8,000 before, none now. Two new phones beside a page still open on the live version: 2,016 of 12,000 before, 778 now, which is the first limit above.
- Unit and database tests 1018 of 1018, guard rails 7 of 7. The new ones were seen failing first.
- The whole browser suite, twice: on `4a00267` 824 passed, 1 failed, 1 skipped; on `b5f56c2` 823 passed, 2 failed, 1 skipped. Three different tests, each failing once because the computer was busy: one measured the welcome screen's colours halfway through its fade, one tapped a button that was still sliding in, one flicked the sheet too slowly. All three passed 6 of 6 when run again. The second one waits for the sheet now (`1da0623`); `feat/motion` has mended the other two. The new tests fail without this.
- A production build.
- With `feat/motion` (`1ef3879`) merged in as a trial: no conflicts, 1066 of 1066 unit and database tests. Of the 261 browser tests that both branches touch, 260 passed. The other one looked whether signing out had cleared the browser right after the message, and the app clears it 2 ms later. It waits for that now (`da226e8`), and passed 24 of 24.
- With item saving on, the browser tests for accounts, finishing and Next up: 21 passed, 2 that don't apply skipped. Earlier, on `60feeb0`, one older test failed once ("signing out in one tab signs the other out"). It isn't from this: repeated 16 times on each, it failed once on the live code and never here. The second tab can hear that the session ended before it can read that someone asked for it, and then says "You've been signed out" where "Signed out" belongs. Not mended.

**Not checked:** a real phone, signing in on the live site, two real devices.

**Privacy:** the account now holds when you last gave or took back each of these, and when you deleted something. It's in the list for the lawyer ([docs/legal](docs/legal/README.md)), in "Download my walks", and goes with "Delete my walk history" and "Delete account". **Cost, database:** nothing changed. **Not deployed:** on `feat/personal`, waiting for a yes. **Undo:** revert `b5f56c2`, `4a00267`, `60feeb0` and `bf44927`, newest first. The version before carries the times along unread (tried), so nothing in people's rows has to change, and no day picked meanwhile is lost. The faults come back with it, so days walked meanwhile show as planned there, as they do now.

### Op 101 · 2026-12-23 · The list's opening hours are worked out in 1 ms, not 16

**Asked by** the session doing the motion work, which measured it: a date helper was a fifth of the work left after choosing a place.

**Cause:** `bostonClock` (`lib/suggest.mjs`) built a new date formatter each time it was asked what time it is in Boston. One look at the list's 54 walks built 356. **Now** it's built once, when the app loads.

**The file said "generated, do not edit here".** It isn't any more: the only copy of its source we have is from November, without a function the app needs and without the fixes made here since, so building it again would break the app. The header and [temporal-data.md](docs/architecture/temporal-data.md) say so now. That note's known fault ("Open now" said at your arrival) turned out to show only with the recommender switched off, so nobody sees it today; it isn't mended.

**Tests:** a new one that fails on the old code (it builds two) and passes now. Old and new clock give the same answer at all 268,663 moments compared: every 7 minutes for three years, and every second around four clock changes. One look at the list: 16 ms before, 1 ms now, on this Mac at full speed. Unit and database 1004 of 1004, guard rails 7 of 7.

**Not checked:** the browser tests and a production build, which the next release runs anyway; the motion session measures it in the browser. **Cost, privacy, database:** nothing changed. **Not deployed:** on `feat/personal`, waiting for a yes. **Undo:** revert the commit.

### Op 100 · 2026-12-22 · The founder's check of 38 places is published

**The founder said yes to publishing it.** `0a2ec67` pushed to `main` at 02:37:48 UTC on 23 December (22 December in Boston): a plain fast-forward of two commits, Op 99 and the notes about the release before it. Cloudflare built it, and ontheway.one served it from 02:39:30, about 100 seconds later. Version `7e362f0e-7b7b-4462-937c-b89981de43a0`. Before the push, on top of Op 99's results: the Postgres 17 tests, 17 of 17, and every changed line read for keys and personal details.

**What people get:** early in the morning (until about 9) and from about 4:30 to 7:30 pm, someone who likes history is offered MIT Corridor and Smoot Bridge, a walk they can do then. Nothing else in the app changed.

**Correction to Op 99,** found after the push: it looked at 11 am, 3 pm and 7 pm only, so it says evenings, and that the walk only ever stood in for one "for tomorrow". Looked at every half hour from 6 am to midnight on six days, for every company (1,080 history screens): 401 change. What gave way was a mostly-history walk that's only open later (280 times) or an open one with, like this one, some history, such as Chinatown Dessert Run (121 times). **Never a mostly-history walk that's open then.**

**Checked on the real site, as a guest on an iPhone-sized screen, with Google, the database and every other outside address refused (no bill, no made-up people):** the files carry `0.1.0-0a2ec67`; at 7 pm one tap on History puts MIT Corridor and Smoot Bridge first, which the version before didn't have at all; the first screen still asks a stranger, follows a tap, leads the list and is kept for the next visit; Feed, Me, Settings and a walk's page open; `/dev/*`, `/terms` and `/privacy` are 404; 20 of 20 fresh opens, slowest 282 ms; no page errors, no missing files.

**Not checked:** a real iPhone, signing in, Google's own map and photos. **Database:** nothing changed. **Undo:** `npx wrangler@4 rollback ee30b609-3967-43f7-bffc-0c64f9b8268b`, and revert `0a2ec67` on `main`. Loses nothing.

### Op 99 · 2026-12-22 · The founder checked 38 places, and put one right

**Asked by the founder:** "Make the list", then, after going through it, "yeah it's good".

**Why:** the algorithm can't be better than what it knows about a place, and Claude had written all of that from general knowledge. Nobody had checked a row.

**How:** a private page, outside the app and this repository, with what each place is good for, the minutes and the dollars in plain words. The 40 places people see most came first: counted over 5,180 first screens in the next four weeks, with made-up tastes, those 40 were 84% of the places shown.

**The founder's answers:** 38 of the 40, and 37 were right. **Harvard Bridge is also good for history and architecture;** we had only nature. Boston Tea Party Ships & Museum and Fort Point Channel weren't answered and stay as they were.

**What changed:** in `lib/place-facts.mjs`, Harvard Bridge's history and architecture go from 4 to 7, the least that counts as good for something. The 38 rows carry a ✓, and the top of the file says what a ✓ covers. No rule, no other number, nothing in how the app looks.

**What it does to the picks,** compared screen by screen for each single interest, four weeks at 11 am, 3 pm and 7 pm (1,260 screens): **history in the evening.** On all 45 of its 7 pm screens MIT Corridor and Smoot Bridge comes in, as "Some history · Harvard Bridge". It's a walk for tonight, and what it replaced was each time a walk for tomorrow (the app puts what you can do now first, Op 97). In the daytime history is as it was. Architecture changes on 4 screens of 140, everything else on none. About 82% of the places on the first screen are now ones the founder has checked.

**Tests** (made-up data, mock Google): unit and database 1003 of 1003, guard rails 7 of 7; **every browser test** 820 of 820 in one run (1 skipped, as before). **Production build** passes, and opened as the live site would serve it: no page errors, 20 of 20 fresh opens, and at 7 pm History shows the new walk where ontheway.one doesn't yet. A comparison of the file with all 38 answers finds no difference, and only that one row's numbers changed.

**Not checked:** the other 79 rated places; the numbers under 7 and the kind of place, which the page didn't show; whether a walk is good, which only somebody on it can say. **Cost and privacy:** nothing new is asked of Google, saved or sent. **Database:** nothing changed. **Not deployed:** on `feat/personal`, waiting for a yes. **Undo:** revert the commit.

### Op 98 · 2026-12-22 · The personal first screen is published

**The founder said yes to publishing it.** `9b86b8c` pushed to `main` at 01:54:08 UTC on 23 December (22 December in Boston): a plain fast-forward of three commits. Cloudflare built it, and ontheway.one served it from 01:55:33. Version `ee30b609-3967-43f7-bffc-0c64f9b8268b`. Before the push, on top of Op 97's results: the Postgres 17 tests, 17 of 17, and the list of what goes out, read for keys and personal details.

**What this release sends that the last one didn't:** for people with an account, what they like, inside the profile the app already saves. No new table, no database change, no new kind of Google request.

**Checked on the real site, as a guest on an iPhone-sized screen, with Google, the database and every other outside address refused (no bill, no made-up people):** the files carry `0.1.0-9b86b8c`; a stranger is asked "What do you like?" and nothing claims to know them; one tap on History gives "Picked for you · For history" and three history walks, Food gives three others, the list follows, and it is kept for the next visit; Feed, Me, Settings and a walk's page open; What you like is there, walk photos in the account aren't; `/dev/*`, `/terms` and `/privacy` are 404; 20 of 20 fresh opens, slowest 756 ms; no page errors, no missing files.

**Not checked:** a real iPhone, signing in, Google's own map and photos, whether anyone notices. **Database:** nothing changed. **Undo:** `npx wrangler@4 rollback 5d5a561f-84c4-4a64-9ec7-5b41441490e2`, and revert on `main`; what people said they like stays in their profile, unused. To keep the version and only go back to the older ranking, take `NEXT_PUBLIC_RECOMMENDER=on` out of `.env.production` and push.

### Op 97 · 2026-12-22 · The founder's algorithm picks the first screen, and says so

**Asked by the founder:** "make the algorithm i gave you work for the app so the user actually notices that it's personalized for him".

**What was wrong, measured:** it was built (Op 85), switched off, and used only after Near me or Pick a place. The first screen ranked with an older, simpler rule: a food lover and a stranger got the same first two walks, and nothing said why.

**Now**
- **The first screen asks "What do you like?"** One tap and the three walks change where they stand. The heading becomes "Picked for you · For history and nature", and each card shows what it has of yours: "Mostly history", then the stops, then the hours. No page to open, nothing to save.
- **A heart or a finished walk is enough:** "Because you hearted Freedom Trail Lite". Your own pick always beats it, and Settings can forget it.
- **The same likes lead Near me, adding a stop and Keep going.** The list follows the ones you picked yourself, never a heart.
- **In the evening the walks are for tomorrow, and say so,** instead of an empty row.
- `NEXT_PUBLIC_RECOMMENDER=on` in `.env.production`.

**The founder's formula and numbers are untouched** (λ .3, μ .2, γ .5, α .7, and the usual preferences). Ours, around it, and the founder's to refuse: the score is counted per stop, or the longest walk always wins; open now, new to you, mostly yours and good for your company come before the score; and an interest you didn't pick counts a quarter of its usual, not half. About 7 in 10 stops now match what was picked (first walk 8 in 10); with the older weights it was about 5 in 10. That's by our own ratings of the places, **which nobody has checked**.

**Rejected:** a questionnaire at the start (you'd answer before seeing why); a page of interests with Save (Substack, Amazon); a match percentage (it would claim a precision we don't have).

**The independent review** of `c43e05e` found the first tap asked Google for up to four list photos, a heart's lesson credited to the wrong walk when there were two, choices that stayed open after moving on, "Open tomorrow" on walks open now, nothing said about a stop about to close, keyboard focus lost after "Not for me", four interests past the edge with no hint, and a hearted walk recommended back to its owner. All mended, each with a test. **Left:** at 390 by 664 only the tops of the cards show before you scroll, though the heading and the reason do; "Things to do" with short walks can give fewer than three cards; walks forgotten long ago teach nothing and Settings doesn't say why.

**Tests** (made-up data, mock Google): **every browser test** 820 of 820 in one run (1 skipped, as before). Five older tests had the old ranking's words or places written into them and were changed to check the behaviour. **On the beta's setup** (one record per thing), the first screen, recommender, Me and delete tests: 130 of 131; the one read the likes from the old storage place, and passes since it reopens the app instead (14 of 14 on both setups). **Unit and database** 1003 of 1003, guard rails 7 of 7. **Production build** passes, and opened as the live site would serve it: the first screen changes, no page errors, 20 of 20 fresh opens. A tap on an interest answers in 58 to 72 ms on a Mac slowed four times.

**Cost:** choosing asks Google nothing (tested); the limit of 12 card photos per visit holds. **Privacy:** what's learned is worked out on the phone each time and never saved as your choice. **Not checked:** a real iPhone, a real person noticing, the mended code by a second reviewer. **Database:** nothing changed. **Not deployed:** on `feat/personal`, waiting for a yes. Undo: remove the line from `.env.production`, or revert.

### Op 96 · 2026-12-22 · The candidate is published

**The founder said yes to publishing it.** `241a23b` pushed to `main` at 00:50:24 UTC on 23 December (22 December in Boston): a plain fast-forward of 47 commits. Cloudflare built it, and ontheway.one served it from 00:52:45, two and a half minutes later. Version `5d5a561f-84c4-4a64-9ec7-5b41441490e2`.

**Checked on the real site, as a guest on an iPhone-sized screen, with Google, the database and every other outside address refused (no bill, no made-up people):** the files carry `0.1.0-241a23b`; Welcome, Map with 54 walks, Feed, Me, Settings and a walk's page open; walk photos in the account and What you like aren't offered; `/dev/*`, `/terms` and `/privacy` are 404; 20 of 20 fresh opens, slowest 468 ms; no page errors, no missing files.

**Not checked:** a real iPhone, signing in, Google's own map. **Database:** nothing changed. **Undo:** `npx wrangler@4 rollback ee15a3b2-77e4-48e0-9678-287d8e248433`, and revert on `main`; nothing saved is lost.

### Op 95 · 2026-12-22 · A deleted walk takes its photos with it

**Reported by the founder, trying the app:** take pictures on a walk, finish it, delete the walk, and the pictures are still under Photographs.

**Cause: a rule, not an accident.** Photos taken on the way stayed when their walk went, and the question said so ("Photos taken on the way stay in Your Boston"). Only photos kept in the account went with it, and that switch is off. Live, those leftovers can't be deleted one by one either. The rule protected photos that exist once; it also kept what someone had asked to be rid of.

**Now:** a walk you took is deleted with the photos from that time through it, in every setup, and the question says it plainly: "Photos taken on the way are deleted too. This can't be undone." It happens in the one place every delete goes through (`runDelete`, `app/page.jsx`), after the server has agreed.

**What stays, on purpose:** another time through the same walk keeps its photos; so does the walk you're on. A find stays, because it belongs to the city. Deleting a walk you *saved* still leaves the times you walked it, with their photos. A delete that fails takes nothing.

**Rejected:** clearing the photos of walks deleted earlier, or on another device. Those people were told the photos stay, or weren't told anything, and it's the only copy. In the candidate each can be deleted by itself (open it, **Delete photo**).

**Tests** (made-up data, mock Google): written first, and 4 failed on the old code. An older test caught a mistake in the first version of the mend: photos from before walks had an id of their own would have stayed. **Every browser test:** 806 of 807 in one run. The one still looked for the old words of the question; put right, it passes. The app's code is the same in both runs. **On the beta's setup:** the delete, photo, walk, finish, replay and Me tests, 198 of 198. **Unit and database** 989 of 989, guard rails 7 of 7, **Postgres 17** 17 of 17.

**Privacy:** better: what's deleted is gone from the phone. **Cost:** none. **Not checked:** a real iPhone. **Not deployed:** ontheway.one still leaves the photos behind until the candidate is published. Undo: revert the commit.

### Op 94 · 2026-12-22 · The first real backup, restored and compared

**Asked:** "Start the backup" (decision 1 of the founder's memo).

**What happened.** The founder typed the password and ran `backup.mjs save` against production. It only reads. **Production DB, read-only:** 34 tables, 569 rows, taken 2026-12-23 00:19:55 UTC (22 December, 19:19 in Boston); restored into Postgres 17 on this Mac, every row the same. Then `rehearse` on that copy, which never touches the server: 14 of 14 lines `ok`. The four waiting database changes apply in 8 to 22 ms each and change nobody's rows; the import, the switch, going back and going forward again lose nothing.

**Its limit:** one account has a saved profile today, so the import has met real data once. The made-up people cover the rest.

**Changed:** only the guide. This Mac reaches the database directly, so looking up the pooler's address isn't needed; the whole thing is one line, and it says that nothing shows while you type (two tries were closed at the silent prompt).

**Privacy:** the file is in the founder's home folder, readable only by them, outside the project. It holds emails and password hashes. It is one moment, not a routine: a new one is needed on the day of each database change.

**Not done:** putting rows back into production, a new project rebuilt from the file, photo files. Nothing deployed, no database change. Undo: delete the file.

### Op 93 · 2026-12-22 · The independent review, and the main tests on the beta's own setup

**Asked** (the convergence brief, §13 and §14): somebody who hadn't built it reviews the candidate as if meeting it for the first time; verified critical and high findings are fixed; then the whole regression on the final code.

**The review** (`routable-critical-reviewer`, on `6235bac`) found eight things. Two high, three medium, three low. Each was checked before anything was changed. One doesn't happen: the extra photos after "Clear starting point" are of two other places, whose cards come into view further down. We looked at which places were asked for, not only how many; a page asks for a place once.

| What a person would have met | Cause | Now |
|---|---|---|
| Two places chosen, one search or another tab, and the choice was gone | The start of a walk was cleared whenever the list changed | Kept until you take it off, also when you add a place from its card |
| The card says open when you'd arrive, the walk's page says closed | The page counted from the plain route, the card from the recommender's own timetable | One timetable, carried on the walk. A test compares them over more than 300 walks |
| Closing times missing after starting from a saved walk | Saved walks don't carry hours | Added from our own places when the walk opens |
| "Walks from here" offered the walk just finished | It only knew the walk's id | Left out when half or more of the stops are the same |
| The founder's memo left out choices we made around the formula | – | Decisions 1, 3, 11 and 16 rewritten |

**The other high finding: the beta's setup was barely tested.** The main browser tests ran only on the way of saving that's live. They now run on both: `E2E_ITEM_SYNC=on`. Specs ask `keptHere(page)` what this browser keeps, and the made-up server speaks both languages and refuses a visitor without a session, as the real one does. Five faults came out:

| What a person would have met, with item saving on | Cause | Now |
|---|---|---|
| Account slow to answer, "See the walks", and their own walks weren't there | Without an answered session they were treated as a guest | Their own copy opens; what they do waits here for the account |
| A walk's address opened while the account answers "busy": "Opening…" for 20 seconds and more | Only no network counted as out of reach at once | A busy answer to a read has been asked four times already, and counts too |
| "Saving…" stuck where "Still saving" should come after 3 seconds, if the device's clock jumps | Two readings of the clock were compared | A timer says it |
| A full browser forgot who was signed in | The sign-in couldn't be written | The other things give up room for it |
| A guest deleted their history, was told so, and the walks stayed on screen until a reload | Without an account nobody told the page | The page hears it at once |

**Also joined:** `feat/motion` to `96cb629`. A friend's walk and a neighborhood open out of their picture, and four faults that are live today are mended on the branch, among them the focus and the keyboard's ring on an iPhone.

**The recheck** (on `01b2f93`): nothing serious left. Two more, both mended with a test first:

| | Cause | Now |
|---|---|---|
| Went on without a slow account, took a walk, and then the account said no: nothing was said, and after a reload the walk seemed gone (it was waiting in the account's copy) | Only someone who had been let in was told their session ended | The finish card says to sign in again, and so does Welcome. The live version has this fault too |
| "Couldn't reach your account yet" took 22 seconds with item saving on, 9.5 without | It waited for three rounds of four tries | One round counts: about 11 seconds from the finish |

**A last look** (on `e2d8560`): nothing serious. It caught one small fault that the second mend above had brought in: a single busy answer to a save showed "Couldn't reach your account yet" for a second, then "Saved". Only reads are asked four times; a save is asked once, and now counts as once (test first). It also took back its point about photos asked for twice.

**Known, and left:** when an account's session never answers at all and you go on without it, the finish card says "Still saving to your account" for as long as the page is open. The walk is safe in the browser, and a reload says what's true.

**What the tests ask differently on the two builds.** No line is asked less of the live build. On the beta's: how often the app asks the account for news is "between n and n + 3", not exactly n, because there it also asks when something here changed; and where the live build must send its copy again after a reload, the beta's must send nothing. "Can't reach the account" is a busy server there, not a dropped line: a dropped line has its own words, tested in `lib/sync.test.mjs` and `e2e/sync.items.spec.mjs`.

**An open fault, closed:** the Feed's Back "129 px off" (Op 90) was the test, not the app. In every failing try the page was at the same place when the tap arrived and after Back; the test had noted it earlier, before Playwright scrolled once more to reach the button. Noted at the tap: 30 of 30 under the load that failed 7 of 30.

**Tests and real results.** Browser with mock Google and a made-up account server; databases on this Mac.

| Suite | Commit | Result |
|---|---|---|
| Every browser test, live way of saving | `22a928e` | 804 of 805, 9.9 minutes. The one: `recommender.spec` "pays for no photo twice" |
| The app's browser tests, item saving and recommender on | `22a928e` | 677 of 677, 8.3 minutes |
| Unit and database; the team's guard rails | `10ef221` | 989 of 989; 7 of 7 |
| Postgres 17 | `22a928e` | 17 of 17 |
| Recommender, map and item projects again | `10ef221` | 51 of 51 |

The photo test counted look-ups, and a photo loads when its card comes near the screen, so the number followed how fast the test tapped (4 or 7). At five speeds, asked and different were the same number: no place is asked for twice. The made-up Google now notes which places it's asked for and the test reads that: 40 of 40 under load, and it fails with the app's memory for photos taken out.

**Skipped:** none. Two tests can skip themselves and didn't: one in `qa-analytics-round3` when a card isn't in plain view, one in `lib/analytics.test.mjs` when a real Supabase is configured.

**Speed and size** (this Mac, slowed to act like a phone; middle of three): first visit until the walks are there 2.9 s live, 3.0 s with the switches off, 3.1 s with them on; Near me 0.06, 0.06 and 0.10 s. First download 449 KB live, 474 KB now.

**Not done:** a real phone, live Google, the real Supabase, two people planning with the recommender in a browser, a screen reader. Not pushed, not deployed. Undo: `git revert` of the commits named here; nothing outside this branch changed.

### Op 92 · 2026-12-22 · What only showed with everything switched on

**Asked** (the convergence brief, §13): "detect failures between independently developed systems", and keep every existing assertion.

**How:** the whole browser suite on the last merge (`72aec2e`): 759 of 766. Then the main tests once more with item saving and the recommender on: 549 passed, 118 failed. Nearly all of those read the old storage or need an account that has the old table, so they can't pass there; the ones that weren't plainly that were read one by one.

**Found and fixed. None is in the live app:**

| What a person would have met | Cause | With |
|---|---|---|
| Ended a walk before its first stop, and the message with Resume was under the page | The focus went back to a button and pulled the page up over the map | The motion merge |
| Deleted a walk by keyboard, and the focus was on the whole sheet, not on the list's heading | The motion merge gave the sheet the focus wherever there's no walk title | The motion merge |
| A past walk moved to its own page and the focus was lost | The focus moved a frame later, sometimes a frame too early | Timing |
| Reloaded in the middle of a walk, and the page covered the map | A redraw in between used up the page's place before the page was there | Item saving |
| No room in the browser: made some, pressed Try again, still "isn't kept yet". Closed the tab: walk gone | Try again asked only the account; for a guest it did nothing | Item saving |
| Opened the address of a walk that isn't there, with the account out of reach: "Opening your walk link…" for good | With nothing waiting to go up, "can't be reached" was never said | Item saving |
| Tapped Near me, and saw the choices but only the edge of the first walk | The new choices push it under the tabs. Usage data would have counted no suggestions either | The recommender |

**Tests:** 4 new browser tests and 2 on the real database functions; Resume's test now also checks the page stays put. One test changed how it measures, not what it asks: "nothing is sent before the line has been on screen for a second" was timed from outside, and on a busy computer the test itself was a second late. It is timed inside the page now.

**The outing's requests, counted** (one phone, made-up data): 6 directions, 16 photos and 14 free look-ups with Google by the finish, about 15 cents, the same before and after the motion merge. 128 requests to the account's server, a third of them the walk planned with a friend. Five seconds of standing still: none.

**Unit and database:** 983 of 983, 7 of 7, Postgres 17 17 of 17.

### Op 91 · 2026-12-22 · A backup that has been restored, and the release rehearsed on it

**Asked** (the convergence brief, §6 and §10): production recovery with exact commands, "Do not assume that exporting data is equivalent to having a verified restorable backup", and a decision package for everything only the founder can approve.

**Found:** the backup command in our release guide could never have worked here. Supabase's `db dump` needs Docker, which this Mac doesn't have, and `--remote` isn't one of its options. Nobody had run it.

**What changed:** `supabase/pg17/backup.mjs`. It reads the whole database in one moment, writes a private file, restores it into a real Postgres 17 on this Mac, and compares every table. `rehearse` then runs the whole waiting release on that copy: the four database changes, every account's import through the app's own code, the switch, going back, and going forward again. `put-back` returns rows that are gone, never touches one that's there, counts first, and refuses half a restore. The founder runs it: it needs the database password.

**Rejected:** installing Docker for one command; a plain export with nothing to say it can be restored; bringing back rows automatically, because some were deleted on purpose.

**Tests and real results:** Postgres 17, 17 of 17 (6 new, made-up people): every row the same after restoring, a changed row and a missing row noticed, a damaged file refused, a server ahead of this checkout refused, counters never go backwards, and the rehearsal says no when one account has something too big to bring over. **Production, read-only:** all 29 of our tables have exactly the shape our files make, and the 27 applied changes are the same. That look also found a column type only Supabase has, on which the first real restore would have failed; fixed, with a test.

**Not done:** the first real run, which needs the password. A new project rebuilt from the file. Photo files aren't in it, or in any Supabase backup.

**Decisions for the founder:** 16, each with what it costs, how to check it and how to go back: [docs/memos/2026-12-22-founder-decisions.md](docs/memos/2026-12-22-founder-decisions.md). The two old pictures in the register are now known: one walk photo and one profile picture still have the name the phone gave them.

### Op 90 · 2026-12-22 · One outing, tested end to end with every beta switch on

**Asked** (the convergence brief, §13): follow one person from the first question to the last delete, across everything that was built apart, and then with every step interrupted. The point is the faults between the pieces, not in them.

**What changed:** `e2e/whole-journey.items.spec.mjs`, two journeys over the real migrations. The first walks the brief's 23 steps: a guest's likes, a suggested walk, a change, an account, a second device, a friend's suggestion, a lost location, a photo with no signal, a reload, a skipped stop, the finish, Your Boston, the replay, sharing, taking it back, and a delete that stays deleted on a device that was away. The second does it badly: double taps, reloads mid-walk, a sign-up that fails, late answers, a delete with no signal. The suite's "items" build now has all three switches on, as the beta would. `e2e/social-db.mjs` can now start as a guest who signs up.

**Found by them, and fixed:**

- **With item saving on, the app forgot a guest.** Someone who came by a walk link, started walking and reloaded got Welcome, with no sign of their walk. "Have you been here?" looked only for the old storage key. The same question decided whether someone whose session had run out is told so. Production isn't affected: it still uses the old key. The day item saving went on, it would have been. Three tests (`e2e/coming-back.items.spec.mjs`), all failing before.
- **A double tap on Start walk also said "I'm here".** The new button appears under the same thumb. It now takes no tap for its first 350 ms (CSS, so keys and screen readers aren't held up). This one is in production today.
- **A walk named after its ends kept the old name** when a friend's place became the last stop. Such a name now follows the walk; a typed one never changes (`lib/walk-name.mjs`). A changed suggestion is no longer called "your version": there's no other one.
- A walk planned with friends lost what we know about each stop: every line read "A stop on your custom walk."
- With no signal, the map key covered the message saying so.

**Looked like a fault and wasn't:** the walk seeming to vanish after Resume (the picture was of the test's second device), and one walk saved twice (two clicks in the same instant from a script; a real double tap saves one).

**Not covered:** Google's own map, Supabase's own sign-in and storage, a real phone. **Not deployed.**

### Op 89 · 2026-12-22 · Walk photos can be kept in the account (switched off)

**Asked** (the convergence brief, §7): photos taken on a walk live only in the browser that took them. Map every kind of picture, say what's lost, and build lasting storage, without ever sending a private photo nobody agreed to.

**Decided:** the person is asked once per account, after their first walk with photos. Until a yes, nothing is sent. The exact spot is never sent. Turning it off deletes the account's copies and leaves each browser its own. **Rejected:** on by default with a notice; asking at sign-up, before there's a photo to care about; a list of uploads kept in the browser (it can be lost or get out of step, so the queue is worked out from what's here and what isn't there); a progress percentage.

**What changed:** `lib/kept-photos.mjs` (the queue), `app/keep-photos.jsx` (the question on the finish card), Settings › Walk photos, "Delete photo" in the photo viewer (works today too, for photos in this browser), and the unapplied migration `20261222130000_journey_photos`: a walk's photos go with the walk, a photo's file goes with its record, 3,000 files a person. Needs item sync. The full picture, with costs: [photos.md](docs/architecture/photos.md).

**Found by the tests, and fixed before anyone met them:**

- A photo deleted in the moment after its file landed, before the account had heard of it, left the file behind for good. So did deleting its walk, or turning keeping off. Now the file goes in all three.
- A queue still running at sign-out could have shown the last person's photos to the next one in that browser.
- One photo that couldn't be read held up all the others.
- "Cancel" in the viewer's delete question was white on white by day. axe can't judge text over a picture, so a test compares the colours.

**Tests and real results** (automated, made-up data): unit 680 of 680, database 299 of 299, Postgres 17 11 of 11, guard rails 7 of 7; the 17 new database tests also in production's order. Seven deliberate breaks of the photo code: all caught, one only after a test was added for it. Browser, five new journeys: asked once and nothing sent before the yes, no hidden place in what's sent, seen on a second device, deleted there and gone here; taken offline, reloaded, resumed; not now, then on and off in Settings; sign-out; a walk deleted. All pass. Looked at in light at 390 px and dark at 320 px.

**Privacy:** the draft policy has the new paragraph, marked as not live. **Cost:** inside the free gigabyte for ten testers for over a year; no Google request. **Not checked:** Supabase's real storage, a real phone's camera, two real devices. No backup covers photo files, on any plan.

**Not deployed.** Undo: leave the switch off.

### Op 88 · 2026-12-22 · One branch for everything, and the recommender finished (still switched off)

**Asked:** the founder's convergence brief: bring the separate branches together so the app "feels designed together", finish the recommendation work on the founder's own mathematics, and leave a closed-beta candidate. Nothing pushed, merged to `main` or applied to production.

**What was joined, on `feat/convergence` from `1f41155`:**

| Stream | Commit | Conflicts | Kept from both sides |
|---|---|---|---|
| The recommender (`feat/recommend`) | `3edca53` | `app/page.jsx`, `lib/features.mjs`, the log and the register | Its ranking and its switch; the foundation's opening hours and saving |
| Motion, phase 0 | `40954e0` | None | |
| Motion, first part of phase 1 | `3938a88` | None | One press for every control, the recommender's new ones too |

- `compass` and `feat/lobbies` hold early versions of things that are live: not merged. Item sync, usage data and the catalogue limits were in the foundation already, each behind its own switch or an unapplied database change.
- `place_facts` was a migration in `feat/recommend`. It is a proposal now (`supabase/proposed/`): the app reads the same facts from a file, so no release waits for it.

**The recommender:**

- **The founder's formula is unchanged:** what you like, how well stops go together, less the walking; and for the second and third walk, less what they share with the first. The weights are the same and a test pins them. What's new is what goes in.
- **Four ways to start:** nothing chosen, one place, two or more places, or a walk of yours. Places you chose always stay, in your order.
- **What you like** (ten kinds, how far, how brisk) is asked only after the first three walks are on screen, can be skipped, and can be changed in Settings. A kind you leave alone is halved, never treated as a dislike.
- **Today's choices** (time, budget, company, mood) are separate and don't change what you like. Time, budget and walking are limits. If nothing fits, the app says which limit to loosen and by how much.
- **Opening hours** count at the minute you'd reach each stop. Unknown hours are said to be unknown. A closed stop gets a reason and one that's open.
- **Three walks that differ:** they share at most one stop you didn't choose.
- **Rejected:** a learning model (no data to learn from); showing the score; "for you" percentages.

**Found on the way, and fixed:**

- On the app's own map, picking a place set off up to 8 nearby searches ($0.26 at list price). That map is used in tests and when Google's fails. The live map never searches by itself, and a test now holds it to that.
- The same map opened close enough to look for places before the walks had arrived, so a slow start cost the same 8 searches. A busy test machine showed it. Now it opens further out. The fault is older than this branch.
- Suggestion cards drew the wrong picture for some stops (a lighthouse for a ballpark).

**Tests and real results** (all automated, mock Google, made-up data): unit 672 of 672, database 282 of 282, Postgres 17 11 of 11, guard rails 7 of 7. Browser, the files this touches: 126 of 129 in one run on a very busy machine. Two of the three were the 8 searches above; the third, a flick timed in milliseconds, missed its speed there. After the fix, those three and the other cost tests: 8 of 8. Whole suite on the merge commits: 638 of 638 on `40954e0`; on `3938a88` 667 passed and 2 failed, both 10 of 10 when repeated.

**An intermittent fault, open:** `social.spec.mjs:35` (Back returns to your place in the Feed) fails 3 times in 24 on a very busy machine, always 129 px off.

**Privacy:** what you like is a setting. It stays in this browser for a guest and goes to your own account once you sign in; "Delete my walk history" keeps it, deleting the account removes it. The privacy draft says so. **Cost:** no new Google request. **Accessibility:** no A or AA faults by axe at 320 and 390 px, day and night; every control at least 42 px.

**Not checked:** a real phone, live Google, whether anyone finds the suggestions useful. The facts behind them (how long to stay, what it costs, how lively) are drafted by Claude and nobody has checked them against the places.

**Class:** developed, on `feat/convergence`. Not deployed, not observed in the real world, not proven valuable. **Undo:** nothing to undo in production; the switch is `NEXT_PUBLIC_RECOMMENDER`.

### Op (feat/motion) · 2026-12-24 · A third independent review, of the newest mends

**What:** a reviewer in a fresh context read and used `8f7ee91..6d22776` (the map's box, the first two reviews' mends, the walk its link opens). Scores 3 of 4 on all five counts. It broke ten mends on purpose to see whether a test notices: nine times one did, and the tenth is caught by a unit test it hadn't run.

| It said | Checked | Now |
|---|---|---|
| **P1: two reloads with a sheet open lose the way back to the list** | Only on the development server, where Next asks for the page anew after a reload and wipes what the app keeps on the entry. Its eight sequences on a production build: right, card and focus included | Nothing to mend; noted in `motion.md`, rule 39 |
| Forward after a sheet you closed counts as Back: the walk closes, the next Back opens it again | Yes, also on a build, and on the live code | Mended: the app steps back without a word |
| A yes that gets through after the 8 seconds: the card goes on saying "Couldn’t reach ontheway" until it asks again, up to 15 s; and "Not this time" tapped meanwhile is ignored without a word | Yes | Mended: a late answer counts, and the card says "Your yes got through after all." |
| A test passes without the delete's check for a session that couldn't be renewed | The browser's does, `lib/save-outing.test.mjs` doesn't | Left |
| 2 px of drift on a wide screen after Back | It's the card's own lift under the mouse | Nothing to mend |
| A double tap on Finish leaves the focus on the sheet instead of the walk's name | Yes. Nothing shows, and nobody with a keyboard or a screen reader taps twice there | Left |
| A guest whose session the server won't renew is told a walk is deleted, and its row stays there | On purpose since before this branch: nothing can reach that row any more | Left, for the founder to know |
| Suspected: names of stops cut off at the map's right edge | Counted on the stand-in for Google, 54 walks at two sizes, live code and this: 21 and 21 walks at 390 × 664, 13 and 14 at 320 × 568. Six of the 21 are cut by 5 to 40 px more, because no stop stands under the map's buttons any more | Left: a name always goes to the right of its pin |

**Tests first:** one in `e2e/resume.spec.mjs`, three in `e2e/talk.social.spec.mjs`, all red before. **API cost:** none. **Not checked:** a real phone, Safari's own Forward swipe, the real server's live changes. **Class:** developed, on `feat/motion`. Not deployed, not observed in the real world. **Undo:** revert its commit.

### Op (feat/motion) · 2026-12-24 · Where the focus goes after a question, and a film that began again

**Found by** going through what was still on the list of small things, with the keyboard, and by a new test that failed 2 times in 12.

- **A question called off gives the focus back to the button that asked it.** On someone's page "Block", then "Cancel", left it on "Remove friend"; after "Report" it was lost. The reasons for a report take the focus now as they open, so a screen reader hears what's asked and Escape is theirs. While a report is on its way its reason keeps the focus, and "Thanks. We’ll take a look." has it then.
- **One Escape closes one thing.** At a question in Settings or on a card in the Feed it closed the whole page, and in Share, opened from the replay in Me, the sheet and Me under it. Back and the X were right. Live too, by the code.
- **The replay no longer begins again.** Tapped before its code had come, as on a slow connection, the film started over at the page's next change: when the account answered, or as the minute turned. Closing it then left the focus nowhere. Live since 20 December. In our test it showed as a focus that was sometimes lost: the code came late in 5 of 36 rounds.

**Tests first:** five in `e2e/answer.social.spec.mjs`, one each in `e2e/sheets.spec.mjs` and `e2e/replay.spec.mjs`, all red before. The one that failed now and then: 30 of 30. **API cost:** none. **Not checked:** a screen reader. **Class:** developed, on `feat/motion`. Not deployed, not observed in the real world. **Undo:** revert its commit.

### Op (feat/motion) · 2026-12-23 · A guest's delete waits for the server

**Found by** two of the browser tests, which failed whenever the computer was busy, twice on the same line.

- **What was wrong:** what talks to the server comes in a file of its own, a moment after the walks. "Delete walk" and "Delete my walk history" looked whether it was there, and if not, left the server out: this browser's copy went, "Your walk history is deleted from this browser." came up, and a guest's rows stayed on the server under their random id. On a fast connection that's the first half second. When the file didn't arrive at all it was every delete until the app was opened again. Shown on a build of the live code with a made-up server: one walk and one line of the log left behind, both ways. It has been so since these buttons ask the server (19 and 20 December for the lines as they were, earlier by the code). By the code, someone signed in isn't touched by it: the app only knows them once that file is there.
- **Now** the delete waits for the file ("Deleting…"), or loads it anew. If that fails nothing is deleted, here or there, and the app says so; the next try gets it all. A walk that was only ever in this browser goes at once, as before.
- **Not looked at:** whether anything was left behind on the real server that way. A row there can't be told from one a guest means to keep.

**Tests:** four in `e2e/save-delete.spec.mjs`, red before (the one for a walk without a row, on a first version of the mend); the second try after a failure was looked at on a production build only (the dev server keeps a failed file). **API cost:** none. **Class:** developed, on `feat/motion`. Not deployed, not observed in the real world. **Undo:** revert its commit.

### Op (feat/motion, phase 3) · 2026-12-23 · What you walked is kept

**Asked:** phase 3 of the approved motion language: "Yes, allow the completed section of a walk to transition to green once."

- **The finish page comes up whole (M13).** The card you were holding goes up to the top with everything on it, and one thing plays, once: the walk draws itself (900 ms) and each stop lights as the line touches it. Before, the page came in three layers that took 1.3 seconds, and the stops lit on a beat of their own: up to 365 ms after the line had passed them, the last one 200 ms before it got there. A stop you skipped was lit as well; now only the stops you were at are.
- **Picking a favorite stop changes one place on the page.** The list gives way to the stop's picture where it stood, and what's below closes up (200). It used to change in one frame, and the keyboard's place was lost; it's on "Change" now, and back on the stop when you change your mind. The page goes along until your stop stands whole above the buttons: on every size its name and "Change" were hidden behind them, and all you got for your tap was a picture without a name. Seen in the simulator's Safari.
- **Photos come in when they've loaded,** here, on the card at a stop and on a walk's page. On a slow connection they used to pop in. The photos of your roll no longer develop out of a blur at every visit; the replay still does that, once, as part of its story.
- **Signing in from the finish page doesn't draw the walk a second time.**
- **Arriving at a stop (M11).** As you tap "I'm here", the stretch you've just walked turns green, once, from the last stop to this one (420 ms), and the stop's number gives way to a check. The map makes room for both above the card, in one glide, at the same zoom. On a phone the stop used to lie under its own card and turn green there. Undo takes all of it back; walking on half-way leaves it whole. After a reload, at night, or when you resume a walk, what you've walked is simply there.
- **What counts as walked.** The green goes by the walk's legs: a stretch you rode by T or bike stays as it was, a stop you skipped isn't run to, a walk you ended early stays green as far as you got, and a walk you've done before starts anew when you walk it again.
- **On the way in and out.** The turns fade before the note comes, and the note before the turns are back; both used to go in one frame. The walking camera no longer cuts at the start of a stretch. The keyboard's place is on the stop's name as you arrive and on "I'm here" as you walk on; it was lost each time.
- **Room beside the map's buttons, for every walk.** "You" and "T lines" stand at the map's left and lay on a stop of 3 to 15 of 51 walks as you opened them, by the size of the phone, and on 6 of 160 stops while you walked to them. Such a walk now moves over by as much as that stop needs (about 17 px), at the same zoom. Counted again over 51 walks, 160 stretches and 160 arrivals at 390 × 664 and 320 × 568: none.
- **A stretch is framed once with your location off, too.** The turns say so in a line of their own, which the map hadn't counted: 17 of 112 stretches were framed twice at 390 × 664, 8 of them at another zoom. Now none.
- **Two small things on the walking map:** "Overview" stuck out of its button by 7 px and is called "Route" now. "Search this area" is no longer offered while you walk: the map moves for you there, you aren't looking around, and a tap on it is billed.
- **On a wide screen** the photo at a stop stood 20 px under the panel's top, the map's message lay behind the tabs, and a line told you to drag a card that can't be dragged. All three are mended. And Google's map didn't count the turns there: they lay over a stop on 9 of 40 stretches at 1280 × 800, over the one you were walking to on 6. Now on none (counted on the stand-in; live today).
- **Speed,** a production build on a processor slowed four times, three rounds: finishing misses 0, 0 and 1 frames (1, 1, 1 before), picking, changing and skipping a favorite none; arriving, Undo, arriving again and walking on none. Slowed twelve times, arriving misses 2 (1 before).
- **A suggested walk you save is kept.** Your heart kept only its id, and a day you gave it did the same: after a reload the walk was gone, though since phase 1 the app says "Saved. It's in Me, under Saved and next." The loss is older (29 November), the promise was mine. Seen on a build of the live code. Now the walk itself is kept among your own, without Google's opening hours, for as long as it has your heart or a day; take both back and it goes, but stays open while you're looking at it. Nothing on the map or the page moves as you do it. In your account it's saved like any walk of yours, and it counts for what the app learns you like, as those do.
- **The first walk you ever save shows where it went (M3).** Its line comes off the map, gets smaller and finer on the way (420 ms), and lands in a row of the walk's bar beside "Saved. It's in Me, under Saved and next." After four seconds, or a touch, the row is gone; take the heart back and it leaves at once, half-way too. Once a person: never for someone who has saved a walk before or taken one back, never again on a second phone, and not while your account hasn't answered yet. With Less motion nothing travels. Three things differ from the approved storyboard, each after looking at it on film. The note stands in the bar, not on the map: there it would lie on Google's name, on "You" and "T lines", and often on a stop. It goes on the thread's curve in 420 ms, not the drawer's in 340: it was a third of the way before you could see it. And it gets finer (6 to 2.5 px) instead of keeping 4: that small, its bends ran together.
- **On our own map, which people get when Google's fails, a saved walk is rose and a walked one green,** as on Google's. It drew every walk in blue.
- **A walk that someone has finished wears a glow in its line's color, on both maps.** A saved one's rose pins had a blue one, which read as purple, and among all the walks the stops of a saved or a walked one were blue altogether.
- **The walk's line sets off from its start on a slow phone, too.** Its clock ran from your tap, so what the phone still had to do before it could draw came off the way: slowed four times the line was half there in the first frame anyone saw, slowed eight times it didn't move at all, and the pins came up after it had passed. Its clock starts with its first frame now, like the pins' own. Found by the full test run, on a busy machine: one test that had always passed didn't.
- **"4 comments" in the Feed opens the walk at its comments.** The page went there before they had come and stopped short: their heading at 480 of 664 px, on a wide screen at 569 of 800. Their room is there from the first frame, so the heading is at the top at once and nothing moves as they come in, whether there are none, four or fourteen. Live.
- **What you type is in sight over an iPhone's keyboard.** Seen in Safari in the simulator, on a build of the live code: once you had scrolled the list with a finger, the keys lay over the box you write in, in a walk's conversation and in a new list's name; "Add to a list" (for someone without one) and "Add your event" brought them up over a sheet nobody had seen yet; and while you wrote a comment the page dropped before it rose, the walks showed between its foot and the keys, and stood elsewhere afterwards. Now the page or sheet goes up with the keys in one movement and down with them, and what's behind holds still. A sheet opened with a finger is there first; its field waits for a tap. And the tabs, which lay across the keyboard's edge while you searched the list, go down for as long as the keys are up. How Safari does it, what went wrong in some rounds and not in others, and what the app does about it: `docs/architecture/motion.md`, "An iPhone's keyboard".
- **"Pick a place" and the search come up to where you can use them.** Both are far down the list, below everything you could do now. On an iPhone "Pick a place" brought a keyboard up over its own box: Safari lifted it into sight and the app scrolled it back down. With the first letters it came up after all, with the tabs across it and across its first answer. And in the search the first letter sent the field out of sight until the second, because what stands over it leaves then. In Chrome the page jumped 510 px in one frame. Now the field goes to the top in one movement, with Safari's lift on an iPhone and a glide elsewhere, its answers are over the keys, and it doesn't stir while you type, delete or clear. The ✕ also leaves the keyboard up; it used to put it away. On a busy phone Safari takes its lift back by itself, in the live version too; then the app brings the box up once the keys have come to rest. Seen in the simulator's Safari with real taps, the faults on a build of the live code.
- **A finger stops the sheet.** Tap the list's handle and swipe on at once: the page jumped 144 px under the finger, as the glide the tap had begun came to its end (seen on a build of the live code in the simulator's Safari). Now it stops where the finger comes down, follows it from the first pixel, and settles as you let go. A touch alone lets it go on, and a finger on the map doesn't stop it. Whoever scrolls on with a trackpad isn't taken back either.
- **A long way always glides.** One longer than a screen could cut instead: in 9 of 27 tries in Chrome's engine "Pick a place" went 664 px in one frame. It goes near first, in one jump, and was told of that jump's end when it was already gliding. The rule is mine, from phase 0, so by the code it's live since 22 December. Typing at once cut it as well (525 px), because the browser goes to your first letter by itself; now the page glides on from there.
- **Swiping back on an iPhone shows the page you're going to.** From a walk to the list there was only bare ground under the finger, and the list came 0.4 s after the walk had slid away (28 bare frames, on a build of the live code in the simulator's Safari). The slip is mine, from phase 0: the app puts every page back by itself and had told the browser so, and for such a page Safari doesn't show its picture. Now only the page on top says so. Looked at with the list scrolled far down: it lands on the pixel. At the very end one to four blank frames remain, Safari's own, and a swipe forward still goes over bare ground.
- **On a phone you can add your own event.** The tabs lay over "Cancel" and "Add event", so a tap there opened Me instead; only Return on the keyboard added it. The sheet was drawn inside the list, and it has been that way since it came (6 December). Seen on a build of the live code at 390 and 320 px. Every sheet stands at the end of the page now, over everything.
- **Nothing on Google's map jumps when the sheet changes.** As you set off on a walk, change it or open one from the map, the map gets another height, and Google puts its middle in the new middle: everything on it jumped, 131 px as you set off, and 150 ms later the app's own view glided it back. Seen on the real map. Now the camera goes along in the same step, so nothing stirs, and then the map goes to its new view, once instead of twice. A walk you open from the list or from Me, with the map covered, is in its place before you see the map. The same on our own map. Where the map comes to rest is exactly as before: the same 240 of 240 views (8 walks, 10 steps, three screens). "Finding your location…" is there from the step you set off on, so that one view counts it; it used to come a frame too late for that. And while a message stood at the map's top, on the list, a search zoomed out one level too far, because it was taken for one at the foot (live, by the code).
- **Google's name shows on a phone.** It lay under the list's sheet, under a walk's page and under the walking card, as it does live; on a wide screen it lies under the list, by the code. Google's terms want it in sight. Two causes, both ours: the app looked for Google's credits 11 ms before they came, and moved a link that can't be moved. Seen on the real map, mended against a stand-in that is now built the same way.
- **A search leaves our own map with the places you plan around,** on the way there and back. Google's did already; ours went to the walks you searched for, and afterwards your place was off the screen (from the independent review).
- **Two independent reviews of the whole** (`97ba976..8f7ee91`), by two reviewers who read only: one for the map, places and planning, one for walking, finishing, people and typing. One critical fault, three high, six medium, the rest small. **The critical one was mine on top of an older one:** signed in, a suggested walk you saved, let go and saved again went from Me and from the account, because the mark of the first time outlived the second. The other session had just mended the older half (Op 102); merged here, and the two tests I wrote for it fail without that merge. Mended after them, each with a test that failed first:
  - A walk deleted without a connection, an hour or more after signing in, was said to be deleted, and its row stayed on the server with its name taken. supabase-js answers "no session" when it can't renew one. My line in the notes that such a delete can't happen was wrong for this case, and is put right.
  - The focus was lost at "Finish the walk"; it's on the walk's name now. A second tap there opened "Share this walk". Share and Done wait 350 ms for a finger now, as the buttons on the way do.
  - After a reload the browser's Back did nothing once, Forward was gone, and the list stood somewhere else. A phone that needs the memory throws a tab away and loads it again, so nobody has to press reload for it. Each entry in the history says how deep it is now. Along the way: going back before the walks had loaded, the walk opened again by itself; and the list now comes back by the card you tapped, so a day you've given the walk ("Next up" is then on top) no longer shifts it.
  - "Adding…" for a friend's idea stayed for ever when no answer came. After 8 seconds it says so, and the button works again.
  - Deleting a walk left the day you'd planned it for. The note about your first saved walk came back after "Delete my walk history". Its bold word asked for a text size that doesn't exist (a test now reads the whole stylesheet for such names). "Walk to next stop" was announced by another name than the one on it, so it couldn't be pressed by saying it.
  - As a friend's idea joined the walk, "Ben suggested this" lay over "Stop 3, added by you" for a moment, and the line under the card ran through its buttons as they went. Now the words change where they stand, and the buttons go first.
  - What a day you've walked still holds, found by the other session after its Op 102, which leaves such a day in what's saved: a suggested walk you had given a day, walked, saved and let go stayed among your own for good. And one kept from "After the show" was judged by that show's closing time ever after, not by the day you pick now.
  - **What the whole suite then found in the mends** (1,221 of 1,224 passed on `5d4182e`; one that failed was a test too slow for a busy computer). On our own map the line about usage data came in together with its status again, which a screen reader may not read: the map set its first height as it came, and so the page was drawn twice. And two errors in the pages' log that no test asks about: a glide to the search field looked for the list after you had opened a walk; and a walk opened in the very moment you went back was scrolled down to where the list had been (886 px). Tests for both, red before.
  - **Left as they are, the same on the live code:** at 200% text a phone shows a walk's name at rest but its heart only once you scroll, and at 320 px a long word breaks on the walking card.
- **The finished work on Google's real map,** once at a phone's size and once at a computer's (24 December; 8 of the 10 map loads allowed, $0.056 at list price, and nothing else that's billed): Google's name in sight on every page, no stop under anything on 23 walks, nothing jumps as you set off (`docs/research/2026-12-21-motion/evidence/live-map.txt`). One picture led to a count over 54 walks at four sizes, and that to two faults. **A walk that a link opens, too wide for the closest view the list allows, was cut off on a phone:** Medford to Lechmere on the smallest one had two of its four stops off the screen and the other two under the sheet. Live too, by the code. And one stop's pin was cut at the right edge by 2 px, ours since the room beside the buttons. Now all 216 views are whole.
- **Watched** frame by frame, twenty times slower: by day and at night, at 390 and 320 px, wide, with Less motion, and with photos on the roll. The last look showed "Your roll" glued under the stop you had picked; it has its room now.
- **Speed,** production builds on a processor slowed four times, beside the live version ([all figures](docs/research/2026-12-21-motion/evidence/speed-after.txt)): every tap answers within 100 ms, and no movement of a walk under way misses a frame. Finishing misses 1 (live 3), with one piece of work of 52 ms (live 78). Choosing a place misses 2 or 3 (live 3 to 5), with 64 to 72 ms (live 74 to 91), still more than the 50 we allow. **The download is over its budget:** 20.4 kB more than live on a first visit, where the approved report allows 3. On slow 4G the list is ready 10 ms later for it. Loading Settings and "Log a walk" only when they're opened would give 13 kB back; left, because both would then wait for the connection.
- **Tests first:** 191 browser tests more than at the end of phase 2, some of them the other session's: most in `live-map` (33), `arrive` (27, new), `keepsake` (22, new), `places` (18), `sheets`, `talk.social` (15 each) and `finish` (13). A fault got a test first, one that failed until the mend, wherever a browser on this Mac can show it; what only Safari shows was looked at in the simulator, before and after.
- **The whole browser suite:** on `a9eb5e0`, the last commit with code or tests: 1,245 passed, none failed, 1 skipped as on `main`. The run before it, on `6447747`, had four failures in `talk.social`: tests that tapped a question's red button in the moment when, since Op 103, it takes no tap. They wait now. Unit 1,076 of 1,076 and 7 of 7. With item saving on, the five suites it touches: 161 of 161 (`6d22776`).
- **In Safari, in the iPhone simulator, on the last commit:** swiping back from a walk, the list is under the finger from the start, on the card you opened (0 and 2 blank frames; live 28). Forward opens the walk again, and after a closed card it changes nothing. Only a swipe back after Safari's own Forward still goes over bare ground.
- **API cost:** no new request. Eight loads of Google's real map for the looks, of the ten allowed.
- **Not checked:** a real phone, Android, the live map on a phone, a screen reader, the battery on a walk. **Class:** developed, on `feat/motion`; not deployed, not observed in the real world, not proven valuable. **Undo:** revert the commits. Once live, the release before it: a suggested walk saved in the meantime still shows and opens there (tried with the live code). Report: `docs/reviews/2026-12-24-motion-report.md`.

### Op (feat/motion, phase 2) · 2026-12-23 · The walk's line goes along, and a friend's idea joins it

**Asked:** phase 2 of the approved motion language. "Pay particular attention to the City Thread as an original signature interaction, social experiences, recommendation transitions, accessibility and interruption behaviour."

- **What you're planning hangs on one line (M8).** Every edit used to make another walk for the map: all lines and pins went, came back, and the map framed the walk again. Now the dashed line is strung through the stops like a string through beads. Add a stop and it's pulled out to it (340 ms), the number coming up as the line gets there. Take one off and it pulls straight (280). Move one and it does both. Every other stop stays on the line in every painted frame, and a change made half-way through another starts from the shape the line has by then. The map holds still; it moves once if the new stop is out of sight. Save, and the walk's real path draws itself over the dashes, once (900).
- **It begins on the list.** Choose two places to plan around and the line runs from one to the other. Open a walk suggested for them and its path runs out from your places to the new stops (340). Yours stay the same pins the whole time.
- **The stops in the editor do the same.** The rows go to their new places together (200), with everything over and under them; a row that goes fades where it stood; one that joins rises and glows once. A stop you drag is under your finger to the pixel (it lagged behind before), the numbers change as it passes the others, and the map hears of it when you let go. The note with Undo makes its own room and the buttons stand still.
- **The focus has a place after every change:** Undo, after a stop was added or taken off; what came back, after Undo; the other arrow, when a stop can go no further. A screen reader is told each change once.
- **A place you pick is there at once (M16).** Its number and name take the search results' place from the tap, without a glide, on a phone and on a wide screen alike. If Google takes longer than a moment to say where it is, "Looking…" stands in the room the walks will take. Whoever answers late asks first whether it's still wanted.
- **After "Pick on the map" the list stays low,** so you see the line come to your place. On a phone the list, pulled up, covers the map; the line then waits until the map shows. **For the founder:** a layout that keeps the map in sight while you edit would show more of it.
- **A friend's idea joins the walk (M10).** In a shared walk's conversation "Add to the walk" says "Adding…" at once, in the same place, and nothing shows the stop as added before the server has said yes. Then the card's dashed edge turns solid where it stands, and its little map travels up to the number it has in the walk now (340 ms), also when the row of stops has to scroll there first. If it can't be, the reason stands beside the button, which works again. If someone else decided first, the card says so and nothing travels. You can leave the page while it waits; the walk comes out right. A screen reader hears "Adding." and then "Copp's Hill Terrace is stop 3."
- **What you say, and what you take back.** Your words leave the box at once and rise into the conversation. A message or a comment you delete fades where it stood, then the rest closes up; both used to vanish in one frame, and the page jumped. What the others say is simply there: it no longer moves what you're reading, or the box under your thumb. A deleted comment hands the keyboard's place to the one beside it; it was lost.
- **The fault to know first. Live since 20 December, mended on this branch only:** in the Feed, "4 comments" on a friend's walk opens its page with the Back button out of sight, 317 px above the screen at 390 × 664, and an empty strip at the foot. A finger can't scroll it back. The phone's own Back should still close the page, by the code. Opening it scrolls to the comments, and that scrolled the page's frame as well, which only looked as if it couldn't move. Two lines of CSS. Seen on a build of the live code on this Mac, not on a phone.
- **More of the same kind, live today by tests on the code before this, mended here:** a friend's message was drawn behind the box you write in for a frame, then the list jumped 110 px; when others decided, what you were reading dropped 42 px; the reason why something failed stood at the end of the page, maybe out of sight; the stops at the top made an entrance of their own each time the conversation opened. By the code, two ideas said yes to in one go could lose the first one's stop; the other session tried that twenty times on the live code and lost none.
- **Live today, found on the way and mended here only:** choosing a place on a phone left the heading of its walks above the edge of the screen; on a slow connection it showed nothing until Google had answered, and a failure was said where you couldn't see it; "… is already on your walk." never showed; a late answer wiped what you were typing by then, and a late "Near me" replaced the place you had picked meanwhile. "Modify" on the live map changed the stops' pictures (Longfellow Bridge lost its bridge) and saving kept it so. Taking off the last stop filled the editor's map with all the city's walks. After a drag the phone broke off, the next touch could move that stop by itself. At night "Undo" was yellow on near-white, 1.45:1; it's 6:1 now. On a wide screen a walk could be framed with a stop half under the tabs (7 of 51 walks at 1280 × 720, with a stand-in for Google).
- **Speed,** a production build on a processor slowed four times: taking a stop off, moving it and Undo miss no frame, opening the editor and saving one. Choosing a place misses 2 or 3 before anything moves, with one piece of work of 74 to 84 ms; the live version misses 3 or 4, with 78 to 96. A fifth of what was left was a date helper that belonged to another session's work; it has mended it since (Op 101), and with that merged a place misses 2, with one piece of work of 63 to 70 ms. That is still more than the 50 we allow. An idea joining a walk with 30 messages, a message sent or taken back, a comment sent or deleted among 30: nothing missed, no piece of work over 50 ms. Slowed twelve times, up to 2 frames in a conversation and up to 5 for a comment sent.
- **What a second pair of eyes and the whole suite found in this, mended:** the other session read the commit (`a87d23b`) and named three things. "Near me", tapped while Google was still asked about a place you had picked, was dropped without a word when Google answered first. Everything over the walks came with that answer and pushed them 170 px down. And saving a stop's kind has an effect nobody had asked about: walks you made yourself now teach the app what you like (below). The whole browser suite on that commit: 1,006 of 1,007 passed, 1 skipped as on `main`. The one that failed was right: our own map drew itself twice each time the list opened, and the line about usage data came in together with its status instead of after it, so a screen reader might not have read it. On Google's map, which is what people have, the line isn't part of React's state and this didn't happen. With that mended and the first screen's faster hours merged in (`b113d78`): 1,008 passed, 1 skipped as on `main`, none failed.
- **Two more things the other session named, mended:** "Near me" also gave way without a word when the picked place was taken out or not found. And with only where you stand and nothing left that fits, the first screen offered to "start with your two stops", though there was one and no button for it; that one is live, by its code. Where nothing fits, the choices over the walks no longer move up 56 px.
- **Your own walks teach the app a taste. For the founder to know:** a place we have no facts on now counts by its kind: two finished walks of your own with restaurants teach food, with parks nature. Before, such a walk taught nothing. It can change which walks someone's first screen offers. Settings shows what was learned, and from which walk, with “Forget this” beside each. The session that owns the recommendations would keep it.
- **Tests first:** 21 in `e2e/thread.spec.mjs` and 12 in `e2e/editor.spec.mjs` are new, 9 more in `e2e/places.spec.mjs`, 12 more in `e2e/live-map.spec.mjs` with the stand-in for Google, 9 in `lib/thread.test.mjs`, which makes up to 700 changes at random and cuts into them half-way, and 43 in `e2e/talk.social.spec.mjs` for what people say, with answers held back, lost, late and refused. Three faults planted in the arithmetic, and two in the pins' names, are all caught.
- **The whole browser suite on what this phase ends with (`1b085ac`):** 1,054 passed, 1 skipped as on `main`, none failed. The 24 with item saving switched on are among them, the whole journey too. Headless Chromium, made-up data, mock Google or a stand-in.
- **Watched** frame by frame in slow motion by day and at night, on both maps, wide and at 390 and 320 px. That is where most of the rough edges showed: words read through each other as one came and one went, and a picture whose last word broke into a second line because it was a 64th of a pixel too narrow.
- **One of our tests was too strict and one too loose:** a finger that catches the walking card was compared with where the card had been before the finger arrived. It's now compared with where it was at that moment, to 1 px instead of 4.
- **API cost:** no new request. Fewer on the live map: an edit no longer makes its lines, pins and view again.
- **Not checked:** a real phone, above all writing a comment with its keyboard open; Google's own map with the line; Safari with the drag and with a conversation; a screen reader. **Class:** developed, on `feat/motion`; not deployed, not observed in the real world, not proven valuable. **Undo:** revert the commits.

### Op (feat/motion, phase 1) · 2026-12-22 · Every touch answers

**Asked:** phase 1 of the approved motion language: "The smallest interactions should communicate precision, care and craftsmanship."

- **One way to answer a finger (M4).** 28 of 53 kinds of control did nothing when pressed, all 54 walk cards among them. One recipe in `app/styles.css` now does it for all: a little smaller by size, a little darker, on in 100 ms and off in 160; rows and words get a tint and keep their size; at night surfaces light up. 87 `:active` rules are gone, and a new control needs nothing to answer. With Less motion only the shrinking goes.
- **A button that waits says so.** Accept becomes "Accepting…" at once and the person is under Friends only after the server's yes; their row then travels there, once. If it fails, the button comes back with the reason in that row, not somewhere above. The same for Add, Decline, Remove, a person's own page, and Invite to a walk. A screen reader hears "You and Cy are friends"; the focus goes on to the person.
- **Tabs (M7).** The tab under a finger is on before its page is ready, and off again if the finger slides away: an attribute, so the page isn't built twice. The tab bar steps aside by moving, not by vanishing.
- **Filters (M6).** A chip changes colour, and only the numbers that changed cross where they stand. The panel comes down from its button while the list makes room, and fades while it closes up. The live map no longer moves for a chip: it stays while one of the walks left can be seen, else Show brings them in with one move. The same for a search. Mended on the way: Show lost the keyboard's place; after a long scroll through the filters it showed the sixth walk instead of the first; chips jumped to other rows when their counts got shorter; coming back from directions to the list forgot the map you left.
- **Sheets close the way they opened (M19).** Share, Invite, Join, a list, a day and a time vanished at once and left the keyboard nowhere. All six now go down the way they came up, by every way out: the X, the dimmed page, Escape, Back, Cancel, and the end of a save. As one sets off, the focus is back on what opened it and the page takes the next tap; opened and closed quickly it turns round where it is.
- **A photo comes in over its drawing (M18),** once, with its credit. The drawing used to vanish first, and every return to the list played it again.
- **Search keeps its place (M15).** Two grey rows hold the room for what Google may still add, instead of a spinner that pushed the rows under your finger. In the planner the list keeps its height while it's open: at the end of the page a short answer moved everything by up to 106 px. "No places match" is said when Google has answered, not while it's being asked, and a place nobody knows gets a sentence instead of an empty space.
- **The heart fills (M3).** No pop, no ring bursting out of it. It turns round when tapped again half-way, and a screen reader hears "Saved. It's in Me, under Saved and next.", or the truth when you've walked it before.
- **Me stands still (M14, its everyday half).** The pictures set themselves down and the last walk drew itself at every visit. The once-in-a-while moment waits for the founder to see its prototype.
- **A friend's walk and a neighborhood open out of their picture (M1, the rest).** Tap a walk in the Feed or a neighborhood on Me: the photo, or the drawn route, grows from its card to the top of the page, the name goes along, and the words come once it's there. Closing takes the picture back into its card, by every way out. A photo and a drawn route now have the same shape in the Feed and on the page, so nothing is cropped anew on the way. Caught half-way it turns round. With Less motion the page is simply there.
- **The Feed's cards rise once** since the app was opened, not at every switch between Friends and Community.
- **I'd walk this answers where you tapped.** Two footprints land, once, and the number beside it changes in its own place. When it can't be saved, the button goes back and says why right there; it used to say so at the top of a page you had scrolled away from.
- **Four faults found on the way, all in the live app today, mended on this branch only:** on an iPhone closing a page or a sheet didn't give the focus back to what you had tapped, because Safari gives a tapped button none; on an iPhone every page opened with a finger wore the keyboard's ring around its Close button; Escape in "How a walk works", opened from Settings, closed Settings too; and the ring on the photo at the top of a friend's walk was cut off by its frame, so a keyboard couldn't see where it was.
- **From place to place without closing anything (M2).** On a phone a place's card used to cover the page and dim the map: five places took ten taps. Now the card stands beside the map, up to 56% high, the map can be used, and five places take five. The card stays, its words cross with the next one's, and nothing you can tap moves when Google answers. The pin grows where it stands and its ring comes up behind it. As the card comes the map makes room for the walk's pins, once; after that it moves only for a pin that's covered. Google is asked where you stop, not for every place on the way: five places within a second are one paid lookup. Both maps do the same, and the live map's stops are real buttons now, for the keyboard and a screen reader too.
- **A row in the list opens its place on the map,** and closing brings back the same row: the list stays where it is and its edge goes down behind the card like a curtain.
- **Wider than a phone** the card is the small dialog it was. It now opens at a fixed height: it used to jump 26 px when Google answered.
- **What an iPhone's address bar did, seen in the simulator and mended:** when the bar folds, the window grows; the map and the card hung from its lower edge, so the walk's pins shifted and the walk was drawn small in the strip above the list. On phones both are now measured from the top, for the small window. And Safari ends every running CSS transition the moment its bar opens or folds: what was on its way out jumped to its end. `leave` now shows a way out by script, which goes on.
- **Speed.** A chip had become slower than before phase 1 (48 ms against 32 on a slowed processor), by two mistakes of mine: `Count` read a style after each number it changed, and the press was written as lists the browser tried on every element of the page. Both are gone (40 ms; choosing a chip works the styles out a few times instead of 24), and a design rule stops the second one from coming back. The card's six movements miss no frame at a quarter of the speed.
- **Found on the way and mended:** "Pick on the map" while editing a walk had nothing to tap; from 900 px wide the live map had no "T lines" and "You" buttons in the list and in directions, and Google's name stood at the top; on our own map a walk on a wide screen was drawn in a thin strip; a neighborhood's name could lie on a stop's number.
- **Mistakes of this branch that went live with `96cb629`, mended here:** the slower chips; the pins of popular walks stood 17 px off on our own map; Google's name trailed a moment behind the sheet.
- **The card you walk with can be caught (M5).** It follows a finger pixel for pixel, out of its strip too, stops where a finger lands on it, and goes on at the speed it's let go with. In the live app it follows a fifth of the way out of the strip (17 px for a finger's 96) and jumps when it's caught. What's under your thumb doesn't move any more, whether the card goes up or down, you set off, arrive or walk on: "I'm here" used to leave the screen with the card.
- **The map goes on behind the card.** It keeps its size and its zoom while the card comes and goes. If the raised card covers your next stop, the map brings it into sight, and goes back with the card unless you've moved it. At a stop it keeps the frame you walked by; it used to zoom out to this stop and the next one.
- **A leg is framed once.** The map used to jump three times on every leg: when the directions came, when the turns grew by a line, and on an iPhone a second later, when "Use compass" joined them. Now there is room for all of that from the start, and the map moves only if something covers part of the stretch. An iPhone that has said "ask me first" isn't given a second to answer again on the next leg.
- **End asks without moving your thumb.** The question comes out from behind the buttons and goes back there. "End" stays in its place, dimmed: when it left, "I'm here" grew into it, and a second tap meant for End arrived there.
- **Live today and mended here with the card:** up to 230 px of bare ground between the map and a card on its way down; another zoom at every fold; "Overview" half under the turns and "Location is off…" over the stops while the card is up; a stop's photo and your last snap coming in again each time the card did; a stop whose photo doesn't exist made its name jump 170 px.
- **The places you plan around (Op 97's first screen) are the walk's own pins.** In the live app, as its code reads, they are pictures you can't tap, and the map goes back to them whenever a card closes or the list comes back. Now a tap opens the place, the one you chose last wears the ring, and the map goes to a place once, as you choose it, unless you can see it already. Whatever else you do with them leaves the map where it is, and they stay the same pins when they become a walk.
- **Two rare faults that only the whole suite met.** On a slow phone a script error as our own map went while you were walking, with nothing to see; and a past walk opened from Me by keyboard in the very moment the walks arrive could leave the focus nowhere. Both came from a frame that falls between two pieces of React's work, and the tests now force that frame.
- **For the walking card:** 30 tests more in `e2e/motion.spec.mjs`, 4 in `e2e/live-map.spec.mjs` with the stand-in for Google, 6 for the shared arithmetic; written first and seen to fail, but for the few that guard what was already right. Slowed four times, its 14 movements miss no frame and a tap costs at most 11 ms of script. Watched frame by frame in slow motion by day, at night, small and with Less motion, and in the iPhone simulator, which showed what Chromium didn't: Safari moves a clip a frame or two late, so for two frames the question lay over the buttons. **Not seen:** a finger on a real phone, Google's own map under the card.
- **For the place card:** 49 tests in `e2e/place-card.spec.mjs` on our own map and 27 more in `e2e/live-map.spec.mjs` with a stand-in for Google, written first and seen to fail. Watched frame by frame in slow motion by day, at night and with Less motion, and in the iPhone simulator. **Not seen:** a real phone, Google's own map with the new pins, a screen reader.
- **The helper** (`move`, `ghost`, `release`, `drawn`, `reaches`) is in `app/motion.js` for what follows, with the lengths 100 (under a finger) and 420 (a stretch walked). `FlipList` can hold several lists.
- **Tests first:** 18 in `e2e/answer.spec.mjs` (every control on nine screens has the press in its own transition; four kinds held down; both Less motion settings; a disabled one stays still), 5 in `e2e/answer.social.spec.mjs`, 8 in `e2e/motion-helper.spec.mjs`. 23 of the 26 that could fail on the old code did, and the 5 for friends. For the sheets 12 in `e2e/sheets.spec.mjs` and 4 with friends, for photos 2 on the live map's side, for search 5, for the heart 6, for Me 1: 27 of these 30 fail on the code before them; the others guard what was already right.
- **For the friend's walk and the neighborhood:** 22 in `e2e/carry.social.spec.mjs` and 8 in `e2e/me.spec.mjs`, among them five that behave as Safari does with a tapped button. Written first and seen to fail, but for the few that guard what was already right. With them the whole browser suite, headless Chromium on made-up data: 772 of 772.
- **Seen in the iPhone simulator, not on a phone** (iOS 27.3): the ring is gone after a tap, the focus comes back, a swipe from the edge moves nothing of ours a second time, a second copy of a photo is there at once.
- **Every control pressed,** 53 kinds, 357 controls on nine screens, by day, at night, with Less motion and both: none that does nothing, none without easing, no words under 4.5:1.
- **All of it together,** headless Chromium on made-up data, mock Google or a stand-in: the whole browser suite on the merge with `main` (`51f1ce0`) 949 passed, 1 skipped as on `main`, none failed; the files of this phase with item saving switched on 255 of 255.
- **API cost:** no new request. Fewer: five places looked at within a second are one paid lookup.
- **Not checked:** a real iPhone or Android phone, Google's own map with the new pins and the new card, a screen reader. **Class:** developed. Its first part, up to `96cb629`, is live as part of `main` since 22 December; from the place's card on it's on `feat/motion` only. Not observed in the real world, not proven valuable. **Undo:** revert the commits.

### Op (feat/motion, the whole suite) · 2026-12-22 · Six tests that stopped, and what each one meant

**Asked:** testing at every checkpoint. The whole browser suite on the review's commit (`eddd4f2`): 736 of 742 passed. Each of the six was reproduced before anything was changed.

- **A fault people have today, on ontheway.one too: ending a walk before its first stop made the page jump** about 700 px and hid the note that offers Resume. The question's clean-up gave the focus to a button far down the page, and the browser scrolled to it. The suite's old fixed clock had hidden it. Now you're back at the top of the walk, on its name, with Resume above it. It is mended on this branch only.
- **An older race:** opening a past walk from Me sometimes left the focus nowhere (17 of 24 times on a busy machine), because it was handed over one frame later, now and then before the new page was there. It now goes along in the same step: 30 of 30.
- **Found by the Convergence session in my part, and mended as it did (`6235bac`):** the note that says where the next page comes to rest was a ref. A redraw between writing it and changing the page used it up on the page before; with item saving on, a reload mid-walk then covered the map. It is state now, so it is drawn together with the page it is for. Its test is on that branch.
- **Two of my own making:** after deleting a walk of yours the focus no longer reached the list's heading. One rule now, for every way there: a walk's name, the list's heading, or the sheet in the editor.
- **Two were the tests':** one asked for the tab bar in the frame before it came back; one expected a photo that development's limit of ten per tab hadn't asked for.
- **Tests:** unit 869 of 869 and 7 of 7. The whole browser suite, headless Chromium with mock data: 741 of 742. The one that failed, `durability` "your account is slow to answer", waits for a button on the sign-in screen while that screen's 3D scene starts, and my own test runs were taking the machine's time: the button was there, the page was too busy to answer within ten seconds. Alone it passes 15 of 15. Each mended cause was repeated: the past walk's page 30 of 30 (17 of 24 failed before), the card photos 20 of 20, the focus after a delete and the two Backs in `release-matrix` every time.
- **Not checked:** a real phone, a screen reader. **Class:** developed, on `feat/motion`; not deployed. **Undo:** revert the commit.

### Op (feat/motion, phase 0's review) · 2026-12-22 · What the independent reviewer found, mended

**Asked:** "Implement the phases incrementally, with appropriate testing, independent review and Git checkpoints." The reviewer (`routable-critical-reviewer`, fresh context, given the requirement and the commits, not our reasons) looked at phase 0, `bff8ab6..97ba976`.

- **Its verdict:** nothing loses data and no journey breaks. One P1, four P2, six P3. It planted 24 faults in the code to see whether our tests would notice; 13 were caught. Scores, 0 to 4: 3 for reliability, accessibility, looks, and privacy, cost and performance; 2 for code quality.
- **P1, swiping back on an iPhone.** Safari slides the page itself, and then our movement played on top of it. Now the app heeds what Safari says about the slide, and everything is simply there: the list, a walk, a place's card, a photo, someone's page.
- **P2.** Android's Back pressed twice quickly lost the second one to a card that was already leaving; it's now for the page under it. A flick is timed by the finger's own clock, not by when a busy page hears of it. The focus was lost after Modify, Add to walk and Undo; it's on the sheet, "Edit walk". Six visible faults that every test let through now each fail at least one.
- **P3.** A touch the phone takes away no longer folds the sheet. With Less motion the sheet doesn't travel when you let go, and a walk's details no longer wait before they fade in. The bar with Start walk was see-through while a walk opened: now the name travels alone, over clean paper, and the rest comes once it has passed. The paper under a caught sheet reaches the bottom of a tall phone. Refreshing the screenshots no longer opens the network to more than map pictures. The frame reader reads only what is really painted.
- **Found on the way:** Escape at a question ("Remove Ben?") closed the whole page behind it too, since before this work. And the test suite's fixed clock had also replaced the browser's own frames: it now fixes only the date.
- **Tests:** 19 of the new checks fail on the code before; each of the six planted faults now fails.
- **Checked in Safari 27.3 in the iPhone simulator, not on a phone:** the flag is true for a swipe and false for the Back button; swiping back out of the editor, nothing moves a second time. Safari itself shows one blank frame as its slide ends, on an empty test page too.
- **Not checked:** a real iPhone's swipe, a real Android phone's double Back.
- **Class:** developed, on `feat/motion`. Not deployed, not observed in the real world. **Undo:** revert the commit.

### Op (feat/motion, live map) · 2026-12-22 · The real Google map, watched once, with a cap

**Asked:** "conduct a limited live Google Maps test. Establish a conservative cost cap before testing and report the actual requests generated."

- **Cap, set in the script before the first request:** 10 map loads in all, about $0.07 at list price. Places, photos, search, directions and geocoding refused before they left this computer. Supabase blocked.
- **Really asked for: 3 map loads,** about $0.02 at list price (the first 10,000 a month are free): one that Google refused because the key only accepts the project's own live-test address, one to see the list, one for everything measured. Place Details 0 (the app asked for 21; all stopped), photos 0, nearby 0, directions 0, autocomplete 0. Seven loads are kept for a last look after phase 2.
- **Learned** ([frame by frame](docs/research/2026-12-21-motion/evidence/live-map.txt)): Google's own camera moves are good and can be caught by a finger, so we keep them and write none; a refit zooms smoothly and doesn't cut, as we had feared; a line's path can change in every frame without a dropped one, which is what the City Thread needs. Phase 0 holds on the real map: one camera move to open a walk, none for a heart or for night, and All walks brings back exactly the view you left.
- **Not seen:** a phone, a slow connection, the vector map with the walking camera. It was Chromium without a window, at a phone's size, on a Mac.

### Op (feat/motion, phase 0) · 2026-12-22 · Mended: what moves the wrong way today

**Asked:** the founder approved the motion language and the order of the phases: "begin with Phase 0 and repair the existing defects", in steps, tested and reviewed, nothing live without a yes.

- **Mended,** by the numbers of the research's list: **1** opening a walk goes straight to its place, its name never off the screen; **2** All walks and Back find the list where you left it, on the card you opened, tinted for a moment; **3** the place card's way out plays; **5, half** a heart leaves the live map's camera alone, and after All walks the map is as you left it; **6** the walking sheet stops under a finger, and a flick counts at the end of a slow drag; **7** Start walk only brings the card down; **8** a leg's Options and Cancel after an edit stay where you are; **9** every way to a walk's page, and into the editor and back, ends at rest. The focus goes to the walk's name. New to the patch: the Map tab ends at rest from deep in the list.
- **Left for later, by plan:** **4** the next place takes two taps (phase 1); the other half of **5**, the live map's lines are still made again (phase 2).
- **Tests first:** 42 new ones: 35 in `e2e/motion.spec.mjs`, 6 in `e2e/live-map.spec.mjs`, 1 in `e2e/off-route.spec.mjs`. On the version that's live 37 of them fail, each for the fault it's about: opening walk 36 throws its name to −2475 px, Start walk takes the live map from zoom 14 to 3 and back, a walk shows three views of the map where it should show two. The other five guard ways that were already right.
- **New in the test suite:** `e2e/frames.mjs` reads what every painted frame shows and taps where things stand; `e2e/fake-google-map.js` stands in for Google's map, so production's map component is tested at last (project "map", a made-up key, nothing reaches Google).
- **Tests and real results:** all automated, in headless Chromium with mock Google. Unit 867 of 867 and 7 of 7. Browser 638 of 638 in one run. The three files with new tests three times more, beside a running build: 147 of 147. The production build passes.
- **API cost:** none. No new request by design: the live map asks for fewer camera moves, which are free.
- **Accessibility:** the walk's name takes the focus after you open it, with a ring only for a keyboard; both Less motion settings show everything in its place at once; leaving the route is one dip of light, not three.
- **Not checked:** a real iPhone or Android phone, Safari with this exact build, the real Google map, a screen reader.
- **Class:** developed, on `feat/motion`. Not deployed, not observed in the real world, not proven valuable. **Undo:** revert the commit.

### Op (research/motion) · 2026-12-22 · Motion research: how ontheway should move (no product code changed)

**Asked:** the founder's brief "Motion Design, Micro-Interaction & Emotional Experience Research": find the few moments where movement makes the app better, settle on one motion language, prototype and specify it. "Do not immediately start modifying production code."

- **Report, all five parts:** [`docs/research/2026-12-21-motion/report.md`](docs/research/2026-12-21-motion/report.md). **For whoever builds it:** `specifications.md` (18 movements), `decisions.md` (151 interactions, one line each). **Lab:** `prototypes/index.html` in the same folder: 15 scenes, 51 versions, today beside the new one.
- **Agents:** the lead as researcher and motion designer, and one independent reviewer. The brief allows two roles.
- **Found, measured on made-up data at `ca8a302`, and the same on the version live since 22 December (`1c0a154`, Op 87):** 28 of 53 kinds of control don't answer a finger. Nine faults in how the app moves today:
  1. opening a walk from the list sends its name off the screen for 47 of the 54 walks; from further down you see an empty map for 50 to 80 ms, then the page drops in from above;
  2. All walks loses your place in the list, in Chromium and in Safari's simulator; on an iPhone the browser's Back and the swipe mostly do too;
  3. the place card's way out never plays;
  4. the next place takes two taps;
  5. a heart, a filter or an edit makes the live map drop and redraw its lines, and going back throws away your view (seen against a stand-in for Google);
  6. the walking sheet ignores a finger while it moves;
  7. Start walk makes the card jump up and fall;
  8. a leg's Options throws the page by up to 402 px, and Cancel after an edit throws the card off the top of the screen;
  9. a friend's shared link opens with the walk's name above the top of the screen; a suggested walk, a reload in the middle of a walk and coming back from directions leave the page over the whole map; Add to walk opens the editor over almost all of it, and Cancel there, or deleting a walk, folds the list down to its bar; on a wide screen, choosing a stop throws the panel to its top.

  After 13 of 25 actions nothing has the keyboard's focus. And a small one: Map from deep in the list stops 33 px too low in Chromium; its cure is in the specifications, not in the patch. Speed isn't the fault: 32 to 88 ms to the next frame on a processor slowed four times. (The controls and the focus were counted on both versions, with the same result.)
- **Mends for seven of the nine, and half of 5, are written and tried, and not applied.** They're ready as `tools/phase-0.patch` in that folder, for `main` at `1c0a154`: 146 lines in, 64 out, made from the code in `specifications.md`. The obvious one-liner for fault 2 (`history.scrollRestoration = "manual"` for the whole app) loses, on its own, the page under a stop's card and under the editor; the patch brings those back too.
- **Tests and real results** (Chromium on this Mac, Safari 27.3 in the iPhone simulator, made-up data): the patch in a throwaway copy of the live version: all 874 unit tests, and 590 of 596 browser tests; the other six fail there without the patch too, because a copy without its git history has no commit number to send. Building, reviewing and checking it showed seven mistakes of ours, one caught by two of the app's own tests; they're corrected and listed in the report. The lab: 51 versions and 286 comparisons in Chromium, 150 runs in Safari, nothing broke. Every control pressed by day, at night and with Less motion.
- **Research:** about fifty products and moments (Mobbin's recordings; stills marked as stills) and the studies on animation, all in `references.md` with how sure we are of each.
- **Alternatives and decision:** four complete directions (Thread, Quiet hand, Cartographer's table, Living city), played on the same three moments. Recommended: "Answer, carry, join, keep": quiet for what people do often, the drawn line only when a walk really changes. The founder decides.
- **API cost:** none. No request reached Google. The proposals add no request by design.
- **Privacy and security:** made-up people only; Supabase blocked in every script.
- **Independent review:** three looks by the same reviewer: at the research and the lab, at the corrected folder, and at the patch. Every finding was run and corrected, or answered in the report. Its scores, 0 to 4: 3 for reliability, accessibility, looks, relevance and feeling, and 2 for privacy, cost and performance, because battery, a real phone and the live map weren't measured. The patch changed once more after its last look (the editor's part of fault 9): run and tested, not reviewed again.
- **Not checked:** a real phone, Android, Google's live map, a screen reader, anyone outside this work. How often people do things is estimated. M15 to M19 and M21 have no prototype. The patch has no tests of its own yet.
- **Class:** researched and prototyped. Not developed, not deployed, not observed in the real world, not proven valuable.

**Decided by the founder, 22 December:** all six yes. The language and the order of the phases are approved; phase 0 first; other places can be tapped while a place's card is open; the walked stretch turns green once; a new neighborhood gets its moment once its prototype has been looked at; a small, capped look at the live Google map. Built on `feat/motion`.

### Op 87 · 2026-12-22 · Foundation: walks, photos and sign-ins that survive (live)

**Asked:** the founder's brief "Project Foundation: Reliability, Durability & Architectural Excellence". People must never fear losing walks, photos and memories. At most two roles: one engineer, one independent reviewer. No new recommender, motion work or redesign; nothing on production without a yes. Full report: [docs/reviews/2026-12-22-foundation-report.md](docs/reviews/2026-12-22-foundation-report.md).

- **Start:** `fix/settings-closes` (`f867185`), which is the live code `42c7972` plus documents. Baseline there: unit 795, database 259, Postgres 17 11, browser 534, all passing; build passes.
- **Branches:** every branch but `feat/recommend`, `compass` and `feat/lobbies` is contained in this one. The last usage-data commits (`feat/p0-sync`, `626edd0..01dc341`) are merged here. The other two hold early versions, replaced since.
- **Saving and deleting:** a walk is kept with the stops really reached; ending early keeps it, resuming it makes one record; a walk nobody came back to is kept at 12 h; starting another keeps the one before. A save when the server can't be reached stays in the browser and says so. Deletes that didn't arrive aren't shown as done. A full browser says so and tries again. Sign-out checks first and names what would be lost.
- **One record per thing** (the sync design, Op 9) is fitted to today's app behind `NEXT_PUBLIC_ITEM_SYNC`, with the guest hand-over and the import of old profiles. Its migration still waits.
- **Accounts:** a late sign-in also keeps search, filters, an edit and its undo (Op 86 left them out). A session that ends by itself doesn't end a walk. Another account in the same browser starts from its own things; the last one's are set aside for it.
- **On the way:** off-route is said in words after several good positions, with New directions on a tap only, so it never bills by itself. Rough or lost location is said, with turns by hand. A double tap on the map takes the camera over.
- **Opening hours:** judged when you'd arrive at each stop, not when you set off; holidays named; unknown never called closed ([contract](docs/architecture/temporal-data.md)).
- **Google cost:** the meter had old prices, missed map loads and charged for free lookups. Fixed; a full browse is $0.084. Log a past walk no longer builds a map until it's opened.
- **A rare failing test explained (S3, open since Op 86):** the list started with two built-in walks that the real list then replaced, so a walk opened in the first seconds vanished. **People on slow phones have this live.** Now nothing is offered until the walks are in. 60 of 60 after; 1 to 3 in 60 failed before.
- **Database, written and tested, not applied:** `20261222120000_catalogue_limits`: a shape and a daily limit for new places, "Walked by" counts accounts only, one missing index.
- **Speed**, on a Mac slowed to act like a phone, live → now: list shown 3.81 → 3.84 s; on the Mac 1.24 → 0.73 s; code 759 → 776 kB compressed. Database, 5,000 made-up people: Community's first page 11.5 ms, all of a heavy person's records 5.8 ms.
- **Documents:** ten architecture notes, how to go live and back, the founder's 16-step test, the ten-tester plan with release gates, the usage-data note. This log was split from `PROGRESS.md`.
- **Two more faults found by not waving off a failing test:** signing out in another tab while a sync was on its way could hide an account's older walks in that browser at the next sign-in (item saving, not live; `8d12df8`); and a signed-in save the server never got said only "Walk saved." (`809399d`).
- **Independent review** of `f867185..9e751cf`, by one reviewer: no critical fault, one high, two medium, four low, nine wrong statements in the notes. **The high one:** in a browser that still held one account's walks, the next account saw them until its own arrived (**live today**), put its own changes into the first one's copy, and could delete that copy by signing out (both new on this branch). Fixed in `8fc5df9`: the other copy is set aside before anything shows. Also fixed: a save that's never answered is cancelled after 8 s and tried again; a premade walk comes back after a reload without waiting for the walk list; sign-out names a comment that never arrived and keeps another tab's walk; a guest's photos stay the guest's with item saving on. **Kept:** photos have a name per account, so going back to the old version hides them until going forward again; the way-back note now says it. **Recheck** on `8fc5df9`: every fix holds, nothing critical, high or medium. Settled after it (`4c9997b`, tests only): a walk with a dropped pin said "Walk saved." when the account couldn't be reached, and one sentence in the notes.
- **Tests**, on the final code (`4c9997b`): unit 867 and hooks 7; browser 596 in one run; social and item saving with item saving on 52; the build passes. On `8fc5df9`, unchanged since for them: database 279 in production's order; Postgres 17 11.
- **Not checked:** a real phone, a real walk, two real devices, a signed-in account on the real service, live Google, an invoice. The database changes were not rehearsed on production again.
- **Decided on the way:** a walk in progress isn't sent to the account; directions close on a late sign-in; no automatic rerouting; no app shell for opening offline; photos on the way stay in the browser.
- **Released** on the founder's "Put it live": `42c7972..1c0a154` pushed to `main` at 12:06 UTC, live at 12:08 as `ee15a3b2-77e4-48e0-9678-287d8e248433`. No database change, same switches. No keys in what went out; the one address the scan flagged is the email service's shared sender, public before.
- **Checked on ontheway.one**, signed out, with Google, the database and every other host blocked: it carries this commit's number; all 35 public files match; `/dev` pages are 404; Welcome, the list (54 walks), Feed and Me open, with no page errors. Someone else's walks left in a browser don't show to a guest and are set aside; a walk ended early is kept. 20 of 20 fresh opens, the slowest 0.8 s.
- **Seen once:** a page opened within seconds of the switch stayed blank for 40 s. It didn't happen again. Likely files from two versions at once; not confirmed. The release steps now say to wait a minute.
- **Undo:** `npx wrangler@4 rollback 6830c9c8-4ae2-4697-890d-f8d96ccffeb0`. It hides signed-in people's walk photos and finds until going forward again ([more](docs/architecture/deploy-and-rollback.md)).
- **Class:** implemented, verified by tests, deployed. Not observed on a physical device, no user value shown.

**Next, the founder's:** the yes or no to each line under "Waiting for the founder" in [PROGRESS.md](PROGRESS.md), and the 16 steps on a real iPhone.

### Op 86 · 2026-12-21 · What you have open stays open when the account's session answers late (live)

**Asked:** find out why Settings sometimes closes just after the page loads, and fix the cause. Seen as test N3 failing now and then. Then "Keep those too": an open walk and an edit as well as the pages.

- **Cause:** `AuthGate` can show the app as a guest before a stored account's session has answered. When it answers, the app starts over as the account, so nothing of a guest's mixes with it, and whichever page was open closed. With the answer held for 1.5 seconds, Settings closed every time.
- **Who meets it:** mostly someone on a weak signal. Accounts take more than 5 seconds, they go in as a guest, open Settings, the Feed, Me or Log a past walk, and then the session answers. A browser that has signed in waits for the answer, so it isn't affected. The live app had this fault until this went out.
- **Worse than a page:** a walk being walked vanished too. It was kept under the guest's name, so the account never offered to resume it.
- **Fix:** the account's app starts from what the guest had open (`guestOpen` in `app/auth-gate.jsx`, `useCarried` in `app/page.jsx`): the page; the open walk, or the finish card; a walk being walked, at its stop, or one just ended with its Resume; an edit with its stops, name and Undo. One Back closes it, as before. Tapping Sign in still lands on the walks.
- **One account's data under another:** if the walks in this browser belong to a different account from the one that answers, only the page's name crosses over.
- **What wins:** the open walk or edit stays over a walk link and over the account's own unfinished walk, which is still offered on its own page. Of two unfinished walks, the newer is kept.
- **Save tapped before the answer:** the account's app finishes that save, so there is one walk and one row. Before, the walk was lost but its row was made, so saving again would have said the name was taken.
- **Not carried:** directions (they close to the walk they came from), a walk being edited with friends (already saved for the group), small sheets, search and filters. Someone typing at that moment has to tap the field again.
- **N3 also had its own gap:** its browser was signed in but lacked the mark signing in leaves (`routable-guest-mode` 0), so its taps could land while the app still took it for a guest. It has the mark now.
- **Tests (mocked):** 16 hold the answer back until something is open, or check that nothing of another account's crosses and that ordinary sign-in is as it was. The 3 for the pages failed before the first fix and the 11 for walks and edits before the second; the other two guard what already held. 12 deliberate breaks of the second fix were each caught. N3: 12 of 45 failed before, 45 of 45 pass now. `npm test` 795/795, hook guards 7/7, production build passes, browser suite 534 of 534. S3 in `e2e/analytics-review.spec.mjs` (Back, then Forward onto a Right now pick) passed this time, but failed 1 of 30 with the first fix and 1 of 30 without it: its cause isn't known.
- **Live:** "Put it live", in answer to "Put this fix live?". Pushed `ca8a302..42c7972` to `main` at 03:48 UTC on 22 December; live 90 seconds later as version `6830c9c8-4ae2-4697-890d-f8d96ccffeb0`. No database change. **Undo:** `wrangler rollback 02502c7d-8803-43e3-9769-1b8a4ea98195`.
- **What the push held:** the fix and its tests only, put on top of the live version. The Op 84 log and the moderator notes (`bd07f99`, `14d804d`) had been held back from the public repository, so they and this entry still are. The release copy's app code differed from the tested one by two comments; there, `npm test`, the build and 86 browser tests passed.
- **On the live site:** Settings, an open walk, a walk in progress and an edit each stayed open through a late answer, with no app errors. A made-up account in a test browser, with accounts, usage data and Google blocked, so nothing reached the project and nothing was billed.
- **Not checked:** a real phone on a weak signal; a real account; saving on the live site.
- **Class:** deployed. Not observed in the real world, not proven valuable.

### Op 85 · 2026-12-21 · The founder's walk recommender on `feat/recommend` (developed, switched off)

(Op 83 and 84, the release hardening and its release, are on `feat/hardening`. This branch starts from its `6fe0696`.)

**Asked:** put the founder's recommendation algorithm in the app without changing its maths unasked, map its inputs to what we have, make it fast, test it, and document every change.

- **Built:** `lib/itinerary.mjs` (the algorithm, all its numbers in `DEFAULTS`), `lib/itinerary-data.mjs` (the app's places in, cards out), `NEXT_PUBLIC_RECOMMENDER` (off) for "Walks from here", and `scripts/recommend-report.mjs`. The mapping, every change and its effect: [`docs/designs/2026-12-21-itinerary-recommender.md`](docs/designs/2026-12-21-itinerary-recommender.md).
- **Fast and exact:** the same picks as trying every order, in 600 random towns and on up to 16 real places. 3 to 13 ms a start on the real catalogue, on a Mac.
- **Missing data:** what each place is like, what it costs and how long people stay. It runs on one placeholder row per kind, four of the six guessed. 53 of 125 places have no kind it knows.
- **Proposed, not applied:** `20261222050000_place_facts`, our own numbers for each place. Nothing reads it yet.
- **Decided 21 Dec: "Count it".** The walk to the first stop now counts in the score, the time limit and the walking limit. Its median fell from 29 to 11 minutes (7 with today's engine), and no suggestion runs past 120 minutes.
- **Before it goes on:** the Near me card doesn't show the walk to the first stop (up to 37 minutes for a first pick), and the numbers are placeholders. The open questions for the founder are in the document, section 6.
- **R3, R4, R5, R12:** none is closed by this. Google's hours, types and prices still can't be stored; `place_facts` would be a way out.
- **Tests (mocked):** `npm test` 828/828 (41 new), hook guards 7/7, the browser suite with the switch off 516 of 517 (N3 in `e2e/analytics.spec.mjs` fails now and then: 12 of 45 on `6fe0696` too, without this work), with it on 2/2, production build passes.
- **Production:** read only (column names, row counts, applied migrations). No live Google, no push, no deploy.
- **Not checked:** a phone, real people, an independent review.
- **Class:** developed. Not deployed, not observed in the real world, not proven valuable.

### Op 84 · 2026-12-21 · The hardened version goes live

**Asked:** "Put it live", in answer to: push the hardened version to `main`, which publishes it, then apply its three database files.

- **Before:** `main` on GitHub was where the branch started, so nothing to merge. Everything the push would publish was scanned: no keys, no personal data beyond the commit address already public. The app was the tested commit (`be8d79f`); only documents came after it.
- **Rehearsed on production, undone:** the three files and 15 checks with five made-up people in one transaction that always ends in an error. 15 of 15; nothing left behind.
- **App:** pushed `7e4962d..ca8a302`; live 90 seconds later as version `02502c7d-8803-43e3-9769-1b8a4ea98195`. **Undo:** `wrangler rollback 08dc2795-76c4-4feb-bbd1-a6bbc2244660` (the older app works with the new database).
- **Database:** `20261222024448_social_safety`, `20261222024546_moderation_workflow`, `20261222024601_feed_cost`; the repo files carry those names now. 28 functions with their permissions, and the columns, constraints, indexes, policies and triggers they touch, hash the same as the tested copy. Counts as before: 19 users, 5 shares (0 public), 5 friendships, 0 reports. Asked as each of the 8 accounts, the Feed answers, and nobody can see reports.
- **Signed out:** the new functions and the tables refuse. Security adviser: no errors; the new warnings are the three functions for moderators, which check for one themselves.
- **In a browser, Google blocked:** Welcome, Map, Feed and Settings open as a guest, with no app errors.
- **Not checked:** a real phone, a signed-in account on the live site, live updates between two phones, a report made and decided there.
- **Not pushed:** this entry and the new file names. No app code changed.
- **Class:** deployed. Not observed in the real world, not proven valuable.

- **First moderator, the same evening:** the founder's account, at their word ("My account"). Asked as each of the 19 users, only that one can open Reports; 18 are refused.

**Next, the founder's:** a second moderator, for reports about the first; two phones, the 17 steps; a contact address and the Guidelines.

### Op 83 · 2026-12-21 · Release hardening on `feat/hardening` (developed; live since Op 84)

**Asked:** the founder's brief "Product Hardening & Social Experience Excellence": find and fix what stands between the social product and a first public release, prove it, and say what isn't proven.

- **Report, all 15 parts:** [`docs/reviews/2026-12-21-hardening-report.md`](docs/reviews/2026-12-21-hardening-report.md). **Runbook:** [`docs/operations/community.md`](docs/operations/community.md).
- **Fixed:** 19 defects, 8 of them about someone's safety, privacy or control (comments that outlived a block, a removed person invited straight back, reports that lost what was reported, a Block button that couldn't be pressed). Each began with a test that failed.
- **New:** Settings › Looking after Community › Reports, for people the owner names in the database, with a record of every decision and an undo.
- **Three migrations, applied in Op 84:** `20261222024448_social_safety`, `20261222024546_moderation_workflow`, `20261222024601_feed_cost`. Order: the app, then these in number order. They delete nothing.
- **Tests (lead, mocked; pretend Google, made-up people):** `npm test` 795/795, hook guards 7/7, main browser suite 475 (474 in the full run; one timing test in the usage-data suite failed on a busy machine, untouched code, then passed 12 of 12), social browser suite 43/43, real Postgres 17 concurrency 11/11, production build passes. The 17-step journey in the brief is one test on four separate phones; who may do what is a test too.
- **Independent review:** no critical findings, six significant ones in the new moderation work, all reproduced, fixed and tested. The fixes themselves weren't reviewed a second time.
- **Cost:** no new Google calls. The app is under 0.5% larger to download.
- **Not checked:** a real phone, two real accounts, live updates between two phones, the live database under load, a screen reader by hand.
- **Not touched:** production, feature switches, Community (still open and empty), usage data, legal pages. The itinerary recommendation algorithm runs in its own session.
- **Class:** developed. Not deployed, not observed in the real world, not proven valuable.

**Next, the founder's:** put this version live (done, Op 84); two phones, the 17 steps.

**Decided 21 Dec: Community stays open** ("Keep it open"; the lead had recommended closing it until this version is live and someone reads reports). Until then reports show only in `private.moderation_queue`, to be looked at once a day.

### Op 82 · 2026-12-21 · Community opened

**Asked:** "Open Community", after the lead had recommended waiting until someone reads reports.

- **Rehearsed first on production, rolled back,** with the switch on only inside the test: a new share is still for friends; a stranger sees the public walk and not the friends' one, can't read the table, and their page counts only what's public; a guest sees nothing; three reports hide it, a decision brings it back, blocking and taking it back remove it. 12 of 12 as expected.
- **Then** `private.app_switches`: `community` on. No deploy: the app asks the database. Nothing became public by itself: 5 shares, 0 public, 0 reports.
- **Undo:** `update private.app_switches set is_on = false where name = 'community';` hides public walks from strangers at once and deletes nothing.
- **Known and open:** nobody is assigned to read `private.moderation_queue`; the legal texts are unreviewed and not on the site; a shared photo's file still tells its upload time to someone who can open it (`docs/legal/README.md`), which now can be any account.
- **Not checked:** two real accounts, a phone, the live Community page in a browser.
- **Class:** deployed. Not observed in the real world, not proven valuable.

### Op 81 · 2026-12-21 · Social turned on for friends, Settings tidied, By month moved, and the report

**Asked:** "write a report of what you built, also deploy the social, organize the settings page make it look clean, and move by month after neighborhoods".

- **Read as:** social between friends. Community stays closed by its database switch: nobody is assigned to read reports and the legal texts are unreviewed. Opening it is a separate question for the owner. Friends' social went live without those two either; that's the owner's decision, and the report says so.
- **Production database:** the four social migrations, as `20261221175758`, `20261221180516`, `20261221180603` and `20261221180604`; the files carry those names now. 100 functions, policies, triggers and permissions hash the same as the tested copy. A rehearsal with six made-up people (friend, stranger, guest, signed out, invitee, three reporters, a block, an account deletion) gave 26 expected answers and was rolled back. Counts afterwards as before: 19 users, 5 shares, 5 friendships, 0 made-up. The only change to existing data: those 5 shares lost their time of day.
- **Security adviser:** no errors. The new warnings are functions meant to be callable; leaked-password protection is still off (needs Pro).
- **Settings:** nine headings became five panels (DESIGN.md). **Me:** By month follows Neighborhoods.
- **Tests (lead, mocked):** the browser suite now runs with social on. That broke 6 tests whose pretend server didn't know `shared_walks`; the server learned it, and "Walk this" is matched exactly, now that "I'd walk this" exists. No fault in the app. One new test for the two layout requests, with 320px and 200% text.
- **Live, checked with curl:** the version, social on in the served code, legal and usage data off, `/dev`, `/terms`, `/privacy` and `/guidelines` 404; signed out, the new functions and tables refuse.
- **Not checked:** two real accounts, real Realtime and Storage, a real phone, the live page in a browser. No independent review of this step.
- **Report:** [`docs/reviews/2026-12-21-experience-report.md`](docs/reviews/2026-12-21-experience-report.md).
- **Class:** developed and deployed. Not observed in the real world, not proven valuable.

**Next:** someone to read `private.moderation_queue`; a try with two phones; then whether to open Community.

### Op 80 · 2026-12-21 · Pushed to `main`, and Cloudflare's build matched to the live site

**Asked:** "Push to main", so the next merge there keeps Op 79's version.

- **Scanned first:** all 44 commits for keys, tokens, personal data and picture metadata. Nothing private. The push hook's "phone number" warnings are coordinates in the logo files.
- **Caught before the push:** Cloudflare's build of `main` had `NEXT_PUBLIC_EVENTS` and `NEXT_PUBLIC_LOBBIES` unset, so the push would have turned off events and "Edit with friends". So those were off on the site between PR 11's merge (Op 78) and Op 79. The three shared switches, with share photos, are now in `.env.production`, which is public: switches only, never a key.
- **Pushed** `d59b99b..13e8c07`. Cloudflare put it live within about two minutes. Its app scripts are the same as a build made here, apart from internal numbering; same database and Google key; social, legal and usage data off.
- **Side effect, fixed in the next commit:** Cloudflare's build also published the developer test pages (`/dev/art`, `/dev/lobby` and the rest, sample data only), which were removed by hand before. `npm run build` now removes them.
- **Not checked:** the live page in a browser, a real phone, a real account.

### Op 79 · 2026-12-21 · Main and the experience branch joined, and deployed

**Asked:** "Combine, then deploy", after Op 78: join `main` with this branch, test it, deploy it with the social features off.

- **Joined** (`ca059fc`, `95bd56b`): nine files clashed. Every line `main` added to `app/` and `lib/` is there, or has its counterpart in Settings:
  - "Usage data" is a row in Settings › Privacy and sharing. The first-launch line says "in Settings" and opens it there.
  - The line that says what "Delete my walk history" did now shows in Settings, where the button was.
  - Log a past walk makes the page under it inert, as `main` had it.
- **The walk log isn't written any more:** `main`'s decision (wiring plan, decision 1), so that "no usage data is sent" is true. With usage data off, starts and finishes aren't counted anywhere. Finished walks are saved as before. The guest line in Settings no longer says a start goes to the server.
- **Found and fixed on the way:** Settings had lost the sentence saying the usage data goes too (it shows only in a build that sends some); a stray box around On/Off.
- **A failed history delete** says "some of it is still there", never "nothing was deleted": the delete now has several steps.
- **Tests (lead, mocked):** `npm test` 756/756 and 7/7; main browser suite 474; social 18. About 90 lines in `main`'s analytics tests now look in Settings or Me. Expectations changed only where the page did: the row's place, the failed-delete sentence, and the neighborhood chips, which are pages now.
- **Uploaded** after checking that the live version hadn't moved. 96 files compared with the build, and the only difference is the script Cloudflare adds to pages. `/terms`, `/privacy` and `/dev` answer 404.
- **Not checked:** the live page in a browser (Google calls are billed), a real phone, a real account, the home-screen icon, Google's own map under the new sheet. The join had no independent review.
- **Before usage data and accounts' deletion are both on:** `delete_my_account` should also erase the person's usage data; `analytics_events.user_id` is only set to null.
- **Class:** developed and deployed. Not observed in the real world.

**Next:** put this on `main` (a push to the public repository, so the owner's yes), or the next merge there takes it off the site. Then the phone check.

### Op 78 · 2026-12-21 · Experience branch merged; the deploy stopped before upload

**Asked:** "Yes, deploy it": merge `feat/experience` and deploy it with the social features off.

- **Merged** into `feat/ontheway` (`e4a9f40`). Only this file clashed. Built in the main checkout with production's settings: the same Supabase address, Google key and switches as before, social and legal pages off, the developer pages taken out, no change of addresses. Opened locally with every outside request refused: no page errors.
- **Not uploaded.** `wrangler deployments list` named a version this file didn't know. Merging pull request 11 into `main` made Cloudflare build and publish `main`. So:
  - Journey Replay, the postcards and the iPhone status-bar strip have been off the live site since 21 Dec 03:53 UTC;
  - starts and finishes of walks aren't recorded: `main` replaced `walk_events` with usage data, which is off in that build and whose tables aren't in production's database;
  - uploading this build would take `main`'s changes off the site, and the next merge to `main` would take this build off again.
- **Production's database:** unchanged, 20 migrations (read-only check). None of the six waiting ones is applied.
- **Evidence (lead, mocked, on the merged code):** `npm test` as in Op 77; main browser suite 286/286; social suite 17 of 18: one test pressed Back twice before the first layer had closed. It passed 8 of 8 repeats, and now waits. Two Backs within milliseconds still close only one layer.

**Next:** the owner chooses: join `main` and this branch, test, then deploy; or deploy this branch as it is.

### Op 77 · 2026-12-21 · Brand identity and opening: City Thread (`feat/experience`, merged in Op 78, deployed in Op 79)

**Asked:** turn the approved logo, "Option 5, City Thread", into a production identity and build its opening from the 1.8 s prototype, without holding the app back; carry the same drawn line, lightly, into the replay, making a route and finishing a walk.

- **Files:** one path and one outlined word in `lib/brand.mjs`; `node scripts/brand.mjs` makes everything else from them. In `public/brand/`: logo, wide logo, symbol and wordmark, each for light, for dark, in black and in white. App icons: tab (SVG and ICO), iPhone, 192, 512, maskable and one-colour.
- **Path:** taken from the prototype as it is, silhouette, thickness and round ends unchanged. The word is outlined from Liberation Sans Bold (SIL Open Font License), so it looks the same on every phone.
- **One difference from the prototype:** on dark the line is the app's own light Lagoon `#6FC3D3`, not `#52B7C6`, so there is one Lagoon for dark and not two. The old mark and its teal dot are gone.
- **Opening** (`app/logo.jsx`): CSS in the page's first HTML, no library. The line takes 1.5 s, the name is in at 1.8 s. When the app is ready it lets taps through at once and fades in 200 ms, wherever the line had got to; the welcome screen's logo carries on from that point. With less motion (the phone's setting or ours) the logo is there whole from the first paint.
- **The same line elsewhere:** a walk you've just made draws once on the map; the finish card's drawing uses the same curve; at the end of a replay the line becomes the logo's; the postcard and the picture shared links show carry the new logo.
- **Evidence (lead, mocked):** `npm test` 379/379 and hook guards 7/7; browser suite 283 of 286, social suite 18/18. The 3 failures were real: the opening covered the strip an iPhone colors its status bar from. Fixed, and the theme and logo tests pass (15/15); the other tests weren't run again after that two-line style change. Production build passes. On that build over a simulated slow connection (1.6 Mbit/s, 150 ms), the logo shows at 0.7 s and the opening steps aside in the same frame the app is ready, 2.5 s, for a new visitor and a returning one. Frames looked at in light and dark, phone and desktop.
- **Not verified:** a new walk drawing itself on Google's own map (the tests use the app's map; the length sum has a unit test); how the icons look on a real iPhone and Android home screen; the opening on a real phone. Phones keep an old home-screen icon until the app is added again.
- **Privacy, database, cost, deployment:** nothing changed in any of them.

**Status:** developed. Not deployed, not observed in use, not proven valuable.

### Op 76 · 2026-12-21 · The independent review of checkpoints A, B and C, and its fixes (`feat/experience`, merged in Op 78, deployed in Op 79)

**Asked:** the brief's section 14: one independent reviewer inspects the finished work, the findings are fixed, the tests run again.

**The reviewer's scores before the fixes (0 to 4):** reliability 2, accessibility 3, visual 3, relevance 2, clarity and control 2, privacy and cost 2. Twelve findings and some minor ones. No second review has scored the result.

- **Your Boston claimed places nobody walked in.** It used the nearest label, so a walk could light up a neighborhood next door. It now uses hand-drawn outlines (`lib/area-shapes.mjs`); outside all of them it claims nothing.
- **Ways round the database's rules, closed in the four unapplied migrations, each with a test:** someone else's private picture file opened by naming it as your own; "can only suggest" lifted by leaving and coming back; a walk held back by moderation put up again; a block that didn't reach a conversation on a third person's walk; names, comments and coordinates of any size; a share that gave the time you finished as well as the day; a public walk's id opening it signed out.
- **Nothing you write is lost.** A half-written or unsent message, comment or change stays on the phone and goes out within the hour, or offers "Try again". Two people changing one walk no longer overwrite each other, and Back keeps your changes.
- **Cost:** Near me had gone from 4 Google calls to 14 ($0.048 to $0.168), so Op 73's "Google cost per journey unchanged" was wrong. Stop pictures there are drawings again and it's back to 4.
- **Accessibility:** focus stays in the page after blocking, unfriending or taking a walk down; the tab bar and the Feed's heading fit at 320px with text at 200%.
- **Wording:** a walk says who it's really shared with; what's kept in the browser, what a download holds and what guests can report are described as they are, in the app and in `docs/legal`.
- **Tests:** Op 75 said the rest of the browser suite ran on production's switches. It didn't: lobbies, photo sharing and events were off. They're on now, and that found a crash the fixes had just introduced (Me, for anyone with a shared walk), also fixed.
- **Left as it is:** a suggested place shows its neighborhood but no Google photo, because each photo is billed.
- **Evidence (lead, mocked):** `npm test` 355/355; browser suite 274 of 278, then the 4 that hit the crash passed after its fix; social suite 18/18; the database tests pass on PGlite.
- **Not verified:** as in Ops 73 to 75.
- **Waiting on the owner:** four migrations here (`20261220090000` to `090300`) and two on `feat/p0-sync` (`20261219190000`, `190100`). The reviewer found the live build works on the new schema, so the migrations can go before the app.

**Status:** developed. Not deployed, not observed in use, not proven valuable.

### Op 75 · 2026-12-20 · Experience checkpoint C: Friends and Community, people's pages, walk conversations, moderation, legal drafts (`feat/experience`, merged in Op 78, deployed in Op 79)

**Asked:** checkpoint C of the brief in Op 73: a Feed worth opening, authorized profiles for other people, a conversation on a walk planned together, with privacy and moderation enforced below the interface, and drafts of the legal texts.

- **Everything new is off by default, in two places.** `NEXT_PUBLIC_SOCIAL` (build) and, for Community, the `community` row in `private.app_switches` (database). Off, sharing with friends or by link works as it does today, on the redesigned Feed.
- **Feed:** Friends (person first) and Community (place first, by neighborhood, two columns on a wide screen). A card opens into its walk: the photo or drawn route, the person's words, the stops, Walk this, Replay, Save, "I'd walk this", comments. Back returns to the same card and scroll position. An empty side says so. Nothing is invented to fill it.
- **People's pages** are built only from `person_page` and `shared_walks`, so they hold what that person shared with you. Me has no public version.
- **Sharing:** Only me (the start), Friends, Friends and anyone with the link, Everyone. Words of up to 280 characters. Title, words and audience can be edited later.
- **Planning together:** a private conversation on each walk made with friends, the stops always in view. A suggested place is a card, dashed until someone who may change the walk adds it. The owner decides who can change the walk and who can suggest. Messages show sending, sent and failed; what failed for lack of signal goes out when it's back.
- **Safety:** reports for people, walks, comments and messages; hidden after three separate reporters until the owner looks (`private.moderation_queue`, `private.moderate`); daily and per-minute limits; blocking ends every way of seeing each other; account deletion in Settings.
- **Fixed on the way (R1.9):** "Delete my walk history" left logged walks, their photo files and shares on the server though it said the photos were removed. It now deletes them, files first. This is not behind a switch.
- **Legal:** drafts and a data audit in [`docs/legal`](docs/legal/README.md). Not on the site. Brackets mark what only the owner knows.
- **Migrations, written and tested in PGlite, not applied to production:** `20261220090000_social_base`, `090100_community`, `090200_walk_conversation`, `090300_reports_and_moderation`.
- **How it was tested:** `e2e/social.spec.mjs` runs separate accounts in separate browsers against the real migrations in an in-process Postgres (`e2e/social-db.mjs`), so what each person sees comes from the database's own rules. The rest of the browser suite runs on today's production switches. *Corrected in Op 76: three of them were off.*
- **Not verified:** real Auth, Storage, PostgREST and Realtime (PGlite models none of them; the app falls back to asking every 15 seconds, and only that path was tested); two people writing at the same instant on separate connections; a real phone; real photographs; anyone outside the team.
- **Before turning it on:** the owner's yes to the four migrations, someone named to read reports, the legal review, and a rehearsal with two real test accounts.

**Status:** developed. Not deployed, not observed in use, not proven valuable.

### Op 74 · 2026-12-20 · Experience checkpoint B: Your Boston, Me and Settings (`feat/experience`, merged in Op 78, deployed in Op 79)

**Asked:** checkpoint B of the brief in Op 73: a personal, growing journal of the city, Profile renamed to Me, and a dedicated Settings.

- **Your Boston:** a hand-drawn map of the city (harbor, Charles, parks, bridges, main streets, from real coordinates checked against map tiles). A neighborhood's picture appears once you've reached a stop there. Routes walked are drawn between them. Each neighborhood opens its own page: when you first walked it, your walks there, your photographs, a few more to try. Looked at with 0, 1, 3, 6, 12 and 50 walks.
- **Me:** name and picture, the map, neighborhoods, photographs as a scrapbook page, journeys with a drawn route and their replay, what's saved or planned, lists, badges, months. Route pictures here, on walk pages and in the Feed are now drawn. Before, each card loaded its own real Google map, which is billed.
- **Settings** (nav is now Map, Feed, Me, Settings): password, sign out here or everywhere else, color, less motion, what's private, location facts, what ontheway has learned, buzz at turns, blocked people with a way to unblock, download, delete history, how a walk works, credits. Contact appears only with `NEXT_PUBLIC_SUPPORT_EMAIL`, legal pages only with `NEXT_PUBLIC_LEGAL=on`.
- **Less code to ship:** the old Profile cover and its two libraries (`lenis`, `vanta`) are gone.
- **Evidence (lead, mocked):** `npm test` 338/338, hook guards 7/7, `npm run e2e` 278/278 with 7 new tests (`e2e/me.spec.mjs`: only walked neighborhoods appear, a skipped stop doesn't count, one Back per layer, less motion survives a reload, axe in light and dark, 320px).
- **Not verified:** changing a password and signing out other devices against a real account; the look of real photographs; a real phone.
- **Database, deployment:** nothing changed. The blocked list shows names only once checkpoint C's migration is applied; until then it shows when each person was blocked, and unblocking works.

**Status:** developed. Not deployed, not observed in use, not proven valuable.

### Op 73 · 2026-12-20 · Experience checkpoint A: craft and reliability (`feat/experience`, merged in Op 78, deployed in Op 79)

**Asked:** the brief "From an application to an experience", implemented in three checkpoints (A craft and reliability, B personal identity, C social). One lead, one independent reviewer at the end. This is A.

- **Two visual defects, fixed at the cause:**
  - *Start here pictures with black areas.* The card's picture was only a Google photo over a dark ground, so a photo that was slow, refused or over the page's 12-photo ceiling left the dark ground showing. Each card now has an original drawing under the photo (`app/boston-art.jsx`, 28 scenes, chosen by neighborhood or kind of place). The ceiling, author credit and memory-only photo addresses are unchanged.
  - *Dark notches behind the Find a walk sheet's corners.* The map stopped at the sheet's top edge, so the page's ground showed through the rounded corners. The map now runs 22px under the sheet at every resting place, and Google's logo and credits are lifted clear of it.
- **Motion:** list rows slide when a stop is added, moved, removed or undone, and neighbours make room during a drag; a walk's title travels from its card; Back returns to the same scroll position and card; the opened marker keeps a halo; photos open from and return to their thumbnail. Reduced motion keeps the state changes without movement. No new dependency.
- **Finishing a walk:** saved first, in the same tap, before anything moves; the shared-route count runs afterwards in the background. The finish card opens with the walk drawing itself and "Replay your journey"; the replay never plays by itself.
- **Found and fixed on the way:** after finding a place by search, Start here left the search on, so its suggestions stayed hidden and nothing seemed to happen. Choosing a start now ends the search.
- **Evidence (lead, mocked):** `npm test` 334/334, hook guards 7/7, `npm run e2e` 271/271 with 7 new tests (`e2e/craft.spec.mjs`). Google cost per journey unchanged (discover $0.288, open a walk $0.024, start to finish $0.094). *Corrected in Op 76: not for Near me.* Frames of each movement were captured and looked at, light and dark.
- **Not verified:** a real phone's frame rate and swipe feel; Google's own logo and credits over the tucked map (the tests use the mock map).
- **Privacy, database, deployment:** nothing changed in any of them.

**Status:** developed. Not deployed, not observed in use, not proven valuable.

### Op 72 · 2026-12-21 · The fourth analytics pass checked, and Journey Replay merged into the analytics branch

**The engineer** fixed all 11 items of the brief: `626edd0..7c736f4` on `feat/p0-sync`, 12 commits. Each product fix has a test that failed before it.
- **V-1:** `suggestions_shown` carries `via` (`view` or `tap`, whichever came first). The acceptance metric's own comment says it reads high where the layout hides the picks, and how to leave those app opens out.
- **V-2:** `walk_opened.source` takes only its nine values, in m2 and on the device.
- **Found while checking V-2:** a walk planned on its own page and then opened from Next up recorded no open at all. It now records `today`.
- **V-3:** the key behind suggested walks' ids is stored only where usage data may be, and only after the first-launch line was seen. Otherwise it lives in memory for the page's life.
- **V-4 and N8:** a bar cuts the screen only where it lies over the card, so the desktop panel counts.
- **C1:** any walk card counts as browsing, but one card has to hold the second itself.
- **V-5:** the sibling of the flaky sync test, "Not for me" counting the picks, and a place card covering the list.
- **N5:** the delete confirm goes by the same source as the delete. **N6:** an edit brought back can be saved at once. **N7:** the Log page's place fields are plain labelled fields.
- **Not in it:** S-1 and S-4, which still wait for the user.

**The lead checked it:**
- Read every product change and every edit to QA's tests. No expectation was loosened. The scan for keys and personal data is clean.
- On `7c736f4`: `npm test` 694/694 and 7/7, `npm run e2e` 447/447 on the first run.

**Journey Replay went live while this ran.** Another session merged it into `feat/ontheway` (`747f9bf`) and deployed it with the user's yes (Op 71, Journey Replay). What that changes here:
- **The analytics branch didn't have it,** so a release from that branch would have taken Journey Replay off the live site. The lead merged `feat/ontheway` into `feat/p0-sync` (`01dc341`).
  - Five conflicts in three files, both sides kept each time.
  - The usage styles now use the new motion tokens, with the same values.
  - On the merge: `npm test` 712/712 and 7/7, `npm run e2e` 462/462, also on the first run, build passes.
  - The lead opened that build with usage data on, at 390×844 light, 390×664 dark and 1280×800. The first-launch line sits right under the status-bar strip, Profile's row reads right, and no page errors came up. Map tiles were refused, and nothing else outside this machine was asked.
- **N5, N6 and N7 are in the code that is live now,** checked at `747f9bf`.
- **Published without being asked:** the lead's pushes of `feat/ontheway` from 21:15 on 20 Dec (Boston time) took the five Journey Replay commits to the public repository. The other session had left them unpushed, and the lead had scanned only its own commits.
  - Scanned since: no keys, email addresses or home paths. The nine screenshots show mock data.
  - From now on the lead lists the commits a push would send before pushing.
- **"Nothing new is deployed"** in the lead's last message was wrong for the same reason.

**Open, for the next pass or later:**
- Replays aren't counted: `memory_viewed` records a past walk being opened, not its replay. Recommended: count them there, once per replay.
- P3: a signed-in person's tap in about the first half second after loading is lost, because the page starts again once the session is read.
- Under heavy load some browser tests still race: 22 of 1,445 failed with 8 workers and 5 repeats, at a similar rate on the old code (engineer).

- **Usage:** 75% weekly. The lead checks with the user before 80%.
- **Class:** developed. The fourth pass and the merge are checked by the lead, not yet by QA or the reviewer. Not deployed.

**Next:** the user's answer on S-1 and S-4. S-1 changes the same rules and the same metric, so QA and the reviewer check everything since `e7b2638` once, after it, instead of twice. Then select-only checks and a fresh production dry run of m2, the user's yes, and an internal analytics-on deploy.

### Op 71 · 2026-12-21 · Deployed: Journey Replay, friends' replays and postcards

**Asked:** "merge it and deploy".
- **Merged** `feat/journey-replay` into `feat/ontheway` (`747f9bf`). The only conflict was this file: the branch's Op 65 and 66 became Op 69 and 70 here. Since the live build (`ca3b7c6`) the branch's only other changes were docs, so nothing else shipped.
- **Checked before upload, in the main checkout** (with `.env.local`): `npm test` 330/330 plus hook guards 7/7; `next build --webpack` passed. The dev pages were set aside as before.
  - 74 files: the live 71 plus 3 chunks, the 18 KB replay chunk among them.
  - The same Supabase address, Google key and flags are baked in as live.
  - `wrangler triggers deploy --dry-run --show-diff`: no address changes.
- **Live:** Cloudflare version `013251e6-226a-4f0d-ad7f-ccf0c2a87ac9`, 25 files uploaded. Every file fetched back from ontheway.one matches the build (HTML with Cloudflare's script cut out). **Undo:** `wrangler rollback 08ac63e6-00e2-4099-9c87-3d5d292ba4ed`, the version from Op 63.
- **Not done:** no push (the repo is public); no database, Auth or Google change.
  - `completion.walked` rides in the existing profile row, so it needs no schema change.
  - The live page wasn't opened, to avoid billed Google calls, and no phone or signed-in check was made.
  - Op 70's "Not verified, needs you" list still stands.

**Status:** deployed. Not observed in use, not proven valuable.

### Op 70 · 2026-12-21 · Journey Replay finalization: honest history, friends' replays, postcards (`feat/journey-replay`, merged and deployed in Op 71)

**Asked:** the user's finalization brief: historical accuracy, an audit of the motion brief against the code, the social journey end to end, a postcard preview with optional date, recordings of realistic scenarios, one targeted independent review, validation (performance, interruption, offline, reduced motion, accessibility, browsers, the production retry), regression tests and these docs. One lead, one reviewer; no new research; no deploy.

**Built** (commits `93b8d9d` and the review-fix commit after it, on top of the checkpoint `4df0a69`):
- **Honest history.** A replay says what kind each thing is:
  - Stops reached ("4 stops"), or planned ("4 stops planned", drawn as rings, "Stop 2 · on the plan"). Planned covers an older finish that kept only a count and a walk with friends that was marked walked; the notes give the right reason for each.
  - A walk logged by hand counts as reached, without the log's filler notes.
  - Distance is "planned route" (a logged walk: "route"; a stops-only line: "about … stop to stop").
  - Each photo says "Taken here" or "Somewhere on the way to …".
  - The rest is in "How this replay was drawn" under the end's buttons.
  - Profile and past-walk cards now show the stops reached and "Est. time" (it was "Walking", a plan estimate shown as if measured).
  - Your Boston counts only the neighborhoods of stops reached.
- **The social journey.** "Replay the walk" on a friend's Feed card replays the share alone (`storyFromShare`): its stops in order, the day it was shared and its one photo, if any. No Supabase or Google call, nothing of the viewer's mixed in, no postcard; it ends on Watch again and Walk this. A share now carries only the stops reached (before, a skipped stop went out to friends as part of the walk).
- **Postcards.** "Make a postcard" opens a preview, with "Show the date" off by default (the date only, never the part of the day), then Share or Save image, or Back. Two compositions: photos in a row under the whole walk, or the walk large with its first and last stops named. The city's other walks show faintly behind.
- **The ending:**
  - The camera eases the walk into the space above the end panel, and re-measures it on rotation and when the notes open.
  - The pins fade into the roll, and the title moves into the panel instead of blinking.
  - A tap on the walk, or Space or an arrow key on a control, no longer restarts the replay.
- **Motion elsewhere.** Audit against the original brief:
  - Discovery: shimmer loaders, photo arrivals and the place card's in/out already existed. Lists stay still on purpose (they are seen many times a day).
  - Saving: heart pop. Active walking: nav banner, arrival toast and photo. Completion: finish rise, roll develop. Photography: snap-in. Microinteractions: press scale.
  - All of these were already done and are only tokenised here.
  - New in this op: the Feed's shared walks arrive with a short capped stagger.
  - The reviewer's view stands: outside the replay and the Feed this branch adds tokens, not new motion.
- **Small fixes:**
  - A failed fetch of the city lines is no longer remembered for the session.
  - The replay clips rather than scrolls.
  - Captions wrap at 320 px with 200% text, and map names leave the caption band and the top controls.
  - The postcard covers the map.

**Recordings (lead, mocked, Chromium):**
- Five scenarios were filmed with a frame at every beat: photo-rich at sunset, no photos, an older finish, a logged walk, and reduced motion.
- What they showed and what was done:
  - The ending lost the walk behind the panel: fixed.
  - Three lines of notes outweighed the ending: folded into one disclosure.
  - Prints covered the walk on the ending and on the postcard: fixed.
  - The opening, the stop cards, photo development and the photo-free postcard held up.
- Not filmed: a walk of more than 8 stops (unit-tested pacing only) and a signed-in Share from the replay.

**Independent review** (`routable-critical-reviewer`, read-only, mock Google, 17 Playwright scenarios, range `d9b072c..93b8d9d`):
- 2 blockers:
  - Your Boston counted the neighborhood of a skipped stop.
  - A walk logged by hand showed as "planned" and gave a false reason.
- 9 should-fix: card stats contradicting the replay; a tap at the end restarting it; Space on the notes or the date box restarting it; the end not re-framed on rotation; prints over the walk at the end; the title blinking; captions overflowing at 320 px; the photo postcard hiding the walk; "route" read as walked.
- 8 nits.
- Fixed: both blockers, all 9 should-fix (S9 by wording: "planned route", with the note in the disclosure), and nits N1, N2, N3, N5, N6 and the docs drift (N8), each blocker and input fault with a test.
- Left open:
  - N4: system Back with the postcard open closes the whole replay.
  - N7: a stop label can touch the line on the photo-free postcard.
  - Landscape: no room above the panel, so the walk stays behind it.
  - The Feed card's extra "Replay the walk" row (opinion O2).
- What held up:
  - Privacy: a friend's replay made no Supabase calls.
  - Performance: 16–18 ms frames at 6× CPU slowdown; tap to paint 72 ms.
  - Control: 40 rapid key presses clean; focus return and Escape layering correct.
  - Accessibility: axe clean at 320×568 with 200% text across the opening, a stop, a photo, the end, the notes and the postcard.
  - Cost: zero Google requests.
- Scores before the fixes: reliability 2, accessibility 2, visual 2, relevance 2, emotional 2, privacy/cost/performance 3. Not re-scored.

**Tests and checks (lead, mocked, 20 Dec):**
- `npm test` 330/330 plus hook guards 7/7. New: legacy, logged and marked stops; shared stories; reached-only shares; Your Boston and skipped stops.
- `e2e/replay.spec.mjs` 8/8. New:
  - A walk finished signed in, with a stop skipped, is shared with friends: the stored share has only the projection's fields and the stops reached. A second phone as the friend opens it from the Feed and replays it, and their phone fetches none of the owner's photos, history or other walks.
  - At the ending, a tap and Space on the notes or date box never restart the replay; Escape leaves the postcard first.
- Full `npm run e2e` 264/264 after the review fixes, and `next build --webpack` passes.
- **Failed-load retry in production:** the static export of `next build --webpack`, served locally. The replay chunk was blocked, the message showed and the page stayed; then, back online, the next tap requested the chunk again and the replay opened. The bug this checked for does not occur in production.
- Replay chunk in production: 18 KB, 7 KB gzipped, loaded only when a Replay button mounts.

**Privacy:**
- `completion.walked` adds the stops reached (name, point, placeId) to each finish, in the owner-only profile row. The existing RLS is assumed and was not re-tested.
- Shares send fewer stops than before, never more.
- The postcard is made on the phone. It carries the date only if asked, never the time of day.

**Not verified, needs you:**
- On a physical iPhone and Android phone: smoothness, Safari's view transition and `<dialog>`, the postcard's share sheet with a file, Android Back, landscape.
- Signed in, against the real Supabase: Share from a replay, a friend's Feed card and its replay between two real accounts, logged-walk photos, `walked` syncing between devices.
- VoiceOver and TalkBack: the live caption and the slider's value.
- WebKit and Firefox: only Chromium is installed here, and downloading the others needs your yes.

**Decisions for you** (each set to the recommended default for now):
1. Do stops logged by hand count as reached? Set to yes.
2. Distance wording: "2.2 mi planned route" with "not a GPS track" in the disclosure. The alternative is to show that note without opening anything.
3. On the photo postcard, the walk leads and the photos sit under it.
4. Is "Stop 2" (no "of 4") right? It follows the "no x of y" rule.
5. Motion outside the replay: tokens and the Feed only on this branch. Should a separate motion pass follow?

**Status:** developed, merged into `feat/ontheway` and deployed (Op 71). Not pushed, not observed in use.

### Op 69 · 2026-12-20 · Motion tokens and Journey Replay (`feat/journey-replay`, committed as `4df0a69`, not deployed)

**What:** the motion design brief. Developed in the worktree `../Routable-replay` on `feat/journey-replay`, cut from `feat/ontheway` at `d9b072c`. Nothing is committed, pushed or deployed; no database, Auth or Google change.

- **Motion system.** Duration tokens on `:root` (`--dur-instant`/`--dur-exit` 150, `--dur-quick` 160, `--dur-base` 200, `--dur-moderate` 280, `--dur-large` 340, `--stagger` 50) and `--ease-in-out`, with `app/motion.js` as the JavaScript copy (`DUR`, `EASE`, `reducedMotion()`, `viewTransition()`). 96 exact-value swaps in `app/styles.css` (no value changed; the reviewer re-checked by script) and the sheet's Web Animations in `app/page.jsx`. A design-rules test fails if CSS and JS drift.
- **Journey Replay** (`lib/replay.mjs`, `app/journey-replay.jsx`, `app/replay-button.jsx`): a finished walk retold in five parts (opening, departure, exploration, discovery, reflection) and kept (Watch again, Share with friends through the existing share sheet, Save as a postcard). Reached from the finish card, a past walk, a walked plan and Profile's activity cards. Every frame is a pure function of time, so pause, scrub, chapters, replay and reduced motion share one path. Drawn from the app's own lines: no tiles, no Google calls. DESIGN.md › Motion › Journey Replay has the rules.
- **Honesty:** the line is the planned route and says so ("not a GPS track"; "drawn stop to stop" for friends' walks). No duration, pace or steps. New finishes keep the stops they visited (`completion.walked`, a new field in the profile JSON, merged by id like the rest). Photos now carry the walk session's id, so a finish gets exactly its own. A logged walk or a friends' walk shows the day, not an invented time of day.

**Independent review** (`routable-critical-reviewer`, read-only, mock Google). Found 2 blockers and 11 more:
- Blockers: Watch again stopped dead (a null scrubber ref at the end), and a failed chunk load replaced the page with an error.
- Honesty: skipped stops were named and counted; logged and friends' walks got an invented time of day; photos were dropped after a resume, or borrowed from an attempt ended earlier.
- Navigation and access: Escape closed Profile too; the end panel covered Close at 200% text and in landscape; focus fell to the page; reduced motion still moved two captions.
- Visual: print frames were sized from the viewport; map names sat between the ending's words; the first open missed its view transition; postcard taps could repeat.

All of these are fixed, each blocker and honesty fault with a regression test. The two left open: whether the postcard should carry the day (your call), and screen-reader verbosity (untested, see below).

**Tests (lead, mocked, 20 Dec):** `npm test` 326/326 plus hook guards 7/7, including 12 replay tests. `e2e/replay.spec.mjs` 6/6: Watch again plays; pause holds; End, Back and Escape; rapid open and close; reduced motion holds a still frame and passes axe in light; a skipped stop is never named; a failed chunk leaves the page and says so. Full `npm run e2e` 262/262 (the first full run after the fixes failed 22: the Replay button's spoken name contained the walk's title, so anything finding the walk by its title found two buttons; the title is now the button's description) and `next build --webpack` pass. Checked by eye at 390×664, 320×568, 320×568 at 200% text, 844×390 and 1024×768. No Google request in a full walk plus replay (reviewer).

**Performance:** the replay is a ≈13 KB lazy chunk fetched when a Replay button mounts. One rAF loop while playing and visible; React renders once per beat. Median frame 16 ms at 6× CPU slowdown in headless Chromium (reviewer). Not measured on a phone.

**Not verified:**
- Physical iPhone and Android: frame cost, Safari's view transition, the postcard share sheet, Android Back.
- Screen readers: the live caption and the slider's value may both speak each beat.
- Signed-in Share from the replay, and logged-walk photos from Supabase (blocked offline).
- Retrying after a failed load: Turbopack dev remembers the failed chunk; webpack production should retry it, but that is untested.
- Old finishes: they recorded only a stop count. One that skipped a stop still shows all the walk's stops, as Profile already does.

**Status:** developed and committed on `feat/journey-replay` (`4df0a69`, the checkpoint the user asked for), not pushed, not deployed, not observed in use. Superseded in parts by Op 70.

### Op 71 · 2026-12-21 · QA's third pass: ready for an internal analytics-on deploy once m2 is applied

**The quality engineer** re-tested `ea07172..bd9f2be`, mocked throughout and without reading the reviewer's report.
- **Committed:** `09cf6ef` and `e7b2638` on `feat/p0-sync`, pushed after the lead's scan. They hold the report `docs/reviews/2026-12-21-qa-analytics-round3.md`, a new spec `qa-analytics-round3` (28 tests) and small edits to two of QA's own specs. No product code.
- **Verdict:**
  - Internal, analytics on: ready once the user approves m2.
  - Closed beta: not yet. It needs an iPhone pass, N5 fixed, the open decisions, and about a week of internal data.
  - Public: no.
- **Earlier findings:** all fixed, apart from W-1's desktop part (N8, the review's V-4). The sync flake is gone: `npm test` was clean 6 of 6 times, and the sync suite 30 of 30 on the real clock and 12 of 12 on a coarse one.
- **New findings:**
  - **N5 (medium, live today):** signed in, before the account's history has loaded, the delete confirm says "from this browser", but the delete also removes the account's copy, for good. The lead checked the live build (`ca3b7c6`): the delete goes by `signedIn`, the confirm's words by `historySynced`.
  - **N6 (low-medium, in the live code too):** a Modify edit brought back from "Edits discarded" can't be saved until something else changes.
  - **N7 (low-medium, in the live code too):** the Log page's place fields put `aria-expanded` on a plain text box.
  - **C1:** someone who scrolls past the first walk card within a second and reads the cards below isn't counted as browsing.
  - **Test helper:** `seeWalks` can't lift the sheet from rest at 390×844, because the snap takes the steps back.
- **Results:** `npm test` 689/689 and 7/7; e2e 437/437 as expected, 4 of them pins for N5–N8; build passes. Events per journey are unchanged, and first-load JS grew 0.4 KB gzip.
- **Outside requests:** three of QA's scratch probes loaded real OpenStreetMap tiles. No personal data was in them and nothing was billed.
- **The lead's calls:**
  - C1: the walk list counts as browsed once a third of any of its cards has been on screen for a second. Suggestion lists keep the first-card rule.
  - N5: the confirm uses the same source as the delete. N6 and N7: fix.
  - N5–N7 ship with the next release, not as a hotfix: N5 needs someone to confirm a delete in the moment before their history loads.
  - The spec stops carrying test counts and line numbers, which have gone stale in every round.
- **The engineer's fourth pass started** on V-1 to V-5, N5 to N8, C1 and `seeWalks`. **Not in it:** S-1 and S-4, until the user confirms them. m2 isn't applied before S-1 is settled.
- **Usage:** 70% weekly at the start. The lead checks with the user before 80%.
- **Class:** developed; reviewed and QA'd three times. Not deployed.

**Next:** a check of that pass on what changed. Then select-only checks and a fresh production dry run of m2 (its rules change in this pass), the user's yes, and an internal analytics-on deploy.

### Op 70 · 2026-12-21 · The third review: no blocker and no must-fix

**The critical reviewer** reviewed `ea07172..bd9f2be` independently and read-only, on its own mocked server. No script that listed refused hosts had any.
- **Filed:** `docs/reviews/2026-12-20-analytics-round3-review.md` on `feat/p0-sync` (`b671315`, pushed), verbatim except that the home folder is written as `~`.
- **Verdicts:**
  - **(a) m2 is fit to apply** once `walk_opened.source` has its list of values (V-2) and a check shows production has no part of m2 yet.
  - **(b) The branch is fit for an internal analytics-on deploy** once m2 is applied. V-3 should go in first, and must before anyone outside the team uses it.
- **Earlier findings:** all fixed, apart from the desktop part of W-1 (now V-4) and three stale numbers from W-6 (V-5).
- **New findings:**
  - **V-1 (should fix):** whether picks count as shown depends on the layout. On small phones, and on every phone when there's a plan, they rest less than a third visible. People who only look add nothing to the denominator, while people who tap add the full count, so acceptance reads highest where the layout hides the picks.
  - **V-2 (before m2):** `walk_opened.source` has no list of allowed values, though the acceptance view reads it.
  - **V-3 (should fix, privacy):** with usage data off, or in Europe, opening a suggested walk still writes the random key to the browser. Nothing is sent, but the screens spec promises that nothing is kept.
  - **V-4 and V-5 (can wait):** the desktop tab cut, a sibling of the flaky sync test, stale spec numbers, and two small gaps in the shown rule.
- **The lead checked** V-2 and V-3 in the code. Both lists only cap `rank`, and `trackWalk` works out the id, which writes the key, before `track` checks the switch.
- **The lead's calls for the next pass:**
  - V-1: add `via` (`view` or `tap`) to `suggestions_shown`, in m2 and on the device, and write the layout bias into the metric's definition. The shown rule stays, so both readings are available.
  - V-2: list the values in both places.
  - V-3: make the key only when an event will be recorded, and extend the AC-14 test to check that no new `rt2:` key is written.
  - V-4 and V-5: fix.
- **S-1 and S-4:** the user answered "Yes, go with them", then stopped that turn before anything was done. Nothing was started, and the lead asked again. If S-1 goes ahead, its new value goes into V-2's list before m2 is applied.
- **Class:** developed and reviewed three times. Not deployed.

**Next:** QA's third report on the same range. Then one engineer pass on V-1 to V-5, QA's findings, and S-1 and S-4 if the user confirms them.

### Op 69 · 2026-12-21 · The engineer's third pass: all 13 findings fixed

**The engineer** fixed every finding from the second review and QA's second report: `62863b0..bd9f2be` on `feat/p0-sync`, 13 commits, pushed after the lead's scan. Each fix has a test that failed before it.
- **M-1:** "Start with 2 stops" opens and starts as `made`, and no suggestion open is recorded.
- **S-2:** `walks_browsed` watches the walk cards, not the whole section.
- **S-3:** the Log a past walk page makes the map and the list inert, like Profile and the Feed.
- **W-1:** the on-screen rule moved to `lib/on-screen.mjs`. The last observer entry wins, a page closing starts a fresh second, and the tab bar is re-measured on resize.
- **W-2:** a surface counts as shown once a third of its first card has been on screen for a second; a tap counts at once. *The lead changed it from half:* at 390×664 the Pick a place and Near me cards rest 38–47% visible, which is clearly seen, and a third still leaves out the review's slivers.
- **W-3, W-4, W-5 with N3, W-6, W-8 with N2, N4:** as briefed. The off build no longer mentions usage data, and a restored Walk this draft keeps `feed`.
- **W-7:** suggested walks' ids are hashed with a per-install secret (`rt2:analytics:secret`). It's never sent and is replaced when usage data is erased.
- **N1:** the sync tests leave 30 ms between the write and the reset; `>=` stays in the product. Before: 3 of 20 runs failed. After: 0 of 20, and 0 of 12 on a coarse clock.
- **QA's tests, edited with the lead's yes:**
  - Six tests scroll the walk cards into view before expecting `walks_browsed`: M2-4 at three sizes, M2-5, M2-6 and J1.
  - O9 now expects `feed`, and N2's known-defect pin is removed.
  - No expectation was dropped.
- **What changes in the numbers:** on phones, `walks_browsed` now needs a scroll, because the first card rests 1.5 to 3 card heights below the tabs. At 390×844, Right now under a Next up is 27% visible, so it counts only after a scroll.
- **Results:**
  - The engineer: `npm test` 689/689 three runs in a row, hooks 7/7, e2e 409/409, build passes.
  - The lead: the tree is clean, the scan found nothing, M-1, S-3 and W-7 are in the code, and `npm test` gives 689/689 and 7/7.
- **Known limit:** a card taller than three times the space above the tabs could never count (a `shortcut:` note in `lib/on-screen.mjs`). Today's cards are 118–250 px and the space is at least 480 px.
- **Lead's call:** the spec's "decision 1/3/5, 20 Dec" become "decision 28.1/28.3/28.5" in the next pass.
- **Not built:** S-1 and S-4, which wait for the user.
- **Class:** developed. Not deployed.

**Next:** the critical reviewer and QA re-check `ea07172..bd9f2be` in parallel.

### Op 68 · 2026-12-21 · QA's second pass: ready for an internal analytics-on deploy once m2 is applied

**The quality engineer** re-tested the fixes (`13dfba2..3719864`), mocked throughout.
- **Committed:** `ea07172` on `feat/p0-sync`: the report `docs/reviews/2026-12-20-qa-analytics-fixes.md`, and new tests in `qa-analytics-fixes` (28), `qa-analytics-views` (2) and `qa-analytics-off` (F2). The lead scanned the commit and pushed it.
- **Verdict:**
  - Internal deploy with analytics on: ready once m2 is applied, with a select-only check afterwards that `log_events` accepts this client's events, and an iPhone pass in the first week.
  - Closed beta and public: not yet.
- **Confirmed fixed with QA's own tests:** D1–D5, and the review's M1, M2, S1, S2 and S3.
  - Acceptance on PGlite counts exactly 4 accepted over 14 shown on QA's rows.
  - Nothing is recorded during a walk link's flash, under Profile or in a hidden tab.
  - Decisions 1–5 hold, and an old-format `history_deleted` with counts is refused.
- **Acceptance criteria:** AC-1, AC-10, AC-22 and AC-39 went from partial to verified.
- **No regressions:** Welcome's focus, and the sheet's first-load rest and snapping.
- **Data per journey fell.** For example, a walk link with two reloads went from 11 events to 5, because the list's flash no longer counts. First-load JS grew 0.8 KB (+0.2%).
- **Results:**
  - e2e: 402/402 as expected.
  - Build passes.
  - 4 of 4 production-build checks pass.
  - `npm test`: 682/682 in 3 of 5 runs. The other 2 failed T5c and §8.2.
- **The sync flake (N1), cause found:** a write and the reset in the same millisecond, not the day boundary. `applyReset` keeps an item when `t >= T`. With a 25 ms coarse clock it failed 10 of 12 runs. Fix the test (a few ms between the write and the delete, P7-1 too), not the product: a tie that keeps the item never loses a memory.
- **New findings:**
  - **N2:** the same aria fault as the review's W-8.
  - **N3:** on the off build, a failed erase still mentions usage data.
  - **N4:** a Walk this edit that's cancelled and then brought back saves as `made`.
- **Decided by the lead:**
  - N3: no usage-data sentence on the off build, following decision 28.1.
  - N4: a restored Walk this draft keeps `feed`. It is the same edit brought back, not another way into the editor.
  - N1 and N2: fix them.
- **The next engineer pass** (started at 01:31 UTC, after the five-hour usage window reset; weekly usage 65%):
  - M-1: "Start with 2 stops" starts as `made`, with no suggestion open recorded, plus an F13 row.
  - S-2: `walks_browsed` observes the walk cards.
  - S-3: the Log page covers the list (`overlay`, inert), and the spec says "under any page".
  - W-1: the last observer entry wins, a fresh second after a covering page closes, and the tab bar is re-measured on resize.
  - W-2: shown means at least half of a surface's first card has been in view for a second.
  - W-3: `made` (and any new origin) goes into `lib/walk-session.mjs`.
  - W-4: one scope source for the delete funnel.
  - W-5 with N3: the off build's Usage row and failed-erase line drop the usage-data sentence, and AC-36 is updated.
  - W-6: spec housekeeping.
  - W-7: a per-install secret in the hash of suggested walks' ids. It's never sent and is replaced when usage data is deleted.
  - W-8/N2: `aria-controls` only when the panel exists.
  - N4: a restored Walk this draft keeps `feed`.
  - N1: the test-timing fix.
  - Waiting on the user (asked 20 Dec): S-1, where the recommendation is `feed_pick` for the Feed's curated picks, counted as recommendations (with `suggestions_shown {surface: feed}`) and not social, with m2's list and the view updated; and S-4, where the recommendation is that a reload within 30 minutes continues the app open (the session kept in sessionStorage).
- **Ports:** another checkout, `Routable-replay` (`feat/journey-replay`, not started by this session), holds :3299, and earlier held :3297 and :3298. Agents check that a port is free before using it.
- **Class:** developed; reviewed twice and QA'd twice. Not deployed.

**Then:** a check of that pass (QA, plus a focused review). Then the production dry run of m2, with select-only checks that none of it exists yet. Then the user's yes on m2, the tester lists and an internal analytics-on deploy.

### Op 67 · 2026-12-20 · The second review: m2 fit to apply; one fix before analytics goes on

**The critical reviewer** reviewed the fixes (`13dfba2..3719864`) independently and read-only. It used its own mocked server, and its list of refused hosts stayed empty, so nothing left the machine.
- **Filed verbatim:** `docs/reviews/2026-12-20-analytics-fixes-review.md` on `feat/p0-sync` (`c77c8f8`, pushed).
- **Verdicts:**
  - **(a) The edited m2 is fit to apply to production as it stands.** The exception: if the Feed's curated picks get an origin of their own, that value goes in first. Before applying, check with select-only queries that no part of m2 exists there yet.
  - **(b) The branch is fit for an internal analytics-on deploy once m2 is applied, after M-1 is fixed.**
- **Fixed and confirmed:** M1/D1, the on-screen rule, S1/D5, S2 (PGRST202 and the off build), S3/D4 through reload and Back/Forward (the origin never leaves `history.state`), C2, D2/C10, D3 and the Welcome focus. No regression in the sheet's snapping. C7's guard test probably passes without the fix: the behaviour was already there.
- **New findings:**
  - **M-1 (must fix):** "Start with 2 stops" counts as an accepted recommendation, though the person chose both stops and turned the suggestions down.
  - **S-1:** the Feed's curated "Walks we picked" count as a social cue, merging H4's two arms.
  - **S-2:** `walks_browsed` is recorded with no walk card on screen.
  - **S-3:** the Log a past walk page doesn't cover the list, for the on-screen rule or the keyboard.
  - **S-4:** a reload between opening and starting splits the session, so acceptance loses the pair.
  - **Can wait:** W-1 to W-8: `useOnScreen` edge cases, slivers counting as shown, `made` missing from the saved-walk origins, the delete funnel's two scope sources, off-build copy, spec housekeeping, a privacy gap (W-7) and an aria fault on Profile.
- **The lead checked** M-1, S-1, S-3 and W-7 in the code:
  - "Start with 2 stops" opens through `openSuggestion` as `suggestion`.
  - The curated picks open as `feed`.
  - `overlay` lacks `showLog`.
  - Suggested walks' ids hash their stops' place ids in order, and `north_star_30d_different_route` compares ids across walks.
- **The lead's calls:**
  - M-1: the walk starts as `made`, with no suggestion open recorded.
  - S-2: observe the walk cards.
  - S-3: the Log page counts as a covering page.
  - W-1, W-3, W-4, W-5, W-6 and W-8: small fixes.
  - W-2: "shown" means at least half of a surface's first card has been in view for a second.
  - **W-7:** a suggested walk's id is hashed with a secret kept on the phone. The secret is never sent and is replaced when usage data is deleted. So no one can work out the start place, the person's location, from it, and the same walk on the same phone still matches, as the different-route north star needs. *Losing argument:* leaving the start stop out of the hash (the reviewer's suggestion) doesn't work, because the suggested stops follow from the start.
- **For the user:**
  - S-1. Recommended: curated picks get their own origin, `feed_pick`, count as the app's recommendations, and are not a social cue. A friend's walk from the Feed stays `feed`.
  - S-4. Recommended: a reload within 30 minutes continues the same app open.
- **Housekeeping:** the macOS home path that appears in this review was already in 14 files of the public repository (the team's skills, `PROGRESS.md`, earlier reviews), so the push revealed nothing new.
- **Class:** developed and reviewed twice. Not deployed.

**Next:** when QA's second report arrives, one engineer pass on these findings, QA's and the user's answers. Then a check of that pass, the production dry run of m2, and the user's yes on m2 and an internal analytics-on deploy.

### Op 66 · 2026-12-20 · The engineer fixes both reports' findings

**The engineer** fixed all ten items on `feat/p0-sync` in `Routable-sync`: 12 commits, `9abafb6..3719864`. The lead scanned them and pushed them; and m2 is still unapplied: it was edited in place under the same filename.
- **Its results (not yet checked independently):**
  - `npm test` 682/682 and hook guards 7/7.
  - `npm run e2e` 368/368.
  - QA's three analytics files with `QA_SHOW_DEFECTS=1`: 34/34.
  - The build passes.
  - Each fix has a test that failed first, except C7.
- **What changed:**
  - **D3:** `api_usage` takes its baseline before any wait.
  - **S2:** a missing erase function (`PGRST202`) counts as nothing to erase, and the confirm mentions usage data only on an analytics-on build.
  - **C2:** `history_deleted` carries only its scope.
  - **Origins (M1, S3, D4):**
    - `walk_started.prompt` follows from the origin (`today` gives `next_up`, `from_here` gives `finish_suggestion`).
    - A walk made in the editor starts as `made`.
    - Each history entry keeps its origin, so a reload or Forward reopens a walk the way it was first opened.
  - **M2:** `recommendation_acceptance_weekly` counts `suggestion` and `discover` opens, each walk once per app open. Near me, Pick a place, after an event and Build from here record what they show. Shown counts only once a surface has been on screen for a second.
  - **S1:** a return after 30 minutes records `app_opened` again.
  - **D2:** Welcome hands the list over at its top.
  - **C1:** a spec line.
  - **Not in the list:** Welcome's delayed focus no longer moves a field already chosen. Under load a password could land in Email; QA's J8 failed 1 in 30 runs before the fix and passed 60 of 60 after.
- **C7 didn't reproduce:** a guest who came by link and walked already skips Welcome, through the stored profile. A guard test keeps it that way.
- **Edits to QA's files:** only the defect markers on the six tests whose defects are fixed.
- **The engineer's question, decided by the lead:** "Walk this" on a Feed post goes through the editor, so the fixes had made it start as `made`. That would take the Feed's own call to action out of H4 and the gate's social row. The lead keeps `feed`: decision 28.3 is about an editor walk never inheriting the walk opened before it, and "Walk this" sets its own cue, as it did before. *Losing argument:* read literally, "a walk built in the editor counts as your own" covers it too. The user can overrule. **Done in `3719864`:** a Walk this save starts as `feed`; every other way into the editor gives `made`, and a new test failed first with `made`. After this commit the engineer reports `npm test` 682/682, e2e 370/370 and the build passing. *Known limit:* restoring a cancelled Walk this draft starts as `made`. *Seen once:* `supabase/tests/sync-contract.test.mjs` T5c and T5d failed near midnight UTC, then passed in five reruns; QA is checking for a day-boundary cause.
- **Class:** developed. Not independently reviewed, not deployed.

**Now:** the critical reviewer and QA check `13dfba2..3719864` independently, in parallel. Then comes the production dry run of the edited m2, and then the user decides on m2 and an analytics-on deploy.

### Op 65 · 2026-12-20 · QA of the analytics wiring; the engineer starts on both reports

**The quality engineer** tested the wiring (`a9f9b73..fcb3de6`) independently, mocked throughout: Playwright with mock Google and a fake Supabase. Nothing touched live Google, production, a phone or a person.
- **Committed:** `13dfba2` on `feat/p0-sync`: the report `docs/reviews/2026-12-20-qa-analytics.md` and three browser test files. The lead scanned the commit (only a made-up `example.test` address) and pushed it.
- **Verdict:**
  - Internal deploy with analytics on: yes, on three conditions: m1 and m2 applied first, D1 fixed, and pagehide and the 30-minute return checked on an iPhone.
  - Closed beta and public release: no.
  - The critical review (Op 64) is stricter: not ready until M2 is fixed too.
- **Privacy held everywhere it tested:**
  - Every request body is exactly `{events}`, with only allowed fields, the right token and no cookie.
  - Recognisable made-up names typed into the app appeared in no request.
  - Switched off, and on an analytics-off build, nothing is sent or stored.
- **Defects** (each with a test that passes while the defect is there and fails once it's fixed):
  - **D1:** prompted starts carry no `prompt` (the review's M1).
  - **D2:** at 320×568 with 200% text, a newcomer from Welcome lands 823 px down the list, with the line out of sight (the review's C10).
  - **D3 (new):** `api_usage` misses Google calls made while the client reads the session. In 2 of 2 runs a slow session refresh left `{details:1, photos:1}` unreported, so cost per journey reads low.
  - **D4 (new):** reloading a walk opened from the list records `origin: link`, a false social cue.
  - **D5:** a return after 30 minutes records no `app_opened` (the review's S1).
- **Its results:**
  - `npm test` 676/676; hook guards 7/7.
  - `npx playwright test` 343/343 as expected (337 passes and its 6 defect tests failing as designed).
  - The build passes.
  - A one-off analytics-on production build passed 9 of 9 checks.
  - First-load JS grew 10.9 KB gzip (+3.1%).
- **Acceptance criteria:** 40 of 46 verified, 4 partial (AC-1, AC-10, AC-22, AC-39), 2 by unit test only.
- **Not tested:** the review's M2, Safari, iOS pagehide, VoiceOver and Dynamic Type, and production.
- **The lead checked** D3 and D4 in the code:
  - `reported ??= calls()` runs after `await session()` in `start()`.
  - The link effect checks `ownAddressAtLoad` before `share_link_opened`, but opens the walk as `link` either way.
- **Decided by the lead:** D2. The list starts at its top after Welcome. This fixes a layout bug and is consent-safe either way.
- **QA's second question** (should an analytics-off build skip the erase?) is answered by decision 28.1: no. The erase still goes, quietly.
- **The engineer started** on both reports in `Routable-sync`: M1/D1, M2, S1/D5, S2, S3 with D4, D3, C2, C7 and D2, plus a spec line for C1, each with a test that fails first. It may only remove the defect markers in QA's files for what it fixes, and it doesn't push.
- **Class:** developed; QA'd with defects. Not deployed.

**Next:** review and QA of the fixes, then the production dry run of the edited m2. Then the user decides on m2, the tester lists and an analytics-on deploy, with m2 before any deploy of this branch.

### Op 64 · 2026-12-20 · The analytics wiring's review: not ready to switch on

**The critical reviewer** reviewed the wiring (`feat/p0-sync`, `a9f9b73..fcb3de6`) independently and read-only. It ran its checks against its own mocked server, and nothing left the machine.
- **Filed verbatim:** `docs/reviews/2026-12-20-analytics-wiring-review.md` on `feat/p0-sync` (`3df89ba`, pushed).
- **Verdict:** not ready for an internal deploy with analytics on. The mechanics hold up: the consent line, the queue, the erase and retry, and only allowed fields leaving. But two decision metrics would be wrong from the first day, and wrongly recorded data can't be corrected later.
  - **M1:** a walk started from Next up or From here never carries `prompt`, so it counts as self-prompted and inflates the north star.
  - **M2:** recommendation acceptance divides opens from Near me and Pick a place by suggestions shown on Right now only. Right now's own opens (`discover`) aren't counted, and a walk link records Right now as shown during its first 2 frames.
  - **S1:** a return after 30 minutes starts a new session but records no app open.
  - **S2:** with analytics off, a history delete still asks the server to erase. Without m2 in production, that shows a false "couldn't delete your usage data" and keeps retrying. **Rule until fixed: m2 before any deploy of this branch, on or off.**
  - **S3:** a walk made in the editor starts with the origin of the walk opened before it, so it can count as social.
  - **Can wait:** C1–C10, including the deletion record's counts (C2) and guests who came by link seeing Welcome again (C7).
- **The lead checked** each must-fix and should-fix in the code (read, not run):
  - `walk_started` is built without `prompt` (`app/page.jsx:1634–1637`).
  - `suggestions_shown` is recorded only at `app/route-list.jsx:82`, `discover` is set only for Right now (`app/page.jsx:2298`), and the view's numerator counts only `suggestion`.
  - A 30-minute return resets the session (`lib/analytics.mjs`), but `app_opened` is recorded only in AuthGate's first effect.
  - `forget()` doesn't check `enabled()`.
  - `createWalk` opens the saved walk with `changeRoute` and never sets the origin.
  - No view reads `history_deleted`'s walk and photo counts or `history_delete_opened`. The migration's `photos` cost line belongs to `api_usage`.
- **The reviewer's five decisions,** as the lead proposed them. **The user decided all five as recommended** ("Yes, go with them", decision 28):
  1. A history delete always asks the server to erase, because data may have been sent earlier or from another device. A missing erase function counts as nothing to erase, so there's no false failure and no retry. The confirm mentions usage data only when the build sends it. *Losing argument:* an off build would stay entirely silent, but data sent earlier would be kept.
  2. Right now picks count as recommendations. The spec already counts them as shown (foundation spec line 409), so the view counts `suggestion` and `discover` opens. Near me and Pick a place record what they show, and only once it's on screen. *Losing argument:* leaving Right now out of both sides would also be consistent, but would drop the main contextual surface H1 is about.
  3. A walk made in the editor gets a new origin, `made`, following P3-8. The value goes into the allowlist and m2 before m2 is applied. *Losing argument:* the origin of the walk it came from would credit the link that inspired it, which P3-8 rules out.
  4. A guest who came by link and walked skips Welcome next time, as before, through a note in the browser instead of an anonymous session.
  5. The deletion record drops the walk and photo counts, because no view or decision uses them.
- **No cost, no production change.**
- **Class:** developed and reviewed: not ready. Not deployed.

**Next:** when QA reports, one engineer pass on both reports' material findings (M1, M2, S1, S2, S3, C2, C7), with the per-surface browser checks the spec's F13 requires, then review and QA again on what changed. After that, the user decides on m2 and an analytics-on deploy.

### Op 63 · 2026-12-20 · Deployed: the sheet's shade, no bounce, fewer spot icons

**On the user's yes** ("Yes, deploy it"), the lead deployed the build of `ca3b7c6` from the main checkout at 22:14 UTC. The commit after it changes only notes.
- **Live:** Cloudflare version `08ac63e6-00e2-4099-9c87-3d5d292ba4ed`, at 100%. **Undo:** `wrangler rollback 8baad1d9-afe1-4c99-b4ba-3fb0d96f509a`, the version from Op 61.
- **Before uploading:**
  - The folder: 71 files, with the dev pages set aside, and no old address.
  - Against the live build (Op 61's copy, still live), 49 files were identical. The stylesheet differed only by the strip's colour and the no-bounce rule. The two changed scripts differed only by the bar colours and the zoom-16 rule, once the minifier's renamed variables were folded. Pages and payloads differed only by the bar colours in the theme script and the new file names, and the manifest only by its theme colour.
  - Both dry runs passed, and the addresses showed no change.
- **Uploaded:** 14 new files; 56 were already on Cloudflare.
- **After:**
  - All 70 served files fetched back from ontheway.one match the build: 67 byte for byte, and the 3 HTML pages once Cloudflare's own script is cut out.
  - Pages revalidate on every load, the stylesheet stays cached, and a missing page returns 404.
- **No database change, and no change in Google calls.**
- **Observed (the user's iPhone, 20 Dec):** "Looks right": the bar matches the sheet, the sheet stops at its ends, and the zoomed-out map is calmer, on the real Google map.
- **Class:** deployed and observed in the real world.

### Op 62 · 2026-12-20 · The bar takes the sheet's shade, the sheet stops at its ends, fewer spot icons zoomed out

**The user, after Op 61:** "Yes, it matches, but it's not same shade as the find a walk pull page". Then: "if you pull the same page far enough, you can see emptyness", and "lower the render distance of icons for spots, when I just look at the map from zoomed out, I see too many things going on on the screen".
- **Causes (lead):**
  1. The strip and the theme colour used the canvas (`#F8F7F2`, dark `#101820`). The Find a walk sheet is the surface (`#FFFFFF`, dark `#19242D`).
  2. The sheet is the page's own scroll. Pulled past either end, iOS bounced the whole page and showed the blank page behind the sheet. On a test page on the simulated iPhone, a pull past the end bounced 170 px.
  3. Wherever nobody has tapped "Search this area" (most of the map), the map showed Google's own place icons at every zoom. Our own markers already start at zoom 15 and are capped per screen.
- **Changes (lead; contained, so no full cycle):**
  1. On phones the strip is `--surface`. `THEME_COLOR` is `#FFFFFF` / `#19242D`, and the manifest's theme colour `#ffffff`. The sign-in screen keeps its dark harbor.
  2. `overscroll-behavior-y: none` on the page while the map screen shows, on phones: the sheet stops at its ends.
  3. Google's own place icons show only from zoom 16 (`GOOGLE_ICONS_ZOOM` and `styleMode` in `lib/map-style.mjs`). Farther out the map shows area names, parks, T stations and the walks. Our own markers keep their rules.
- **Cost:** no change in Google calls: styles are free and the map loads once as before.
- **Tests (lead, mocked):** new e2e checks that the bar is the sheet's colour in both themes and after a switch, and that the page doesn't bounce; a new unit test for `styleMode`. They failed before the change (2 e2e, 1 unit) and pass after. Full suites at `ca3b7c6`: `npm test` 313/313, hook guards 7/7, `npm run e2e` 256/256 (3.4 min), and the build passes.
- **Simulated iPhone** (iPhone 18 Pro, iOS 26, dev server, mock data):
  - Light: status bar and sheet both `rgb(255, 255, 255)`. Dark: both `rgb(25, 36, 45)`.
  - Test page: with the default, a pull past the end bounced 170 px; with `overscroll-behavior-y: none`, 0. iOS reports nothing at the top end, so that end wasn't measured.
- **Not checked:** Google's icons against real Google (the dev server draws the app's own map; that needs live Google), and the user's phone.
- **Analytics review and QA:** the first runs (Op 60) were cut off when the previous session ended. QA left an uncommitted `e2e/qa-analytics-journeys.spec.mjs` (343 lines), and the review left nothing. Both restarted in `Routable-sync` with fresh briefs.
- **Class:** developed. Not deployed.

### Op 61 · 2026-12-20 · Deployed: the status-bar strip

**On the user's yes** ("Yes, deploy it"), the lead deployed the build of `13aaffa` from the main checkout at 21:50 UTC. The commits after it change only notes.
- **Live:** Cloudflare version `8baad1d9-afe1-4c99-b4ba-3fb0d96f509a`, at 100%. **Undo:** `wrangler rollback d53eab4c-ae69-474b-bfd2-674f5bca7741`, the version from Op 57.
- **Before uploading:**
  - The folder was the build checked in Op 59: 71 files, with the dev pages set aside, and no old address.
  - Against the live build, scripts and walk data were identical, and the stylesheet and build id were new. The 16 pages and payloads differed only by the strip, checked character by character.
  - Both dry runs passed, and the addresses showed no change.
- **Uploaded:** 13 new files; 57 were already on Cloudflare.
- **After:**
  - All 70 served files fetched back from ontheway.one match the build byte for byte, the three HTML pages once Cloudflare's own script is cut out. `_headers` isn't served.
  - The live home page carries the strip, and a missing page returns 404.
  - Pages revalidate on every load (`max-age=0`), and the stylesheet stays cached (`immutable`).
- **No database change.**
- **Observed (the user's iPhone, 20 Dec):** "Yes, it matches": the bar follows the appearance. The user added that it isn't the Find a walk sheet's shade (Op 62).
- **Class:** deployed and observed in the real world.

### Op 60 · 2026-12-20 · Analytics wiring finished; review and QA started

**The engineer** finished wiring commits 2–10 on `feat/p0-sync` in `Routable-sync`: `a9f9b73..fcb3de6`, 10 commits, 24 files. It stopped once at its turn limit and the lead resumed it.
- **Its results (not yet checked independently):** `npm test` 676/676, hook guards 7/7, `npm run e2e` 309/309, and the build passes. It checked that the two new browser tests can fail.
- **Acceptance criteria:** it reports 45 of 46 met. AC-1 is partly met: at 320×568 with 200% text, a new guest coming from Welcome keeps Welcome's scroll position, so the first-launch line starts out of view. Nothing is sent meanwhile.
- **Open points it raised:**
  - `history_delete_opened` is recorded just before the delete, which erases the queue, so it never reaches the server.
  - `lib/sync.mjs:216` still writes `walk_events`, to stop when sync is wired.
  - With analytics off, a guest's walk no longer creates an anonymous session at the start.
- **Pushed:** `feat/p0-sync` to `fcb3de6`, after a scan found no key-shaped strings, addresses or env files in the new commits.
- **Now:** the critical reviewer and the quality engineer work independently, in parallel, in `Routable-sync`. Only once their findings are dealt with does the user decide on m2 and an analytics-on deploy.
- **Class:** developed. Not reviewed, not deployed.

### Op 59 · 2026-12-20 · The iPhone's status bar takes its colour from a strip at the top

**Why:** after Op 57 the user looked on their iPhone and replied "Still light".
- **Cause (lead):** iOS 26 doesn't colour the status bar from the theme-color tag, nor from the manifest. WebKit checks one point, 4px inside the top edge at its centre. It takes the first full-width fixed or sticky box there that is over 10px deep, and uses its background colour; without one, it samples pixels. Over the planner that box was the fixed map panel. The only background colour on the way up was Google's map background, grey `rgb(229, 227, 223)`: the exact colour of the bar in the user's screenshot, whatever the theme.
- **Ruled out:** the phone keeping the old version. There is no service worker, and pages revalidate on every load.
- **Sources:**
  - WebKit's `LocalFrameView::fixedContainerEdges` and its commits (296175@main, 296428@main).
  - The joe-bell/skills note on theme-color and the status bar, which reports checks on iOS 26.5 and 27.0.
  - Google's documented map background, `#E5E3DF`.
  - Other projects that fixed the same thing with a full-width fixed strip at the top.
- **Change (`13aaffa`):**
  - On phones (under 900px), every page now starts with a fixed strip, 12px plus the safe area deep, in the theme's canvas colour. It follows Appearance, including a switch.
  - It sits above the map and below the sheet, the pages and the dialogs; iOS reads those instead when they cover it.
  - The sign-in screen is the dark harbor in either theme, so there the strip is harbor-night (`#06222B`) and the bar carries on the picture.
  - The fallback map's OpenStreetMap credit moves down below the strip.
  - The theme-color tag stays, for Chrome and older iOS.
- **Rejected:**
  - Google's `backgroundColor` map option: it is set once, when the map is made, so a theme switch wouldn't reach it.
  - A transparent map background: it depends on Google's internals and can't be tested without live Google.
  - `black-translucent`: white status text on the light theme.
- **Tests:** they apply WebKit's rule inside the page: above the map with a Google-grey layer added, after a theme switch, and on the sign-in screen in both themes. They failed before the change (Google's grey, and a cream bar over the dark sign-in screen on a light phone) and pass after.
- **Results (lead, mocked):** `npm test` 312/312, hook guards 7/7, `npm run e2e` 256/256, and the build passes. The build differs from live only in the pages, the stylesheet and the build id; scripts and walk data are unchanged.
- **Seen (mocked, browser):** at phone size the strip is the top element at the point iOS checks, in both themes. Before and after pictures of the sign-in screen on a light phone: the cream band is gone.
- **Seen on a simulated iPhone** (iPhone 18 Pro in the iOS Simulator, the local app with mock data, no Google calls; colours read from the screenshots):
  - **A test page** copied the map's top edge, with Google's grey underneath. Without the strip, in dark mode, the bar was Google's grey (`rgb(229, 227, 223)`), both in Safari and as a Home Screen app: the bar the user saw.
  - **With the strip**, the bar was `#101820` in dark and `#F8F7F2` in light, and it followed a theme switch without a reload.
  - **The real app in Safari:** the bar was the cream canvas over the map in light mode, `#101820` in dark mode, and the dark harbor on the sign-in screen.
  - **Layout:** in Safari and in the Home Screen app alike, the page starts below the status bar (top inset 0), so the strip is 12px and the Map key sits just below it.
  - **Cleanup:** the test page and its Home Screen icon were removed afterwards.
- **Not checked:**
  - The user's own iPhone. The simulator runs the same WebKit; the user's phone is the final check.
  - iPads and wide windows (900px and up) get no strip.
- **Privacy, cost, data:** no change. No Google calls, no database change.
- **Review:** a contained fix by the lead; no independent review.
- **Class:** developed, tested and checked on a simulated iPhone. Not deployed.

**Next:** with the user's yes, deploy. Then the user looks at the bar on the map, the feed and the sign-in screen.

### Op 58 · 2026-12-20 · Pushed to GitHub

**On the user's request** ("can you also push everything you made"), the lead pushed the local branches to GitHub (`WombaWingu/Routable`, a **public** repository), without force.
- **Pushed:** `feat/ontheway` (new: the live release and its notes) and `feat/phase1-engagement` (183 commits ahead, now level). `feat/p0-sync` (new) holds the analytics engineer's work in progress. `fix/late-deletes`, `fix/p0-integrity` and `hotfix/common-hours` are new and all inside `feat/ontheway`. Three older branches that were ahead went too: `feat/lobbies` (3 commits), `feat/plan-ahead` (1) and `compass` (new).
- **Not pushed:**
  - `main`: GitHub's `main` has 5 commits this checkout hadn't fetched (up to the merge of PR #8, 19 Dec), so the push was refused. The 2 local commits on `main` (9 Dec) are already inside `feat/ontheway`.
  - `fix/walk-survives-reload`: it has no commits of its own.
  - Uncommitted files stay where they are: in `Routable-compass` (`package.json`, `package-lock.json`) and in `Routable-sync` (the engineer's work in progress).
- **Checked before pushing:**
  - No key-shaped strings in the unpushed commits.
  - The user's address appears only in commit author lines, as in 231 commits already on GitHub. The other addresses are test placeholders and Resend's public test sender.
  - `main`'s 2 commits don't touch what the daily events workflow runs.
- **Pre-push scan:** gstack's privacy hook flagged 490 possible items and didn't block. 460 were phone-shaped numbers; the rest were shaped like emails, hostnames, card numbers or IP addresses. The lead read them: the scratch folder's number (102 times), timestamps, test values, the column name `internal`, a browser user-agent and Resend's test address. None is personal data.
- **Cloudflare:** after the push, production is still `d53eab4c` and no new version appeared. Commit `aa249ef` on `main` says Cloudflare's GitHub builds make previews only and production changes only on a manual `wrangler deploy`. The lead didn't open the Cloudflare dashboard.
- **Class:** pushed. No production change.

### Op 57 · 2026-12-20 · Deployed: the status bar follows Appearance

**On the user's yes** ("Yes, deploy it"), the lead deployed the build of `09517cb` from the main checkout at 20:59 UTC. The commit after it changes only notes.
- **Live:** Cloudflare version `d53eab4c-ae69-474b-bfd2-674f5bca7741`, at 100%. **Undo:** `wrangler rollback e5ff74d4-9ea8-4446-9069-497c6a78ef8c`, the version from Op 54.
- **Before uploading:** the folder was the build the tests ran on (Op 56): 71 files, with the dev pages set aside, the same keys as live, no old name or address. It differs from the live build in 22 files: the pages that carry the first-paint script, one script file and the build id. Walk data and images are identical. Both dry runs passed, and the addresses showed no change.
- **Uploaded:** 14 new files; 56 were already on Cloudflare. `_headers` is read as rules, not served.
- **After:** all 70 served files fetched back from ontheway.one match the build byte for byte, the three HTML pages once Cloudflare's own script is cut out. The live home page has no theme-color tag in its HTML and carries the new script line. A missing page returns 404. Pages revalidate on every load (`max-age=0`), and built scripts stay cached (`immutable`).
- **No database change.**
- **Not checked:** a real iPhone. The status bar can only be seen on a phone.
- **Class:** deployed. Not yet observed in the real world.

**Next:** the user opens ontheway from the Home Screen and looks at the bar.

**Observed (20 Dec, the user's iPhone):** still light. iOS 26 doesn't use the theme-color tag for the bar (Op 59).

### Op 56 · 2026-12-20 · The phone's status bar follows Appearance

**Reported by the user,** with a screenshot from their phone: the strip at the top of the screen was light above the app in dark mode.
- **Measured in the screenshot:** the strip is the status bar, 62 pt tall, solid `#E5E3DF`: the light canvas `#F8F7F2`, 8% darker. The dark canvas is `#101820`. The map starts below the strip, so the page doesn't draw there: iOS paints it from the page's theme colour. OpenPWA measured the same layout on iOS 18.6.2: the page's `theme-color` meta, or the manifest's when there's none (openpwa.net, status-bar colour source).
- **Cause, in two parts,** both shown by a new test before the fix:
  1. The first-paint script set the theme but not the theme colour. On a phone set to Light, the page loaded with Next's light colour in force, whatever Appearance said.
  2. On start, the app applied System for a moment before reading the saved choice. Dark on a light phone went dark → light → dark, a flash, and the colour went with it.
- **Fix** (`3250ff1`, `09517cb`: `lib/theme.mjs`, `app/theme.js`, `app/layout.jsx`): the first-paint script writes the page's only theme colour, from the choice; the layout no longer renders Next's light/dark pair. The app applies nothing until it has read the choice.
- **Test** (`e2e/theme.spec.mjs`): Dark on a light phone, Light on a dark phone, System on a dark phone. Each keeps one theme and one colour from the first frame, with no hydration error. The original code fails 2 of 3. Each half of the fix alone failed 2 of 3 too, measured while the pair was still rendered. The pair went because, under load, the test caught a frame with its light colour in force before the script ran. The final test passes 30 of 30, ten repeats run four at a time.
- **Checked** (lead, mocked): `npm test` 312/312, hooks 7/7, `npm run e2e` 252/252, and the build. The build differs from the live one in 22 of 71 files: the pages that carry the script, one script file and the build id. Walk data and images are identical. In the browser pane, the colour was dark from the start, and switching Appearance in Profile changed it at once.
- **Not checked:** an iPhone. The iOS Simulator needs Xcode, which isn't installed. Unknown: whether iOS repaints the bar as soon as Appearance changes, or only when the app is reopened.
- **No independent review:** a 10-line change, with a test that fails on the cause and passes on the fix.
- **Class:** developed. Not deployed.

**Next:** the user's yes to deploy, then a look at the bar on their phone.

### Op 55 · 2026-12-20 · The sync branch takes in the live release; the analytics wiring starts

**Observed by the user,** on their phone after the deploy: "Map shows". **But:** when Google refuses the key, the app switches to its own map (`mapFailed` in `app/page.jsx`), so this alone doesn't show that Google accepts ontheway.one. The user was asked whether the map has Google's logo. **It has,** so Google accepts the key on ontheway.one.
- **Merge `a9f9b73`:** `feat/ontheway` into `feat/p0-sync`, without conflicts. It is commit 1 of the wiring plan. There, `npm test` 664/664 and hooks 7/7 (lead).
- **Analytics wiring started:** a fresh engineer on `feat/p0-sync`, plan commits 2 to 10, mock only, tests first. Then an independent review (the client included) and QA. The production steps each need the user's yes: m2, the team and tester lists, and a deploy with `NEXT_PUBLIC_ANALYTICS=on`.
- **Usage at the start:** 5-hour limit 81% (resets 20:30 UTC), weekly 51%.

**Next:** the engineer's report.

### Op 54 · 2026-12-20 · Deployed: the fixes and the new name are live

**On the user's yes** ("Yes, deploy it"), the lead deployed the build of `aa1925b` from the main checkout at 20:04 UTC. The commits after it change only notes.
- **Live:** Cloudflare version `e5ff74d4-9ea8-4446-9069-497c6a78ef8c`, at 100%. **Undo:** `wrangler rollback 1294b643-27f9-4387-9e63-fbc2d4c0e3c1`, this morning's version.
- **Before uploading:** the folder was identical to the build QA's verdict covers: 71 files, with the dev pages set aside. Both dry runs passed, and the addresses showed no change. Wrangler's "Read 93 files" counts the 22 folders too.
- **Uploaded:** 22 new files; 48 were already on Cloudflare. `_headers` is read as rules, not served.
- **After:** all 71 files fetched back from ontheway.one match the build byte for byte; the three HTML pages do once Cloudflare's own script is cut out. The title says ontheway, and link previews use https://ontheway.one/share.jpg. Before, they pointed at the old address, which answers 404. A missing page answers 404, http goes to https, and the old address stays off.
- **No database change.**
- **Not checked:** the app running in a browser on the live site (that makes billed Google calls), a real phone, the real database in use, and whether the Google key accepts ontheway.one.
- **Class:** deployed. Not yet observed in the real world: nobody has used this version yet.
- **Cautions:** the three given before this deploy are lifted. One stays until the next fix pass: don't delete a walk on one device while walking it on another (Op 52).

**Next:** the user opens ontheway.one on a phone. Then the analytics wiring, and the next fix pass.

### Op 53 · 2026-12-20 · QA: the release can go live

**QA,** on `aa1925b`, everything mocked. Filed verbatim: `docs/reviews/2026-12-20-qa-delete-fix.md`.
- **Verdict: yes, it can go live.** Both delete faults are fixed, and QA found nothing new.
- **Suites:** `npm test` 312/312, hooks 7/7, `npm run e2e` 249/249, and the build.
- **Its own checks:** 390 of 391 passed on the production build. The one miss (the message on a phone held sideways, dark mode) came from load: alone it passed twice. A slice run on `e9db15c` failed 14 of 14, so the checks catch both old faults.
- **Delete matrix, 294 cases:** nothing was lost before the answer came, a failure kept everything everywhere, and a success removed exactly that walk's records, row, photos and share. A walk started meanwhile goes on, and after a reload offers Resume. Reloads and a second tab behaved as decided in Op 51.
- **Also passed:** the main journeys 10/10, and a profile saved by the live release opens with nothing lost.
- **Not tested:** a real iPhone or Safari, the real Supabase, live Google (including whether the key accepts ontheway.one), and Cloudflare serving the build.

**Not run:** an independent code review of this last fix. It mostly removes code, and deletes go back to how the live release does them; QA's matrix and the lead's reading cover it.

**Next:** the deploy question.

### Op 52 · 2026-12-20 · Both delete faults fixed, and the release build is ready

**Engineer,** `2591b5b..aa1925b`, now in `feat/ontheway`:
- `6a6b89d`: a walk goes only once the server has confirmed its delete. The early mark is gone.
- `3c69397`: a failed delete says so inside its confirm.
- `aa1925b`: if you were on a saved walk when its delete went through, a reload now offers Resume. Before, it lost the walk.
- **Tests (the engineer's, mocked):** unit 312/312, hooks 7/7, e2e 249/249, the build. Without the first fix 14 tests fail, without the second 8.

**The lead** read the whole code change and merged it. On `aa1925b`, `npm test` (312/312, hooks 7/7) and the production build pass. The build has the same 71 files as live, the same walk data, its settings and the new share address, and no trace of the old name or address.

**Found, older, also in the live release:** if you're on a saved walk and it's deleted on another device, the walk vanishes at the next sync, and the app crashes if you had tapped "I'm here". It goes to the next fix pass (lead's call), because this deploy doesn't make it worse.

**Not tested on the real Supabase:** deleting a walk again when its photos are already gone.

**Next:** QA's re-test. If it passes, the deploy question.

### Op 51 · 2026-12-20 · QA says not yet: two delete faults

**QA,** on `e9db15c`, the fixes plus the new name. Filed verbatim: `docs/reviews/2026-12-20-qa-merged-and-renamed.md`. Everything mocked.
- **Passed:** 312/312 unit, 7/7 hooks, 230/230 e2e, the build, the main journeys 10/10, 72 screens with the new name, and a browser profile saved by the live release, which opened unchanged.
- **Verdict: not yet.** Both faults are new in this version. The live release has neither.
  1. **High:** signed in, a delete that fails after about 1.5 s loses the walk in the browser and the account, while the app says the delete failed (33 of 33 late failures).
  2. **Medium:** that message is hidden behind the confirm box (8 of 8).

**The lead confirmed both causes in the code.**
1. `deleteOnline` in `app/page.jsx` marks the walk as deleted before the server answers, and the account sync sends that mark after 1.5 s. The early mark was the lead's own call (`fa117f6`, for O6, a Low). It was wrong.
2. The confirm box covers the message (`app/styles.css`).

**Why the suites missed them:** their deletes failed at once, never late, and they checked that the message existed, not that it could be seen. The new tests check both.

**Decided (lead): the early mark comes out again.**
- **Chosen:** a walk is marked and removed only once the server confirms. A reload before the answer shows it again, and it can be deleted again.
- **Not chosen:** QA's trial, a separate list that never syncs. It stops the late failures, but a reload right after Delete would leave the row, photos and share on the server without a word (QA, 4 of 4).
- **Later:** the sync wiring has to keep a delete and retry it. That settles O6 and the reload case.

**Next:** the engineer fixes both on `fix/late-deletes`, tests first. QA tests again. Then the deploy question. QA's smaller items go to the next fix pass.

### Op 50 · 2026-12-20 · The app is now ontheway, at ontheway.one

**The founder's message:** "there is a new domain ontheway.one. So the new name is ontheway".

**The site had moved. It wasn't down,** as Op 49 said. Checked read only:
- ontheway.one is a custom domain on the same Cloudflare Worker, and serves the same release (`1294b643`).
- Sign-up and reset emails lead to ontheway.one: Supabase accepts the address. Its Site URL, used as the fallback, is still the old one.
- `www.ontheway.one` shows an empty Cloudflare page.
- Cloudflare adds its own bot-check script to every page on the new domain. The check before a deploy has to ignore it, and the privacy page has to mention it.
- **Not known:** whether the Google key accepts ontheway.one. The key only works on listed websites (`docs/reviews/2026-12-19-readiness.md`). If the new one isn't listed, the map and place search fail there. Finding out takes one live Google load, or a look at the key's settings.

**Who the move touches** (production, read only): 8 accounts, 3 of them with 16 walks between them, and 11 guests, 7 of them with 17. See decision 26.

**Changed on `feat/ontheway`:**
- `a52019b`: the name in every text people read, the logo, the share texts and the share tags. A new check in `lib/design-rules.test.mjs` fails if the old name comes back; it failed before the change. Storage keys and calendar ids keep the old name, so nobody loses walks.
- `bcf6e16`: the deploy file names the domain and keeps the old address off. Without it, the next deploy would have switched the old address back on. A dry run now shows no difference from what's live.
- The picture shared links show, taken again with the new logo.
- **Wording:** "on ontheway" reads badly, so shares say "with ontheway" or "from ontheway". The two invitations leave the name to the link.

**On `feat/p0-sync`:** usage data counts only ontheway.one (`112c4e8`, 61/61 unit).

**Tests:** `npm test` 312/312, hooks 7/7 (lead). **Not yet:** the whole suite and the build with the new name.

**Also:** two test processes left over from the sync engineer's run on 19 December had used a full core each for almost 17 hours. Stopped.

**The old address:** "Keep it off" (the founder, the same day, decision 26).

**Next:** QA's report, then the deploy question.

### Op 49 · 2026-12-20 · The walk fixes are merged, and the live site is found switched off

**Corrected in Op 50:** the site wasn't down. It had moved to ontheway.one.

**The live site is down.** Found at 13:33 Boston time, while checking it against the new build. Every address answers 404, Cloudflare error 1042.
- **Cause, confirmed read only:** the Worker's `workers.dev` address is switched off in Cloudflare (`workers_dev: false`, and its preview addresses too). The release from 20 December, 04:28 UTC is still fully deployed, and the database answers.
- **Not from this session:** its only change in Cloudflare since then was that deploy, and the site answered right after it. So it went off between 11:28 PM on 19 December and 1:33 PM on 20 December, Boston time.
- **Who did it isn't known.** Cloudflare's audit log shows who and when.
- **Switching it back on** needs your answer: decision 26.

**Merged:** `fix/p0-integrity` at `8701e56` into `feat/phase1-engagement`, as `5a7f95b`, with no conflicts. On the merged result the lead ran `npm test` (311/311, hooks 7/7) and the production build. The build has its settings and the same walk data as the last one.

**The engineer's last commits,** `561bc97..8701e56`:
- A logged walk can't be started again (`69d6450`). That also closes a way the review missed: the directions to its first stop.
- A delete only speaks for its own walk (`687bd89`), and a late one leaves you where you are.
- A friend's walk you've un-saved isn't called gone (`d84b6f0`).
- The date tests and X1 (`be21d9e`, `e060beb`). X1 failed 7 of 150 runs before and none of 150 after.
- **Results, the engineer's, mocked:** the whole suite 230/230 with the page's date on 2 January.

**The lead** read every code change since the review. `687bd89` is bigger than asked and no independent agent had tested it, so QA is testing every kind of delete with its own tests.

**Left as it is:** anyone who already walked a logged walk again has two records sharing one account row and its photos. Deleting either still deletes both. Nobody has checked whether such records exist.

**Next:** your answer on the address, QA's report, then the deploy question.

### Op 48 · 2026-12-20 · The re-check says the fixes can go live

**Critical reviewer,** fresh, on `fix/p0-integrity` `113168a..561bc97`. Filed verbatim: `docs/reviews/2026-12-20-p0-fixes-recheck-pass6.md`.
- **Verdict: `561bc97` can go live.** B1, B2 and B3 are fixed, and the delete's words match the code and the database.
- **Its own runs, all mocked:** 311/311 unit, 7/7 hooks, 214/214 e2e, the build passes. With the three fixes undone, 10 of the new tests fail, as they should.

**It found two older ways to delete the wrong walk.** Both are on the live site and need unusual steps. The lead confirmed both causes in the code.
1. **High:** a logged walk can be walked again through its "How a walk works" link. Both records then share one account row and the photos, so deleting either deletes both.
2. **Medium:** a delete that fails on a bad connection, after you've opened another walk, shows its error there, with that walk's Delete button ready.

**The lead's call:** both join this deploy, and so does a one-line fix for a false "no longer in Routable" on a friend's walk. The reviewer says not to wait for them. They're small, the reviewer already tried both, and the full test run on the merged result comes after them anyway.
- The same change stops a delete that finishes late from pulling you off the walk you've opened since.
- **One known case stays until sync:** as a guest with two tabs open, a delete in one also drops a walk finished in the other (D1).

**For the next fix pass,** both older and low:
- After cancelling an edit, Undo brings the edits back, but Save stays off.
- The browser's Back button from directions goes to the list, not to the walk.

**Next:** the engineer's fixes, the merge, QA on the merged result, then the deploy question.

### Op 47 · 2026-12-20 · The analytics client's six additions are built

**Done by the engineer** on `feat/p0-sync`: `0cb5e28..8694b8b`, 4 commits, tests first. The migration and the app are untouched.
- Nothing is sent, and no account is linked, until the first-launch line has been seen.
- The screens can now read the switch, the tester code, and whether this browser sends at all.
- **A failed erase is remembered** and asked again, only ever as the person who asked. Nothing else goes for them first.

**A bug found and fixed:** when a guest's session can't be renewed, the Supabase library sends the public key instead. The server then erases as a visitor and reports success, while the guest's own usage data stays. The client now sends the request itself, with the guest's exact token. It was never live.

**The lead** read all of the code and ran its tests, with the two database contract tests the engineer held back: 96/96.

**Limits accepted, written in the spec:**
- If the browser's storage is wiped before a failed erase gets through, a guest's usage data stays until the 13-month clean-up. The privacy page has to say so.
- A late retry can also take what that same person did in between. It never takes anyone else's.

**The lead's answers to the engineer's questions:**
- The app stops writing `walk_events` in the same deploy, as the spec says. Otherwise "No usage data is sent" would be false.
- Only a sign-out someone asks for clears the tester code.
- Both DESIGN.md changes were already approved (Op 45).
- "Walks deleted, usage data not confirmed yet" needed words. The designer added them the same day: screens spec §3.4, AC-41 to AC-46.

**Two faults in today's delete,** found by the designer and confirmed by the lead in the code. Both are live, and both get fixed with the wiring:
- If a guest's session can't be read, their old walk log stays on the server and nothing tells them.
- A guest whose delete fails is told it couldn't be deleted "from your account".

**The wiring plan** is `docs/plan/2026-12-20-analytics-wiring.md`. A fresh engineer builds it, because this one's context is nearly full. It starts once the fixes are merged. It isn't started earlier, so the tests stay reliable and the 5-hour limit isn't reached again (Op 39).

**Test fixes on `fix/p0-integrity`:** `be21d9e` and `e060beb`, in `e2e/` only. The engineer is still running them.

**Next:** the review of the fixes, then the merge.

### Op 46 · 2026-12-20 · Fix pass 6 is in, and the live database has what it needs

**Done by the engineer** on `fix/p0-integrity`: `113168a..561bc97`, 8 commits, tests first.
- **B1 (`dc04bde`):** opening or saving another walk lets go of the past one, so a delete acts on the walk on screen. There are four ways in, each with a test that failed first.
- **B2 (`00a5b7a`):** a past walk is called gone only when the walks have loaded and it isn't there. One that's out of season says "Only your record of this walk is here."
- **B3 (`db318a7`):** the map draws the record's own path, or nothing if none was kept.
- **Also:** the date above the title (`6935645`), what a delete does to shares and photos (`4b10798`), directions from a past walk (`b0cf357`), and L3's own noon (`c904e84`).
- **Results, the engineer's, all mocked:** e2e 214/214 on `561bc97`. At `4b10798`: unit 311/311, hooks 7/7, the build passes. Only two e2e files changed after that.

**The lead checked:**
- **The branch** is clean and merges cleanly. It has no migration, dependency, hook or secret in it.
- **The live database, read only,** has the same 20 migrations as the merged app, every table and photo store it uses, and all 14 functions with the arguments it sends. So the deploy needs no database change.
- **The delete message is true:** the database deletes a walk's shares with the walk (`ON DELETE CASCADE`).

**Found:** four tests would fail from noon on Saturday 26 December because of their dates. The app is right; only the tests are wrong. X1 fails about 3 runs in 150, and did before this pass. The engineer is fixing both, and running the whole suite on a later date.

**API cost:** "Get directions" on a past walk now makes the same request as on any other walk, so on the live site it can be billed.

**Started:**
- **Critical reviewer,** fresh: can `561bc97` go live?
- **Engineer,** fresh: the analytics client's six additions (Op 45) on `feat/p0-sync`, which the fixes don't touch. It also plans the wiring, which starts after the merge.

**Next:** the review, one merge, QA on the merged result, then the deploy question for you.

### Op 45 · 2026-12-20 · The analytics screens are designed

**Product designer:** `docs/designs/2026-12-20-analytics-screens.md`, with seven picture sheets, 40 acceptance criteria and a reference patch. The lead read it and accepts it. The designer tried most of the criteria on a scratch prototype, in headless Chromium only.
- **First launch:** one line at the top of the sheet, once per browser, with "See what's sent" and "Close". No usage data is sent until it has been on screen for a second.
- **Profile:** one closed "Usage data" row under Appearance. The switch, what's sent and the tester code are inside it.
- **Words:** the delete question gains "It also deletes the usage data sent about you so far." The line for walks that couldn't be added to an account is corrected.
- **Events:** none new, so m2 stays exactly as it was dry-run.

**The lead's calls:**
- **The six additions to the analytics client** (§3.5) go into the wiring. Two matter most. A signed-in person's browser ID travels by its own path and must wait for the line too. An erase that fails must be tried again, or the new delete sentence would be false.
- **Both DESIGN.md changes** (§5) are accepted and land with the build.
- **The durability spec is updated:** sign-out keeps the usage-data switch and whether the line was seen, and both delete questions have the new sentence.
- **m2 is applied just before analytics is switched on,** which replaces Op 42's "waits for the design". Until then nothing would use it, and it would only leave a public entry point open. It still needs your yes.

**Decided the same day:** the short notice (decision 24). Decision 25 can wait until analytics has shipped.

**Gap found:** Routable has no privacy page. It needs one before outside testers start, because they'll make accounts, add photos and share their location. It's on the list of things to do first.

**Next:** the wiring starts once fix pass 6 is reviewed and merged.

### Op 44 · 2026-12-20 · Review of fix pass 5: merge yes, go live not yet

**Critical reviewer,** on `fix/p0-integrity` `f66ac51..113168a`. Filed verbatim: `docs/reviews/2026-12-20-p0-fixes-review-pass5.md`.
- **Verdict:** it can merge. B1, B2 and B3 come before it goes live.
- **B1, high, and on the live site today:** save a copy of a past walk, or open a suggestion after looking at one, and that page's delete removes the past walk instead. Its record goes, and so do a logged walk's photos and account row. The lead confirmed the cause: `changeRoute` (`app/page.jsx:1278`) changes the walk but keeps the past walk selected.
- **B2, medium, new:** "This walk is no longer in Routable" also shows while the walks are loading, when they failed to load, and for walks that still exist.
- **B3, medium, new:** on that same page, the map draws other walks' routes and not yours.
- **Met:** M1, M3, L1, L3, L6, O1 to O3, the popularity and storage wording, and the message after a delete.
- **Partly met:** M2 (B2 and B3), the walk's date (hidden on phones), and the confirm (it doesn't say when a share ends).

**The lead's calls:**
- **Pass 6 covers** B1 to B3 and four small things on the same screens: the date on phones, what the confirm says about shares and photos, "Get directions" on a past walk, and a test that only passes at noon.
- **Left for the pass after:** late and failed links (with `?share=`), "Most places are closed right now", keyboard focus from the list and after Cancel, the double tap after Remove, and Your Boston's chips.
- **No separate hotfix for B1.** The live site has few users and no outside testers yet, and the fix goes out with the next deploy. The user is told what to avoid until then.
- **One merge, after pass 6,** so there's one QA run on the merged result.
- **Should removing a walk delete the photos taken on it?** Already decided: the durability spec deletes a walk together with its photos. Today's photos aren't linked to a walk, so until that's built the confirm says they stay.
- **L2 moves out of this deploy.** Freedom Trail Lite's first stop changes together with adding the 21 missing shared routes (Op 41), as one production change with its own yes. Its finishes keep counting until then.

**Started:** a fresh engineer on pass 6, because the previous one's context is nearly full.

### Op 43 · 2026-12-20 · The pass 7 fixes are in

**Sync engineer,** on `feat/p0-sync` `43c6b47..0cb5e28`: five commits, tests first.
- **P7-1:** a delete now cancels an Add that was tapped before it. The engineer saves the time Add was tapped, because the reviewer's suggestion would also have dropped an Add made after the delete.
- **P7-2:** stopping sync now ends a cycle that's already running, including the walk log and a pending Add.
- **Also done:** P7-3 (docs), P7-4 (the missing test), and analytics first in the tests' migration order.

**The lead's checks:** read all the code changes. The worktree is clean, and both migration files, the dependencies and the hooks are unchanged, so the dry runs still hold. `npm test` 599/599 and hooks 7/7, rerun by the lead.

**Known limit, accepted by the lead:** if another device deletes the history in the few seconds between this phone's check and its Add, the added walks stay on the account. It's rare, the person has only just asked for those walks to be added, and closing it means changing m1. It's written down in the sync spec (§7.2).

**For the wiring:** call `sync.stop()` before any session change, wait for it within sign-out's 5 s cap, then change the session and clear. The earlier wiring notes still apply.

**Review:** together with the wiring (Op 42).

### Op 42 · 2026-12-20 · The sync re-check passes, and both dry runs pass on production

**The re-check.** Critical reviewer, on `feat/p0-sync` `26400b7..43c6b47`. Filed verbatim: `docs/reviews/2026-12-20-p0-sync-recheck-pass7.md`.
- **Verdict:** fit to wire in. Both migrations are fit for the dry run, and m2 is then fit to apply on its own. P6-1 to P6-5 are all met.
- **New:** nothing critical or high. Two are medium, and both get fixed before the wiring:
  - **P7-1:** deleting your history doesn't cancel an Add that's still waiting, so the deleted walks come back.
  - **P7-2:** stopping sync doesn't end a cycle that's already running, so one account's unsent walks can land in the next account.
- Three are low: P7-3 (docs) and P7-4 (a missing test) get fixed too. P7-5 needs nothing.

**The dry runs on production** (decision 23), run by the lead:

| | m2, analytics (11:14) | m1, sync (11:16) |
|---|---|---|
| Checks passed | 8 of 8 | 8 of 8 |
| Time on the database | 257 ms | 152 ms |
| Functions, policies and views | identical to the rehearsal | identical to the rehearsal |

- **Nothing was kept.** After each run, the live database matched its state from before: tables, functions, policies, triggers, schemas, row counts and the 20 migrations. None of the new objects exist, and no transaction was left open.
- **What was sent:** the SQL from `43c6b47` without comments and indentation, identical to the prepared file. A checksum taken on the server didn't match, because the connector adds its own comment lines to the end of every query. The lead compared the sent text with the file instead.
- **What this shows:** production's roles and photo storage accept both changes, and a visitor can log an event.
- **What it doesn't show:** that a signed-in person's walks sync. That needs the wiring, its e2e run and the two-device check.

**The lead's calls:**
- **Applying m2 waits for the analytics screens' design.** Until it's live, a change to the event list is an edit to one file. Afterwards it needs another migration. Applying it needs your yes.
- **It gets applied as the full file,** comments included, so the repo and production stay the same.
- **Analytics gets wired in before the walking bar,** which reverses the earlier order. The pilot needs about 32 days of data before 31 January, so analytics should be live by about 30 December. The bar doesn't affect that date. Both change `app/page.jsx`, so they go one after the other.
- **P7's fixes are reviewed with the wiring,** not in a pass of their own, because nothing reaches people before then.

**Started:** the sync engineer, on P7-1 to P7-4.

### Op 41 · 2026-12-20 · Fix pass 5 done; its review started

**Done by the engineer** on `fix/p0-integrity`: `f66ac51..113168a`, 18 commits, tests first.
- **Its gates:** `npm test` 307/307, hooks 7/7, e2e 189/189, and the build passes.
- **Covered:** M1 to M3, L1, L3, L4, L6, O1 to O3, the popularity wording, the deletes and the storage wording. L2 wasn't done; see below.
- **Map tiles are now answered locally in e2e** (`869f925`). OpenStreetMap was refusing this Mac's requests (HTTP 429), which failed one test 12 times out of 12. The sync branch doesn't have this yet.

**The lead's checks:** the worktree is clean, `f66ac51` is still an ancestor, and the branch merges cleanly. No secrets, and no dependency, migration or hook changes. QA's specs are untouched. The lead didn't re-run the gates; the reviewer does.

**L2, checked against production (read only):**
- The app matches Freedom Trail Lite to its shared route by name and exact stop list. Repointing its first stop to the park breaks that match until one row in production changes too. The route has 0 finishes so far.
- The holiday tree's walk has no shared route, so its stop can be repointed freely.
- **The lead's proposal:** do both at the next deploy, with that one-row update. It's asked for together with the deploy.

**New finding: 21 of the 65 catalogue walks have no shared route in production,** so finishing them is never counted. The 44 that exist all match the catalogue exactly, with 13 finishes on 6 walks. The four unmatched rows the engineer found in the seed file are among the 21. Adding the missing routes is a production change for later, with its own yes.

**The lead's calls, for the next pass:**
- "Get directions" on a past walk starts the walk. That's a defect: it should open directions, as it does on every other walk.
- A slow `?share=` link can still take over after you've moved on.
- The list line "Most places are closed right now" judges by arrival time.

**Review started:** the critical reviewer, asked whether `113168a` can merge and then go live.

**Pace:** 44% of the weekly limit was used at 11:04 on 20 Dec.
- The lead's estimate for the rest of the foundation (fixes, analytics, sync, walking bar) is about 25% more, or 35% with rework. It's based on what this week's agents cost.
- The lead checks with the user before going past 80%. The later features mostly wait for the reset on 26 Dec.

### Op 40 · 2026-12-20 · QA passes `f66ac51`, and the P0 fixes merge

**QA's verdict:** `f66ac51` is fit to merge, with nothing blocking. Filed verbatim: `docs/reviews/2026-12-20-qa-p0-fixes-f66ac51.md`.
- All of its pass-3 items are met. Every result is mocked: Playwright, a fake Supabase and mock Google.
- **Full runs, 20 Dec:** `npm test` 302/302, hooks 7/7, e2e 167/167, and the build passes. The merged result gives the same.
- **Other hours** (20:30 and 06:30): 79/81 as committed, 81/81 with time-tolerant tests. Both failures are test times (L6), which fix pass 5 changes.
- **To watch (N-b):** one e2e test failed once and passed every time after (`saved-walk.spec`, X1: a tap on Delete walk didn't open its confirm). There's no confirmed cause. If it fails again, keep the trace.
- **Low, for later (N-a):** back online, the finish card can show "Couldn't reach your account yet" for about 0.1 s before it saves.

**The merge:** `f66ac51` into `feat/phase1-engagement` as `11232fd`: 51 commits, 53 files, no conflicts.
- The lead compared the merged files with the ones QA tested: only `PROGRESS.md` differs.
- `public/routes.json` is still byte-identical to the live one.
- Not pushed, and not deployed.

**The lead's calls:**
- **One deploy, not two:** the live site gets these fixes together with fix pass 5, once that is reviewed and merged. It needs your yes.
- **The walking bar (decision 14) waits for fix pass 5 to merge,** because both change `app/page.jsx`, `app/plan-detail.jsx` and `app/profile.jsx`.
- **The dry run is split in two,** analytics then sync, the order they'll go live (decision 23). It waits for the reviewer's verdict.
- **Pace:** the weekly usage limit was 43% used at 10:56 on 20 Dec and resets on 26 Dec, so work in flight gets finished before anything new opens.

### Op 39 · 2026-12-20 · The team resumed; the P6 fixes; the migrations' dry run rehearsed

**What stopped the team:** the usage limit stopped both engineers at 23:35 on 19 Dec. An app restart stopped QA, whose last step was at 23:36.

**What was left behind:** nothing running and nothing being written.
- **Sync branch:** P6-1 committed, worktree clean.
- **Fix branch:** nine commits past `f66ac51` (head `136e0c5`) and one uncommitted e2e test for M3.
- **The lead's safety look** at both unreviewed ranges and the agents' transcripts found no outside calls, secrets, settings changes or injected instructions. That isn't a code review; each range still gets one.

**Resumed at 10:41:** QA (the last check of `f66ac51`), the fix engineer (from M3) and the sync engineer (from P6-2).

**The sync fixes are done:** `26400b7..43c6b47`, five commits, one per finding, tests first.
- **The engineer's gates:** `npm test` 590/590 and hooks 7/7, SQL 195/195 in both orders, pg17 9/9, and the build passes.
- **Beyond the five findings:**
  - an imported item's first-write time is now 0, so history that was imported and then edited still goes with a delete;
  - one contract test writes its "before" walk before the delete, as a real phone would. Its assertion is unchanged.
- **The lead read the diff:** m2 is unchanged, and nothing in it looks like a secret. The lead didn't re-run the gates; the reviewer does.

**The dry run is prepared, not run on production** (decision 23):
- It's one statement holding both migrations. It always ends by raising an error, so it can't commit, and it gives up if it can't get a lock within 3 s.
- **Rehearsed in PGlite** on top of the 20 live migrations: 14 of 14 checks pass, nothing is left behind, and it takes about 0.2 s. With one row-security line removed, exactly that check fails.
- **Order:** m2 can go live on its own, first. m2 alone, m2 then m1, and m1 alone all apply; erasing analytics and deleting history work wherever they exist.
- **What a rehearsal can't show:** whether production's roles and its real storage tables accept the changes.

**The designer started** on the analytics screens (R11), into `docs/designs/2026-12-20-analytics-screens.md`: the first-launch notice, the usage switch, the tester code row, and the wording of the "couldn't bring your walks over" line. They block the analytics wiring, and the pilot's first gate is 31 January 2027.

**Next:**
1. QA's verdict on `f66ac51`, then the merge into `feat/phase1-engagement`.
2. The reviewer's re-check of `26400b7..43c6b47`.
3. The production dry run (decision 23).
4. Fix pass 5, then its review.
5. The analytics screens, with any questions for you.

### Op 38 · 2026-12-20 · Sync re-check, pass 6

**The re-check.** Critical reviewer, on `feat/p0-sync` `c5a2d4c..26400b7`. Filed verbatim: `docs/reviews/2026-12-20-p0-sync-recheck-pass6.md`.

**Verdicts:**
- **The sync client:** fit to wire.
- **Analytics for about 10 people:** fit, once m2 is applied and the wiring and the iPhone check pass.
- **m1 and m2:** both fit for the lead's dry run.
- **The pg17 tests:** they prove what they claim. All five deliberate lock removals are caught.

**What it found:**
- All twelve pass-5 findings are met. The new tests fail on the old code.
- Nothing critical, high or medium.
- **Low:**
  - **P6-1:** a redeem whose answer was lost, retried after 24 h, shows a false "couldn't bring your walks" line. In m1, the expiry is checked before "already claimed by you".
  - **P6-2:** a double-tapped Add leaves the refusal line showing.
  - **P6-3:** after a delayed redeem, the moved walks wait as "saving".
  - **P6-4:** a wiring hazard: `redeemPending` without the guest store.
  - **P6-5:** a past walk logged offline after a delete elsewhere is removed.
- Production, read only, is unchanged: 20 migrations, no m1 or m2 objects.

**The lead's verification:** P6-1's order is in m1 (lines 295 and 298).

**The lead's calls:**
- P6-1 goes into m1 now, while it's still unapplied.
- P6-3 and P6-4 are fixed now, not left for the wiring.
- **P6-5: yes.** A record this device created is judged by when it was first written, so a walk logged after a delete stays. Legacy imports keep `startedAt`.
- The time-of-day unit test (`lib/google-mock.test.mjs:117`) fails at night on every branch, the live commit included. The fix-branch engineer pins its clock in fix pass 5.

**Next:**
1. The sync engineer's P6 fixes, tests first.
2. The reviewer's P6 probes.
3. The m1 and m2 dry run on production, which needs your yes.

### Op 37 · 2026-12-20 · The hours hotfix goes live (decision 22)

**What went live:** the deployed folder from 19 Dec, with only `routes.json` replaced by the fix. Two Boston Common stops now use the City park hours, 06:00–23:30.
- New Cloudflare version: `1294b643-27f9-4387-9e63-fbc2d4c0e3c1`, at 04:27 UTC.
- Undo point: version `f961c994-72e2-4b3c-9cf7-9d091e2a5c05`. Run `wrangler rollback f961c994-72e2-4b3c-9cf7-9d091e2a5c05`.

**Before deploying:**
- **Sign-in:** wrangler, already on this machine (4.176.0), is signed in. Nothing was installed.
- **A hazard caught.** A fresh git worktree has no `.env.local`. The first rebuild therefore lacked the Google key, the database address and three feature switches. Deploying it would have broken maps, accounts and features on the live site.
- **Rebuilding doesn't reproduce live exactly,** even with the settings file copied in:
  - two bundles differ by webpack module numbers;
  - the build adds `/dev` pages (as not-found pages) that the live site doesn't have.
- **So the lead used the exact live folder instead.**
  - The main checkout's `out/` matched live file for file: 67 identical. Three `.html` paths redirect to identical pages, and `_headers` is config.
  - The deploy copy differed from it only in `routes.json`.
  - The fix doesn't change `welcome-lines.json`.
- **The deploy script refused to run** unless those checks held.

**The deploy:** Cloudflare uploaded 1 changed file and kept 69.

**After deploying:**
- The live `routes.json` is byte-identical to the fix, with and without a cache-busting query.
- `cache-control` is `max-age=0, must-revalidate`, so browsers re-check it.
- The front page is unchanged.
- The live build's own hours check, run on the live data:
  - the holiday tree is open at 07:00, 16:00 and 19:00, closes soon at 22:00, and is closed at 23:45;
  - Freedom Trail Lite's first stop is open until 23:30.

**Afterwards:**
- Merged into `feat/phase1-engagement` (`2713f80`).
- The main checkout's `out/` got the same `routes.json`, so a redeploy of that folder can't undo the fix.

**Rule for future deploys:** build where `.env.local` exists (a worktree needs a copy). Before uploading, compare the build with the live site.

**Status:**
- **Developed:** yes.
- **Deployed:** yes.
- **Observed in the real world:** the live site serves the new data, checked by fetching it. Nobody was watched using it.
- **Proven valuable to users:** no.
- **Still open:** tapping either stop still opens the visitor centre's Google listing (L2, fix pass 5).

### Op 36 · 2026-12-19 · Mobbin research for the areas that had none (decision 21)

Two read-only researcher runs. The lead checked each against its transcript.

**The runs:**
- **Near screens (R11, R14, R12):** 22 Mobbin calls and no other outside tools. All 155 links come from its own results. Doc: `docs/research/2026-12-19-mobbin-analytics-fix-ui-sparse.md`.
- **Later journeys (R3, R4, R5, R6, R10):** 29 Mobbin calls, plus 2 web searches, 3 web fetches (refused with 403) and 2 PubMed calls. All 184 links come from its own results. Doc: `docs/research/2026-12-19-mobbin-later-journeys.md`.

**Spot checks of their code claims:** both match the code.
- `minutesLeft` gives 1230 at 00:30, 1080 at 03:00 and 60 at 20:30.
- A photo taken while the cameo is up is filed as that colour (`plan-detail.jsx:297`).

**What it changed now:** fix pass 5 takes in four things:
- the date on a past walk's page;
- naming what a delete removes;
- where you land after a delete;
- the popularity wording, which rests on one completion. Your Sky rule says "Do not create false social proof".

**Routed for later; nothing needs an answer now:**
- **Analytics UI**, to the designer with the wiring:
  - place it outside the Profile footer;
  - the switch's four states;
  - never "anonymous";
  - the code row's details.
- **R3**, to the next engineering batch after fix pass 5:
  - the night bug;
  - "Good for right now" only for a walk that's good;
  - Undo on "Not for me".
- **To the designer:**
  - R4's time words and the two ways out;
  - R10's cameo as an invitation, and the archive's honesty.
- **R6:** replay recorded traces before any design.

**Questions for you, raised when each journey is designed:**
- What "Right now" shows when nothing fits.
- What "Family" means.
- Whether a hard constraint (a dog, a pushchair, step-free) may filter.
- Whether the app may reorder a curated walk's stops.
- Undo instead of a confirm for removing a past walk. Decision 10 stands meanwhile.
- A sparse-area request, which would send a place.

**Questions for testers** are listed in both docs.

**Status:** developed nothing, deployed nothing, observed nothing in the real world, proven nothing valuable to users.

### Op 35 · 2026-12-19 · Sync pass-5 fixes

**The sync engineer's work** (`c5a2d4c..26400b7`, 9 commits):
- P5-1 to P5-12 are fixed. Each code fix has a test that failed first, and the reviewer's probes were re-run before and after.
- New real-client tests run supabase-js over a stub fetch for every call the clients make. The test fakes now behave like supabase-js.
- m1 and m2 changed in place again:
  - m1 refuses a `visited` or `skipped` that isn't a list;
  - m2's erasure takes the lock.

**The lead's check** (archive copy of `26400b7`):

| Check | Result |
|---|---|
| Worktree | clean |
| Secrets in the diff | 0 |
| App files changed | 0 |
| `npm test` | 584/584, plus hooks 7/7 |
| SQL tests | 192/192 in both orders |
| pg17 tests | 9/9, no server left |
| The erasure's lock | one advisory lock |

**Open from the engineer:**
- The refused-claim line (`CLAIM_REFUSED`) is a placeholder and needs the designer's words.
- The wiring must pass the guest store to `redeemPending`, or a claim retries forever. This is on the wiring list.

**Next:**
1. The reviewer's re-check (running).
2. The m1 and m2 dry runs, which need your yes.

### Op 34 · 2026-12-19 · Fix branch re-check pass 4; the hours hotfix; fix pass 5

**The re-check.** Critical reviewer, on `5c0fa02..f66ac51`. Filed verbatim: `docs/reviews/2026-12-19-p0-fixes-recheck-pass4.md`.
- **Verdict:** `f66ac51` can merge.
- Nothing critical or high. Every pass-3 finding is met, or met with a named residual.
- **Tests:** 302/302 plus 7/7. e2e passes 167/167 at the pinned time and at Monday noon. At other times, the only failures come from the tests' own clock assumptions.
- **New findings:**
  - **M1:** the holiday walk calls its tree closed at every hour.
  - **M2:** a past walk whose walk is gone can't be opened.
  - **M3:** Profile is cut off at 320 px with 200% text.
  - Low: L1–L6. Opinion: O1–O4.

**The lead's verification:**
- **M1 is live.**
  - The live site's `routes.json` is byte-identical to the live commit's.
  - That file gives the tree, and Freedom Trail Lite's Boston Common, the visitor centre's hours: 08:30–16:45.
  - The live build has the "is closed right now" line.
- Only one place id in the catalogue carries two sets of hours.
- The park's own place is already in the catalogue: `city_park`, used by two other Common stops. So L2 needs no live Google.
- The merge is clean. Only `lib/social.mjs` was touched on both sides, and it merges without conflict.

**The hotfix:** `hotfix/common-hours`, `7aa9275`, in `../Routable-hotfix`, cut from the live commit.
- **The change:** both stops get the City park rule, 06:00–23:30. Data only.
- **The live build's own hours check, Saturday:**
  - **The tree, before:** closed at 07:00, 16:00, 19:00, 22:00 and 23:45.
  - **The tree, after:** open at all of those except 23:45, and closing soon at 22:00.
  - **Freedom Trail Lite, after:** its first stop is open until 23:30. The walk still reads closed in the evening, because Granary, the Old State House and Faneuil Hall really are closed then.
- **Unit tests:** 268/269. The one failure ("a place closing within the hour says so") fails the same way on the untouched live commit.
- **The build** passes, and `out/routes.json` carries the fix.
- **Not deployed:** decision 22.

**The lead's calls on the reviewer's four questions:**
1. **Park hours for every stop on the Common:** yes, following Op 31.
2. **Repointing the two stops to the park:** no live Google is needed. The engineer checks stored data first.
3. **Photo cap:** stays per page load, as in Op 31. A per-tab cap goes with decision 13.
4. **A past walk whose walk is gone:** it opens a simple view, under decision 10.

**The merge** still waits for QA's last check, as Op 31 set. QA has resumed on `f66ac51` from its own archive copy.

**Sent to the engineer, fix pass 5:**
- M1's merge, plus a test that one place never carries two sets of hours;
- the popularity wording;
- the delete wording, and where a delete lands;
- M2, O1, M3, L1, L3 and O3;
- the storage wording;
- L6;
- O2, with DESIGN.md's exceptions;
- L2, if it's safe.

**Not in this pass:**
- L5 and O4;
- whether "Get directions" starts a walk, which the engineer reports on only;
- the "Modify" wording, which goes to testers.

### Op 33 · 2026-12-19 · Sync review, pass 5: the sync client, its follow-ups and F17

- **Critical reviewer** (`feat/p0-sync`, `2bc65a3..c5a2d4c`, read-only, from an archive copy). Filed verbatim: `docs/reviews/2026-12-19-p0-sync-review-pass5.md`.
- **Verdicts:**
  - **Sync client:** fit to wire after five fixes, each tested first (P5-1, P5-3, P5-5, P5-7, P5-8), plus one decision (P5-4).
  - **Analytics wiring** (R11, part B): an engineer is on plan commits 2 to 10, on `feat/p0-sync` (Op 55). Then review, QA, and the production steps, each with your yes.
  - **m2:** yes, after one added line (P5-2) and the lead's dry run.
  - **m1:** yes, after the dry run, applied with the wiring (Op 17).
  - **The pg17 tests:** they prove the per-account ordering and the per-caller lock. Each lock the reviewer removed failed its test.
  - **The shared pools:** acceptable without a lock for the pilot.
  - Production was checked read-only: 20 migrations, no m1 or m2 objects, Postgres 17.12.
- **Pass-4 items:** 11 met, and P4-2 partly met (its remaining parts are P5-1, P5-2 and P5-6). The reviewer confirmed the new tests fail on the old code.
- **New findings:** none critical.
  - **High, P5-1:** with the real supabase-js client, a guest with no session who deletes their history gets an exception after the local delete. The analytics erasure never runs. The test fakes hid this.
  - **Medium:**
    - P5-2: the erasure doesn't take the `log_events` lock, so a batch in flight survives it;
    - P5-3: the claim moves walks before the redeem lands, and a 429 strands them with "synced" shown;
    - P5-4: a walk in progress at a delete on another device, but finished offline before this phone heard about it, is deleted;
    - P5-5: a malformed set field stalls a device's sync for good and shows "offline".
  - **Low:**
    - P5-6: a kept walk's events go out during the pause;
    - P5-7: a list with the same name is duplicated;
    - P5-8: a setting is skipped after a reset;
    - P5-9: the weekly full pull and `unsaved()` aren't built;
    - P5-10: two spots where the docs have drifted from the code.
- **The lead's verification:**
  - **P5-1:** the real client's `rpc()` result has `then` but no `catch`.
  - **P5-2:** `forget_my_analytics` takes no advisory lock.
- **The lead's calls:**
  - **P5-4:** "in progress" means at the time of the delete. This is decision 10, item 6, which you approved as the designer recommended (durability §9.4, step 7). A walk that ended at or after the delete is kept, with its memories and photos.
  - **P5-2:** the lock goes into m2 before it's applied.
  - **Pools:** accepted without a lock for the pilot. The 20,000-event alarm stays and goes into the rollout table.
  - **P5-9:** the weekly full pull comes out of the spec, because the pg17 tests carry the rule. We revisit if the pilot shows drift. `unsaved()` gets built with the wiring.
  - P5-11 (one retry rule) goes into P5-3's fix.
- **Sent to the sync engineer:** all of the above, tests first, with real-client tests and fakes that behave like the real client.
- **Next:**
  1. The engineer's fixes.
  2. The reviewer re-runs its saved probes.
  3. The m2 dry run, which needs your yes, as do m1 and any deploy.

### Op 32 · 2026-12-19 · Mobbin usage audit (your request)

- **Asked:** an audit of actual Mobbin use across the Super Plan operation, journey by journey. It had to separate Mobbin from web research, prior knowledge and inference. The lead built it from the transcripts while the builds went on; nothing was stopped or restarted.
- **Output:** `docs/reviews/2026-12-19-mobbin-usage-audit.md`.
- **Findings:**
  - **57 Mobbin calls in all.**
    - 8 by the lead in session 1, before the team existed.
    - 49 by four agent runs in session 2: the researcher twice and the designer twice.
    - None by the lead in session 2, the engineers, the reviewers or QA.
  - **Screens seen:** 529 of the 864 screens listed came back as preview images (61%). Nobody opened full-size screens.
  - **Links:** all 105 Mobbin links in the team's docs match results returned to the agent that wrote the doc.
  - **What's live:** two Mobbin-informed changes, phase 0's walking framing with the Next turn placement, and Next up. Everything else is specified, or built on unmerged branches.
  - **No Mobbin research at all:** R3, R4, R5, R6, R10, R11's screens, R12, and the fix branch's UI changes.
- **Corrections made:**
  - R13's row in the register.
  - A dated note in the durability spec §3: its flows were "complete" but were in fact seen in part, 183 of 299 screens.
  - A dated note in the journey research's Discovery section: the live count and removable chips it proposed were already built.
  - The Super Plan's four Mobbin links are your research. The team opened one of them.
- **Proposed:** decision 21.

### Op 31 · 2026-12-19 · Fix pass 4 on `fix/p0-integrity`

- **Engineer** (`5c0fa02..f66ac51`, 19 commits, one per item, tests first). Nothing pushed, mock-only, QA's `e2e/qa-p0-*` files untouched.
  - **QA's items:**
    - K1 (`8f91a8e`);
    - the focus after a keyboard delete (`731166f`);
    - D6 (`04703d2`);
    - O6 (`fa117f6`): the deletion marker is written before the server delete;
    - O7 (`e5b151b`);
    - O4 (`b7df39d`);
    - a link's failure line that now stays (`f5aeee2`).
  - **The reviewer's items:**
    - P3-1 (`9362d24`): deleting a saved walk keeps the walks you took on it;
    - P3-2 (`8c26be8`): Boston Common is open 06:00–23:30 every day, from the City of Boston's park rules. Only hours changed;
    - the evening and early-morning tests (`2e97634`);
    - P3-3 (`0707adb`): at most 12 list-card photos per page load, in production too. Discover now costs $0.288 at noon, 07:00 and 22:00, and for the whole list;
    - P3-8 (`f4ff2a7`);
    - P3-4 (`8fc2cc2`): a past walk gets Modify, Walk it again, and a quiet "Remove from your history";
    - P3-5 (`b402f84`), P3-7 (`1c80226`), P3-9 (`9ca3203`) and P3-10 (`d8faf36`);
    - random ids (`b0c1cb9`);
    - the N2 residual (`f66ac51`).
  - **Known limits, per the engineer:**
    - "Charlestown" breaks mid-word at 320 px and 200% text;
    - deleting a saved walk still drops it from ranking and favourites;
    - in live mode, the place profile still shows the visitor centre's Google hours;
    - the photo cap is per page load;
    - on a past walk, "Get directions" still starts the walk;
    - two Profile items run 34 px past the edge at 320 px and 200% text.
- **The lead's verification** on a clean copy of `f66ac51`:
  - clean tree, secret scan 0, QA's files unchanged;
  - `npm test` 302/302, plus hooks 7/7;
  - `public/routes.json` changes 28 values, all of them `hour` or `minute`.
- **Reported by the engineer only:** the build passes, and `npm run e2e` gives 167/167 in 2.3 min.
- **The lead's calls on the engineer's questions:**
  - **Boston Common's hours:** keep the City's rule, the official source. Repointing the stop to the park's own place needs a billed live Google route regeneration. It isn't needed now, and would need your yes.
  - **Discover cost:** keep the 12-photo cap as a guard under the $0.30 ceiling. Going further is decision 13.
  - **Deleting a saved walk** keeps the walks taken on it. That was already decided in Op 28, under decision 10.
  - **Merge:** the lead merges after the re-check and QA's last check. Pushing needs your yes.
- **Next:** the critical reviewer re-checks `5c0fa02..f66ac51` (running), then QA's last check, then the merge.

### Op 30 · 2026-12-19 · Sync follow-ups, and F17: concurrency tests on a real Postgres 17.12

- **Sync engineer** (`feat/p0-sync`, `a7a1eaf..c5a2d4c`, 4 commits, tests first). Nothing pushed, no production access.
  - **`64412b2`:** a slow save is never a failure.
    - A new `slow` state shows "Saved on this phone. Still saving to your account…" from 3 s.
    - `failed` needs three failed attempts, and time alone never sets it.
  - **`41fb6fb`:** enrolled codes skip the visitor pool too (m2, edited in place). The cap is the code's own 3,000 a day, else the visitors' 10,000, else the guests' 30,000.
  - **`b532871`:** the device learns server time from each put (m1, edited in place).
    - `put_profile_items` returns `server_now` on every row.
    - The `Date` header still wins when the browser can read it. With no offset learned, the device's clock is used as it is.
    - Contract test T5c was restructured, and is stricter: an item made before the reset goes, and one made after it lands.
  - **`c5a2d4c`:** F17 (decision 20).
    - **Folder:** `supabase/pg17/`, with its own package file and lock:
      - embedded-postgres 17.12.0-beta.19 and pg 8.23.1;
      - 24 packages, all from registry.npmjs.org, each with a sha512 hash.
    - **Root changes:** only the `test:pg17` script, plus a `.gitignore` entry for the nested `node_modules`.
    - **Install:** with `--ignore-scripts` and a scratch npm cache.
      - 124.1 MB downloaded, of which the binary is 119.3 MB; 313 MB on disk.
      - The binary reports 17.12.
      - The install script only makes links from a list, which is empty on darwin-arm64, so it wasn't run.
    - **Tests:** 7/7, three runs. Each of six deliberate breaks fails its case. The trigger's lock is a backstop that no case can show on its own.
  - **Measured:** 8 simultaneous calls with 50 events left in a pool went 350 over. The worst case is (calls − 1) × min(left, 100). m2 and the analytics spec record this as a known limit.
- **The lead's verification** on a clean copy of `c5a2d4c`:
  - clean tree, stash 0, no `app/` file changed, no binaries;
  - the secret scan's two hits are the role name `service_role` in the test harness;
  - `npm test` 568/568, plus hooks 7/7;
  - SQL 191/191 in file order and in production order;
  - `npm run test:pg17` 7/7, with no server left afterwards.
- **Reported by the engineer only:**
  - the build passes;
  - e2e on port 3411 with a fake Supabase: 43 passed, 4 failed.
    - Three are the time-of-day checks, which the fix branch's evening tests fix.
    - The fourth, the share-revoked spec, passed 3/3 on its own, so it's a flake.
- **The lead's calls:**
  - The question of the pools going over goes to the reviewer first: accept it for a pilot of about 10 people, or lock each pool.
  - m1 and m2 are still unapplied. Applying them needs your yes, after the review and a dry run.
- **Next:** the critical reviewer reviews `2bc65a3..c5a2d4c` (running). It's the first review of the sync client.

### Op 29 · 2026-12-19 · Sync client (device side) and the analytics review's fixes

- **Sync engineer** (`feat/p0-sync`, `2bc65a3..a7a1eaf`, 15 commits, tests first).
  - **The device side of sync (spec §5–§8)**, in five new files:
    - `lib/items.mjs`: the legacy mapping both ways, the view diff and the merge;
    - `lib/item-store.mjs`: the per-owner store and outbox;
    - `lib/sync.mjs`: the cycle, outcomes, state, retries, tabs, a reset heard later, the delete, and the walk-log and file queues;
    - `lib/legacy-import.mjs`;
    - `lib/guest-claim.mjs`.

    Nothing in `app/` imports them yet. A contract test runs them against the real m1 functions in PGlite (21 checks, both migration orders). Of 43 deliberate breaks, the tests caught all 43.
  - **One refinement to the spec:** a reset keeps only the walk in progress that belongs to this device. A walk running on another phone comes back when that phone hears the reset.
  - **All twelve items from the review (Op 27) are fixed,** each with a test that failed first:
    - switching off sends only `analytics_off`;
    - `forgetQueued` clears the queue before an erasure, including a batch in flight;
    - a refused link is retried;
    - no guest is made around a sign-in;
    - codes are exactly 10 letters, with an `unknown_codes` view;
    - walk ids pass an allow-list;
    - enrolled testers skip the guest pool, with 3,000 events a day per code and an alarm above 20,000 events in a day;
    - people per code are guests and accounts, and the dry run opens the link as a visitor. The expected rows were written before the run: per code T1 1, T4 2, T8 2, and the gate's all-traffic people rise from 21 to 26;
    - a per-caller lock in `log_events`;
    - "forgeable" where the numbers are read;
    - the wording for decision 19 and for pseudonymous walk ids.
- **The lead's verification** on a clean copy of `a7a1eaf`:
  - clean tree, stash 0, secret scan 0, no `app/` file changed;
  - `npm test` 565/565, plus hooks 7/7;
  - SQL 190/190 in file order and in production order.
  - The engineer reports a passing build and e2e 44/47. The 3 failures depend on the time of day: `next-up`, and two "Good for right now" checks run at 21:25.
- **A test hazard the engineer found, and its impact.** On `feat/phase1-engagement` and `feat/p0-sync`, Playwright reuses any server already on port 3000. The main checkout's dev server has been running there since 10:30, so a worktree's e2e run could have tested the main checkout's code instead of its own.
  - **No result we relied on was affected:**
    - the fix branch already uses its own port (3197) and never reuses a server;
    - QA and the reviewers ran their own servers on their own ports;
    - the sync branch serves the same app as the main checkout. `feat/phase1-engagement` has no changes to `app/`, `lib/`, `e2e/` or `public/` since the sync branch's base, nothing is uncommitted, and nothing in `app/` imports the sync branch's new files.
  - The fix branch's setting reaches both branches with the merge. Until then, agents pass their own port.
- **The lead's calls on the engineer's questions.**
  - **Accepted as built:**
    - `forgetAnalytics` as its own hook, because `onReset` fires after the server call, which is too late;
    - only this device's walk in progress survives a reset;
    - on a device that never synced, a reset deletes imported items other than walks, because the reset's scope (the designer's 4A) covers them;
    - walk-log refusals that can never change are dropped, while 401, 408, 429, server errors and network failures are retried;
    - the database's tester check stays wider than the device's, since no real device can send another shape;
    - a placeholder for the too-big refusal until the designer writes it.
  - **Changed:**
    - **"Failed" only after 3 failed attempts, never on time alone.** From 3 s, the person sees the calm still-saving line, as validated on the fix branch (N9). A 3-second timer would show a false failure on a slow network, which N1 and N9 removed.
    - **Enrolled codes also skip the 10,000 visitor pool,** within the same 3,000 events a day per code, because a tester's first link open is a visitor event.
    - **Server time without the `Date` header.** The lead checked the gateway's reply to a browser origin (no key, a 401). It allows any origin but exposes no headers. A reply from the database API itself wasn't checked, because that needs the key.
      - **Why it matters:** if browsers can't read `Date`, no device ever learns its offset, so a reset heard later would never delete what an offline phone made before it. That's a failure on every device, not an edge case.
      - **The change:** learn the offset from server time in each successful save's reply, and use the device clock as it is when no offset is known yet.
      - The two-device check against real Supabase shows which source is used.
  - **F17:** decision 20, the engineer's recommended option plus the lead's condition. It waits on you.
- **Next:**
  1. The engineer makes the three changes, tests first.
  2. The critical reviewer reviews `2bc65a3..HEAD`, which covers the sync client and the analytics fixes, before any wiring.
  3. m2's production dry run follows that review.
- **Fix pass 4 so far** (`fix/p0-integrity`, 11 commits since `5c0fa02`): K1, the focus after a delete, D6, P3-1, O6, a link's failure line that stays, O7, O4, P3-2, P3-3 and the evening tests. Still to do: P3-4, P3-5, P3-7 to P3-10, the random ids and the N2 residual.

### Op 28 · 2026-12-19 · Re-check of fix pass 3

- **Critical reviewer** (`fix/p0-integrity`, `a52efc4..685e13d` plus QA's `5c0fa02`). Filed verbatim: `docs/reviews/2026-12-19-p0-fixes-recheck-pass3.md`.
  - **Verdict: merge after one small fix (P3-1).** Every item in the brief is met, or met with a named residual.
  - **Status of earlier items:**
    - **Met:**
      - the reviewer's own N1, N3–N5, N7–N9, N12, X1 and X2;
      - QA's D1, D3 (QA's case), D4, T3 and O1–O3;
      - the lead's calls.
    - **Partly met:** N2 for recorded stats only; N10 (see P3-8).
    - **Deferred and no worse:** N11, O4 and L3.
  - **Delete walk at the end of the page:** accepted. Reaching it takes a scroll, but ending a detail page with its destructive action is a familiar pattern.
  - **The pinned clock hides two real bugs.** Real-clock runs: 125/125 at noon on Saturday and Monday, 116–120 of 125 at 07:00, 17:30 and 22:00.
    - The flagship Freedom Trail Lite says Boston Common is closed outside 08:30–16:45, because its stop carries the Visitor Information Center's hours (P3-2).
    - The discover journey costs $0.312 at 07:00 and 22:00, over its $0.30 ceiling (P3-3).
  - **New findings:**
    - **P3-1 (High):** deleting a saved walk also erases every walk you took on it from your history. For an account, the loss syncs everywhere. X1 made this reachable.
    - **P3-4:** a past walk opened from Profile has a red "Delete walk" as its main action and no Start walk. The same words mean something different on the saved walk's page.
    - **P3-5:** right after Save, the address bar still shows the original walk.
    - **P3-6 (QA's D6):** your own walk's link on a fresh browser never recovers.
    - **P3-7:** a friend's link that fails mid-walk shows no message on screen.
    - **P3-8:** Pick a place walks inherit the previous walk's origin (analytics only).
    - **P3-9:** the profile picture refusal still lands off-screen at 320.
    - **P3-10:** on desktop the confirm sits 4 px under the bar.
    - **Ids built from `Date.now()`** leak the time of day into analytics (F8), and they collide under the pinned clock.
  - **Scores (0–4):**
    - reliability 2;
    - accessibility 3;
    - visual 3;
    - decision quality 2;
    - emotional clarity 2;
    - privacy, cost and performance 3.
- **The lead's calls:**
  - **P3-1:** deleting a saved walk always keeps the walks you took on it. Fix pass 4 does this first, test first. The reviewer framed it as a question for you, but silently losing someone's history is never right.
  - **P3-2:** the Boston Common stop gets the park's hours, from a public source, not the visitor centre's. The engineer lists any other stop whose hours conflict across plans. Whether Google's hours may be stored at all is still decision 13.
  - **P3-3:** the discover journey stays within $0.30 at every hour, because it never loads more than 12 cards' details and photos. Decision 13 (no Google photos on the list) would remove most of the cost.
  - **Evening and early-morning tests:** the flagship walk can be started, and discover stays within budget at its worst hour.
  - **Also in fix pass 4:**
    - P3-4: a past walk's main action becomes Walk it again, and its delete says what it deletes;
    - P3-5, P3-7, P3-8, P3-9 and P3-10;
    - `crypto.randomUUID()` instead of ids built from `Date.now()`.
  - **Then:** the reviewer gives fix pass 4 a last check, and the branch merges.

### Op 27 · 2026-12-19 · Review of the analytics client module and the re-check's fixes

- **Critical reviewer** (`feat/p0-sync`, `b9e28bc..2bc65a3`). Filed verbatim: `docs/reviews/2026-12-19-p0-sync-review-pass4.md`.
  - **Verdict:**
    - m2 is ready to apply, subject to the lead's production dry run. P4-3 and P4-4 should be folded in first.
    - The client module is ready to wire after four small changes (P4-2, P4-5, P4-6 and P4-7) and the lead's call on P4-1.
    - Before testers: P4-1 to P4-4 and P4-7, a realistic dry run, and an e2e of the wiring.
  - **Earlier findings:**
    - Met: H1, M1–M4, decision 19, L1–L3, L6, the codes and the cap rename.
    - Partly met: L4 (P4-5) and L5 (P4-10).
  - **New findings.** None is critical or high.
    - **P4-1:** switching off still sends everything queued before the switch.
    - **P4-2:** the module can't clear its own queue, and erasure needs it to.
    - **P4-3:** anyone could fill the 30,000 guest pool on purpose. Testers' walks would then be capped, and the size alarm wouldn't trip.
    - **P4-4:** "people per code" counts the browser that opened the link as a second person, so every tester would look like a forwarded code.
    - **Low (P4-5 to P4-10):**
      - the browser link isn't retried after a refusal;
      - a guest can be created during sign-in;
      - code entry is too loose;
      - decision 19's wording;
      - parallel calls can overshoot the caps;
      - the forgeable labels are only in the spec.
    - **Opinion:**
      - P4-11: walk ids pass a deny-list, not an allow-list.
      - P4-12: hashed walk ids can be reversed with a list of candidate places.
  - **Scores (0–4):**
    - reliability: 3;
    - decision quality: 3;
    - emotional clarity and agency: 2;
    - privacy, cost and performance: 3.

    There's no UI in range, so accessibility and visual design weren't scored.
- **The lead's calls:**
  - **P4-1:** switching off drops what's queued and sends only the "analytics off" note, which keeps the switch's promise.
  - **P4-3:** events carrying an enrolled tester code skip the shared guest pool. Each code gets its own cap of 3,000 a day, so a leaked code can't reopen the volume gap. The daily check also raises an alarm above 20,000 events in a day.
  - **P4-4:** "people per code" counts guests and accounts only. The dry run's link opens are re-seeded as visitor events, and the expected rows are worked out from the rule before the run.
  - **P4-7:** code entry accepts exactly 10 letters. A view lists unknown codes, with no names, so typos can be matched.
  - **P4-8:** the memo's decision 19 bullet said "browser". The rule as decided ("someone who has used the code") and as built counts guests and accounts, and the memo now says so. Signing out clears the code, so a shared browser can't pass it to the next person. This is the cautious reading.
  - **P4-2, P4-5, P4-6, P4-9, P4-10 and P4-11:** fixed as the reviewer directs. P4-9's lock gets its real test on Postgres with F17.
  - **P4-12:** privacy wording never implies the team can't tell which places a custom walk visited.
- **Now:** the sync engineer takes these after the sync client module it's building, tests first. m2 still goes live just before analytics is switched on, after its dry run.

### Op 26 · 2026-12-19 · QA of fix pass 3

- **QA** (`fix/p0-integrity` at `5c0fa02`). Filed verbatim: `docs/reviews/2026-12-19-qa-p0-fixes-pass3.md`. All results are mocked.
  - **Verdict:**
    - Internal use: ready.
    - Closed beta: no QA blockers left. It still needs a real-iPhone pass and a two-device check against real Supabase.
  - **QA's two assertion changes** follow the lead's N9 and O3 calls (`5c0fa02`); nothing else changed in QA's tests.
  - **Fixed:**
    - D1–D5, T1–T3, N9, O1, O3 and O5.
    - D1: 108 of 108 link loads opened the right walk, up from 40 of 40 failing for `?share`.
    - T1 and T2: the clock-pinned flows also pass at 20:30 and at 06:30, 54/54 each.
  - **New:**
    - **K1 (accessibility, from the new Delete placement):** with a keyboard, Delete walk and its confirm sit under the plan bar at 390 and at 320 with 200% text. Touch is fine.
    - **D6:** your own walk's link on a fresh browser shows "doesn't match" before the account's walks arrive. This was the engineer's known limit on D3.
    - **Focus after a keyboard delete** falls to the page body.
  - **Older:**
    - **O6:** an instant reload after Delete brings the walk back (1 in 4 tries).
    - **O7:** at 175% text and above, the list header is wider than a 320 screen and pushes the tab bar out of view.
    - **O4:** the title still runs under the share and heart buttons at 200%.
  - **Counts:** `npm test` 300 + 7; build OK; e2e 125/125 twice (18:29 and 20:41).
- **The lead's calls:**
  - **Fix pass 4, now, on the same branch,** covering:
    - K1 and the focus after a delete;
    - D6 and O6;
    - O7 and O4. This replaces Op 19's plan to leave O4 for R14: both are small wraps at large text, and O7 hides the tab bar.
  - **The reviewer's findings** join fix pass 4 when they arrive. Then a last check, and the merge.
  - **QA's question of whether K1 and O7 block the closed beta** goes away, because both are fixed now.
  - **The real-iPhone pass and the two-device check against real Supabase** go on the closed-beta list. The Supabase check needs your yes when it comes.

### Op 25 · 2026-12-19 · Sync branch: the analytics client module and the re-check's fixes

- **Engineer** (`feat/p0-sync`, `b9e28bc..2bc65a3`, 10 commits), tests first.
  - **The analytics client module** (`lib/analytics.mjs`, `553031a`). Nothing in the app uses it yet.
    - It's off unless `NEXT_PUBLIC_ANALYTICS=on`.
    - It keeps an install id and reads the tester and internal flags once from the link.
    - It handles re-entering a code in Profile.
    - Each event is stamped with its owner. The queue flushes at start, when the phone comes online, when the page is hidden, and every 30 s.
    - Every server outcome is handled. Events more than 7 days old are dropped, and `analytics_off` is sent last.
    - A contract test runs every event shape it can build through the real `log_events`.
  - **Client fixes:**
    - M3: a walk recorded before a guest session goes to the guest that the walk's start creates, never to an account.
    - M4: hashed walk ids use letters only. 900 of them sent through the real `log_events` were all inserted.
    - L4: the browser is linked on any session that isn't a guest's.
    - L6: resets always pass the install.
  - **The database (m2, still unapplied):**
    - H1: the memo's "unprompted", in one view that every metric shares.
    - Decision 19, with the enrolment-day floor.
    - M1: no erasure rows for visitors.
    - M2: 300 events a day per guest session, plus a 30,000 daily pool for all guests.
    - L1: final from the 8th day, and the gate from 8 February.
    - L3: code entries, and people and browsers per code.
    - L5 and L6.
  - **New dry-run cases:**
    - the reviewer's C, D and E;
    - prompts on the same day as the first walk, and on the same day as the start;
    - a walk before enrolment.

    The tester count of "started a different walk" was 10 and 11 under the old 7-day rule. It's 8 and 9 under the memo's.
  - **Tester codes** are 10 random lowercase letters, and the database enforces it. `scripts/tester-codes.mjs` makes them.
  - **The cap's file** is renamed to production's version, byte for byte the same as on `feat/phase1-engagement`. The suites also run in production's order.
  - **The engineer's counts:**
    - SQL 165/165 in both orders; client 29/29; `npm test` 464 + 7; build OK.
    - e2e 46 of 47. The one failure is `next-up.spec`, which depends on the time of day: after 6:30 pm, "today" drops out of the day picker. No app file changed on this branch.
- **The lead's checks:**
  - 10 commits on a clean tree, with no stash left and no secrets in the diff.
  - On a clean copy of `2bc65a3`:
    - SQL 165/165 in file order;
    - 165/165 in production's order;
    - the client's tests 29/29.
  - The cap file is identical on both branches (blob `117b011`).
  - Fix pass 3 pins the page clock in `e2e/test.mjs`. All 20 test files use it, `next-up.spec` included, so that failure goes once the branches meet.
- **The lead's calls:**
  - **The `walk_events` gap stays open for now.** Guests aren't pooled there, so many guests from one address could still add about 59 MB a day.
    - It's accepted until the analytics client ships. Then the app stops writing `walk_events`, and inserting into it is switched off, as a production change with its own yes.
    - The daily size check starts when testers do.
  - **m2's production dry run happens at apply time,** just before analytics is switched on, because m2 may still change after the review.
- **Now:** the sync reviewer reviews `b9e28bc..2bc65a3`, including the whole client module.
- **For you:** check the hourly limit on new guest accounts, in Supabase under Authentication, then Rate Limits. The default is 30 per hour per address.

### Op 24 · 2026-12-19 · Fix pass 3 done; re-check and QA started

- **Engineer** (`fix/p0-integrity`, `b8960ff..685e13d`, 9 commits, one per item or cluster), tests first. This covers the fixes from Ops 18 and 19:
  - the page clock is pinned in e2e (N6, T1, T2);
  - saving: a still-saving line, and "Couldn't reach your account yet." only after the tries fail, at about 9.5 s (N1, N9, D2);
  - links: a first signed-in load keeps `?walk` and `?share`, your own walks reopen, and the walk in progress is never hidden (D1, D3, N5);
  - a walk kept over a reload keeps its route numbers, heart and origin (N2, N3, N10);
  - a saved walk can be started: Start walk leads its bar, and Delete walk sits at the end of its page (X1);
  - large text: the toast, Resume and long names (N4, D5, the re-review's O1, N7);
  - photos:
    - the profile picture message names the file (D4, O3);
    - a refusal comes into view (QA O1);
    - thumbnails survive a remount (N8);
  - a guest's finish says "Saved in this browser only" (X2);
  - small items (N12, O5, T3).
- **The engineer's counts:**
  - `npm test` 300 + 7; build OK.
  - e2e: 122 of 125. The 3 failures are QA tests that still expect the behaviour the lead's N9 and O3 calls replaced.
  - All six of QA's defect marks are off.
- **The lead's checks:**
  - the 9 commits are on a clean tree, with no stash left and no secrets in the diff;
  - QA's files changed only by the six removed marks.
- **The lead's answers to the engineer's questions:**
  - **The Google route line in the 12-hour walk session:** allowed. The photo-and-cost research shows Routes coordinates may be kept for up to 30 days.
  - **Finished walks keep the route line for good, and it syncs.** That breaks the 30-day limit. It isn't new, and it joins R12 and decision 13 (replacing stored Google content).
  - **Delete walk at the end of the page (X1):** accepted for now; the re-check judges it.
  - **QA's two outdated assertions:** QA changes them and says so in its commit message.
  - **The guest finish wording:** stays until decision 8.
- **Limits the engineer reported:**
  - D3 on a fresh browser: a walk that exists only in the account shows "doesn't match" until the profile has loaded.
  - A past walk opened from history still shows Delete activity, with no Start walk.
  - QA's O4, the walk title running under the buttons at 200% text, stays with R14.
  - The engineer made one path-limited `git stash` by mistake and popped it at once. The stash list is empty.
- **Now:**
  - The critical reviewer re-checks `a52efc4..685e13d`.
  - QA updates its two assertions and re-runs everything.
  - The branch merges into `feat/phase1-engagement` only if both agree.

### Op 23 · 2026-12-19 · The `walk_events` daily cap, live in production (a production change with your yes)

- **Your yes:** "Yes, apply it" (19 Dec), to putting the cap live on its own, before m2.
- **Before:** production matched what was reviewed.
  - `walk_events` had 15 rows, at most 1 per person today, and no triggers.
  - The app's write (`recordWalkEvent` in `lib/profile-sync.mjs`) never sends `created_at` or `on_date`, so stamping the server's time changes nothing for it.
- **Applied:** `20261219190200_walk_events_daily_cap.sql` from `feat/p0-sync` (`b9e28bc`), without its begin and commit.
  - Supabase stamped it `20261219232505_walk_events_daily_cap`, so production now has 20 migrations.
  - The file is on this branch under that name, with the same content; the sync engineer renames theirs to match.
- **Checked in production:**
  - The trigger runs before each insert, row by row.
  - Its function has an empty search path and isn't security definer. Neither guests nor signed-in users can call it directly.
  - A check that always rolls back: 201 rows in one statement, all backdated to 2020, were refused at row 201. 200 rows passed the cap and failed only on the made-up user's foreign key.
  - There were still 15 rows afterwards.
- **Rollback:** `drop trigger walk_events_daily_cap on public.walk_events; drop function private.walk_events_daily_cap();`
- **Effect:**
  - A guest can no longer fill the database with one request: each person gets at most 200 walk records per Boston day, which is 100 walks.
  - People never see a refusal, because the app's write is fire-and-forget.
- **Not checked:**
  - Two inserts at the same moment near 200 can each get through.
  - Production's hourly limit on new guest accounts, which sets how fast many guests together could add rows.

### Op 22 · 2026-12-19 · Re-check of the sync fixes

- **Critical reviewer**, on `feat/p0-sync` `9895657..b9e28bc`. Filed verbatim: `docs/reviews/2026-12-19-p0-sync-recheck.md`.
  - **Verdict:**
    - The `walk_events` cap: ready to apply on its own.
    - m2: not yet. Fix M1 first, and decide M2's number.
    - Switching analytics on: not yet. It needs:
      - H1 and M5 settled in the memo, the SQL and the dry run;
      - M1 fixed;
      - M3 and M4 fixed in the client;
      - random tester codes;
      - the client reviewed;
      - m2's production dry run;
      - a check on a real iPhone.
  - **The four checks:**
    - A guest still becomes an account with nothing lost: met.
    - The dry run matches the SQL, but not the memo in two places (H1, M5).
    - `needs_session` stores nothing: met.
    - The anon key can grow the erasure table: not met (M1).
  - **Earlier findings:**
    - Met: F24–F29, F32 and F36–F39.
    - Partly met: F30, F31 and F35.
    - F34: met in the spec, except M3.
  - **New:**
    - H1: the database's "unprompted" uses a 7-day window the memo never decided. It can flip the 31 January answer either way.
    - M1: the publishable key can grow the erasure table without limit.
    - M2: one guest session can store about 0.76 MB a day.
    - M3: the client spec contradicts itself on walks recorded before a guest session exists.
    - M4: about 3% of hashed walk ids are refused, so those walks vanish.
    - M5: the database counts every walk by anyone who ever carried a code, but the memo's decision 17 bullet says walks without the code don't count. Codes like `pilot01` are also guessable.
    - L1: windows close, and the gate becomes final, one day early.
    - L2–L6: spec drift, no view for code entries, an upgrade may not link the browser, forgeable all-traffic and cost lines, and small edge cases.
  - **The engineer's decision 18 values:** each follows from the rule; the reviewer recomputed them by hand.
  - **Scores (0–4):**
    - reliability: 3 for the SQL, 2 for the client spec;
    - decision quality: 2;
    - privacy, cost and performance: 2.
- **The lead's calls:**
  - **H1:** the database follows the memo as written. Any team prompt after the first walk, by person or by code, makes later starts prompted, and a prompt on the same day counts. The memo doesn't change.
  - **M1:** no erasure rows for visitors without a session. A visitor is one browser, and it clears its own queue.
  - **M2:** 300 events a day per guest session, plus a shared daily pool of 30,000 for all guest sessions. A daily size check goes on the pilot's operations list.
  - **L1:** the gate's answer is final from 8 February, not 7. The memo is corrected; this was arithmetic, not a rule change.
  - **L5:** the forgeable all-traffic and cost lines are labelled as such. Google's billing page stays the source of truth for spend.
  - **Tester codes** are random, 10 lowercase letters. People and browsers per code show next to the gate.
  - **The cap** goes live on its own, first, with your yes. Today any guest can add unlimited rows to `walk_events` in one request, so this gap is open in production now. m2 goes live just before analytics is switched on, because nothing flows before then. Both follow the reviewer's advice, and they replace Op 20's plan to apply the two together.
  - **Same-day prompts** (with H1): dates carry no time of day, so any contact on the day of the first walk counts as a prompt. The message that sends a tester their link isn't one, and isn't written down. The memo's definition now says so.
  - **M3 and M4** went to the engineer first, because they land in the code being written.
- **Waiting on you:** a yes for the cap, and decision 19 (M5).

### Op 21 · 2026-12-19 · The `walk_events` cap and decision 18, built

- **Engineer** (`feat/p0-sync`, `39dfff7..b9e28bc`, 2 commits), tests first.
  - **The `walk_events` cap** (`04df31b`):
    - It's a separate migration, `20261219190200_walk_events_daily_cap.sql`.
    - At most 200 rows per person per Boston day, which is 100 walks. It counts by the server's clock, which it now sets itself.
    - A guest's bulk insert of 10,000 rows is refused whole, and the app's normal writes still go in.
    - Rollback is one line for the trigger and one for the function.
  - **Decision 18** (`b9e28bc`):
    - Events may arrive up to 7 days late, and windows close 7 days after they end.
    - Erasure records are kept 14 days.
    - The gate's breakdown columns are labelled as overlapping, and its reading says it's final from 7 February.
    - Every expected value that changed was worked out from the rule before the run; the commit message lists them. No O7 count changed.
  - **The engineer's counts:** SQL 150/150; `npm test` 419 + 7; build OK; e2e 47/47.
- **The lead's checks:**
  - The two commits are on a clean tree, with no secrets in the diff.
  - The SQL suites, re-run on a clean copy of `b9e28bc`: 150/150.
  - Read the cap migration. It counts a person's rows with their own permissions, so it needs a policy that lets them read those rows. Production has one ("own walk events: read"), and the test inserts as the same role.
- **Now:**
  - The reviewer's re-check covers `9895657..b9e28bc`.
  - The engineer starts the analytics client module (`lib/analytics.mjs`) in new files only. Wiring it into the app waits for the walking bar.
- **Production:** untouched.
  - The cap, m2 and later m1 each need your yes.
  - The cap and m2 can go together after the re-check.

### Op 20 · 2026-12-19 · Fixes for the sync re-review

- **Engineer** (`feat/p0-sync`, `9895657..39dfff7`, 4 commits). Both migrations were edited in place, with no new files.
  - The reviewer's scenarios became 22 checks. 21 failed first, with the reviewer's own numbers.
  - **Fixed:**
    - F24: counted per browser.
    - F25.
    - F26: one id per friend's walk, walk ids required, and no dependence on row order.
    - F27: a new outcome, `needs_session`, which the device keeps.
    - F28: erasures are recorded in `forget_my_analytics`, so m2 no longer needs m1.
    - F29: the browser that deleted keeps its own events from that day.
    - F30: events at most 2 days late, and a population column.
    - F31: every count has a maximum, and the props metrics read have listed values.
    - F32: `had_session`.
    - F35: a visitor cap of 10,000 events a day; guests can't link installs; an account links at most 20.
    - F37: only live items count.
    - Decision 17: `tester_code_entered`.
  - **O7:** the gate's dry run on 13 seeded tester codes matched every row written down before the first run. On the old migrations, the same timelines give 9 "different" walks instead of 7.
  - **Specs:**
    - F36's dry-run check.
    - F38's drift.
    - The client spec: one walk-id function with a stop-list hash; events held until a session exists; each event's owner stamped when it's recorded; one bad prop drops only itself.
  - **The engineer's counts:** SQL 141/141; `npm test` 410 + 7; build OK; e2e 47/47.
- **The lead's checks:**
  - Four commits on a clean tree, with no secrets in the diff.
  - The SQL suites re-run on a clean copy of `39dfff7`: 141/141.
- **The lead's calls:**
  - The `prompt` values (`next_up`, `finish_suggestion`, `guest_durability`) and the maximums stand. These are the app's own cues, which count. The team's prompts are logged separately, and they don't count.
  - Guests can't link installs: accepted. The reviewer checks that a guest can still become an account.
  - Today's `walk_events` table gets a daily cap per person, counted by the server's clock. It's a small separate migration, applied with m2. Once the analytics client ships, the app stops writing to that table.
  - The wording of the 20,000-row refusal goes to the designer with the sync client.
  - The anonymous-user cleanup waits until m2 is applied, then gets its own yes.
- **Waiting on you:** decision 18.

### Op 19 · 2026-12-19 · QA of fix pass 2

- **Quality engineer**, on `fix/p0-integrity` at `a52efc4`. Filed verbatim: `docs/reviews/2026-12-19-qa-p0-fixes.md`.
  - **All results are mocked:** mock Google, the fake Supabase and headless Chromium.
  - **Committed:** 43 QA tests (`a911020`, `b8960ff`), only in `e2e/qa-p0-*.spec.mjs`. Six are marked "expected to fail", each pinning a defect.
  - **Counts:**
    - `npm test`: 294/294, plus 7/7.
    - Build: OK.
    - e2e: 103 of 107 at 17:22. The 4 failures depend on the time of day (T1, T2).
  - **Pass:**
    - Resume after a reload: suggested walks, share links, signed in.
    - Clearing a session that can't come back.
    - The link-at-load race.
    - Resume first and on screen.
    - Saves and deletes by exact row.
    - Photo refusal at pick, with nothing written; numbered photo labels.
    - The 3-second finish line.
    - The copy, and dark danger contrast.
    - Toasts at 100% text.
    - The events sheet copy.
    - axe clean in 24 scans.
  - **Defects:**
    - D1: a first signed-in load can drop a `?walk` or `?share` link, because the guest planner strips it before the account's planner mounts. Already on the base branch.
    - D2: the same as the re-review's N1.
    - D3: reloading your own walk's page lands on the list, every time. Already on the base branch, and likely the most common form of F11.
    - D4: the profile picture copy still says "image".
    - D5: the same as N4.
    - T1 and T2: tests that depend on the hour (N6).
    - T3: the fake Supabase inserts a second profile row instead of updating it.
  - **Readiness:**
    - Internal use: ready.
    - Closed beta: not yet. It needs D2, D3, T1 and T2 fixed, and a check on a real iPhone that Safari hands over a JPEG now that HEIC isn't accepted.
- **The lead's checks:** QA's commits touch only its two spec files, and the worktree is clean.
- **The lead's calls:**
  - O3: the profile picture message names the file, like Log a walk.
  - O2: offline, the finish card keeps no Try again. Try again can't work offline, and the app retries by itself when the phone is back online.
  - O4 (the title runs under the share and heart buttons at 200%) goes with R14.
- **Fix pass 3, sent to the engineer:**
  - Op 18's list, plus D1, D3, D4, T3 and QA's O1 and O3.
  - QA's expected-to-fail marks come off as each fix lands, with no assertion changed.

### Op 18 · 2026-12-19 · Re-review of fix pass 2

- **Critical reviewer** (fresh context, read-only), on `fix/p0-integrity` `0df2207..a52efc4`. Filed verbatim: `docs/reviews/2026-12-19-p0-fixes-rereview.md`.
  - **Verdict: merge after one small fix (N1).**
    - 13 of the 16 claims are met.
    - Nothing it ran loses data.
    - With a fixed clock, all 64 tracked e2e tests pass.
  - **Met:** M1–M5, L1, L4, L5, F6, the events copy (R1.9) and P1–P3.
  - **Partly met:**
    - H2: walks restore, but a resumed walk records straight-line stats (N2), and its heart can save nothing (N3).
    - F3: no longer stuck, but see N1 and N9.
    - F9: fixed at 100% text, still cut at 150% and 200% (N4).
  - **New, high:** N1. An account's first finished walk briefly says "Couldn't reach your account. Try again" while the save is succeeding. It's a regression: the 3-second timer isn't re-armed when the first save starts.
  - **New, medium:**
    - N2: a resumed walk records a straight-line distance (0.9 mi instead of 1.2 in its run).
    - N3: the heart on a restored friend's walk saves nothing you can find.
  - **New, low:**
    - N4: the toast is still cut at large text.
    - N5: a failed share link mid-walk hides the walk in progress.
    - N6: e2e depends on the clock. Four tests fail after 16:45 Boston time.
    - N7: a long file name overflows at 200% text.
    - N8: dev only. Strict Mode revokes the photo previews.
    - N9: "Couldn't reach" shows while the save is still trying, and drops the spec's "yet".
    - N10: restored walks are logged as catalogue walks.
    - N11: the avatar refusal sits under the tab bar, another L3 case.
    - N12: cosmetic.
  - **Outside the range:**
    - X1: a saved walk can't be started. It has been that way since the first commit.
    - X2: guests' finish line says "this phone", not "this browser".
  - **Scores (0–4):**
    - reliability 3 (was 2);
    - accessibility 2;
    - visual 3 (was 2);
    - emotional clarity 2;
    - privacy, cost and performance 3.
- **The lead's checks:** read the code at `a52efc4` for N1, N3 and X1. Each cause is where the reviewer says it is.
- **The lead's calls:**
  - **One fix pass 3, after QA reports.** QA's findings go into the same pass, because editing the worktree now would disturb QA's run.
  - **Fix pass 3 takes** N1–N10, N12, X1, X2 and O1, tests first.
  - **N11 and L3 go with the walking bar,** which adds the bar-height variables.
  - **N9:** past 3 s with the request still in flight, a calm still-trying line with no Try again. "Couldn't reach your account yet." shows only once the attempts fail.
  - **X1:** Start walk becomes the main action on a saved walk, and Delete stays one tap away.
  - **O2** (Resume is first in focus order but on the right visually) stays as it is.
  - **Then** the reviewer re-checks only the fixes, QA re-runs, and the branch merges.

### Op 17 · 2026-12-19 · Re-review of the sync SQL fixes

- **Critical reviewer** (fresh context, read-only), on `feat/p0-sync` `8633480..9895657`. Filed verbatim: `docs/reviews/2026-12-19-p0-sync-rereview.md`.
  - **Verdict:**
    - m1 (`profile_items`) could be applied, after one more dry-run check (F36).
    - m2 (`analytics_events`): not as written. F24–F28 and F30–F32 get fixed in the same file first.
    - Switching analytics on: not yet. The client spec also needs revising, and the gate needs a dry run on seeded timelines (O7).
  - **Earlier findings:**
    - Met, each with a test that fails on `8633480`: F1 (for new rows), F2, F8 and F10.
    - Partly met: F3, F4, F6, F7, F12, F13, F16 and F23.
    - Met in the specs: F9, F11, F14, F15 and F19–F22.
    - Still untested: F17 (two sessions at once).
  - **New, high:**
    - F24: activation and social conversion count one guest as two people, so both read about 0.
    - F25: the gate misses a team prompt when the walk's start doesn't carry the tester code, giving a false "yes".
    - F26: one friend's walk has two ids, a missing id counts as a different walk, and the first-day pick is random.
    - F27: a walk started before its guest session exists is dropped. It's a side effect of the F4(a) fix.
    - F28: until the sync client ships, "Delete my walk history" doesn't stop another device's late events.
  - **New, medium:**
    - F29: a reset blanks its whole day.
    - F30: the north star has no enrolled-tester line, and free guest sessions can forge it.
    - F31: counts and several props are unchecked.
    - F32: the guest cleanup hands guests' walks to an account.
    - F33: tester codes live in storage Safari clears (untested).
    - F34: the queue isn't flushed before sign-in.
    - F35: the volume limits still leak.
  - **New, low:**
    - F36: m1 checks only new photo rows. Production has 1 row, which passes.
    - F37: the item cap counts deleted rows.
    - F38: spec drift, including manual linking stated as settled.
    - F39: gaps in the client spec.
  - **Scores (0–4):** reliability 2, decision quality 2, privacy, cost and performance 2. There's no UI in this range, so the UI scores weren't tested.
- **The lead's checks:** re-ran four of its scenarios (n1, n2, n6–n8, n7). The outputs match the reviewer's, so F24, F25, F27, F28, F29 and F30 reproduce.
- **The lead's calls:**
  - m1 stays unapplied until the sync client is ready. F37 changes it anyway, and an unapplied file can be edited without adding a second migration.
  - m2 waits for these fixes. Analytics switches on only after O7's dry run passes.
  - F24 is counted per install (the reviewer's O4).
  - F29 is fixed, not written into the memo as a blind day: the deleting install's own same-day events are kept.
  - F35: the visitor cap drops to pilot scale (about 10,000 events a day), and installs are capped per user.
  - The anonymous-user cleanup is held until F32 is fixed.
- **Sent to the engineer:**
  - the SQL fixes, tests first;
  - the spec drift;
  - the client-spec changes;
  - then O7's dry run, with the expected rows written down first.
- **Waiting on you:** decision 17.

### Op 16 · 2026-12-19 · SQL fixes from the spec review; both specs revised

- **Engineer** (`feat/p0-sync`, `8633480..2517734`, 8 commits). Each finding was ported as a failing test first.
  - **Fixed:**
    - **F1:** a trigger refuses photo paths outside the caller's own folders. The replayed attack reads 0 photos, deletes 0 and queues 0.
    - **F2:**
      - Guests can't write while `SYNC_GUESTS` is off.
      - A batch over 600 KB is refused.
      - Each account is capped at 5,000 items and 10 MB (the 10 MB is the engineer's own addition).
      - `log_events` caps each install at 1,000 events a day and each session at 2,000.
    - **F3:** a full visitor cap now answers `capped`, not `ignored`. Two calls take 27 ms instead of 1,333 ms (measured once).
    - **F4(a):** walk events without a session are refused, so invented walkers no longer move the north star.
    - **F6:** a guest's events stay the guest's. A claim moves only the chosen walks.
    - **F7:** events sent late after a reset are ignored.
    - **F8:** a run of 10 or more digits is refused.
    - **F10:** one bad item or event no longer fails the whole call.
  - **The decided rules, in SQL:**
    - F5: the north star's variants, and `walk_id` added to `walk_sessions`.
    - D4: the analytics-off note, with switching off counted as censored.
    - D3: tester codes with no names, `pilot_testers`, and `tester_prompts` (F13).
    - D2: `gate_2027_01_31`, counted per tester code and labelled "existence, not a rate".
    - F16: an optional `condition` token.
    - O1: the guard trigger is dropped.
    - Both specs revised. They now point at the migration files instead of copying SQL, which is how the copies drifted (F23).
  - **The engineer's test counts:** `npm test` went from 359 + 7 to 383 + 7. The SQL suites pass 114/114. Build OK and e2e 47/47 at `ccd5a0a`.
- **The lead's checks:**
  - The SQL suites at `2517734`, in a separate scratch copy: 114/114 on 17.5.
  - The manual-linking point is disputed between Supabase's two guides (decision 15). It's unsettled until tested.
- **Not done:** any client code (`lib/analytics.mjs`); F12's erasure tally; the F17 test with two connections at once, which needs a local Supabase stack or a paid branch; pruning.
- **Addendum** (`1080f9f`, `9895657`):
  - The walking bar's 10 events are in the allowlist, with a rule for each prop: an enum, or a whole number. The test failed first: 9 valid events were refused, and 4 bad values got through.
  - The lead accepted three renames against the bar spec's section 14, and edited the spec to match:
    - `minutes_away` replaces `minutes_since_end`;
    - `reload` covers a reopen;
    - a replace end is `reason: replaced`, with no `where`.
  - Sign-out now sends the queue first, under the session that's still valid (spec text).
  - The engineer's counts: SQL 115/115, `npm test` 384 + 7.
  - Follow-up: the older events' count props still accept any token.
- **Now:** the critical reviewer re-reviews `8633480..9895657`.
- **Production:** untouched. m1 and m2 are to be applied together, after review, with the user's yes.

### Op 15 · 2026-12-19 · Walking bar spec (decision 14)

- **Designer:** `docs/designs/2026-12-19-walking-bar.md`, with 64 assets (6.9 MB), committed as `1112619`.
  - **Method:** Design Arc, run by hand. The proposed CSS was injected into the running mock-Google app at 390, 320, 200% text, landscape and 1280, in light and dark. Supabase was blocked, :3000 wasn't used, and there was no device.
  - **Problems found in today's app:**
    - W1: no visible way out of the walk on a phone.
    - W3: a reload comes back as an ended walk.
    - W4: the End toast names the next stop, not the last one reached.
    - W9: at 320 with 200% text, the map panel is 374 px wide. That belongs to R14.
  - **Recommended:**
    - A navy bar above the tab bar on every screen except the walk, with Resume and End.
    - A calm ask in place of Start when another walk is on, which closes H1.
    - "← All walks" at the top of the walk.
    - Reopening goes back into the walk.
    - End from the bar grows into the same End ask.
  - The impeccable critique scored 31/40 in a single context. Its P1 and both P2s were fixed.
- **The lead's checks:**
  - Read sections 0, 9 and 11–15 against decision 14 and the review's findings.
  - Confirmed in the CSS that the bar's buttons carry their own inset. That's recorded as a design-check exception, as is the Harbor canvas colour.
  - No personal data in the spec.
- **The lead's calls:**
  - Line 2 reads "Walking to {stop}", which keeps the founder's word.
  - DESIGN.md changes 1–5 are accepted, applied in the build branch.
  - Durability changes 2–4 are accepted. Change 1 follows decision 16.
  - The section 14 events go into the analytics allowlist now.
- **Gaps:** no device; the bar is injected markup, not a build; the lobby and Directions paths weren't rendered; two tabs and sign-out mid-walk weren't exercised.
- **Waiting on you:** decision 16.

### Op 14 · 2026-12-19 · Fix pass 2 done; re-review and QA started

- **Engineer** (`fix/p0-integrity`): 13 commits, `0df2207..a52efc4`, 37 files, +746 / −100. Each fix came with a test that failed first. The engineer's report:
  - **Fixed:** M1, M2, M3, H2, L1, M4, M5 with L4, L5, F6, F9, F3, the events copy, and P1–P3.
  - **Test counts:** `npm test` went from 280 + 7 to 294 + 7. `npm run e2e` gives 64 passed, 0 failed, on the suite's own server. `npm run build` succeeds.
- **The lead's checks:**
  - `npm test` re-run: 294/294 and 7/7.
  - The tree is clean, with no tracked screenshot changes.
  - The diff holds no key and no production address.
  - `playwright.config.mjs` now starts its own server on :3197 against `https://e2e.supabase.invalid` with a fake key, and never reuses :3000. That closes the hazard of the suite hitting the founder's production-wired server.
- **Known limits** (from the engineer's report; not yet verified):
  - **Not done:** L2 (the lead's call); H1 (it comes with the walking bar); L3 (the tab bar covers the events sheet's buttons at 320 px); L6; older uploads.
  - **Not covered by any test:** the offline wording on the finish card; on a device, whether iOS hands over a JPEG instead of a HEIC.
  - **Restored walks** are drawn as straight lines between stops (marked `shortcut:` in the code).
  - **M1 edge case:** an old custom walk can still be deleted by title (marked `shortcut:`).
  - **F11, observed once:** a signed-in deep link to `/?walk=…` lands on the walk list. **QA found two causes (Op 19):** reloading your own walk's page always lands on the list (D3), and a first signed-in load can drop a `?walk` or `?share` link (D1). Both are in fix pass 3.
- **Now:** the critical reviewer re-reviews `0df2207..a52efc4` against its own findings, and the quality engineer runs the final verification and the affected journeys. Both are independent and run in parallel.

### Op 13 · 2026-12-19 · Independent review of the sync and analytics specs

- **Review:** `docs/reviews/2026-12-19-p0-specs-review.md`, committed verbatim (`170b27e`).
  - It covered the specs at `896029b` and the built migrations at `8633480`.
  - Everything ran on PGlite 0.3.16 (Postgres 17.5). Production saw aggregate SELECTs only.
- **Verdict:**
  - The sync core is sound: 48/48, 4/4 and 10/10 on 17.5, and D1–D10 and L1–L6 are closed at the SQL level.
  - **The profile_items migration must not reach production as written:**
    - F1: a guest can read and delete another person's logged-walk photos once a path is known.
    - F2: anonymous sessions can write without limit (53.1 MB in 4 calls), and the Free plan goes read-only at 500 MB.
  - **Before analytics is switched on:**
    - F3: the visitor cap can be exhausted.
    - F4: people can be invented in the metrics.
    - F5: decision 12's variants and the gate have no views.
    - F6: shared-browser attribution.
    - F7: erasure leaves data behind.
    - F8: time of day hides inside walk ids.
  - Medium and low: F9–F23.
  - Scores: reliability 2, relevance 1, privacy, cost and performance 1. UI isn't built, so it wasn't scored.
- **The lead's checks:**
  - Re-ran F1 (`attack-storage`) and F2 (`attack-exhaust`) on 17.5; both reproduce.
  - Supabase docs confirm F9. The built-in email only reaches the organisation's team addresses; converting a guest needs a verified email before a password; turning off "Confirm email" lets anyone claim an address they don't own.
- **Lead decisions** (each can be overruled):
  - **O1, adopted:** import the old profile backup once at deploy, revoke legacy writes then, and keep the table read-only for 90 days. No dual-read window.
  - **D5, from decision 10 ("the next person sees nothing"):** sign-out clears this browser completely, including walks a guest left on it and the saved guest session. The check lists those first. The legacy key is deleted after import.
  - **D6, from decision 10 ("immediately"):** the deleting device removes the files as soon as the reset succeeds. The queue and the lead's check catch what's left. No Edge Function unless the pilot shows leftovers.
  - **F11:** when a claimed guest item clashes with the account's, the account's row wins for plans, ranking and settings.
  - **O2, adopted:** analytics ships before the sync client.
- **Engineer, now, on `feat/p0-sync`, tests first:**
  - F1, F2 and F10;
  - then F3, F4(a), F6, the F7 backstops, the F8 backstop, and F5's variant views;
  - then both specs are revised.
- **Waiting on you:** decision 15 (D1, D2, D3, D4, D7).
- **Not checked:**
  - two database sessions at once (F17; needs a local Supabase stack or a branch, with your approval);
  - the gateway's request-size limits;
  - the SMTP and "Confirm email" settings, which aren't readable through SQL.

### Op 12 · 2026-12-19 · Independent review of `fix/p0-integrity`, and fix pass 2

- **Review:** `docs/reviews/2026-12-19-p0-fixes-review.md`, with its 21 screenshots, committed verbatim (`a8dd8ac`).
  - The reviewer used the real UI and real supabase-js against an in-memory fake backend; no request left the machine. It also used Playwright with mock Google, and a Chromium harness.
  - Nothing ran on a device, against live Google or against real Supabase.
- **Verdict:**
  - Uploads met: no EXIF, GPS or original file name in the bytes on the wire.
  - Exact deletion met for the reported defect, with two gaps, M1 and M2. A device-only walk can delete a same-titled saved walk's row; a never-cleared save cache can tie two walks to one row and show "Walk saved." when nothing was saved.
  - R7 partly met:
    - H1: Start on a linked walk silently ends the one in progress.
    - H2: suggested and shared-link walks can't be resumed after a reload.
  - No regressions against the base.
  - Medium findings:
    - M3: photos are checked after the walk row is written.
    - M4: at 320 px with 200% text, Resume is off-screen while "Start over" shows.
    - M5: a HEIC is accepted silently when picked.
  - Low: L1–L6.
  - Scores 2, 2, 2, n/a, 2, 3, each with evidence.
- **The lead's checks:** the code matches the stated causes of M1 (`lib/save-outing.mjs` title path), M2 (`savedOuting` never cleared) and H2 (`preview:` walks never stored for Resume). One compressed screenshot was inspected.
- **Old uploads** (production, read-only): exactly 2 files carry pre-fix names, 1 logged-walk photo (8.5 MB JPEG) and 1 avatar (124 KB) (decision 8).
- **Lead decisions:**
  - Keep 2048 px JPEG copies, not originals (avatars 512 px).
  - No in-browser HEIC converter for now. HEIC is refused when picked, with an actionable message, and the avatar input stops asking for HEIC. Check on a real iPhone before the pilot.
- **Fix pass 2 (engineer, in progress, `../Routable-p0-fixes`):**
  - Tests first, in this order: M1 and M2 (these block the merge), M3, H2, L1, M4, M5 with L4, L2, L5.
  - Then the designer's F3, F6 and F9, and the events copy.
  - Then e2e safety: stop overwriting tracked screenshots, and never reuse the founder's :3000 server, which points at production.
- **Waiting on you:** H1 with decision 14. **Later:** L3 (tab bar over content, R14), L6 (desktop notice placement, designer).

### Op 11 · 2026-12-19 · Sync and analytics SQL in the repo, tested on Postgres 17 (`feat/p0-sync`)

- **Agent:** engineer, in `../Routable-sync`. Six commits, `e68c8dc..8633480`, local only.
- **What changed:**
  - `supabase/tests/pglite.mjs` holds the Supabase stand-ins, and five `*.test.mjs` suites run under `npm test` on PGlite 0.3.16 (Postgres 17.5).
  - Two migrations carry provisional names: `20261219190000_profile_items.sql` and `20261219190100_analytics_events.sql`. Production stamps the real versions when they're applied.
  - Each migration was first committed exactly as specified, so the later fixes show as separate diffs.
- **Fixes, each with a test that failed first:**
  - **`interrupted` is dropped** from the walk status check (the lead's decision).
  - **The database refuses an event id that carries a time of day.** A new check requires the id's first 48 bits to be a whole day in milliseconds. Before the fix, ids at 13:37:12.345 and a random v4 id were both stored. The client must now send day-truncated v7 ids.
  - **"Delete my walk history" erases the person's analytics** in the same transaction (decision 12).
- **Postgres 17:**
  - The one failure on 17 was the test's own date read, which is now portable.
  - A test fails if PGlite ever stops reporting 17.x.
  - A sweep found no Postgres 18 or 19 features in either migration.
- **Results** (the lead re-ran `npm test` in the worktree, exit 0):

  | Run | Before (`881a990`) | After (`8633480`) |
  |---|---|---|
  | Main | 269/269 | 359/359 |
  | Hooks | 7/7 | 7/7 |

  - The 90 new tests: migrations 3, profile items 47, interleavings 4, backfill 10, analytics 26.
  - The engineer also ran `npm run build` (passes) and `npm run e2e` (47 passed). The e2e run rewrote 18 tracked screenshots, which were restored; the tree is clean.
- **Production:** untouched. The lead read it at 18:42 UTC:
  - no users created, no sign-ins and no walk events since the deletion;
  - one existing account (not anonymous, signed in since 11 Dec) saved its profile at 18:35 UTC;
  - history is still 19.
- **Not checked:**
  - lock contention (PGlite has one connection);
  - the reset with only the first migration applied (shown by a one-off script, not a test).
- **For the spec revision:** the engineer listed where both specs now differ from the code. It covers `interrupted`, the reset's analytics step, the new check, the test counts and a wrong line about `uuid_extract_timestamp`.
- **Later, with your yes:** apply the two migrations in order and rename them to production's stamps.

### Op 10 · 2026-12-19 · Sync build started: worktree, PGlite on Postgres 17, the first finding

- **Approval:** your six build decisions ("Yes, all six"), recorded in decisions 9 and 12 before any analytics data exists.
- **Worktree:** `../Routable-sync` on branch `feat/p0-sync`, made from `5656919`.
- **Dependency:** `@electric-sql/pglite` 0.3.16, a dev dependency of about 21 MB, pinned exactly (`881a990`).
  - It reports PostgreSQL 17.5 (`server_version_num` 170005).
  - Production runs 17.12, so the SQL tests now run on the same major version. The specs' suites had run on PGlite 0.6.3, which is Postgres 19.
- **The specs' suites on Postgres 17.5** (copies; the originals are untouched): sync 48/48, interleavings 4/4, backfill 10/10, analytics 23/24.
- **The failure, and what it exposed:**
  - The analytics test reads the event id's date with `uuid_extract_timestamp()`. On Postgres 17 that returns null for version-7 UUIDs; it handles them only from 18. `uuidv7()` doesn't exist on 17 either. Both were confirmed on 0.3.16.
  - The migration doesn't call either function, so the test, not the SQL, is wrong on 17.
  - It also exposed a gap. The spec says the database refuses time of day, but nothing stops a client from sending an event id whose timestamp carries it. Truncating the id is left to the app.
  - Both go to the engineer: the test first, then a database check.
- **Scope of this step:** the migrations and SQL tests in the repo, run by `npm test` on Postgres 17. Client code waits for the independent spec review.
- **Production:** untouched.

### Op 9 · 2026-12-19 · Sync and analytics foundations specified (engineer, P0 wave 2)

- **Requirements:** R1.7, R7, R11 with H1–H6, and the founder's durability decisions (decision 10).
- **Specs:**
  - `docs/designs/2026-12-19-p0-sync-foundation.md` (1,337 lines)
  - `docs/designs/2026-12-19-p0-analytics-foundation.md` (760 lines)
- **Sync, in short:**
  - One `profile_items` table holds a row per thing a person keeps, versioned from one server sequence.
  - There is one conditional write function, and pulls go by version. A per-account advisory lock keeps one account's versions committing in order, so a pull can't skip a late commit.
  - Deletion is a row state, and "Delete my walk history" is one server call.
  - The device's per-item records are the outbox.
  - A walk becomes a record at Start.
  - Guests keep their user id through `updateUser()`, or move the walks they choose with a one-time code.
  - `profile_state` stays read-only for 90 days.
- **Analytics, in short:**
  - Events go into an insert-only `analytics_events` table, only through `log_events()`.
  - The database refuses coordinates, IP, time of day and free text.
  - Identity is a random install id, with no fingerprinting.
  - Dev and automated traffic is never sent, and team devices are excluded.
  - Browse-only visitors log without a session, capped at 1,000 events per install and 100,000 visitor events a day.
  - Metrics are views, each with a numerator, a denominator and a window.
  - Raw events are kept for 13 months.
- **Validation** on PGlite 0.6.3, which is Postgres 19, not production's 17.12. The lead re-ran all four suites:

  | Suite | Result |
  |---|---|
  | Sync | 48/48, including the repo's `rls-check.sql` (23 results, all as wanted) |
  | Interleavings | 4 of 4 scenarios, 90/90 each; a merge that keeps the local value fails 3 of them |
  | Backfill | 10/10 |
  | Analytics | 24/24 |
- **Not checked:**
  - lock contention (PGlite has one connection);
  - a production dry run;
  - whether PGlite's 0.3 line is Postgres 17;
  - Supabase's email limits.
- **Lead decision:** drop `interrupted` from the walk status check. The designer's flow never writes it, and a walk left open stays `in_progress` and resumable (decision 10).
- **The engineer's flags, checked by the lead:**
  - The event sheet says "Kept on this phone only.", but a signed-in person's own events sync to their account (`lib/profile-sync.mjs:43`). Queued as a copy fix.
  - Recent searches and `routable.company.v1` are shared between people on one browser. The sync build moves them under their owner.
- **Independent review:** a fresh critical reviewer checks both specs before any build.
- **Production:** read-only SELECTs only. **Code:** none changed.

### Op 8 · 2026-12-19 · Scripted test burst deleted, a production change with your yes

- **Approval:** you answered "Yes, delete them".
- **What:** 43 anonymous users that a development script created between 05:07 and 05:50 UTC on 19 Dec. None has an email, and none signed in after 06:00 UTC. They had no uploaded files, shares or saved profile state.
- **Guard:** the delete ran only if exactly 43 email-less anonymous users matched that hour; any other count divides by zero, which aborts the delete with nothing changed.
  - The first rehearsal tripped the guard by mistake. Postgres evaluates `1/0` inside a `CASE` branch when it plans the query, so the guard became `1 / (case … then 1 else 0 end)`.
  - That attempt was inside `BEGIN` and changed nothing.
- **Rehearsal (`BEGIN … ROLLBACK`):** every affected table was counted before and after. The real delete matched it exactly.
- **Before → after:**

  | Table | Before | After |
  |---|---|---|
  | auth users | 62 | 19 |
  | anonymous users | 54 | 11 |
  | profiles | 62 | 19 |
  | sessions | 78 | 35 |
  | refresh tokens | 204 | 160 |
  | `walk_events` | 59 | 15 |
  | activities | 34 | 33 |
  | activity stops | 113 | 109 |

  Unchanged: identities 8, activity photos 1, friendships 5, lobbies 1, lobby members 3, walk shares 5, `profile_state` 1, storage objects 4.
- **Left:** 15 walk events from two users (14 from one guest, 1 from an account), probably manual testing on 19 Dec.
- **Rollback:** none. The Free plan's backups can't be restored or downloaded.

### Op 7 · 2026-12-19 · Direct calls to the profile trigger function revoked (R1.1), a production change with your yes

- **Approval:** you answered "Yes, apply it".
- **Before:**
  - `public.create_profile_for_new_user()` runs as its owner, `postgres`, and had no explicit grants. That left it callable by PUBLIC, `anon` and `authenticated`, and by `supabase_auth_admin` through PUBLIC.
  - Security advisor: 0028 showed 3 findings and 0029 showed 14, one each for this function.
- **Rehearsal (`BEGIN … ROLLBACK`):**
  - With the revoke in place, a throwaway table whose trigger runs the real function was inserted into by `authenticated`, which no longer had execute. The function ran.
  - Postgres doesn't check execute when a trigger fires, so the Auth service's sign-up keeps creating profiles.
  - Everything rolled back; the probe table doesn't exist afterwards.
- **Change:** `apply_migration` with the repo file's exact SQL. Production stamped it `20261219182153`, and the repo file was renamed to match.
- **After:**
  - Execute is false for PUBLIC, `anon`, `authenticated` and `supabase_auth_admin`.
  - The trigger `create_route_app_profile` is still enabled.
  - Advisor 0028: 3 → 2; 0029: 14 → 13. The rest are RPCs the app calls on purpose: `username_available` and `walk_share_by_link` for guests; the lobby RPCs and `search_people`.
  - History 19 = folder 19.
- **Rollback:** `grant execute on function public.create_profile_for_new_user() to public;` then delete history row `20261219182153`.
- **Not observed:** a real sign-up after the change. None happened during the check; the rehearsal is the evidence.
- **Still open in R1.1:** any session can inflate a route's popularity count through `complete_shared_route`.

### Op 6 · 2026-12-19 · Durability and trust directions (designer, P0 wave 2)

- **Requirements:** R7, R1.9, R9, R13; wave-1 C1, H2, H3; QA D4, D8.
- **Agent:** product designer. Design Arc run by hand (Design Arc and SVG Lab aren't installed); impeccable critique included unedited (29/40, degraded single-context run), fixes applied after it.
- **Output:** `docs/designs/2026-12-19-durability-experience.md`; `docs/designs/assets/durability-2026-12-19/`: 84 screenshots of today's app, 55 concept renders (390 and 320, light, dark, 200%), 5 direction sheets, HTML mocks. The lead re-encoded the PNGs as palette PNGs: 25.4 MB → 7.7 MB.
- **Recommended, from 3–4 directions each:**
  - ended early: 1A, keep it with a real finish;
  - sign-out: 2A, clear this browser after checking;
  - guest into an existing account: 3B, show what would move, then choose;
  - delete: 4A, everything, everywhere, now, with a confirmation that says exactly what;
  - status: 5A, quiet unless it matters.
- **Found in today's app (screenshots, mock backend):**
  - F1 ending early keeps nothing;
  - F2 planned minutes shown as "Walking";
  - F3 "Saving to your account…" never resolves offline;
  - F4 after sign-out the next guest sees the previous walker's walks;
  - F5 delete overpromises;
  - F6 dark-mode danger buttons ~2.0:1;
  - F7 End says nothing about what's kept;
  - F8 "on this phone" vs "in this browser";
  - F9 the toast truncates;
  - F10 the location notice overlaps the route key at 390;
  - F11 a signed-in `?walk=` link opened the list in 3 of 4 runs. Possibly the `?walk=` defect fixed on `fix/p0-integrity`, possibly the fake backend; for QA.
- **Production safety:** every browser context blocked Supabase (316 requests aborted, 160 answered by an in-memory fake). No walk reached production.
- **DESIGN.md (§11), lead's decision on the evidence:**
  - 1 storage vocabulary, 2 "Time" not "Walking", 3 danger fills use `--on-ink`: accepted (F8, F2, F6). Each is written into DESIGN.md with the code that implements it.
  - 4 ended-early language: accepted once you decided 10.
- **Limitations:**
  - Chromium only: no phone, Safari, VoiceOver, sunlight or one-handed check.
  - Server behaviour comes from code reading.
  - Safari's 7-day rule is from WebKit's documentation, not observed.
  - Mobbin has no merge-preview precedent.
- **Next:** your answers to §12; align status names with the sync spec.

### Op 5 · 2026-12-19 · Migration history reconciled (R1.2), a production change with your yes

- **Approval:** you answered "Yes, reconcile" to: rename 9 repo files to production's versions, add 2 small files, record the 7 November migrations as applied on production, re-run nothing.
- **Production change:** 7 rows in `supabase_migrations.schema_migrations`, versions `20261121000000`–`20261122115703`, each marked "Applied by hand before migration tracking… not re-run".
  - Rehearsed first inside `BEGIN … ROLLBACK`: 18 rows inside, rolled back.
  - The real insert returned exactly the 7 versions.
- **Repo (`459e726`):**
  - 9 renames; events now sorts before lobbies, as production ran them.
  - `20261219014724_walk_history_grants.sql` copies production's recorded SQL exactly, including a `revoke all` that the audit's draft left out.
  - `20261219014812_walk_events_boston_day.sql` restates the default and notes production's one-row data fix without repeating it.
  - References updated in `lib/` (one test reads the lobbies file by path), `supabase/verify-*.sql` and two living docs. Dated reports keep the names they had.
- **Evidence:**
  - After: production history equals the folder minus the revoke (18 = 18, names identical).
  - PGlite replay of the renamed folder: 19/19 files; `rls-check.sql` as wanted, 0 rows left.
  - `npm test` 269/269 plus hooks 7/7.
- **Rollback:** delete the 7 rows by version; `git revert 459e726`.
- **Process:** the dev-cycle skill now says to rehearse every production change inside `BEGIN … ROLLBACK`, and to rename a file to its stamped version when applying through MCP (`a93a372`).
- **Not changed:** the revoke migration `20261219120000` (decision 1). It now applies on top of a matching history; it was applied later as `20261219182153` (Op 7).

### Op 4 · 2026-12-19 · P0 wave 2a: defects that need no decision (`fix/p0-integrity`)

- **Requirements:** R7 (H1), R1.9.
- **Agents:** engineer, in worktree `../Routable-p0-fixes`, tests first; lead checks.
- **Decisions:**
  - Mid-walk, a switch to another walk is refused with the existing "Your walk is still on. Tap End to stop it.", the same as Back. Showing another walk over a running one would need new UI (decision 14).
  - A saved walk carries its server row id as `outingId`. It can't be `activityId`, because every completion copies that. Walks saved before this fall back to their title, among planned rows only, behind a `shortcut:` comment.
  - Photos are redrawn inside the upload function, so its test covers the whole guarantee.
- **Before → after:**
  - H1 (e2e, 1280×800, mock Google): 3 failed → 3 pass (Map tab, Feed, a `?walk=` link after a reload).
  - Delete by id (unit, fakes): 3 failed and 1 passed → 5/5.
  - Logged-walk photos (unit, fakes): 2 failed → 6/6. Real Chromium: a JPEG with GPS EXIF went in and a 2048×1365 JPEG with no EXIF and no file name came out.
  - Avatars (unit, fakes): 2 failed → 4/4. Same leak, found by the engineer; friends can see avatars. Now stored as 512 px JPEGs at `<user>/<uuid>.jpg`, keeping the bucket policy's user folder.
- **Code:** `app/page.jsx`, `lib/save-outing.mjs`, `lib/log-excursion.mjs`, `lib/profile-avatar.mjs`, `lib/social.mjs`, with tests and `e2e/walk.spec.mjs`. Commits `239ba08`, `6c82045`, `4c7bc30`, `34d43b6`, then `16ec9a0` and `0df2207` (with `app/log-page.jsx`).
- **Tests:**
  - `npm test` 280/280 plus hooks 7/7 after the follow-ups (lead re-ran).
  - Engineer, e2e against the branch's own dev server: 50/50 with Supabase configured but every request blocked; 47/50 with no Supabase env. The 3 failures are `share.spec`, identical on the untouched baseline, because share links need Supabase configured.
  - Engineer: the build passes.
- **Privacy:** nothing new collected. `outingId` (the user's own row id) now travels in `profile_state`. Photos and avatars already stored keep their EXIF and names (decision 8).
- **API cost:** none (mock Google, no new calls).
- **Accessibility:** no layout change. The one new message, the error for a photo the browser can't open, follows DESIGN.md's copy rules.
- **Independent review:** running on `75816ef..0df2207`.
- **Limitations:**
  - Carrying `outingId` from Save walk into the walk has no automated test, because it needs Supabase.
  - No device or Safari check.
  - The HEIC error shows at Save, not when the photo is picked.
- **Found and open:**
  - Transparent PNGs came out black after the redraw, a regression the branch introduced. Fixed in `16ec9a0`: drawn over white (unit test; real Chromium: a transparent corner now comes out white).
  - Originals over 5 MB were refused when picked. Fixed in `0df2207`: up to 20 MB picked, the bucket limits apply to the redrawn copy. A 48–60 MP original may still fail to decode on a low-memory phone (not checked on a device).
  - Signing in mid-walk doesn't offer the guest's walk (R7).
  - Leaving a lobby mid-walk shows the walk list over the running walk.
  - A deleted walk's resume snapshot lingers for up to 12 h.
  - Re-saving the same walk in one session skips the server save (this predates the branch).
- **Design hook:** 14 findings on the designer's concept mocks while they were being written:
  - 12 "cream palette": `#F8F7F2`, the documented Harbor canvas.
  - 2 "cramped padding": the full-bleed decorative map strip.
  - Suppressed by file scope with reasons in `.impeccable/config.json` (`df0b810`); the re-scan finds 0.
- **Deployment:** none. Local commits only; not merged into `feat/phase1-engagement`, nothing pushed.
- **Next:** the independent review (running), then QA with the phase close.

### Op 3 · 2026-12-19 · P0 wave 1: baseline review, QA, research, engineering audit

- **Requirements:** R1.1–R1.8, R2.1–R2.4, R7, R11 (with a full independent baseline across R3–R14).
- **Agents:** critical reviewer (independent baseline, read-only), quality engineer (suites, build, live version, cost, sync test design), researcher ×2 (persistence and analytics; photography and Google cost), engineer (persistence map, designs, PGlite, catalogue, RPCs, migration map, analytics today).
- **Research and sources:** `docs/research/2026-12-19-p0-persistence-and-analytics.md` (CloudKit change tags, Postgres `on conflict` atomicity, Supabase anonymous-auth conversion, Garmin/Polarsteps/Strava precedents, HEART, Kaplan–Meier, Wilson intervals, Faulkner 2003); `docs/research/2026-12-19-r2-photography-and-cost.md` (Google Places SKUs and terms, image-in-choice research, Mobbin journeys). Firecrawl used 3 scrapes of the user's credits where WebFetch failed. Two fetched pages carried instructions aimed at AI agents (Supabase docs, Linear); not acted on.
- **Alternatives and decision:** persistence by (a) version column with conditional update, (b) transactional server-side merge, (c) per-item rows with server versions, or an append-only event log. Both the engineer and the researcher rejected (b): merge rules written twice, in JS and PL/pgSQL. **Lead's decision: (c) per-item rows with server-assigned versions.** Losing argument (engineer): ship (a) now, (c) later with R7; (a) is a one-day change with an in-repo precedent (`edit_lobby`). Set aside because production has one synced profile (no urgent exposure), (a) still orders conflicts by device clocks, and R7 would force a second migration.
- **Before/after evidence:** baseline only. Reports: `docs/engineering/2026-12-19-p0-audit.md`, `docs/reviews/2026-12-19-qa-baseline.md`; the reviewer's findings are summarised in the register (C1, H1–H5, M1–M12, L1–L6, O1–O3) with screenshots and scripts in the session scratchpad (not kept).
- **Code changes:** none to the product. Team: SQL guard fails closed; turn caps 300.
- **Tests and real results:** `npm test` 269/269, hooks 7/7, e2e 47/47 (33 s), build passes. Scratch probes reproduced the merge losses independently three times (engineer 6/6, researcher 5/5, QA's replays). PGlite replays all 17 migrations; RLS 23/23 there; production RLS 28/28 rolled back.
- **Privacy and security:** QA ran two `BEGIN … ROLLBACK` checks on production before the lead's SELECT-only note reached it; before and after counts matched (62 users, 1 profile, 59 events) and no test rows remained. Everything else on production was plain SELECTs. Findings: R1.9 (false guest promise, incomplete delete and export, delete by title, EXIF on uploads), D4 (sign-out leaves history), L8 (guest rows orphaned on sign-up).
- **API cost:** no live Google calls. Mock counts in R2.1 and R2.3.
- **Accessibility:** axe clean on 8 of 11 states; 3 issue types (a broken `aria-controls`, an obscured `.nav-more` target, 22×22 pins); focus loss on view changes; 200% text clips primary actions.
- **Independent review:** scores (0–4): reliability and control 1, accessibility and legibility 2, visual excellence 2 (judgement only; the impeccable critique wasn't run), relevance 2, emotional clarity and agency 2, privacy, cost and performance 1.
- **Limitations:** no live Google, no billing report, no physical device, no signed-in journeys, no real walk. The reviewer stopped at its turn cap once and was resumed.
- **Deployment status:** none.
- **Next opportunity:** the sync foundation (R1.7, R1.8, R7) and truthful records, with the P0 defect fixes alongside.

### Op 2 · 2026-12-19 · Agent runtime check and SQL guard

- **Requirements:** Part I (verify each agent's model, skills and connections).
- **Agents:** all five, one configuration check each.
- **Findings:** the agents became callable in this session at the next turn (not within seconds, as the docs say). Every agent reported `claude-opus-5-5`. Preloaded: the charter for all; impeccable and emil-design-eng for the designer. No agent has the Agent tool. The reviewer has no Write, Edit or NotebookEdit. Researcher and designer can't reach Supabase; the others can't reach `apply_migration`; nobody reaches Gmail, Chrome or PostHog; the designer alone reaches Figma. The command guard blocked `git push` for all five. The user's ponytail plugin also injects its rules into each agent at start.
- **Gap the agents raised:** production `execute_sql` stayed reachable for the engineer, reviewer and QA with only the written rule keeping it read-only. **Fix:** `.claude/hooks/sql-guard.mjs` (a `PreToolUse` hook on `mcp__.*__execute_sql`) blocks any statement that could write unless it is wrapped in `BEGIN … ROLLBACK` with no `COMMIT`. A bug found before wiring it in (it allowed everything when run through the parent folder's symlink) is fixed and tested. Known limit: a `SELECT` that calls a writing function still passes.
- **Tests:** `npm test` 269/269; hook tests 6/6.
- **Then (engineer's wave-1 probe):** the SQL hook did not fire. Its transcript shows 73 Bash hook events and none for `execute_sql`, so the hook was never loaded (as opposed to loaded and failing). **Cause:** agent definitions are read when a turn starts, and wave 1 was launched in the same turn as the hook edit, so wave 1 runs on the old definitions. **Fix and proof:** the guard now fails closed (unreadable input or a missing `query` is blocked; 7/7 hook tests). A probe agent started in a later turn was blocked: `PreToolUse:…execute_sql hook error: … Blocked for team agents`. The two wave-1 agents still running (reviewer, QA) were told to keep production SQL to plain SELECTs. No settings file was changed.
- **Rule learned:** an agent-file change applies only to agents started in a later turn, so re-probe before relying on it (now in `/routable-dev-cycle`).
- **Not verified:** effort levels at runtime (not observable from inside an agent).
- **Deployment:** none.

### Op 1 · 2026-12-19 · Team setup (Part I) and this register

- **Requirements:** Part I; Part VI (register).
- **Agents:** the lead only. The five agents could not be loaded in this session (below). Claude Code facts came from the docs via the `claude-code-guide` agent.
- **Sources:** code.claude.com docs for sub-agents, skills and model configuration, read 19 Dec.
- **Alternatives:**
  - *Where the agents live.* Only `Routable/.claude/` (versioned, but invisible to sessions started in the parent folder) or only the parent `.claude/` (unversioned, absent from worktrees). Chosen: canonical in `Routable/.claude/`, with `agents`, `hooks` and the two skills symlinked from `/Users/poklacki/bostonhacks/.claude/`.
  - *Tool access.* An allowlist names MCP servers by an ID that differs per environment and would fail closed silently. Chosen: a denylist (no nested agents, browsers, terminal, mail, calendar, drive, docs or artifacts publishing, PostHog, bulk Firecrawl, or production-changing Supabase tools; researcher and designer get no Supabase at all).
  - *Shared rules.* Repeating them in five files would drift. Chosen: one preloaded skill, `routable-team-charter`.
- **Decisions:** model pinned by full ID `claude-opus-5-5` (no alias drift); effort max for researcher, designer and reviewer, xhigh for engineer and QA; the reviewer has no Write or Edit; a `PreToolUse` hook (`.claude/hooks/team-guard.sh`) blocks deploys, pushes, production migration commands and live-Google runs; parallel builds use worktrees made by hand, because the Agent tool's `isolation: worktree` branches from `main`.
- **Evidence:** all five frontmatters parse (YAML check); hook guard test 2/2, now part of `npm test`; both skills hot-loaded in this session. **Agents not loaded:** the five, and a throwaway probe in `~/.claude/agents/`, all returned "Agent type not found" after 30+ seconds, so this desktop build reads agent definitions at session start only.
- **Files:** `.claude/agents/routable-{researcher,product-designer,engineer,critical-reviewer,quality-engineer}.md`, `.claude/skills/routable-{dev-cycle,team-charter}/SKILL.md`, `.claude/hooks/team-guard.{sh,test.mjs}`, `CLAUDE.md` (Team and orchestration), `package.json` (`test` also runs the hook test), `docs/plan/` (Super Plan copy and the programme brief), this file.
- **Tests:** `npm test` 269/269 and 2/2.
- **Privacy and security:** no production change. Production reads only: migration list, security advisors, `pg_policies` for three tables.
- **API cost:** none.
- **Accessibility:** not applicable.
- **Independent review:** none yet.
- **Limitations:** runtime model, effort and MCP check pending; whether the parent folder's symlinked `agents` folder is discovered is undocumented (fallback: start sessions in `Routable/`); the hook catches obvious command forms only; Design Arc and SVG Lab are unavailable, so the designer runs their method by hand.
- **Deployment:** none.
- **Next:** new session → agent check → P0 wave 1.

## Appendix: the register and decisions as they stood on 21 December 2026

Kept whole, because documents cite its numbers ("PROGRESS.md decision 12", "R7"). It isn't maintained. The current register is in [PROGRESS.md](PROGRESS.md).

### Where things stood (2026-12-20, the app is now ontheway)

| | |
|---|---|
| Code | Live: `main`, level with `feat/ontheway` (Ops 79 to 81): `main` (`d59b99b`: sync groundwork and usage data, both off), Journey Replay, and the experience branch: craft, Your Boston, Me, Settings, the redesigned Feed, the social layer (on since Op 81, Community since Op 82, hardened since Op 84), and the City Thread logo with its opening. `85fc25d` adds one test change. **`main` on GitHub has all of it since Op 80, and Cloudflare publishes every push or merge there by itself.** The newer analytics fixes on `feat/p0-sync` (`626edd0..01dc341`) aren't in it. |
| On a branch, not live | `feat/p0-sync`: the fourth analytics pass (Op 72). In the live code but switched off: the legal drafts (`NEXT_PUBLIC_LEGAL`), usage data (`NEXT_PUBLIC_ANALYTICS`); two migrations wait, unapplied (`20261219190000`, `190100`) |
| Tests | On the live code (Op 83): `npm test` 795/795, hook guards 7/7, browser suite 475 (one needed a rerun) and 43 social, real Postgres 17 11/11. Before it: `npm test` 756/756, hook guards 7/7, browser suite 475 and 18 social, all mocked, with social on (lead, 21 Dec, Op 81; run in parts, the failures fixed and rerun, not once more as a whole). Earlier runs are in the operations log |
| Deployed | **https://ontheway.one**: `main` at `42c7972`, built by Cloudflare (22 Dec UTC, version `6830c9c8-4ae2-4697-890d-f8d96ccffeb0`, Op 86), with social on for accounts, Community included (a database switch, on since Op 82); legal and usage data off. Undo to Op 84: `wrangler rollback 02502c7d-8803-43e3-9769-1b8a4ea98195`; the next push to `main` publishes again. Database: 27 migrations. The old address stays off (decision 26) |
| Real world | The user opened ontheway.one on their phone after the deploy, and Google's map showed, with its logo (20 Dec, Op 55). No physical-device walk, no real walk in Boston, no outside testers, no human pilot |
| User value | Not demonstrated. Production, after the scripted burst was deleted (Op 8): 19 auth users (11 anonymous, 8 accounts), 1 synced profile, 15 `walk_events` from two users (14 from one guest, 1 from an account), created 02:00–06:00 UTC 19 Dec, probably manual testing. No usable usage data yet |

### Register

| ID | Requirement | Status | Evidence and gap | Checked |
|---|---|---|---|---|
| T | Five-agent team, `/routable-dev-cycle`, CLAUDE.md, this register (Part I, VI) | Verified | Op 1 and Op 2: each agent, called by name, reported model `claude-opus-5-5`, its preloaded skills, no Agent tool, only its allowed connectors; the command guard blocked a push for all five; the SQL guard blocked a production `LOCK TABLE` from an agent before it reached the database (probe, Op 2), fails closed and passes 7/7 hook tests. Effort is set in each definition (Opus 5.5 accepts all five levels) but an agent can't report its own effort, so that part rests on configuration | lead, 19 Dec |
| R1.1 | RPC permissions hardening | Partial | Every `security definer` function pins `search_path`. Keep `username_available` and `walk_share_by_link` (anon by design), the lobby RPCs and `search_people`. `create_profile_for_new_user` revoked on 19 Dec with your yes, as `20261219182153` (Op 7): only its owner can call it, and sign-up still creates profiles (rehearsed with a role that lacks execute). Any session can inflate a route's popularity count via `complete_shared_route` | engineer, reviewer, prod read-only, 19 Dec |
| R1.2 | Migration-history reconciliation | Verified | Production's `schema_migrations` equals `supabase/migrations`: 19 versions with identical names, the revoke included once applied as `20261219182153` (production DB read after each change, Ops 5 and 7). Nine repo files take production's recorded versions, two restatement files were added, and the seven hand-run November migrations are recorded as applied on production, with your yes (Op 5). PGlite replays all 19 files from empty; `rls-check.sql` as wanted | lead, 19 Dec |
| R1.3 | Leaked-password protection | Missing | Advisor: disabled. Supabase docs: "available on the Pro Plan and above"; production's organisation is on Free, so it waits on the plan decision (7) | lead (Supabase docs, org plan via MCP), 19 Dec |
| R1.4 | Controlled test-account creation | Partial | Procedure written (QA baseline §8: two accounts, iPhone Safari + Mac Chrome on the mock dev server, 12 steps, cleanup). Not run: needs your approval | QA, 19 Dec |
| R1.5 | Deployment-version verification | Verified | See "Deployed" above (curl and local builds) | QA, 19 Dec |
| R1.6 | Catalogue write permissions | Partial | `places` holds only Google place IDs that stops reference; curated routes can't be changed by clients. Four client paths insert, and any session including guests can insert junk of any length (a 100 kB id was accepted in PGlite). Revoking insert alone breaks Save walk. Proposed: an `ensure_places` function with format, batch and daily limits (drafted and tested in PGlite), then drop the insert policy. Needs approval | engineer, 19 Dec |
| R1.7 | Concurrency-safe persistence | Partial | Reproduced: the simultaneous-save race (D6, L1) and deterministic merge losses: re-heart or re-plan reverts for signed-in users (D2, L3), a list edited on two phones keeps one edit (D7, L4), the 500-tombstone cap brings items back (L5), clock skew defeats a delete (L6), a guest's older tab drops a finished walk (D1), an overlapping save undoes "Delete my walk history" (D5). OCC, server-side merge and per-item rows compared by the engineer and the researcher. **Decided (Op 3): per-item rows with server-assigned versions.** Spec written (Op 9); SQL built on `feat/p0-sync` (Op 11). **Independent review (Op 13):** the sync core is sound on Postgres 17.5, but the new migration must not reach production as written: a guest who knows a photo's path can read and delete another person's logged-walk photos (F1), and guests can write without limit (F2). **Fixed on `feat/p0-sync` (Op 16):** F1, F2 and F10, each with a test that failed first; 114/114 SQL tests on 17.5 (the lead re-ran them). **Re-review (Op 17):** F1, F2 and F10 met. m1 could be applied after a dry-run check (F36), but it's held until the sync client is ready. Still open: F17 (two sessions at once, untested; decision 20). F37 is fixed (Op 20). **Device side built (Op 29):** five new modules, tests first, with a contract test against the real m1 functions; not wired yet. **Op 42:** re-checked and fit to wire in, and m1's production dry run passed | engineer, QA, researcher, 19 Dec |
| R1.8 | Two devices, stale devices, tombstones, offline, guest migration, user isolation | Partial | Database isolation verified: RLS 28/28 on production in rolled-back transactions. Device side not met: sign-out leaves history for the next guest (D4); signing up creates a new user, so a guest's server rows are orphaned and logged-walk photos become unreadable (L8); an app opened offline never syncs until reload and the finish card says "saving" forever (D8); walk events are not retried (L10). Test plan T1–T12: QA baseline §7 | QA, engineer, researcher, 19 Dec |
| R1.9 | Privacy promises (added by the lead from wave 1) | Partial | "Delete my walk history" fixed and live (Ops 75, 79). Before that, as found: Guest copy "saved in this browser only" is false: Start and Log a past walk write to the server under an anonymous account (H3). "Delete my walk history" leaves logged walks, their photo rows and uploaded files although the confirmation says photos are removed; export omits activities, and a guest's omits their events. Deleting a draft deletes every activity with the same title. Logged-walk uploads keep EXIF (GPS, time, device) and the original filename; so do avatars, which friends can see (engineer, Op 4). **On `fix/p0-integrity` (merged 20 Dec, Op 40):** deletes go by row id, only among planned rows; logged-walk photos and avatars are redrawn before upload with no EXIF and a random file name (unit tests with fakes, one real-Chromium check). Files already stored keep theirs (decision 8). **Independent review (Op 12):** uploads met (no EXIF, GPS or file name in the bytes on the wire); exact deletion met for the reported defect, but a device-only walk can still delete a same-titled saved walk's row (M1), and a stale save cache can tie two walks to one row (M2). Fixes in progress | reviewer, engineer, photo researcher, lead (code), 19 Dec |
| R2.1 | Discovery cost ($0.29 → ~$0.02) | Partial | The details lookups request only `photos` (`lib/place-profile.mjs`), which Google bills as the free IDs-only SKU; the cost is photo loads: 2 at rest ($0.014), 12 at e2e depth ($0.084), 50 on a full scroll ($0.35). The "$0.29" priced details at Pro. Recommended: no Google calls on the list. Not built | photo researcher, reviewer, lead (code), 19 Dec |
| R2.2 | Hybrid visual system | Missing | Researched: own covers (team-walked photos or a commissioned photographer) or a code-drawn route illustration; Google content only when a stop is opened (Places UI Kit trial). Waiting on your decisions | photo researcher, 19 Dec |
| R2.3 | API cost report per journey, reconciled with billing | Partial | Mock counts at the meter's prices: discover $0.288, open a walk $0.024, start to finish $0.094, repeat visit ≈ $0.17 (every card re-fetched), open a share link $0.024, two-anchor planning $0.085, feed and profile $0. The meter's prices are wrong: details at Pro, URLs counted instead of image loads, no map-load line. Not covered: creating a share link, a third stop, Near me, the Google map itself. No billing reconciliation (needs a capped live session, your approval) | QA, photo researcher, 19 Dec |
| R2.4 | Production performance | Partial | Mock: 318 kB gz JS for modern browsers on `/` (358 kB counts noModule polyfills they don't download); three.js 151 kB gz, lazy, doesn't delay the map. Simulated slow 4G, cold: welcome 4.9 s, first map tile 6.8–7.8 s; warm 0.7–0.8 s. The hidden Log page mounts a Google map on every load (likely a second billed map load live, unverified). Not measured on a phone or with Google's map | QA, reviewer, 19 Dec |
| R3 | Recommendation system | Partial | Right now ignores time and day: at 3 am on a Sunday it offers "Good for right now" (corrected by the Mobbin research and checked by the lead: `minutesLeft` counts the minutes to 9 pm today and floors at 60 only from 8 pm to midnight, so after midnight there is no limit at all; 03:00 gives 1080). "Good for right now" goes to the top walk whatever its status, and "Not for me" has no Undo in place (Op 36). Weights .35/.30/.20/.15 not evaluated; no constraint/preference split | reviewer, 19 Dec |
| R4 | Opening hours and temporal intelligence | Partial | An Open now / Open then filter with counts already exists (54 → 45). "Open now" keeps unknown and closing-soon stops; no stop substitution; "closed at your planned time" missing. The arrival-time status is already computed. The words lack the time ("open until 9"), and a closed stop offers no two ways out (Mobbin, Op 36). **Live defect, fixed on `hotfix/common-hours` (Op 34):** two Boston Common stops carried the visitor centre's hours, so every evening the live site called the Common and the Holiday Tree closed. **Deployed 20 Dec (Op 37):** the live site now serves the new hours. Checked by fetching the data, not by watching anyone use it | reviewer, lead, 19–20 Dec |
| R5 | Walking With as contextual discovery | Partial | Ranks by company only. "Family" is "Visiting family" in the filters but "An easy one" in the Right now line. Every precedent treats kids, dogs and step-free access as constraints of their own (Mobbin, Op 36) | reviewer, researcher, 19 Dec |
| R6 | Off-route handling | Missing | 400 m off route shows only "Head toward the next stop · in 0.4 mi" (mock legs). `wrongWay` runs only with the compass on, and only wiggles the banner. Six Mobbin searches found no live off-route screen (Op 36) | reviewer, researcher, 19 Dec |
| R7 | Partial, interrupted and manual walks | Partial | Ending early saves nothing lasting (C1). History records the planned stops, miles and minutes, not what was walked; the finish-card pick and real duration are never saved (H2). On desktop the Map tab silently discards a walk in progress (H1). Reload resumes but says "Walk ended" (M1); the photo run is lost on resume, so walks' photos mix (M2). Log a past walk fails offline (M4). Finishing twice still makes one entry (verified). **On `fix/p0-integrity` (merged 20 Dec, Op 40):** only End and Finish end a walk; the Map tab, Feed, Profile and other walks bring you back with "Your walk is still on. Tap End to stop it.", and the walk stays resumable after a reload (e2e, mock Google: 3 failed before, 3 pass after). **Independent review (Op 12): partly met.** Starting another walk from a link silently ends the one in progress (H1, needs decision 14); suggested and shared-link walks can't be resumed after a reload (H2, fix in progress) | reviewer, engineer, 19 Dec |
| R8 | Feed as a next-walk engine | Partial | Redesigned and live for friends' walks (Op 79); comments, people's pages, walk conversations and moderation live since Op 81, Community since Op 82: tested with separate accounts on the real rules in PGlite and rehearsed on production in a rolled-back transaction, never with real accounts. **Live since Op 84 (Op 83):** the gaps between those rules closed, and reports can be handled in the app. Live: guest view only tested; signed-in feeds need accounts | reviewer, 19 Dec |
| R9 | Your Boston and return | Partial | Redrawn and live (Ops 74, 76, 79), not yet observed on a phone. Before that, as found: Present, but its numbers are untrue (H2); Next up sits under the nav at peek (H5); Appearance comes before Your Boston, badges after one walk and a chart of empty months (O1); delete and export incomplete (R1.9) | reviewer, 19 Dec |
| R10 | Colour cameos and noticing | Partial | Fires once on a calm leg after 60 s, but is 0×0 at the default peek; "Something blue turned up on this stretch" claims what the app never saw (the colour is seeded per walk) (M10). It reaches the archive too: a photo taken while the cameo is up is filed as that colour and counted as caught (`app/plan-detail.jsx:297`, `lib/your-boston.mjs`; checked by the lead, Op 36). Never tried on a street | reviewer, researcher, 19 Dec |
| R11 | Analytics and H1–H6 framework | Developed; reviewed and QA'd three times: fit for an internal deploy after a last check and m2 (Op 67–72) | Only `walk_events`; a guest gets an id only at their first save or start, so browsing is invisible; no install id; the id changes on sign-up; `created_at` keeps exact time, contradicting the measurement memo; nothing excludes test traffic, and all of today's production data comes from development (H4). First-party design researched. Spec written (Op 9); SQL built (Op 11). **Independent review (Op 13): not ready to switch on.** Anyone can invent people in the metrics (F4); the variants of decision 12 and the January gate have no views (F5); time of day leaks through walk ids (F8); and attribution and erasure have gaps on shared browsers (F6, F7). **Fixed in SQL (Op 16):** F2–F8 and F10, plus the decided rules (D2 gate view, D3 tester codes, D4 censoring, F5 variants). No client code yet. **Re-review (Op 17): not ready to switch on.** The 31 January gate can report a false yes or miss real returns (F25–F27, F33). Activation and social conversion read about 0 for guests (F24). Until the sync client ships, deleting walk history doesn't stop another device's late events (F28). **Fixed (Op 20):** F24–F32, F35, F37 and decision 17, each with a test that failed first. The gate's dry run on 13 seeded testers matched the rows written down before it ran (O7). The lead re-ran the SQL suites: 141/141. Re-check pending. Decision 18 is decided and built (Op 21). **Re-check (Op 22):** the cap went live on 19 Dec (Op 23). **Built (Op 25):** the client module and the re-check's fixes, with 165/165 SQL and 29/29 client tests. Reviewed (Op 27): m2 can be applied once its dry run passes, and the module can be wired once four small changes are made. **Built (Op 29):** all twelve review items, tests first; their review is next. **Reviewed (Op 33):** fit to switch on after three fixes. **Fixed (Op 35).** **Re-checked (Op 38):** fit to switch on once m2 is applied and the wiring and the iPhone check pass. **Op 42:** m2's production dry run passed. Its screens are designed (Op 45). Switching on waits for the wiring, applying m2 and a real-iPhone check. **Wiring finished (Op 60):** `feat/p0-sync`, `a9f9b73..fcb3de6`. **Wiring reviewed (Op 64): not ready to switch on.** Prompted starts count as self-prompted (M1), recommendation acceptance mixes surfaces (M2), returns after 30 minutes record no app open (S1), an analytics-off delete can show a false failure (S2), and a walk made in the editor inherits an origin (S3). **QA (Op 65):** privacy held everywhere it tested. It found five counting defects (D1–D5), two of them new: `api_usage` misses calls made while the session is read (D3), and reloading a walk records it as a link (D4). The engineer is fixing both reports' findings with decision 28. **Mobbin (Op 36):**
<br>- the switch and the code row can't live in the Profile footer, which shows only once there's history;
<br>- the switch has four states;
<br>- never say "anonymous" | engineer, reviewer, researcher, lead (prod read-only), 19 Dec |
| R12 | Catalogue integrity and sparse areas | Partial | See R1.6. `public/routes.json` stores Google price level and type (198 each) and Places coordinates and Routes lines beyond what the terms allow; the fallback map draws them on non-Google tiles; finished walks also keep Google's route line for good, and it syncs to the account (Op 24); off-map Google photos lack the "Google Maps" attribution (photo researcher's reading of the terms, not legal advice). Sparse-area fallback not tested. **Mobbin (Op 36):**
<br>- good empty states name the place and its limit;
<br>- Routable's fallback list uses the popularity label and shows no distance | photo researcher, researcher, lead (counts), 19 Dec |
| R13 | Design transformation across all journeys | Partial | Mobbin, per the audit (Op 32): walking had 2 calls in phase 0 (22 of 36 screens seen); six journeys had one quick call each; the durability and walking-bar specs 17 each. Decision 21's research (Op 36) then covered R11, R12, the fix branch's UI (R14), R3, R4, R5 and R10. R6 has no precedent on Mobbin. Design Arc and SVG Lab are not installed here | lead, 19 Dec |
| R14 | Remaining usability defects | Partial | Fixed: overlay stack, Back/Forward, deep links. Open: the floating nav covers search, Filters, Right now, Next up and error messages (H5); 3 axe issue types (M7); focus lost on view changes (M8); 200% text clips primary actions (M9); finish card leads with Share across ~10 action groups (M11); list scroll not restored (L1); photo credits truncate (L2). **Mobbin (Op 36):** Delete at the end of the page and "Walk it again" match precedent. Still missing, all in fix pass 5:
<br>- which walk a past walk's page shows;
<br>- what a delete removes;
<br>- where you land after it | reviewer, researcher, 19 Dec |
| V | Physical-device and real-world protocol; 10 outside testers | Missing | Two-device procedure written (QA §8); pre-registered metrics and H1–H6 decision rules proposed (researcher §6). Recruitment and the real-walk protocol not written | QA, researcher, 19 Dec |

### Decisions waiting on you

Production (each needs your yes; the team prepares the exact SQL or command, its effect, rollback and cost):
1. ~~Apply the revoke migration.~~ Done 19 Dec with your yes, as `20261219182153` (Op 7).
2. Turn on leaked-password protection (needs the Pro plan, see 7).
3. ~~Reconcile the migration history (R1.2).~~ Done 19 Dec with your yes (Op 5).
4. Create two test accounts for QA's two-device check, then delete them (R1.4).
5. ~~Delete the scripted burst.~~ Done 19 Dec with your yes ("Yes, delete them"): 43 anonymous users and everything that cascaded from them (Op 8).
6. Keep test traffic out from now on: a separate free Supabase project for development and scripts.
7. Move production to Supabase Pro before the January pilot. Per Supabase's docs, Free projects pause after 7 days of low activity, Free backups can't be restored or downloaded (Pro keeps 7 days of daily backups), and leaked-password protection is Pro-only.
8. Clean up what's already stored. Uploads made before the fix keep EXIF and their original file names.
    - Counted on 19 Dec (read-only): exactly 2 files, 1 logged-walk photo (an 8.5 MB JPEG) and 1 avatar (124 KB). The 2 share photos were already redrawn.
    - Choices: re-encode them or remove them, and optionally narrow the avatar bucket to JPEG (a migration).
    - New uploads keep 2048 px JPEG copies (avatars 512 px), not originals: the lead's call (Op 12).

15. ~~From the spec review (Op 13).~~ **Decided 19 Dec ("Yes, all five"), as recommended.** The rules are written into `docs/memos/go-no-go-measurement.md` before any data exists. The questions were:
    - **Accounts for outside testers (D1).** Supabase's built-in email only reaches the team's addresses, so an outside tester most likely can't confirm an account today, and a guest can't become one. Options: custom email sending from a domain you control, or Google sign-in.
    - **Which definition governs the 31 January gate (D2).** The memo's (a tester *starts* a *different* walk, unprompted) or decision 12's (a *completed* walk, the same route counts).
    - **Tester codes (D3),** so the gate counts only enrolled testers.
    - **A final "analytics off" note (D4),** so people who switch analytics off count as not observed rather than as not returning.
    - **CAPTCHA on guest sign-in (D7).**
    - **The answers:**
      - **D1:** custom email sending from a domain you own, through a free email service.
        - You create that account, and you paste its key into Supabase's SMTP settings, because a key is a credential the team never enters.
        - The team gives you every other value and then checks it works.
        - **19 Dec, 21:37 UTC:** the founder connected Supabase to Resend, not Gmail (founder's message). Resend sends only to its own account's address, from `onboarding@resend.dev`, until a domain is verified in Resend, so testers would get nothing without one. Asked whether a domain is verified. Decision 17 keeps testers as guests, so this no longer blocks the pilot. Until it's fixed, only the team can confirm an account by email. The Auth logs show the configuration reloading and the email limit moving off the built-in sender's 2 an hour. The test sign-up is still to come; at 21:39 there had been no sign-up or email since the morning.
        - **Unsettled:** whether a guest becoming an account by email needs "manual linking" turned on.
          - Supabase's anonymous sign-in guide says converting a guest needs it.
          - The engineer reads the identity-linking guide as needing it only for OAuth.
          - It gets settled by test when the conversion flow is built.
        - The conversion flow may also need `{{ .Token }}` in the email template (sync spec, F9). That's a later production step.
        - **19 Dec: there's no domain yet.** The lead recommends buying one before the first outside tester, at Cloudflare, where the app already runs.
          - The browser keeps a tester's walks, guest session and tester code under the app's address, so moving the app after testers start would strand that data.
          - Without a domain, Google sign-in shows `<project-id>.supabase.co`, which Supabase warns doesn't inspire trust.
          - The free stopgap is a dedicated Gmail account as the sender, through an app password (500 a day). Google says app passwords aren't recommended.
        - **Decided 19 Dec: a Gmail sender for now** ("Gmail sender for now").
          - **Setup, by the founder:** a dedicated Gmail account with 2-Step Verification and an app password, then Supabase custom SMTP: `smtp.gmail.com`, port 465, the Gmail address as username and sender, sender name "Routable". The app password goes only into Supabase's SMTP field.
          - **Checked at the same time:**
            - Site URL and Redirect URLs cover `https://routable.boston-routable.workers.dev`. Every sign-up and reset link from `app/auth-gate.jsx` asks for that address; without it, links fall back to the Site URL.
            - "Confirm email" is on.
          - **What the app already does:** its client uses the implicit flow, so a confirmation link works even when opened in another browser, such as a mail app's.
          - **Test:** sign up on the live app with the sender address itself. That account joins `team_ids`. The lead then checks the Auth logs.
          - **If a domain is bought later:** move the app to it before outside testers start, or accept that guests' on-device data stays behind on the old address.
        - **20 Dec: there is a domain, ontheway.one** (Op 50), and no outside tester has started yet. Its Resend key is already in DNS. Once Resend shows the domain as verified, the sender can be an ontheway.one address, with the name ontheway.
      - **D2:** the memo's gate governs 31 January; decision 12 governs the 30-day north star. Each is reported next to the other.
      - **D3:** testers are counted by tester codes, each from a personal link opened once.
      - **D4:** switching analytics off sends one last note, so that person counts as not observed.
      - **D7:** no CAPTCHA for the pilot. Turn it on before any public launch.

16. ~~From the walking-bar spec (Op 15).~~ **Decided 19 Dec ("Yes, both"), as recommended:** the finish card after ending from the bar, and straight back into the walk on reopening. Both specs are updated. The questions were:
    - **Ending from the bar on another screen:** show the walk's finish card, the same landing as End on the walk (recommended), or stay put with a short "Walk ended" note.
    - **Reopening within 12 hours with a walk still on:** go straight back into the walk (recommended), or to the walk list with the bar.

17. ~~From the sync re-review (Op 17, F33).~~ **Decided 19 Dec ("No, keep guests"):** testers stay guests, and Profile gets a place to re-enter the tester code.
    - A tester whose browser loses the code isn't counted until they re-enter it or reopen their personal link. That can only push the gate toward "no". The memo records this before any data, and re-entries are reported next to the gate.
    - Before testers start, check on a real iPhone whether an app added to the home screen keeps the code. If it doesn't, the tester instructions say to enter the code in Profile there.
    - The question was **whether every pilot tester should create an account when they join**:
    - **Yes (recommended):** a tester's returns then count from any device, after Safari clears its storage, and from the home-screen app. Each tester signs up once and confirms by email, so the email sender has to reach them first.
    - **No:** testers stay guests, and Profile gets a place to re-enter the code. A tester whose phone loses the code counts as someone new unless they notice.

18. ~~From the sync fixes (Op 20).~~ **Decided 19 Dec ("Yes, all three"), as recommended,** and written into the memo's dated section. The engineer built it in `b9e28bc` (Op 21). The re-check found the final day is 8 February, not 7 (Op 22): a walk dated 31 January can still arrive on 7 February. The memo is corrected. The rules were:
    - **Activation and social conversion count browsers, not people** (recommended). Counting people split one guest into two, so both read about 0 (F24). A person who uses two browsers counts twice.
    - **The gate's breakdown counts a tester under every cue that led to a qualifying start** (recommended). The sub-counts can then add up to more than the total. Before, the pick depended on row order (F26).
    - **Events may arrive up to 7 days late** (recommended; the engineer built 2). A phone that stays offline for a few days then doesn't turn a real return into a "no". A late walk can almost only add a return, so a "yes" on 31 January stands, and a "no" becomes final on 7 February instead of 2 February.

19. ~~From the re-check (Op 22, M5).~~ **Decided 19 Dec ("Every walk"), as recommended,** and written into the memo's dated section. The lead added one cautious limit: walks from before a tester's enrolment day don't count, so a walk from before someone became a tester can't make their enrolment walk look like a return. The memo's decision 17 bullet, which said walks without the code never count, is corrected to match. **Which walks count for a tester?**
    - **Every walk by someone who has used the code** (recommended, as built). Once a browser or account has carried a tester's code, all its walks count, including walks made after the code was lost, once it's typed back in. Codes become random, so nobody can guess one. This catches real returns that the other rule misses, for example after a tester signs out and back in.
    - **Only walks made while the code was on the phone.** Simpler and strictly cautious, but it misses those returns.
20. ~~From the sync engineer (Op 29, F17): a local Postgres 17 for the concurrency tests.~~ **Decided 19 Dec ("Yes, install it"): option 1, with the lead's condition.** The sync engineer installs it after its three follow-ups:
    - scripts off first, then reads the binary package's install script before running it;
    - a nested `.gitignore` entry, so no binaries are committed.

    It then writes the two-connection tests, run only by `npm run test:pg17`.
    - **Why:** PGlite has one connection, so nothing yet tests two sessions at once:
      - two saves to one account;
      - a pull while a save is still committing;
      - a reset during a save;
      - the analytics lock (P4-9).

      These are R1.7's core risks.
    - **Option 1 (recommended):** npm package `embedded-postgres@17.12.0-beta.19`.
      - **What it is:** MIT licence, from github.com/leinelissen/embedded-postgres, with Postgres 17.12, the same version as production. "beta" is the wrapper's own version label.
      - **Size:** about 119.5 MB to download for this Mac, 309 MB unpacked.
      - **Install script:** its binary package runs a small one that restores file links.
      - **The lead's condition:** it goes in a separate test folder with its own package file, so the app's installs and deploys never download it. The tests run only with `npm run test:pg17`, never in `npm test`.
    - **Option 2:** Homebrew `postgresql@17`. Postgres 17.12, 69 MB compressed with 9 dependencies, installed system-wide and not pinned to the repo.
    - **Option 3: neither.** Concurrency stays untested until the two-device check against real Supabase.
21. ~~From the Mobbin audit (Op 32): Mobbin research for the screens that had none.~~ **Decided 19 Dec: yes.** You first answered "Not now", then "sorry i change my mind". Two researcher runs started at once, both read-only:
    - **The near screens:** R11's analytics switch, its note and the tester-code entry; the fix branch's UI choices (R14); and sparse areas (R12). They write `docs/research/2026-12-19-mobbin-analytics-fix-ui-sparse.md`.
    - **The later journeys:** R3, R4, R5, R6 and R10. They write `docs/research/2026-12-19-mobbin-later-journeys.md`.

    Both briefs require "n of N seen" for each flow, links only to results that were returned, and every claim labelled [O], [I], [W] or [P].

    **Done (Op 36).** Both runs finished. The lead checked their call counts and links against their transcripts.

22. ~~Put the hours fix live?~~ **Decided 20 Dec: "Yes, deploy it". Deployed (Op 37).**
    - **What it is:** `hotfix/common-hours` (`7aa9275`) is the live commit `b3b531f` plus the City park hours (06:00–23:30) for two Boston Common stops. Nothing else changes.
    - **Why:** every evening the live site tells people the Common, and the holiday walk's tree, are closed. The tree walk's season ends 3 Jan.
    - **How:** `npm run build`, then a manual `npx wrangler deploy` from `../Routable-hotfix`, the same way the live site was deployed.
    - **Undo:** roll back to the current Cloudflare version, `f961c994`.

Product, privacy and cost (after wave 2's directions and specs):
9. Sync design: per-item rows, now specified (`docs/designs/2026-12-19-p0-sync-foundation.md` §14, Op 9).
    - Before the build, decided 19 Dec ("Yes, all six"):
      - no guest sync in P0, so `SYNC_GUESTS` stays off and Safari guests get the 7-day warning (decision 10);
      - add PGlite 0.3.16 as a dev dependency, kept only if it reports Postgres 17 like production.
    - Later, each with its own yes:
      - applying the migrations and deploying;
      - stages 2 and 3 of retiring the old backup;
      - anonymous-user cleanup, held until the re-review's F32 is fixed (Op 17);
      - removing leftover photo files after 30 days;
      - Supabase's email limit before a group sign-up event;
      - stopping `walk_events` once analytics is verified.
10. ~~Durability and trust, the designer's eight questions (`docs/designs/2026-12-19-durability-experience.md` §12).~~ Decided 19 Dec: all eight as recommended ("Yes, all eight"):
    - an ended-early walk is kept with a normal finish;
    - a walk ended before the first stop, with no photo or find, stays out of Your Boston, and End says so first;
    - sign-out clears the browser after checking nothing unsaved would be lost;
    - a guest signing into an account with walks sees what would move, and chooses;
    - delete removes everything (logged walks, uploaded photos, shares) immediately, with no 30-day restore;
    - an offline phone applies a delete when it reconnects, keeping a walk in progress;
    - saving status stays quiet unless a walk isn't safely saved;
    - Safari guests are told about the 7-day rule.
11. ~~Sign-out, guest walks into an account, deletion versus an offline phone.~~ Folded into 10.
12. Analytics, now specified (`docs/designs/2026-12-19-p0-analytics-foundation.md` §9, Op 9).
    - Before the build, decided 19 Dec ("Yes, all six"):
      - **Consent:** analytics is on, with a one-line notice at first launch and an off switch in Profile. Pilot testers also sign a research consent.
      - **EU time zones:** a device in a `Europe/*` time zone sends nothing. The research suggests a lawyer check this before a public launch.
      - **Deletion:** "Delete my walk history" also erases that person's analytics.
      - **Metric definitions,** fixed now, before any data exists:
        - a second walk is any completed walk on a later day within 30 days of the first completion, and the same route again counts;
        - walks the app prompted count, and only the team's own are excluded;
        - only completed walks count as meaningful.
      - **Reported alongside, never instead:** a different route only, self-prompted only, and partial walks with 2+ stops.
    - Later, each with its own yes: retention by hand or with `pg_cron`, adding the team's ids, deploying with analytics on.
13. Discovery imagery and Google terms: no Google photos on the list, the cover source, replacing stored Google content in `routes.json`, the attribution exception to DESIGN.md, a Places UI Kit trial, a capped live billing check, the daily photo quota.
14. ~~A walk in progress.~~ **Decided 19 Dec ("Yes, walking bar").** The original question: may people look at another walk while one runs (that needs a "back to your walk" control); where a walk waiting for Resume shows up; whether starting a different walk replaces it (today it does: one at a time).
    - The review (Op 12) adds evidence. Opening a friend's link mid-walk and tapping Start silently ends the walk in progress (H1). Refusing to leave the walk makes every walk link a dead end.
    - **Decided:** a persistent walking bar on every screen while a walk is on, "Walking: <walk> · Resume · End".
      - People browse freely, and the bar always brings them back.
      - Starting another walk asks first, naming the walk it would end. Still one walk at a time.
      - This replaces refuse-and-return and fixes H1. It's built after fix pass 2 merges.
    - **Spec written (Op 15):** `docs/designs/2026-12-19-walking-bar.md`. The lead's calls are at its top: line 2 reads "Walking to {stop}", and the DESIGN.md changes land with the build. Two questions from it are decision 16.

23. ~~Dry-run the two database changes on production?~~ **Decided 20 Dec: "Yes, dry-run them", once the review passes.**
    - **What:** run m2 (analytics), then m1 (sync), on the live database. Each is one statement that always ends in an error, so everything rolls back and nothing is kept.
    - **Why:** the tests run with full rights on a stand-in. Only production shows whether its real roles and photo storage accept the changes.
    - **Done 20 Dec:** the reviewer passed `43c6b47`, then both dry runs passed and nothing was kept (Op 42).
    - **Risk:** while it runs, sign-ins and photos on the live app may wait. It took about 0.2 s in rehearsal, and it gives up if it can't get a lock within 3 s.
    - **Not included:** applying them. m2 goes first, then m1 with the sync wiring, each with its own yes.

24. ~~The first-launch notice: short, or with the server logs in it?~~ **Decided 20 Dec: "Short wording".** The server-log sentence sits beside the switch in Profile. The wiring updates the analytics spec to match (§6, and decision 1 in §9).
    - **Short (chosen):** "Routable sends its team usage data, like which walks you finish. You can turn that off in Profile." The sentence about server logs (time and IP address) sits beside the switch, one tap away.
    - **Longer:** "Routable sends its team usage data, like which walks you finish, and its server logs the time and your IP address. You can turn the usage data off in Profile." It's four lines on a phone instead of two, and too tall at the largest text size.
    - **Why it's yours:** the analytics spec you approved says the notice mentions the logs.

25. **Let people delete only their usage data, and keep their walks?** To ask once analytics has shipped. Recommended: yes. The server can already do it, so it's one button in the same row.

26. ~~The old address, routable.boston-routable.workers.dev, is switched off. Turn it back on for a while?~~ **Decided 20 Dec: "Keep it off".** The lead had recommended turning it on. `wrangler.jsonc` already keeps it off.
    - **Follows from it:** the 11 guests' records on the server, 17 walks among them, can't be opened or deleted any more by the people who made them, because a guest's sign-in lives in their browser on the old address. They belong in the anonymous-user cleanup, which needs its own yes.
    - **To tidy up, by the founder:** the Google key and Supabase's redirect list can drop the old address.
    - **What's out of reach while it's off:** walks kept only in a browser there, links people already have, and home-screen icons.
    - **Who:** at most 8 accounts and 11 guests. Four accounts and one guest were last there on 19 or 20 December.
    - **How walks move over, with what the app already does:** sign in on the old address, then on ontheway.one. A guest's walks join the account they sign in to (`app/page.jsx:781`). Walk photos and finds stay behind, because they're kept only in the browser.
    - **If it's ever needed after all:** `"workers_dev": true` in `wrangler.jsonc`, then `wrangler triggers deploy`. It changes only that address.
    - **Undo:** the same with `false`.

27. ~~The app's name.~~ **Decided 20 Dec: ontheway**, with the domain ontheway.one ("there is a new domain ontheway.one. So the new name is ontheway"). One lowercase word, as you typed it and like the logo (`DESIGN.md` › Copy).

28. ~~The analytics review's five questions (Op 64).~~ **Decided 20 Dec ("Yes, go with them"), as recommended:**
    1. Deleting walk history always asks the server to erase usage data too. A missing erase function counts as nothing to erase, so there's no false failure and no retry. The confirm mentions usage data only when the build sends it.
    2. Right now picks count as recommendations: acceptance counts `suggestion` and `discover` opens. Near me and Pick a place record what they show, once it's on screen.
    3. A walk made in the editor gets its own origin, `made`, never that of the walk opened before it.
    4. A guest who came by link and walked skips Welcome next time, through a note in the browser instead of an anonymous session.
    5. The deletion record drops the walk and photo counts.

### Next: P0 wave 2

- **In progress:**
  - **Resumed on 20 Dec, 10:41,** after the usage limit stopped both engineers and an app restart stopped QA (Op 39).
  - **ontheway is live** at ontheway.one since 20 Dec, 20:04 UTC, with the P0 fixes, the delete fixes and the new name (Op 54). Live since 20:59 UTC: `09517cb`, which adds the status-bar fix (Op 57). The old address stays off (decision 26). You opened it on your phone, and Google's map showed (Op 55).
  - **Status bar colour** (Ops 56, 57, 59): the theme-color tag went live (Op 57), but the user's iPhone still showed a light bar. iOS 26 takes the colour from the page's top edge, where Google's grey map sat. The fix is a theme-coloured strip along the top on phones (Op 59): checked on a simulated iPhone and deployed (Op 61). On the user's iPhone it now follows the appearance (Op 61, observed). The user then asked for the Find a walk sheet's shade, and for the sheet to stop showing an empty page when pulled far; both are built with fewer spot icons zoomed out (Op 62) and deployed (Op 63). The user checked all three on their iPhone: "Looks right".
- **Done:**
  - P0 defects that need no decision, on `fix/p0-integrity` in `../Routable-p0-fixes` (Op 4);
  - migration history reconciled (Op 5);
  - durability and trust directions (Op 6);
  - revoke applied (Op 7);
  - scripted burst deleted (Op 8);
  - sync and analytics specs (Op 9);
  - independent review of `fix/p0-integrity` (Op 12);
  - spec review (Op 13), the SQL fixes (Op 16) and their re-review (Op 17);
  - walking-bar spec (Op 15);
  - sync and analytics code, reviewed and ready to wire in (`0cb5e28`, Ops 42 and 43).
- **Walking bar (decision 14):** specified (Op 15). It's built on a branch from `feat/phase1-engagement` once the fix branch merges and analytics is wired in (Op 42). QA turns AC-1–19 into e2e tests, and the designer checks the build. It also closes L2.
- **Analytics client next (O2):** `lib/analytics.mjs` is built (Op 25) and reviewed (Op 27), and the review's fixes are built (Op 29). m2's production dry run passed (Op 42). Its six additions are built (Op 47). Its wiring into `app/page.jsx` (`docs/plan/2026-12-20-analytics-wiring.md`) goes next, before the walking bar, once fix pass 6 merges. Its screens are designed (Op 45). Switching it on waits for the wiring's review. Then m2 is applied and the app deployed, each with your yes.
- **Before testers start, on a real iPhone** (no agent can do these):
  - when a photo is picked, Safari hands over a JPEG, now that HEIC isn't accepted (QA, Op 19);
  - an app added to the home screen keeps the tester code (decision 17);
  - a real walk: start, lock the phone, come back to Resume, finish, and see the saving states (QA, Op 26);
  - after testers' accounts exist: a two-device sync check against real Supabase, which needs your yes (QA, Op 26).
- **Also before testers start:** a privacy page. The app has none (Op 45). The team drafts it from what the code really does, and you approve the words.
- **Order of the builds:** analytics ships before the sync client, so the pilot's 32-day observation window isn't spent waiting (review O2, the lead's call).
- **Merge order:** `f66ac51` merged on 20 Dec (Op 40). Fix passes 5 and 6 merged the same day (Op 49). `feat/p0-sync` then takes both in before its client build, because both touch `app/page.jsx`.
- **Then:** your before-the-build answers (9 and 12) and the spec review → build the sync foundation, tests first (PGlite for SQL), then the durability experience on top of it, as decided in 10 → independent review and QA → production steps one at a time with your approval.
