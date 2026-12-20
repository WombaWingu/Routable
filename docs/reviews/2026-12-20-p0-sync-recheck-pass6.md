<!-- Independent re-check by routable-critical-reviewer, committed verbatim by the lead on 2026-12-20. Its probes and outputs are in the session scratch folder review-sync-pass6/. -->

# Pass 6: re-check of pass 5 on `feat/p0-sync` c5a2d4c..26400b7 (9 commits, read-only)

I checked a `git archive 26400b7` copy at `/private/tmp/claude-501/s/177148314660/scratchpad/review-sync-pass6/copy`; the worktree is at 26400b7 and clean. Probes and outputs are in `/private/tmp/claude-501/s/177148314660/scratchpad/review-sync-pass6/`, called `$W6` below.

## Verdicts

**(a) Can the sync client be wired into the app? Yes.**
- Every pass-5 sync finding is met. Each has a test that fails on c5a2d4c's code and passes now.
- Fold two small fixes into the wiring, because both touch the redeem flusher the wiring creates:
  - P6-3: after a delayed redeem moves the walks, nothing schedules the next sync.
  - P6-4: `redeemPending` now needs the guest store.
- Fix P6-1 and P6-2 (false "couldn't bring your walks" lines) before testers use Add.
- The spec's own wiring list stands: `unsaved()`, moving the photo and finds stores, and a device e2e on its own port.

**(b) Can analytics be switched on for about 10 people? Yes, once m2 is applied and the wiring and the iPhone check pass.**
- P5-1, P5-2 and P5-6 are met. No new analytics defects.
- The pools answer is unchanged: acceptable without a lock. The pg17 measurement is unchanged: 350 over with 8 calls and 50 left.

**(c) m1 and m2: both are fit for the lead's dry run.**
- **m2** gained the 5-line lock (P5-2). Removing it fails both new pg17 tests.
- **m1** gained a 4-line check that `visited` and `skipped` are lists (P5-5).
- **Tests:** SQL 192/192 in file order and in production order; pg17 9/9 on 17.12.
- **Option:** fold P6-1's two-line reorder into `redeem_guest_claim` first. m1 isn't applied yet, so that's free now.
- **Production, read-only, unchanged:** 20 migrations, the last `20261219232505`; none of m1's or m2's objects; Postgres 17.12.

**(d) Do the pg17 tests prove what they claim? Yes.** Each of five deliberate lock removals is caught:

| Lock removed | Failing tests |
|---|---|
| `log_events` lock | P4-9 and both P5-2 tests |
| put lock and trigger lock | 4 |
| reset lock only | 1 |
| put lock only | 1 |
| erasure lock | both P5-2 tests |

The new P5-2 tests detect waits through `pg_stat_activity`, not timing. The gaps are unchanged: the pool bound above 100 left is reasoned, not measured, and the suite runs only when asked, so keep it in the pre-apply checklist.

## Pass-5 findings

