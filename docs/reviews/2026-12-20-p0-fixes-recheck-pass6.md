<!-- Filed verbatim by the lead. Critical reviewer (Opus 5.5, max), 20 December 2026, on fix/p0-integrity 113168a..561bc97. -->

# Fix pass 6 re-check: `fix/p0-integrity` 113168a..561bc97 (8 commits)

**Yes, `561bc97` can go live.** B1, B2 and B3 are fixed, and nothing has to be fixed first.
I found two other ways to delete the wrong walk. Both already happen on the live commit (7aa9275), and both need unusual steps. Waiting for them would keep B1 live, and B1 is much easier to hit. Each has a small fix.

Evidence: [probe] my Playwright probes with mock Google and a fake Supabase; [e2e]; [unit]; [static] reading code. I didn't touch production.

## Before it goes live
Nothing.

## Fix next: a delete can still take the wrong walk
**1. High, defect, older. If you walk a logged walk again, deleting either record deletes both, and the photos.** [probe]
- **Repro:** open a logged walk with photos, tap "How a walk works", then "Start walk", and finish it. Profile now lists it twice. Delete the new one, there or on its finish page. Both records, the account row and the photo files go. The confirm says only "Delete this walk? Its photos and anything you shared from it go too."
- **Cause:** the new record copies the old one's account row and photos (lib/profile-store.mjs:71-72), and the delete takes every record of that walk (app/page.jsx:1473).
- **Fix:** hide that help link on logged walks (app/plan-detail.jsx:489). It's the only way I found to start one.

**2. Medium, defect, older. A failed delete can move to another walk.** [probe]
- **Repro, on a phone with a bad connection:** delete a logged walk. While it says "Deleting…", tap Profile and open another logged walk. Its confirm is already open. When the first delete fails, this page says "Couldn't delete this walk. Try again." Tap Delete: the second walk and its photos go, and the first stays (H5-phone.png). On desktop it also happens with ordinary past walks.
- **Cause:** the confirm keeps its state when the walk behind it changes.
- **Fix:** give `DeleteActivity` a `key` per record (app/plan-detail.jsx:184, 501, 507). After that, a delete that fails once you've left the page says nothing, so show the failure somewhere.
- **New in this pass, low, same cause and fix:** the confirm can keep the last walk's sentence, so on a shared walk it can miss "Friends won't see it any more".

With both fixes in a scratch copy, neither repro works any more, and 134/134 related e2e tests pass.

## Can wait
- **Low, part of B2:** un-save a friend's walk you've walked, and your record says it's "no longer in Routable" while the Feed still offers "Walk this" (M1-friends-walk-gone.png). `walkIsGone` should treat `saved:` as unknown (lib/routes.mjs:127).
- **Low, new:** if the walks finish loading while a Remove is on its way, and the Remove then fails, nothing says so.
- **Low, older:** cancel an edit, then tap Undo. The edits come back, but Save stays off ("No changes yet") until you change something else (app/page.jsx:1603).
- **Low, older:** the browser's Back from directions goes to the list, not to the walk. It's the same on every walk.
- **Known (register D1), still true:** as a guest, a delete in one tab also drops a walk finished in another.

## What I checked
| Item | Result |
|---|---|
| B1 | Fixed. The original's record, account row and photo files stay after Modify and Save, a suggestion, Walk it again, a link, the Feed, a lobby, a reload, Back, a slow save or delete, and a second tab with an account [probe, e2e] |
| B2 | Fixed. The line is true while walks load, when they fail, when they arrive late, and for link, suggested and out-of-season walks. The one exception is above [probe, e2e] |
| B3 | Fixed. The map draws your own path and nothing else [probe, e2e] |
| Confirm | Its words match the code and the migration: a share goes with its account row (20261203000000:44) [probe, static] |
| Date, Get directions, L3 | The date shows at six phone sizes, light and dark, at 100% and 200% text. Directions open with location on or off, and their Back button returns to the same past walk. L3 passes at noon, 07:00 and 22:00 [probe, e2e] |

- **Tests:** 311/311 unit, 7/7 hooks, 214/214 e2e, and the build passes with mock settings. With B1, B2 and B3 undone in a scratch copy, 10 of the new tests fail, as they should. No new migrations or dependencies, and the Google call budget tests pass.
- **Branch:** it's now at e060beb. Only e2e/saved-walk.spec.mjs changed since 561bc97, so this verdict still holds.
- **Scores (0-4):** reliability 3, up from 2 (items 1 and 2 keep it from 4). Accessibility 3 (axe is clean on the confirm; focus from the list is still open). Visual 3. Relevance 3, not re-tested. Clarity and agency 3, up from 2. Privacy and cost 3; performance not tested.
- **Not tested:** live Google, real Supabase (I read the cascade but didn't run it), iPhone Safari, real touch, screen readers, two devices.
- **Files:** probes, logs and screenshots are in /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass6/ (src/probes/, logs/, shots/). My servers are stopped, and I wrote nothing in any worktree.
