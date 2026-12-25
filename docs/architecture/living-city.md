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
| A small cross | You added the place yourself, so there's no hour |
| Nothing between two lights | We don't know the way you went. Some roofs near a light stay dark, or a row of them would read as a street you walked |
| Nothing, but its name under "Not on the map" in the list | We have no position of our own for it. The map itself says so only when nothing at all has a light: what we lack isn't news every time you look |

A light stands where **our own list** says the place is (`lightPoint` in `lib/open-places.mjs`), never where Google says. For a long park or a street that's about its middle, which can be a kilometre from where you were in it. On 24 Dec 2026, 150 of the 166 stops of the walks open that month have one. The rest are places no source of ours names, or a choice the walk leaves to you ("South End dinner").

Its neighborhood is the one the rest of Me calls it by (`areaAt`), so the map, the list and the sentence above them agree. The city's own outlines put the Public Garden in Beacon Hill.

## The parts

Everything is in one piece of code, `app/living-city/kit.js` (about 22 KB gzipped), fetched through `load.js` as Me or a replay opens, and only with the switch on. The first screen carries the hook that asks for it and the styles: 1.2 KB of script and 1.7 KB of CSS.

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

## Where it opens

Up to three walks: close on them, never nearer than 1.9 km across. Up to ten: the neighborhoods they reach. After that the city, as far as most of it lies, and a note says how many places are further out. Each place counts once, so many walks to one museum stay close. If all of it lies past the city line, the nearest neighborhood of Boston comes into the picture: out there no street says where you are. Without a walk: the whole city.

## When something doesn't come

| What | In Me | At the end of a replay |
|---|---|---|
| The code, `middle.json`, or a canvas (none, or one a browser scrambles against tracking) | The drawn map there was | Today's ending |
| Our list fails | The city, "Your lights can’t be shown right now." and Try again; the places by name | Today's ending |
| Our list is late | After 4 s the city, and the lights when they come | Today's ending |
| Nothing at all after 8 s | The drawn map there was | — |
| `outer.json` | The drawn map if it's needed to begin with; later on, the outskirts without their streets | Today's ending if it's needed |
| No place of it has a position | "Your places are here by name only." | Today's ending |
| No room (a phone on its side) | — | Today's ending; turned while it rests, the night without the map until it's upright again |

The ending is settled once, as the film comes to its reflection, and never changes half-way. Nothing says that another one was possible. Finishing, saving, the postcard and Watch again don't know about it.

## One moment, not two

A neighborhood's first time is shown once. The ending sets its name in at 2.7 s and takes it off what Me still has to show (`keepOnMap`). Closed before that, or never watched, it's left for Me, where the lights come on once as it opens.

## For everyone

The canvas is hidden from screen readers, because the list beside it says all of it: every place by neighborhood, how often and when, and each time opens that walk. The end of a replay is said in its status line. Everything can be reached with the keys: the arrows move the map, plus and minus zoom, zero goes back. With Less motion nothing travels.

## Speed

Production build in headless Chromium at a quarter of an M5's speed, 390 by 844 at three pixels to a point, files from the same machine, 24 December 2026. No phone has been measured.

| Visits | 0 | 1 | 12 | 200 |
|---|---|---|---|---|
| Me: from the tap to the drawn map, the first time / after that | 521 / 217 ms | 386 / 143 ms | 468 / 218 ms | 481 / 346 ms |
| Painted behind the film, after it opened (needed after 10 s at the earliest) | | 2.5 s | 1.7 s | 2.2 s |
| The same at full speed | | 0.9 s | 0.6 s | 1.0 s |
| Longest frame of the film meanwhile, and of the ending (211 frames) | | 16.8 ms | 16.8 ms | 16.8 ms |

No task took 50 ms. With other programs busy on the same machine a run in two dropped a frame or a few (33 to 67 ms); so does today's ending now and then.

Three things made the difference. A browser only notes down what's drawn on a canvas and paints it when the task is over, so each step is a task of its own and the next one's clock knows what it really cost on this phone (`slowly`): a fast one is done in a second, a slow one takes its time. Behind the film that's once after each of its frames, never twice. And each light in the ending is a small canvas of its own that's only moved and faded.

## Known limits

- A quarter of the stops on our own walks (55 of 199 with the list of 1,769 places) have no position of ours, so 40 of the 65 walks have a stop without a light, and one, a rainy day at Assembly Row, has none at all. Positions for streets, bridges and parks are the best way to make this better.
- `shortcut:` painting is done on the page's own thread in small steps. If a slow phone drops frames, move `picture()` to a worker (`OffscreenCanvas`, Safari 16.4 and later).
- The houses are drawn by a rule, not from real outlines, and the key says so.
- Checked in Chromium, and by eye in Safari in Apple's simulator (iOS 27.3): Me, the map, the list, the key, the ending. Not on a phone, and not with a real screen reader.
