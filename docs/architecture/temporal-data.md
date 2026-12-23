# Opening hours and time

**One function answers "is it open?":** `atArrival(hours, when, plusMin)` in `lib/availability.mjs`. The list, the walk page, Right now, directions and the recommender all read it. Don't compare hours anywhere else.

**One exception, and it's a fault, though only with the recommender switched off:** the "Open now" on a place suggested on a walk's page comes from `lib/suggest.mjs`, which checks the hours at your arrival. A place that opens in ten minutes, twelve minutes away, says "Open now". The fix belongs in that file, which is ours to edit (its header says why).

```js
atArrival(hours, when, 25)
// → { state, openNow, closes }
```

| `state` | Means | `openNow` tells apart |
|---|---|---|
| `open` | Open when you'd get there, for at least 45 more minutes | – |
| `closes-soon` | Open when you'd get there, shut within 45 minutes; `closes` says when | – |
| `closed` | Listed as shut when you'd get there | `true`: open now, shuts before you arrive. `false`: shut now too |
| `unknown` | No hours listed | `null`. **Never treat as closed, never call it open** |

## Rules

- **Boston time, always** (`America/New_York`), whatever the phone's zone. A day changes at Boston's midnight.
- **Hours that cross midnight** belong to the evening they start, and days that meet at midnight are one stretch. A place with no closing time never closes.
- **"When you'd get there"** is walking time plus a stay at each stop before it (`arrivalMinutes`), so a later stop is judged at its own time. A walk the recommender suggested brings its own minutes (`arriveMin`, from `arriveAt` in `lib/itinerary-data.mjs`): they include the walk to the first stop and each place's own stay. So the card, the walk's page and the same page after a reload say the same. Change the stops and it's an ordinary walk again.
- **Holidays:** we only have usual weekly hours. `holidayFor(when)` gives the holiday's name; the app then says the hours may differ. Labels stay as an ordinary week would have them.
- **How old:** the catalogue's hours carry the day they were collected ("Hours checked Nov 20").
- **Right now** leaves out walks with a stop listed as shut, and walks longer than the time left until 9 pm (an hour at least, all through the night). **Picked for you** puts those last instead, judged for the next noon, and the card says so ("For tomorrow, open at noon"). A stop about to close is said, and ranks last. On a holiday neither says anything is open.

## Words

Good now · Closes soon · A stop is closed · Hours unknown. On the way: "Its listed hours end at 5 pm, before you'd get there." "Listed", because nobody checked the door. There's no "guaranteed open", and no automatic swap: a closed stop offers Skip and Edit, and the person decides.

## For the recommender

1. Read `state`, not raw periods. `closed` can rule a place out. `unknown` must not: parks and streets have no hours.
2. Judge each stop at **its own** arrival in the walk: pass the minutes from setting off, stays included. The search has done this since `feat/recommend` was merged.
3. Score is the model's business; hours aren't. Use them as a limit, and show `closes-soon` to the person instead of quietly lowering a score.
4. Return the arrival minutes you assumed. The page shows the same ones. They didn't until Op 93; `lib/itinerary-data.test.mjs` now compares the two from a third of our places, three times of day.
5. Whoever calls passes `when`. `atArrival` never reads the clock (`walkAvailability` does only if you leave `when` out), so the same question always has the same answer.

Tests: `lib/availability`, `what-now`, `plan-day`; `e2e/hours`.
