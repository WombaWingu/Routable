# Foundation and Reliability Report

22 December 2026 · branch `feat/foundation` · Op 87

> **Live since 22 December, 12:08 UTC**, on the founder's yes: `main` at `1c0a154`, version `ee15a3b2`. The report below is from just before, so "live today" in it means the version before this one.

## 1. Summary

Walks, edits, deletes and sign-ins now survive the ordinary accidents we could think of and stage: a refresh, a lost signal, a server that's down, a full browser, a second tab, a late or ended session, another person signing in. **None of this is live yet.** It's on its own branch and needs a yes.

| Claim | True for this branch? |
|---|---|
| **Implemented** | Yes, all of sections 5 to 13 |
| **Automatically verified** | Yes, on made-up data in a desktop browser and test databases (section 15) |
| **Independently reviewed** | Yes, by one separate reviewer (section 16). Its one serious finding is fixed and rechecked |
| **Deployed** | **No.** ontheway.one runs the version before it |
| **Observed on real devices** | **No.** The founder has opened the live app on an iPhone. No walk has been taken with it |
| **Validated with real users** | **No.** No outside tester has used it |

**Four faults are live today and fixed only here:** in a browser two people share, the second account can see the first one's walks until its own have loaded; a walk opened in the first seconds on a slow phone can vanish; ending a walk early keeps nothing of it; a walk you make can't be saved while the server can't be reached.

**What's still weak:** there's no backup of people's walks that we can restore, and two phones saving at the same moment can drop one change. The first needs the paid database plan. The second is built and waits for a database change.

## 2. What we found at the start

The live code was sound for one person, one phone and a good signal. Checked in the code, not taken from the register:

- **One copy of everything, saved whole.** The profile is one record; the newest clock wins.
- **"Saved" meant several things.** Some saves needed the server, some didn't, and the words didn't always say which.
- **An ended walk had no record,** so stopping at stop 3 of 5 lost all three.
- **A late session rebuilt the page.** Op 86 kept the walk; search, filters and edits still went.
- **Hours were judged when you set off,** not when you'd arrive.
- **The Google meter had old prices,** left out map loads and charged for free lookups.
- **The sync design (Op 9) was good and had fallen behind** the app it was written for.
- **The register was 2,700 lines** and mixed old problems with current ones.

## 3. Branches

| Branch | State |
|---|---|
| `feat/foundation` | This work, on top of everything live |
| `feat/p0-sync` | Its last 12 commits (usage data) are merged here |
| `fix/settings-closes`, `feat/hardening`, `feat/journey-replay`, `fix/late-deletes`, `hotfix/common-hours` | Nothing that isn't here |
| `feat/recommend` | The founder's algorithm, another session's. A trial merge clashes in three small places |
| `research/motion` | Notes only, another session's |
| `compass`, `feat/lobbies` | Two early commits each, replaced since. Left alone |

## 4. What we keep about a person

The full table (what, where, who wins, who deletes, offline, other devices) is in [persistence.md](../architecture/persistence.md). In short: **the browser first, the account second.** A walk is in the browser before any request is made. Photos taken on the way stay in the browser that took them, and the app says so. We keep the route planned and the stops reached, never a GPS track.

## 5. Saving and syncing

- A walk is kept with the stops really reached. Ending early keeps it. Resuming it later makes one record, not two. One nobody came back to is kept after 12 hours.
- A save the server can't take stays in the browser, and the app says where it is.
- A delete that didn't arrive isn't shown as done, and is tried again.
- A full browser says so and offers to try again.
- **One record per thing** (each walk, heart, list member and plan, numbered by the server) is fitted to today's app, with the import of old profiles and a guest's hand-over. It's off until its database change is applied. How it works: [sync.md](../architecture/sync.md).

## 6. Accounts

- When the session answers late, search, filters, an edit and its undo now stay open too. Directions and small sheets still close, on purpose.
- A session that ends by itself no longer ends a walk. You finish, then sign in.
- Signing out checks first, and names anything that would be lost, photos included.
- Another account in the same browser, or someone going on as a guest, starts from their own things. The last person's are set aside for them before anything shows.

All cases: [auth-lifecycle.md](../architecture/auth-lifecycle.md).

## 7. No signal, and coming back

On an open page the walk, photos, finds, finish and saves all work offline. **The app can't be opened without a signal**, and says nothing that suggests it can. We left that out on purpose: a wrong offline copy can serve an old version for days, and Google's map couldn't come with it. Worth doing if testers lose their walk outdoors. Levels: [offline.md](../architecture/offline.md).

## 8. On the way

