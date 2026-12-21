<!-- Independent review by routable-critical-reviewer, committed verbatim by the lead on 2026-12-19. Its probes and outputs are in the session scratch folder review-sync-pass5/. -->

# Pass 5 review: `feat/p0-sync` 2bc65a3..c5a2d4c (19 commits, read-only)

Reviewed on a `git archive` copy of c5a2d4c at `/private/tmp/claude-501/s/177148314660/scratchpad/review-sync-pass5/copy`. The worktree is still at c5a2d4c and clean. Every probe and its output is under `/private/tmp/claude-501/s/177148314660/scratchpad/review-sync-pass5/` (written `$W` below).

## Verdicts

**(a) Is the sync client fit to wire into the app? Yes, after five fixes, each with a test first, and one decision (P5-4).**
- **The fixes:**
  - P5-1: guest delete with the real supabase-js client;
  - P5-3: claim order, plus retrying 408 and 429 in the redeem;
  - P5-5: a TypeError is shown as "offline" forever;
  - P5-7: same-name list merge before the first pull;
  - P5-8: settings skipped after a local reset.
- **What is sound:**
  - the store, the merge, the outcomes and the cursor pass the contract test against the real m1 (191/191 SQL tests, both orders);
  - the locks hold on Postgres 17.12.
- **The test fakes hid P5-1.** Their `rpc` returns a native Promise. supabase-js returns a builder with no `.catch`.
- **Wiring musts carried forward:**
  - `unsaved()` for the sign-out check (P5-9);
  - moving the photo and finds stores on claim and upgrade;
  - a device e2e against mock Supabase.

**(b) Is the analytics client fit to switch on for about 10 people? Yes, after P5-6 (one line), P5-2 (m2, one line) and P5-1.**
- P5-1 is needed because a no-session guest's analytics erasure runs through `sync.deleteHistory`.
- All pass-4 client items are met or partly met; see the table below.
- Existing gates still apply: the wiring, m2's dry run and a real-iPhone check.

**(c) Can m1 and m2 be applied to production?**
- **m2: yes, after adding one line to `forget_my_analytics` (P5-2) and the lead's dry run.**
  - It is `create or replace`, so it could also follow straight after, before testers start.
- **m1: yes, after the dry run, applied together with the sync client's wiring (as Op 17 decided).**
  - This range changed only the `server_now` column in m1. A changed return type is fine on a fresh apply.
  - m1 doesn't touch writes to `profile_state`, so the current app keeps working if m1 goes first.
- **Production matches the assumption** [prod read-only]:
  - 20 migrations, the last being `20261219232505`;
  - `profile_items`, `analytics_events`, `private.guest_claims` and the `analytics` schema are all absent, and none of the 5 new functions exist;
  - Postgres 17.12.
- After applying, rename both files to production's stamps, as already planned in PROGRESS.

**(d) Do the pg17 tests prove what they claim? Yes, for per-account ordering and the per-caller `log_events` lock. Each lock I removed failed the matching test.**
- **Gaps:**
  - the erasure against `log_events` race isn't covered, and fails (P5-2);
  - the pool bound is measured only with 50 left, so the `min(left, 100)` part is reasoning;
  - "two creates give applied and conflict" passes even without the advisory lock, because the unique index gives that outcome. That still matches its claim;
  - the suite is opt-in, so make `npm run test:pg17` part of the pre-apply checklist.

**Pools: acceptable without a lock for a pilot of about 10 people.**
- **How big the overshoot is:**
  - At most (calls at once − 1) × min(left, 100): measured as 350 over with 8 calls and 50 left, on 17.12.
  - It happens once per pool per day. After a pool passes its limit, every later call reads 0 left.
  - Calls at once are bounded by PostgREST's connection pool. Even at 20, that is under 2,000 events, about 0.4 MB at the measured 219 B per event.
- **Enrolled testers skip both pools.** Probe: with the guest pool full, a tester's walk is inserted.
- **A lock per pool would make every visitor and guest call wait on one key.** A flood would then slow legitimate calls instead of being capped.
- The pools guard size and cost. They aren't a privacy or correctness boundary.
- Keep the 20,000 events alarm, and add it to the rollout table (P5-10).

