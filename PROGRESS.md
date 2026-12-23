# ontheway: where things stand

Updated 22 December 2026 (Op 95: a deleted walk takes its photos with it, in the candidate; Op 94: the first real backup is saved, restored and compared; the closed-beta candidate is joined, reviewed and tested on `feat/convergence`. It isn't live). Only what's true now. What happened, with evidence and undo, is in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md); how it's built is in [docs/architecture](docs/architecture/README.md). Older documents that cite "PROGRESS.md decision 12" or a register row mean the log's appendix.

**Status words, not interchangeable:** Implemented · Partially implemented · Verified (a named test or check shows it) · Deployed · Observed on a physical device · Demonstrated user value · Blocked · Deferred.

## Live

| | |
|---|---|
| Site | https://ontheway.one, `main` at `1c0a154`, version `ee15a3b2-77e4-48e0-9678-287d8e248433` (22 Dec, 12:08 UTC) |
| Undo | `npx wrangler@4 rollback 6830c9c8-4ae2-4697-890d-f8d96ccffeb0`. Hides signed-in people's walk photos and finds until going forward again ([more](docs/architecture/deploy-and-rollback.md)) |
| Database | 27 changes applied, latest `20261222024601`. Free plan, which keeps no backups. Ours: one from 22 Dec, 19:19 Boston time, restored and compared, on the founder's Mac |
| On | Friends, sharing, Community, comments, walks planned together, events |
| Off | Usage data, legal pages, one-record-per-thing sync, the founder's recommender |
| People | 8 accounts and 11 guests on 22 Dec, mostly the team. No outside testers |

A push or merge to `main` goes live by itself in about 90 seconds.

## Branches

