# How two devices agree

## Today: the whole profile (row mode, live)

`localStorage["routable-profile"]` and the account's one `profile_state` row are merged whole by `mergeProfiles` (`lib/profile-sync.mjs`): when the app opens, when it comes back to the front, when the signal returns, and before each save. Walks are joined by id. What you delete or take back travels as a list (`removed`). "Delete my walk history" travels as a time (`resetAt`).

**Two tabs of one browser** share that one text. A tab takes in what another saved (`savedElsewhere` in `lib/profile-store.mjs`, joined by `mergeTabs`) when you come back to it, before you can tap anything, and again before each save of its own, in case it missed that. Never the moment another tab saves: two tabs that answer each other's saves can go on without end (tried: from 500 deletions on, they do). A tab that did miss it loses no finished walk or planned day and brings nothing deleted back. It can put back a guest's old name or win a whole list, and whatever else it's given right after the history was deleted in the other (a heart, a walk of your own, a list) goes with the history. Tabs with different owners don't join: an account's whose session has ended and a guest's write over each other. So does a page still open on a version from before this, until it's reloaded.

**What can be given again** (a heart, a day, a friend's walk or a suggestion you kept, "Not for me") also carries when it was last given or taken back (`turnedAt`), and whichever came last wins. What you made yourself (a walk, an event, a list) can't be given again: deleted, it's gone for good. A page still open on a version from before the times doesn't set them. Until it's reloaded, each time it syncs it can take out something you gave again, and something you took back can return.

**That a planned day is done isn't saved.** The app works it out from the finished walks (`stillPlanned` in `lib/walk-days.mjs`) and hands every screen only the days still ahead (`app/use-saved.js`), so it doesn't matter which phone heard of the day or the walk first. It does go by the phones' clocks: if one is off by more than the time between a walk and picking its day, today can show too long, or not show again, until midnight. What's kept still has the day, and so has "Download my walks".

Good enough for one person with one phone. Its limits are why it's being replaced: the newest device clock wins, two edits to one list keep one of them, and two saves at the same moment can drop one.

## Prepared: one record per thing (item mode)

Behind `NEXT_PUBLIC_ITEM_SYNC=on` and migration `20261219190000_profile_items`. The main browser tests run on it too: `E2E_ITEM_SYNC=on npx playwright test --project=app` (the helpers in `e2e/test.mjs` and `e2e/fake-supabase.mjs` read what's kept on either build). Full design: `docs/designs/2026-12-19-p0-sync-foundation.md`.

```
you change something ─► lib/items.mjs      which records changed
                     ─► lib/item-store.mjs written to this browser, marked "to send"
                     ─► lib/sync.mjs       pull what's new ─► send ours ─► settle each answer
                                           put_profile_items (database, checks the version)
```

- **The server numbers every change** from one sequence. Device clocks decide nothing.
- **A write says which version it was based on.** If someone else got there first, the server sends its row back, the device merges once (`merge3`) and tries again. List members are merged one by one, so both additions stay.
- **Pull is "everything after number N"**, 500 at a time. **Send is** up to 100 records or 512 KB, in the order they were changed.
- **A delete is a state of the record**, not a missing row, so an old phone can't bring it back.
- **A mark about the records lives beside the records.** How far this browser has read, and that the old profile was read, are only written if the copy they describe is still there. If it's wiped meanwhile (signed out in another tab, storage cleared by the browser), the next sign-in starts from the beginning instead of hiding walks.
- **Trying again:** after 1, 4, 10, 30, then every 60 seconds, with the signal, and when the app comes to the front. A record the server refuses for good is set aside and named, and never blocks the rest.
- **Limits per account:** 5,000 things, 10 MB. A person walking daily for ten years stays under both.

**What people see** (`DESIGN.md` has the words): nothing while it works. "Still saving to your account" after 3 seconds, a line when offline, and one when the account can't be reached: after three failures, or after one failed read, because supabase-js has asked four times by then (about 7 seconds; about 11 from the finish when a try was already under way). A save is a write, which it asks once, so a busy answer to a save counts as one of the three. Someone who went on without their account while it was slow, and is then refused, is told to sign in again; what they did stays in that account's copy here. Also said: which walks haven't reached the account if they try to sign out. No percentages, no sync screen.

**First open after the switch:** the account's old profile and this browser's are turned into records once (`lib/legacy-import.mjs`), then the browser's old copy goes. The old account row stays readable for 90 days as a backup.

**Switched off again:** each browser turns its records back into the old profile (`backToProfile` in `lib/saved.mjs`), each thing as of that browser's last whole sync, or as of now if it was never sent (what was brought over but never synced has no time: the old copy it came from is still there). The account's old row knows nothing of the time in between, so what one browser deleted or took back shows again on the others until that browser has opened too.

## Why not something else

| Rejected | Because |
|---|---|
| A version number on the whole profile | Two phones offline for a day would still clash on everything |
| Merging in the database | The merge rules would exist twice, in two languages |
| A log of events | Much more to build and to delete from, for one person's walks |
| Live updates (websockets) | A second phone is opened, not watched. Pull on return is enough. Shared walks do use them |

## Tested by

`supabase/tests/interleave` runs four clash cases in 90 orders each; `supabase/pg17` runs two real connections on Postgres 17; `supabase/tests/saved` runs several devices against the real functions; `e2e/sync.items` runs the app. **Not yet done:** two real devices on the real service.
