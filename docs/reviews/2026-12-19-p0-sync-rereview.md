<!-- Independent re-review by routable-critical-reviewer, committed verbatim by the lead on 2026-12-19. Its scripts and outputs are in the session scratch folder review-specs-pass2/ (run-all.sh re-runs them). -->

# Re-review of `feat/p0-sync` 8633480..9895657: the SQL fixes and the revised specs (19 Dec 2026)

**Reviewer:** routable-critical-reviewer. I started from a fresh context and changed nothing.

**What I reviewed**
- The 10 commits in `8633480..9895657`:
  - the two migrations;
  - the SQL test suites;
  - the revised sync and analytics specs.
- Repo paths below are relative to `/Users/poklacki/bostonhacks/Routable-sync` at `9895657`.

**What I judged against**
- R1.7 and R11 (with H1–H6).
- The earlier review's F1–F23 and O1–O3, each against its own evidence.
- The fixed inputs, which I don't re-argue:
  - the founder's decisions 12 and 15 (D2, D3, D4, D7);
  - the lead's O1, D5, D6, F11 and O2;
  - section 14 of the walking-bar spec.

**Engine and access**
- Every SQL check ran on PGlite 0.3.16, which reports PostgreSQL 17.5. Production runs 17.12.
- On production I ran two read-only SELECTs: aggregate counts and policy names. No personal data.
- The worktree is untouched: `git status` is empty and HEAD is still 9895657.
- I ran the repo's suites on a `git archive 9895657` export.
- Scripts and outputs are in `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass2/`. `run-all.sh` there re-runs everything.

## Verdict

**m1 (`20261219190000_profile_items.sql`) on production: yes, with one check added to the dry run (F36).**
- F1, F2 and F10 are fixed, each with a test that fails on 8633480 and passes now.
- It can be applied on its own:
  - it doesn't depend on m2;
  - for today's app it changes nothing except the photo-path trigger;
  - that trigger matches the upload path on `main`, `feat/phase1-engagement`, `fix/p0-integrity` and `feat/p0-sync` (`${userId}/${activityId}/…` in `lib/log-excursion.mjs`).
- F17 (two sessions at once, untested) still has to be closed, but it gates the sync client's deploy, not m1.

**m2 (`20261219190100_analytics_events.sql`): no, not as written. Yes once the SQL parts of F24–F28 and F30–F32 are in the same file, each with a failing-first test.**
- It isn't applied yet, so this is one more edit, not a second migration.
- Applying it early gains nothing, because no analytics client exists.
- It would also stamp definitions that give wrong answers as "v1 2026-12-19 (decided)" in production.

**Switching analytics on for the pilot: no. Yes after three things:**
1. The m2 fixes above.
2. The client spec covers:
   - F27's device part;
   - F34;
   - F26(a) and (b);
   - the first item of F39;
   - F33: tester accounts or a way to re-enter the code, plus a check on a real iPhone.
3. A dry run of the gate on seeded tester timelines, with the expected rows written down first (O7).

**What changed since the last review**
- The write paths are much harder to abuse:
  - guests can't write items;
  - batches and accounts are capped;
  - each bad field fails only its own item or event;
  - no time of day gets through;
  - an attacker's own new photo rows can't point at someone else's files.
- The decided views exist.

**What's still wrong:** the pilot's measurements, more than security.
- The 31 January gate can report a false "yes":
  - a team prompt is missed when the start doesn't carry the tester code (F25);
  - the same friend's walk counts as "different" (F26).
- It can also miss real returns (F27, F33).
- Activation and social conversion read about 0 for guests (F24).
- During O2, "Delete my walk history" doesn't stop another device's late events (F28).

## Earlier findings, checked against their own evidence

