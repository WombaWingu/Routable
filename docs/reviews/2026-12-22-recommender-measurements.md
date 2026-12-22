# The recommender, measured (22 Dec 2026)

Every place in `public/routes.json` as a starting point (130; every second or fourth one where noted), a Tuesday at 2 pm. On a MacBook in Node, not on a phone. Rerun with `node scripts/recommend-report.mjs`. The facts behind it (`lib/place-facts.mjs`) are a draft nobody has checked, so this measures the search, not whether anyone likes its walks.

## Is the search right?

| Compared | Result |
|---|---|
| 800 made-up towns, every possible walk against the search, with hours, a longest leg, chosen stops and a "how many places in common" limit | The same walks, in the same order, every time (`lib/itinerary.test.mjs`) |
| Boston Common, nearest 8, 12 and 16 places, up to 4 stops in 240 minutes: 1,035 to 27,287 valid walks | The same picks; the search took 0.8 to 3.0 ms, every order 3.9 to 86.6 ms |
| Two hours and three hours, all places, against a search with no step limit | The same picks from every start tested |

## Where it stops being exact

Up to 40 places are considered, the best liked of those that can fit, for at most 10,000 steps a pick. Against all places and 300,000 steps, on 33 starts:

| Ask | Best walk found | The three walks' scores, against the full search | Slowest start, full search → limited |
|---|---|---|---|
| 3 hours, any cost | 33 of 33 | 0.04% lower on average, 0.8% at worst | 231 → 307 ms (four measurements at once) |
| 4 hours, any cost | 33 of 33 | 0.05%, 1.7% | 700 → 214 ms |
| 4 hours, long walking | 33 of 33 | 1.7%, 10.6% | 1,032 → 153 ms |
| 4 hours, long walking, quick visits | 33 of 33 | 1.4%, 17.4% | 1,115 → 121 ms |

So the first walk was the best one in every start tested; the second and third are good, not proven best, once someone asks for four hours. 25 or 30 places weren't enough: some starts lost every walk.

## What changed the walks most

| Finding | What was done |
|---|---|
| With room for five stops in two hours the search filled them with ten-minute ones. A walk's utility is a **sum**, so more stops always score higher | One stop for about every 45 minutes, 2 to 5 (`stopsIn`). Our own walks run at about 46. Median went from 5 stops to 3 |
| The likeness penalty takes at most γ (0.5) off, less than one stop adds, so two of three walks could share most places: 34 of 130 starts at two hours, 84 at three | At most one place in common between any two walks (`maxShared: 1`). Now 0 |
| A long first leg cost little (μ is 0.2) | A longest single walk: 12, 20 or 40 minutes by how far someone likes to walk. 20 is what the app already kept to |

γ, λ, μ and α are the founder's and unchanged.

## What still isn't good

- Three walks from 106 of 130 starts at two hours, 110 at three. The rest get fewer, or none: the far places have few neighbours.
- A few places come up often: Charles Street, Omni Parker House and Chinatown Gate each in 70 to 80 of about 350 walks. That's their draft facts (free or cheap, short, good at several things), so checking those rows matters most.
