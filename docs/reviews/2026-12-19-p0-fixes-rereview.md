<!-- Independent re-review by routable-critical-reviewer, committed verbatim by the lead on 2026-12-19. Its scripts, logs and screenshots are in the session scratch folder review-p0-pass2/ (not kept in the repo). -->

# Critical re-review: fix/p0-integrity, fix pass 2 (0df2207..a52efc4, 13 commits)

Reviewer: routable-critical-reviewer (read-only). Worktree: /Users/poklacki/bostonhacks/Routable-p0-fixes at a52efc4. Earlier review: /Users/poklacki/bostonhacks/Routable/docs/reviews/2026-12-19-p0-fixes-review.md.

Evidence labels:
- [unit], [e2e-mock], [fake-backend], [harness], [static] as before.
- [prod-build] means my own `next build` static export of a52efc4, served locally.

## Bottom line

- **Merge: yes, after one small fix (N1).**
  - 13 of the 16 claims are met; the other 3 are partly met.
  - Nothing I ran loses data.
  - With a fixed clock, all 64 tracked e2e tests pass.
- **N1 is a regression on the happy path.** An account's first finished walk briefly says "Couldn't reach your account. Try again" while the save is succeeding. At 0df2207 that walk showed "Saving…" and then "Saved" [static]. The fix is a few lines.
- **Met:** M1, M2, M3, M4, M5, L1, L4, L5, F6, the events copy (R1.9), P1, P2 and P3.
- **Partly met:**
  - H2: walks restore, but a resumed walk records straight-line stats (N2), and its heart can save nothing (N3).
  - F3: no longer stuck, but see N1 and N9.
  - F9: fixed at 100% text, still cut at 150% and 200% (N4).
- **Outside the range (pre-existing):** a saved walk has no Start walk button (X1). This branch didn't cause it, but it stops people walking a walk they saved.

## 1. Verdict per claimed fix

**M1. Delete by title hit another walk's server row: met.**
- [fake-backend] p2-fallback rerun: two walks are titled "My walk". Deleting the device-only one sends no DELETE, and the account's walk stays.
- p2-delete rerun:
  - Deleting the saved walk sends `?status=eq.planned&id=eq.activities-8`.
  - Deleting a logged walk sends `?id=eq.activities-12`.
  - Nothing else is deleted.
- [unit] /Users/poklacki/bostonhacks/Routable-p0-fixes/lib/save-outing.test.mjs adds 3 cases.
- Residual, documented in /Users/poklacki/bostonhacks/Routable-p0-fixes/lib/save-outing.mjs: walks saved before ids were kept, whose stops are all Google places, still fall back to the title.

**M2. The save cache attached later walks to an earlier row: met.**
- [fake-backend] p2-dup: the second save makes its own row, and delete targets `id=eq.activities-15` only.
- p2-stale: save, delete, then save again makes a new row, and `outingId` points at it.
- p2-delete step 5: saving again creates activities-22, and `outingId` is activities-22.

**M3. A photo failed after the walk row was written: met for this path.**
- [fake-backend, real UI] p3-photos D: a photo whose thumbnail draws but whose redraw fails (createImageBitmap forced to throw) gives "Photo 2 couldn't be opened…". The save sends zero requests.
- [unit] /Users/poklacki/bostonhacks/Routable-p0-fixes/lib/log-excursion-save.test.mjs.
- Not tested: a non-photo upload failure followed by a failed rollback (pre-existing path).

**M4. Resume was pushed off-screen at 320/200%: met.**
- [e2e-mock] text200 rerun at 320×568 with 200% text: Resume sits at {x 18, y 440, w 284, h 52}. It is inside the viewport, above Start over, at full width.
- At 390/200% it sits on the right, inside the viewport (see O1).
- Screenshots:
  - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/small-200pct-resume.png
  - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/phone-200pct-resume.png

**M5 and L4. HEIC files and the positional message: met in Chromium.**
- What these covered: HEIC accepted at pick, the positional "Photo 2" message, typeless HEIC, and HEIC in the avatar's `accept`.
- [fake-backend, real UI] p3-photos:
  - A. A JPEG and a HEIC are picked. The HEIC is refused at once with "IMG_7.HEIC wasn't added: this browser can't open HEIC photos. Add a JPEG copy instead; most photo apps can export one."
    - Thumbnails are named "Photo 1 of 1" and "Remove photo 1".
    - Save uploads one file: `activity-photos/guest-1/activities-2/<uuid>.jpg`, image/jpeg, filename "blob", no EXIF, no sentinels (12,586 bytes).
    - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/phone-A-heic-refused-at-pick.png
  - B. A typeless `IMG_8.heic` is refused as HEIC.
  - C. Two HEICs give the plural message, and the next good pick clears it.
