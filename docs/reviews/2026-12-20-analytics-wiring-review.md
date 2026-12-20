# Review: R11 analytics wiring, feat/p0-sync a9f9b73..fcb3de6

Reviewed by the critical reviewer (independent, read-only) on 20 Dec 2026. Paths are relative to the feat/p0-sync checkout.

How each result was obtained:
- **mocked**: run here, either with `npm test` or against my own dev server on :3401. That server had analytics on and mock Google. The repo's fake Supabase answered on the page, ontheway.one was mapped to 127.0.0.1, and every other host was blocked. No request left the machine.
- **read**: from reading the code or a spec, not run.

Nothing in this review is live, device or human.

## Verdict

**Not ready for an internal deploy with analytics on.**

The mechanics hold up in the mocked runs:
- Nothing is sent until the first-launch line has been on screen for a second.
- The queue, the erase-and-retry, sign-out and the once-per-load `app_opened` all behave.
- Only allowed fields leave the browser, and event ids carry no time of day.
- No Google call is added.

What doesn't hold up is what several numbers mean, and that is the reason R11 exists. Two decision metrics would be wrong from the first day (M1, M2), and the gate's social row can be skewed (S3). Data recorded wrongly can't be corrected later.

**Go when all of these are done:**
1. M1 and M2 are fixed, each with the per-start-surface e2e check that the foundation spec's F13 already requires.
2. Those fixes land before m2 is applied. S3 may need a new `origin` value: that is one file to edit now and a migration after m2.
3. m2 is applied before any deploy of this branch, with analytics on or off (S2).
4. The planned real-iPhone check includes a return after 30 minutes (S1).

## Findings

### Blocker

None that stops deploying with analytics off, apart from the deploy order in S2. M1 and M2 block switching analytics on.

### Must fix before analytics is switched on

**M1. `walk_started` never carries `prompt`, so starts the app prompted are counted as self-prompted.** Defect.
- **Where:** app/page.jsx:1634-1637 builds the start event from `walk_session`, `source_kind`, `origin`, `ms_since_open` and `walk_id`. Nothing in the app ever sets `prompt`.
  - The views classify a cue as `app` only when `prompt` is set (supabase/migrations/20261219190100_analytics_events.sql:384-405).
  - `north_star_30d_self_only` keeps only second walks whose cue is `self` (line 477).
- **Repro (mocked, pw/b-prompt.mjs):**
  - Next up: open a walk, Pick a day, choose today at 3 pm, Save the day, All walks, tap the Next up card, Start walk. Recorded: `prompt_acted {next_up, list}`, then `walk_started {origin: today}` with no `prompt`.
  - From here: Finish, From here, Start walk. Recorded: `prompt_acted {finish_suggestion}`, then `walk_started {origin: from_here}` with no `prompt`.
- **Impact:**
  - The `app` cue never occurs.
  - The decided "self-prompted only" north star counts Next up and From here starts as unprompted, so it is inflated. The foundation spec warns about exactly this in F13 (line 509).
  - The e2e check that F13 makes "part of the client build" is missing. e2e/usage.spec.mjs asserts `prompt_shown` and `prompt_acted`, never `walk_started.prompt`.
- **Suggested direction:** keep a ref of the acted-on prompt, set where Next up and From here open the walk and cleared by any other open. Pass it on `walk_started`, and add the per-surface e2e check.

**M2. Recommendation acceptance divides counts from different surfaces, and counts suggestions nobody saw.** Defect, plus decision 2.
- **Where:**
  - `suggestions_shown` is recorded only for Right now (app/route-list.jsx:82). Right now picks open with source `discover` (app/page.jsx:2298).
  - The numerator counts only `walk_opened.source = 'suggestion'` (migration line 568).
  - `suggestion` opens come from Near me, Pick a place and the start card's popular walks (page.jsx:668 and 2307, read). None of those surfaces records `suggestions_shown`.
  - The spec puts `suggestions_shown` on Right now, Near me and Pick a place (foundation spec line 409). The wiring plan (line 47) lists places-catalog too, which the wiring doesn't touch.
- **Repro (mocked, pw/c-suggest.mjs):**
  - Pick a place: type "Boston Common", choose it; three "To …" suggestions are on screen. Open one and start it. Recorded: only `suggestions_shown {right_now, 2}` (from the list behind it), then `walk_opened {source: suggestion}`.
  - Right now: open a pick and start it. Recorded: `suggestions_shown {right_now, 2}`, then `walk_opened {source: discover}`, which is not in the numerator.
