<!-- Independent re-check by routable-critical-reviewer, committed verbatim by the lead on 2026-12-19. Its scripts, logs and screenshots are in the session scratch folder review-p0-pass3/. -->

# Critical re-check: fix/p0-integrity, fix pass 3 (a52efc4..685e13d, plus QA's 5c0fa02)

## Verdict

**Merge after one small fix.** Every item in the brief is met, or met with a named residual. The exception is the new finding P3-1 (High).

X1 now lets people walk the walks they saved. That makes an old line of code reachable: **deleting a saved walk also erases every walk you took on it from your history.** For an account, the erasure syncs everywhere. The confirm says only "Delete this walk? This can't be undone."
- The fix is two lines in app/page.jsx:1427 and :1429: stop filtering `completions`. Each completion keeps its own title, path and stats (lib/profile-store.mjs `completionFor`).
- It needs one test that fails first.

Everything else can follow in the next pass.

The worktree has moved on during my review: 8f91a8e and 731166f are committed, and e2e/links.spec.mjs has uncommitted edits. I did not review any of these. Either merge 685e13d plus 5c0fa02 (plus the P3-1 fix), or have the later commits checked.

## 1. Each item

Evidence labels: [prod-build] means my own static export on :3297; [e2e-mock] means my own dev server on :3297 with the fake Supabase. Specs are QA's 5c0fa02 copies.

### My findings
- **N1 (and D2): met.** [prod-build, fake-backend]
  - A new account's first finished walk goes saving (0.0 s) → synced (1.7 s) and never shows "failed". A returning account does the same.
  - e2e qa-p0-integrity:350 and :362 pass.
- **N2: met for recorded stats.**
  - Pick a place "To Faneuil Hall" at a fixed noon: the control walk and the reloaded-and-resumed walk both record 0.7 mi and 15 min. At real evening time, "Boston Common to Charles Street" records 1.0 mi and 19 min both ways.
  - resume.spec:142 passes.
  - Residual (Low): /Users/poklacki/bostonhacks/Routable-p0-fixes/lib/walk-session.mjs:45 still forces `straightEstimate: true`. After a reload, a friend's link walk is timed stop to stop even though its path was kept. This only affects leg-time display, and only with live Google.
- **N3: met.**
  - The heart on a restored friend's walk now puts `saved:<id>` in customWalks.
  - The "about 25 min with stops" line is kept, and the completion matches the control (0.4 mi, 11 min, 3 stops).
  - resume.spec:163 passes.
- **N4 (and D5): met.**
  - Checked at 390 and 320 px wide, at 100, 150 and 200% text, in light and dark (p4-toast). The toast always shows the full "Walk ended at Charles River Esplanade" and stays inside the screen. At larger text, Resume wraps under the text.
  - walk.spec:136 (4 cases) and qa-p0-integrity:384 pass.
- **N5: met for reaching the walk.**
  - A stopped or failing share link opened mid-walk now shows the walk in progress with Resume walk, and the session is kept. Checked for a catalogue walk (p3-share) and a suggested walk (p3-dead-link).
  - A live link opened mid-walk opens the friend's walk in 11 of 11 runs, with the session kept.
  - links.spec:33 (4 cases) passes.
  - New Low: see P3-7.
- **N6, T1, T2: met by pinning the clock.** See the clock judgement below.
- **N7: met.**
  - At 320 px with 200% text, the refusal box spans 20–300 with no page overflow, and Save walk's right edge stays at 300 (p3-longname). photos.spec:71 passes.
  - The profile picture message wraps too. But at 320 px with 200% text the Profile editor itself is wider than the screen and cut off: the alert's right edge is at 357 px on a 320 px screen (shots/avatar-320-200-PXL_20261219.png). This was there before and belongs with R14.
- **N8: met.** [e2e-mock]
  - Going back to the route and returning keeps both thumbnails loaded, with no false alert, at 390 and 320 (p3-photos case E).
  - photos.spec:84 passes.
- **N9: met, as the lead called it.**
  - Slow account: saving → "Saved on this phone. Still saving to your account…" at 3.1 s with no buttons → synced at 10.5 s.
  - Account write failing (503): the still-saving line at 3.1 s → "Couldn't reach your account yet." with Try again at 10.7 s. Try again, with the account back, saves in 1.6 s.
  - Account unreachable from load: the failure appears at 9.0 s, and Try again then saves in 1.6 s.
  - finish.spec:93 passes. QA's a11y test (5c0fa02) runs axe on both states in light and dark, with no violations.
- **N10: partly met.**
  - Restore now keeps the origin: a link walk is "link" in the session and in the walk_events started and finished rows (p4-origin).
  - Suggested walks were labelled wrongly before any reload. See P3-8.