| ID | Status | Evidence |
|---|---|---|
| P5-1: a guest's delete throws on the real client | **Met** | <ul><li>`$W6/probes/p5-real-client.out`: `{"analyticsForgotten":true}`, and `forget_my_analytics` is sent.</li><li>New `lib/real-client.test.mjs` (6 tests, real `createClient`): a guest's delete with 200, a network failure and 500, none of which throw.</li><li>The test fakes now return then-only builders (`lib/sync.test.mjs`, `lib/guest-claim.test.mjs`, the contract stand-in).</li></ul> |
| P5-2: the erasure races `log_events` | **Met** | <ul><li>pg17: both P5-2 tests pass.</li><li>Removing the erasure lock fails both: `$W6/mut-m5.out`.</li><li>The remaining gap (a visitor browser linked to the account) is written down as a shortcut in m2.</li></ul> |
| P5-3: walks moved locally before the redeem | **Met**, with new edge cases P6-1 to P6-4 | `$W6/probes/p6-claim-probes.out`:<ul><li>Redeem lost at the network, then expired: the guest keeps the walk, the walk log stays the guest's, nothing is split, and the refusal line shows.</li><li>One 429: the claim is kept, and the retry moves the server rows and the walks together.</li></ul> |
| P5-4: a walk finished offline after a delete is lost | **Met** | `$W6/probes/p6-reset-settings-poison.out`:<ul><li>P3: the walk finished offline after the delete is kept, with its photo, and is pushed back.</li><li>P3b: a walk that ended before the delete goes.</li><li>P3c: another phone's walk comes back on the tablet.</li></ul> |
| P5-5: a malformed row stalls sync, shown as "offline" | **Met** | <ul><li>Only status 0 counts as offline. A bug counts as a failed attempt, and "failed" shows after 3 (unit test).</li><li>A put with `visited: null` is now refused (`invalid`, then `rejected`).</li><li>A malformed row from before the check: device B keeps syncing (P7, same file).</li></ul> |
| P5-6: analytics sends during the pause | **Met** | `$W6/probes/p5-forget-inflight.out`: only the first batch goes; the kept walk's 2 events wait for `resume()`. |
| P5-7: duplicate list after a claim | **Met** | `$W6/probes/p6-claim-probes.out` P2: one list on the server, with both members re-keyed onto it. |
| P5-8: a setting skipped after a delete | **Met** | Same file, P4: the device that deleted shows `new.jpg`. |
| P5-9: unbuilt spec claims | **Met (docs)** | <ul><li>The weekly full pull is dropped (the lead's call).</li><li>`unsaved()`, the photo and finds moves, and the device e2e are listed under "Built with the wiring".</li></ul> |
| P5-10: spec drift | **Met (docs)** | <ul><li>The link sample now reads `^[a-z]{10}$`.</li><li>The rollout table has the 20,000-event alarm.</li></ul> |
| P5-11: two retry rules | **Met** | One `retryable()` serves the walk log and the redeem. |
| P5-12: retry timing in the copy | **Met (docs)** | — |

**Tests first:**
- The new client tests on c5a2d4c's modules (with shims for the two new exports): 13 fail across 6 files (`$W6/newtests-oldlib-*.out`).
- The new SQL tests on c5a2d4c's migrations: only the P5-5 check fails (`$W6/sqltests-newtests-oldsql.out`).
- The pass-4 probes give identical results on 26400b7 and c5a2d4c (`$W6/probes/p4-*-26400b7.out`).

## New findings

There are no critical, high or medium findings.

### Low

**P6-1. If the redeem lands but its answer is lost, and the retry comes after the 24 h expiry, the server rows are already the account's while the phone says "We couldn't bring your walks over".** *Defect, in m1.*
- **Repro:** `$W6/probes/p6-lost-answer-expiry.out`.
  - The walk log row is the account's.
  - The retry after 24 h gets "expired".
  - The guest still holds the walk record, and the refusal line shows.
  - Tapping Add again heals it.
- **Cause:** m1:295 checks expiry before m1:298's "already claimed by you" check.
- **Impact:** a false line and a temporary split. If the person chooses Leave and later signs out, the walk records are discarded while their log stays with the account.
- **Fix:** put line 298 before line 295.

**P6-2. A double-tapped Add moves the walks but leaves the refusal line showing.** *Defect.*
- **Repro:** `$W6/probes/p6-double-tap.out`. The calls are serialized as separate connections would run them: begin t1, begin t2, redeem t1 refused, redeem t2 moves.
- **Cause:** the first tap's refusal sets `claimNotice`, and also clears the pending claim, at `lib/guest-claim.mjs:80`. The second tap's success never clears the notice.
- **Impact:** if the second redeem had failed at the network instead, its pending claim would already be gone. The walks stay with the guest, and Add can be tapped again.
- **Fix:**
  - On success, also set `claimNotice: null`.
  - On a refusal, clear only the claim whose token was redeemed.
  - Or disable Add while it runs. AC-16 expects double taps to be handled.

**P6-3. After a delayed redeem lands inside a sync, the moved walks wait as "saving" until the next trigger.** *Defect.*
- **Repro:** `$W6/probes/p6-flusher-move.out`. One walk is pending, the state shows `saving`, no timer is scheduled, and the walk isn't on the server.
- **Cause:** `flushAll()` runs after the push (`lib/sync.mjs:253`), and nothing calls `changed()` afterwards. The state never becomes "slow" either.
- **Fix:** one line after `flushAll()`: `if (store.pending().length) changed();`.

**P6-4. Wiring hazard: `redeemPending` now needs `guest`. A flusher passed without it throws after the server has moved the rows, and the error is swallowed.** *Wiring hazard.*
- **Repro:** `$W6/probes/p6-claim-edges.out` P6e.
  - TypeError: Cannot read properties of undefined (reading 'entries');
  - the server rows are the account's;
  - the guest still holds the walks;
  - the claim stays pending, and the state reads `synced`.
- **Fix:** check `guest` before the RPC, or have `createSync` build the redeem flusher itself.

**P6-5. A past walk logged on an offline phone after a delete elsewhere is removed when the phone hears; a favourite made at the same moment stays.** *Pre-existing rule, not changed in this range; needs a decision.*
- **Repro:** `$W6/probes/p6-logged-after-reset.out`.
- **Cause:** never-synced walk records are judged by `startedAt` (`lib/sync.mjs` `after()`), which for a logged walk is in the past.
- **Fix:** for records this device created, use their first write `t`; keep `startedAt` for legacy imports.

### Opinion

- **The `setMerge` fallback.** It treats a malformed side as "removed everything", so P7 lost stop `s1`. Treating it as unchanged (the base) would keep it. m1's check now makes this unreachable except through direct SQL, so this is taste.
- **A remaining P5-7 race.** If another device creates a list of the same name between this browser's pull and its push, a duplicate still lands. That is rare, and I didn't probe it.

## Scores (Super Plan §7, scoped)

| Dimension | Score | Evidence | What raises it |
|---|---|---|---|
| Reliability and control | 3/4 (was 2) | Pass-5 defects fixed, each with a test that failed first; real-client tests; contract 192/192; pg17 9/9, all 5 lock removals caught | P6-1 to P6-4 fixed; a wired device e2e |
| Accessibility and legibility | Not tested | No UI in this range | — |
| Visual excellence and consistency | Not tested | No UI in this range | — |
| Relevance and decision quality | 3/4 | Pass-4 measurement probes are identical | Real pilot data |
| Emotional clarity and user agency | 3/4 (was 2) | Pass 5's three untrue states are fixed. P6-1 and P6-2 show a false refusal line, and P6-3 a stuck "saving", in edge cases [probe] | Those fixed; copy checked in the UI |
| Privacy, cost and performance | 3/4 (was 2) | Both erasure gaps are closed (real client; lock on 17.12). The linked-visitor gap is documented | Observed on real PostgREST after m2 is applied |

## What I couldn't test

- No wiring exists, so there was no UI, no e2e and no browser test.
- Real PostgREST, Auth and Storage; real tabs; an iPhone; the production dry run.
- The double tap: PGlite has one connection, so I serialized the calls as separate connections would order them. I didn't run it on two connections.

## Commands run and results

| Command | Result |
|---|---|
| `npm test` | 583/584 |
| `node --test .claude/hooks/` | 7/7 |
| SQL suites, file order and production order | 192/192 each |
| Client suites (7 files) | 122/122 |
| `npm run test:pg17` | 9/9 on 17.12 |
| Lock removals M1 to M5 | Each caught (`$W6/mut-m1.out` to `mut-m5.out`) |
| New tests on old code | 13 client failures; 1 SQL failure |
| Production, read-only | `list_migrations`, plus one `to_regclass`/`pg_proc` count. No writes |

The one `npm test` failure is `lib/google-mock.test.mjs:117`, "a place closing within the hour". It depends on the time of day: I ran it at 23:23, and it fails on c5a2d4c too. It is outside this range. Because `npm test` stops at that failure, I ran the hooks suite separately.

## Privacy, sync and billing implications

- **Privacy:** both erasure gaps are closed.
- **Sync:** what's left are claim edge cases (P6-1 to P6-4) and one decision on the reset rule (P6-5). No data is lost in P6-1 to P6-3 if the person taps Add again.
- **Billing:** no change. No Google calls; one advisory lock added per erasure.

## Next step

1. The engineer fixes P6-3 and P6-4 within the wiring, and P6-1 (in m1, before the dry run) and P6-2, each with a test first.
2. Then the lead runs the m1 and m2 dry run.

## Decisions for the lead

- P6-5: should a past walk logged after a delete stay, judged by when it was created? I recommend yes.
- P6-1: fold the two-line reorder into m1 now (free while m1 is unapplied), or later as a `create or replace`.

Not checked: wiring, UI, e2e, real PostgREST, Auth and Storage, and a double tap on two real connections. Risk: the claim flow is still the least proven path, and only a device e2e will show how it behaves end to end.
