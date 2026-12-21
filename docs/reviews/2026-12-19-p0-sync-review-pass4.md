<!-- Independent review by routable-critical-reviewer, committed verbatim by the lead on 2026-12-19. Its probes and outputs are in the session scratch folder review-specs-pass4/. -->

# Pass 4 review: `feat/p0-sync` b9e28bc..2bc65a3 (read-only)

I reviewed commit `2bc65a3` from a `git archive` export. During the review the branch moved on to `9b66cea`: three sync-client commits (`lib/sync.mjs`, items, item-store, guest-claim, legacy-import). They touch none of the files in this review, and I didn't review them. Evidence kinds are marked: [unit test], [PGlite probe], [prod read-only], [code read], [reasoning, untested].

## Verdicts

**(a) Is m2 ready to apply? Yes, subject to your production dry run.**
- All 165 SQL tests pass in file order and in production order (cap, then m1, then m2).
- The same tests fail 16 times against b9e28bc's m1 and m2, so they really test the fixes.
- Every pass-3 finding holds when probed through the real `log_events`.
- Production matches what m2 assumes [prod read-only]:
  - 20 migrations, the last being `20261219232505`;
  - the live cap function and trigger are hash-equal to the committed file;
  - none of m1's or m2's objects exist.
- Two SQL fixes are worth folding in before you apply: P4-3 (the guest pool) and P4-4 (people per code). Both are `create or replace`, so they can also ship as a follow-up before testers start.

**(b) Is the client module ready to wire into the app? Yes, after four small changes, tests first, plus your call on P4-1.**
- The four changes:
  - P4-2: a method that clears the queue;
  - P4-5: the install link must detect a refusal;
  - P4-6: no guest created during sign-in;
  - P4-7: code entry accepts exactly 10 letters.
- What is already sound:
  - the device's lists equal the SQL's [unit test];
  - outcomes are handled as the spec says;
  - on every path I could drive, no walk was lost or counted twice.

**(c) What must change before testers start?**
- P4-1 to P4-4 and P4-7.
- Re-seed the O7 dry run so the personal link opens as a visitor (P4-4).
- Prove the wiring items listed under "can't judge until wired" with a device e2e against mock Supabase.

## Findings new in pass 4

There are no critical or high findings.

### Medium

**P4-1. Switching off still sends everything queued before the switch.** *Defect against the spec's own words. The remedy is your call.*
- **Repro** [PGlite-free probe]: `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass4/probes/p4-switch-hash.out` (1).
  - A walk is recorded offline (start, end and one browse), the phone comes back online, then `switchOff()` runs.
  - Sent after the switch: `walk_started`, `walk_ended`, `walks_browsed`, `analytics_off`.
- **Code:**
  - `/Users/poklacki/bostonhacks/Routable-sync/lib/analytics.mjs:313-317` records `analytics_off`, sets "stopping" and flushes the whole queue.
  - `run()` at lines 209-228 sends every group, with `analytics_off` last.
- **Spec:**
  - Line 227 says "Nothing else is sent after the switch".
  - Line 229 gives the switch copy's content: "one last note… and nothing after it".
- **Impact:**
  - Usually only a few seconds of events, because the queue flushes every 30 s.
  - After a walk in a dead zone, it is the whole walk, sent after the person said no, and the copy would be untrue.
- **Direction:**
  - After recording `analytics_off`, keep only that event in the queue (one line), and add a test.
  - Or change the copy to say that what's already waiting goes first.
  - I recommend dropping the queue: the views already treat the person as not observed from that day.

**P4-2. The module can't clear its queue, and erasure depends on that (M1's premise, decision 12).** *Gap. The spec defers it to the wiring (line 148), but the wiring can't do it safely from outside the module.*
- **Evidence** [PGlite probe], `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass4/v3-f28-f29-erasure.out` (d):
  - A visitor erases install X; X's queued events from yesterday and today are then inserted again (1 and 1).
  - By design no erasure row is kept for a visitor (M1).
  - For a session, the asking browser's own events of that day are kept by design (F29), so a same-day event that was still queued lands too.