- **N11: deferred, not worse.**
  - At 390×844 the avatar refusal now sits above the tab bar (y 557–630; bar at 762).
  - At 320×568 it is under the bar (522–614; bar at 486).
  - At 320 px with 200% text it is below the fold (605–925).
- **N12 (and QA O5): met.** [static] The doc comment is back above `cleanSharePhoto` in lib/social.mjs.
- **X1: met as the lead specified, with consequences.**
  - Start walk leads the bar ([Modify, Start walk]) at 390×844, 320×568, 320×568 with 200% text, and 1280×800 (p4-saved).
  - "Your version" can be started from the list. A reload mid-walk offers Resume, which returns to stop 1 (p4-saved2).
  - Delete walk sits at the end of the page and takes one tap plus the confirm. Its placement is judged below.
  - P3-1 and P3-4 follow from it.
  - saved-walk.spec (2 cases) passes.
- **X2: met.** finish.spec:18 checks "Saved in this browser only. Sign in to keep it on all your devices." and passes.

### QA's items
- **D1: met.** qa-p0-integrity:132 (5 of 5 each), :138 and :147 pass at the pinned time and at all four other times.
- **D3: met for QA's case.**
  - A reload on `?walk=custom%3A…` reopens "your version" (p4-saved2, guest). qa-p0-integrity:155 and links.spec:16 pass.
  - Two gaps remain: P3-5 and P3-6.
- **D4: met.** "notes.pdf isn't a photo. Choose a photo instead." and "holiday-panorama.jpg is over 20 MB. Choose a smaller photo." (p4-avatar, p4-avatar2). qa-p0-integrity:318 passes.
- **T3: met.** The fake now upserts profile_state. fake-supabase.spec:6 passes.
- **QA O1: met for Log a walk.**
  - The refusal now scrolls into view: y 487–568 at 390×844 (tab bar at 582) and 372–472 at 320×568 (tab bar at 486). photos.spec:59 passes.
  - It is not applied to the profile picture (P3-9).
- **QA O2: met.** The offline line has no buttons. Back online, it saves in 1.6 s. qa-p0-integrity:371 passes.
- **QA O3: met.** All four profile picture refusals name the file: HEIC, PDF, broken JPEG and over 20 MB. qa-p0-integrity:292 passes.
- **QA O4: deferred to R14, not worse.** At 320 px with 200% text the title still runs under the share and heart buttons (shots/toast-page-320-200.png).
- QA's defect marks came off with no assertion changed [static]. 5c0fa02 changes only the two assertions, and it makes them stricter (timing bounds, and axe on both states).

### The lead's calls
- N9, O2 (offline keeps no Try again), X1 and O3 are met as called (evidence above).
- N11, L3 and O4 have not regressed.

## 2. Judgements

