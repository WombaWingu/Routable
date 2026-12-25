# Your Boston as lights

Your map of Boston at night, with a light for each time you stopped somewhere on a walk (`NEXT_PUBLIC_LIVING_CITY`, `lib/features.mjs`). Off, Me has the drawn map and a replay its own last picture, as before. The founder chose the look on 25 December 2026 ("Orbital Light", refined); what it must always do is in DESIGN.md › Your Boston as lights.

**The idea: a light doesn't glow, it shows a bit of the city.** It stands at a door, and you see the street there, the walls that face it, the trees or the water. From high up a quarter you know is a grain of warm houses. So no two lights look alike, one walk is already a picture, and there's no pin.

## What a light means

What counts as a visit is settled in `lib/visits.mjs` ([places.md](places.md) › Your visits) and nowhere else. It's worked out each time and never saved: a deleted walk takes its lights along, and the next person on this phone finds nothing.

| On the map | Means |
|---|---|
| A light | One time you stopped there, on a walk you finished or ended early |
| Several beside each other | You went back. None gets larger: a brighter place would say it's worth more |
| Pale to deep amber | The time of day the walk ended |
| A small cross, in no color of the day | You added the place yourself, so nobody knows the hour |
| Nothing between two lights | We don't know the way you went. The pool of light at one door never reaches the next one's, and some roofs near a light stay dark, or a row of them would read as a street you walked |
| Nothing, but its name under "Not on the map" in the list | Nobody knows where it is but you. Its page has "Put it on the map". The map itself says so only when nothing at all has a light: what we lack isn't news every time you look |

