# The walk recommender: inputs, changes and what they mean

**Date:** 2026-12-21 · **Branch:** `feat/recommend`, from `feat/hardening` at `6fe0696` · **Status:** built and tested, switched off, not deployed. The database table is a proposal and isn't applied.

> **Update, 22 December 2026 (Op 88).** On `feat/convergence` the model now has a drafted row of facts for each of the catalogue's places, hours at each stop's own arrival, preferences and today's limits, chosen stops, and screens. What it takes and gives now is in [recommendation-interfaces.md](../architecture/recommendation-interfaces.md); the measurements are in [the 22 December review](../reviews/2026-12-22-recommender-measurements.md). The text below is the design as it was on the 21st. Still switched off.

The founder's algorithm is in the app and gives the same answers as trying every possible walk, in about 3 to 13 ms on the real catalogue. The one change to its maths, counting the walk to the first stop, was the founder's decision (section 6). It isn't ready to switch on: the numbers it needs about each place don't exist yet, so it runs on placeholders.

| Where | What |
|---|---|
| `lib/itinerary.mjs` | The algorithm. Every number that changes the results is in `DEFAULTS` at the top |
| `lib/itinerary-data.mjs` | Turns the app's places into inputs, and its picks into the cards under "Walks from here". Holds the placeholders |
| `NEXT_PUBLIC_RECOMMENDER=on` | Uses it for "Walks from here". Off, the app behaves as before |
| `supabase/proposed/place_facts.sql` | The proposed table, kept out of `migrations/` so nothing applies it by accident |
| `node scripts/recommend-report.mjs` | Reruns section 5, and the "Now" figures in section 6. It reads one file and writes nothing |

To see it: `NEXT_PUBLIC_RECOMMENDER=on npm run dev`, then Near me or Pick a place. It uses mock Google and costs nothing.

## 1. The maths, as built

```
utility(place)   = Σ attribute × preference / Σ preference
score(walk)      = Σ utility(stop) + λ Σ compatibility(stop, next stop) − μ Σ minutes(leg) / maxWalkingTime
legs             = the walk to the first stop, then each stop to the next
first pick       = the highest score
each later pick  = the highest score − γ × likeness to the closest walk already picked
likeness(a, b)   = α × share of places in common + (1 − α) × share of kinds in common
```

By hand, with the sample data: the Public Garden is 0.88 / 2.5 = **0.352** and the North End is 2.08 / 2.5 = **0.832**. Garden then North End is 0.352 + 0.832 + 0.3 × 0.7 − 0.2 × 10/60 = **1.3607**. The other way round is **1.4207**, because neighborhood to park pairs at 0.9 and park to neighborhood at 0.7. If the Garden comes first and is 12 minutes from where you set off, the first figure loses another 0.2 × 12/60 and becomes **1.3207**. The tests hold these numbers.

With the sample limits nothing fits: the North End costs 30 against a budget of 20. With a budget of 30 the answer is one walk, North End then Garden.

## 2. Each input, and where it comes from

Counts are for the 125 places with an ID in `public/routes.json` that show on 21 November (the date the tests use).

| Input | Source today | State | May we keep it? |
|---|---|---|---|
| `id` | `stop.placeId`; `public.places.google_place_id` | Have it | Yes, the one Google field that may be kept for good |
| `name` | `stop.name` in the catalogue | Have it | Ours |
| `category` | Derived from Google's `primaryType` | **Partial.** 72 of 125 get one of the six kinds; 53 get none | Google's type may not be stored. It's also wrong for this use at times: Boston Common is a "tourist information center", Piers Park a "sports school" |
| `architecture`, `nature`, `food`, `culture` | Nowhere | **Missing** | Ours to write |
| `cost` | Nowhere per place. `popular_routes.budget_per_person_cents` exists, but 0 of 44 rows in production have a value. Google's price level covers 32 of 125 | **Missing** | Google's price level may not be stored |
| `distance` | Worked out: straight line from the start, in miles | Have it | See coordinates below |
| `visitTime` | Nowhere. The app assumes 45 minutes for every stop | **Missing** | Ours to write |
| `isOpen` | `stop.hours`, judged at the time you'd get there straight from the start. 93 of 125 have hours | **Partial** | Google's hours may not be stored |
| `walkingTime` | Worked out by `walkMinutes` (straight line × 1.3 at 80 m a minute) | Have it, as an estimate | See coordinates below |
| `preferences` | The founder's defaults, the same for everyone | **Missing per person** | Ours |