- **Second cause (mocked, pw/g-flash.mjs):**
  - A new browser opening `/?walk=esplanade-sunset-loop` paints the list and Right now for 2 frames (about 18 ms) before the walk replaces them.
  - It still records `suggestions_shown {right_now, 2}` and `walks_browsed {list}`. The link handler (page.jsx:826-840) opens the walk in an effect after the list has mounted.
  - So every walk-link visitor adds suggestions and a browse that never happened.
- **Impact:** the H1 ratio divides counts from unrelated surfaces, and link traffic drags it down. It is not fit for a decision.
- **Suggested direction:**
  - Record `suggestions_shown` where Near me and Pick a place show results. `surface` has no value list in the allowlist, so this needs no migration.
  - Decide what Right now counts as (decision 2). The view change is one file until m2 is applied.
  - Record "shown" only when the surface is really on screen, for example with an observer like the line's.

### Should fix

**S1. A return after 30 minutes starts a new session but records no `app_opened`.** Defect.
- **Where:**
  - lib/analytics.mjs:345 resets the session and the once-per-open set on such a return.
  - `app_opened` is recorded only in AuthGate's first effect (app/auth-gate.jsx:60), once per page load.
  - The spec says a session is a new app open, including "a return after 30 minutes hidden" (line 196), and `app_opened` is once per session (line 211).
  - `walks_browsed`, `suggestions_shown` and Next up's `prompt_shown` aren't recorded again either, because their effects don't re-run.
- **Repro (mocked, pw/a-return.mjs):** load the app and browse. Hide the page, move the clock 45 minutes, show the page, then open and start a walk.
  - Session 1: `app_opened`, `suggestions_shown`, `walks_browsed`, `api_usage`.
  - Session 2: `walk_opened`, `walk_started`, and no `app_opened`.
- **Impact:**
  - iPhone tabs and home-screen apps usually come back without a reload, so returns will be undercounted.
  - Some sessions will have a start but no open, which skews per-session H1 reads. Activation and decision time are not affected.
  - The unit test "a return after 30 minutes is a new app open" calls `trackOnce` itself, so it passes even though the app never records that open.
- **Suggested direction:** record `app_opened` on that return, let the once-per-open surfaces record again, and add a browser test that uses the page clock.

**S2. With analytics off, a history delete still calls the erase, and if the server has no erase function it shows a false failure and keeps retrying.** Defect, plus a deploy-order rule.
- **Where:**
  - `forget()` (lib/analytics.mjs:388-394) doesn't check `enabled()`. Any account, or guest with a session, therefore calls `forget_my_analytics` when deleting history.
  - The confirm step always adds "It also deletes the usage data sent about you so far." (app/profile.jsx:646).
- **How I tested it (mocked):**
  - In the browser (pw/f-offbuild.mjs), usage data was disallowed through the host check. The off build fails the same `analyticsAllowed()` check, just earlier.
  - A unit probe (probe/offbuild-erase.mjs) set `enabled` to false and got the same result.
- **Repro:** sign in. Profile shows "Usage data: Not sent". Delete my walk history.
  - With the erase function answering 404, as it would in production today (PROGRESS.md says production has no m1 or m2 objects; I did not query production):
    - The notice reads: "…deleted from your account and this browser. Your usage data couldn’t be deleted just now, so ontheway tries again whenever you’re signed in here."
    - 5 erase requests went out across 3 online events and a reload, and the owed erase survived the reload.
    - Screenshot: shots/f-offpath-delete-404.png.
  - With the function answering 200: 1 request and no extra sentence.
- **Impact:**
  - The claim in commit dccbb6c, that an analytics-off build sends nothing, is not true for deletes, and its e2e test doesn't cover deleting.
  - If this branch ships with analytics off before m2 is applied, every signed-in history delete ends with a sentence about usage data the row says was never sent, and the client asks again at every start.
  - The quality engineer's uncommitted e2e/qa-analytics-edges.spec.mjs:229-232 accepts the erase as "the person's own request". The team currently holds two different rules.
- **Suggested direction:**
  - Decide the rule (decision 1).
  - Treat a missing function (404) as nothing to erase.
  - Show the usage-data sentence in the confirm only when usage data could have been sent.
  - Until then: apply m2 before any deploy of this branch.

**S3. A walk made in the editor starts with the origin of whichever walk was opened before it.** Defect; needs decision 3.
- **Where:**
  - `createWalk` (page.jsx:2010-2045) opens the saved walk with `changeRoute`, not `openWalk`, and never sets `walkOrigin`. `walk_started` then reads the old value (line 1634).
  - This goes against the rule written at line 668 (P3-8): a walk's origin is never "the walk opened before it".
  - Going Forward through history reopens a walk as `catalogue` (lines 2132 and 2151-2154, read).