- **Code:**
  - The public API at `/Users/poklacki/bostonhacks/Routable-sync/lib/analytics.mjs:251-320` has no clear method; `load`, `save` and `inflight` are private.
  - So a wiring that empties `rt2:analytics:q` directly can't wait for a batch already in flight, which can land after `forget_my_analytics`.
  - The sync client added after this range (`9b66cea`, `lib/sync.mjs:36-37`) leaves "the analytics queue" to an `onReset` hook, which has nothing to call.
- **Impact:** after "Delete my walk history", the person's own browser re-sends data (visitor), or it lands on the reset day (session).
- **Direction:**
  - Add a module method, `forgetQueued({ keepWalkSession })`: stop the timers, wait for the in-flight batch, then drop the queue except the kept walk's events.
  - Test the visitor case, the session case and a batch in flight.

**P4-3. The 30,000 guest pool can be filled on purpose, and then pilot testers' walks are capped. The size alarm doesn't trip.** *Defect in the stated mitigation: m2:182-186 says "a full pool delays events, it loses none". Needs intent.*
- **Repro** [PGlite probe], `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass4/p4-m1-m2-l1.out`:
  - 100 guest sessions × 300 events fill the pool (30,000) in 6.4 s.
  - A pilot tester then sends a walk (testers are guests, decision 17): `capped 2`.
  - An account's walk is still inserted.
- **Loss:**
  - The device keeps capped events for at most 7 days (`lib/analytics.mjs:10, 197-198`) and at most 2,000 events (line 130).
  - If the pool is refilled every day for 8 days, the tester's walks are dropped, not delayed.
- **Alarm:** a full pool is about 6.5 MB a day (217 B per event), under the daily check's 25 MB threshold (spec line 333).
- **Attacker's cost:** about 100 anonymous sign-ins a day, and fewer with parallel calls (P4-9). Not measured in production.
- **Direction:**
  - Let events whose `tester` is an enrolled code skip the pool. Codes are 10 random letters, so they can't be guessed. Add a test.
  - Add "events_today above 20,000: tell the founder" to the daily check.

**P4-4. People per code counts the browser that opened the link as a second person, so every normal tester looks like a forwarded code.** *Defect. The pre-registered expected rows don't model the real first open.*
- **Repro** [PGlite probe], `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass4/p4-h1-d19.out` (decision 19, case 1):
  - The personal link is opened with no session (`app_opened`, `tester_code_entered`), then the walk creates the guest.
  - `gate_2027_01_31_codes` reads 2 people and 1 browser.
- **Why:**
  - `readLinkFlags` runs at load, before any session exists, so the entry is a visitor's event.
  - A guest can't link its install (that needs a permanent JWT), so the install stays its own person in `analytics.units` (m2:384-389).
  - The view counts it (m2:620). Its own comment (m2:616-618) says a code covering "more people than one tester has devices" is someone else's walk.
- **The dry run:**
  - It seeds the entry as the guest's own event: `gate-dry-run.test.mjs:69-70`, plus `seedEvents` setting `had_session` from `user_id` (`supabase/tests/pglite.mjs:79`). The real client can't produce that.
  - So `EXPECTED_PER_CODE` T1 `[1,1,…]` (line 45) is not what real data will show.
- **Impact:**
  - On 31 January the per-code check flags every tester or gets ignored.
  - Either way, a real forward (the residual risk decision 19 accepts) goes unseen.
  - The gate's own numbers are unaffected.
- **Direction:**
  - Count people as accounts and guests only, and keep browsers as they are.
  - Re-seed the dry run's link opens as visitor events (`user_id` null) and re-register the expected rows before data arrives.

### Low

