# A walk, from Start to replay

Made in one place, `walkRecord` (`lib/walk-record.mjs`), and kept as one record however it ended.

| Field | What it is | Certain? |
|---|---|---|
| `id` | One time through a walk. Made at Start; finishing, ending, resuming and retrying share it | Yes |
| `status` | `completed` (every stop reached or skipped, then Finish) or `ended_early` | Yes |
| `startedAt`, `endedAt`, `took` | By this phone's clock. `took` is null if the clock went backwards or no start was kept | Measured |
| `visited`, `skipped`, `walked` | The stops you said "I'm here" at, and those you skipped | What you tapped, not where you were |
| `planned` | The route's own miles, minutes and number of stops | An estimate, always worded as one ("about 30 min") |
| `miles` | The route's length for a finished walk; **null** when ended early | Of the route, not of your steps ("1.4 mi route") |
| `path` | The planned line, cut at the last stop reached if ended early | The route, never called "where you walked" |
| `endReason` | `user` or `timeout` (nobody came back in 12 h) | Yes |

There's no GPS track, and nothing guesses one.

**While it's on:** `lib/walk-session.mjs` keeps the stop, arrivals, skips, start time and where it was opened from after every step. A reload or a dropped tab offers Resume for 12 hours. After that it's kept as ended early at its last stop. A walk with no stop reached and nothing made isn't kept, and End says so first.

**Older walks** (before 20 December) have only a count of stops and planned numbers. They show what they have: no made-up times, and "about" on minutes.

## Who reads it

- **Finish card and Me:** `factsOf`: route length, stops reached, time out.
- **Your Boston:** neighborhoods come from stops actually reached. A skipped stop's neighborhood isn't counted. An old record without them uses the walk's stops only if their number still matches.
- **Replay** (`lib/replay.mjs`): the record, plus photos taken on that time through. A photo is pinned where it was taken only if location was on, otherwise on its stretch. With less data it shows less: no photos, no line, or stops only. It never fills a gap with something plausible.
- **Shared walks:** title, words, named stops, rough minutes and the day. Never the time of day or who you were with.

## Later

- **Restaurant bookings and events** need a fixed time on a stop. The record has room (`walked[]` holds objects); planning doesn't. See [recommendation-interfaces.md](recommendation-interfaces.md).
- A real track would need its own privacy decision, its own table and a retention rule. Don't add it to this record.

Tests: `lib/walk-record`, `your-boston`, `replay`, `walk-session`; `e2e/durability`, `finish`, `replay`, `resume`.