- **Policy.** This follows the project's reading of Google's terms on 19 December (`docs/research/2026-12-19-r2-photography-and-cost.md`, section 5). I didn't read the terms again, and it isn't legal advice.
- **Coordinates.** They may be kept for 30 days. The catalogue's date from 20 November, so that ran out on 20 December. `distance` and `walkingTime` rest on them. This isn't new, and replacing them is already decision 13. Nothing here stores any more Google content.
- **Unknown hours count as open**, which is the app's rule elsewhere: parks and streets have none.
- **Units.** The pasted code names none. I took dollars per person, miles and minutes.

## 3. Proposed schema

**One new table, `public.place_facts`**, one complete row per place, in our own words: `category`, the four attributes (0 to 1), `typical_cost_cents`, `visit_minutes`, optional `hours` with the date they were checked, `source` and `checked_on`. Everyone can read it; only the service role can write it. It's keyed by Google place ID. Tests on an in-memory Postgres 17 show that a row can supply every input that has to come from us, and that bad numbers are refused.

- **What it replaces.** Once a place has a row, its Google type, price level and hours are no longer needed for this. That is also a step towards R12 and decision 13.
- **What's left to build.** Reading the table and passing it as `walksFromStart(…, { facts })`. The mapping is one to one, apart from cents to dollars. I left it out because there are no rows to read.
- **Or a file instead.** The same fields could sit in `public/routes.json`, which the app already downloads. That needs no migration and works offline, but every change needs a deploy.

**Preferences need no migration.** An unknown key on the profile already syncs as a setting, so `profile.preferences` would be saved as `setting:preferences`. What's missing is a screen to set them.

## 4. Every change to the pasted code

**Faults fixed.** None of these changes the intended maths.

| # | Change | Effect on the walks |
|---|---|---|
| 1 | `isValidItinerary`: `itinerary(…)` is now `itinerary.map(…)` | It threw before |
| 2 | One `calculateItineraryScore`, the whole-walk version | None: for two places it gives the two-place version's number |
| 3 | `rankPlaces` reads `place.name` | Names were blank |
| 4 | `filterPlaces` takes `constraints` as an argument | None. It read a global |
| 5 | `bestCombo` checks the pair with `isValidItinerary` | None on the walks, which never call it. The misplaced parenthesis had switched off its time and walking limits |
| 6 | After each pick, drop the walks whose set of places is identical | **My inference** from the `< 1`. The same stops in another order never appear as a second suggestion |
| 7 | `walkingTime` is a function of two places | None. IDs are strings, so an array index couldn't work |

**Odd inputs.** The pasted code threw or gave NaN here, so I had to choose.

| # | Change | Effect on the walks |
|---|---|---|
| 8 | A kind missing from the table pairs at 0 | Such places are neither favoured nor avoided |
| 9 | A missing attribute counts as 0 and still weighs in | A half-described place ranks lower, never higher. Averaging only the known ones would let a place with a single high number win |
| 10 | No preferences at all scores 0, not null | Same sums, since `null + x` is `x`. Pairing and walking then decide |
| 11 | A blank cost, distance or visit time leaves the place out | Otherwise a blank from the database counts as free: `null <= 20` is true in JavaScript |
| 12 | Two empty sets have likeness 0, and unknown kinds aren't "the same kind" | Two walks of undescribed places aren't penalised as alike |
| 13 | A walking limit of 0 gives no penalty, and `minStops: 0` never returns an empty walk | Edge cases only |
| 14 | Scores within 0.000000001 are a tie, and the first found wins | Stops rounding noise from choosing between equal walks |
| 15 | `gamma` below 0, or `alpha` outside 0 to 1, is refused with an error | The search relies on both |

Likeness is counted by hand because `Set.prototype.intersection` needs Safari 17, and Next 16 targets Safari 16.4.

**A change to the maths, decided by the founder.**

| # | Change | Effect on the walks |
|---|---|---|
| 16 | The walk from the start to the first stop is a leg like any other: it costs μ, and it uses up `maxTime` and `maxWalkingTime` | Walks start nearer, fewer starts get the same one, and none runs past the time limit (figures in section 6). One start of the 125 no longer gets a walk. A place carries this as `fromStart`; without it, the pasted maths is unchanged |

**The faster search.** Trying every order grows as places to the power of stops. `recommendItineraries` walks the same tree in the same order. It skips a branch only when an upper bound shows that nothing in it can beat the best walk so far. The bound allows revisits and looks at the time and money limits one at a time, so it's never too low.

- **It is exact, not an approximation.** It returned the same walks, scores and order as the exhaustive version in 600 random towns, half of them full of ties, with every setting varied. I also broke the code on purpose in 18 ways: the tests caught 17, and the other one (rounding the remaining time or money down instead of up) is harmless, because the bound still can't come out too low.
- **One safety stop.** `maxSteps` (100,000 per pick) keeps a slow phone from hanging. Past it you get the best walk found so far, and `exact` is false. No run on the real catalogue with the default limits needs it. In 24 stress runs on real coordinates with made-up attributes, one reached it, and its walks were still the best ones.

