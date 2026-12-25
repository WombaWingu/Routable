# ontheway: where things stand

Updated 25 December 2026 (Op 108: a light for the places you add yourself, and the towns round Boston with their streets, parks and ponds; Op 107 before it: everything that was on `feat/city` is live, switched on). Only what's true now. What happened, with evidence and undo, is in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md); how it's built is in [docs/architecture](docs/architecture/README.md). Older documents that cite "PROGRESS.md decision 12" or a register row mean the log's appendix.

**Status words, not interchangeable:** Implemented · Partially implemented · Verified (a named test or check shows it) · Deployed · Observed on a physical device · Demonstrated user value · Blocked · Deferred.

## Live

| | |
|---|---|
| Site | https://ontheway.one, `main`, 25 Dec (Op 108). The version is the newest in `npx wrangler@4 deployments list` |
| Undo | `npx wrangler@4 rollback 4d5d20c8-ced8-41db-89c1-31ec00f7e6fd`, the version before. Loses nothing ([more](docs/architecture/deploy-and-rollback.md)) |
| Database | 27 changes applied, latest `20261222024601`. Free plan, which keeps no backups. Ours: one from 22 Dec, 19:19 Boston time, restored and compared, on the founder's Mac |
| On | Friends, sharing, Community, comments, walks planned together, events, walks picked with the founder's algorithm; since 25 Dec your Boston as lights, places on the map while you plan, walks before an event, and walks from our own list, only from the 27 places on it the founder has checked |
| Off | Usage data, legal pages, one-record-per-thing sync, walk photos in the account; $30 for an evening nobody named a sum for (`NEXT_PUBLIC_LIST_RULES`), and parks only while there's light for our own walks (`NEXT_PUBLIC_DAYLIGHT`): nobody has said yes to those two |
| People | 8 accounts and 11 guests on 22 Dec, mostly the team. No outside testers |

A push or merge to `main` goes live by itself, one and a half to two and a half minutes later the last five times.

## Branches

| Branch | Holds | State |
|---|---|---|
| **`feat/personal`** | The founder's algorithm switched on, and a first screen that's visibly yours (Op 97), on top of the candidate | Finished, all of it live and in `feat/motion` (Op 97 to 103) |
| `feat/foundation` | Op 87 and the notes about its release | Finished, all of it in `feat/convergence` |
| **`feat/convergence`** | Everything below in one place: the foundation, the recommender, lasting photos, motion as far as it has landed, the backup tool. **The closed-beta candidate** | Live since 23 Dec, 00:52 UTC, and part of `main` (Op 88 to 96; [report](docs/reviews/2026-12-22-convergence-report.md)), with its new switches off |
| `feat/recommend` | The founder's recommendation algorithm (Op 85), switched off | Finished, all of it in `feat/convergence` |
| **`feat/motion`** | The approved motion language (Answer, Carry, Join, Keep), phase by phase; the research is in `docs/research/2026-12-21-motion` | **Live: it is `main`,** all of the approved plan since 24 Dec: the most of it at 16:44 UTC (Op 104, [report](docs/reviews/2026-12-24-motion-report.md)), and at 19:09 its last piece, the one-time moment for a new neighborhood, with a map in Me whose pictures stand beside your walks and stay where you last saw them (Op 105). That piece has had one review of its own, Safari in the simulator, and the founder's iPhone, where the new map looks right in their word; whether the moment played there isn't noted. The first part had four independent reviews, and was seen with Google's real map from this Mac, in Apple's iPhone simulator, and on the founder's iPhone, where it works well in their word (24 Dec). **Next:** an Android phone. **New work starts from here** |
| **`feat/city`** | Our own list of places, places on the map while you plan, walks from that list, walks before an event, your Boston as lights; and nine small mends everyone gets | **Live: it is `main`,** since 25 Dec (Op 107, 108) |
| `fix/snowport-ends` | One commit: the walk to the Snowport market ends with it, on **27 December** | Live and in `main`, since 25 Dec, 15:49 UTC (Op 106). It's in `feat/city` too |
| `feat/city-places`, `feat/city-atlas` | The two halves of `feat/city` | Finished, all of it in `feat/city` |
| `research/motion` | The motion research as it was approved | Finished, all of it in `feat/motion` |
| `feat/p0-sync`, `fix/settings-closes`, `feat/hardening`, `feat/journey-replay`, `fix/late-deletes`, `hotfix/common-hours` | Nothing that isn't in `feat/foundation` | Finished |
| `compass`, `feat/lobbies` | Early versions, two commits each, replaced since | Old. Delete only on the founder's word |