**P4-5. L4's retry works only with the test's fake link; the real one never throws.** *Defect, one line.*
- [probe] `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass4/probes/p4-link-refusal.out`:
  - With a supabase-js stub fetch, an RLS refusal returns `{error: 42501, status 403}` and doesn't throw.
  - Offline also returns an error rather than throwing.
- `lib/analytics.mjs:112-115` ignores the error. `linkOnce` (line 179) then records the link as done, so it isn't retried in that page load.
- The L4 test (`lib/analytics.test.mjs:354`) uses a fake link that throws.
- **Impact:** an upgraded guest's earlier events are linked at the next page load rather than the next flush. The gate is unaffected, since testers are guests.
- **Direction:** `const { error } = await …; if (error) throw error;`, plus a test with a stub that returns 403.

**P4-6. The flush before sign-in can create a guest, once the app gives the module its guest sign-in.** *Spec gap and wiring hazard.*
- [probe] `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass4/probes/p4-client-probes.out` (2): with no session and a walk queued without an owner, `beforeAuthChange()` created 1 guest session and sent the walk under it.
- **Cause:**
  - `run()` calls `ensureSession` when there is no session and ownerless walk events wait (lines 203-205).
  - `beforeAuthChange()` is a flush (lines 295-298).
  - The spec asks for both: line 219 retries the guest sign-in on every flush, and line 237 runs the pre-sign-in flush under "a guest's, or none".
- **What happens next:** `signInWithPassword` or `signUp` (`app/auth-gate.jsx:185-199`) replaces the session. That leaves an orphan anonymous user, and the walk belongs to a different person from the account. Nothing is lost, but signing in now has a side effect.
- **A related wiring fact:** the exported singleton is built with `ensureSession = null` (lines 122 and 324), so as exported, the F27 retry never runs. The wiring must build its own instance with `excursionSession` (`lib/log-excursion.mjs:69-75`).
- **Direction:** make the flush from `beforeAuthChange` skip the guest sign-in, choose which instance the app uses, and add a test.

**P4-7. Profile code entry accepts any 6–12 letters or digits, overwrites a correct code, and nothing shows unknown codes.** *Small defect against decision 19's code shape.*
- [probe] `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass4/probes/p4-switch-hash.out` (3) accepts:
  - 11 letters;
  - 9 letters;
  - `pilot01`;
  - a code with one letter swapped.
- **Code:** `CODE` at `lib/analytics.mjs:8`. Spec line 244 still says `^[a-z0-9]{6,12}$`, while `pilot_testers` requires `^[a-z]{10}$` (m2:328).
- **Impact:** a mistyped code silently takes the tester out of the enrolled line. That pushes the gate toward "no", and nobody can see it.
- **Direction:**
  - Accept exactly `^[a-z]{10}$` from Profile and from the link.
  - Add an `analytics.unknown_codes` view (code and number of browsers, no names) so the team can match typos.

**P4-8. Decision 19 is built per person, not per browser.** *Conservative; a wording question.*
- [probe] `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass4/p4-h1-d19.out` (case 2):
  - An account carrying the code signs out, which clears the code (`lib/analytics.mjs:308-310`).
  - The same browser then walks as a new guest, and that walk isn't counted for the tester.
- The memo says "any browser or account that has carried their code".
- Only this path is affected, and it pushes toward "no".

**P4-9. Each call reads the caps once, so parallel calls overshoot them.** [reasoning, untested: PGlite has one connection]
- Each call counts `used`, `pool` and `inst_used` once at its start (m2:207-212) and then increments only its own counters (m2:239).
- **Impact:**
  - One guest can exceed 300 by about 100 per concurrent call, which makes P4-3 cheaper.
  - The pool still bounds the day, to within about 100 × the connection pool.
- **Direction:** take a per-caller advisory lock at the top of `log_events`, and test it on real Postgres.