- **Off the route** is said in words after several good positions, with **New directions** on a tap. It never asks Google by itself.
- A rough or lost location is said, and the turns can be stepped by hand.
- A double tap on the map takes the camera over, as a pinch already did.
- Following, turning the map and the overview were read through and are sound. Turning the map needs a vector map id in production.
- **The distances behind "off the route" are a judgment.** They need 10 to 20 real walks to tune.

## 9. Opening hours

One function answers "is it open?", in Boston time, **at the minute you'd reach each stop**. Unknown hours are never called open or closed. Holidays are named, because we only have ordinary weekly hours. One gap is on the recommender's branch: it still checks every stop as if you went straight there. Contract: [temporal-data.md](../architecture/temporal-data.md).

## 10. What Google costs

**Our own estimate at list prices, never compared with an invoice.**

| Journey | About |
|---|---|
| Open the app and scroll the whole list | $0.084 + $0.007 for the map |
| Open a walk | $0.007 |
| Walk it, start to finish | $0.043 |
| Move the map, Feed, Me | $0 |

Nothing in this work adds a call that happens by itself. New directions is one per tap. The biggest cost is photos on the list: 12 per visit uses up Google's free 1,000 a month after about 83 visits. The founder must also decide what we may keep of Google's data (R12). Both: [google-cost.md](../architecture/google-cost.md).

## 11. Speed and size

Medians of 3 on a Mac. "Phone" is that Mac slowed down (4× processor, 1.6 Mbps), not a phone.

| | Live | This branch |
|---|---|---|
| Phone: walks shown | 3.81 s | 3.84 s |
| Phone: biggest thing drawn | 3.53 s | 3.60 s |
| Mac: walks shown | 1.24 s | 0.73 s |
| Code, compressed | 759 kB | 776 kB |

Database, on Postgres 17 with 5,000 made-up people, 50,400 shares and about 103,000 records: Community's first page 11.5 ms, a friend-heavy Feed 37.5 ms, everything one heavy person has 5.8 ms, one save 0.5 ms. These compare designs. **They don't say how many people the live service can carry**; nothing here measured that.

## 12. Database and access

- Every table a browser can reach was tried as owner, friend, stranger, blocked person, moderator, held-back person and guest, against the real rules. They match what the app promises: [social-access.md](../architecture/social-access.md).
- **Found:** anyone can add junk places, and guests can push up "Walked by". A fix is written and tested, not applied.
- Supabase's advisor: no surprises. Leaked-password protection is off (paid plan). One index was worth adding, and is in the same fix.
- Production was only read: 8 accounts, 11 guests, 27 changes applied.

## 13. Usage data

Ready and off. It was checked against today's app, and three things that had moved were fixed. Before it goes on: the database change, the team's list, the privacy text, a yes. [usage-data.md](../operations/usage-data.md).

## 14. Edges for the other sessions

What a recommender receives and must return, and what motion may follow but never delay: [recommendation-interfaces.md](../architecture/recommendation-interfaces.md). Its model wasn't touched.

## 15. Tests

On the final code (`4c9997b`), with made-up data and mock Google. The database and Postgres 17 runs are from `8fc5df9`; nothing of theirs changed after it.

| Suite | Result |
|---|---|
| Unit | 867 of 867, and 7 of 7 for the team's own guard rails |
| Database, in the order production got its changes | 279 of 279 |
| Real Postgres 17, two connections at once | 11 of 11 |
| Browser: app, usage data, social | 596 of 596, in one run |
| Social and item saving, with item saving on | 52 of 52 |
| Production build | Passes, 6.4 MB |

The run before it had 7 failures, none of them the app's: six ran in a copy that wasn't a git checkout, so the version they check had no commit in it, and one looked for the delete confirm's old words.

**The 18 durability cases asked for:**

| # | Case | Where it's tested |
|---|---|---|
| 1, 14 | A guest finishes a walk; exactly one record | `e2e/finish`, `e2e/durability`, `lib/walk-record` |
| 2 | Refresh during a walk | `e2e/resume` |
| 3 | A guest's walk, then an account | `e2e/sync.items`, `lib/guest-claim` |
| 4 | A session that answers late | `e2e/guest-return`, `e2e/accounts` |
| 5, 6, 13 | Save offline, back online, a save cut off | `e2e/save-delete`, `e2e/qa-p0-integrity`, `e2e/sync.items` |
| 7, 8 | One account on two devices; one list edited on both | `e2e/sync.items`, `supabase/tests/saved`, `interleave` |
| 9, 10, 11 | History deleted while another phone is away; nothing comes back | `e2e/sync.items`, `supabase/tests/profile-items`, `interleave` |
| 12 | Finish after skipping a stop | `e2e/durability`, `e2e/finish` |
| 15, 16 | Sign out, someone else signs in, nothing crosses | `e2e/durability`, `e2e/accounts`, `lib/own-storage`, `supabase/tests/access-matrix` |
| 17, 18 | A share taken back disappears everywhere | `e2e/hardening.social`, `supabase/tests/social` |