A light stands where **our own list** says the place is (`lightPoint` in `lib/open-places.mjs`), where its name leads and the walk bears it out, or where you put it yourself ([places.md](places.md#a-place-you-added-by-its-name)); never where Google says. For a long park or a street that's about its middle, which can be a kilometre from where you were in it, and its page says so (`about`) and lets you move it. 198 of the 199 stops of our own walks have one. Where a walk leaves the choice to you ("South End dinner") it's about the middle of the street or the square.

**It can be a door or two off.** Our position of a place is a point on its lot or in front of it; the light stands at the nearest house within 18 m, on the side that looks at that point, and on the ground where there's none. In a street of row houses that can be the neighbor. So the pool in the street says it first and the house second, and the key says so in words.

Its neighborhood is the one the rest of Me calls it by (`areaAt`), so the map, the list and the sentence above them agree. The city's own outlines put the Public Garden in Beacon Hill.

## The parts

Everything is in one piece of code, `app/living-city/kit.js` (26 KB gzipped), fetched through `load.js` as Me or a replay opens, and only with the switch on. The first screen carries only the hook that asks for it, and the styles.

| Where | Its one job |
|---|---|
| `scripts/city/build.py` | The city's and the state's open data → `public/city`. `scripts/city/sources.json` says what went in, whose, under which licence, and the checksums; `build.test.mjs` holds every file to it, `--check` rebuilds and compares (82 s) |
| `lib/living-city.mjs` | Which places have a light, where the map opens, where the ending rests, its timing, which photographs belong to a place, and every word. Pure, tested |
| `app/living-city/town.js` | Reads the files: shore, parks, streets, every roof with its height, a square at a time. Sets the trees in the real parks by a rule, the same ones each time: they alone are ours |
| `app/living-city/orbital.js` | The look: the city, the water, the lights, and which names there's room for |
| `app/living-city/atlas.js` | A camera over painted plates. Still in Me; in the full view a finger, a wheel, keys and buttons move it |
| `app/living-city/your-city.jsx` | The picture in Me, the full view, its list, the pages of a neighborhood and of a place, the key, and what's said when something is missing |
| `app/living-city/ending.js`, `use-ending.js` | The end of a replay, and whether it plays |

**The files.** `middle.json` (51 KB gzipped) has the sea, and eight kilometres by eight round the Common with their parks and streets: Central Square to the airport, Charlestown to Roxbury. The ground round it lies in 37 squares of 4 km (`ground/`, half of them under 3.5 KB, the largest 12), and the roofs in squares of their own, in three grades. A phone asks for the squares it looks at. The ground and the roofs each lie in a folder named by its own checksum, so a phone may keep them for good (`public/_headers`), and a new one of the two leaves the other alone:

| Grade | What | Drawn | Squares | All of it, gzipped | The largest square |
|---|---|---|---|---|---|
| `blocks` | houses that touch, as one | from 5 m to a pixel up | 97 of 2 km | 0.3 MB | 8 KB |
| `houses` | every house | 2.6 to 5 m | 330 of 1 km | 2.0 MB | 19 KB |
| `roofs` | every part of a roof that has a height of its own; in Boston, and whole in every square Boston reaches into, because a phone fetches one grade of a square and nearer must never show fewer houses | under 2.6 m | 191 of 1 km | 1.8 MB | 27 KB |

A phone asks only for the squares it looks at, from our own site: a picture in Me is 3 to 25 of them, and it keeps 90 at most (`KEEP`, about 1 MB each once drawn). Nothing in a request says why, and it goes to nobody but the site the page came from. But Me opens on your own places, so the first requests show our host, beside the address of your connection, roughly which neighborhoods you've walked in, once per phone. That belongs in the privacy text ([legal](../legal/README.md)).

**Whose roofs.** 128,608 parts of roofs from the City of Boston's Planning Department, with heights it measured (public domain); ten towns round it from MassGIS, a public record anybody may use with its credit, which stands in the key and in Settings. MassGIS states no heights. There, and where the city has none, a house gets the median of its neighbors of the same size and kind. Together 230,799 houses. The key says that some heights are estimated.

**Whose ground.** In Boston the city's: its water, its open space, its streets. Round it the state's, from the same MassGIS (three files of the whole state, 217 MB, of which the build keeps what lies on the map): the rivers, the ponds and the sea, its open space, and its streets, all of them in the ten towns whose roofs we have, and only the main ones further out, so that the city goes on into the dark and doesn't stop at a line. The state's classes are drawn so that as many of its streets are main streets as of the city's (a third).

**Where the two meet.** The city's water closes the Mystic, the Malden, Chelsea Creek and two bays off with straight lines up to 2.8 km long. `CLOSED_OFF` in the build takes those shapes out and the state's water fills them; the state's shore, which is coarser, keeps 45 m off Boston's own land; and the build stops at a shore that's only a straight line across water. Streets and parks are cut where a square ends, and joined again on the canvas. A pond isn't: it's whole in each square it touches, or its shore would run along the edge.

**The picture leans a little.** Each roof is moved north by a third of its height, so you see the walls that look south, and a lit doorway has a wall to fall on. No camera, no 3D, no library: plain canvas, so there's nothing a phone could be without but the canvas itself. Nothing is ever read back from it, so a browser that scrambles canvases against tracking shows the map like any other.

**Painted once, then moved.** A picture is painted a few milliseconds at a time (`slowly`), each step a task of its own, and then the browser only moves it: nothing is drawn anew while a finger is on it. The shapes of a square's houses are made once, sixty at a time, and kept with it; whoever is stopped half-way goes on from there.

**Nowhere is bare ground.** Where a view reaches past what's painted, the city is there first in a few strokes: its ground, water, parks and streets, without a house, on a canvas a sixteenth the size (`rough` in `atlas.js`). The real picture fades in over it. That's how Me begins, and how the full view goes on round the picture you touched.

## How near, and what you see

| Metres to a pixel | The city | Lights | Names |
|---|---|---|---|
| over 7.4 | whole blocks, with a little more of the moon on them | a few warm houses round each place, so that a quarter gets warm by many places and never by one; each visit a point; in a park or on a bridge the green or the water has the light, 120 m round it at most: any wider and a pond would be filled to its shore, like a shape somebody has selected | at most six neighborhoods or towns, no places |
| 2.6 to 7.4 | blocks, then houses under 5 | doorways, and the houses round them | six, and four places: the last walk's first; water |
| under 2.6 | every part of a roof, walls, trees | the doorway, the street, the walls that face it | up to eight places; a neighborhood only where there's none |
| 0.92, a place that was picked | its door | the same | none: its page has the name, the days, the walks, and the photographs taken there |

A photograph is a place's when it's from a walk that stopped there, was taken within 60 m of it, and no other stop of that walk is nearer; or, where the phone didn't know where, when it was taken on the way there (`photosAt`).

A name is never nearer to another neighborhood than to its own, or it isn't there (`namesOn`). A neighborhood you've stopped in has it in the dark over its lights, 24 px clear of them where that can be. On a phone 320 px wide there's one fewer of each. Names are chosen for where the map is going, and only travel while it moves. Touched, a neighborhood's name opens its page and a place's name its own, with 44 px of height; a light within 8 px of the finger comes before a neighborhood's name, or one that stands under a name couldn't be touched.

## Where it opens

As close as what you've walked lets it (`opening`), in metres across the picture:

| | Across |
|---|---|
| No walk | 4,300: the river, the old city, the harbor |
| Up to three walks | as wide as they are, 650 at least; over 6,000, the latest alone |
| Up to ten | as wide as they are, 1,300 at least: a neighborhood |
| More | nine tenths of the visits, 4,300 at least |
| Never more than | 9,400, or most of it would be the dark past our roofs. Then it's where most of the visits are |

A place counts once, so many walks to one museum stay close. A note says how many places are further out.

## When something doesn't come

| What | In Me | At the end of a replay |
|---|---|---|
| The code, `middle.json`, or a canvas | The drawn map there was | Today's ending |
| Our list fails | The city, "Your lights can’t be shown right now." and Try again; the places are in the list | Today's ending |
| Our list is late | After 4 s the city, and the lights when they come | Today's ending |
| The code or the city is late | After 2 s "Your map is on its way."; after 8 s the drawn map there was | Today's ending |
| A square of ground or of roofs | The city without those streets or houses, the lights all the same; it's asked for again with the next picture, and never while nothing moves | The same. After 12 s without an answer it goes on without |
| No place of it has a position | "Your places aren’t on the map." and See them | Today's ending |
| No room (a phone on its side) | — | Today's ending; turned meanwhile or while it rests, the night without the map until it's upright, and then at once the map as it was |

The ending is settled once, as the film comes to its reflection, and never changes half-way. Nothing says that another one was possible. Finishing, saving, the postcard and Watch again don't know about it.

## One moment, not two

Me's own moment for a new neighborhood comes once, and not at all when the ending has shown it. A replay says what its walk brought each time it's watched, also years later and after Me has had its moment: that's what it's a replay of. The ending sets its name in at 2.2 s and takes it off what Me still has to show (`keepOnMap`). Closed before that, or never watched, it's left for Me, where the lights come on once as it opens.

## The end of a replay

2.3 s, 1.6 for a walk you know (`script`). From 0 the camera pulls away from where the film rested, over the real roofs, for 0.9 s; the film's own ground is gone by 0.3 and its line by 0.75. Then each stop you reached lights up, first its point and then what that falls on, 140 ms apart or closer, so that many take no longer than few. At 1.6 s the lights from before and the names come round them, and the line of words. Every button works from the first frame, and a tap on the picture has all of it done in 150 ms.

Two plates of the city (where the film rests, and where the camera goes), the lights from before, and two small canvases for each stop are painted while the film plays, 4 ms a frame at most. Then nothing is painted any more.

## The list

Every place by neighborhood, the one you've stopped in most first. With more than twelve places all are folded but the first. "Show on the map" opens the neighborhood's page, the same one its name on the map opens: its portrait, since when you've known it, your photographs from there, and its places. What isn't on the map comes last, folded too, with the reason.

## For everyone

The canvas is hidden from screen readers, because the list beside it says all of it: every place by neighborhood, how often and when, and each time opens that walk. The end of a replay is said in its status line. Everything can be reached with the keys: the arrows move the map, plus and minus zoom, zero goes back. With Less motion nothing travels.

## Speed

A production build in headless Chromium at a quarter of an M5's speed, 390 by 844 at three pixels to a point, files from the same machine and nothing else running, 25 December 2026. The histories are made up from our own walks. No phone has been measured.

| Walks | 0 | 5 | 100 |
|---|---|---|---|
| Me: a city is there / it's finished, with its roofs and lights | 142 / 630 ms | 227 / 869 ms | 338 / 1,252 ms |
| The full view: a city from edge to edge / finished | 70 / 620 ms | 112 / 831 ms | 163 / 984 ms |
| One step nearer, until it's sharp again | 0.4 to 1.5 s | 0.4 to 0.9 s | 0.4 to 0.8 s |

What's there first is the city without a house; the roofs come over it with the lights, and the lights wait for them 1.5 s at most. **No step of the painting takes 50 ms.** Me's own page has one task of 57, 101 and 153 ms as it opens, with or without this map. The page's memory was 68 to 77 MB in all three.

The end of a replay is painted 2.1 to 3.9 s after the replay opens; it's needed after 10 s at the earliest. In the film meanwhile and in the ending no frame took over 17 ms. In Safari, in Apple's simulator on the same Mac at full speed, the ending had three late frames of 235, the longest 48 ms.

Four things made the difference. A browser only notes down what's drawn on a canvas and paints it when the task is over, so each step is a task of its own and the next one's clock knows what it really cost on this phone (`slowly`): a fast one is done in a second, a slow one takes its time. A square's houses become shapes sixty at a time, and whole blocks do from high up: a square at once took 480 ms. Safari took 50 to 120 ms for a single light as long as every wall had a gradient of its own; three plain tones look the same. And each light in the ending is a small canvas of its own that's only moved and faded.

## Known limits

- One of the 199 stops on our own walks has no light: "Nearby brewery or cafe", which only you know. 35 stand only about where the place is (`lights` in the list): a street's middle, a square.
- The names people give are looked up in data nobody has read. About one light in twenty-five found that way stands somewhere else, mostly by a few hundred metres ([measured](places.md#a-place-you-added-by-its-name)); the page says how we know it, and "Move it" is beside that.
- A square of ground that can't be fetched leaves bare land there, where there should be water too, until the map is next pushed.
- `shortcut:` painting is done on the page's own thread in small steps. If a slow phone drops frames, move `picture()` to a worker (`OffscreenCanvas`, Safari 16.4 and later).
- Checked in Chromium, and by eye in Safari in Apple's simulator (iOS 27.3): Me, the map, a neighborhood, a place, the key, a replay and its ending. Not on a phone, and not with a real screen reader.
