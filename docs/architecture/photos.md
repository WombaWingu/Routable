# Photos and memories

**The rule:** a photo stays in the browser that took it until its owner says otherwise. Said once, it's in their account, for them alone. Sharing one is always a separate choice.

Built on `feat/convergence`, **switched off**: `NEXT_PUBLIC_KEEP_PHOTOS=on` with item sync on, and migration `20261222130000_journey_photos` (not applied). Live today, photos taken on the way are only in the browser.

## Where each picture is

| Picture | Kept in | If the browser is cleared | Seen by |
|---|---|---|---|
| Taken on the way, photo dares | The browser (`routable.walkPhotos.v1`, 480 px, about 100 fit). Kept: also the account, 1,080 px | **Lost**, unless kept | You |
| Color finds | The browser (`routable.finds.v1`). Kept: also the account | **Lost**, unless kept | You |
| On a logged past walk | The account (`activity-photos`, private) | Safe | You |
| On a shared walk | The account (`share-photos`), a copy made for the share | Safe | Whoever you chose |
| In a friend's cameo or a postcard | Nowhere: drawn from the photo each time | Goes with the photo | You, until you send the picture |
| Replay, Your Boston, finish card | Nowhere: worked out from walks and photos | Same picture from what's left | You |
| Profile picture | The account (`profile-avatars`) | Safe | Accounts |
| The photo at full size | This page's memory only | Lost on reload, on purpose | You |

What someone took before keeping them goes too, if this browser still has it: at 480 px, because the full photo is gone by then.

## How keeping works

```
finish a walk ─► "Keep your walk photos in your account?"  Keep them / Not now
              ─► lib/kept-photos.mjs   what's here and not there, worked out afresh
              ─► redrawn (1,080 px, 600 KB at most, nothing hidden in the file)
              ─► activity-photos/<you>/<walk>/<moment>.jpg   then its record, memory:<walk>-<moment>
```

- **Asked once per account,** after the first walk with photos, never before. Settings › Walk photos changes it. A guest isn't asked: there's no account to keep them in.
- **No list of uploads to lose.** The queue is the difference between this browser and the account. A reload, a dead battery or a week offline changes nothing.
- **Sending twice is sending once.** The file's name is the walk and the moment.
- **The file goes first, then the record.** A record never points at nothing. A file whose photo was deleted meanwhile is removed.
- **What the record holds:** the walk, the time, the two stops it was taken between, the dare. **Never the exact spot:** that stays in the browser that took it, so another phone places the photo by its stops.
- **Only finished walks.** Nothing is sent while you're out.
- **Another phone shows them, and keeps no copy.** Links last an hour. They're left out of the postcard picture there.
- **A photo belongs to one time through a walk.** The same walk done twice, or resumed, never swaps photos.

## Deleting

| You delete | What goes |
|---|---|
| One photo | That photo: account, file, every phone |
| A walk you took | Its photos, here, and everywhere while photos are kept. The question says so. Another time through the same walk keeps its own. A find stays: it belongs to the city, not to one walk |
| A walk you saved | Nothing: the times you walked it stay, and so do their photos. The question says so |
| A walk, on another device, while photos aren't kept | Its record. The photos stay in the browser that took them: the other device can't know about them, so it can't ask |
| Your walk history | All of them |
| Your account | All of them. The account isn't closed until its folder is empty |
| Turn keeping off | The account's copies. Each browser keeps the ones taken on it. Photos that exist only in the account are offered to save first |

The database does the deleting (`private.forget_memories`): SQL can't remove files, so it queues them and the owner's next open device removes them.

## Can they be recovered?

**No backup covers the files.** [Supabase's backups](https://supabase.com/docs/guides/platform/backups) hold the records and not the pictures, on every plan. If the storage were lost, what's left is each browser's 480 px copy. A second copy of the bucket is the only real answer: not built, and worth deciding before a public launch.

## What it costs

Prices read on 22 December 2026 ([usage](https://supabase.com/docs/guides/platform/billing-on-supabase), [storage](https://supabase.com/docs/guides/storage/pricing)). Free: 1 GB kept, 5 GB sent a month. Pro ($25 a month): 100 GB and 250 GB, then $0.0213 and $0.09 a GB.

**Assumed, not observed:** everyone keeps photos; 4 walks a month, 5 photos each; half have a second device and open Me there 8 times a month, 9 photos a time. **Enforced:** 600 KB a photo at most. **Measured:** 35 and 119 KB on the only two 12-megapixel pictures at hand, both smoother than a street. The table uses 300 KB; the ceiling doubles it.

| People active each month | New a month | After a year | Sent a month | Storage bill, on top of Pro |
|---|---|---|---|---|
| 100 | 0.6 GB | 7 GB | 1 GB | $0 |
| 1,000 | 6 GB | 69 GB | 10 GB | $0 |
| 10,000 | 57 GB | 690 GB | 103 GB | about $13 a month, $27 at the ceiling |

- **The free plan's 1 GB** is about 175 person-months. Ten testers fit for over a year; a hundred people for under two months.
- The money is small. The limit that matters is the free plan's: past it, Supabase can restrict the whole project.
- Google is never asked for anything here.

## Known limits

- **One account can fill the free plan.** The database stops a person at 3,000 files, but a file may be 10 MB (the bucket's own limit, for logged walks).
- **A photo is loaded whole for a small tile.** Fine for six; a smaller copy is worth making if Me gets slow.
- **A browser with no room** can't hold a new photo, so it can't keep it either. It says so when it happens.
- **Not tried:** Supabase's real storage, a real phone's camera, two real devices.

## Tested by

`lib/kept-photos.test.mjs`; `supabase/tests/journey-photos.test.mjs` (several devices against the real database rules: lost answers, deletes that cross, sign-out midway); `e2e/photos.items.spec.mjs` (asked, offline, reloaded, second device, deleted, turned off).