Rules checked over many orders of events, not single examples: merging twice changes nothing; the order of arrival doesn't matter; a delete stays deleted (90 orders for each of four clash cases, and two real connections at once on Postgres 17).

**Two tests failed in the full run before the review, and both had found something real.** They're in section 17. One test was changed because its expectation was too weak: `e2e/qa-p0-integrity`, "nothing of another account's comes along", used to open another account's walk as a guest and check that it closed later. Now that walk must never show.

## 16. Independent review

One reviewer, separate from the engineer, read `f867185..9e751cf` and ran its own probes on its own copy. It found **no critical fault, one high, two medium and four low.** I checked each against the code before changing anything.

| Found | Severity | What was done |
|---|---|---|
| In a browser that still held one account's walks, the next account saw them until its own arrived. Its own changes went into the first account's copy, and its sign-out could delete that copy | High | **Fixed** (`8fc5df9`). The first part is live today; the other two were new on this branch |
| Going back to the live version hides signed-in people's photos and finds | Medium | Kept, because separate names are what stops photos crossing accounts. The way-back instructions were wrong and now say it |
| With item saving, a guest's photos could move into an old account's album | Medium | **Fixed.** Item saving isn't switched on |
| A save the server never answered said "Still saving" for good | Low | **Fixed:** cancelled after 8 s, tried three times, then Try again |
| After a reload on a weak signal, the walk you were on came back only once the walk list had loaded | Low | **Fixed** for premade walks too |
| Sign-out didn't name everything it removes | Low | **Mostly fixed:** a comment or change that never arrived is named, and another tab's walk is kept. An open edit and half-typed words still go without a word |
| Delete my walk history didn't say that lists and events go too | Low | **Fixed** in its words |
| Nine statements in the notes didn't match the code | – | Corrected |

**Its twelve answers, after the fixes:**

| Question | Answer |
|---|---|
| Can people still lose data? | Not in the ways we know, on one device. Two devices saving at the same moment still can, until the sync release. Clearing the browser loses photos from the way |
| Can deleted things come back? | No in normal use. Only past 500 deletions, or after going back a version |
| Can two changes overwrite each other? | Yes, today's way of saving can. The sync release fixes it |
| Can private things cross between accounts? | It found two ways, both closed |
| Does signing in or out destroy what's open? | No, except an open edit at sign-out |
| Is recovery without a signal dependable? | On an open page, yes. Opening the app needs a signal |
| Does database access match the notes? | Yes, as far as the access test reaches. It didn't compare with production |
| Is what the app says about saving true? | Yes, with one gap: Settings says your walks are on every phone you sign in on, and doesn't say photos from the way aren't |
| Have social features got worse? | It found nothing |
| Has Google use gone up? | No |
| Can someone else maintain it? | It will be hard: `page.jsx` is about 2,800 lines, and two ways of saving live side by side until the sync release |
| Do the tests support the claims? | Mostly. One passed for the wrong reason and is replaced |

Its scores, out of 4 and **before** the fixes: reliability 2; privacy, cost and speed 2; clarity 2. It didn't score looks, access or relevance.

