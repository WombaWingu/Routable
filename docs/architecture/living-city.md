# Your Boston as lights

Your map of Boston at night, with a light for each time you stopped somewhere on a walk. **Provisional and switched off** (`NEXT_PUBLIC_LIVING_CITY`, `lib/features.mjs`): the founder still chooses the look. Off, Me has the drawn map and a replay its own last picture, as before.

**The idea: a light doesn't glow, it shows a bit of the city.** Round a place you see the roofs, the trees or the water that are really there. So no two lights look alike, one walk is already a picture, and there's no pin.

## What a light means

What counts as a visit is settled in `lib/visits.mjs` ([places.md](places.md) › Your visits) and nowhere else. It's worked out each time and never saved: a deleted walk takes its lights along, and the next person on this phone finds nothing.

| On the map | Means |
|---|---|
| A light | One time you stopped there, on a walk you finished or ended early |
| Several beside each other | You went back. None gets larger: a brighter place would say it's worth more |
| Pale to deep amber | The time of day the walk ended |
| A small cross, in no color of the day | You added the place yourself, so nobody knows the hour |
| Nothing between two lights | We don't know the way you went. Some roofs near a light stay dark, or a row of them would read as a street you walked |
| Nothing, but its name under "Not on the map" in the list | We have no position of our own for it. The map itself says so only when nothing at all has a light: what we lack isn't news every time you look |

A light stands where **our own list** says the place is (`lightPoint` in `lib/open-places.mjs`), never where Google says. For a long park or a street that's about its middle, which can be a kilometre from where you were in it, and its page says so (`about`). On 24 Dec 2026, 146 of the 166 stops of the walks open that month have one. The rest are places no source of ours names, or a choice the walk leaves to you ("South End dinner").

Its neighborhood is the one the rest of Me calls it by (`areaAt`), so the map, the list and the sentence above them agree. The city's own outlines put the Public Garden in Beacon Hill.

## The parts

Everything is in one piece of code, `app/living-city/kit.js` (about 23 KB gzipped), fetched through `load.js` as Me or a replay opens, and only with the switch on. The first screen carries the hook that asks for it and the styles: 1.2 KB of script and 1.7 KB of CSS.

| Where | Its one job |
|---|---|
| `scripts/city/build.py` | Boston's public-domain layers → `public/city/middle.json` (whole by itself: Fenway to the harbor, and all the water, 50 KB gzipped) and `outer.json` (the rest, 47 KB, fetched when a view goes past the middle). `scripts/city/sources.json` says what went in, whose, under which licence, and the checksums; `build.test.mjs` holds the files to it, `--check` rebuilds and compares |
| `lib/living-city.mjs` | Which places have a light, where the map opens, where the ending rests, its timing, and every word. Pure, tested |
| `app/living-city/town.js` | Reads the two files and sets houses and trees along the real streets, by a rule, the same ones each time. Nobody's actual house. Past the city line, where we have no streets, there are only specks |
| `app/living-city/orbital.js` | The look: the city, the water, the lights, and which names there's room for |
| `app/living-city/atlas.js` | A camera over painted plates. Still in Me; in the full view a finger, a wheel, keys and buttons move it |
| `app/living-city/your-city.jsx` | The picture in Me, the full view, its list, a place's page, the key, and what's said when something is missing |
| `app/living-city/ending.js`, `use-ending.js` | The end of a replay, and whether it plays |

**Past the city line the city's water layer stops being a map.** It closes the Mystic, the Malden, Chelsea Creek and two bays off with straight lines up to 2.8 km long. `CLOSED_OFF` in the build takes those shapes out, `GO_ON` carries three rivers on for a little by hand, narrower as they go, and `build.test.mjs` looks for such shapes in the finished file: two straight lines over 200 m with a sharp corner between them, away from the city's own shore. If a newer layer brings one back, the test names its corner.

**Plain canvas, no WebGL and no map library**, so there's nothing a phone could be without but the canvas itself. A picture is painted once, a few milliseconds at a time (`slowly`), and then only moved: nothing is drawn anew while a finger is on it.

**Nowhere is bare ground.** Where a view reaches past what's painted, the city is there first in a few strokes: its ground, water, parks and streets, without a house, on a canvas a sixteenth the size (`rough` in `atlas.js`). The real picture fades in over it. That's how Me begins, and how the full view goes on round the picture you touched.

## Where it opens

Up to three walks: close on them, never nearer than 1.9 km across. Up to ten: the neighborhoods they reach. After that the city, as far as most of it lies, and a note says how many places are further out. Each place counts once, so many walks to one museum stay close. If all of it lies past the city line, the nearest neighborhood of Boston comes into the picture: out there no street says where you are. Without a walk: the whole city.

