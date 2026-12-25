# The recommender: what it takes, what it does, what it returns

The model is the founder's (`lib/itinerary.mjs`). It's behind `NEXT_PUBLIC_RECOMMENDER` (`recommenderOn` in `lib/features.mjs`), on in `.env.production` since Op 97. With it off, the older rankings (`lib/suggest.mjs`, and `lib/discover.mjs` for the first screen) do the same jobs.

```
utility(place)  = Σ attribute × preference / Σ preference
score(walk)     = Σ utility(stop) + λ Σ compatibility(stop, next stop) − μ Σ minutes(leg) / maxWalkingTime
each later pick = score − γ × likeness to the closest walk already picked
```

λ .3, μ .2, γ .5 and α .7 are the founder's and pinned by a test. Nothing below changes them.

| File | Its one job |
|---|---|
| `lib/itinerary.mjs` | The maths and the search. Knows nothing of Boston, Google or the page |
| `lib/place-facts.mjs` | One row per place: kind, eight attributes, dollars, minutes. **A draft by Claude, with a ✓ on the 38 places the founder has checked** |
| `lib/outing.mjs` | What you like and today's choices, turned into weights and limits |
| `lib/for-you.mjs` | The first screen's three walks, the list's order, and what your hearts and finished walks say you like |
| `lib/itinerary-data.mjs` | The app's places in, cards out: hours, chosen stops, reasons, what to do when nothing fits |
| `app/outing.jsx` | The controls beside the suggestions, and the What you like page |

## In: weights and limits are different things

