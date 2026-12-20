<!-- Independent re-check by routable-critical-reviewer, committed verbatim by the lead on 2026-12-19. Its probes, logs and screenshots are in the session scratch folder review-p0-pass4/. -->

# Re-check pass 4: `fix/p0-integrity` 5c0fa02..f66ac51 (19 commits)

**Can f66ac51 merge? Yes.** I found nothing Critical or High, nothing regressed, and every pass-3 finding is met or met with a named residual.

- **Unit tests:** 302/302, hooks 7/7.
- **e2e:** 167/167 at the pinned time and at Monday 12:00.
- **Saturday 07:00, 17:30 and 22:00:** the only failures come from the tests' own clock assumptions, not from the app.
- **Pass 3's two real bugs no longer show at any of the five times:** Freedom Trail Lite saying Boston Common is closed, and the walk list going over $0.30.

Merging changes nothing for users; deploying is a separate decision.

Two Medium follow-ups, neither caused by this branch:
- **M1, a data fix before the next deploy:** the holiday walk "Tree Lights to Supper Club" says a stop is closed at every hour I tried. Its season ends 3 Jan.
- **M2:** P3-1 now keeps past walks, but a past walk whose walk no longer exists can't be opened from Profile.

## How I worked
- **Order:** requirement first, then the app, then the code. I read the 19 commit messages last, to test their claims. One claim failed: 8c26be8 says every stop was compared, but it compared names, not place ids.
- **Copy:** `git archive f66ac51` in my scratch folder.
- **One change from the brief:** node_modules is a copy-on-write clone (`cp -cR`), not a symlink. Turbopack refused the symlink ("points out of the filesystem root"). The clone only reads the worktree.
- **Servers:** e2e ran on `E2E_PORT=3521`. My probes ran against my own `next dev -p 3523` with mock Google and the fake Supabase URL `https://e2e.supabase.invalid`.
- **Other page times:** I ran copies of the specs with the page clock moved.
- **Evidence labels used below:**
  - [unit] unit tests
  - [e2e-mock] the e2e suite, mock Google
  - [probe-mock] my own Playwright probes, mock Google
  - [static] reading code or data
  - [prod-read] a read-only production query
  - [computed] my own calculation
  - [web] a public web page

## 1. Pass-3 findings, each checked against its own evidence

| Item | Status | Evidence |
|---|---|---|
| P3-1: deleting a saved walk erased its walks from history | **Met** | **Before (pass 3):** `completions: []` after the delete (review-p0-pass3/shots/memory-profile-after-delete.png). **After:** the stored profile keeps the completion `custom:… "Esplanade Sunset Loop, your version"`; `customWalks` is `[]` and `removed` holds the saved walk's id (probe A1) [probe-mock]. The save-delete P3-1 tests pass for a guest and an account [e2e-mock]. Residual: M2. |
| P3-2: Boston Common shown closed outside 08:30–16:45 | **Partly met.** Freedom Trail Lite is fixed; the lead's "list the other conflicting stops" missed one (M1) | Freedom Trail Lite at Saturday 07:00, 12:00, 16:00, 17:30, 19:00 and 22:00: the bar is Modify / Start walk and Boston Common is not called closed. At 23:45: "Boston Common is closed right now", with Start now / Pick a day. That is correct under the City of Boston park rule §1(f), which closes parks 23:30–06:00 [probe-mock, web]. The evening tests pass at the pinned time [e2e-mock]. |
| P3-3: the walk list went over $0.30 at 07:00 and 22:00 | **Met** | **Before:** 13 place-details calls + 13 photos, about $0.312. **After:** budget.spec "discover" passes at the pinned time, 07:00, 17:30, 22:00 and Monday 12:00. "Browsing every walk… at most 12 card photos" also passes [e2e-mock]. The cap is per page load (§3). |
| P3-4: a past walk opened from Profile led with a red Delete | **Met, with residual L4** | The bar is Modify / Walk it again, and the footer has a quiet outlined "Remove from your history". Checked at 390 light and dark and at 320 with 200% text (shots J1-*) [probe-mock]. **Walk it again, end to end (J2):** it adds a new completion and keeps the old one, and the finish bar is Done / Share this walk. **Remove (K1):** removes only the entry you tapped. Logged walks still lead with a solid red Delete walk (O1; the engineer said so). |
| P3-5: the address bar was stale after Save | **Met** | After Save the address is `?walk=custom:<uuid>`, and a reload reopens your version. Back goes to the list and Forward returns to your version. Modify then Back keeps `?walk=esplanade-sunset-loop` (probe D) [probe-mock]. Older quirk, not from this branch: a second Forward onto the old editor entry closes to the list at "/". |
| P3-6 / D6: an account's link on a fresh browser | **Met, with residual L1** | The links.spec D6 cases pass: 0 ms and 1500 ms, a mismatched id, unreachable [e2e-mock]. A Harbor link opens after a 5 s account load (E1) [probe-mock]. |
| P3-7: a failed link mid-walk was reported nowhere | **Met** | The note shows on the walk in progress when you arrive, in light and dark (C1-light-arrival.png, C1-dark-arrival.png). It clears after Resume or when another walk opens (C2) [probe-mock]. Contrast is about 5.9:1 light and 11:1 dark [computed from the tokens]. The note uses fixed wording and shows nothing from the URL [static]. |
| P3-8: Pick a place walks got the wrong origin | **Met** | The e2e test passes. Production's walk_events origin check allows 'suggestion' [prod-read: the constraint definition only]. |
| P3-9: the avatar refusal landed off-screen at 320 | **Met** | photos.spec P3-9 passes at 320 with 100% and 200% text: the refusal is fully in view and above the tab bar [e2e-mock]. Axe finds nothing on the refusal at 320, light and dark [probe-mock]. |
| P3-10: on desktop the confirm sat 4 px under the bar | **Met** | **Before:** review-p0-pass3/shots/X1-desktop-100-confirm.png. **After:** G-light-saved-confirm.png shows the confirm above the bar. The bar at rest is unchanged (684–784), and the editor, walking, arrived and finished bars keep 36 px bottom padding (G-* shots) [probe-mock]. |

