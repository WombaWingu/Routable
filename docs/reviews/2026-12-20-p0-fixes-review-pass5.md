<!-- Filed verbatim by the lead on 2026-12-20, from the critical reviewer's report (read-only agent, archive of 113168a). Its probes and screenshots are in the session scratch folder review-p0-pass5/. -->

# Fix pass 5 review: `fix/p0-integrity` f66ac51..113168a (18 commits)

**Merge 113168a into `feat/phase1-engagement`: yes. Go live: not yet. Fix B1, B2 and B3 first.**
- **The merge is clean.** The merged code passes 307/307 unit tests and 7/7 hooks.
- **B1 is a one-line fix and is already live in a worse form.** B2 and B3 are new in this pass, and both show people something false.

Evidence labels: [probe] my Playwright probes, with mock Google and a fake Supabase; [e2e]; [unit]; [static] reading code or data. I didn't touch production.

## Before it goes live
**B1. High, defect. Deleting a new or suggested walk removes a different walk's record, sometimes with its photos.** [probe]
- **Worst case:** in Profile, open a logged walk with photos, tap Modify, then Save walk. The copy says "You walked this Dec 10 · 1.5 mi", though nobody has walked it. Its only delete, "Remove from your history", deletes the original's photos and account row. The confirm doesn't mention photos, and the copy stays (X1-copy-confirm.png).
- **Two more ways in:** a catalogue walk edited the same way loses its Dec 12 record (N1-*.png). Or go from a past walk to All walks, then Pick a place: the suggestion carries the old walk's line and its Remove button (N2-suggestion.png).
- **Cause:** saving a walk (app/page.jsx:1941) or opening a suggestion (:637) leaves the last past walk selected.
- **Not new:** f66ac51 does it too, and I missed it in pass 4. On the live commit (7aa9275) the copy asks "Delete this walk?" and then deletes the original's record and photos. Only the "You walked this" line is new.
- **Fix, tried in my scratch copy:** clear `selectedCompletionId` and `returnTo` in `changeRoute` (:1278). All three cases come out right and 82/82 related specs pass. Add a test for each case.

**B2. Medium, defect, new. "This walk is no longer in Routable" is often false.** [probe]
- **It shows when** the walk list is still loading (and stays after it loads), when the list failed to load, for a friend's walk that's still shared, and for a link walk whose link still works (O1, O2). "Walk it again" is missing in each case.
- **Cause:** `openWalk` treats "not loaded here" as gone (:1409).
- **Fix:** say it only once the walks have loaded, and only for saved or catalogue walks. Switch to the walk's own page when it arrives. Otherwise say "Only your record of this walk is here."

**B3. Medium, defect, new. On that same view, the map shows other walks' routes as if they were yours.** [probe, static]
- It zooms to where you walked, labelled "Walking route", but draws nearby catalogue walks and not your path (W4-map.png; :421-425). Draw the record's own path and nothing else.

## Later
- **Medium, defect: the date is hidden when a past catalogue walk opens on a phone.** It sits under the bottom bar at all four phone sizes I tried. Dec 12 and Dec 5 open to pixel-identical screens (AA3-*.png). Put it above the title, as logged walks do.
- **Medium, defect, also live: Remove can end a share without saying so.** Profile says "Shared with friends"; the confirm says only "This can't be undone" (U1-*.png). The account row goes, and the database deletes the share with it (migration 20261203000000:44) [static]. On walks with no shared route the share stays, also unsaid.
- **Low, new:** a double tap on Remove opens the past walk that lands under your finger, so it looks as if nothing was removed.
- **Low:** a late link still takes over while you're using Filters or Open now. If the account can't be reached, the list says after about 10 s that the link "doesn't match any walk", which it can't know. That line then stays at the top, even after you open a walk or search.
- **Low, older:** focus drops to the page body after Cancel in the confirm, and after a failed delete.
- **Low:** after a Remove, photos taken on the way stay in Your Boston and the account's walk log keeps the finish. Nothing says so.
- **Low, older:** Your Boston's area chips point to a panel that isn't there until opened (axe). **Taste:** in Profile the green line touches "Log a past walk" (0 px).
- **Tests:** the new L3 test only passes at noon. saved-walk.spec:12 and :120 each failed once under load, then passed every time alone.

## 1. Each item
| Item | Result | Evidence |
|---|---|---|
| M1 | Met | Of seven times tried, the tree is called closed only at 23:45, which is right [probe, unit] |
| M2 | Partly | It opens, can be removed and makes no Google calls [probe]. See B2, B3 |
| M3 | Met | Nothing runs off the screen at 320 px with 200% text, light and dark [probe, e2e] |
| L1 | Met | It says it's waiting, and gives way to another walk, Profile or a search [e2e] |
| L2 | Not done | See section 2 |
| L3 | Met | 15:40 "will be closed by the time you get there"; 16:05 "is closed right now" [probe] |
| L4, and R14's date | Partly | The confirm names the day; on phones the page hides it at first |
| L6 | Met | Its tests pass with the clock at 07:00 and 22:00 [e2e] |
| O1, O2, O3 | Met | Quiet last button; DESIGN.md updated; the heading gets focus from Profile and the Feed [probe, e2e] |
| R14: confirm names what goes | Partly | It names the day, a logged walk's photos and shares, and walks that stay. Not other walks' shares, or B1 |
| R14: message, and landing back | Met | Back to Profile or the list, with a readable line at 390 px and 320 px/200%, light and dark [probe] |
| R14: popularity, storage words | Met | No claims left in app/ [static, unit]. Nit: "every phone" in Profile, "all your devices" on the finish card |

## 2. L2: the reason is right, but only for Freedom Trail Lite
- I ran the app's matcher on the 48 seeded routes. If only the app or only the database is repointed, there's no match; with both, it matches. With no match, finishes are never sent (:1514). So the one-row production change has to go out with the deploy, with the user's yes.
- The Holiday Tree's walk isn't in the seed, and Op 41 says production has no route for it. It can be repointed now.

## 3. Opening a walk from the list by keyboard: focus is lost
- **It goes to the page body** for a list card, saved walk, Right now card, suggestion and search result [probe, Chromium]. The next Tab reaches "All walks", so the order still works, but focus never moves to the walk that opened. "All walks" loses focus too.
- **Cause:** `openWalk` only moves focus when it's opened from Profile or the Feed (:1412). An older defect (M8); use the same heading focus here. Later.

## Checks, scores and what's left
- **Checks:** e2e 188/189, and the one failure passes alone. At 07:00 it's 185/189 and at 22:00 183/189: one failure is the :120 flake, the rest are tests that assume noon. The build passes with mock settings. Axe on eight states, light and dark, at two sizes found only the chips above and the accepted O4. No new migrations, dependencies or Google calls.
- **Scores (0-4):** reliability 2 (B1). Accessibility 3 (focus from the list). Visual 3 (B3, the hidden date). Relevance 3, up from 2 (the hours shown are now right). Clarity and agency 2 (B1, B2, unsaid shares). Privacy and cost 3 (say what stays); performance not tested.
- **For the user to decide:** (1) Should Remove also delete that walk's photos and log entry, or say they stay? I'd delete them. (2) Approve L2's one-row change with the next deploy?
- **Not tested:** live Google, real Supabase, iPhone Safari, real touch, screen readers, two devices, lobbies.
- **Files:** probes are in /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass5/src/probes/, with logs/ and shots/ in /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass5/. My servers are stopped and the worktree is clean at 113168a.