- The refusal depends on what the browser can do: it comes from the thumbnail's `onError`, and the HEIC wording comes from `isHeic` [static]. A browser that can show HEIC keeps the photo.
- Avatar:
  - A HEIC is refused at pick and the picker falls back to Sailboat (aria-pressed). `accept` no longer lists HEIC.
  - p2-avatar rerun: a JPEG avatar uploads with no EXIF; a HEIC uploads nothing.

**H2. Suggested and share-link walks were lost on reload: partly met.**
- What works [fake-backend]:
  - Share walk (p3-share): walk to step 1, reopen, and Resume shows on "Harbor afternoon".
    - Resume restores step 1, and the finish records the walk.
    - The session is cleared after the finish.
    - The session was 897 bytes, with keys id, title, area, category, symbol, description and stops; the sender is not stored.
  - Suggested walk (p3-suggested): Resume shows after a reload, and the finish records.
  - Screenshots:
    - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/H2-share-reopened.png
    - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/phone-H2-suggested-reloaded.png
- What's wrong: N2 (stats) and N3 (heart). The new suggested-walk e2e depends on the time of day (N6).

**L1. A friend's link at load lost to the walk in progress: met.**
- [fake-backend] p3-share race, 11 of 11 runs (link delays 0 ms ×8, 1.5 s ×2, 3 s ×1): the friend's "Harbor afternoon" opens every time, never the walk in progress.
- The walk in progress stays kept, with Resume on its page.
- At 0df2207, 3 of 10 runs ignored the link.
- One regression nearby: N5.

**L5. Copy: met.**
- [unit] /Users/poklacki/bostonhacks/Routable-p0-fixes/lib/design-rules.test.mjs checks three things:
  - lib error messages contain no "outing";
  - the Log page says "photos";
  - End's confirm says "End walk".
- [static] /Users/poklacki/bostonhacks/Routable-p0-fixes/lib/save-outing.mjs and /Users/poklacki/bostonhacks/Routable-p0-fixes/lib/activity-stops.mjs now say "walk".

**F3. "Saving to your account…" never resolved: partly met.**
- [fake-backend] p3-f3 and p3-f3-shot:
  - Returning account, reachable: "Saving…" turns into "Saved to your Boston" at about 1.6 s (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/F3-happy-returning.png).
  - Account unreachable from load, then offline: "Couldn't reach…", then the offline line from about 2.9 s.
  - Offline with requests failing: the offline line shows. Back online, "Saving…" turns into "Saved to your Boston".
  - "Saving…" never lasted more than 3 s in any run (AC-21).
- What's wrong: N1 (a false failure on an account's first walk) and N9 (failure shown while the request is still in flight; the copy drops "yet").

**F6. The dark danger fill was 2.0:1: met.**
- [e2e-mock] p3-a11y, Delete walk button:
  - light: white on rgb(180,35,24), 6.6:1;
  - dark: rgb(16,24,32) on rgb(255,154,145), 8.8:1.
- axe (wcag2a, wcag2aa, wcag21a, wcag21aa) is clean in light and dark on the delete confirm, the Log HEIC refusal and the avatar refusal.
- [unit] the design-rules test computes this contrast from the tokens.
- Screenshot: /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/dark-delete-confirm.png
- Profile's "Delete my walk history" uses the same rule; I didn't render it separately.

**F9. The toast cut a stop name off: partly met.**
- [prod-build] p3-toast and p3-toast-el: at 100% text, 390 and 320 wide, light and dark, "Charles River Esplanade" and "Harvard Museum of Natural History" fit on two lines.
- At 150% and 200% text the name is still cut (N4).

**Events copy (R1.9): met.**
- Tested with [fake-backend, real UI] and `NEXT_PUBLIC_EVENTS=on`, script p3-events.
- What the Add your event sheet now says:
  - guest: "Kept in this browser only.";
  - anonymous guest session: "Kept in this browser only.";
  - signed-in account: "Kept in your account, so it's on every phone you sign in on."