- **Repro (mocked, pw/d-origin.mjs and pw/l-reload.mjs):** open a walk link, tap Modify, remove a stop, Save walk, Start walk.
  - Recorded: `walk_started {origin: link, source_kind: custom}`.
  - Starting from the catalogue instead gives `origin: catalogue`.
  - Reload the made walk first and the same start reads `origin: saved`.
- **Impact:**
  - Walks people made themselves can land in the gate's "from a link or the feed" row and in the social cue.
  - The same start gets a different origin depending on whether the page was reloaded.
- **Suggested direction:** set the origin when the editor saves. A new value has to go into the allowlist and m2 while m2 is still unapplied.

### Can wait

- **C1. `history_delete_opened` never survives a completed delete.** It is erased along with the history, so the open-to-delete funnel only ever shows cancels. Its scope also comes from `savedToAccount` (profile.jsx:659), while `history_deleted` uses `signedIn` (page.jsx:2396). (read; the request order was mocked in pw/e-delete.mjs)
- **C2. `history_deleted` carries the counts of what was just erased.** It is sent after the erase with the number of walks and photos deleted (mocked: `{account, walks: 1, photos: 2}`). That follows the spec; dropping the counts is a taste call (decision 5).
- **C3. `error_shown` is recorded at 4 of the 20 `friendlyError` sites** (page.jsx:705, 925, 1441, 1993). Not covered: Feed share and upload, Log a past walk (including "Couldn’t start the walk"), loading places, and Profile save and sign-out. The Usage row tells people errors are sent. (read)
- **C4. Two events are thinner than planned.** `saved` is not recorded for "Add to a list", only for copies and hearts (page.jsx:1653 and 2252), although the plan says "plus hearts and lists". `walks_browsed` covers only the list. (read)
- **C5. Reloading a walk you made records `walk_opened {saved}`;** reloading a catalogue walk records nothing. (mocked)
- **C6. The old walk log.**
  - lib/sync.mjs still has the walk-log outbox (`walkEvent` at line 330, `flushWalkEvents` at 213). Wiring the sync client as it stands would start writing `walk_events` again, ignoring Off.
  - "Download my walks" (lib/profile-sync.mjs:121-128) now exports a walk log that no longer grows. (read)
- **C7. Commit 9 changes guest sessions outside analytics.**
  - A walk start no longer creates an anonymous session. With analytics on and the line seen, the analytics flush creates one at start (mocked, pw/i-guest.mjs); otherwise none is created. That lowers cost.
  - Side effect: a guest who only came by link and then walked no longer skips Welcome on their next visit, because auth-gate.jsx:101 relies on the anonymous session (decision 4).
- **C8. Delete drops unsent events before deleting the walks.** If the walk delete then fails ("nothing was deleted"), those events are lost anyway. Usage data only. (read)
- **C9. Closing the line on a wide window snaps the panel up by about 101 px in one frame,** after the 150 ms fade. On a phone the content stays put (442 px before, 443 after). Taste. (mocked, pw/n-close.mjs)
- **C10. At 320 px with 200% text, a new visitor coming through Welcome never sees the line on the list.**
  - The list opens 823 px down, because Welcome's scroll position is kept. That predates this work and the e2e notes it.
  - The line waits above the window, and nothing is sent until the visitor opens a walk.
  - This is safe for consent, but visitors who only browse at that size are never counted. (mocked)
- **Opinion.** On a shared walk's page, the line sits above "All walks" and the walk title, so the first thing a friend's link shows is a data notice. This placement was approved; worth looking at on the iPhone.
- **Outside the range.** axe reports `page-has-heading-one` on a walk page. It is a best-practice rule, not WCAG, and this work didn't introduce it.

## What I verified myself

**Tests (mocked):** `npm test` passed 676/676, and the hooks passed 7/7. This includes the SQL suites on PGlite.

**Browser (mocked; headless Chromium with Playwright 1.66, own server on :3401):**
- **What leaves the browser:** only `{events}`. Each event has these fields: event_id, install_id, session_id, seq, name, props, occurred_on, app_version, internal, tester.
  - Event ids decode to midnight (00:00 UTC), so no time of day.
  - Visitor batches carry only the publishable key.
  - The erase sends `p_install` with the account's token.
  - A malformed tester code is refused and removed from the address bar.
  - No other host was contacted.
