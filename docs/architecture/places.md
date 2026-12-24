# Places of our own

A walk used to know only the places someone had written a walk through, and those carry Google's names, positions and hours. This is the other list: ours, made from open data and from what people have checked. **All of it is switched off** (`lib/features.mjs`) and its data isn't in this repository: `public/places/` is ignored until its release is approved.

| File | Its one job |
|---|---|
| `scripts/places/fetch.py` | The raw open data into a folder outside the repository, with `sources.json`: whose each file is, its licence, when it was read, its checksum |
| `scripts/places/` (the build) | Raw data and people's corrections in; one file, a report of what changed and a list for a person to look at out. The same input gives the same file |
| `public/places/boston.json` | What the app reads, once, when something first asks. Not at launch |
| `lib/open-places.mjs` | Reads it. The only module that knows its shape |
| `lib/place-profile.mjs` | **Where Google is kept out:** a card, a picture or a kind asked for one of our ids is answered from our list |
| `scripts/places/kinds.mjs` | Every kind of place, once: what the map calls it, who may go in, what it's usually good for, its usual hours |
| `e2e/fixtures/places.json` | A made-up Boston in the same format, for tests and map work (`node scripts/places/fixture.mjs` writes it) |

**The file, packed** (`v: 2`): `kinds` says once what every place of a kind shares; `places` is a row a place, `[n, name, lat, lng, kind, neighborhood, trust, on the city's food list since, { what's its own }]`; `same` maps another id (Google's, or ours for a place that was in the list twice) to `n`. A place's id is `ourId(n)`, `otw_bos` and seventeen digits. Who said what, and when, isn't in it: that's the build's audit file, kept privately.

## Rules every part keeps

**1. Whose id.** A place of ours is `otw_` and 20 letters or digits, made once and never used again for another place. It goes wherever a stop's `placeId` goes: walks, shares, walks with friends, saved walks. The database already takes it. Ask `isOurs(id)`; never look at the letters elsewhere. A place that's gone or was in the list twice keeps its id, marked, so a walk that has it still opens: a walk carries its own copy of each stop's name and position.

**2. Whose position.** A position that came from Google may be put on Google's map and nothing else. It is never held against an outline, never drawn on a map of ours, and never used to match, check or correct a place of ours, by a script or by hand. `ownPoint(list, id)` gives our own position for a place, also for one a walk knows by Google's id (`same` in the file), or `null`. No answer means words and no mark, never a guess.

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

## Your visits

Your map of Boston (`NEXT_PUBLIC_LIVING_CITY`) is worked out each time from the walks you've finished (`completions`, [journey-data.md](journey-data.md)). It's never saved, so deleting a walk is enough.

| What's kept | On the map |
|---|---|
| A stop you said you'd reached, on a walk you finished or ended early | A light, at our own position. Without one: its name in the list |
| A walk you logged by hand | A mark that looks different: on your word |
| A stop you skipped, a plan, a heart, a friend's walk, a place you only looked at, a leg you rode | Nothing |

The planned line is never shown as where you walked, and the app keeps no track (`journey-data.md`).

## On the map, while you put a walk together

`NEXT_PUBLIC_PLACES_LAYER`, from the first place you choose on, and in the editor. The places are those of our own walks and this list, each once. None of it asks Google anything: not the switch, not pushing or zooming the map, not a place's card.

| Where | What it does |
|---|---|
| `lib/places-layer.mjs` | Which places have a pin. Settled once for every whole zoom over the whole city (20 ms for 1,700 places), each zoom on top of the last: so nothing blinks as the map is pushed about, and a closer zoom only adds. Pins keep `GAP` px apart, names never lie over one another, a walk's own pins and names have the map first |
| `app/use-places-layer.js` | Whether they're on, where the map is, the list's coming or failing, what's known of a stop (`about`) |
| `app/places-nearby.jsx` | The switch, the list beside the map, and what a place would mean for the walk in its card |
| `lib/walk-check.mjs` | What a walk you put together comes to, and what's in its way: shut when you'd get there, longer or dearer than you set, a long way at one go |

Tests: `e2e/places-layer.city.spec.mjs` on the app's own map, `e2e/places-layer.citymap.spec.mjs` on Google's with a stand-in. `E2E_ONLY=city,citymap npx playwright test` starts only their two servers.

## Adding a place

One of ours becomes a stop like any other: `{ placeId, name, point: [lat, lng], primaryType }`, with no hours unless they're real. A walk never holds the same place twice, also when it's known by two ids: compare `list.own.get(id) ?? id`.