## Features

"Verified" is by automated tests on made-up data. **Nothing has been observed on a real walk, and nothing has demonstrated user value.** Observed on a physical device, the founder's iPhone: the live site opened, with Google's map (20 Dec); and the version with the motion work "does" work well there, in the founder's word (24 Dec), without a note of which steps were tried; and the new map in Me looks right there (24 Dec, Op 105).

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
| Recommender (R3): the first screen's three walks, four ways to start, what you like, today's limits, hours at each stop | Deployed | Verified. **The founder has checked the facts for 38 of 117 places** (Op 99), about four in five of those the first screen shows. The rest are drafts |
| Places on the map while you plan ([how](docs/architecture/places.md)) | Deployed | Verified. Nobody has been to the places for it, and each card says so |
| Walks from our own list, where ours give fewer than three ([how](docs/architecture/recommendation-interfaces.md)) | Deployed, only from the 27 places the founder has checked | Verified. **Nobody has said yet whether they're good walks** |
| Walks before an event; an event that moved, went or can't be confirmed | Deployed | Verified on made-up events. Ticketmaster's real data: not tried |
| Your Boston as lights, in Me and at the end of a replay ([how](docs/architecture/living-city.md)) | Deployed | Verified, and looked at in Safari in Apple's simulator. **Seen on the founder's iPhone** (25 Dec: the whole map and its list, by their own picture). Not by anyone who hadn't seen it |
| Opening without a signal | – | **Deferred** ([why](docs/architecture/offline.md)) |

## Latest test evidence

On the live code, 25 Dec 2026, made-up data and mock Google (`486531f`; only notes and two tests are newer). The rows with item saving, which is off on the live site, are from the commits they name:

| Suite | Result |
|---|---|
| Unit and database | 1,288 of 1,288, and 7 of 7 for the team's own guard rails |
| Real Postgres 17: two connections at once; a backup restored, and the release rehearsed on it | 17 of 17 |
| Every browser test, the live way of saving. Accessibility (axe, 320 px, light and dark) and Google cost per journey are in it | 1,359 passed (984 of the app's own, 375 for friends, sync, the maps and the city), 26 skipped, 25 of them because what they test is replaced. One failed by its own rounding; the test is mended, and its whole file ran again: 86 of 86 |
| What's new, as if it were 30 January | 197 of 197: your Boston as lights, places on the map, walks from the list and before an event, and Google's map |
| With all four switches of 25 Dec off | 1,362 passed, none failed, 1 skipped, on the code before the last work on your Boston as lights (`514a948`) |
| The founder's algorithm, asked the same as the version live before | 59,841 of 59,841 answers the same (`514a948`; nothing it uses has changed since) |
| With item saving on, the five suites the motion work touches (`6d22776`) | 161 of 161 |
| With item saving on, all the app's browser tests | 677 of 677, on the code before Op 95 (22 Dec) |
| Production build, from a clean copy as Cloudflare makes it | Passes, with the list, its licences and the city in it |

Browser tests written before 25 December leaned on holiday walks and would have begun to fail on the 27th; they no longer do.

**The real service,** by its own logs of 24 Dec, 16:57 to 17:02 UTC: from an iPhone, two sign-ins, nine saves of a profile, one walk finished and one deleted; 166 requests, none refused. Not tested by anything: an Android phone, a real walk, two real devices. **Live Google:** the live site with its real map, once, from this Mac (24 Dec); its places, photos and directions not.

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
| 11 | City events don't come in by themselves: the GitHub job "Import events" has no Ticketmaster key. It failed every day up to 25 Dec; the version live since then says so in one line instead, for the first time on the 26th | GitHub | The founder: approve Ticketmaster and add the key, or switch the job off |

**Mended by the release of 24 Dec (Op 104),** with the numbers they had here, so older documents still find them:

- **Shown by automated tests:** what you take back and give again going out by itself, signed in (3a). Two tabs wiping each other's saves (3b). The Feed's Back button above the screen's edge (10). A suggested walk gone after a reload (12); one lost before can't be brought back. "Add event" under the tabs (13). A guest told "deleted" while the server kept the walk (17). Google's name under the sheet, and the map jumping (19). A second tap on Finish opening Share, and Back after a reload (20). A replay starting over, and one Escape closing two things (21).
- **Seen in Apple's simulator, and about an iPhone.** The founder's own works well with this version, in their word (24 Dec); these four weren't named one by one: the keyboard over the box you write in (14) and over "Where are you now?" (15), the jump after a tap on the list's handle (16), and bare ground as you swipe back from a walk (18).
- **A page still open on the version before** keeps its faults until it's reloaded, and in a browser with two tabs (3b), or signed in (3a), it can still undo what the new version keeps.

Mended by the release of 23 Dec: the unexplained Welcome in a full browser, the untold refused sign-in, and photos left behind by a deleted walk (Op 95).

## Waiting for the founder

Each touches production, real people or money, so each needs a yes. **All sixteen, with costs, steps, checks and the way back: [what only you can decide](docs/memos/2026-12-22-founder-decisions.md).** The order we suggest:

1. **Now, free:** ~~a backup we know we can restore~~ (done 22 Dec); a real walk with the live app; an address people can write to.
2. **Then, one at a time:** ~~publish the candidate with its new switches off~~ (done 22 Dec); ~~the recommender~~ (on since 22 Dec); the sync release; the limits on places and "Walked by". The founder has read the recommender's facts for the 38 places people will see most.
3. **Before the first outside tester:** the paid database plan with leaked-password protection ($25 a month); the words testers agree to; a second moderator; Google's budget and daily limits; the two old pictures.
4. **After the first week:** walk photos in the account; usage data; a separate project for tests.

Decided, not to be asked again: guests don't sync; Community stays open; testers stay guests; the old address stays off; the walk to the first stop counts in the recommender. The rest are in the log's appendix.

## Now, and next

**Now:** the closed-beta candidate is live, with the personal first screen, all of the approved motion work, and since 25 December our own places, walks before an event and your Boston as lights.

1. The founder's 16 steps on a real iPhone, and the ten for the motion work ([section 8](docs/reviews/2026-12-24-motion-report.md)); then steps 17 to 25 as each switch goes on ([beta.md](docs/operations/beta.md)). Nothing else tells us as much.
2. The sync release, with the two-device check.
3. One switch at a time.
4. About ten outside testers. The date that matters is 31 January ([what we'll decide](docs/memos/go-no-go-measurement.md)).
5. Then the walking bar (decision 14: a walk in progress stays in reach while you browse).

## Known limits

- It can't be opened without a signal, and the map can't be drawn without one.
- Photos taken on the way live only in the browser that took them, until photo keeping is released. So a walk deleted on another device leaves them where they were taken.
- No backup covers photo files, on any Supabase plan.
- A walk in progress stays on the phone it started on.
- Two tabs walking at once share one walk in progress.
- Google's cost is our estimate. It hasn't been compared with an invoice.
- Speed was measured on a Mac slowed down to act like a phone, not on a phone.
