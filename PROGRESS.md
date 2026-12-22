# ontheway: where things stand

Updated 22 December 2026 (Op 87). Only what's true now. What happened, with evidence and undo, is in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md); how it's built is in [docs/architecture](docs/architecture/README.md). Older documents that cite "PROGRESS.md decision 12" or a register row mean the log's appendix.

**Status words, not interchangeable:** Implemented · Partially implemented · Verified (a named test or check shows it) · Deployed · Observed on a physical device · Demonstrated user value · Blocked · Deferred.

## Live

| | |
|---|---|
| Site | https://ontheway.one, `main` at `42c7972`, version `6830c9c8-4ae2-4697-890d-f8d96ccffeb0` (22 Dec) |
| Undo | `npx wrangler@4 rollback 02502c7d-8803-43e3-9769-1b8a4ea98195` ([how](docs/architecture/deploy-and-rollback.md)) |
| Database | 27 changes applied, latest `20261222024601`. Free plan: no backup we can restore |
| On | Friends, sharing, Community, comments, walks planned together, events |
| Off | Usage data, legal pages, one-record-per-thing sync, the founder's recommender |
| People | 8 accounts and 11 guests on 22 Dec, mostly the team. No outside testers |

A push or merge to `main` goes live by itself in about 90 seconds.

## Branches

| Branch | Holds | State |
|---|---|---|
| **`feat/foundation`** | Op 87: this sprint, and everything live | **Ready for the founder's yes.** Not pushed |
| `feat/recommend` | The founder's recommendation algorithm (Op 85), switched off | Another session's. Joins with three small conflicts |
| `research/motion` | Motion research, notes only | Another session's |
| `feat/p0-sync`, `fix/settings-closes`, `feat/hardening`, `feat/journey-replay`, `fix/late-deletes`, `hotfix/common-hours` | Nothing that isn't in `feat/foundation` | Finished |
| `compass`, `feat/lobbies` | Early versions, two commits each, replaced since | Old. Delete only on the founder's word |

## Features

"Verified" is by automated tests on made-up data. **Nothing has been observed on a real walk, and nothing has demonstrated user value.** The one physical-device observation: the live site opened on the founder's iPhone, with Google's map (20 Dec).

| Feature | Live | On `feat/foundation` |
|---|---|---|
| Finding a walk: list, filters, Near me, Right now | Deployed | Verified |
| Making a walk | Deployed. **Known fault:** it can't be saved while the server can't be reached | Fixed, Verified |
| Walking: map, directions, resume | Deployed. **Known faults:** a walk opened in the first seconds on a slow phone can vanish; ending early keeps nothing | Fixed, Verified |
| Off the route (R6) | Missing | Implemented, Verified with made-up routes. Its distances need real walks |
| Opening hours at the time you'd arrive (R4) | Partially implemented | Verified, holidays named |
| Finish card, Your Boston, Journey Replay (R7, R9) | Deployed | Verified: stops reached, not stops planned |
| Saving to an account (R1.7, R1.8) | Deployed: whole profile, newest wins | Same, hardened. **One record per thing: Verified, Blocked** on a database change |
| Sign-in, sign-out, guests | Deployed. **Known fault:** in a browser two people share, the second can see the first one's walks until their own load | Fixed, Verified, including late, lost and ended sessions |
| Friends, Community, comments, reports | Deployed | Verified against the real access rules |
| Delete my walk history, delete account | Deployed | Verified |
| Usage data (R11) | Off | Verified. **Blocked** on a database change and a yes |
| Recommender (R3) | – | Partially implemented, on `feat/recommend` |
| Opening without a signal | – | **Deferred** ([why](docs/architecture/offline.md)) |

## Latest test evidence

On `feat/foundation`, 22 Dec 2026, made-up data and mock Google:

| Suite | Result |
|---|---|
| Unit | 867 of 867, and 7 of 7 for the team's own guard rails |
| Database, in the order production got its changes | 279 of 279 |
| Real Postgres 17, two connections at once | 11 of 11 |
| Browser: app, usage data, social | 596 of 596, in one run on `4c9997b` |
| Social and item saving, with item saving on | 52 of 52 |
| Google cost per journey, limits | 9 of 9 |
| Accessibility (WCAG A and AA by axe, 320 px, light and dark) | In the browser suite |
| Production build | Passes |

Not tested by anything: a real phone, a real walk, two real devices, a signed-in account on the real service, live Google.

## Open, most serious first

| | What | Where | What fixes it |
|---|---|---|---|
| 1 | No restorable backup of people's walks | Live | Paid database plan, or an export before each change |
| 2 | A guest who logged walks with photos, then makes an account, can't open those photos | Live and branch | The sync release |
| 3 | Two devices saving at the same moment can drop one change; the newest clock wins | Live and branch | The sync release |
| 4 | Google's opening hours, prices and positions are stored in `routes.json`; their terms, as we read them, don't allow it (R12) | Live and branch | The founder's choice, after someone qualified confirms ([options](docs/architecture/google-cost.md)) |
| 5 | Anyone can add junk places and raise a walk's "Walked by" (R1.1, R1.6) | Live | `20261222120000_catalogue_limits`, written and tested |
| 6 | One moderator, so nobody can judge a report about them | Live | A second moderator |
| 7 | Leaked-password protection is off (R1.3) | Live | Paid plan |
| 8 | Legal texts are drafts, and there's no contact address | Live | The founder, with a lawyer |
| 9 | Two uploads from before 20 Dec keep their hidden place and time | Live | Re-encode or remove (a yes) |
| 10 | In a browser with no room left, a signed-in person lands on Welcome with no reason given | Live and branch | A sentence that says so |

## Waiting for the founder

Each touches production, so each needs a yes. Steps, checks and undo for all of them: [deploy-and-rollback.md](docs/architecture/deploy-and-rollback.md).

1. **Put `feat/foundation` live.** No database change needed. It also publishes this file and the log, because the repository is public.
2. **Apply `catalogue_limits`.** "Walked by" drops on 6 walks, because guests stop counting.
3. **The sync release:** apply `profile_items`, switch it on, stop the old way of saving.
4. **Paid database plan** (backups, no pausing, leaked-password protection). Before outside testers.
5. **Usage data:** apply `analytics_events`, the team's list, the privacy text, then on.
6. **Google's stored data** (row 4 above).
7. **Two test accounts** for checks on two real devices, deleted afterwards.
8. **A separate project for tests**, so made-up people never reach production.
9. **Clean up:** old guests nobody can reach, and the two uploads in row 9. After 3.
10. **Delete only my usage data**, as a button. Once usage data is on.

Decided, not to be asked again: guests don't sync; Community stays open; testers stay guests; the old address stays off; the walk to the first stop counts in the recommender. The rest are in the log's appendix.

## Now, and next

**Now:** Op 87, on its branch: built, tested, reviewed independently, and the review's findings fixed. It waits for a yes.

1. The founder's 16 steps on a real iPhone ([beta.md](docs/operations/beta.md)). Nothing else tells us as much.
2. The sync release, with the two-device check.
3. `feat/recommend` joined, with hours checked at each stop's own arrival.
4. About ten outside testers. The date that matters is 31 January ([what we'll decide](docs/memos/go-no-go-measurement.md)).
5. Then the walking bar (decision 14: a walk in progress stays in reach while you browse) and the motion work.

## Known limits

- It can't be opened without a signal, and the map can't be drawn without one.
- Photos taken on the way live only in the browser that took them.
- A walk in progress stays on the phone it started on.
- Two tabs walking at once share one walk in progress.
- Google's cost is our estimate. It hasn't been compared with an invoice.
- Speed was measured on a Mac slowed down to act like a phone, not on a phone.