**Items carried forward from pass 3 and the lead's Op 26 calls:**
- **K1, focus not hidden behind the bar: met.** After Modify → Cancel, Delete walk and its confirm stay clear of the bar at 390/100%, 320/100% and 320/200%. The bar's clearance variable is 86 px, or 124 px with 200% text. Remove from your history behaves the same (F1, F2) [probe-mock].
- **Focus after delete: met.** Focus lands on the "Find a walk" heading, in view [probe-mock F2, e2e-mock].
- **D6: met,** with residual L1.
- **O6: met.** Tests only [unit, e2e-mock].
- **O7: met for list cards and the Profile editor.** The Profile page itself still cuts off content at 320/200% (M3).
- **O4 / QA O4: met.** The title wraps above share and heart at 320/200% (J1-light-320-200-peek.png).
- **The link line stays after loading: met** [e2e-mock].
- **Ids: met.** `custom:` and `preview:` use `crypto.randomUUID`, and no id is built from `Date.now()` anywhere in app/ or lib/ [static].
- **N2 residual: met.** A resumed link walk keeps `straightEstimate: true` [probe-mock I, e2e-mock].
- **N10:** now met through P3-8.
- **N11:** met through P3-9.
- **Evening tests:** they exist and pass at the pinned time (see L6).
- **Pass 3's two opinions:** this range doesn't touch them. The finish card shows "Saved to your Boston" for one frame, and laptops are told "on this phone". The strings are unchanged at app/walk-moments.jsx:187–190; I didn't re-measure them.

**Whole suite at other page times.** My copy of the specs, my own server:

| Page time | Pass 3 (125 tests) | Pass 4 (167 tests) | What failed in pass 4 (all from the tests' clock assumptions) |
|---|---|---|---|
| Saturday 12:00 (pinned) | 125/125 | 167/167 | nothing |
| Monday 12:00 | 125/125 | 167/167 | nothing |
| Saturday 07:00 | 119/125 | 164/167 | resume:24 and :142 (no "To Faneuil Hall" suggestion at that hour). walk.spec:156's "07:00" case, which works out PAGE_NOW − 5 h = 02:00, when the Common really is closed |
| Saturday 17:30 | 120/125 | 164/167 | the two resume tests. walk.spec:156's "22:00" case, which lands on Sunday 03:30, also truly closed |
| Saturday 22:00 | 116/125 | 162/167 | the two resume tests. plan.spec:24 and :35 (no Right now card at 22:00). next-up.spec:4 ("Monday" instead of "Tomorrow") |

## 2. New findings, ranked

### Medium

**M1. "Tree Lights to Supper Club" says one of its stops is closed at every hour, during its season.** Data defect. It existed before this branch and is the same kind as P3-2.
- **To reproduce** [probe-mock B]: mock dev, page clock set to Saturday 26 Dec, open `/?walk=tree-lights-to-yvonnes`.
  - At 07:00, 16:00, 17:30, 19:00, 22:00 and 23:45 it says "Boston Common Holiday Tree is closed right now. Pick a day to plan it for when it's open.", and offers "Swap Boston Common Holiday Tree".
  - At 12:00 it says Yvonne's is closed.
  - The page also says "Hours checked Nov 20".
  - At 19:00 this walk is the second card in the list.
  - Shots: B-tree-lights-to-yvonnes-190.png and B-tree-lights-to-yvonnes-190-page.png.
- **Cause** [static]: public/routes.json:23481. The tree stop uses the Visitor Information Center's place id (`ChIJF3rvYGt444kR84UIiW8PNN0`) and its hours, 08:30–16:45. Freedom Trail Lite's stop with the same place id (routes.json:1358) now says 06:00–23:30. The two have disagreed since 8c26be8, whose check compared names, not place ids.
- **Impact:** the walk runs only from 3 Dec to 3 Jan, is tagged Date night and Late night, and is marked as a hero walk. Every evening, people are told its centrepiece is closed and offered a swap. This was there before the branch, so production probably shows it now; I didn't check production.
- **Direction:** give the tree the park's hours, or treat it as an outdoor stop with no hours. Add a unit check that one place id never has two different sets of hours. The researcher should find out whether the tree's lighting schedule matters.

**M2. A past walk whose walk no longer exists can't be opened from Profile; tapping it does nothing.** Defect. The pattern existed before this branch, but P3-1's fix makes it newly reachable.
- **To reproduce** [probe-mock A1, A2]:
  1. As a guest, save your version of Esplanade, walk it to the finish, then Delete walk.
  2. Open Profile → Activity and tap "Esplanade Sunset Loop, your version".
  3. Nothing happens and Profile stays open (A1-profile-kept-entry.png, A1-after-tap-kept-entry.png).
  - The area link under Your Boston does nothing either.
  - A finished Pick a place walk behaves the same after any reload.
- **Cause:** `openWalk` returns false when the id isn't among the current walks (app/page.jsx:1399), and Profile ignores that (app/profile.jsx:592 and :132, through app/page.jsx:2215).
- **Impact:** nothing is lost, so decision 10 holds, but the control does nothing. Walk it again and Remove from your history are out of reach for these entries. The only way to remove one is "Delete my walk history", which removes everything.
- **Direction:** open a simple past-walk view built from the stored record (title, date, path, number of stops, Remove), or show the entry as plain text with its own Remove.

**M3. On Profile at 320 px wide with 200% text, this month's bar and the activity stats are cut off.** Accessibility defect: fails WCAG 1.4.10 / 1.4.4 at the project's own 320 px / 200% bar (R14). It existed before this branch, and the engineer disclosed it.
- **To reproduce** [probe-mock K2]: seed 5 past walks, set 320×568 with 200% text, open Profile.
  - The "Dec" bar runs from 307 to 354 px.
  - The activity card runs from 16 to 366 px: the "#1" badge is at 304–351 and "Walking 1 h 0 min" at 254–351.
  - The page's scroll width stays at 320, so the cut-off parts can't be scrolled to.
  - Shots: K2-monthchart.png and K2-feedlist.png.
- This range changed only `.profile-grid` and `.profile-avatar-picker` [static diff]. I didn't render 5c0fa02 to confirm the cut-off was there before.
- **Impact:** at large text you can't read this month's bar, the only one with walks in it, or how long the walk took.
- **Direction:** let the chart's bars shrink or scroll inside the chart, and let the stats row wrap.

### Low

**L1. A slow account link takes over after the person has moved on.**
- **Setup** [probe-mock E1–E3]: an account on a fresh browser opens `?walk=custom:<id>`, with the account's data held back for 5 s.
- **While it waits:** the list shows with no sign a link is pending (E1-waiting.png).
- **If the person opens Esplanade first** (about 2.7 s in), the app jumps to the linked walk once the data arrives (E2).
- **If they start a walk:** "Your walk is still on. Tap End to stop it." appears unprompted once the data arrives (E3-after-pull.png).
- **Direction:** show a quiet "Opening your walk link…" status, and drop the pending link once the person opens or starts something else.

**L2. Freedom Trail Lite's "Boston Common" stop still points at the visitor centre's Google place.**
- **Where:** routes.json:1358, type `tourist_information_center`, "139 Tremont St".
- **Effect with live Google:** the stop's place card (lib/place-profile.mjs, which reads `regularOpeningHours`) would show the centre's hours and photo. In the evening that contradicts the walk page, which says the Common is open.
- **Status:** the engineer disclosed it. I didn't test it, because that needs live Google.
- **Direction:** point the stop at the park's own place. That takes one live lookup, so it needs approval.

**L3. "X is closed right now" also shows when X is open now but will be shut by the time you get there.**
- **Example:** Tree Lights at 16:00. The data has the tree open until 16:45, but the page says "closed right now".
- **Cause:** the check is about arrival time (comment at app/plan-detail.jsx:553), while the wording at :570 says "now".
- **Status:** existed before this branch and is unchanged here; R4 is about telling the truth on hours.
- **Direction:** "X will be closed by the time you get there".

**L4. A past walk's page and its confirm don't say which time you walked it.**
- **Setup** [probe-mock K1]: two Esplanade walks, Dec 12 and Dec 5.
- **What the person sees:** both Activity buttons are named "Esplanade Sunset Loop", and the page looks like the catalogue walk's page. The confirm says "Remove this walk from your history? This can't be undone."
- **What happens:** the result is right (only Dec 12 is removed), but the person can't tell which entry they are removing.
- **Direction:** see the polish table below.

**L5. The page says "Hours checked Nov 20" for hours that were re-sourced on 19 Dec.** This understates how fresh they are (close to opinion). Park stops could name the city rule as their source.

**L6. Test hygiene: walk.spec:156 builds its "Saturday 07:00 / 22:00" times as PAGE_NOW plus or minus hours.** The titles are only true while PAGE_NOW is noon, which explains two of the failures at other page times. Build those times from the pinned Saturday's date at a fixed Boston hour.

### Opinion (taste unless marked)
- **O1.** A logged walk's page leads with a solid red "Delete walk" beside Modify and has no Walk it again (J3-logged-walk.png). The engineer disclosed this. It doesn't match P3-4's quiet outlined Remove.
- **O2.** DESIGN.md still says the main action is "Start walk", but past walks now say "Walk it again" (the lead's call). The doc is out of date.
- **O3.** Opening a walk from Profile by keyboard leaves focus on the page body instead of the walk. It existed before this branch (M8). For keyboard users this is a defect, not taste.
- **O4.** Axe flags the map's stop pins as too small to tap (WCAG 2.2 AA 2.5.8). This existed before this branch; the suite checks against WCAG 2.1, so it doesn't catch it.
- **Positive:** the sheet now settles once and leaves the person's own scroll alone [probe-mock M1, synthesised touch].
  - A touch scroll started 80 ms after opening a walk is kept: the scroll position went 107 → 195 → 316 over the next 1.5 s and wasn't pulled back.
  - A scroll started 1.5 s after opening is kept too.

**Interaction polish** (taste, not defects; reviewed with the emil-design-eng skill):

| Before | After | Why |
|---|---|---|
| A past walk's page looks like the catalogue walk's; the confirm asks "Remove this walk from your history?" | Add one line under the details: "You walked this Dec 12 · 1.5 mi". Confirm: "Remove your Dec 12 walk from your history?" | Says which walk you're removing when the same route is in your history more than once |
| An Activity entry whose walk no longer exists is a button that does nothing | A small past-walk view built from the stored record, or plain text with its own Remove | A control that does nothing reads as broken |
| A logged walk's page has a solid red "Delete walk" as its biggest control | A quiet outlined "Delete walk" in the footer, like "Remove from your history" | A destructive action shouldn't look like the main one |
| A pending account link shows the list with no sign | A quiet "Opening your walk link…" status, dropped once the person picks something else | Never override what the person chose later |
| "X is closed right now" when the check is about arrival | "X will be closed by the time you get there" | Opening-hours wording should say what was actually checked |

**Impeccable (design-quality skill).**
- **How I ran it:** in reduced form. The project has no PRODUCT.md, and as a subagent I can't ask questions, so I skipped its interview steps and worked from the brief. I saved nothing to its storage, since this role is read-only.
- **Detector on the six changed source files:** nothing found.
- **Scan of the rendered walk page at 390×844:** one "cream-palette" warning on the existing page background, which this range didn't change.
- **Scan of the list at 320×568:** nothing found.
- **Caveat:** a clean detector run doesn't prove good design. The findings above come from using the app.

## 3. The two open questions, judged on the evidence

**Boston Common's opening hours: the evidence supports 06:00–23:30.**
- **The rule:** the City of Boston park rules (§1(f)) close parks from 23:30 to 06:00, apart from passing through on the paths [web, read 19 Dec]. So 06:00–23:30 is right for an outdoor stop where a trail starts, and the app's message at 23:45 is accurate.
- **Still wrong:** the stop points at the visitor centre's Google place (L2), and the Holiday Tree, also on the Common, still has the centre's hours (M1).
- **Recommendation:** use the park's hours for every stop on the Common, and switch the place id to the park.

**A cap on list-card photos per page load.**
- **Ceiling:** the cap keeps one page load under $0.30 at every time I tried: at most 12 place-details calls and 12 photos, about $0.288 at the meter's prices.
- **Reloads:** the cap (`cardCovers`, app/route-list.jsx:370) and the photo caches (in-memory, lib/place-profile.mjs:19, :94, :101) both reset on reload. Each reload of the list can therefore cost up to about $0.29 again.
- **Long scrolls:** cards past the 12th keep their drawn sketch, so a long list mixes photos and sketches.
- **Verdict:** acceptable for now. If the founder means per browser tab rather than per page load, the count could be kept in sessionStorage. That stores only a number, not Google content; after a reload, cards would then show sketches.

## 4. Commands and their results
- **Copy:** `git archive f66ac51` into my scratch folder, with node_modules cloned as described above.
- **`npm test`:** 302/302 and hooks 7/7, exit 0 (logs/npmtest.log).
- **e2e (`E2E_PORT=3521`, from my copy):** 167/167 in 2.5 min (logs/e2e-pinned.log).
- **Other page times:** as in the table above (logs/run-clock.out, logs/e2e-clock-*.log).
- **Probes A to M (probes/*.spec.mjs) against my own server on :3523:**
  - **Axe** (WCAG 2.0, 2.1 and 2.2, levels A and AA), on the new states in light and dark: no violations apart from the older stop-pin size issue.
  - **Google calls for a reload followed by Resume:** link, suggested and catalogue walks each make one place-details call, one photo and one route. Unchanged since pass 3.
- **Impeccable detector:** as above (logs/detect-*.json).
- **Production** [prod-read]: one query, `pg_get_constraintdef` on walk_events' check constraints. No table rows read, nothing written.
- **The sync branch:** a read-only `git show feat/p0-sync:lib/analytics.mjs`, run from the main repo, not the Routable-sync worktree.
  - Its walk-id pattern sends `custom:<uuid>` as it is and hashes `preview:<uuid>`.
  - The new ids carry no time of day and need no change on that branch.
- **Cleanup:**
  - The worktree is still at f66ac51 with a clean status.
  - My :3523 server and the suite's :3521 server are stopped.
  - I didn't touch :3000.

## 5. Privacy, sync and billing
- **Privacy is better than before:**
  - Ids no longer carry the time of day (the leak pass 3 flagged).
  - The link-failure lines use fixed wording.
  - `removed` syncs ids only.
- **Sync:**
  - Past walks are now filtered by their own id, so deleting a saved walk on one device no longer erases its past walks on every device (P3-1).
  - `removed` keeps its 500-entry limit, as before.
  - I checked accounts against the fake Supabase only.
- **Billing:**
  - The list's cost ceiling holds per page load at all five times.
  - A reload followed by Resume is still 3 calls.
  - Reloading the list can bill again (§3).
  - My dev server log shows no Google addresses; every call went through the mock and its meter.

## 6. Scores (Super Plan §7, for this branch)

| Dimension | Score | Evidence | What would raise it |
|---|---|---|---|
| Reliability and control | 3 | 302/302 + 7/7. 167/167 at the pinned time and Monday noon. Failures at other times come only from the tests' clock assumptions. P3-1, P3-5 and D6 are fixed and tested. Walk it again records a new walk and keeps the old one (J2) | M2 and L1. Evening tests at fixed Boston times (L6) |
| Accessibility and legibility | 3 | Axe finds nothing on the changed states, light and dark, at 320 px / 200% (the stop-pin size issue predates this branch). K1 clear at three sizes. Focus after delete lands on the heading. Link note contrast about 5.9:1 and 11:1 | M3 (Profile cut off at 320/200%). O3 (focus lost when opening from Profile) |
| Visual excellence and consistency | 3 | Past and saved walk pages now differ by their actions. Remove is quiet. The desktop confirm is clear of the bar. Titles wrap at 200% | O1 (logged walk's red main button), L4 (no date on past walks), O2 (DESIGN.md) |
| Relevance and decision quality | 2 | Freedom Trail Lite can start any time from 06:00 to 23:30 and is truthful at 23:45. Walk it again brings back the return step. Suggested walks get the right origin | M1 (the season's hero walk calls a stop closed at every hour). L3 |
| Emotional clarity and user agency | 3 | Deleting a walk loses nothing the person made (guest and account). Delete says what it deletes. A failed link is reported where the person is | M2, L1, L4 |
| Privacy, cost and performance | 3 | At most $0.288 per page load at five times. Resume is 3 calls. No time-based ids. Production untouched apart from one read | The decision on per-session photo caps. L2 needs a live check. Performance not profiled |

## 7. Priorities and next steps
1. Merge f66ac51.
2. Before the next deploy, fix M1: one data change plus a place-id consistency check. The season ends 3 Jan.
3. In the next fix pass: M2, M3, L1, L3, L4, and update DESIGN.md (O2).
4. Only if live Google is approved: L2.

## 8. Decisions for the user (one line each)
1. Use the city's park hours (06:00–23:30) for every stop on Boston Common, including the Holiday Tree? I recommend yes.
2. Allow one live Google lookup so Freedom Trail Lite's first stop points at the park instead of the visitor centre?
3. Cap list-card photos per page load (each reload can cost about $0.29 again) or per browser tab (after a reload, cards show sketches)?
4. Should a past walk whose walk no longer exists still open a simple past-walk page? I recommend yes.

## 9. What I couldn't test
- **Live Google** (not approved): the Freedom Trail Lite place card's hours, real photo prices and counts, and the tree's lighting schedule.
- **Real Supabase on two devices:** deletions syncing alongside kept past walks across devices.
- **iOS Safari, which has no scroll-end event, and real touch:** I used Chromium with synthesised touch only.
- **Screen readers:** I ran axe and keyboard checks only.
- **Performance profiling.**
- **The Profile cut-off at 5c0fa02:** I didn't render it to confirm M3 predates this branch.
- **Pass 3's two opinions:** not re-measured.

## Files
- **Probes:** /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass4/src/probes/
- **Playwright config:** /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass4/src/pw.review4.config.mjs
- **Clock runner:** /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass4/run-clock.sh
- **Logs:** /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass4/logs/
- **Screenshots:** /private/tmp/claude-501/s/177148314660/scratchpad/review-p0-pass4/shots/
- **Code and data cited** (line numbers as at f66ac51), under /Users/poklacki/bostonhacks/Routable-p0-fixes/:
  - app/page.jsx:1399 and :2215
  - app/profile.jsx:592 and :132
  - app/plan-detail.jsx:553 and :570
  - app/route-list.jsx:370
  - lib/place-profile.mjs:19, :94 and :101
  - public/routes.json:1358 and :23481
- The scratch copy, including the node_modules clone and the .next build folders, is left in place for re-runs.

**Skipped:** live Google, real devices and real Supabase. I also didn't check production's routes.json or render 5c0fa02 for M3.

**Risk:** the M1 holiday walk is probably wrong in production already, and stays wrong every evening until the data fix deploys. Its season ends 3 Jan.