| Input | Kind | Effect |
|---|---|---|
| What you like (`profile.preferences.likes`) | Weight | A picked attribute counts 1, the others a quarter of their usual (half until Op 97: food's own .9 still drowned out a pick like art and culture). **Nothing picked means no opinion, never a dislike** |
| Walks you hearted or finished | Weight, only while you've picked nothing | A walk counts for an interest when at least half its stops are strong in it; a heart is 2, a finished walk 1, and it takes 2. The strongest two stand in for your picks. Never saved: worked out again each time |
| Mood today, who you're with | Weight, for this page only | Same arithmetic, on top. Never written to the profile |
| Time | Limit | Whole walk with its stays. 2 hours unless you say |
| Cost | Limit | Dollars a person, from our rough figures. $20 unless you say |
| How far you like to walk | Limit | Walking in all, and the longest single stretch: 12, 20 or 40 minutes |
| Pace | Changes the stay at each stop | Slow or quick visits, to five minutes |
| Hours | Limit | Judged at each stop's **own** arrival: walk there, stays before it, across midnight. Closed rules a stop out; unknown doesn't, and is said to be unknown |
| Stops you chose | Fixed | Kept, first, in your order. Never dropped: a closed one is named and a swap is offered |
| Places already on the walk | Left out | When adding a stop or keeping going |

If you set no limit, the usual ones stretch to hold the stops you chose. A limit you set doesn't stretch: then it says nothing fits, and one button names the smallest change that would (`whatWouldHelp`).

## The five ways in

| | You have | You get | Function |
|---|---|---|---|
| A | Nothing in mind | Three walks from where you are | `walksFromStart` |
| B | A first place | Three walks that begin there | `walksFromStart` with one stop chosen |
| C | A first and a second | A third stop, three to pick from | `thirdStopsFor` |
| D | A whole walk | One more place, put where it adds least walking; the rest keeps its order | `addToWalk` |
| E | Somewhere to be at a time (`NEXT_PUBLIC_EVENT_PLANS`) | Three walks that end at its door by then | `walksUntil` |

After the last stop, "Keep going" asks for one or two more from there.

**E is the same search asked backwards.** The last stop is looked for first, its walk to the door is the first leg, and the opening hours and the pairing table are turned round with it. So `lib/itinerary.mjs` knows nothing about it, and it's as exact as the others: 300 made-up evenings agree with trying every order forwards (`lib/around-event.test.mjs`). It starts at its first stop, because nobody asked where you'd come from, and never before now. `lib/around-event.mjs` holds the event itself: a quarter of an hour early unless you say otherwise, and a kept walk that says when its event has moved or isn't listed any more (`eventNews`). A kept walk never changes by itself.

## Walks from our own list

`lib/more-walks.mjs`, behind `NEXT_PUBLIC_OPEN_PLACES` (`checked` since 25 December 2026: only places the founder has checked). Where the places of our own walks give fewer than three, the rest are put together from our own list ([places.md](places.md)): A, B and E as whole walks, C and D as single stops. **Ours stay first, stop for stop.** With the switch off, or three of our own, the answer is the app's own, untouched (`lib/more-walks.test.mjs`).

The formula, the limits, the variety and the search are the founder's. What's added has names (`POLICIES`), and each is a change to what's recommended, so each needs the founder's yes by itself. `NEXT_PUBLIC_LIST_RULES=near,once` asks for some of them; `none` for none; without it the first four.

| Rule | What it does | Why |
|---|---|---|
| `near` | The 40 places the search sees are liked *and* near (20 minutes on foot, further only where there's little), twelve of a kind at most, one of each name | The 40 best liked within two miles can be 20 restaurants a mile off |
| `once` | One meal, one café or something sweet, one library in a walk; two of each to eat if you asked for food | The table only sees neighbours, so café, park, café scored best. What you chose yourself always stays |
| `apart` | No place in two of the three, where that can be helped | |
| `sweetLast` | From four in the afternoon the table pays nothing for something sweet straight before a meal | It pays .5 for a café before a restaurant, and an ice cream shop counts as a café. Coffee before a meal still earns it |
| `evening` | From five, our own guess of what you'd spend is $30 instead of $20 | **Not asked for unless it's named:** nobody's spending is raised for them |

- What the list doesn't know counts for nothing. A price nobody knows is never within a budget. Hours nobody told us are named on the card and on the walk's page; the usual hours of its kind only rule a stop out.
- A walk from the list never goes anywhere outdoors after dark ([temporal-data.md](temporal-data.md)): the list has woods and wilds in it, and greens it calls squares. **Our own walks stay exactly as they are without the list,** a park till nine included; for them it's `NEXT_PUBLIC_DAYLIGHT`. `same-as-live.mjs`, kept with the private evidence, compares every answer with the version that's live, before and after the list has been used.
- Our own walks wait for the list's 1.2 seconds at most, so that the three come together; the request for it gives up after twelve.
- `node scripts/places/measure.mjs <boston.json> <block groups>` asks the app's own code what people would be offered from every census block group, one rule at a time, and how far a person's checks would take it.

## The first screen

`pickedForYou` scores our own ready-made walks with the same formula. Three things are ours, not the founder's:

- **Per stop, not in all.** The score is a sum, so among walks whose length is already set the longest would win.
- **Order before score:** open now, then new to you (not done, not hearted), then mostly what you like, then good for who's coming, then nothing about to close. A walk with nothing of yours is left out.
- **Never empty for the hour.** What can't be done in what's left of today is judged for the next noon, and its hours say so.

Measured on the 54 walks at four times of the week, over the eight interests and four pairs of them: about 7 in 10 stops match what was picked, and the first walk 8 in 10. With the older half weights and no such order it was 5 in 10, and some walks had none.

`tasteFrom` and `withLearned` give the learned likes to Near me, the third stop, adding a stop and Keep going too, so the whole app leans the same way. The walk list (`fitFirst`) follows only likes you picked.

Walks you made yourself teach too, on the same terms: one heart, or two finished walks. A suggested walk with your heart is one of them (it's kept among your own, `lib/keep-suggestion.mjs`). A place of theirs we have no facts on counts by its kind (`primaryType`), which a stop keeps since the editor no longer drops it: two restaurants teach food, two parks nature. Before that such a walk taught nothing.

## Out

```
{ stops: [{ placeId, name, group, lat, lng, walkMin, arriveMin, status }],
  walkMin, durationMin, cost, score, why, check }
```

- `why` is made only from inputs the model used ("mostly history, as you asked", "the least walking", "open when you'd get there"). `score` is for tests and is never shown.
- `check` is a caution ("one stop closes soon after you'd get there").
- Any two of the three walks share at most one place (`maxShared: 1`), because the likeness penalty alone let 34 of 130 starts repeat most of a walk.

## Rules

- Same inputs, same answer. The time is passed in, ties go to the first found.
- **No Google call while ranking or while someone changes a choice** (`e2e/recommender.spec.mjs` and `e2e/for-you.spec.mjs` count them). New card photos, in the row and in the list, wait for Done or for scrolling on (`choosing` in `app/page.jsx`).
- Nothing good: fewer walks, or none, and the page says so.
- Works signed out, with nothing known about the person.

## Exact, or nearly

The search is exact on everything it's given: 800 made-up towns agree with trying every order. To stay quick it's given the 40 best-liked places that can fit, for at most 10,000 steps a pick. In every start tested the first walk was still the best possible. The second and third can be a little worse when someone asks for four hours. Numbers: [measurements](../reviews/2026-12-22-recommender-measurements.md).

## Not done

- **79 of the 117 rated places are unchecked.** The founder has checked the 38 that make up about four in five of those the first screen shows (Op 99): what each is good for, the minutes and the dollars. Nobody has checked the numbers under 7 or the kind.
- Walking times are estimates: straight line × 1.3 at 80 m a minute. Street times cost $0.005 a leg, so they're asked only for the walk someone opens.
- The table `place_facts` (`supabase/proposed/`) is for editing facts without a deploy. Nothing reads it and it isn't applied.
- 20 of 130 starts at three hours get fewer than three walks: far places have few neighbours.
- **Changing a walk on the way.** `waysOn` (`lib/ways-on.mjs`) says what you could do when a stop ahead will be shut, or you're late for somewhere you have to be: go to one like it, skip one, finish sooner. It only offers, never leaves out an event, and never touches what you've walked. No screen uses it: the walking bar comes first, and testers saying they need it.
- Nobody outside the team has said whether the walks are good.

## Things that happen at a time

Before an event is E above, after it is A, timed for when it's over (`eventEnd`). Both are limits for the search, never a bonus in the score. Not built:

- **Both at once**, dinner before and something after, as one walk. A stop would need `fixedAt: { starts, ends?, arriveBy? }`.
- **A booking.** Nothing is ever booked, and a kept walk with an event keeps its times if you change its stops only by asking again: a changed copy forgets the event.
- **How fresh a listing is, on every card.** The import runs at night. A Ticketmaster event it hasn't confirmed for two days isn't listed (`isStale` in `lib/events.mjs`), and a walk kept for one says when we last checked; the cards don't give the hour.
- Ticketmaster: nothing until access and terms are approved.