| # | Status | Evidence from this pass |
|---|---|---|
| F1: guest reads and deletes others' photos | **Met for new rows.** Residual: F36 | The ported tests "F1" and "F1 replayed" pass here and fail on 8633480. `rerun-attack-storage`: rows planted *before* m1 still allow 2 of 2 reads and 2 deletes after it. Production: 1 photo row, 0 that would fail the rule |
| F2: unbounded writes | **Met as scoped.** Residual: F35 | `f2-exhaust-v2`: the guest's 12.7 MB call is refused (42501). An account's 12.7 MB call is refused ("Send at most 600 KB at once."). An account stops at about 10 MB (82 items applied, 18 refused). The `log_events` caps (2,000 per session, 1,000 per install) are tested |
| F3: visitor cap | **Partly met** | `f3-cap-v2`: a call at the cap takes 10–23 ms (it was 937–941 ms) and returns `capped:100` (it was `ignored:100`). Not addressed: a script with no session still adds 31.3–31.5 MB a day |
| F4: invented people | **Partly met** | With the anon key, S4 is now 0/0 (it was 5/5), and the gate's enrolled line works from the roster. Still open: free guest sessions invent people (F30), and other metrics need no session at all (F31) |
| F5: variants and gate | **Met as a structure.** New gate defects: F25, F26 | `metrics.test.mjs` passes 10/10. `walk_sessions` carries `walk_id`. Every comment reads "v1 2026-12-19 (decided)". The memo has the decided rules |
| F6: shared browser | **Partly met** | S5: A is no longer credited (it was "A succeeded"). S7: only "harbor" moves (both did). `rerun-erasure-vs-attribution` is consistent. Still open: the device part (F34), and the guest cleanup brings the problem back (F32) |
| F7: erasure leftovers | **Partly met** | (a) Once the sync client ships, a late flush is ignored (2 ignored; it was 2 inserted). During O2 it is inserted (F28). (b) A guest's events stay the guest's: consistent. (c) The spec's §8.1 calls `forget_my_analytics(install)`. New: F29 |
| F8: time of day in walk ids | **Met** | `rerun-walkid-time`: 2 invalid (2 were inserted before). The F8 test passes. The spec aliases `preview:` and `custom:` ids. Residual in F39 |
| F9: account conversion | **Met in the spec,** not built | §7.1 "check your email"; the founder set up the Gmail SMTP sender (PROGRESS). The manual-linking question is stated as settled (F38) |
| F10: one bad field | **Met** | S10: no call fails whole. Both F10 tests pass here and fail on 8633480 |
| F11: claim clash | **Met in the spec** | §7.2 step 3: plans, ranking and settings take the account's row. `redeem_guest_claim` keeps the account's row |
| F12: censoring gaps | **Partly met** | D4 is built and tested. Safari clearing, Europe travel, the erasure tally and a guest/account split are recorded as not built (§7.2) |
| F13: team prompts, `self` | **Partly met** | `tester_prompts` by code is built. `self` is still the leftover class (recorded). New: F25 |
| F14: file deletion timing | **Met as decided (D6)** | Sync spec §8.1 step 3 |
| F15: sign-out leftovers | **Met in the spec (D5)** | §7.3; the legacy key is deleted after import (§6.2) |
| F16: H1–H6 | **Partly met** | The §7.3 map and the `condition` token are built and tested. The decision rules aren't yet dated by the founder, and the client side of `condition` isn't built |
| F17: two sessions at once | **Not met** (needs approval) | No test with two connections. It blocks the sync client, not m1 |
| F18: install id is the only key | **Met as documented** | S8 is unchanged, by design (spec §4) |
| F19: Europe, internal flag | **Met in the spec** | Both flags are stripped from the address bar. A forwarded original link still enrols or excludes |
| F20, F21, F22 | **Met in the spec** | §1.2, §3, §6 |
| F23: text drift | **Partly met** | The counts now match (115, 45, 46 + 7). New drift: F38 |
| O1 | Adopted | The guard trigger is gone; the revoke test passes |
| O2 | Adopted | It opens F28's window |

**The ported tests really failed first.**
- Against the 8633480 migrations, all 15 ported attack tests fail, and `metrics.test.mjs` can't run there because its views don't exist (`new-tests-on-8633480.out`).
- The walking-bar test fails on 2517734's m2 (26 of 27 pass, `bar-test-on-2517734.out`) and passes at 9895657.

## Before and after (the earlier attacks, re-run)

