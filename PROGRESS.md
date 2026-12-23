# ontheway: where things stand

Updated 22 December 2026 (Op 97: the founder's algorithm picks the first screen and says so, on `feat/personal`, not live; Op 96: the closed-beta candidate is live). Only what's true now. What happened, with evidence and undo, is in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md); how it's built is in [docs/architecture](docs/architecture/README.md). Older documents that cite "PROGRESS.md decision 12" or a register row mean the log's appendix.

**Status words, not interchangeable:** Implemented · Partially implemented · Verified (a named test or check shows it) · Deployed · Observed on a physical device · Demonstrated user value · Blocked · Deferred.

## Live

| | |
|---|---|
| Site | https://ontheway.one, `main` at `241a23b`, version `5d5a561f-84c4-4a64-9ec7-5b41441490e2` (23 Dec, 00:52 UTC) |
| Undo | `npx wrangler@4 rollback ee15a3b2-77e4-48e0-9678-287d8e248433`. Loses and hides nothing ([more](docs/architecture/deploy-and-rollback.md)) |
| Database | 27 changes applied, latest `20261222024601`. Free plan, which keeps no backups. Ours: one from 22 Dec, 19:19 Boston time, restored and compared, on the founder's Mac |
| On | Friends, sharing, Community, comments, walks planned together, events |
| Off | Usage data, legal pages, one-record-per-thing sync, walk photos in the account, the founder's recommender (on in `feat/personal`) |
| People | 8 accounts and 11 guests on 22 Dec, mostly the team. No outside testers |

A push or merge to `main` goes live by itself in about 90 seconds.

## Branches

| Branch | Holds | State |
|---|---|---|
| **`feat/personal`** | The founder's algorithm switched on, and a first screen that's visibly yours (Op 97), on top of `main` | Finished and tested. **Waits for a yes to publish** |
| `feat/foundation` | Op 87 and the notes about its release | Finished, all of it in `feat/convergence` |
| **`feat/convergence`** | Everything below in one place: the foundation, the recommender, lasting photos, motion as far as it has landed, the backup tool. **The closed-beta candidate** | **Live: it is `main`,** since 23 Dec, 00:52 UTC** (Op 88 to 96; [report](docs/reviews/2026-12-22-convergence-report.md)), with its new switches off |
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
| Walk photos kept in the account, if you say so | Deployed, switched off | Verified. **Blocked** on the sync release, a database change and the privacy text. Supabase's real storage not tried ([photos.md](docs/architecture/photos.md)) |
| Recommender (R3): the first screen's three walks, four ways to start, what you like, today's limits, hours at each stop | Deployed, switched off | Verified. On in `feat/personal`. The facts about places are drafts nobody has checked |
| Opening without a signal | – | **Deferred** ([why](docs/architecture/offline.md)) |

## Latest test evidence

On the release before this one (Op 87), 22 Dec 2026, made-up data and mock Google:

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

**On the live code**, `241a23b`, 22 Dec 2026, same kind of evidence:

| Suite | Result |
|---|---|
| Unit and database | 989 of 989 |
| Real Postgres 17 | 17 of 17 |
| Every browser test, live way of saving | 806 of 807 in one run; the one looked for a sentence we'd changed, and passes since (Op 95) |
| The app's browser tests with item saving and the recommender on | 677 of 677 before Op 95; 198 of 198 of the ones it touches after |

**On `feat/personal`** (Op 97), same kind of evidence: every browser test 820 of 820 in one run; unit and database 1003 of 1003; the first screen on the beta's setup 14 of 14; production build passes and opens.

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
| 10 | The GitHub job "Import events" has failed every day since at least 17 Dec, so city events don't come in by themselves. It stops at once: no Ticketmaster key is set there | GitHub | The founder: approve Ticketmaster and add the key, or switch the job off |

Mended by the release of 23 Dec: the unexplained Welcome in a full browser, the untold refused sign-in, and photos left behind by a deleted walk (Op 95).

## Waiting for the founder

Each touches production, real people or money, so each needs a yes. **All sixteen, with costs, steps, checks and the way back: [what only you can decide](docs/memos/2026-12-22-founder-decisions.md).** The order we suggest:

1. **Now, free:** ~~a backup we know we can restore~~ (done 22 Dec); a real walk with the live app; an address people can write to.
2. **Then, one at a time:** ~~publish the candidate with its new switches off~~ (done 22 Dec); publish `feat/personal`, which switches the recommender on; the sync release; the limits on places and "Walked by". Reading the recommender's facts is still worth an hour.
3. **Before the first outside tester:** the paid database plan with leaked-password protection ($25 a month); the words testers agree to; a second moderator; Google's budget and daily limits; the two old pictures.
4. **After the first week:** walk photos in the account; usage data; a separate project for tests.

Decided, not to be asked again: guests don't sync; Community stays open; testers stay guests; the old address stays off; the walk to the first stop counts in the recommender. The rest are in the log's appendix.

## Now, and next

**Now:** the closed-beta candidate is live. The personal first screen is built and waits for a yes, above.

1. The founder's 16 steps on a real iPhone, then steps 17 to 25 as each switch goes on ([beta.md](docs/operations/beta.md)). Nothing else tells us as much.
2. The sync release, with the two-device check.
3. One switch at a time. What's left of motion joins it as it lands.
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