**The recheck**, by the same reviewer, on `8fc5df9`: every fix holds, in its own earlier probes and in new ones (two tabs, a browser with almost no room left, signing out before the account answers, a guest's walks joining an account). **Nothing critical, high or medium.** Two small things came out of it, both settled in `4c9997b`:

- If a session turns out to be gone while the guest view is open, that account's walks stay on screen until the next time the app opens. The person is almost always the account's owner. The note said "at once"; it now says what happens.
- A walk with a dropped pin still said "Walk saved." when the account couldn't be reached. The reviewer hadn't tried it; a test confirmed it. The line now changes once the save has given up.

It also saw one thing that's live today and untouched here: in a browser with no room left at all, a signed-in person lands on Welcome with no reason given. Not checked by the reviewer: real devices, Safari's own limits, and going from today's live version straight to item saving. `4c9997b` came after the recheck and is covered by tests only.

## 17. Faults: fixed, and still open

**Fixed on this branch**

| Fault | Live now? |
|---|---|
| A walk opened in the first seconds on a slow phone vanishes | Yes |
| Ending early keeps nothing | Yes |
| A walk can't be saved while the server can't be reached | Yes |
| Late sign-in drops search, filters and an edit's undo | Yes |
| Hours judged at the start, not on arrival | Yes |
| Wrong Google prices, uncounted map loads | Yes (in our meter only) |
| A double tap on the map fights the follow camera | Yes |
| Signed in, a save the server never got said only "Walk saved." | No, found while testing this branch |
| With item saving, signing out in another tab mid-sync could hide older walks at the next sign-in | No, switched off |
| In a shared browser, the next account sees the last one's walks until its own load | Yes |
| …its changes went into the last account's copy, and signing out deleted that copy | No, new on this branch and fixed here |
| A save the server never answers says "Still saving" for good | Yes |
| After a reload on a weak signal, a premade walk waits for the walk list | Yes |
| A walk with a dropped pin says "Walk saved." though the account can't be reached | Yes |

**Still open**, in order: [PROGRESS.md](../../PROGRESS.md) keeps the list. What each means for people:

| Open | What it means | Next step |
|---|---|---|
| No restorable backup | One bad day at the database could lose everyone's accounts | The paid plan, before outside testers |
| Two devices at the same moment | One of two changes can go, without a word | The sync release |
| A guest's photos on logged walks | They can't open them after making an account | The sync release |
| Google's stored hours and positions | May break Google's terms | Someone qualified, then our own facts |
| One moderator | Reports about them have no judge | A second person |
| A browser with no room left | A signed-in person lands on Welcome and isn't told why. Live today | A sentence that says so |
| Can't open offline | A tab dropped in a pocket needs a signal to come back; the walk itself is kept | Decide after real walks |

## 18. Commits

On top of the live code (`42c7972`). None is pushed.

| Commit | What |
|---|---|
| `711187d` | Keep walks, edits and sign-ins safe; off the route; hours on arrival |
| `0b6d680` | Saving when the server can't be reached; Google's real prices; the limits migration, not applied |
| `3431a34` | A double tap on the walking map takes the camera over |
| `92dcc52` | Merge of the last usage-data commits (`626edd0..01dc341`); no walk offered before the list has loaded |
| `9e751cf` | Architecture and operations notes |
| `8d12df8`, `809399d` | The two faults the full run found |
| `90ad42a` | `PROGRESS.md` cut to a register; the history in `DEVELOPMENT_LOG.md` |
| `8fc5df9` | What the independent review found |
| `85e91b7`, `4c9997b` | A test's new words; what the recheck found |

The rest between `42c7972` and `711187d` are documents, and code that's live already.

## 19. Database changes that wait

| File | Does | Needed by this branch? |
|---|---|---|
| `20261222120000_catalogue_limits.sql` | Checks and limits new places; counts "Walked by" from accounts; one index | No |
| `20261219190100_analytics_events.sql` | Tables for usage data | No |
| `20261219190000_profile_items.sql` | One record per thing | No, only the sync release |

Exact commands, checks, backup and undo for each: [deploy-and-rollback.md](../architecture/deploy-and-rollback.md). The backup command there hasn't been tried.

## 20. Going live, and going back

**This branch needs no database change.** Pushing it to `main` publishes it in about 90 seconds. To go back: `npx wrangler@4 rollback 6830c9c8-4ae2-4697-890d-f8d96ccffeb0` (what's live now). Nothing is lost by going back, but the old version won't show signed-in people the photos and finds from their walks until we go forward again: the new one keeps them per account, under names the old one doesn't read. A walk ended early would show as "0 mi route". So prefer a quick fix over going back.

The sync release is different: once people have saved on it, go back within hours or not at all.

## 21. For the founder to decide

The items, in order, are in [PROGRESS.md](../../PROGRESS.md) under "Waiting for the founder". The first three: put this branch live; the paid database plan; the sync release.

## 22. On a real phone

16 steps, about 90 minutes, with what should happen, what counts as a failure and what to keep: [beta.md](../operations/beta.md).

## 23. Ready for a closed beta?

**Not yet.** The automated part is there. Missing, all of them outside the code: the 16 steps on a real iPhone, a backup with one tried restore, an approved agreement and a contact address, Google's budget alert, a second moderator, and either the sync release or telling testers to use one phone each.

## 24. What next

1. Put this branch live, and the founder walks the 16 steps the same day.
2. The paid plan, then the sync release with the two-device check.
3. Then join `feat/recommend`.

Not another round of hardening first: the next faults worth finding are outdoors.