### Does pinning the page clock hide real product bugs?
Yes, two. I ran the whole suite (QA's 5c0fa02 specs) at other page times:

| Page time | Result | Run time |
|---|---|---|
| Pinned (Sat 12:00) | 125/125 | 2.2 min |
| Mon 12:00 | 125/125 | 2.2 min |
| Sat 07:00 | 119/125 | |
| Sat 17:30 | 120/125 | |
| Sat 22:00 | 116/125 | |

**Real bugs the pin hides:**
- **(a) Freedom Trail Lite says Boston Common is closed every evening and early morning.**
  - In /Users/poklacki/bostonhacks/Routable-p0-fixes/public/routes.json, its "Boston Common" stop carries the Visitor Information Center's hours (08:30–16:45). Another plan's "Boston Common" stop carries the park's 06:00–23:30.
  - Outside 08:30–16:45 the flagship walk says "Boston Common is closed right now", and its bar becomes Start now / Pick a day. This is T2's real cause, and it pushes evening walkers away.
  - It is what makes walk.spec:103, :112 and :119 fail at 07:00, 17:30 and 22:00.
- **(b) The discover journey breaks its own $0.30 cost ceiling at 07:00 and 22:00.**
  - At those times it makes 13 Place Details calls and 13 photo calls, about $0.312 (budget.spec:16). At noon and 17:30 it makes 12 of each, about $0.288.

**Failures that are only the tests' time dependence:**
- The "To Faneuil Hall" suggestion isn't offered at those hours (resume.spec:24 and :142).
- At 22:00 there is no "Good for right now" card, and the list says "Most places are closed right now" (plan.spec:24 and :35).
- At 22:00, next-up.spec:4 gets "Monday" where it expects "Tomorrow".

**Other side effects of the pin [static]:**
- `Date.now()` never moves, so elapsed-time features can't be tested:
  - "took" is always 1 min (app/plan-detail.jsx:284);
  - the wrong-way cue (app/page.jsx:909);
  - leg freshness (app/page.jsx:850).
- Ids built from `Date.now()` collide within a test (`custom:` at app/page.jsx:1871, `preview:` at :619). save-delete.spec:34 saves, deletes, then saves again, and reuses an id that is already marked deleted. Production can't reach that state.
- These ids also leak the time of day into analytics (F8). Using `crypto.randomUUID()`, as the code does elsewhere, fixes both problems.

**Recommendation:**
- Keep the pin as the default.
- Add a few tests that set an explicit evening or early-morning time and assert the intended behaviour: the flagship walk can be started, and the discover journey stays within budget at its worst hour.
- Fix (a) in the data.

### Does Delete walk at the end of the page meet X1?
Yes for the intent. I accept it.

- **Reaching it:** one tap plus the confirm, but only after scrolling:
  - 955 px (5 scroll steps) at 390×844;
  - 1007 px at 320×568;
  - 2028 px at 320×568 with 200% text;
  - 488 px of sheet scroll on desktop.
- **Keyboard:** Delete is 13 Tabs from the title, before Start walk at 15.
- **Confirm:** it opens upward, focuses Cancel, and stays clear of the bar on phones. On desktop it overlaps the bar by 4 px (P3-10).
- Ending a detail page with its destructive action is a familiar platform pattern. It removes the old problem of a destructive action sitting in Start walk's place.
- What makes it unsafe is P3-1, not the placement.

## 3. New findings, ranked

**High**

**P3-1. Deleting a saved walk you've walked erases those walks from your history.** Defect. The code is from the initial commit, but X1 makes it reachable for the first time.
- Repro [e2e-mock] (p4-delete-memory.mjs):
  1. Save "your version" of Esplanade.
  2. Walk it to the finish: completions become ["custom:… \"Esplanade Sunset Loop, your version\" 1.7 mi"].
  3. Open it from the list, then Delete walk → Delete.
  4. Result: `completions: []`, and the completion's id is added to `removed`. Profile no longer mentions it.
- Evidence: shots/memory-profile-before-delete.png and shots/memory-profile-after-delete.png. Cause: app/page.jsx:1427 and :1429.
- Impact: a memory is lost silently. For accounts, the `removed` entry carries the loss to every device.
- Direction: keep completions when a saved walk is deleted, and add a test that fails first.

**Medium**

**P3-2. Freedom Trail Lite shows Boston Common as closed outside 08:30–16:45.** Data defect, pre-existing, hidden by the pin. Details are in the clock judgement.

**P3-3. The discover journey's cost goes over the $0.30 ceiling at 07:00 and 22:00 ($0.312).** Cost. Pre-existing, hidden by the pin.

**P3-4. A past walk opened from Profile still has a red "Delete walk" as its main action, and no Start walk.**
- shots/memory-past-walk-from-history.png. Cause: app/plan-detail.jsx:482–483.
- The engineer reported this as a limit. It is pre-existing.
- It looks identical to the saved walk's page, but there "Delete walk" deletes only this one walk you took; on the saved walk's page the same words delete the saved walk.
- It also blocks the most natural "walk it again" path, which is the Return step.

**P3-5. Right after Save, the address bar still shows the original walk.**
- Repro (p4-saved2): after Save the address is `?walk=esplanade-sunset-loop` while the page shows "your version". A reload, or an iOS tab reload, opens the original walk.
- Cause: closing the editor layer calls `history.go(-1)` and never writes the new id back (app/page.jsx:1950–1966). Pre-existing, next to D3.

**Low**

**P3-6. D3 for an account on a fresh browser.**
- `?walk=custom:1` says "That walk link doesn't match any walk" and never opens the walk, even after the account load brings `custom:1` into the profile (p4-d3-account, with 0 ms and 1500 ms delays; shots/D3-account-fresh-0.png).
- The engineer's note said it shows "until the profile has loaded". In fact it doesn't recover.
- Direction: for an account, decide only after the first account load.

**P3-7. Nothing says a friend's link failed when it's opened mid-walk.** The message goes to the walk list, which isn't on screen (app/page.jsx:671–675 and :2083; shots/L1-stopped-share.png).

**P3-8. Pick a place walks get a stale origin.**
- app/page.jsx:612–625 never sets `walkOrigin`, so these walks inherit the previous walk's origin: "catalogue" by default, but possibly "link", "feed" or "saved".
- This is analytics only. Fix it before the analytics are wired in.

**P3-9. The profile picture refusal still lands off-screen at 320.**
- At 320×568 it is under the tab bar; at 200% text it is below the fold (shots/avatar2-320-100-IMG_7.HEIC.png).
- QA O1's scroll-into-view covers only Log a walk (app/log-page.jsx:662).

**P3-10. On desktop, Delete's confirm sits 4 px under the bar** (shots/X1-desktop-100-confirm.png). 8f91a8e may address this; not reviewed.

**Opinion**
- A returning account's finish card shows "Saved to your Boston" for one frame (4–11 ms) before "Saving…" or the offline line (p4-f3-frames, 3 of 3 runs).
- The account lines say "on this phone" on a laptop too. Guests say "this browser", and Profile says "phone".

## 4. Commands and results
- `git archive 685e13d` → my export folder, with node_modules as a copy-on-write clone.
- `npm test`: 300/300, and hooks 7/7.
- Mock production build (`NEXT_DIST_DIR=.next-build`, fake Supabase URL): exit 0.
- `next dev -p 3297` with `NEXT_DIST_DIR=.next-review3`, mock Google and the fake Supabase.
- Playwright, all mock:
  - 685e13d specs: 122/125. The 3 failures are exactly QA's assertions outdated by N9 and O3, which matches the engineer's count.
  - With 5c0fa02 specs: 125/125.
  - Clock runs as tabled above.
- Impeccable detector:
  - Sources: no findings.
  - The walk page at 390x844 and 320x568: one "cream-palette" warning on the body background. That background isn't new in this range.
- p4 and p3 scripts as cited above.
- Google calls for reload plus Resume are unchanged: one Place Details, one photo and one route.

## 5. Privacy, sync and billing
- P3-1's `removed` entries sync the loss of walks to every device.
- The walk session keeps the route line for up to 12 h. The lead allowed this under the 30-day rule for Routes data.
- Ids built from `Date.now()` leak the time of day (F8). This is pre-existing.
- The cost ceiling is breached at off-noon hours (P3-3).
- No production database, live Google or :3000 was touched. Supabase was faked or blocked in every script.

## 6. Scores (Super Plan §7, scoped to this branch)

| Dimension | Score | Evidence | What raises it |
|---|---|---|---|
| Reliability and control | 2 | N1, N2, N3, N5, N9, D1 and D3 are fixed with tests | Fixing P3-1 (memory loss) and P3-5 takes it to 3 |
| Accessibility and legibility | 3 | Toast, Resume and long names hold at 200% text; axe is clean on all the new states in light and dark; Cancel gets focus | P3-9, and the Profile editor overflow at 320 with 200% text (R14) |
| Visual excellence and consistency | 3 | The finish states, the toast and the X1 bar are calm | P3-4 (identical pages with different actions), the desktop overlap |
| Relevance and decision quality | 2 | Saved walks can now be walked | P3-2 and P3-4 cut evening walks and the Return step; P3-8 skews the analytics |
| Emotional clarity and user agency | 2 | No false failures; the offline line is clear | P3-1, P3-6 and P3-7 |
| Privacy, cost and performance | 3 | No new Google calls | P3-3, and the time-of-day leak |

Impeccable critique of the changed states, run in degraded mode (single context, delegated read-only run; questions skipped). The weak heuristics are error prevention, user control and consistency, all for P3-1 and P3-4. Visibility of system status is strong.

## 7. Next steps
1. Fix P3-1, then merge.
2. Fix P3-2 in the data, and add evening-time tests.
3. P3-4 and P3-5.
4. P3-6 to P3-9.

## 8. Decisions for the user
- Should deleting a saved walk always keep the walks you took on it? I recommend yes.
- Should park stops use the park's hours rather than a visitor centre's? This is catalogue data that came from Google (R12).
- For the discover journey's cost: raise the ceiling, or cut a card photo?

## Not tested, and why
- Live Google, so leg timing on resumed walks wasn't checked.
- A real iPhone: tab eviction, storage separation between the home-screen app and Safari, VoiceOver.
- Real Supabase and its row-level security.
- Two devices syncing the P3-1 deletions.
- The commits after 5c0fa02.

## Housekeeping
- My servers are stopped and :3297 is free.
- The worktree shows none of my changes. It is at 731166f, with someone else's uncommitted e2e/links.spec.mjs.
- Left behind: the export folder in my scratch area (1.1 GB, mostly the copy-on-write node_modules clone), and, from pass 2, the 195 MB `.next-review` folder in /Users/poklacki/bostonhacks/Routable-p0-fixes. It's gitignored and safe to delete.

All scripts, logs and screenshots are in /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass3/ (screenshots under its shots/ folder). The main ones:
- Scripts: p4-delete-memory.mjs, p4-saved.mjs, p4-saved2.mjs, p4-d3-account.mjs, p4-avatar.mjs, p4-avatar2.mjs, p4-f3.mjs, p4-toast.mjs, run-clock.sh
- Logs: e2e-pinned.log, e2e-clock-*.log

What I skipped: I ran the clock at five times, not every hour, and I didn't review 8f91a8e or 731166f. Risk: P3-1 loses people's walk history, so it should be fixed before this branch goes any further.