## Pass-4 findings this range touches

| ID | Status | Evidence (all run at c5a2d4c) |
|---|---|---|
| P4-1 switch-off sends the queue | **Met** | <ul><li>`$W/probes/p4-probes-rerun-c5a2d4c.out` (1): sent after the switch is only `["analytics_off"]`; 0 left. Pass 4 sent 4 events.</li><li>The 2 new P4-1 tests fail on 2bc65a3's module.</li></ul> |
| P4-2 module can't clear its queue | **Partly met** | <ul><li>`forgetQueued` exists and is awaited before the server erasure (`lib/sync.mjs:306`) and on a reset heard later (`:125`). The visitor case holds.</li><li>Still open:<ul><li>the kept walk's events go out during the pause (P5-6);</li><li>the guest path's erasure call throws on the real client (P5-1);</li><li>the server side has a race (P5-2).</li></ul></li></ul> |
| P4-3 guest pool blocks testers | **Met** | <ul><li>`$W/probes/p4-m1-m2-l1-c5a2d4c.out`: after 100 × 300 guest events, a tester's walk gives `inserted 2`. Pass 4 gave `capped 2`.</li><li>The alarm is in analytics spec line 336 but missing from the rollout table (P5-10).</li><li>The "P4-3" and "Op 29" SQL tests fail on 2bc65a3's SQL.</li></ul> |
| P4-4 people per code | **Met** | <ul><li>`$W/probes/p4-h1-d19-c5a2d4c.out` case 1: `people 1, browsers 1`. Pass 4 read 2 people.</li><li>The dry run now opens the link as a visitor (`gate-dry-run.test.mjs` diff), and the expected rows changed to T1 1, T4 2, T8 2, and 26 people in all traffic.</li><li>The O7 test fails on the old SQL.</li></ul> |
| P4-5 the link never throws | **Met** | `$W/probes/p5-link-retry.out`, real supabase-js with a stub fetch: <ul><li>a 403 makes `linkInstall` throw `42501`;</li><li>offline, it throws;</li><li>the instance is refused, retries, is accepted, then stops.</li></ul> |
| P4-6 guest created during sign-in | **Met** | <ul><li>Re-run (2): `beforeAuthChange` created 0 guest sessions. Pass 4 created 1.</li><li>The default `ensureSession` is now the walk's guest sign-in.</li><li>2 tests fail on the old module.</li></ul> |
| P4-7 code shape | **Met** | <ul><li>Re-run (3): 11 letters, 9 letters and `pilot01` are refused; 10 letters are accepted.</li><li>The `analytics.unknown_codes` view exists. A well-formed wrong code still replaces a right one, but it now shows in that view, which is what pass 4 asked for.</li><li>A stale sample remains in the spec (P5-10).</li></ul> |
| P4-8 per person, not per browser | **Met (wording)** | <ul><li>The memo (main checkout, line 18) now says "any guest or account"; analytics spec line 247 matches.</li><li>Behaviour unchanged as decided: case 2 is still `false`.</li></ul> |
| P4-9 parallel calls overshoot | **Met for one caller; pools as designed** | <ul><li>pg17 P4-9 passes.</li><li>Removing the lock (mutation M1) fails it: `waited false`, second `[40, 0]`, total 330 against 300.</li><li>The pools' overshoot is documented at m2:214-217 and measured.</li></ul> |
| P4-10 forgeable labels | **Met** | "Forgeable" appears in the comments of `north_star_30d`, `activation_7d`, `social_conversion_14d`, `recommendation_acceptance_weekly`, `decision_time_weekly`, `api_spend_weekly` and `metric_summary`. The gate's all-traffic `reading` starts with "FORGEABLE". |
| P4-11 deny-list | **Met** | <ul><li>Re-run (1): one-stop drafts (a Google place, an OSM id, a name) are all hashed.</li><li>The allow-list is at `lib/analytics.mjs:80-92`.</li></ul> |
| P4-12 pseudonymous | **Met (wording)** | <ul><li>Analytics spec line 316.</li><li>Reversal still takes 3.8 s over 2,000 places, unchanged by design.</li><li>The privacy notice people read isn't in this range.</li></ul> |

