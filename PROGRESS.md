# ontheway: where things stand

Updated 24 December 2026 (the approved motion work is finished on `feat/motion`, with Op 102, 103 and the mends for thirteen rows of the faults below; none of it is live. What's live is Op 100). Only what's true now. What happened, with evidence and undo, is in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md); how it's built is in [docs/architecture](docs/architecture/README.md). Older documents that cite "PROGRESS.md decision 12" or a register row mean the log's appendix.

**Status words, not interchangeable:** Implemented · Partially implemented · Verified (a named test or check shows it) · Deployed · Observed on a physical device · Demonstrated user value · Blocked · Deferred.

## Live

| | |
|---|---|
| Site | https://ontheway.one, `main` at `0a2ec67`, version `7e362f0e-7b7b-4462-937c-b89981de43a0` (23 Dec, 02:39 UTC) |
| Undo | `npx wrangler@4 rollback ee30b609-3967-43f7-bffc-0c64f9b8268b`. Loses nothing ([more](docs/architecture/deploy-and-rollback.md)) |
| Database | 27 changes applied, latest `20261222024601`. Free plan, which keeps no backups. Ours: one from 22 Dec, 19:19 Boston time, restored and compared, on the founder's Mac |
| On | Friends, sharing, Community, comments, walks planned together, events, walks picked with the founder's algorithm |
| Off | Usage data, legal pages, one-record-per-thing sync, walk photos in the account |
| People | 8 accounts and 11 guests on 22 Dec, mostly the team. No outside testers |

A push or merge to `main` goes live by itself, one and a half to two and a half minutes later the last three times.

## Branches