| Check | 8633480 | 9895657 |
|---|---|---|
| A guest reads and deletes others' photos, rows written after m1 | 2 of 2 read, 2 deleted | refused when the row is written |
| The same, rows planted before m1 is applied | — | still 2 of 2 read, 2 deleted (F36) |
| A guest's 12.7 MB put | 53.1 MB in 4 calls | refused |
| One anon call at the visitor cap | 937–941 ms, `ignored:100` | 10–23 ms, `capped:100` |
| Disk a script with no session adds per day | 30.6 MB | 31.3–31.5 MB |
| Invented walkers, anon key | 5/5 | 0/0 |
| Invented walkers, free guest sessions | — | 5/5 (F30) |
| Shared-browser credit (S5) | A succeeded | A not credited |
| A claim of one walk moves the other walk's analytics (S7) | yes | no |
| Late flush after erasure, sync era | 2 inserted | 2 ignored |
| Late flush after erasure, during O2 (today's delete) | — | 2 inserted (F28) |
| Time of day in walk ids | stored to the millisecond | refused |
| One bad field | the whole call fails | only that item or event |

## New findings, ranked

### High

**F24. Activation and social conversion count one guest as two people, so both read about 0.** *Defect.*
- **Where:**
  - m2 `events_resolved` (lines 239–250): an event without a session resolves to the install, and a guest session's event to the anonymous user.
  - `activation_7d` (354–360) and `social_conversion_14d` (387–395) join by person.
  - Spec §4: guests get their session at walk start.
- **Repro:** `n1-identity-split.mjs`.
  - P1 opens the app with the anon key, then walks as a guest the same day.
  - P2 opens a shared link with the anon key, then walks it as a guest the next day.
  - Result: activation 0/2 and social conversion 0/1. The truth is 2/2 and 1/1.
- **Why the suite passes:** its fixtures write `app_opened` and `share_link_opened` with the walker's own `user_id` (`supabase/tests/analytics.test.mjs:159–164, 189–198`).
- **Impact:**
  - R11 names activation and social conversion as metrics.
  - `social_conversion_14d` is H4's view.
  - With guests as the pilot default, these read as "links don't convert".
- **Fix:**
  - Compute both views per `install_id`, which every event carries: two lines per view.
  - Or resolve an event without a session to the single guest seen on that install when no account is linked.
  - The device should also wait for the auth client's first session before its first flush.
- **Blocks:** switching on.

**F25. The gate misses a team prompt when the start doesn't carry the tester code.** *Defect.*
- **Where:**
  - `walk_sessions.cue` checks `tester_prompts` against the start event's own `tester` (m2 274–277).
  - But a gate unit takes in every person who *ever* carried the code (437–441).
  - The code goes missing from later events when:
    - sign-out clears `rt2:tester` (sync spec §7.3; analytics spec §3, line 215);
    - a tester's second device never opened the personal link.
- **Repro:** `n7-gate-team-prompt.mjs`.
  - A tester with an account walks with the code.
  - The team logs a prompt by code.
  - The next day the tester starts a different walk without the code.
  - The gate shows `started_a_different_walk` = 1; it should be 0.
  - Control: the same start carrying the code is correctly removed.
- **Impact:** a false "yes" on 31 January, where one of ten testers is enough.
- **Fix:**
  - In the gate, check `tester_prompts` against the unit's code.
  - In `walk_sessions`, check against every code the person has carried.
- D5 itself stands; the defect is in the view.
- **Blocks:** switching on.

**F26. What counts as "a different walk" isn't stable.** *Defect.*
- **Repro:** `n12-gate-walk-identity.mjs`. Three cases:
  - **(a) One friend's walk has two ids.** Walked from the link it is `share:<id>`; walked from the saved copy it is `saved:<id>` (`lib/social.mjs:72, 84`). It counts as a different walk: the gate shows 1 finished, 1 different, and the different-route variant succeeds.
  - **(b) A missing `walk_id` counts as different.** `walk_id` is optional in the allowlist, and `is distinct from` treats null as different, so the gate gains one.
  - **(c) The first-day pick is random.** When two walks were completed on the first day, the "first" is chosen by random `walk_session` order. Two identical timelines give `not_yet_observed` for one person and `succeeded_window_open` for the other.
- **Impact:** false or arbitrary results on the gate and on the different-route variant.
- **Fix:**
  - Use one id for a friend's walk: strip `share:` and `saved:` to the share id.
  - Require `walk_id` on `walk_started`.
  - Count a walk as different only if it differs from every walk completed on the first day.
- **Blocks:** switching on.

**F27. A walk started before its guest session exists is dropped (a regression from the F4(a) fix).** *Defect.*
- **Where:**
  - `log_events` refuses walk events without a session as `invalid` (m2 150–152), and the device drops `invalid` events (spec §3).
  - Today's app makes the guest session fire-and-forget at Start and swallows failures (`app/page.jsx:769–773`).
  - The queue flushes at app start, on `visibilitychange` and every 30 s.
  - The migration's own line 149 assumes "a walk always starts a guest session".
- **Repro:** `n6-n8-sessions.mjs`.
  - `walk_started` sent with the anon key: 1 invalid.
  - `walk_ended` sent once the session exists: 1 inserted.
  - `walk_sessions` has 0 rows for that walk.
- **Impact:**
  - A new guest's first walk disappears from every walk metric and from the gate's "finished" count when:
    - it starts offline;
    - or the queue flushes before sign-in completes.
  - Today's `walk_events` log has the same gap: `recordWalkEvent` doesn't retry.
- **Fix:**
  - Return an outcome the device keeps, such as `needs_session`, like `capped`.
  - Hold `walk_*` events on the device until a session exists.
  - Retry the guest sign-in when the phone is back online.
- **Blocks:** switching on.

**F28. During O2, "Delete my walk history" doesn't stop late events (decision 12).** *Defect.*
- **Where:**
  - The F7 backstop reads the reset marker from `profile_items` (m2 143–145).
  - Today's `deleteHistory` (`lib/profile-sync.mjs:135`) writes no marker.
  - Spec §3 (line 211) says decision 12 "holds from the first day analytics is on".
- **Repro:** `n2-erasure-o2-and-reset-day.mjs`.
  - `forget_my_analytics(install)` erases 2 events; the marker count is 0.
  - The laptop's queue flushes afterwards: 2 inserted.
  - Control: after `reset_walk_history()`, 2 ignored.
- **Fix:**
  - Record the erasure inside `forget_my_analytics`, the one call every delete path makes, and read it in `log_events`.
  - That also removes m2's dependency on m1.
- O2 itself stands.
- **Blocks:** switching on.

### Medium

**F29. A reset blanks its whole Boston day.** *Defect.*
- **Repro:** same script.
  - After `reset_walk_history()`, a walk the same day: 2 ignored, and `walk_sessions` is empty.
  - The next day, the walk is inserted.
- **Impact:**
  - `ignored` means "delivered", so the loss is silent.
  - Decision 10 keeps a walk in progress through a reset, but its start is dropped on the device (sync §8.2, line 768) or erased, so it never appears.
- **Fix:**
  - Record the deleting install with the erasure, and drop same-day events only from other installs.
  - Or write the blind day into the memo.

**F30. The north star has no enrolled-tester line, and free guest sessions can invent people who "succeeded".** *Defect.*
- **Repro:** `n6-n8-sessions.mjs`.
  - 5 guest sessions, each one call of 4 events dated 80 and 70 days back.
  - All four north-star views move from 0/0 to 5/5.
  - The gate's all-traffic line becomes 5/5/5; its enrolled line stays 0.
- **Impact:**
  - The figure reported next to the gate counts all traffic, so anyone can forge it.
  - Under D7 (no CAPTCHA), sessions are limited only per IP.
  - It also mixes testers with link recipients.
- **Fix:**
  - Add a population column (enrolled testers by code, and all traffic) to `north_star_30d_variants` and `metric_summary`, as the gate does.
  - Allow less than 400 days of backdating: the views assume 2 days of grace.

**F31. Counts and the properties the metrics read are unchecked.** *Defect.*
- **Repro:** `n13-anon-other-metrics.mjs` and `n14-unchecked-enums.mjs`.
  - One anon call to `api_usage` sets `api_spend_weekly` to $48,999,999.95.
  - Three anon calls make memory retrieval 3/3.
  - One `suggestions_shown` count sets the recommendation denominator to 999,999,999.
  - `origin: shared_link` with `status: complete` is accepted, and the walk reads as partial and self-prompted.
  - A typo in a walking-bar value is refused, because only those properties have enums.
- **Fix:**
  - Maximum values for count properties.
  - Enums for `status`, `origin`, `source_kind`, `age_bucket`, `prompt` and `entry`.
  - Require a session for `memory_*` events.

**F32. The optional guest cleanup hands guests' walks to an account.** *Defect.*
- **Repro:** `n11-guest-cleanup.mjs`.
  - Parent A is linked on browser Z, and a child guest walks on Z.
  - Deleting the guest (sync §11, step 12) sets the guest's events' `user_id` to null.
  - Result: A becomes "succeeded" with the child's walk, and the history is rewritten.
- **Fix:**
  - Store a `had_session` flag at insert.
  - Let an account adopt only events that never had a session.

**F33. Tester codes live in the same storage the pilot will lose.** *Plausible; not tested.*
- **Where:**
  - The code is kept as `rt2:tester` in localStorage.
  - Safari's 7-day rule clears guest storage (decision 10; sync §7.4).
  - The web manifest's `start_url` is `/` (`app/manifest.js:7`), and the app can run from the home screen (`app/layout.jsx:16`).
  - So a home-screen app opens without `?tester`, and, plausibly, with storage separate from Safari.
- **Impact:** a guest tester who returns after 7 or more days, or walks from the home screen, is a stranger to the gate: a false "no".
- **Fix:**
  - Testers create accounts. A unit follows the person once any event carried the code.
  - Or add a code entry in Profile.
  - Check the home-screen app on a real iPhone.
- D3 itself stands.

**F34. The queue is kept per install and isn't flushed before sign-in.** *Plausible; the client isn't built.*
- **Where:** spec line 59; only sign-out flushes (line 215); `user_id` is stamped at flush.
- **Impact:** a guest's queued events are credited to whoever signs in. This is F6's device part.
- **Fix:** flush under the current session before sign-in, or stamp each event with its owner when it's recorded.

**F35. Volume limits still leak.** *Medium on the Free plan, low on Pro.*
- No session is needed to add 31.3–31.5 MB a day, which fills 500 MB from today's 14 MB in about 15 days.
- `n15-installs-bulk.mjs`: a guest session inserts 10,000 `analytics_installs` rows in one statement, and 10,000 `walk_events` rows. `walk_events` is today's table, so that part already exists.
- So the sync spec's risk 10 ("what's left is `auth.users` rows") is wrong.
- **Fix:**
  - Set the visitor cap at pilot scale: 10,000 events a day is about 3 MB.
  - Cap installs per user.
  - Alert on table size.

### Low

**F36. m1 checks only new photo rows.** *Defect.*
- Rows planted before m1 is applied keep cross-account read and delete (`rerun-attack-storage`).
- Production: 1 row, 0 failing the rule.
- **Fix:** in step 3's dry run, assert that 0 rows have first two folders other than the activity's owner and the activity id. Re-run it right before applying.

**F37. The 5,000-item cap counts deleted rows.** *Defect.*
- **Repro:** `n5-tombstone-cap.mjs`.
  - At 5,000 items, a new walk is refused.
  - After deleting 100, there are still 5,000 rows (100 of them deleted), and it's refused again with "Delete some to save more."
- Walks recorded as not kept also leave deleted rows in normal use.
- **Fix:** count only live rows, or change the message.

**F38. Spec drift.** *Defect in the docs.* In the sync spec:
- line 89 says "five values", but four walk statuses remain;
- lines 925 and 1042 say "54 anonymous users", but production has 11;
- step 3 (line 916) names a lock on a `profile_state` trigger that no longer exists;
- risk 10 (line 1085) is wrong (F35);
- §7.1 states that manual linking "isn't needed" as settled, while PROGRESS says it is unsettled until tested.

**F39. Gaps in the client spec.** *Defect.*
- A single bad property drops the whole event (line 189). For example, a `draft:a|b` walk id (`app/page.jsx:336`) would drop `walk_started`. I haven't verified that a draft can be started.
- Aliases are kept per device (line 186), so one older custom walk looks "different" on two devices.
- An `analytics_off` that can't be sent is lost.

### Opinion
- **O4:** device-level funnels are the smallest fix for F24.
- **O5:** recording erasure inside `forget_my_analytics` (F28) means m2 no longer depends on m1, which suits O2.
- **O6:** a visitor cap at pilot scale costs real visitors nothing (the spec estimates 10–30 KB per person per day).
- **O7:** before switching on, run the gate on seeded timelines with the expected rows written down first. Cover: guest and account, sign-out, a second device, link then saved copy, two walks on day one, an offline start, and a team prompt logged by code.

## Scores (Super Plan §7, 0–4)

**Reliability and control: 2**
- *For:* F2 and F10 are fixed, with tests that fail on 8633480; 115/115 pass on 17.5.
- *Against:*
  - F17 is untested;
  - analytics drops real data silently (F27, F29);
  - F37.
- *To raise it:* a two-session test plus fixes for F27 and F29 gives a 3.

**Accessibility and legibility: not tested.** No UI is in this range.

**Visual excellence and consistency: not tested.** No UI is in this range.

**Relevance and decision quality: 2**
- *For:* the decided views, the roster, D4 censoring and denominators all exist.
- *Against:*
  - the gate can be wrong in both directions (F25, F26, F27, F33);
  - activation and social conversion read about 0 for guests (F24);
  - the north star can be forged (F30, F31).
- *To raise it:* fixing these plus O7's dry run gives a 3. The same dry run reproducing every pre-registered number, plus one real tester timeline, gives a 4.

**Emotional clarity and user agency: not tested.** No UI is in this range.

**Privacy, cost and performance: 2**
- *For:* F1 (new rows), F8, sync-era erasure and the cap's CPU cost are closed with tests.
- *Against:* F28, F32, F35 and F36.
- *To raise it:* fixing F28 and adding F36's dry-run check gives a 3. Verifying on production after the migrations are applied gives a 4.

## Commands run and results

All files are in `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass2/`.

- **The repo's SQL suites:** `run-all.sh` runs `node --test supabase/tests/*.test.mjs` on the export in `tree/`.
  - Result: 115/115 (analytics 27, attacks-analytics 8, attacks-profile-items 7, backfill 10, interleave 4, metrics 10, migrations 3, profile-items 46).
- **Tests failing first:**
  - On the 8633480 migrations (`tree-old/`): the 15 ported tests fail.
  - On 2517734's m2 (`tree-bar/`): the walking-bar test fails.
- **The earlier attacks, re-run:** `rerun-attack-storage`, `rerun-attack-analytics`, `rerun-erasure-vs-attribution`, `rerun-walkid-time`.
  - `f2-exhaust-v2` and `f3-cap-v2` replace the old exhaust, cap and size scripts. Those relied on the guest write path and the trigger, which are gone.
- **New scenarios:** `n1`, `n2`, `n5`, `n6-n8`, `n7`, `n11`, `n12`, `n13`, `n14` and `n15`, each with its own `.out` file.
- **Production** (Supabase MCP, read-only):
  - Postgres 17.12; database 14 MB.
  - `activity_photos`: 1 row, 0 failing the new rule, 0 orphans.
  - m1 and m2 are not applied.
  - Users: 11 anonymous, 8 permanent.
  - 19 migrations recorded, the last `20261219182153`.
  - The 10 policies on `storage.objects`; none of m1's are present yet.

## Privacy, sync and billing
- **Privacy:**
  - erasure has a gap during O2 (F28);
  - the cleanup reattributes guests' walks (F32);
  - pre-existing photo rows aren't checked (F36);
  - the API-log note (F22) is in the spec.
- **Sync:**
  - m1 does nothing in today's app until the sync client ships, apart from the trigger;
  - F17 gates the sync client's deploy.
- **Billing:**
  - no Google calls are added;
  - the Supabase disk risk is F35. Moving to Pro (decision 7) turns it into cents.

## What I couldn't test
- **Two database sessions at once (F17):** PGlite has one connection, and there is no Docker here.
- **Real Supabase:** I didn't check:
  - the gateway's request-size limits;
  - the actual limit on anonymous sign-ins;
  - manual linking.
- **No production dry run:** that would be a write, so it's left to the lead's step 3.
- **The analytics and sync clients aren't built.** I judged their behaviour from the spec and today's app code.
- **iPhone behaviour (F33):** whether a home-screen install keeps its own storage, and how Safari's 7-day rule affects tester codes. Both need a physical iPhone.
- **Not run:** `lib/` unit tests, Playwright and axe. The range changes no UI or `lib/` code.

## Priority and next step
1. **Engineer, on `feat/p0-sync`, tests first.** Port these scenarios as failing tests, then fix:
   - F24, F25, F26(c), F27 (the server outcome), F28, F30, F31 and F32;
   - add F36's dry-run assertion.
   - About 1–1.5 days (my estimate).
2. **Revise the client spec:**
   - F27 (the device part);
   - F34;
   - F26(a) and (b);
   - F39;
   - F33.
3. **Run O7's gate dry run.**
4. **Apply:**
   - m1 can go now, with the F36 assertion;
   - then the revised m2;
   - then switch analytics on.
5. **F17 before the sync client ships.**

## Decisions
- **For the founder:**
  - Should every pilot tester create an account at enrolment, so that losing a tester code can't hide their return (F33)?
  - If a history reset keeps blanking its day (F29), should the memo record that blind spot?
- **For the lead:**
  - Apply m1 alone now, or wait for the revised m2?
  - Lower the visitor cap to pilot scale (F35)?
  - Hold the anonymous-user cleanup until F32 is fixed.
