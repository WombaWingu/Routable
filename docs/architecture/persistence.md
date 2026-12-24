# What we keep, and the rules for it

**The rule behind the rest:** a walk, a photo or a note someone made is never lost without them being told first, and nothing they deleted comes back.

## Everything we keep about a person

"Browser" is `localStorage` in that browser. "Account" is Supabase. "Last word" is who wins when two copies differ.

| What | Kept in | Last word | Deleted by | Without a signal | On another device |
|---|---|---|---|---|---|
| Finished and ended-early walks | Browser, then account | Newest edit per walk; a delete beats an edit | Its page; Delete my walk history | Kept, sent later | Yes, signed in |
| The walk you're on | Browser only (`routable.walkSession.v1.<owner>`) | This browser | Finishing, or 12 h: then it's kept as ended early | Works | No, on purpose |
| Hearts, planned days, lists, hidden picks, forgotten tastes, ranking. A suggested walk is in no list, so your heart or its day keeps the walk too, among your own (`lib/keep-suggestion.mjs`). Walking it takes nothing away: it stays yours until you take back your heart, or its day before you've walked it, or delete it | Browser, then account | Row mode: newest per kind. Item mode: per item, and list members one by one | Where they're shown | Kept, sent later | Yes, signed in |
| What you like (`profile.preferences`: likes, walking, pace, when set) | Browser, then account, as the item `setting:preferences` | Newest `at`. When a guest's walks join an account, the account's own answer stays | What you like › Clear all. **Not** by Delete my walk history: it's a setting, and Settings says it stays | Works | Yes, signed in |
| Today's time, cost and mood on the suggestions | Nowhere: this page, until it's closed | – | Reloading | Works | No, on purpose: a one-off choice never becomes a preference |
| Your own and logged walks | Browser and account (`activities`, `activity_stops`) | The account | Delete this walk | Making one works; logging one needs a signal | Yes, signed in |
| Photos on a logged walk | Account (`activity-photos`, private) | The account | With the walk | No | Yes, signed in |
| Photos and color finds on the way | **Browser only** today. Prepared, switched off: the account too, once the person says yes ([photos.md](photos.md)) | This browser. Kept: a delete anywhere wins | The photo itself; its walk (on the phone that took it, or everywhere once kept); Delete my walk history | Works; kept ones are sent later | **No** today. Kept: yes, signed in |
| Your Boston, replay | Nowhere: worked out from the walks each time | – | – | Works from what's here | Same walks, same picture (bar the photos) |
| Name, username, picture | Account (`profiles`, `profile-avatars`) | The account | Delete account | Reading only | Yes |
| Friends, blocks | Account | The database | Remove, unblock | No | Yes |
| Shared walks, who sees them, comments | Account | The database | Stop sharing, remove | No; words you wrote wait in the browser | Yes |
| A walk planned with friends, its conversation | Account (`lobbies`, versioned) | The database; a stale edit is refused and merged | Its owner | No; a change and half a message wait in the browser | Yes |
| What this phone remembers of the map in Me: neighborhoods it still has to set down (their names, and the finish that got there first), and where each picture last stood | Browser only (`routable.yourMap.v1`, per account) | This browser | Delete my walk history; signing out. The first part also by opening Me | Works | No, on purpose: the moment plays on the phone you walked with |
| Theme, motion, buzz, recent searches, who you walk with | Browser only | This browser | Clearing site data | Works | No |

A guest has the browser half. Starting, saving and logging also write under a random guest id in the account tables, with no name or email.

## Rules that are tested

| # | Rule | Test |
|---|---|---|
| 1 | A finished walk is in the browser before any network call, and one time through a walk is one record | `e2e/save-delete`, `e2e/durability`, `lib/walk-record` |
| 2 | Ending early keeps the stops reached; an unfinished walk is never called failed | `e2e/durability`, `lib/walk-record` |
| 3 | A delete that didn't reach the server isn't shown as done, for an account or for a guest's rows there: tapped before what talks to the server has loaded, it waits for it. If that can't be reached, or the session ran out (after an hour) and can't be renewed without a connection, nothing goes: "no session" is only an answer when the server gave it. And a deleted walk never comes back from another device | `e2e/save-delete`, `lib/profile-sync`, `supabase/tests/interleave` (90 orders of events per case) |
| 4 | Two devices changing different things keep both changes | `supabase/tests/saved`, `interleave`, `supabase/pg17` (two real connections) |
| 5 | Retrying a save never makes a second copy | `supabase/tests/profile-items`, `e2e/save-delete` |
| 6 | Nothing of one account shows to, is sent by, or is deleted by another account or guest in the same browser. Its copy is set aside before the next person's planner shows anything | `e2e/durability` ("still kept here"), `e2e/accounts`, `e2e/sync.items`, `lib/own-storage`, `supabase/tests/access-matrix` |
| 7 | A guest's walks stay put if the hand-over to an account fails. Item mode asks first, unless the account is empty: then they're added and it says so. Row mode adds them without asking | `lib/guest-claim`, `e2e/sync.items` |
| 8 | Delete my walk history removes the server's rows, uploaded files and shares, and a phone that was offline applies it when it's back | `supabase/tests/hardening`, `profile-items`, `e2e/sync.items` |
| 9 | "Saved" is said only for what's saved where it says | `e2e/save-delete`, `e2e/saved-walk`, `lib/save-outing` |
| 10 | A full or blocked browser never stops a walk; what's only in memory is said | `lib/roomy-storage`, `e2e/durability` |
| 11 | With the app open in two tabs, what one saves doesn't wipe what the other kept, a finished walk above all, and what's deleted in one stays deleted in both. Signing out in one names what the other kept, also when that came after it asked. What this can't reach: [sync.md](sync.md) | `e2e/durability` ("second tab", "another tab", "back on a"), `lib/profile-store`, `lib/profile-sync` ("two tabs") |

## Why it's this way

- **Browser first.** A walk happens outdoors on a weak signal. The network is for a second copy, never for permission.
- **Photos on the way stay in the browser until their owner says otherwise.** Clearing the browser loses them, so the app offers the account after the first walk with photos, and never sends one before the yes. The exact spot is never sent. See [photos.md](photos.md).
- **No GPS track.** We keep the route planned and the stops reached, never where you were. See [journey-data.md](journey-data.md).
- **A walk in progress isn't sent to the account.** It would put a live "where are they now" on a server for little gain. It's kept at 12 h or at the next start instead.

## Known gaps

1. **A guest who logged walks with photos and then makes an account can't open those photos** (live now). The files belong to the guest id. Item mode's claim fixes it; nothing smaller does.
2. **Safari may clear a site's storage after 7 days without a visit.** Guests in Safari are told. An account is the fix.
3. **Two tabs walking at once** share one walk in progress: the last one to move wins. Rare, and both walks' finishes are kept.
4. **Log a past walk** needs a signal, and its half-filled form goes with the tab.
5. **On a weak signal, before the session answers,** the guest view shows the walks of the account whose session this browser holds. They're that person's own. If the session turns out to be gone, they're set aside the next time the app opens, not on the spot.
6. **Settings says "your walks are on every phone you sign in on"** without saying that photos from the way aren't. With photo keeping on, the Walk photos row says where they are.
7. **Signing out drops an edit left open and a comment half typed**, without a question. A comment or a change that was sent and never arrived is named.
8. **Row mode keeps the last 500 deletions.** Past that, a phone that's been away since could bring one back.
9. **Free Supabase projects have no backups we can restore, and no plan's backups include photo files.** How to make one that has been restored: [deploy-and-rollback.md](deploy-and-rollback.md).