Pass-3 items reached through these:
- L4 is met through P4-5.
- L5 is met through P4-10.
- M2 is met through P4-3 and P4-9.
- M1's device half is partly met, as P4-2.

**Were the tests written first?**
- The new SQL tests run against 2bc65a3's m1 and m2: 184/190, plus one file-level error. The 6 failures are O7, Op 29, P4-3, P4-9, `unknown_codes` and the §8.2 `server_now` test (`$W/sqltests-newtests-oldsql.out`).
- The new analytics tests run against 2bc65a3's module, with a one-line export shim: 26/39 (`$W/clienttests-newtests-oldanalytics.out`).

## New findings

There are no critical findings.

### High

**P5-1. A guest with no session who deletes walk history: with the real supabase-js client, the call throws after the local delete, and the analytics erasure never runs.** *Defect.*
- **Repro:** `$W/probes/p5-real-client.mjs`, whose output is in `p5-real-client.out`. It uses the real `createClient` with a stub fetch.
  - `typeof client.rpc('x').catch` is `undefined`.
  - `createSync({owner: "guest", uid: null}).deleteHistory()` threw `TypeError: client?.rpc(...).catch is not a function`.
  - Items left on the device: `[]`. Requests sent: none.
- **Code:** `lib/sync.mjs:309-310`. `applyReset` runs first, then `.catch` is called on a PostgREST builder, which defines only `then`.
- **Why the tests pass:** the fakes' `rpc` is async (`lib/sync.test.mjs:42-62`; the stand-in in `supabase/tests/sync-contract.test.mjs`). The guest delete tests at `lib/sync.test.mjs:518-535` therefore pass.
- **Impact:**
  - Who is affected: browsers that never started a walk. Pilot testers who walk have a session.
  - R1.9: the visitor's analytics are never erased.
  - The app receives an exception, so the confirm step would show "nothing is deleted" (durability §9.4, step 5) after this browser's walks were deleted. That line would be untrue.
- **Direction:**
  - Use `const { error } = await client.rpc(...)` inside a try.
  - Make the fakes' `rpc` return a then-only builder.
  - Add one test with the real `createClient` and a stub fetch, as the P4-5 test already does.

### Medium

**P5-2. `forget_my_analytics` doesn't take the caller's `log_events` lock, so a batch from the same person in flight on another tab or device survives the erasure.** *Defect.*
- **Repro on Postgres 17.12:** `$W/mut/probe-forget/supabase/pg17/probe-forget.pg17.mjs`.
  - **Shipped m2** (`$W/probes/p5-forget-lock-shipped.out`):
    - Probe A: a batch was in flight while the erasure ran. The erasure didn't wait, and 3 events were left.
    - Probe B: `log_events` arrived while the erasure was open. 2 events dated before the erasure day were left.
  - **With one line added** after the "Nothing to forget" check (`$W/probes/p5-forget-lock-fixed.out`): both probes pass with 0 left. Separately, the pg17 suite passes 9/9 and the SQL suites 191/191 in both orders.
    ```
    perform pg_advisory_xact_lock(hashtextextended('log_events:' || coalesce(me::text, p_install::text, ''), 0));
    ```
- **Code:**
  - `log_events` takes the lock at m2:218.
  - `forget_my_analytics` (m2:308-324) takes none. Under read committed, its delete can't see the uncommitted insert, and `log_events` can't see the uncommitted erasure row.
- **Impact:**
  - Breaks the rule "the database ignores events dated before the reset day, and that day's events from any other browser" (sync spec line 747) in a narrow window.
  - The fix also covers the cross-tab case that `forgetQueued` can't reach.
  - **Residual:** visitor events from another browser that was linked to the account (locked by install, not by account) aren't covered.