**P4-10. L5's labels are in the spec, not where the numbers are read.** *Partly met.*
- The spec says "forgeable" (lines 431, 437 and 682); m2 never does.
- The comments on `api_spend_weekly` (m2:566), `activation_7d` (m2:494) and `metric_summary` don't mention it.
- **Direction:** add the label to those comments and to the gate's all-traffic reading.

### Opinion

**P4-11. Walk ids are checked against a deny-list.**
- `analyticsWalkId` (`lib/analytics.mjs:84-94`) sends any id the database would accept unchanged. So a single-place id would go out raw: probe (1) shows `draft:google:ChIJ…` unchanged.
- There is no current path: a draft needs 2 stops to be walked (`app/plan-editor.jsx:114-115`, `app/page.jsx:558`), and drafts with 2 or more stops are hashed.
- Suggestion: pass only the listed shapes (catalogue slug, or `logged:`, `custom:`, `share:` or `lobby:` plus a UUID), and hash everything else.

**P4-12. Hashed walk ids are pseudonymous, not anonymous.**
- Probe (2): a 2-stop hash was reversed to its two places in 2.0 s over 2,000 candidate places.
- That's fine for the pilot, but the privacy notice shouldn't imply the team can't tell which places.

**P4-13. Measured sizes, no action needed.**
- A 100-event batch at the allowlist's largest shapes is 52,107 bytes; `keepalive` allows 65,536. A typical batch is 33,802 bytes.
- A full queue of 2,000 events takes 1.07 MB of localStorage, which photos share (`lib/stop-photos.mjs`).

## Earlier findings (pass 3) at 2bc65a3

| ID | Lead's call | Status | Evidence |
|---|---|---|---|
| H1 | Memo as written | Met | [PGlite probe] `p4-h1-d19.out`: <ul><li>case C: 0; case E: 1</li><li>a prompt on the first walk's day: 0; on the start's day: 0; the day after the start: 1; no prompt: 1</li><li>all match the memo</li><li>case D: all four variants read `not_yet_observed`</li></ul>No view still reads a `team` cue. Rule at m2:586-587, 396-401, 447 |
| M1 | No visitor erasure rows | Met; the device half is P4-2 | <ul><li>`v3-erasure-growth.out`: 0 rows after 2,000 + 3,000 cycles</li><li>a guest's erasure keeps its row and ignores its late event</li></ul> |
| M2 | 300 per guest, 30,000 pool, daily check | Met as called; see P4-3, P4-9 | <ul><li>a guest sending 400: 300 inserted, 100 capped</li><li>an account: 2,000, at 1,000 per install</li><li>pool: 30,000</li><li>daily check at spec lines 330-333</li></ul> |
| M3 | — | Met | [unit test] both M3 tests fail on 553031a and pass at 2bc65a3; `v3-f27` passes |
| M4 | — | Met | Letters a–p; the contract test sends 900 hash ids, all inserted |
| M5 → decision 19 | Every walk from the enrolment day | Met; see P4-4, P4-8 | Dry run T3, T8 and T18 pass; `p4-h1-d19` (case 3): the enrolment walk isn't a return |
| L1 | Final from the 8th day | Met | <ul><li>first walk 37 days ago: `not_yet_observed`</li><li>a late walk dated the window's last day is accepted and reads `succeeded_window_open`</li><li>38 days ago: `not_within_30_days`</li><li>gate reading: "final from 8 February 2027"</li></ul> |
| L2 | — | Met | <ul><li>windows read "(38)"</li><li>stated counts 90/90 and 29/29 match the real runs (27 + 8 + 10 + 22 + 7 + 5 + 5 + 6)</li></ul> |
| L3 | The gate shows code entries | Met; see P4-4 | <ul><li>columns: 17 codes from the link, 1 re-entered, on both rows (dry run)</li><li>a per-code view exists</li></ul> |
| L4 | — | Partly met (P4-5) | Passes only with a fake link that throws |
| L5 | Labelled forgeable | Partly met (P4-10) | Labels in the spec only |
| L6 | — | Met, or accepted in the spec | <ul><li>restore overshoot: 5,099 live on the old m1, 5,000 now</li><li>`memory_viewed` subset claim: the test fails on b9e28bc and passes now</li><li>three edges accepted in spec risk 6 (lines 685-687)</li><li>`installId()` exists for `p_install`</li></ul> |
| Tester codes | Random 10 letters; people and browsers per code | Met; see P4-4, P4-7 | <ul><li>`^[a-z]{10}$` enforced; `pilot01` refused (two pass-3 scripts needed new codes)</li><li>per-code view exists</li></ul> |
| Cap rename | `20261219232505`, production order | Met | <ul><li>byte-identical to b9e28bc's (`cmp`)</li><li>165/165 with `MIGRATION_ORDER=production`</li><li>[prod read-only] function and trigger hash-equal to the file: not security definer, empty search_path, execute only for postgres</li></ul> |