## 5. Results on the walks we have

Saturday, 2 pm, placeholder numbers, on this Mac. Timings move between runs: with other tests running, the same starts took up to 13 ms. Phones will be slower; I haven't measured one.

| From | Places that pass the filter | Time | Today's engine |
|---|---|---|---|
| Boston Common | 37 | 3.7 ms | 0.5 ms |
| North End | 29 | 3.3 ms | 0.5 ms |
| Harvard Square | 18 | 2.6 ms | 0.4 ms |
| Seaport | 27 | 3.3 ms | 0.4 ms |

Against trying every order, on the 16 places nearest the Common (up to 4 stops, 240 minutes, 5,096 valid walks): 14.0 ms against 1.3 ms, with the same picks. `plans.enriched.json` behaves the same way with 96 places.

**These runs show how the algorithm behaves, not whether people like the walks.** With one set of numbers per kind, every cafe scores the same, so only pairing and walking tell them apart. The park and neighborhood rows are the founder's samples. The restaurant, cafe, museum and theater rows are my guesses.

## 6. What to decide

Item 1 is decided and built. The rest is unchanged in the code. In order of effect:

1. **Decided 21 December: the walk to the first stop counts** ("Count it"), in the score, the time limit and the walking limit (change 16).

   | From each of the 125 places | As pasted | Now | Today's engine |
   |---|---|---|---|
   | Median walk to the first stop | 29 min | 11 min | 7 min |
   | Starts that share the commonest top pick | 58 | 19 | 4 |
   | Suggestions over 120 min, first leg included | 294 of 362 | 0 of 351 | 338 of 346 (it has no such limit) |

   **Still open: the Near me card doesn't show that walk.** It counts minutes between stops only (`app/route-list.jsx:224`), with either engine. From the Common, a card reading "8 min" starts 21 minutes away. The longest walk to a first pick is now 37 minutes. I recommend showing it before the switch goes on.
2. **Walking hardly matters.** All legs share one 60-minute limit, so the whole penalty can never pass μ = 0.2. One more stop adds 0.35 to 0.83. So walks with up to 44 minutes between their stops still get picked. Raise `mu` if you want compact walks.
3. **Longer walks win.** Utility is summed, so the limits set the length, not taste. With 240 minutes, all three picks have five stops. This is as you wrote it.
4. **The limits are tight for Boston.** 32 of the 51 curated walks with a duration run past 120 minutes, at a median of about 46 minutes a stop. A budget of 20 rules out your own North End sample. A two-hour film can never share a walk with anything else.
5. **Kinds with no row in the table.** 53 of the 125 places have none: shops, bars, landmarks, churches, and 19 with no type at all. They're left out until someone describes them. Do you want rows for shops and bars, or should those join one of the six?
6. **"Walking with" has no input.** With the switch on, choosing Date or Family no longer changes "Walks from here". A set of preferences for each would fit the maths, but the numbers are yours to pick.
7. **Opening hours are checked once**, for the walk straight from the start to that place. A third stop can be shut by the time you reach it (R4). Checking each stop at its own arrival time would fix that, and it's a new constraint. When you start from a picked place, the time you spend there isn't counted either.
8. **Order matters** for three pairs, and I kept them as written: museum to park 0.9 (0.75 back), park to restaurant 0.9 (0.8 back), neighborhood to park 0.9 (0.7 back).

**Before it's switched on:** the walk to the first stop on the card (item 1), real numbers for the places, and a check on a phone.

## 7. What has been checked

- **Run on 21 December, on mock Google:** `npm test` 828 of 828 and the hook checks 7 of 7; the browser suite with the switch off, 516 of 517 (the project's tests for known faults count as passes); with the switch on, 2 of 2; the production build passes. The one failure, N3 in `e2e/analytics.spec.mjs`, comes and goes. It isn't from this work: it failed 12 times in 45 on the commit this branch started from, and it passed in the full run before the last change.
- **What the new tests cover:** the scores against hand-worked numbers; every limit at its edge; the odd inputs; the fast search against the exhaustive one; the mapping; the proposed table (read and write rules included); and, in the app on mock Google with the switch on, that the cards come from the algorithm and one opens as a walk, in light and dark.
- **Not checked:** a real phone, live Google, real people, or any number in the placeholder table. Nobody else has reviewed the code. The proposed table has run only on the in-memory database.
- **Production was only read:** column names, row counts and the list of applied migrations.