- **Direction:** add the line, and turn the probe into a pg17 test. There's no lock-order risk: `reset_walk_history` takes 7301 first and then this lock, and `log_events` never takes 7301.

**P5-3. Add moves the walks off the guest before the redeem lands. If the redeem is refused for good, the walk log and logged walks stay with the guest, the person sees "synced", and nothing offers the claim again.** *Defect against spec §7.2, which redeems (3.ii) before the local move (3.iii).*
- **Repro 1:** PGlite with the real m1, `$W/probes/p5-p6b-redeem-429.out`. One 429 on the redeem:
  - `{"moved":1,"redeemed":{"error":"Too Many Requests"}}`;
  - `meta.claim` is null, and the guest namespace is `[]`;
  - after a sync the walk record is the account's, but its `walk_events` row is the guest's, and the state is `synced`.
- **Repro 2:** `$W/probes/p5-client-pglite.out` P6. The redeem fails at the network, then the 24 h token expires. Same end state.
- **Code:**
  - `lib/guest-claim.mjs:76-78`: the move comes before the redeem.
  - `:90`: 408 and 429 drop the claim, while `flushWalkEvents` retries them (`lib/sync.mjs:200`, the lead's Op 29 rule).
- **Impact:**
  - A logged walk's activity and photo rows stay with the guest, so the account's record points to photos it can't read.
  - Sign-out discards the guest session (D5).
  - For walks from the catalogue, the walk log rows (read by `lib/profile-sync.mjs:123`) stay with the guest.
- **Direction:**
  - Retry 408 and 429 (one line).
  - Keep the guest's copies until the redeem succeeds, or move them after it.
  - On a refusal for good, say so and bring the claim step back.

**P5-4. A walk in progress when history was deleted on another device, but finished offline before this phone heard about it, is deleted along with its photos.** *Spec conflict; needs a decision.*
- **Repro:** `$W/probes/p5-client-pglite.out` P3.
  1. The phone starts a walk and syncs it.
  2. The laptop deletes history.
  3. The phone, offline, finishes the walk and adds a photo memory.
  4. The phone reconnects.
  - Result: `kept? no`; removed `[walk, memory]`.
- **Code:** `lib/sync.mjs:97, 115`. `walkingHere` needs `status === "in_progress"` at the moment the phone hears the reset.
- **The specs disagree:**
  - Durability §9.4, step 7 says "any walk in progress at the time" (main checkout, durability doc line 421).
  - The sync spec §8.2 says in-progress "whatever its time".
  - Op 29's call ("only this device's walk survives") is about whose walk it is, not when.
- **Impact:** the person who was walking through the delete loses the walk they just finished, which is the case the designer's rule protects ("someone is walking it").
- **Direction:** also keep a walk that ended at or after T (end time + offset ≥ T). This is one condition. Or keep the rule as built and change the designer's copy.

**P5-5. A malformed set field on the server stops a device's sync for good, and the device shows "offline".** *Defect (robustness). No current trigger.*
- **Repro:** `$W/probes/p5-p7-poison.out`.
  1. Device A writes `visited: null`, and the server answers `applied`.
  2. Device B, which has an edit to that walk, runs 4 cycles.
  - B's state is `offline`, from `TypeError: server is not iterable`.
  - A's later favourite never reaches B, B's own favourite never reaches the server, and B's cursor stays at 2.
- **Code:**
  - `lib/items.mjs:16-20`: `setMerge` assumes arrays.
  - `lib/sync.mjs:33`: any TypeError counts as "network".
  - `lib/sync.mjs:60`: "network" always shows "offline", never "failed".
  - The server checks only that the value is an object (m1:24).
- **Trigger today:** none. Production's 12 legacy completions have no `visited` or `skipped` [prod read-only aggregate], and the app writes arrays.
- **Impact:** any programming error in the cycle shows the same way: a total, silent stop that looks like a lost connection. That will make the wiring phase hard to debug.
- **Direction:**
  - Treat only fetch failures as network: status 0, or supabase-js's FetchError message.
  - Treat a non-array as `[]` in `setMerge`.
  - Optionally, have `put_profile_items` refuse a non-array set field as `invalid`. That is an m1 change, cheapest before m1 is applied.

### Low

**P5-6. `forgetQueued` doesn't stop the batch loop already in flight: the kept walk's events go out during the pause, the erasure then removes them, and only `walk_started` is recorded again.** *Defect.*
- **Repro:** `$W/probes/p5-forget-inflight.out`. Batches sent:
  1. `walks_browsed ×100`, before the pause;
  2. `walk_started` and `memory_created`, sent during the pause.
- **Code:** `lib/analytics.mjs:233-235` reloads the queue on each turn of the loop. The comment at `:287` ("the run in flight sends no further batch") is untrue when anything is kept.
- **Why the tests pass:** the in-flight test (`lib/analytics.test.mjs:515-531`) keeps nothing.
- **Impact:** the kept walk's memory and stop events are lost to analytics, a small undercount. No leak, because they are erased.
- **Direction:** `if (paused) break;` at the top of the loop, plus a test that keeps a walk.

**P5-7. A claim made before the account's first pull on this browser duplicates a same-name list.** *Defect against F11.*
- **Repro:** `$W/probes/p5-client-pglite.out` P2. The account's lists afterwards: `["list:list:acc","Rainy days"]` and `["list:list:g","Rainy days"]`. Their members are split between the two.
- **Code:** `lib/item-store.mjs:126` matches names only against lists already pulled to this browser.
- **Why the tests pass:** the contract test pulls first.
- **Direction:** run a pull before Add, or resolve name clashes in reconcile.

**P5-8. After "Delete my walk history" here, a setting another device changed before this one pulled it is skipped for good.** *Defect.*
- **Repro:** `$W/probes/p5-client-pglite.out` P4. The server has `new.jpg`; the deleting device still shows `old.jpg` after two more syncs.
- **Code:** `lib/sync.mjs:139` skips rows at or below `seenReset`, but settings survive a reset.
- **Direction:** exempt `setting:` rows from that guard.

**P5-9. Two things the sync spec describes aren't built.**
- **The weekly full pull from cursor 0** (sync spec line 1089, the "safety net" for the cursor rule).
  - With the guard in P5-8, it wouldn't repair that case either.
  - The locks alone carry the rule, which the pg17 tests and mutations support.
- **`unsaved(owner)`** (line 807, and the test row at line 886). The sign-out check (D5) needs it.
- **Direction:** drop the weekly-pull claim or build it. Build `unsaved()` with the wiring.

**P5-10. Doc drift in the analytics spec.**
- The link sample (line 186) still uses `^[a-z0-9]{6,12}$`.
- The rollout table's daily check (line 663) lacks the 20,000-event alarm from line 336.

### Opinion

- **P5-11.** The redeem and the walk log should share one retry rule, so they can't drift apart again (they already have, in P5-3). *Taste.*
- **P5-12. supabase-js retries a failed pull by itself:** up to 3 times, after 1, 2 and 4 s (postgrest-js 2.119.2, `DEFAULT_MAX_RETRIES = 3`). One failed cycle therefore takes about 7 s, and "failed" on server errors comes later than the 1/4/10 s backoff suggests. That's fine; just don't promise a time in the copy.

## Scores (Super Plan §7, scoped to this range)

| Dimension | Score | Evidence | What raises it |
|---|---|---|---|
| Reliability and control | 2/4 | <ul><li>For: locks proven on 17.12, with 4 deliberate breaks caught; contract test 191/191.</li><li>Against: P5-1 fails every time on the real client; P5-3 and P5-5 lose or stall silently.</li></ul> | P5-1, P5-3 and P5-5 fixed, with fakes shaped like the builder; then a wired device e2e |
| Accessibility and legibility | Not tested | No UI in the range | — |
| Visual excellence and consistency | Not tested | No UI in the range | — |
| Relevance and decision quality (the gate's measurement) | 3/4 | P4-3, P4-4, P4-7 and P4-10 met on probes and SQL; the dry run matches the pre-registered rows | Real pilot data reconciled against the devices' logs |
| Emotional clarity and user agency | 2/4 | The states and the three-attempt rule are built as decided. Three paths tell the person something untrue: "nothing deleted" (P5-1), "synced" (P5-3), "offline" (P5-5) [probe] | Those three fixed; checking the copy in the UI |
| Privacy, cost and performance | 2/4 | <ul><li>For: switching off sends only `analytics_off`; walk ids pass an allow-list; pools bounded; no Google calls in these modules.</li><li>Against: two erasure gaps (P5-1, P5-2).</li></ul> | P5-1 and P5-2 fixed, with tests |

## What I couldn't test

- Nothing in `app/` imports these modules (checked with grep), so there was no browser run, no e2e and no UI or accessibility review.
- Real PostgREST, Auth and Storage weren't tested. PGlite and the pg17 run call the SQL directly, with the request claims set.
- Whether the database API exposes the `Date` header (the lead's open check).
- Web Locks across real tabs, and Safari's storage eviction.
- The real network timing of the state machine.
- A real iPhone.
- m1 and m2's production dry run: that's the lead's job and needs the founder's yes.

## Commands run and results

| Command | Result |
|---|---|
| `npm test` on the copy | 568/568, plus hooks 7/7 |
| `node --test supabase/tests/`, in file order and with `MIGRATION_ORDER=production` | 191/191 both |
| Client suites (sync, item-store, items, guest-claim, legacy-import, analytics) | 107/107 |
| `npm run test:pg17` | 7/7 on 17.12 |
| Lock removed from `log_events` / from put and trigger / from reset only / from put only | 1 / 4 / 1 / 1 tests fail (`$W/mut-m1.out`…`mut-m4.out`) |
| New SQL tests on old SQL; new analytics tests on the old module | 6 failures; 13/39 fail |
| Pass-4 probes re-run | `$W/probes/p4-*-c5a2d4c.out`, `p4-probes-rerun-c5a2d4c.out` |
| Pass-5 probes | `$W/probes/p5-*.out`; the harnesses are in `$W/mut/probe-client/supabase/tests/zz-probe-*.mjs` |
| Production, read-only: `list_migrations`; `to_regclass`, `pg_proc` and `pg_namespace` counts; completions counted by `visited` type | 20 migrations, the last `20261219232505`; no m1 or m2 objects; 17.12; 12 completions, none with `visited` or `skipped` |

## Privacy, sync and billing implications

- **Privacy:** P5-1 and P5-2 are both gaps in the erasure promise (R1.9). Switching off and code entry now match the spec.
- **Sync:**
  - P5-3: a claim can be lost silently;
  - P5-4: a walk finished offline is deleted;
  - P5-5: a device stalls;
  - P5-7 and P5-8: data stays consistent but is wrong on one device.
- **Billing:**
  - No Google calls.
  - Each cycle makes one GET, plus supabase-js's own retries.
  - `log_events` adds one advisory lock per call.
  - Pool overshoot is bounded at well under 1 MB a day.
  - No paid tools were used.

## Priority and next step

1. The engineer fixes P5-1, P5-2, P5-3 and P5-5, tests first. Then P5-6, P5-7 and P5-8, and the docs in P5-9 and P5-10.
2. A short re-check by re-running the saved probes.
3. The lead's m2 dry run, including the P5-2 line.
4. Wiring, with a device e2e against mock Supabase on its own port, then the two-device check and the iPhone check.

## Decisions for the lead or founder

- P5-4: does "in progress" mean at the delete (keep a walk that ended after T) or at reconnect (as built)? I recommend at the delete.
- P5-2: add the lock to m2 before applying it (recommended), or follow with a `create or replace` before testers start.
- Pools: accept them without a lock for the pilot (recommended).
- P5-9: drop the weekly full-pull claim from the spec, or build it.

What I skipped: any wiring, UI or e2e (nothing imports these modules yet), and real PostgREST, Auth and Storage. Risk: the test fakes return native Promises, so other mismatches with the real builder may be hiding until a real-client test exists.
