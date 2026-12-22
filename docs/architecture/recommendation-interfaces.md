# What a recommender gets, and returns

The model itself is the founder's, on `feat/recommend` (`lib/itinerary.mjs`, off by default behind `NEXT_PUBLIC_RECOMMENDER`). This note is about the edges: what the app can hand it today, and what's missing. Nothing here changes its utility function.

## In

| Input | Where it comes from | State |
|---|---|---|
| Candidate places | `public/routes.json`: 65 walks' stops with position, Google place id, type, price level, usual hours | Ready. 53 of 125 places have no kind |
| Walking time | `walkMinutes` (straight line × 1.3 at 80 m a minute) | An estimate. Real street times cost $0.005 a leg: ask only for the walk someone opens |
| Opening hours | `atArrival` / `stopStatus` ([temporal-data.md](temporal-data.md)) | Ready. Pass each stop's own arrival |
| Time and distance limits | The page's filters (minutes, walking distance) | Ready |
| Budget | `priceLevel` 0–4, from Google | A level, not dollars, and we may not be allowed to keep it ([google-cost.md](google-cost.md)). Needs our own numbers |
| What someone likes | `tasteDetail(profile, walks)`: hearts count double, finished walks once, forgotten kinds left out | Ready, by category. Per-person weights could live in `profile.preferences`: an unknown profile key already syncs as a setting |
| Who they're with | `routable.company.v1` (date, friends, family, solo) | Ready; the model doesn't read it yet |
| Already done, hidden | `profile.completions`, `profile.hidden` | Ready |
| A place they must pass | "Pick a place" anchors in the page | The page has them; the model doesn't take them |
| Our facts per place (attributes, cost, stay) | Proposed table `place_facts` | **Not applied.** Today's values are placeholders and say so |

## Out

A list, best first, of:

```
{ stops: [{ placeId, name, group, lat, lng, walkMin }],  // walkMin: minutes from the stop before
  walkMin, durationMin, why }                            // of the whole walk
```

All but `why` is what the "Walks from here" cards already read, so the page needs one line changed (as `feat/recommend` does). `why` is new: at most one reason, made from a real input ("open until 6 pm", "you like museums"). A score is never shown as a percentage or a match.

**Rules for any model here**

- Same inputs, same answer. Pass the time in; don't read the clock.
- No Google call while ranking. Rank on what we have; look up one walk when it's opened.
- `closed` at its own arrival rules a stop out; `unknown` doesn't.
- If there's nothing good, return fewer, or none. The page says so.
- It must work signed out, with nothing known about the person.

## Later: things that happen at a time

For concerts, bookings and other fixed times (none built; the `events` table and its import exist for "On this day"):

- A stop will need `fixedAt: { starts, ends?, arriveBy? }`. Then a walk has two parts: before it, which must end by `arriveBy`, and after.
- That's a constraint for the search, not a bonus in the score.
- An event needs its source, when it was checked, and a link for tickets. Times change, so it's asked again before being shown for today.
- Ticketmaster: nothing until access and terms are approved.

## Joining the branches

Checked with a trial merge on 22 December, nothing written: `feat/recommend` clashes with this branch in three places, `PROGRESS.md` (keep both), `app/page.jsx` (its one line in `startRoutes`) and `lib/features.mjs` (its switch). Everything it imports from `lib/availability.mjs` is still there with the same meaning. Before it's switched on: hours at each stop's own arrival, real numbers in place of placeholders, and the walk to the first stop shown on the card.

## Motion

`research/motion` has only notes so far. What it needs from here: the walk's state (`step`, `arrived`, `finished`) and record are plain data, so motion can follow them and must never delay them. A finish is saved before any animation starts.