| Branch | Holds | State |
|---|---|---|
| **`feat/personal`** | The founder's algorithm switched on, and a first screen that's visibly yours (Op 97), on top of the candidate | **Live: it is `main`,** since 23 Dec, 01:55 UTC (Op 97, 98), with the founder's check of 38 places since 02:39 (Op 99, 100). **Not live yet:** what one tab keeps stays when another one saves, and Your Boston says a walk's whole time (Op 103), what you take back and give again stays (Op 102), the list's opening hours worked out faster (Op 101), and notes |
| `feat/foundation` | Op 87 and the notes about its release | Finished, all of it in `feat/convergence` |
| **`feat/convergence`** | Everything below in one place: the foundation, the recommender, lasting photos, motion as far as it has landed, the backup tool. **The closed-beta candidate** | Live since 23 Dec, 00:52 UTC, and part of `main` (Op 88 to 96; [report](docs/reviews/2026-12-22-convergence-report.md)), with its new switches off |
| `feat/recommend` | The founder's recommendation algorithm (Op 85), switched off | Finished, all of it in `feat/convergence` |
| **`feat/motion`** | The approved motion language (Answer, Carry, Join, Keep), phase by phase; the research is in `docs/research/2026-12-21-motion` | **Live, as part of `main`:** the mending and the first milestone (every touch answers, sheets close the way they opened, a friend's walk and a neighborhood open out of their picture). **Built, on this branch only:** all the rest of the approved plan, except the one-time moment for a new neighborhood, and the mends for rows 10 and 12 to 21 below ([report](docs/reviews/2026-12-24-motion-report.md)); everything up to Op 103 is merged in. Four independent reviews. Seen on Google's real map from this Mac and in Apple's iPhone simulator, on a real phone never. **Next:** the founder's yes for its release, their look at the prototype for that moment, and a real iPhone |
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
| Recommender (R3): the first screen's three walks, four ways to start, what you like, today's limits, hours at each stop | Deployed | Verified. **The founder has checked the facts for 38 of 117 places** (Op 99), about four in five of those the first screen shows. The rest are drafts |
| Opening without a signal | – | **Deferred** ([why](docs/architecture/offline.md)) |

## Latest test evidence

On the live code, `0a2ec67`, 22 Dec 2026, made-up data and mock Google. The two rows with item saving, which is off on the live site, are from the releases before:

| Suite | Result |
|---|---|
| Unit and database | 1003 of 1003, and 7 of 7 for the team's own guard rails |
| Real Postgres 17: two connections at once; a backup restored, and the release rehearsed on it | 17 of 17 |
| Every browser test, the live way of saving. Accessibility (axe, 320 px, light and dark) and Google cost per journey are in it | 820 of 820, in one run |
| With item saving on, the first screen, recommender, Me and delete tests (`9b86b8c`) | 130 of 131; the one looked in the old storage place, and passes since |
| With item saving on, all the app's browser tests | 677 of 677, on the last release's code before Op 95 |
| Production build | Passes, and opens |

Not tested by anything: a real phone, a real walk, two real devices, a signed-in account on the real service, live Google.

On `feat/motion`, `a9eb5e0`, 24 Dec, not live: unit 1,076 of 1,076 and 7 of 7; browser 1,245 passed, none failed, 1 skipped as on `main`; the production build opens. Google's real map was looked at from this Mac (8 map loads), Safari in the iPhone simulator, no phone.

## Open, most serious first

| | What | Where | What fixes it |
|---|---|---|---|
| 1 | Only one backup of people's walks, from 22 Dec. Anything since then exists once | Live | The same command again before each database change ([how](docs/architecture/deploy-and-rollback.md)); then the paid plan, which does it daily |
| 2 | A guest who logged walks with photos, then makes an account, can't open those photos | Live | The sync release |
| 3 | Two devices saving at the same moment can drop one change; the newest clock wins | Live | The sync release |
| 3a | Signed in, whatever you take back and then give again goes out by itself about two seconds later, every time, for good: a heart, a day, a friend's walk you kept, "Not for me". And a walk you finish on the day you planned it for stays in Me as "Today" until midnight | Live, since 18 Dec | Written and tested on `feat/personal` (Op 102). Its release (a yes) |
| 3b | As a guest with the app open in two tabs: what the older tab saves next wipes what the newer one kept, a finished walk too (tried, Op 102) | Live | Written and tested on `feat/personal` (Op 103). Its release (a yes), and then a reload of any page still open on the old version |
| 4 | Google's opening hours, prices and positions are stored in `routes.json`; their terms, as we read them, don't allow it (R12) | Live | The founder's choice, after someone qualified confirms ([options](docs/architecture/google-cost.md)) |
| 5 | Anyone can add junk places and raise a walk's "Walked by" (R1.1, R1.6) | Live | `20261222120000_catalogue_limits`, written and tested |
| 6 | One moderator, so nobody can judge a report about them | Live | A second moderator |
| 7 | Leaked-password protection is off (R1.3) | Live | Paid plan |
| 8 | Legal texts are drafts, and there's no contact address | Live | The founder, with a lawyer |
| 9 | Two uploads from before 20 Dec keep their hidden place and time | Live | Re-encode or remove (a yes) |
| 10 | In the Feed, "4 comments" opens a friend's walk with its Back button above the edge of the screen. Seen in Chrome's engine with the live page's code, phone and computer sizes, whatever the number of comments; the browser's own Back closes the page. Safari on this Mac puts the button right by itself, so an iPhone probably doesn't show it. Not tried on a phone | Live, since 20 Dec | Two lines of CSS, written and tested on `feat/motion`; they fit the live code as they are. Its release, or this alone (a yes) |
| 11 | The GitHub job "Import events" has failed every day since at least 17 Dec, so city events don't come in by themselves. It stops at once: no Ticketmaster key is set there | GitHub | The founder: approve Ticketmaster and add the key, or switch the job off |
| 12 | A suggested walk you heart, or give a day, is gone after a reload: only its id was kept. The app says "It's in Me, under Saved and next", and nothing is there. Seen on a build of the live code | Live, since 29 Nov | Written and tested on `feat/motion`: the walk is kept along with your heart. Its release (a yes). One lost so far can't be brought back |
| 13 | On a phone your own event can't be added with a tap: the tabs lie over "Cancel" and "Add event", and the tap opens Me. Return on the keyboard adds it. Seen on a build of the live code | Live, since 6 Dec | Written and tested on `feat/motion`. Its release (a yes) |
| 14 | On an iPhone the keyboard can cover the box you write in (a walk's conversation, a new list's name) once you've scrolled the list with a finger, and "Add to a list" and "Add your event" open under it. Seen in Safari in the simulator on a build of the live code, not on a phone | Live | Written and tested on `feat/motion`, and looked at in the simulator. Its release (a yes), then a real iPhone |
| 15 | On an iPhone "Pick a place" brings a keyboard up over its own box, "Where are you now?"; as you type, the box comes up with the tabs lying across it and its first answer. In the list's search the first letter sends the field out of sight until the second. Seen in Safari in the simulator on a build of the live code, not on a phone | Live | Written and tested on `feat/motion`, and looked at in the simulator. Its release (a yes), then a real iPhone |
| 16 | Tap the list's handle on an iPhone and swipe on at once: the page jumps under your finger, 144 px at 0.7 s. Seen in Safari in the simulator on a build of the live code. And, by the code, a scroll longer than a screen sometimes cuts instead of gliding, since 22 Dec (seen on `feat/motion`, in Chrome's engine) | Live | Written and tested on `feat/motion`. Its release (a yes) |
| 17 | A guest who deletes a saved walk, or all their history, while the app is still loading (or after a part of it failed to load) loses this browser's copy only. What the server holds under their random id stays, and the app says "Your walk history is deleted from this browser." Seen on a build of the live code with a made-up server. The same for anyone, account or guest, who deletes a walk without a connection once their session has run out (an hour), by the code | Live | Written and tested on `feat/motion`: `d5ec23e`, which passes its tests on the live code too, and the session's part in the commit after the reviews. Its release (a yes) |
| 18 | On an iPhone, swiping back from a walk goes over bare ground, and the list is there only 0.4 s after the walk has slid away. Our own change of 22 Dec (phase 0 of the motion work). Seen in Safari in the simulator on a build of the live code, not on a phone | Live, since 22 Dec | Written and tested on `feat/motion`, and looked at in the simulator. Its release (a yes), then a real iPhone |
| 19 | On Google's map: its name lies under the list's sheet on a phone (on a wide screen under the list, by the code), and Google's terms want it in sight; everything on the map jumps, by up to 131 px, as you set off on a walk or change one; on a wide screen the turns lie over a stop on 9 of 40 stretches; and a wide walk opened by its link on a small phone is cut off (Medford to Lechmere at 320 px: two of four stops off the screen). The first two seen on the real map from this Mac on 23 Dec, the others on a stand-in | Live | Written and tested on `feat/motion`. Its release (a yes) |
| 20 | A second tap on "Finish the walk" opens "Share this walk", which comes up under the thumb. And after a reload, or when the phone has thrown the tab away, the browser's Back does nothing once, Forward is gone, and the list isn't where you left it. The first seen on `feat/motion`'s code by an independent reviewer, both live by the code | Live | Written and tested on `feat/motion`. Its release (a yes) |
| 21 | A replay opened before its code has come, as on a slow connection, begins again at the page's next change, a minute later at the latest. And one Escape closes two things: a question in Settings, Me or the Feed and that whole page, or Share and Me under it. Forward, after a sheet you closed, closes the walk. The first seen on `feat/motion`'s code and a slow connection made by a test; all live by the code | Live, the replay since 20 Dec | Written and tested on `feat/motion`. Its release (a yes) |

