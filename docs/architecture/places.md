# Places of our own

A walk used to know only the places someone had written a walk through, and those carry Google's names, positions and hours. This is the other list: ours, made from open data and from what people have checked. **On since 25 December 2026, on the founder's word** (`.env.production`): the places on the map while you put a walk together, all of them; and suggested walks, only from places the founder has checked. The file is in this repository since that day.

| File | Its one job |
|---|---|
| `scripts/places/fetch.py` | The raw open data into a folder outside the repository, with `sources.json`: whose each file is, its licence, when it was read, its checksum |
| `scripts/places/` (the build) | Raw data and people's corrections in; one file, a report of what changed and a list for a person to look at out. The same input gives the same file |
| `public/places/LICENSES.txt` | What the list is made from, that we changed it, and the whole text of two licences and Foursquare's notice. They ask to go wherever the list goes: Credits links to it, and the build refuses the list without it (`release.mjs`). **A new source's terms go in here** |
| `public/places/boston.json` | What the app reads, once, when something first asks. Not at launch |
| `public/places/names/` | 20,000 more names round Boston and about where each is, in 256 files of 1.5 KB: for the places people add to a walk themselves ([below](#a-place-you-added-by-its-name)). Never suggested, never shown |
| `scripts/places/name-index.mjs`, `lib/place-names.mjs` | Write and read those. The rule for which names are one stands once, in the second, and the first uses it |
| `lib/open-places.mjs` | Reads it. The only module that knows its shape. `lib/our-ids.mjs`: whose an id is, for code that asks nothing else |
| `app/list-kit.jsx` | Everything in the app that only this list needs, as one piece of code fetched when something first asks (`useListKit`). The first screen carries none of it: import from it, never from `more-walks`, `places-layer`, `places-nearby`, `walk-check` or `around-event` directly |
| `scripts/places/release.mjs` | `npm run build` runs it before and after: no build with `preview`, none with a switch on and the list missing, and the list taken out of a build that doesn't use it |
| `lib/place-profile.mjs` | **Where Google is kept out:** a card, a picture or a kind asked for one of our ids is answered from our list |
| `scripts/places/kinds.mjs` | Every kind of place, once: what the map calls it, who may go in, what it's usually good for, its usual hours |
| `e2e/fixtures/places.json` | A made-up Boston in the same format, for tests and map work (`node scripts/places/fixture.mjs` writes it) |

**The file, packed** (`v: 2`): `kinds` says once what every place of a kind shares; `places` is a row a place, `[n, name, lat, lng, kind, neighborhood, trust, on the city's food list since, { what's its own }]`; `same` maps another id (Google's, or ours for a place that was in the list twice) to `n`; `lights` gives about where a stop of our walks is that has no one position (a street, a mall, a square), `[lat, lng, neighborhood]`, and a `1` after it where that's only about there (a street, a mall, a square). `shared` lists the places whose name another place round Boston has as well (Overture knows one more than 300 m off). A place's id is `ourId(n)`, `otw_bos` and seventeen digits. Who said what, and when, isn't in it: that's the build's audit file, kept privately.

## Rules every part keeps

**1. Whose id.** A place of ours is `otw_` and 20 letters or digits, made once and never used again for another place. It goes wherever a stop's `placeId` goes: walks, shares, walks with friends, saved walks. The database already takes it. Ask `isOurs(id)`; never look at the letters elsewhere. A place that's gone or was in the list twice keeps its id, marked, so a walk that has it still opens: a walk carries its own copy of each stop's name and position.

**2. Whose position.** A position that came from Google may be put on Google's map and nothing else. It is never held against an outline, never drawn on a map of ours, and never used to match, check or correct a place of ours, by a script or by hand. `ownPoint(list, id)` gives our own position for a place, also for one a walk knows by Google's id (`same` in the file), or `null`. No answer means words and no mark, never a guess. `lightPoint` also answers with `lights`: near enough for a light on a map of the whole city (living-city.md), never to walk to, measure from or suggest by. Each comes from a dated `light` row in `corrections.json` that names the source's place, or the street whose middle it is.

**3. Who says so.** The build keeps, for every field, which source or person it came from and when. It stops if a source isn't named in `sources.json`, or states no licence that lets us keep and change it. Left out: the city's layers without a licence, OpenStreetMap (its licence would follow the list), anything of Google's but the id.

**4. Unknown is unknown.** Nothing in the file means nobody knows. It isn't zero, isn't "closed", and is no reason to recommend a place. What comes only from the kind of place (a bakery takes about 20 minutes) is in `guess`, and said as "about". `hours` holds real hours only. `usual` holds the kind's, which may rule a stop out and never promises one.

**5. Two sources say it exists; a person says it's good.**

| `trust` | How it's earned | On the map, to look at | In a walk we suggest |
|---|---|---|---|
| `checked` | A person looked, with the date | Yes | Yes |
| `confirmed` | Two sources that don't share an origin, or the city's own public place | Yes, said to be unvisited | Only in the private preview |
| anything less | | No | No |

No script and no assistant writes `checked`. What an assistant read on a place's own site is a source with a date, not a visit.

**6. What a person put right stays right.** Corrections are a file of their own, laid over every build. A new month's data never changes one, and never takes a place out of a walk someone has saved.

**7. A build that looks wrong isn't used.** More than 5% of the places gone, a neighborhood emptied, or a source that isn't allowed: it stops, says so, and the last good file stays.

## How the list is made (`scripts/places/build.mjs`)

`PYTHON=<python with duckdb> node scripts/places/build.mjs --raw <raw> --out <private folder> --app public/places/boston.json`. Seconds, no network. The private folder holds what the build reads besides the raw data (`ledger.json`, `corrections.json`, `sites.json`) and what it writes (`boston.json`, `boston.audit.json`, `curated.json`, `queue.json`).

1. **Every file** must be in `sources.json` under a licence on the allowed list, with the checksum it says; every Overture record under CDLA, Apache or CC0. Every page a place was read on is named there too (`node scripts/places/pages.mjs <raw> <sites.json>`): whose, when, and that only facts were taken.
2. **Overture's places** of a kind we'd send someone to (`OVERTURE` in the build), in the city's outlines, not closed, not a food bank or a gym, and not a chain: a brand Overture names, six or more places under one sign's name in our box, or a name on `CHAINS` (`chainOf`: brands with many branches beyond Boston, hotels' and supermarkets' own counters, and local chains whose names vary, each with why; what a brand is comes from general knowledge, so a person's word overrules it). Two or three places under one name, all here, is a local group, not a chain; so is a group with a few places in a few cities. Two alike names within 75 m are one.
3. **A second witness** by the name the place *trades under* (`names.mjs`; a word that only says where or what never counts), within 150 m: for food the city's inspections (an active licence; the last visit not "out of business"; airports, the ballpark, delivery kitchens, college dining rooms and members' clubs out), else the licensing board's restaurant licence; for stages, screens and games the city's entertainment licences; for bowling and billiards the licensing board; for the rest the place's own page, read with a date (`sites.json`). A licence that matches only a company's name, when it trades as something else, waits for a person. Places that share one licence are one. A food place takes the city's position for its licence.
   **Not for the public**, out: a licence held by a hospital, a school or a college; one held by a contract caterer; a production kitchen; a liquor shop by its name; members' clubs, airports, the ballpark, the arena, delivery kitchens. A door is judged by the licence's address and by the place's own (`DOORS`), since one the licensing board confirms has no address there. **Waiting for a person**: a place only the licensing board knows, at the same door as one the inspectors found (`sameDoor`: usually whoever was there before), a name that says hospital or school, a building that's mostly a college's or a hospital's (`theirBuildings`; an office tower with a college's desk in it isn't), a licence that puts it "@" somewhere else or names a unit (lower level, kitchen no.), an address where makers share kitchens (`sharedKitchens`: most of its licences name a unit; a food hall with as many doesn't), a food shop with a take-away alcohol licence, and a last inspection more than a year before the list.
4. **The city's own places:** open space by its kind and size (no ball fields, medians or zoo; only the six burying grounds the city opens, with its hours), libraries with their hours from the library's pages, designated landmarks that still stand (to look at, never a stop). A park under ten acres where everything a source names inside is a field, a court or a league waits for a person. A green under an acre is `minor`: on the map, a stop only once a person has checked it. Under the line: Brighton Common (0.5 acres), Coppens Square (0.4), Mt. Bowdoin Green (0.5), Worcester Square (0.3), Union Park (0.4), Winthrop Square in Charlestown (0.9), and also the Paul Revere Mall (0.8), which is why a person's check lifts it; over it: Titus Sparrow Park (1.75), Copley Square (1.85), Blackstone and Franklin Squares (2.4). A park so long and thin that no one point stands for it is `minor` too (`isStrip`: the Southwest Corridor's pin is four and a half kilometres from its far end; also the Charles River Reservation, Commonwealth Avenue Mall, the harborwalks); a beach isn't, it's walked along. Its pin is its middle or, where that's in the water, the nearest ground in its outline with 8 m all round (`landFor`): Jamaica Pond's was 150 m out. None near: it waits for a person.
   **Closures with dates** (`closed: [[first, last]]`, Boston days, both included, from the page that says so) rule a place out on those days (`mayRecommend(place, level, dayKey)`, `closedOn`), and its card and a walk you put together say until when (`closureWords`); a season without dates sends it to the queue. A page's hours for the season the list is built in become its hours.
5. **Corrections**, then **the founder's checks**: a row of `lib/place-facts.mjs` with a ✓ makes its place `checked` on 22 December 2026, with the founder's numbers.
6. **Our walks' places** (`curated.mjs`): by the stop's name and the street address in its own `query`, against the city's address points and places and Overture's names and addresses. A strip (a harborwalk, a mall along an avenue, more than 400 m long and under 40 m wide) is no one point; an answer more than 250 m from the street the stop's own words name is somewhere else. Both stay unresolved. A stop's position and the walk's line are never read (a test holds it to that). A place found this way that isn't on the list already is `listed`: there for its position, never shown or suggested. What's ambiguous stays unresolved, with the reason, in `curated.json`.
7. **Ids** from the ledger (`ledger.mjs`), then rule 7, then the file. A person who means a bigger change says why with `--accept "…"`; the audit keeps it. `same` maps our walks' Google ids, and the ids of places merged into another, to ours.

`2006` as the year on the city's food list means 2006 or earlier: the list starts there.

**For a person to read** (all into the same private folder): `node scripts/places/report.mjs <out> <block groups>` writes `numbers.md`, every number with what it counts out of. `node scripts/places/measure.mjs <boston.json> <block groups> --every 1 --out <out>` asks the app's own search what people would be offered from the middle of every census block group at four times of a January week, one rule at a time, and how far a person's checks would take it (`suggestions.md`; `exposure.json`, how often each place would be offered). `node scripts/places/review.mjs <out>` writes `review/index.html`, offline: forty in Dorchester, Mattapan and Hyde Park first (the twenty most offered and twenty by lot, mixed, no score shown), then everything, most offered first, then what waits; each answer (fine, change, hold, take out) exports as rows for `corrections.json`. `node scripts/places/evenings.mjs <out> <raw>` drafts leads for after nine that aren't a bar (`evenings.json`): a licence's closing time is a limit, never shown as hours.

## Your visits

Your map of Boston (`NEXT_PUBLIC_LIVING_CITY`) is worked out each time from the walks you've finished (`placesVisited` in `lib/visits.mjs`, from `completions`, [journey-data.md](journey-data.md)). It's never saved, so deleting a walk is enough. The map, its list and the end of a replay all read that one function; none of them reads a stop's own `point`, which may be Google's.

| What's kept | On the map |
|---|---|
| A stop you said you'd reached, on a walk you finished or ended early | A light, at our own position. Without one: its name in the list |
| A walk you logged by hand | A mark that looks different: on your word |
| A stop you searched for or typed, that goes by another id or none | The same, if its name leads somewhere (our list, or the names above) **and** the walk bears that out ([below](#a-place-you-added-by-its-name)). A name alone could be anywhere, and Google's position plays no part |
| A place you put on the map yourself | Where you put it, before anything else we know |
| A record with something missing: a stop without a name, a finish without a time | Nothing for that one; the rest as ever |
| A stop you skipped, a plan, a heart, a friend's walk, a place you only looked at, a leg you rode | Nothing |
| A walk where nobody knows which stops were reached: a friends' walk only marked as walked, a finish from before 20 December 2026 | Nothing, as the replay calls those stops planned (`stopsSource`) |

The planned line is never shown as where you walked, and the app keeps no track (`journey-data.md`).

### A place you added by its name

The app's search is Google's, so a place somebody picks there has a name and an id of Google's, and a position we may not put on this map. Until 25 December 2026 nearly all of those were "not on the map". Now, in this order (`whereOf` in `lib/visits.mjs`):

1. **You put it there** (`spot: [lat, lng, when]` on the stop itself, and the place's key where only its name had led there: moved, it's still that place). "Put it on the map" is on the page of every place without a light, and "Move it" wherever we aren't sure. The map moves under a mark that stands still, and stops where the mark would leave it; a line says where the mark is, by the nearest place we know. The spot is kept with every stop that is that place, inside the walks' own records: so it goes to your account with them, a deleted walk takes it along, and a share never has it (`shareProjection` sends a name, an id and a position). Two phones: the later hand wins, and a damaged spot never does (`spots` in `lib/profile-sync.mjs`).
2. **We know its id**, from our own list or a light.
3. **Its name leads there, and the walk bears it out:** a stop we know by its id is within 3 km, or another name on the same walk leads to within 1.5 km. A name with branches, up to six, needs company within 1 km (or, where none has that, a stop we're sure of within 1.5), and only one of them may have it: the branch you were at may be missing from the data. Its page says "We found it by its name, so it could be another place."
4. **Else it's a guess** (`maybe`), never a light: the one nearest the rest of the walk, within 3 km of it. "Put it on the map" opens with the mark on it, and one tap says yes. Of several branches with nothing to tell them apart we don't pick one.

**This is strong evidence, not proof.** Two names that both lead to one corner of Boston are seldom an accident, but they can be: the branch that isn't in the data, a place that has moved. A walk in another city can do it too, if it has two such names: the app's search answers only for Boston's own area, but a place can be picked on the map anywhere. Two neighborhoods say nothing for each other, since every city has a Chinatown and a Downtown.

**Which names are one** (`partsOf`, `fits`): without capitals, accents, "the", and the words at the end that only say what kind of place it is or which branch ("Central Perk Coffee Co", "Central Perk"; "Giacomo's North End", "Giacomo's"). Where both names say a kind, the kinds have to agree: "Union Market" isn't Union Bar & Grille, and Boston Common Coffee isn't the Common. Never cut down to a neighborhood, and a name that says only what a place is ("Home", "Dog Park") leads nowhere: some business goes by each of them.

**The names** come from our own list; then the neighborhoods and squares where the app's own maps have them, and our walks' lights, each "only about there"; then Overture's places in our box, closed ones included (a walk may be from last year). More than six places of one name say nothing. A park or a museum on our own list is the one, whatever stray points of its name there are.

**People's own names are left out.** Overture also has trainers, photographers, tutors and advisors under their own names, at home as often as not, and some of them under "restaurant" or "park". So the index has only kinds of place somebody stops at on a walk (`KINDS`), only what somebody vouches for (`isVouched`: people's pages come with a confidence of 0.4, registered firms without a site), nothing that names a trade or a firm by its papers (`TRADE`), and nothing that reads like a person's name unless a word in it says it's a place (`isPerson`). That's a filter, not a promise: of the 20,000 names, only the two thousand or so that don't say what they are have been read, and by a program and an assistant. It costs shops and restaurants that have only their owner's name; those stay without a light until somebody puts them on the map. Whoever finds a person in there: take the name out in `name-index.mjs` and build it again.

**Measured,** by names only, as if somebody had added each place by hand:

| | Where it is | Off | No light |
|---|---|---|---|
| Our own 65 walks, 198 stops (within 200 m; 900 for a street) | 178 | 2: a restaurant that has moved, and a pond, 209 m off | 18, six of them with a guess, all six right |
| The independent reviewer's 53 walks round Boston, 141 stops | 100 | 4: three by 320 to 350 m; one where we disagree about where it is | 37 |
| Our own walks again, with none of our places in the index, as for somebody else's favourites | 75 | 10: eight large parks or streets, two that have moved | 113 |
| 42 days in other cities, 230 names, some of them chosen to fool it; and ten of nothing but neighborhoods | – | 0 | all |

A phone asks for the files its names are in, 1.5 KB each, and only for names it can't place otherwise.

## On the map, while you put a walk together

`NEXT_PUBLIC_PLACES_LAYER`, from the first place you choose on, and in the editor. The places are those of our own walks and this list, each once. None of it asks Google anything: not the switch, not pushing or zooming the map, not a place's card.

| Where | What it does |
|---|---|
| `lib/places-layer.mjs` | Which places have a pin. Settled once for every whole zoom over the whole city (20 ms for 1,700 places), each zoom on top of the last: so nothing blinks as the map is pushed about, and a closer zoom only adds. Pins keep `GAP` px apart, names never lie over one another, a walk's own pins and names have the map first |
| `app/use-places-layer.js` | The kit, once for the whole page (`useListKit`); whether the places are on, where the map is, the list's coming or failing, what's known of a stop (`about`) |
| `app/places-nearby.jsx` | The switch, the list beside the map, and what a place would mean for the walk in its card |
| `lib/walk-check.mjs` | What a walk you put together comes to, and what's in its way: shut when you'd get there, longer or dearer than you set, a long way at one go |

Tests: `e2e/places-layer.city.spec.mjs` on the app's own map, `e2e/places-layer.citymap.spec.mjs` on Google's with a stand-in and no other switch on. `E2E_ONLY=city,citymap npx playwright test` starts only their two servers.

## Adding a place

One of ours becomes a stop like any other: `{ placeId, name, point: [lat, lng], primaryType }`, with no hours unless they're real. A walk never holds the same place twice, also when it's known by two ids: compare `list.own.get(id) ?? id`.