## Names

A name stands at most 43 px from its place and never nearer to another neighborhood than to its own, or it isn't there (`namesOn`). Among lights there are 5 to 14 of them, by the size of the map: where you've been most, the last walk's places, then the rest from the middle out. From close by every place is named. In the middle of a hundred walks no spot is free of lights, so the name of a neighborhood you've been to may lie over two at most. They're chosen for where the map is going, and only travel while it moves.

## When something doesn't come

| What | In Me | At the end of a replay |
|---|---|---|
| The code, `middle.json`, or a canvas (none, or one a browser scrambles against tracking) | The drawn map there was | Today's ending |
| Our list fails | The city, "Your lights can’t be shown right now." and Try again; the places are in the list | Today's ending |
| Our list is late | After 4 s the city, and the lights when they come | Today's ending |
| The code or the city is late | After 2 s "Your map is on its way."; after 8 s the drawn map there was | Today's ending |
| `outer.json` | The outskirts without their streets; it's asked for again with the next picture | Today's ending if it's needed |
| No place of it has a position | "Your places aren’t on the map." and See them | Today's ending |
| No room (a phone on its side) | — | Today's ending; turned meanwhile or while it rests, the night without the map until it's upright, and then at once the map as it was |

The ending is settled once, as the film comes to its reflection, and never changes half-way. Nothing says that another one was possible. Finishing, saving, the postcard and Watch again don't know about it.

## One moment, not two

Me's own moment for a new neighborhood comes once, and not at all when the ending has shown it. A replay says what its walk brought each time it's watched, also years later and after Me has had its moment: that's what it's a replay of. The ending sets its name in at 2.7 s and takes it off what Me still has to show (`keepOnMap`). Closed before that, or never watched, it's left for Me, where the lights come on once as it opens.

## The list

Every place by neighborhood, the one you've stopped in most first. With more than twelve places all are folded but the first. What isn't on the map comes last, folded too, with the reason.

## For everyone

The canvas is hidden from screen readers, because the list beside it says all of it: every place by neighborhood, how often and when, and each time opens that walk. The end of a replay is said in its status line. Everything can be reached with the keys: the arrows move the map, plus and minus zoom, zero goes back. With Less motion nothing travels.

## Speed

Production build in headless Chromium at a quarter of an M5's speed, 390 by 844 at three pixels to a point, files from the same machine and nothing else running, 24 December 2026. The histories are made up from our own walks. No phone has been measured.

| Walks | 0 | 5 | 100 | 500 |
|---|---|---|---|---|
| Me, the first time: a city is there / it's finished, with its lights | 117 / 492 ms | 164 / 392 ms | 295 / 470 ms | 637 / 844 ms |
| Me, after that | 62 / 239 ms | 81 / 211 ms | 194 / 359 ms | 553 / 724 ms |
| The full view: the city from edge to edge, on a phone and at 1,280 px | 191 ms | 208 ms | 260 ms | |

**With a hundred walks the finished picture takes longer than 300 ms.** Most of it isn't painting: Me's own page takes one task of 130 ms at a hundred walks and 290 at five hundred, with or without this map. What the map adds to that task is `placesVisited`, 20 and 200 ms, nearly all of it date formatters that `whenLine` (`lib/replay.mjs`) makes anew each time. No step of the painting takes 50 ms.

The ending is begun 1.2 s after the replay opens, so it costs the opening nothing. It's ready 2.8 to 3.7 s after it at that speed and after 2 s at full speed; it's needed after 10 s at the earliest. In five runs the ending never had a frame over 17 ms. The film had one or two of 33 ms while the ending was painted behind it, in four of the five. With other programs busy both drop more, as today's ending does.

Three things made the difference. A browser only notes down what's drawn on a canvas and paints it when the task is over, so each step is a task of its own and the next one's clock knows what it really cost on this phone (`slowly`): a fast one is done in a second, a slow one takes its time. Behind the film that's once after each of its frames, never twice. And each light in the ending is a small canvas of its own that's only moved and faded.

## Known limits

- 24 of the 199 stops on our own walks have no light: no source of ours names them, or the walk leaves the choice to you ("South End dinner"). One walk, a rainy day at Assembly Row, has none at all. 16 of the others stand only about where the place is (`lights` in the list): a street's middle, a square's name on our map.
- `shortcut:` painting is done on the page's own thread in small steps. If a slow phone drops frames, move `picture()` to a worker (`OffscreenCanvas`, Safari 16.4 and later).
- The houses are drawn by a rule, not from real outlines, and the key says so.
- Checked in Chromium, and by eye in Safari in Apple's simulator (iOS 27.3): Me, the map, the list, the key, the ending. Not on a phone, and not with a real screen reader.
