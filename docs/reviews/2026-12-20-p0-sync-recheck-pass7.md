<!-- Filed verbatim by the lead on 2026-12-20, from the critical reviewer's report (read-only agent, archive of 43c6b47). -->

# Pass 7: re-check of `feat/p0-sync` 26400b7..43c6b47

I checked an archive of 43c6b47. I wrote nothing in any worktree or in production. Probes and outputs are in `/private/tmp/claude-501/s/177148314660/scratchpad/review-sync-pass7/probes/`, called `$P` below.

## Verdicts

1. **Can the sync client be wired in? Yes.** All five P6 findings are met. Fix P7-1 and P7-2 before it reaches people; both are small changes in `lib/`.
2. **Is m2 fit for a production dry run, then for applying on its own? Yes to both.**
   - It is byte-identical to 26400b7 (blob `ceda47b`).
   - I rehearsed your prepared `dry-run-m2.sql` in my own PGlite on the 20 live migrations. All 8 checks pass, it always raises, and the catalog is unchanged (`$P/lead-dryrun.out`). Its SQL is this file without `begin;` and `commit;`.
3. **Is m1 fit for a production dry run? Yes.** Its only change is the "already" check moving above the expiry check (m1:296). `dry-run-m1.sql` gives the same result, with and without m2 in place.

**Order: I see no reason against m2 first.**
- **m2 before m1:** SQL 195/195, and pg17 9/9 on 17.12.
- **m2 alone:** logging, erasing and pruning work (`$P/m2-alone.out`), and the gate and metric suites pass 34/34.
- **After a simulated rename of m2 to a production stamp:** 195/195 in both orders.
- **Before analytics is switched on** (not before applying m2), today's delete must erase analytics too. `deleteHistory` in `lib/profile-sync.mjs` doesn't yet. Line 234 of the analytics spec still has the order from before P4-2. Followed literally, a batch in flight leaves 2 rows; calling `forgetQueued()` first leaves 0 (`$P/p7-today.out`).
- **In the repo:** flip `UNAPPLIED` (`supabase/tests/pglite.mjs:16`), and drop m2 from it once it's live.
- **Your comment-free version** builds the same database, but its function bodies lack the repo's comments. Apply the full file, or commit the short one.

## P6 findings

| ID | Status | On 43c6b47 |
|---|---|---|
| P6-1 | Met | The retry after 24 h hears `already`, the walk moves, and there is no false line. Another account still hears "expired". |
| P6-2 | Met | After two taps the walk lands, with no claim or notice left. If the second redeem is lost, its claim waits and the next sync lands it. |
| P6-3 | Met | With real timers the walk is on the server within 1.9 s, and the state goes from `saving` to `synced`. |
| P6-4 | Met | It throws before any request, and the rows stay the guest's. |
| P6-5 | Met, your call included | A walk logged after the delete stays, and one logged before goes. Imports go by `startedAt`, even when edited. |

The 6 new tests fail on 26400b7's code and pass now.

## The other changes

- **Imports get `t: 0`** (`lib/item-store.mjs:64`): right. Before, editing an import cleared its mark, so an old favourite could outlive a delete.
- **`changed()` after the queues** (`lib/sync.mjs:254`): right, apart from P7-2.
- **The edited contract test:** right, and your rule requires it.
   - The old version fails on the new code; the edited one passes on both commits.
   - It still fails if `t` loses its offset, or if everything unsent is kept.
   - It passed 12 of 12 runs, three at a time. It cost one check (P7-4).

## New findings (none critical or high)

**P7-1. Medium, defect: a delete doesn't cancel an Add that is still waiting, so deleted history comes back.**
- **Repro** (`$P/p7-claim-43c6b47.out`, `$P/p7-same-43c6b47.out`): tap Add, and the redeem fails or its answer is lost. Delete the history on the laptop, or on the same phone. At the phone's next sync the walk is back on the account.
- **Origin:** mostly older than this range, and I missed it in passes 5 and 6. New here: P6-1 removed the 24 h limit for a lost answer.
- **Direction:** save `seenReset` with the claim (`lib/guest-claim.mjs:81`), and drop the claim in `redeemPending` once a later reset has been heard. The walks stay the guest's. m1 needs no change.

**P7-2. Medium, defect: `stop()` doesn't end a running cycle, so one account's unsent walks can land in the next account.**
- **Repro** (`$P/p7-stop-43c6b47.out`): A has an unsent walk, `stop()` runs mid-cycle, and B signs in in the same tab. When the leftover timer fires, B's account holds A's walk.
- **Origin:** the path through `changed()` (line 254) is new. The retry timer after a failed request (line 247) already did this.
- **Limit:** nothing leaks if sign-out clears A's copy first, as sync spec §7.3 says. It takes an expired session, or a switch that skips the clearing.
- **Direction:** a `stopped` flag, checked before each push round, before the retry timer and in `changed()`.

I tried both fixes in a scratch copy. All the P7-1 and P7-2 probes come out clean, and the suites pass 587/588. The one failure is a test of the claim's exact shape, which needs the new field.

**Low**
- **P7-3, docs:** step 1 of the analytics rollout (line 657) doesn't say to remove the file's own `begin;` and `commit;`. Run literally, it commits m2 (`$P/dryrun-literal.out`). Your prepared statement avoids this.
- **P7-4, test gap:** nothing now tests the clock offset on an imported walk's start (`lib/sync.mjs:123`). Removing it failed 2 tests at 26400b7 and fails none now. The code itself is right.
- **P7-5, no action while production hides `Date`:** if a browser could read `Date`, a walk made before the phone learned its offset would now be dropped; 26400b7 kept it (`$P/p7-late-offset-43c6b47.out`).

## Gates and scores

- `npm test` 590/590, hooks 7/7, SQL 195/195 in file and production order, pg17 9/9. The earlier probes I re-ran show no regressions.
- Production, read-only: 20 migrations, none of m1's or m2's objects, Postgres 17.12.
- Scores are unchanged from pass 6. P7-1 and P7-2 hold reliability and privacy at 3/4.

**Not tested:** UI, e2e and real tabs (nothing is wired yet); real PostgREST, Auth and Storage; a double tap on two real connections. Only the production dry run can show whether its roles and storage tables accept the changes.

Skipped: the five lock removals, because m2 and the pg17 file are unchanged and m1's change touches no lock.
Risk: the claim flow is still the least proven path until a device e2e runs it.