## Before and after (b9e28bc → 2bc65a3)

| What | Before | After |
|---|---|---|
| H1 case C, gate | 1 | 0 |
| H1 case E, gate | 0 | 1 |
| M1 erasure rows after 2,000 cycles | 2,000 | 0 |
| M2 per guest a day | 2,000 | 300, plus a 30,000 pool |
| L1, 37 days | `not_within_30_days` | `not_yet_observed` |
| L6 restore | 5,099 live | 5,000 live |
| Code `pilot01` | Accepted | Refused |
| Client tests on 553031a | — | 25/29 (L4, L6 and both M3 tests fail), 29/29 now |

## Scores (Super Plan §7, scoped to this range)

- **Reliability and control: 3/4.**
  - Evidence: 165/165 tests in both orders; 30/30 client; 464/464 for `npm test` plus 7/7 hooks; tests fail on the old code first; event ids are idempotent; the L1 boundary is exact.
  - To raise it: P4-2, P4-3, P4-5, and a device e2e covering a walk, a flush and the views.
- **Accessibility and legibility:** not tested; there's no UI in this range.
- **Visual excellence and consistency:** not tested; there's no UI in this range.
- **Relevance and decision quality: 3/4.**
  - Evidence: the gate and the north star follow the memo in all 7 H1 cases, the decision-19 floor and L1.
  - To raise it: P4-4 with a realistic dry run, P4-8 wording, P4-10 labels.
- **Emotional clarity and user agency: 2/4.**
  - Evidence: switching off sends what was queued while the copy promises one note (P4-1); erasure can't clear the queue (P4-2); a typo silently overwrites a code (P4-7).
  - To raise it: fix those three.
- **Privacy, cost and performance: 3/4.**
  - Evidence: no coordinates, time of day or names in any shape; walk ids that would be refused are hashed; M1 adds 0 rows; m2 adds no Google calls; production database is 14 MB.
  - To raise it: P4-11, plus an events_today alarm in the daily check (P4-3).

## What I couldn't test

- The app wiring, which doesn't exist yet. Until it does, none of these can be judged:
  - the emit points;
  - `app_opened` and `walks_browsed` once per session;
  - the `api_usage` diff on pagehide;
  - `readLinkFlags` running before the first track;
  - `signedIn` always getting `permanent`;
  - the instance getting `ensureSession`;
  - erasure clearing the queue;
  - the async chain on iOS pagehide;
  - the switch and Profile entry UI;
  - every walk id going through `analyticsWalkId`.
- No e2e and no browser runs, and port 3397 was unused, for the same reason. impeccable wasn't used because no UI changed.
- Concurrency (P4-9): PGlite has one connection.
- Real supabase-js and JWT behaviour against Supabase itself: I used a stub fetch only.
- Production's anonymous sign-in limit: Auth settings can't be read through SQL.
- The production dry run itself, which is yours.

## Commands run and results

All outputs are in `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs-pass4/`.