- Before: "Kept on this phone only." for everyone.
- The account line is true. `myEvents` counts as history (/Users/poklacki/bostonhacks/Routable-p0-fixes/lib/profile-sync.mjs:57), so an event on its own syncs.

**P1. `npm run e2e` overwrote tracked PNGs: met.**
- [static] Every screenshot write goes through `shotPath` (/Users/poklacki/bostonhacks/Routable-p0-fixes/e2e/test.mjs) into test-results/shots, unless UPDATE_SHOTS is set.
- Observed: after QA's concurrent full run and all my runs, `git status` shows no tracked changes.

**P2. reuseExistingServer on :3000: met.**
- [static] /Users/poklacki/bostonhacks/Routable-p0-fixes/playwright.config.mjs:
  - starts its own server on :3197 (E2E_PORT);
  - sets `reuseExistingServer: false`;
  - builds into NEXT_DIST_DIR=.next-e2e.
- /Users/poklacki/bostonhacks/Routable-p0-fixes/playwright.live.mjs keeps :3000 for live runs only.

**P3. Results depended on the environment (share.spec needed Supabase): met.**
- [static + e2e-mock] The config injects a fake `https://e2e.supabase.invalid`. The fixture blocks `/supabase\.(co|invalid)/`. share.spec passes with no env.
- One new environment dependency remains: the clock (N6).

## 2. New findings, ranked

### High

**N1. An account's first finished walk says "Couldn't reach your account. Try again" while the save is succeeding.** Defect. It's a regression from 0df2207 ([static] for the base).
- Repro [fake-backend] (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-f3.mjs "new account", /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-f3-shot.mjs):
  1. Sign in with an account that has nothing saved yet: no walks, hearts, lists, saved walks or events.
  2. Wait 3 s or more after load. 500 ms is enough, because any walk takes longer than 3 s.
  3. Walk any walk to Finish.
- Result: for about 1.5 s the line reads "Saved on this phone. Couldn't reach your account." with Try again. Then it reads "Saved to your Boston". Screen readers hear both (role=status).
- Evidence:
  - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/F3-first-walk-false-failure-4000.png
  - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/F3-first-walk-false-failure-500.png
  - QA's untracked test "account's first walk … never says it couldn't reach" (/Users/poklacki/bostonhacks/Routable-p0-fixes/e2e/qa-p0-integrity.spec.mjs) also failed when I ran it against my server.
- Cause, in /Users/poklacki/bostonhacks/Routable-p0-fixes/app/page.jsx:
  1. Line 753 starts `syncState` at "saving".
  2. While the account has no history, the save effect returns at 755, so the 3 s timer (770–776, deps `[syncing, syncTry]`) runs out during the walk.
  3. At the finish, `setSyncState("saving")` (757) doesn't change the value, so the timer isn't re-armed.
  4. Line 777 then reports "failed" until the push returns.
- Impact:
  - The first finish is the activation moment, and every new account's first walk flashes a failure and a retry button there.
  - The flash lasts one push round trip (a read, then an upsert), longer on a slow network.