Mended by the release of 23 Dec: the unexplained Welcome in a full browser, the untold refused sign-in, and photos left behind by a deleted walk (Op 95).

## Waiting for the founder

Each touches production, real people or money, so each needs a yes. **All sixteen, with costs, steps, checks and the way back: [what only you can decide](docs/memos/2026-12-22-founder-decisions.md).** The order we suggest:

1. **Now, free:** ~~a backup we know we can restore~~ (done 22 Dec); a real walk with the live app; an address people can write to.
2. **Then, one at a time:** ~~publish the candidate with its new switches off~~ (done 22 Dec); ~~the recommender~~ (on since 22 Dec); the sync release; the limits on places and "Walked by". The founder has read the recommender's facts for the 38 places people will see most.
3. **Before the first outside tester:** the paid database plan with leaked-password protection ($25 a month); the words testers agree to; a second moderator; Google's budget and daily limits; the two old pictures.
4. **After the first week:** walk photos in the account; usage data; a separate project for tests.

Decided, not to be asked again: guests don't sync; Community stays open; testers stay guests; the old address stays off; the walk to the first stop counts in the recommender. The rest are in the log's appendix.

## Now, and next

**Now:** the closed-beta candidate is live, with the personal first screen on top.

1. The founder's 16 steps on a real iPhone, then steps 17 to 25 as each switch goes on ([beta.md](docs/operations/beta.md)). Nothing else tells us as much.
2. The sync release, with the two-device check.
3. One switch at a time. What was left of motion is finished and waits for its release: a yes ([report](docs/reviews/2026-12-24-motion-report.md)).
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