| Command | Result | Output |
|---|---|---|
| `git archive 2bc65a3`, exported to `tree/` | Export made | — |
| `node --test supabase/tests/` | 165/165 | `sqltests-2bc65a3.out` |
| `MIGRATION_ORDER=production node --test supabase/tests/` | 165/165 | `sqltests-2bc65a3-production-order.out` |
| Client tests | 30/30 | `clienttests-2bc65a3.out` |
| `npm test` | 464/464, plus hooks 7/7 | `npmtest-2bc65a3.out` |
| New SQL tests on b9e28bc's m1 and m2 | 123/139, 16 fail | `sqltests-new-tests-old-sql.out` |
| New client tests on 553031a | 25/29 | `clienttests-new-tests-553031a.out` |

- **Probes:**
  - `p4-h1-d19.out`
  - `p4-m1-m2-l1.out`
  - `probes/p4-link-refusal.out`
  - `probes/p4-client-probes.out`
  - `probes/p4-switch-hash.out`
  - 10 pass-3 scripts re-run, as `v3-*.out`; two were adapted to 10-letter codes.
- **Production** [read-only, aggregate queries only]:
  - `list_migrations`: 20 migrations, the last `20261219232505`.
  - One `select` returned:
    - cap function md5 `2e65258f…` and trigger md5 `aa7a5c7d…`, both equal to the local build;
    - no `analytics_events`, `profile_items` or `analytics` schema;
    - `walk_events`: 15 rows, 144 kB;
    - database 14 MB, Postgres 17.12.

## Privacy, sync and billing implications

- **Privacy:**
  - Nothing is collected until the client is wired and switched on.
  - P4-1 and P4-2 decide whether "off" and "delete" hold on the device.
  - Hashed walk ids can be reversed with a list of candidate places (P4-12).
  - Supabase's gateway logs still keep IP and time (known, F22).
- **Sync:**
  - The sync client (after this range) expects an `onReset` hook to clear the analytics queue; P4-2 provides it.
  - `walk_events` stays outside the pool: about 82 KB per guest a day, by design.
- **Billing:**
  - No Google calls are added.
  - Analytics' worst case is about 13 MB a day; a pool attack stays under the 25 MB alarm (P4-3).
  - No paid tools were used.

## Priority and next step

1. **Engineer, before wiring, tests first (about 1 h):** P4-2, P4-5, P4-6, P4-7, and P4-1 once you've decided.
2. **Engineer, SQL, before applying or as a follow-up (about 1 h):**
   - P4-3: the pool exemption;
   - P4-4: count people as accounts and guests, and re-seed the dry run;
   - P4-10: the labels;
   - optionally P4-9.
3. **Lead:**
   - decide P4-1;
   - run the production dry run;
   - add the events_today alarm to the daily check.
4. **After wiring:** a device e2e against mock Supabase on port 3397, covering:
   - an offline walk, then the guest, then a flush;
   - sign-in with an ownerless walk queued;
   - erasure clearing the queue;
   - switching off.

## Decisions for the founder or lead

- **Lead:** when someone switches off, drop what's queued (recommended), or keep sending it and say so in the copy.
- **Lead:** exempt enrolled codes from the 30,000 guest pool (recommended), or accept that a determined troll can stall testers' events.
- **Lead:** count people per code as accounts and guests only (recommended), or keep counting browsers without a session and rewrite the view's rule.
- **Founder:** for decision 19's "any browser", keep the per-person rule as built and reword the memo to "any account or guest session", or add browsers to the unit.
- **Lead:** Profile entry accepts exactly 10 letters, and there's a view of unknown codes (recommended).
- **Lead:** the app's analytics instance gets the walk-start guest sign-in (`excursionSession`), and the flush before sign-in never creates a guest.

I skipped the sync commits after `2bc65a3`, concurrency on real Postgres, and all UI and e2e, since nothing is wired yet. The risk: the attacker costs in P4-3 and P4-9 come from PGlite and reasoning, not from measurements on production Supabase.
