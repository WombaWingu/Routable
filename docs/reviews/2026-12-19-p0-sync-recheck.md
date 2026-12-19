<!-- Independent re-check by routable-critical-reviewer, committed verbatim by the lead on 2026-12-19. Its scripts and outputs are in the session scratch folder review-specs-pass3/ (run-all.sh re-runs them). -->

# Re-check of feat/p0-sync, 9895657..b9e28bc (pass 3)

**Bottom line**
- **The cap migration:** ready to apply on its own now.
- **m2:** not ready.
  - The publishable key can grow the new erasure table without limit (M1). That must be fixed before applying.
  - The gate's "unprompted" rule doesn't match the memo and can flip the 31 January answer either way (H1). The founder should settle it before any tester data.
- **The client spec, now being built:** has two problems to fix while it's written.
  - It contradicts itself on walks recorded before a guest session exists (M3).
  - About 3% of its hash walk ids are refused, so those walks vanish (M4).

**Scope**
- **Commits:** 72654e1, 5893d4c, 8eb745d, 39dfff7, 04df31b and b9e28bc.
- **Method:** I worked from `git archive` exports, never from the worktree. File line numbers below are at b9e28bc.
- **Not read:** three uncommitted files from the client work (`lib/analytics-allowlist.mjs`, `lib/analytics.test.mjs`, `supabase/tests/analytics-contract.test.mjs`). They're outside my range.
- **Production:** aggregate SELECTs only. No writes, accounts, live Google or port 3000.

All scripts and outputs are in `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/`. `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/run-all.sh` re-runs everything.

## Verdicts

| Step | Verdict | Why |
|---|---|---|
| Apply the `walk_events` cap (04df31b) alone | **Yes** | <ul><li>4 of 4 tests pass; 2 fail without it.</li><li>A guest's 10,000-row statement is refused; 200 of 205 single inserts land.</li><li>Checked read-only in production: RLS is on, `authenticated` has an own-rows read policy, there are no triggers today, and schema `private` exists.</li><li>The app writes one row at a time and swallows errors (`/Users/poklacki/bostonhacks/Routable-sync/lib/profile-sync.mjs:99-108`), so a refusal never reaches a user.</li><li>It doesn't depend on m1 or m2, and it shrinks today's exposure (unlimited rows per statement).</li></ul> |
| Apply m2 after its dry run | **Yes, after M1 is fixed and the M2 number is decided** | <ul><li>M1 opens a growth vector for the publishable key as soon as m2 exists, client or not. It needs a test that fails first, then the dry run again.</li><li>M2: the lead keeps 2,000 events per guest session per day knowingly, or lowers it.</li><li>H1, M5 and L1–L3 only change views, so they lose no data and could come later. Each later fix is another production step with its own yes, so it's cheaper to fold them in now.</li></ul> |
| Apply both together | **Yes, on the same conditions as m2** | <ul><li>They don't touch each other.</li><li>The suite runs all three migrations together: 150/150.</li><li>The cap can go first, today.</li></ul> |
| Switch analytics on once the client exists | **No, not yet** | Needs all of these: <ol><li>H1 and M5 decided and matched in the memo, SQL and O7 dry run.</li><li>M1 fixed.</li><li>M3 and M4 fixed in the client spec and code.</li><li>Tester codes generated randomly.</li><li>The M2 decision.</li><li>The client reviewed.</li><li>The production dry run of m2 passed.</li><li>A real-iPhone check of code re-entry and home-screen storage.</li></ol> |

Opinion: applying m2 before the client ships gains nothing, because no events flow. It would expose M1 and M2 for those weeks. The dry run already shows it applies.

## The four checks

**(a) A guest can still become an account, with nothing lost: met.** Evidence: `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-guest-to-account.out`.
- **Guest linking an install:** refused by RLS, as decided.
- **Upgrade in place** (same user id, `is_anonymous` becomes false):
  - the walks stay with the user;
  - the link is refused with the token from before the refresh, then succeeds after a refresh;
  - after that, the browser's pre-session `app_opened` is adopted.
- **Claim of all walks into another account** (`redeem_guest_claim(token, null, true)`):

  | | Guest before | Account after |
  |---|---|---|
  | `walk_events` rows | 4 | 4 |
  | Completed activities (with photo) | 1 | 1 |
  | Analytics events | 5 | 5 |

  - Events in the whole table: 10 before and 10 after.
  - The account can read the claimed photo object.
  - The north star credits the account; the guest has no row.
  - Linking the browser succeeds.