- Direction, either of:
  - arm the 3 s window when a push actually starts, not from the derived `syncing` value (for example, a counter bumped next to line 757 and added to the timer's deps);
  - start `syncState` at a value other than "saving" when there's nothing to push.
  Either way, adopt QA's test.

### Medium

**N2. A resumed walk records a straight-line distance and path.** Defect against R7 ("Do not fabricate statistics").
- Repro [fake-backend] (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-suggested.mjs):
  1. Pick a place, choose Boston Common, then the first "To …" suggestion.
  2. Start, walk to step 1, reload, Resume, finish.
  3. Control: the same walk without a reload.
- Evidence:
  - Control completion: {miles 1.2, minutes 24}. Resumed: {miles 0.9, minutes 25}.
  - The walk page said "1.2 mi walk" before the reload.
  - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/phone-H2-suggested-resumed.png
- Cause:
  - `sessionWalk` (/Users/poklacki/bostonhacks/Routable-p0-fixes/lib/walk-session.mjs:34–38) drops `meters`, `minutes`, `legs` and the route path.
  - `restoredWalk` (line 39) draws the walk stop to stop.
  - `walkStats` in /Users/poklacki/bostonhacks/Routable-p0-fixes/app/walks.js then falls back to the straight-line length.
  - The shortcut comment covers the drawing, not the recorded numbers. Resume does make one Routes call, but its result doesn't reach the stats.
- Also: after a restore, a friend's walk loses "about 25 min with stops", because `durationMin` is dropped.
- Impact:
  - History, Profile totals and anything shared from that walk under-report distance, by a quarter in this run.
  - iPhones kill background tabs often, so Resume isn't rare.
- Direction, in order of preference:
  - keep `meters` and `minutes` (and the path, if the size allows) in `sessionWalk`;
  - or apply the Routes result Resume already fetches;
  - at minimum, don't store miles worked out from a straight line.
  Assert the stats in /Users/poklacki/bostonhacks/Routable-p0-fixes/e2e/resume.spec.mjs.

**N3. The heart on a restored friend's walk saves nothing you can find.** Defect.
- Repro [fake-backend] (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-share-heart.mjs): open a share link, Start, walk to step 1, reload, Resume, tap the heart.
- Evidence:
  - Before the reload, the heart creates `saved:<id>` in customWalks (Save for later).
  - After the restore, it writes `share:<id>` to favorites instead. customWalks stays empty, and Favorites shows "0 walks".
  - The heart still looks filled.
- Cause:
  - /Users/poklacki/bostonhacks/Routable-p0-fixes/app/page.jsx:2025–2026 chooses Save for later only when `linkShare` matches, and `linkShare` is null after a reload.
  - `sessionWalk` drops `shareId`.
- Impact: someone who saves a friend's walk mid-walk loses it once the walk ends.
- Direction: keep `shareId` in the session walk and decide by `walk.shareId`, or hide the heart on a restored share walk. The same `sessionWalk` change can carry the N2 fields.

### Low

**N4. F9: at 150% and 200% text the toast still cuts the stop name.** Defect against AC-24 ("320×568 and at 200% zoom: no truncated names, toasts wrap").
- Repro [prod-build] (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-toast-el.mjs): end a walk at Charles River Esplanade.
  - At 150% text, 390 wide: "Walk ended at Charles River…".
  - At 200% text, 320 wide: "Walk ended…".
- Evidence:
  - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/toast-el-390-150.png
  - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/toast-el-320-200.png
- Cause:
  - /Users/poklacki/bostonhacks/Routable-p0-fixes/app/styles.css:1649 clamps the text at two lines.
  - The code comment says a real name never reaches a third line; that holds only at 100%.
  - The F9 test in /Users/poklacki/bostonhacks/Routable-p0-fixes/e2e/walk.spec.mjs checks 100% only.
- Direction: let the toast grow at large text (no clamp, or four lines), and add a 200% case to the test.

**N5. A share link that fails mid-walk now hides the walk in progress.** A regression from 0df2207 for share links. Nothing is lost.
- Repro [fake-backend] (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-share.mjs, /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-dead-link.mjs):
  1. Walk Freedom Trail Lite, or a suggested walk, to step 1.
  2. Open a share link that was stopped, or that fails to load.
- Result:
  - The list shows "That walk isn't shared anymore, so here are all the walks." (or "Couldn't open that walk link. Here are all the walks.").
  - Nothing offers Resume. For a suggested walk, the page never mentions the walk at all.
  - A plain reopen brings it back.
- Evidence:
  - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/L1-stopped-share.png
  - /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/dead-link-suggested-midwalk.png
- Cause:
  - `linkAtLoad` (/Users/poklacki/bostonhacks/Routable-p0-fixes/app/page.jsx:663–665) makes the restore effect stop at `linked !== saved.walkId` (around line 1178).
  - The share handler's two failure branches (around lines 676 and 683) never clear it.
- Direction: in both failure branches, clear `linkAtLoad.current` and offer the walk in progress, or show the "Walk ended at … Resume" toast.

**N6. Tests depend on the clock.** Test defect.
- New in this range: the suggested-walk test at /Users/poklacki/bostonhacks/Routable-p0-fixes/e2e/resume.spec.mjs:24 needs "To Faneuil Hall…" among the suggestions.
  - It failed at real 16:35 and 16:48 EST, and at a fixed 16:40.
  - It passes at a fixed 12:00.
- Pre-existing: /Users/poklacki/bostonhacks/Routable-p0-fixes/e2e/walk.spec.mjs:103, 112 and 119 ("a walk in progress on a wide screen") fail between 16:45 and 08:30 EST.
  - Boston Common in /Users/poklacki/bostonhacks/Routable-p0-fixes/public/routes.json is the Visitor Center, open 08:30–16:45.
  - Outside those hours the bar shows "Start now / Pick a day", not "Start walk".
- Evidence:
  - Tracked specs at real 16:48 EST: 60 passed, 4 failed (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/e2e-tracked-realtime.log).
  - The same specs with `page.clock.setFixedTime` at 12:00 EST: 64 passed (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/e2e-tracked-noon.log).
- Direction: fix the clock in the e2e fixture (/Users/poklacki/bostonhacks/Routable-p0-fixes/e2e/test.mjs). Until then, a failure late in the day is not evidence of a regression.

**N7. A long file name in a refusal overflows at 200% text.** Defect, new with the named message.
- Repro [fake-backend] (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-longname.mjs): at 320×568 with 200% text, refuse "PXL_20261219_164512345_RAW-01_MP_COVER_PORTRAIT.HEIC".
- Result:
  - The alert grows to 463 px wide, Save walk widens with it, and text is clipped.
  - At 100% text, a 42-character Pixel-style name wraps fine at 390 and 320 (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-longname2.mjs).
- Evidence: /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/small-200-long-filename.png
- Direction: `overflow-wrap: anywhere` on `.log-save-error`, and on other messages that carry user strings.

**N8. Dev only: going back to the route and returning removes the picked photos with a false "can't open them".** Defect in `next dev` and e2e only.
- Repro [fake-backend] (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/p3-photos.mjs, case E):
  1. Add base.jpg and transparent.png.
  2. Tap "← Back to route", then "Add details".
- Result:
  - Both photos are removed, with the alert "base.jpg and transparent.png weren't added: this browser can't open them…".
  - The same flow on the production export keeps both.
- Evidence: /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/phone-E-back-and-return.png
- Cause:
  - /Users/poklacki/bostonhacks/Routable-p0-fixes/app/log-page.jsx creates object URLs in a `useState` initializer and revokes them in a mount effect's cleanup.
  - Strict Mode's simulated unmount revokes them, and the new `onError → refuseImage` turns that into removal.
  - This reaches production only if React ever remounts the page.
- Direction: create the URLs in the same effect that revokes them.

**N9. "Couldn't reach your account" appears while the save is still trying.** Spec drift, partly taste.
- Repro [fake-backend] (p3-f3 "slow"): a returning account, with each request delayed 4.5 s.
  - At 3 s the line says "Couldn't reach your account" with Try again.
  - It turns into "Saved to your Boston" when the requests finish, at about 12 s.
- /Users/poklacki/bostonhacks/Routable/docs/designs/2026-12-19-durability-experience.md §9.5:
  - defines "failed" as after three attempts;
  - words it "Couldn't reach your account yet.".
  The code drops "yet" (/Users/poklacki/bostonhacks/Routable-p0-fixes/app/walk-moments.jsx:188).
- Direction: add "yet" (cheap), or keep a calmer "still trying" line while a request is in flight.

**N10. Restored walks are logged with origin "catalogue".** Analytics only. `walkOrigin` isn't kept in the session. This was already true for catalogue walks; it now also applies to suggested and shared walks.

**N11. The new avatar refusal lands under the tab bar.** It adds one instance of L3, which is out of scope. The avatar HEIC refusal appears behind the floating tab bar at 390 (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/shots/light-avatar-heic-at-pick.png).

**N12. Cosmetic.** In /Users/poklacki/bostonhacks/Routable-p0-fixes/lib/social.mjs, `isHeic` (line 105) sits between `cleanSharePhoto`'s doc comment and the function. The comment now documents `isHeic`.

### Opinion

- **O1.** At 390/200%, "Resume walk" is the narrower button and wraps to two lines, while "Start over" fits on one (phone-200pct-resume.png above). The primary action reads smaller than the secondary. Stacking the buttons at large text, or giving both the same flex basis, would fix it.
- **O2.** At normal sizes Resume comes first in DOM and focus order but sits on the right visually (row-reverse). That's defensible, but it should be a deliberate decision.

### Out-of-scope items, only where this range touches them

- **H1:** reached slightly more often, because the link now always wins (11 of 11 runs, against 7 of 10 at 0df2207). Otherwise unchanged.
- **L3:** one new instance (N11).
- **L2, L6, older uploads:** not touched.

## Outside this range (pre-existing, not made worse)

**X1. A saved walk can't be started.** Defect, present since the initial commit (and at 0df2207).
- Repro [prod-build] (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/dbg-custom-prod.mjs):
  1. Open Esplanade Sunset Loop, tap Modify, remove a stop, Save.
  2. The page says "Walk saved." The bar offers Modify and Delete walk, with no Start walk anywhere.
  3. Reopening the walk from the list gives the same bar.
- Cause:
  - /Users/poklacki/bostonhacks/Routable-p0-fixes/app/page.jsx (around line 2017) passes `deleteSelectedCustomWalk` as `onDeleteActivity` for custom walks.
  - /Users/poklacki/bostonhacks/Routable-p0-fixes/app/plan-detail.jsx:472–483 then shows Delete where Start walk would be.
  - By the same code [static], a friend's walk saved for later can't be started either.
- It blocks walks people deliberately kept. Worth its own item.

**X2. The guest finish line says "Saved on this phone."** (/Users/poklacki/bostonhacks/Routable-p0-fixes/app/walk-moments.jsx:185). The durability vocabulary (§11) and the new events line say "this browser" for guests. This is the same class of issue as R1.9, and this range didn't change it.

## 3. Before and after

| Area | At 0df2207 | At a52efc4 |
|---|---|---|
| Deleting a device-only walk that shares a title with another walk (M1) | Deleted the other walk's server row | Sends no DELETE |
| Second save (M2) | Attached to the first row | Gets its own row; deletes use the exact id |
| HEIC on the Log page (M3, M5, L4) | Accepted at pick; failed at Save after the row was written; positional "Photo 2" message | Refused at pick by name; nothing is written |
| 320/200%, after a reload (M4) | Resume off-screen | Resume on screen, above Start over |
| Friend's link vs the walk in progress (L1) | Link ignored in 3 of 10 runs | Link wins in 11 of 11 |
| Suggested and share walks after a reload (H2) | Lost | Resume offered, with N2 and N3 |
| Finish save line (F3) | "Saving…" could last forever | At most 3 s, then an offline or failed line; new N1 |
| Walk-ended toast (F9) | One line with an ellipsis | Two lines at 100% text; still cut at 150–200% |
| Dark danger fill (F6) | 2.0:1 | 8.8:1 (light 6.6:1) |
| Events storage line | "Kept on this phone only." for everyone | Guests "this browser", accounts "your account" |
| e2e process | Reused :3000, needed Supabase env, wrote tracked PNGs | Own port, build folder and fake Supabase; no tracked writes |

## 4. Commands and real results

- **Unit tests.** `npm test` [unit]: 294/294, plus hooks 7/7 (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/npmtest.log).
- **Production export.** `git archive` of a52efc4, then `next build` with export output, served on :3291 (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/build-src/out, /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/build.log).
- **Dev server.** `NEXT_DIST_DIR=.next-review NEXT_PUBLIC_GOOGLE_MODE=mock NEXT_PUBLIC_SUPABASE_URL=https://e2e.supabase.invalid NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=e2e-fake-publishable-key npx next dev -p 3198`, run later also with `NEXT_PUBLIC_EVENTS=on`.
- **e2e, every spec in e2e/ against :3198, 4 workers.** This run included QA's two untracked specs. 88 passed, 13 failed (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/e2e.log).
  - QA's specs accounted for 9 of the failures:
    - delete-confirm a11y ×4;
    - suggested walk;
    - signed-in delete ×2;
    - toast at 320/200%;
    - first-walk "couldn't reach".
    The run summary also listed QA's account-with-walks finish and avatar non-photo copy tests among the failures.
  - The tracked failures were the clock-dependent tests in N6.
- **e2e, tracked specs only.** I ran copies with a fixed clock (/private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/pw.clock.mjs, specs in /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/e2e-clock):
  - real time, 16:48 EST: 60 passed, 4 failed;
  - fixed 12:00 EST: 64 passed in 54.9 s;
  - resume and walk specs only, fixed 16:40: 16 passed, 1 failed (the resume.spec suggested walk).
- **Attack scripts.** All are in /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2/. Every one fakes or blocks Supabase and uses mock Google only.
  - Reruns of earlier scripts: p2-fallback, p2-dup, p2-stale, p2-delete, p2-offline, p2-avatar, text200.
  - New scripts: p3-photos (A–E), p3-share, p3-share-heart, p3-suggested, p3-dead-link, p3-toast, p3-toast-el, p3-a11y, p3-f3, p3-f3-shot, p3-events, p3-longname, p3-longname2, dbg-custom-prod.
  - p2-offline rerun: a failed delete keeps the walk and says "Couldn't delete this walk. Try again."; after a reload, the walk is still on the phone and on the server.

## 5. Privacy, sync and billing

- **Uploads.**
  - The redraw now happens before any request, so a refusal leaves no orphan rows or uploads.
  - Verified output is a JPEG with no EXIF and no sentinels, named by uuid and sent as "blob".
- **Session storage.**
  - A friend's walk now stays in localStorage (`routable.walkSession.v1.<guest|userId>`): its title, area and description, and its stops (names, points, addresses, notes).
  - It doesn't keep the sender or the share id, and it's cleared on finish. It was 897 bytes in my run.
  - On a shared computer, the next guest could see that title and those stops until the session ends. That fits the share rule (title, stops, area and duration only), but is worth knowing.
- **Google.**
  - Resuming a suggested walk after a reload made one extra Place Details, Photo and Routes call each (about $0.029 on the mock monitor).
  - I saw no other new calls.
- **Sync.**
  - Try again now also re-pulls history: one extra read per tap.
  - The events line matches what actually syncs.
  - There is no schema, RLS or Auth change in this range: `git diff --stat` shows nothing under supabase/.

## 6. Scores (0–4, Super Plan §7, scoped to this branch)

- **Reliability and control: 3 (was 2).**
  - Evidence: deletes target exact ids (M1, M2). A refused photo writes nothing (M3). The link race is gone (11/11). Share and suggested walks resume. A failed delete is safe. Tracked e2e passes 64/64 with a fixed clock.
  - Against: N2, N3, N5.
  - To raise it: fix N2, N3 and N5, fix the clock in e2e (N6), and fix X1.
- **Accessibility and legibility: 2 (unchanged).**
  - Evidence: F6 is 6.6:1 and 8.8:1, and axe is clean on the new states in light and dark. M4 is met at 320/200%. Refusals use role=alert, name the file and number the thumbnails.
  - Against: N4 (AC-24 at 200%), N7, N11, and N1 announcing a false failure.
  - To raise it: N4 and N11 would take it to 3.
- **Visual excellence and consistency: 3 (was 2).**
  - Evidence: danger fills are now consistent in both themes, HEIC no longer shows a broken thumbnail, and the refusal uses the house alert style.
  - Against: O1, N4, N7; L3 and L6 remain (out of scope).
- **Relevance and decision quality: not scored.** The range changes no recommendations.
- **Emotional clarity and user agency: 2 (unchanged).**
  - Evidence: refusals say what happened and what to do, Resume is the primary action, and the events line is truthful.
  - Against: N1 at the peak of the first walk, N3 (a heart that saves nothing), N5 (the walk in progress hidden), N9.
  - To raise it: N1 and N3.
- **Privacy, cost and performance: 3 (unchanged).**
  - Evidence: as in section 5.
  - Against: older uploads are untouched (out of scope), and memory use of the redraw with 8 photos of 20 MB is untested on a real phone.

## Design critique of the changed states (impeccable critique)

DEGRADED: single-context (delegated read-only run).
- Assessment A ran inline.
- Assessment B was the detector only.
- No snapshot was persisted.
- emil-design-eng was not run: this range changes no motion or press states.

**Specificity.** The changed states reuse the house system: lagoon primary, danger-soft alerts, the ink toast. Nothing generic was introduced.

**Nielsen scores for the changed states only:**

| Heuristic | Score | Why |
|---|---|---|
| Visibility of system status | 2 | N1, N9 |
| Match with the real world | 3 | |
| User control and freedom | 3 | N5 |
| Consistency and standards | 3 | Guests' "phone" vs "browser" (X2) |
| Error prevention | 3 | Refusal at pick, redraw before writes |
| Recognition rather than recall | 3 | Numbered photos |
| Flexibility | n/a | |
| Aesthetic and minimalist design | 3 | O1 |
| Error recovery | 3 | Actionable refusals; but Try again offered when nothing failed |
| Help | n/a | |

**Cognitive load.** Low. The Resume bar has two choices, and the finish has one line plus Try again.

**Emotional journey.** The finish is the peak, so a false "Couldn't reach your account" there (N1) is the worst-placed false alarm in the app.

**Strengths:**
- Refusal at pick, with the file name and a next step.
- Danger fills are now legible in dark mode.
- Resume comes first and always stays reachable.

**Personas:**
- A first-time walker outdoors with large text sees "Walk ended…" with no stop name (N4), and on the first finish "Couldn't reach your account" (N1).
- A screen-reader user hears the false failure and then the success.
- A keyboard user on desktop has Resume focused first, but it sits on the right (O2).

**Detector:**
- `impeccable detect --json` on /Users/poklacki/bostonhacks/Routable-p0-fixes/app/plan-detail.jsx, /Users/poklacki/bostonhacks/Routable-p0-fixes/app/log-page.jsx, /Users/poklacki/bostonhacks/Routable-p0-fixes/app/walk-moments.jsx, /Users/poklacki/bostonhacks/Routable-p0-fixes/app/profile.jsx, /Users/poklacki/bostonhacks/Routable-p0-fixes/app/events-section.jsx and /Users/poklacki/bostonhacks/Routable-p0-fixes/app/page.jsx: 0 findings.
- On the production export `/?walk=esplanade-sunset-loop` at 390×844 and 320×568: 1 finding each, the cream page background. That's a brand choice recorded in DESIGN.md, not this range.
- An empty source scan is not evidence of quality.

Questions skipped: delegated run.

## Not tested, and why

- **Safari or WebKit and real iPhones.** Chromium only. HEIC decoding differs by browser, though the refusal depends on what the browser can do. I didn't test the redraw's memory on a real phone.
- **Real Supabase.** RLS, the unique index and real latency (which sets how long N1's flash lasts) are covered only by fakes, as the rules require.
- **Live Google.** Real routes would set the size of N2's distance drift.
- **Screen readers.** Announcements are inferred from roles (status, alert).
- **A killed iOS tab.** Simulated with a reload.
- **The rollback-failure path** for non-photo upload failures (pre-existing).
- **Profile's "Delete my walk history" fill.** Covered by the token test only.
- **Resuming a saved "your version" walk.** It can't be started at all (X1).
- **The events sheet opening under the tab bar.** I saw this in one screenshot taken mid-animation and didn't investigate. Events are off by default and that sheet isn't in this range.

## 7. Priority and next step

1. **N1 before merging:** a small change, plus QA's test.
2. **N2 and N3 next:** one `sessionWalk` change can carry meters, minutes and shareId.
3. **N6:** fix the clock before the suite is used as a merge gate.
4. **A small batch:** N4, N5, N7 and N9.
5. **X1 as its own item.**

Don't mark F9 or AC-24 done; H2 and F3 are only partly done.

## 8. Decisions for the user

None needed for this merge. Two for the lead and the designer:
- Resolve N9's spec conflict: AC-21's 3 s against §9.5's "after three attempts … yet".
- Decide whether X1 goes into the programme now.

## Housekeeping

- **Servers:**
  - Both of mine are stopped and their ports are free: the dev server on :3198 and the static export on :3291.
  - I never used :3000 or :3197.
  - Before the compaction, one script mistakenly loaded pages from :3199, a next-server that appears to be QA's. Those were GET page loads only; my fake Supabase answered inside the page, and nothing left the machine.
- **Leftovers:**
  - /Users/poklacki/bostonhacks/Routable-p0-fixes/.next-review (195 MB, gitignored, mine) is still in the worktree and safe to delete.
  - Scratch: /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass2 (441 MB, including the build copy).
- **Worktree:** at a52efc4 on fix/p0-integrity, with no tracked changes. The untracked items are QA's (.next-qa, .next-qa-build, .next-qa-events and two qa-p0 specs).
- **Gates:** no production, no pushes, no live Google, no accounts.

Skipped or not checked: WebKit and real devices, real Supabase latency, live Google route lengths. N1's flash may be shorter in production, but it will still be visible and announced.
Main risk if merged as is: every new account's first finished walk shows a false "Couldn't reach your account", and resumed walks quietly record wrong distances.