- **Consent:**
  - Nothing is queued for sending or sent before the line has been seen for a second, whether arriving at the list or on a walk link.
  - A guest's session is created only after that point.
- **`app_opened`:** recorded once per page load, signed in as well, even though the planner remounts.
- **Delete request order:** photo URL signing, then the walk log delete, then `profile_state`, then `forget_my_analytics`, then `log_events`.
- **Accessibility:**
  - axe found 0 issues on the line and on the open row, in light and dark.
  - Tab order: sheet handle, "See what’s sent", "Close", "Walking with", "Near me".
  - Closing the line with the keyboard moves focus to the "Find a walk" heading.
  - The row reads "Usage data On". On/Off are toggle buttons that report pressed, and the state sentence is a status.
- **Screenshots:** light and dark, 390 px, 320 px at 200% text, and 1280 px.
- **impeccable detector** (on the rendered pages): 2 flags, both for the existing palette (cream background; a cyan gradient on the Profile header). Neither is in the new UI.

**Read:**
- The full diff and the specs.
- `walk_sessions` takes one row per walk session, and duplicate event ids are ignored by the server.
- `api_usage` reports only the calls made since its last report.

## What I couldn't test, and why

- **Real iPhone (device):** a return after 30 minutes, whether `pagehide` gets through, Dynamic Type, and VoiceOver. This needs the iPhone check that is already planned.
- **Production (live):** whether m2 exists there, grants, how the views behave on real rows, and Supabase's real answer to a missing function (I assumed 404). I didn't query production. A select-only check after m2 is applied would settle these.
- **The Playwright suite:** that is the quality engineer's lane. I read its tests but didn't run them, so sign-in, offline replay and the AC-39 sizes are read, not run.
- **Real Google spend:** only mock calls were counted.
- **People reading the line (human):** no first-time users read it.

## Scores (Super Plan §7, for the R11 wiring only)

| Dimension | Score | Evidence | What would raise it |
|---|---|---|---|
| Reliability and control | 2 | The consent gate, queue, erase retry and once-per-load open all work (mocked). Against it: S1 and S2. | S1 and S2 fixed, a browser test for the return, the iPhone check |
| Accessibility and legibility | 3 | axe clean in light and dark, sensible keyboard order and focus, fits at 320 px with 200% text (mocked). VoiceOver not tested. | A VoiceOver pass on an iPhone |
| Visual excellence and consistency | 3 | House type, colour roles and the Appearance switch reused; dark mode correct. Against it: C9. | Smooth the collapse; a look on the device |
| Relevance and decision quality | 1 | M1, M2, S1 and S3 all reproduce; the self-prompted north star, recommendation acceptance, sessions and the gate's social row would all be wrong | M1, M2 and S3 fixed with per-surface e2e before m2; S1 fixed |
| Emotional clarity and user agency | 3 | Plain line, one tap to see what's sent, honest On/Off sentence, delete also erases usage data. Against it: S2's contradiction. Not tested with people. | S2's copy fixed; a first-time user reading the line |
| Privacy, cost and performance | 3 | Only allowed fields leave, ids are day-only, keys and tokens are correct, no Google calls added, no guest session unless analytics is on and the line was seen. Against it: S2 and C2. Grants and spend not tested. | S2 decided; a select-only check of grants after m2 |

## Decisions for the user

1. Should a history delete ask the server to erase usage data when this browser never sent any (analytics-off build, Off, or not allowed here)?
2. Does a Right now pick count as a recommendation in recommendation acceptance?
3. What `origin` should a walk made in the editor have: a new value, or the origin of the walk it was modified from?
4. With usage data off, is it fine that a guest who only came by link and walked sees Welcome again on their next visit?
5. Should the deletion record keep the counts of walks and photos it erased?

## Housekeeping

- My server on :3401 and the browser processes I started are stopped.
- The checkout is unchanged: HEAD is fcb3de6, and the only untracked files are the quality engineer's three e2e specs. The `.next-review` folder from the brief's server command is still there; git ignores it.
- Throwaway scripts are in /private/tmp/claude-501/s/189997467184/scratchpad/pw/ and screenshots in /private/tmp/claude-501/s/189997467184/scratchpad/shots/. Both are temporary.
- I didn't save impeccable's audit report, because it writes into the project. I didn't run the emil-design-eng checklist either; I measured the motion instead.

Skipped: real iPhone, production, the Playwright suite and live Google. The one risk to act on before any deploy of this branch, on or off, is the deploy order in S2.