| Branch | Holds | State |
|---|---|---|
| **`feat/foundation`** | Op 87, live, and the notes about its release | **Live.** Only notes are ahead of `main` |
| **`feat/convergence`** | Everything below in one place: the foundation, the recommender, lasting photos, motion as far as it has landed, the backup tool. **The closed-beta candidate** | Built and tested (Op 88 to 95; [report](docs/reviews/2026-12-22-convergence-report.md)). Not pushed, not live |
| `feat/recommend` | The founder's recommendation algorithm (Op 85), switched off | Finished, all of it in `feat/convergence` |
| **`feat/motion`** | The approved motion language (Answer, Carry, Join, Keep), phase by phase, on top of `feat/foundation`; the research is in `docs/research/2026-12-21-motion` | The mending and the first milestone (every touch answers, sheets close the way they opened, a friend's walk and a neighborhood open out of their picture) are built and in `feat/convergence`. Being built: the place card and both maps. Then the city thread. Seen once on Google's own map, from this Mac. Not live, never tried on a real phone |
| `research/motion` | The motion research as it was approved | Finished, all of it in `feat/motion` |
| `feat/p0-sync`, `fix/settings-closes`, `feat/hardening`, `feat/journey-replay`, `fix/late-deletes`, `hotfix/common-hours` | Nothing that isn't in `feat/foundation` | Finished |
| `compass`, `feat/lobbies` | Early versions, two commits each, replaced since | Old. Delete only on the founder's word |

## Features

"Verified" is by automated tests on made-up data. **Nothing has been observed on a real walk, and nothing has demonstrated user value.** The one physical-device observation: the live site opened on the founder's iPhone, with Google's map (20 Dec).

| Feature | Live | Tested |
|---|---|---|
| Finding a walk: list, filters, Near me, Right now | Deployed | Verified |
| Making a walk | Deployed | Verified |
| Walking: map, directions, resume | Deployed | Verified |
| Off the route (R6) | Deployed | Verified with made-up routes. Its distances need real walks |
| Opening hours at the time you'd arrive (R4) | Deployed | Verified, holidays named |
| Finish card, Your Boston, Journey Replay (R7, R9) | Deployed | Verified: stops reached, not stops planned |
| Saving to an account (R1.7, R1.8) | Deployed: whole profile, newest wins | Verified. **One record per thing: Verified, Blocked** on a database change |
| Sign-in, sign-out, guests | Deployed | Verified, including late, lost and ended sessions |
| Friends, Community, comments, reports | Deployed | Verified against the real access rules |
| Delete my walk history, delete account | Deployed | Verified |
| Usage data (R11) | Off | Verified. **Blocked** on a database change and a yes |
| Walk photos kept in the account, if you say so | – | Verified, on `feat/convergence`, switched off. **Blocked** on the sync release, a database change and the privacy text. Supabase's real storage not tried ([photos.md](docs/architecture/photos.md)) |
| Recommender (R3): four ways to start, what you like, today's limits, hours at each stop | – | Verified, on `feat/convergence`, switched off. The facts about places are drafts nobody has checked |
| Opening without a signal | – | **Deferred** ([why](docs/architecture/offline.md)) |

## Latest test evidence

On the live code, 22 Dec 2026, made-up data and mock Google:

| Suite | Result |
|---|---|
| Unit | 867 of 867, and 7 of 7 for the team's own guard rails |
| Database, in the order production got its changes | 279 of 279 |
| Real Postgres 17: two connections at once; a backup restored, and the release rehearsed on it (on `feat/convergence`) | 17 of 17 |
| Browser: app, usage data, social | 596 of 596, in one run on `4c9997b` |
| Social and item saving, with item saving on | 52 of 52 |
| Google cost per journey, limits | 9 of 9 |
| Accessibility (WCAG A and AA by axe, 320 px, light and dark) | In the browser suite |
| Production build | Passes |

**On the candidate**, `feat/convergence`, 22 Dec 2026, same kind of evidence:

| Suite | Result |
|---|---|
| Unit and database | 989 of 989 |
| Real Postgres 17 | 17 of 17 |
| Every browser test, live way of saving | 806 of 807 in one run; the one looked for a sentence we'd changed, and passes since (Op 95) |
| The app's browser tests with item saving and the recommender on | 677 of 677 before Op 95; 198 of 198 of the ones it touches after |

Not tested by anything: a real phone, a real walk, two real devices, a signed-in account on the real service, live Google.

## Open, most serious first

| | What | Where | What fixes it |
|---|---|---|---|
| 1 | Only one backup of people's walks, from 22 Dec. Anything since then exists once | Live | The same command again before each database change ([how](docs/architecture/deploy-and-rollback.md)); then the paid plan, which does it daily |
| 2 | A guest who logged walks with photos, then makes an account, can't open those photos | Live | The sync release |
| 3 | Two devices saving at the same moment can drop one change; the newest clock wins | Live | The sync release |
| 4 | Google's opening hours, prices and positions are stored in `routes.json`; their terms, as we read them, don't allow it (R12) | Live | The founder's choice, after someone qualified confirms ([options](docs/architecture/google-cost.md)) |
| 5 | Anyone can add junk places and raise a walk's "Walked by" (R1.1, R1.6) | Live | `20261222120000_catalogue_limits`, written and tested |
| 6 | One moderator, so nobody can judge a report about them | Live | A second moderator |
| 7 | Leaked-password protection is off (R1.3) | Live | Paid plan |
| 8 | Legal texts are drafts, and there's no contact address | Live | The founder, with a lawyer |
| 9 | Two uploads from before 20 Dec keep their hidden place and time | Live | Re-encode or remove (a yes) |
| 10 | In a browser with no room left, a signed-in person lands on Welcome with no reason given | Live | Mended in the candidate |
| 11 | Someone who goes on without a slow account isn't told if it then refuses the sign-in. Their walk is safe | Live | Mended in the candidate |
| 12 | A walk you delete leaves its photos under Photographs, and they can't be deleted there (found by the founder, 22 Dec) | Live | Mended in the candidate (Op 95) |

## Waiting for the founder

Each touches production, real people or money, so each needs a yes. **All sixteen, with costs, steps, checks and the way back: [what only you can decide](docs/memos/2026-12-22-founder-decisions.md).** The order we suggest:

1. **Now, free:** ~~a backup we know we can restore~~ (done 22 Dec); a real walk with the live app; an address people can write to.
2. **Then, one at a time:** publish the candidate with its new switches off; the sync release; the limits on places and "Walked by"; the recommender, once its facts are read.
3. **Before the first outside tester:** the paid database plan with leaked-password protection ($25 a month); the words testers agree to; a second moderator; Google's budget and daily limits; the two old pictures.
4. **After the first week:** walk photos in the account; usage data; a separate project for tests.

Decided, not to be asked again: guests don't sync; Community stays open; testers stay guests; the old address stays off; the walk to the first stop counts in the recommender. The rest are in the log's appendix.

## Now, and next

**Now:** Op 87 is live. The closed-beta candidate is built and waits for the founder's decisions, above.

1. The founder's 16 steps on a real iPhone, then steps 17 to 25 as each switch goes on ([beta.md](docs/operations/beta.md)). Nothing else tells us as much.
2. The sync release, with the two-device check.
3. The candidate, published with its new switches off, then one switch at a time. What's left of motion joins it as it lands.
4. About ten outside testers. The date that matters is 31 January ([what we'll decide](docs/memos/go-no-go-measurement.md)).
5. Then the walking bar (decision 14: a walk in progress stays in reach while you browse) and the motion work.

## Known limits

- It can't be opened without a signal, and the map can't be drawn without one.
- Photos taken on the way live only in the browser that took them, until photo keeping is released. So a walk deleted on another device leaves them where they were taken.
- No backup covers photo files, on any Supabase plan.
- A walk in progress stays on the phone it started on.
- Two tabs walking at once share one walk in progress.
- Google's cost is our estimate. It hasn't been compared with an invoice.
- Speed was measured on a Mac slowed down to act like a phone, not on a phone.