- **Subset claim of one walk:** only that walk's 2 events move; the other 2 stay with the guest.
- **Side notes:** L4 (an upgrade isn't a sign-in, so the link may never fire) and L6 (`memory_viewed` stays with the guest).

**(b) O7 expected rows against the memo: partly met.**
- **Against the SQL rules: they match.** I recomputed every EXPECTED value by hand.
- **The engineer's "9 instead of 7" claim reproduces** once `tester_code_entered`, which didn't exist at 9895657, is filtered out. Evidence: `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/o7-old-vs-new.out`.

  | SQL at | Enrolled: finished / different walk | All traffic: finished / different walk |
  |---|---|---|
  | 9895657 | 12 / 9 | 15 / 9 |
  | b9e28bc | 12 / 7 | 15 / 7 |

- **Against the memo:** two rules don't match.
  - T3 counts, although the decision 17 bullet says walks without the code don't count (M5).
  - The 7-day prompt window isn't the memo's "unprompted" (H1).
  - The dry run tests neither rule as the memo defines it.

**(c) `needs_session` can't store events without limit: met on the server.**
- 1,000 calls of 100 walk events without a session returned `needs_session` 100,000 times.
- Rows stayed at 2, erasure rows at 0, and the table size didn't change. It took about 1 s.
- On the device, the spec caps the queue at 2,000. The open device gap is M3.

**(d) The anon key can't grow the erasure table: not met.** See M1.

## New findings, ranked

### High

**H1. The SQL's "unprompted" isn't the memo's, and it can flip the gate either way.** *Defect against the pre-registered rule.*
- **What differs:**
  - **Memo** (`/Users/poklacki/bostonhacks/Routable/docs/memos/go-no-go-measurement.md:42`): unprompted means "after the first walk, nobody on the team messaged, called or pushed the person".
  - **SQL:** a start is `team` when a prompt is dated within 7 days before it.
    - `walk_sessions`: `/Users/poklacki/bostonhacks/Routable-sync/supabase/migrations/20261219190100_analytics_events.sql:370-372`.
    - The gate's code check: line 563.
  - **Spec:** analytics spec lines 416 and 429 say the same as the SQL.
  - The 7-day window isn't in the memo's dated section or in any PROGRESS decision (grep found nothing).
- **Repro:** `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-f25-team-prompt.mjs`, output in `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-f25-team-prompt.out`.

  | Case | What happens | SQL reads | Memo says |
  |---|---|---|---|
  | C | The team prompts by code 3 days after the first walk; the tester starts a different walk 10 days after the prompt | Cue `self`; the gate's enrolled "started a different walk" = 1 | Prompted, so 0 |
  | D | Same timeline, prompt logged by person | All four north-star variants, `self_only` included, read `succeeded_window_open` | Not a success |
  | E | The only prompt came before the first walk, 6 days before the second start | The start is dropped as `team` | Unprompted, so it counts |

- **Impact:**
  - On 31 January the gate is an existence check ("1 of 10"), so one misread tester changes the answer.
  - C is a false "yes": a check-in a week after the first walk, then a walk 10 days later.
  - E is a false "no". If the enrolment message goes in the tester sheet as a prompt, every quick return in a tester's first week is dropped.
- **Direction:** the founder chooses, before any data, one of:
  - make the SQL follow the memo: `team` means any team prompt (by person or by code) dated from the first walk's day through the start's day, with a same-day prompt counting as prompted (the conservative reading);
  - or write the 7-day window into the memo's dated section.

  Either way, add C, E and a same-day case to the O7 dry run, with expected rows worked out from the memo.

### Medium

**M1. The publishable key grows `private.analytics_erasures` without limit.** *Defect.*
- **Repro:** `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-erasure-growth.mjs` and `.out`.
  - As anon, repeat: log 1 event for a new install X, then call `forget_my_analytics(X)`. 2,000 cycles add 2,000 rows in 1.9 s.
  - With 100 installs per `log_events` call plus 100 forgets, the table reached 5,000 rows. The last 3,000 took 1.7 s.
  - Each row takes about 102 bytes including its index.
- **Why it happens:**
  - The visitor pool (10,000 a day) counts the events still present, and the forget deletes the event that used the slot.
  - So the guard `elsif n > 0` (m2:292), commented "so the anon key can't grow this table freely", doesn't hold.
  - The spec makes the same claim (analytics spec line 127).
- **Bound:** only the request rate, about one row per request. Pruning is by hand, monthly, and keeps 14 days.
- **Direction:** count today's visitor erasure rows inside the visitor pool. That's about one line each in `log_events` and `forget_my_analytics`, and it caps growth at about 1 MB a day. Or keep no visitor rows: a visitor install is one browser, and that browser clears its own queue. Add a test that fails first.

**M2. One guest session can store about 0.76 MB a day: about 549 MB a day from one IP, growing each day (rest of F35).** *Defect in the stated mitigation; the number is a decision.*
- **Repro:** `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-f35-volume.out`.
  - Analytics: 2,000 events per session per day at 340 bytes each.
  - `walk_events`: 200 rows at 410 bytes each.
- **Scale:**
  - At Supabase's default of 30 anonymous sign-ins an hour per IP, that's 720 guests a day. I didn't verify production's setting.
  - Each guest gets a fresh allowance every day, so day 2 doubles.
  - The spec's own estimate of real use is 10–30 KB per person per day. The 2,000 cap is 20–60 times that.
- **Why the mitigation misses it:** risk 10's mitigation (sync spec line 1095) is a weekly size check, Pro under decision 7, and CAPTCHA before a public launch. None of these catches a database filled in one day. Supabase can put a Free project over 500 MB into read-only mode, for everyone.
- **Direction, keeping D7 (no CAPTCHA):**
  - lower the per-session cap to about 300 a day;
  - and/or add a global daily pool for guest-session events, like the visitor pool (capped events wait on the device, so the worst case is a delay);
  - check size daily, not weekly.

**M3. The client spec contradicts itself on walk events recorded before any session (F27, device side).** *Defect in the spec; urgent while `lib/analytics.mjs` is being written.*
- **The two rules:**
  - Line 209: walk and memory events wait, then "go with the guest or account session once there is one".
  - Lines 208 and 214: a batch has one owner, and events with no owner "may still go, with the publishable key only".
- **The case that breaks:** a first walk started offline, before the guest sign-in succeeds, has no owner (the F27 case).
  - Following 208/214, its events come back `needs_session` until they age out at 7 days (line 211). That loses the north star's key event.
  - Following 209, if an account signs in later on a shared browser, the walk goes to the wrong person.
- **Direction:** an ownerless walk or memory event takes the owner of the guest session that this browser's walk start creates.
  - Re-stamp it when that sign-in succeeds.
  - Never give it to another account.
  - Add a client test.

**M4. 2.94% of `analyticsWalkId` hash ids are refused, so those walks disappear, every time.** *Defect: the spec contradicts the SQL.*
- **Repro:** `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-f39-hash-ids.out`.
  - 5,877 of 200,000 16-hex SHA-256 prefixes contain a run of 10 digits.
  - `custom:8155035331f3b772` comes back `invalid` 1.
  - A hash with a 10-digit run, written in UUID shape, is accepted, because UUID-shaped runs are set aside.
- **Impact:** `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-f39-hash-impact.out`.
  - The walk's start is refused (`walk_id` is required), its end lands, and no walk session forms.
  - Example: a guest completes such a walk, then a different walk 3 days later.

    | | Correct | Recorded |
    |---|---|---|
    | Gate (finished / different) | 1 / 1 | 1 / 0 |
    | North star | `succeeded_window_open` | `not_yet_observed` |

  - The same stops always hash the same, so about 1 in 34 older custom, preview or draft walks is invisible every time it's walked.
- **Spec:** line 194 defines the hash. Line 197 claims it rules out a refused `walk_id`.
- **Direction:** emit the hash in UUID shape (tested) or map digits to letters, with a test over many inputs.

**M5. The O7 unit rule isn't pre-registered, and the memo says the opposite (T3).** *Defect in how the memo and SQL match; the founder decides.*
- **What the dry run counts** (`/Users/poklacki/bostonhacks/Routable-sync/supabase/tests/gate-dry-run.test.mjs`):
  - T3 (lines 56-58): an account signs out, which clears the code, signs back in, and walks a different route without the code. It counts.
  - T8 (lines 72-76): the walk made before the code was re-entered counts.
- **Why:** the spec's unit rule (line 236) says a person counts for a code once any of their events carried it.
- **What the memo says:** the decision 17 bullet says that until the code is re-entered, "their walks don't count", and that this "can only push the gate toward 'no'".
- **Effect on the numbers:**
  - Read literally, enrolled "started a different walk" is 5 + T7, not 6 + T7.
  - Counting walks retroactively can push toward "yes". Example: a T8 variant who walks a different route without the code, re-enters it, and never walks again.
  - Codes are guessable (the dry run uses `pilot01`…`pilot13`, and the spec gives no rule for making them), and Profile has an entry field. So a stranger who types a code joins that tester's unit, and their walk counts as the tester's return. Evidence: `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-f30-forging.out` (3), where enrolled reads 1 finished, 1 different.
- **Direction:**
  - The founder picks one rule and writes it into the memo's dated section: the person-level rule as built, or only walks carrying the code count.
  - Generate codes randomly, for example 10 random lowercase letters.
  - Show people and installs per unit next to the gate.

### Low

**L1. "Closed" and "final" come one day early.** *Defect.*
- **Repro:** `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-d18-final-day.out`.
  - A first walk 37 days ago reads `not_within_30_days`.
  - A walk dated day 30, sent today, is 7 days late and accepted. It flips the result to `succeeded` the same day.
- **Same edge at the gate:** its `reading` (m2:576) says "final from 7 February 2027". But an event dated 31 January is accepted on 7 February.
- **Direction:** close windows one day later (days + 8, tested at 37 and 38) and say "final from 8 February".

**L2. Specs left out of date by decision 18.** *Defect in the docs.*
- **Analytics spec:**
  - The window table (lines 397-405) still closes windows at +2: "30 days (32)", "7 days (9)", "14 days (16)", and first-walk completion at "3 days".
  - Line 464 says "71/71"; line 43 says 76/76.
  - Line 466 still says events can be at most 2 days late.
- **Sync spec:** risk 10 (line 1095) says `walk_events` "takes any number per statement". Later in the same paragraph it says there's a 200-row daily cap.
- The commit message's "Specs: both updated (… window closing …)" is only partly true.

**L3. No view reports code entries "next to the gate".** *Defect, small.*
- The memo's decision 17 bullet pre-registers this count.
- Only `EXPECTED_CODE_ENTRIES` in the test file queries it. m2 mentions `tester_code_entered` only in the allowlist (lines 59, 98, 103).
- Direction: add two columns to the gate view.

**L4. An upgrade in place may never link the browser.** *Defect, small; not tested on real Supabase.*
- The link needs a permanent JWT, and an upgrade isn't a sign-in, which is what line 230 waits for.
- Impact: only the browser's pre-session events stay unattributed.
- Direction: run the idempotent upsert on any auth change where the JWT is permanent.

**L5. The publishable key can still forge metrics that need no session (rest of F31).** *Defect.*
- Evidence: `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-f31-metric-forging.out`.
- One anon call can:
  - add 100 `api_usage` events at the maximum: $6,383 on `api_spend_weekly`. Through the visitor pool that's about $638,300 a day.
  - add 100 `suggestions_shown` at 50: the denominator grows by 5,000.
  - add 100 `app_opened`: 100 extra activation browsers.
- Only the all-traffic and cost views are affected, not the gate. The maximums stand (Op 20); this is about who can send them.
- Direction: accept `api_usage` only with a session, or cap it per install per day, and label these metrics forgeable.

**L6. Small edge cases (each low):**
- `reset_walk_history()` without `p_install` brings back the asking browser's blind day.
- Two resets on the same day from two browsers drop the phone's kept-walk end. Evidence for both: `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-f28-f29-erasure.out`.
- Two deleted guests on one browser merge into one install "person" that reads `succeeded`. Evidence: `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/v3-f32-guest-cleanup.out`.
- Restoring deleted items in one call can overshoot the 5,000 live-item cap by up to 99.
- At exactly 200 `walk_events` rows, a retried duplicate raises an error instead of being ignored. The client swallows it.
- A subset claim leaves `memory_viewed` with the guest.

## Earlier findings

| ID | Status | Evidence (pass-3 runs, same folder) |
|---|---|---|
| F24 activation and social split a guest in two | Met, as decided (decision 18) | `v3-f24-per-browser.out`: activation 2/2, social 1/1 (were 0/2 and 0/1) |
| F25 gate misses a prompt when the start lacks the code | Met | `v3-f25` A and B read `team`; gate 0. The window itself is H1 |
| F26 "different walk" unstable | Met | `v3-f26-walk-identity.out`: <ul><li>`share:` then `saved:` is one walk</li><li>a start without `walk_id` is invalid</li><li>UUID-order twins are deterministic</li><li>the same walk from another surface isn't different</li></ul> |
| F27 walk before its guest session dropped | Server met; device spec partly (M3) | `v3-f27-needs-session.out` |
| F28 erasure doesn't stop late events | Met | `v3-f28-f29-erasure.out` (a)–(d) |
| F29 a reset blanks its day | Met when `p_install` is passed (L6) | Same file |
| F30 no enrolled line; guests invent successes | Met for enrolled; partly for all traffic | `v3-f30-forging.out`: <ul><li>walks 70–80 days old are refused</li><li>5 forged guests show at once on the gate's all-traffic line, and as 5/5 on the north star 31 days later</li><li>a known code joins a unit (M5)</li></ul> |
| F31 counts and props unchecked | Partly met (L5) | Out-of-range values and enums refused; memory events need a session |
| F32 guest cleanup hands walks to an account | Met; new low (L6) | `v3-f32-guest-cleanup.out` |
| F33 tester codes in losable storage | Decided (decision 17); L3 remains | |
| F34 queue per install, no flush before sign-in | Met in the spec, except M3 | Spec lines 189, 208, 214 |
| F35 volume limits leak | Partly met (M2) | Guest links refused; accounts at 20; `walk_events` at 200 a day |
| F36 m1 checks only new photo rows | Met in the spec | <ul><li>`photo_rows_ok` is in step 3 and re-run before step 4</li><li>production: 0 of 1 photo rows fail</li><li>rows planted before m1 can still be read 2 of 2 (`rerun-attack-storage.asis.out`), which is why the check matters</li></ul> |
| F37 the 5,000 cap counts deleted rows | Met (minor overshoot in L6) | `n5-tombstone-cap.asis.out` |
| F38 sync spec drift | Met | |
| F39 gaps in the client spec | Met in the spec, except M4 | |
| O7 gate dry run | Met against the SQL; partly against the memo (H1, M5) | `o7-old-vs-new.out` |

## The engineer's decision 18 claim

- **The values:** each changed expected value follows from the rule. I recomputed them by hand:
  - the F30 edge: 7 days late accepted, 8 refused;
  - P4 now `succeeded_window_open`, so the activation summary reads 1/2 with 2 not yet observed;
  - attacks F6: the guest at 35 days reads `not_yet_observed`;
  - the O7 rows are unchanged;
  - the boundaries at 36/37, 13/14 and 7/8 days, and the 14-day retention.
- **The tests:** b9e28bc's suite run on 39dfff7's m2 gives 137 passing and 13 failing. The 13 are exactly the listed changes plus the column renames.
- **"Worked out before running":** a process claim. I can't verify it.

## Before and after (9895657, then b9e28bc)

| Measure | At 9895657 | At b9e28bc |
|---|---|---|
| Re-review scenario tests | 21 failing | All pass; 150/150 (141/141 at 39dfff7) |
| Visitor events per day | About 31 MB (100,000 allowed) | About 3.2 MB (10,000 allowed, 324 bytes each) |
| `api_spend` from one anon call | $48,999,999.95 | $6,383 |
| Installs linked by a guest | 10,000 in one statement | Refused; an account links at most 20 |
| `walk_events` per guest | Unlimited per statement | 200 a day |
| Backdated history | 5/5 forged in one call | Refused beyond 7 days late |
| Erasure table, anon key | (no table) | Unlimited (M1) |

## Scores (Super Plan §7)

| Dimension | Score | Evidence | To raise it |
|---|---|---|---|
| Reliability and control | 3 for the SQL; 2 for the client spec as written | <ul><li>150/150 pass</li><li>tests first: 22, 5 and 2 tests fail before each change</li><li>claims and upgrades lose nothing</li><li>`needs_session` stores nothing</li><li>erasure works as decided</li></ul> Against it: <ul><li>F17 untested</li><li>M3 and M4 lose walks</li><li>L1</li></ul> | A Postgres test with two connections; client tests for M3 and M4; fix L1 |
| Accessibility and legibility | Not tested | No UI in range | |
| Visual excellence and consistency | Not tested | No UI in range | |
| Relevance and decision quality | 2 | <ul><li>H1 and M5 depart from the pre-registered memo, and each can flip a "1 of 10" check</li><li>L2 gives wrong closing days</li><li>L3: no view for code entries</li><li>O7 and decision 18 are internally correct</li></ul> | <ul><li>To 3: align H1 and M5 with the memo, or amend the memo, and add the cases to O7</li><li>To 4: also random codes, people per unit, and the production dry run</li></ul> |
| Emotional clarity and user agency | Not tested | No UI. On the server, erasure and subset claims behave as a person would expect | |
| Privacy, cost and performance | 2 | <ul><li>For: guests can't link; the visitor pool is about 3.2 MB a day; anon calls take 2–31 ms</li><li>Against: M1 and M2</li></ul> | <ul><li>To 3: fix M1, decide M2, check size daily</li><li>To 4: also measure production's auth and gateway limits</li></ul> |

## What I couldn't test

- **Two connections at once (F17):** PGlite has only one.
- **Real Supabase behaviour:** the gateway's body limit, production's anonymous sign-in limit, and which auth events an upgrade in place fires (L4). Checking these needs accounts or settings, which are gated.
- **The client:** not built in range. Its uncommitted files are out of scope, and I couldn't check iPhone storage either.
- **The production dry run:** it's the lead's step, and it writes.
- **"Before running":** a process claim.
- **View speed at real volume:** production has 15 `walk_events` rows and no analytics.

## Commands run and results

- **Repo suites:**
  - 150/150 at b9e28bc: `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/sqltests-b9e28bc.out`.
  - 141/141 at 39dfff7: `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/out-39dfff7/sqltests-39dfff7.out`.
- **Tests first:**
  - Re-review tests on the 9895657 migrations: 22 fail, 1 passes. `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/out-39dfff7/new-tests-on-9895657.out`.
  - Decision 18 tests on the old m2: 0 of 5 pass. `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/decision18-on-39dfff7.out`.
  - Cap tests without the cap migration: 2 fail. `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass3/walkcap-without-migration.out`.
- **My scripts:** all 14 new `v3-*` scripts exit 0.
- **Pass-2 scripts, run unchanged:** all exit 0 except two, both expected.
  - `n1`: its 40-day history is now refused as too late.
  - `n15`: the guest's bulk link is now refused, which is the fix.
- **Production** (aggregate SELECTs only):
  - Postgres 17.12, 14 MB.
  - 19 migrations; m1, m2 and the cap are absent.
  - `walk_events`:
    - RLS is on, with own-row read, insert and delete policies;
    - `authenticated` has SELECT and INSERT, anon has no INSERT;
    - no triggers; 15 rows.
  - 11 anonymous users, 8 permanent.
  - No pg_cron.
  - `authenticated` already had USAGE on `private` before this branch; the tables and functions there are revoked.

## Privacy, sync and billing

- **Privacy:**
  - No new personal data is stored.
  - Erasure reaches other browsers as decided.
  - Guessable codes let anyone join a tester's unit (M5).
- **Sync:**
  - The cap doesn't affect the app's one-row writes.
  - Claims move every row and keep the photo readable.
- **Billing:**
  - No Google calls added.
  - The Supabase storage exposure is M1 and M2.
  - The `api_spend` view can be forged (L5).
  - Prunes depend on a manual monthly habit.

## Priority and next step

1. **Engineer, now:** M3 and M4 in the `lib/analytics.mjs` spec and code.
2. **Lead, to the founder:** H1 and M5, before any tester data.
3. **Engineer:** M1 with a test that fails first, plus L1–L3. Then the lead's production dry run of m2.
4. **Lead:** apply the cap.
5. **Lead and founder:** the M2 numbers.

## Decisions for the founder or lead

- **Founder:** "unprompted" follows the memo, or the 7-day window goes into the memo (H1).
- **Founder:** someone who ever carried a code counts with all their walks, or only walks carrying the code count (M5).
- **Lead:** the guest-session cap (keep 2,000, lower to about 300, or add a global pool), plus a daily size check (M2).
- **Lead:** visitor erasure rows: count them in the visitor pool, or don't keep them (M1).
- **Lead:** tester codes generated randomly, with people shown per unit (M5).
- **Lead:** apply the cap now; hold m2 until M1 is fixed and its dry run passes; switch analytics on only after the M3 and M4 client fixes.

Skipped: the engineer's uncommitted client files (out of range). Risk: M3 and M4 will land in that code unless they're passed on now.
