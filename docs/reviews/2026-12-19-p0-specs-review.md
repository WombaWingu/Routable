<!-- Independent review by routable-critical-reviewer, committed verbatim by the lead on 2026-12-19. Its scripts and outputs are in the session scratch folder review-specs/ (not kept in the repo). -->

# Critical review: the P0 sync and analytics specs, before the build (19 Dec 2026)

**Reviewer:** routable-critical-reviewer, in a fresh context and read-only.

**What I reviewed:**
- `docs/designs/2026-12-19-p0-sync-foundation.md` and `docs/designs/2026-12-19-p0-analytics-foundation.md`, at commit 896029b. HEAD 5656919 adds only PROGRESS.
- Their SQL drafts and test suites in `w2/`.
- The SQL build started while I was reviewing, so I also took a read-only snapshot of the engineer's migrations at `feat/p0-sync` 8633480, using `git show`. Nothing in `../Routable-sync` was touched.

**What I judged against:**
- Programme R1.7, R7 and R11 (with H1–H6).
- D1–D13 (QA baseline §6) and L1–L11 (research §2).
- PROGRESS decisions 9, 10 and 12, the designer's §12, and the go/no-go memo.

**Engine and production access:**
- All tests ran on PGlite 0.3.16, which is PostgreSQL 17.5. Production runs 17.12.
- On production I ran only aggregate, read-only SELECTs. I read no personal fields.
- I modified nothing in the repo, in `w2/` or in the sync worktree.

## Verdict

- **Sync core: sound.**
  - On Postgres 17.5 the spec's suites pass: sync 48/48, interleavings 4/4 (90/90 each) and backfill 10/10.
  - Server versions, compare-and-set, deletion as a row state and the reset marker close D1–D10 and L1–L6 at the SQL level.
  - Two sessions running at the same time are reasoned through in the spec, but no test exercises them.
- **Don't apply the profile_items migration to production as written,** in either the spec or the 8633480 version:
  - once a path is known, any guest can read and delete another person's logged-walk photos (F1);
  - anonymous sessions get a write path with no limit (F2).
- **Analytics:** the built branch already fixed two problems I also found:
  - event ids that carry a time of day are now refused;
  - "Delete my walk history" now erases the account's events.

  Still open, and to fix before analytics is switched on:
  - anyone can invent people in the metrics (F4);
  - decision 6's "reported alongside" numbers and the January gate have no views (F5);
  - on a shared browser, the same events count for one person but survive that person's erasure (F6);
  - erasure leaves data behind in three ways (F7);
  - time of day still arrives inside walk ids (F8).
- **Client build:** it can start from the sync spec once three things are done:
  - F1, F2 and F10 are fixed in SQL;
  - the claim-clash rule (F11) is corrected in the spec;
  - the founder decides how a guest becomes an account (F9).

## Findings, ranked

Each finding gives where it is, the evidence, whether I verified it or it is plausible, whether it blocks the build, and the smallest fix.

### High

**F1. A guest can read and delete another person's logged-walk photos. The profile_items migration (m1) introduces this.**
- **Where:**
  - Sync spec SQL, lines 557–566 ("Read/Delete claimed activity photos") and 428–435 ("Read/Delete queued files").
  - These combine with the existing policy "Manage own activity photos" (`supabase/migrations/20261121000000_create_route_schema.sql`). That policy checks who owns the activity but never checks `storage_path`.
- **Evidence:** `attack-storage.mjs`, same result on the spec SQL and on 8633480:
  - An anonymous guest adds photo rows to its own activity that point at the victim's paths. This is allowed.
  - Before m1 it can read 0 of the victim's 2 files. After m1 it can read 2 of 2.
  - It deletes one file through "Delete claimed activity photos".
  - After it runs its own `reset_walk_history()`, the victim's paths are in its `file_deletions`, and it deletes the second file through "Delete queued files".
  - The victim is left with 2 photo rows and 0 files.
  - So spec line 993 ("…and nobody else's") is false.
- **Precondition:** the attacker needs the exact path, `<uid>/<activity id>/<random>…`. Today that path appears in the owner's 1-hour signed URLs (`app/profile.jsx:276`, `app/route-list.jsx:398`). With m1, a leaked path becomes permanent read and delete access for any free anonymous session.
- **Verified** at the policy level in PGlite:
  - the Storage API applies the same row-level security;
  - in production, direct SQL deletes are blocked by `protect_objects_delete`, which is present.
- **Blocks:** applying m1.
- **Fix (about 8 lines):**
  - Add a BEFORE INSERT OR UPDATE OF storage_path trigger on `activity_photos`. For anon and authenticated callers, it refuses a path whose first two folders aren't the caller's uid and the row's `activity_id`.
  - `redeem_guest_claim` moves activities, not photo rows, so claims keep working.
  - Production read: 0 of the 1 existing rows would fail the new rule.
  - Keep the attack as a negative test.

**F2. Anonymous sessions can write without limit, and the Free plan goes read-only at 500 MB.**
- **Where:**
  - `put_profile_items` (spec lines 239, 325, 376–377) is granted to `authenticated`, and anonymous guests have that role. It checks only `auth.uid()`.
  - The database enforces 128 KB per item and 100 items per call.
  - The "512 KB per batch" limit (line 113 and §4.4) exists only on the device.
  - There is no per-account count or byte quota.
  - `log_events` has no per-session cap, and the device chooses its own install ids.
- **Evidence:**
  - `attack-exhaust.mjs` (spec and 8633480): a guest session sent 4 calls of 12.7 MB each.
    - Each call applied all 100 items, in about 80 ms in PGlite.
    - `profile_items` grew by 53.1 MB.
    - About 38 such calls would pass 500 MB.
  - `attack-cap.mjs`: after the daily visitor cap is full, a guest session still inserts 100 events with fresh install ids.
  - Production today: 14 MB, with anonymous sign-in on (11 anonymous users).
- **Already exists elsewhere:** `places` already accepts unlimited guest inserts (audit F10). m1 adds a second, faster path.
- **Verified** in SQL. I did not verify the API gateway's request-size limits.
- **Blocks:** applying m1 to production. It also contradicts decision 9.1, under which guests don't sync.
- **Fix:**
  - In `put_profile_items`, refuse callers with `(auth.jwt()->>'is_anonymous')::boolean` while `SYNC_GUESTS` is off.
  - Refuse a batch over about 600 KB (`octet_length(items::text)`).
  - Cap items per account, for example 5,000. The only production profile has 30 items.
  - Add a per-user daily cap in `log_events`.
  - Fix F10 at the same time.
  - CAPTCHA on anonymous sign-in is the founder's call (D7).
- **Note:** moving to Pro (PROGRESS item 7) turns this failure from read-only mode into disk autoscaling costs.

**F3. Anyone can fill the 100,000-a-day visitor cap. Real visitors' events are then lost without notice, and each call costs about 40 times more.**
- **Where:**
  - Analytics spec lines 178–183: the `analytics_cap` trigger runs two `count(*)` for every inserted row and returns null.
  - Line 216: a capped row is counted as "ignored".
  - Line 504: the device deletes "ignored" events from its queue.
- **Evidence:**
  - `attack-cap.mjs` (spec and 8633480):
    - a 100-event anonymous call takes 21–23 ms on an empty table and 900–940 ms at the cap;
    - a real visitor's batch at the cap returns `{"ignored":100,"inserted":0}`, which the device treats as delivered.
  - `size-check.mjs`: one day of capped visitor events takes 30.6 MB, so a script with no session reaches 500 MB in about 16 days through the cap alone.
- **Verified** in PGlite. The absolute times are from the browser engine build (WASM); the ratio is what matters. The CPU impact on the Free production instance is plausible.
- **Blocks:** switching analytics on.
- **Fix:**
  - Count once per call in `log_events`, not once per row.
  - Return a separate `capped` count, so the device either keeps those events or drops them knowingly.
  - Refuse walk events from callers without a session (F4).
  - Add a partial index on `(received_on) where user_id is null`.

**F4. Anyone with the publishable key can invent people in the metrics.**
- **Where:**
  - `log_events` is granted to `anon` (line 224).
  - The device sets `occurred_on`, which may be up to 400 days back (line 170).
  - Every view counts every resolved person.
- **Evidence:** `attack-analytics.mjs` (spec and 8633480):
  - S4: 5 calls with no session created 5 people who "succeeded". `north_star_30d` went from 0/0 to 5/5.
  - S4b: an event dated 399 days ago is accepted.
- **Verified.**
  - The same path also lets in visitors who aren't testers, such as friends opening a share link. Crawlers that run JavaScript are a plausible addition.
  - So the January denominator is not "outside testers".
- **Blocks:** using `metric_summary` for the go/no-go decision. It does not block the SQL build.
- **Fix:**
  - Refuse `walk_started` and `walk_ended` from callers without a session. Walks already start an anonymous session (`app/page.jsx:772`). This conflicts with sync spec §14 item 2, so it must be revisited if `walk_events` stops.
  - Add a roster table, `analytics.pilot_testers(person_id, joined_on)`, and compute the gate over it (D3). Keep all-traffic numbers as secondary.

**F5. Decision 6 is only half implemented, and the January gate has no view.**
- **Verified correct:** `north_star_30d` (lines 325–339) counts:
  - any completed walk session on a later Boston day within 30 days, the same route included;
  - with any cue except `team`.

  Windows close at 32 days, and people still inside the window are "not yet observed".
- **Missing:**
  - The three numbers to be "reported alongside, never instead" have no views and no rows in `metric_summary`: a different route only, self-prompted only, and partial walks with 2+ stops.
  - `walk_sessions` (lines 301–321) drops `walk_id`, so "different route" can't be computed at all.
- **Conflict:** three definitions of a second walk now exist. That invites choosing one after the data arrives (R11: "Do not manipulate measurement definitions").
  - The memo's gate (`docs/memos/go-no-go-measurement.md`, lines 3 and 26–27) is a *start* of a *different* walk, *without being prompted*.
  - `second_start_30d` (lines 341–354) is a start of any walk, with app prompts allowed.
  - Decision 6 is a completed walk.
- **Also:**
  - `metric_summary` puts `succeeded_window_open` under "not yet observed" (line 433). That is right for a 30-day rate.
  - But on 31 January almost every tester will still be inside their window, so the gate's "at least one" won't show there.
  - The view's comment still says "draft… founder's to confirm" (line 339).
- **Verified** by reading and by the S4 and S5 outputs.
- **Blocks:** switching analytics on, because the definitions are meant to be fixed before data exists.
- **Fix:**
  - Add `walk_id` to `walk_sessions`.
  - Add the `north_star_30d_different_route`, `_self_only` and `_partial_2plus` views.
  - Add a `gate_2027_01_31` view: counts with denominators, window-open successes included, labelled "existence, not a rate".
  - Mark each view's comment as `v1 2026-12-19 (decided)`.
  - Update the memo, or record which definition the gate uses (D2).

**F6. On a shared browser, the same events count as one person's but aren't erased with that person's data.**
- **Where:**
  - `events_resolved` (lines 281–292) gives a linked install's events to its single permanent account, even when an event carries an anonymous user id.
  - `forget_my_analytics` (lines 246–260, comment at line 245) keeps those anonymous-user events as "another person's".
- **Evidence:**
  - S5 (spec and 8633480): parent A walks on browser Z. Five days later a guest session on Z walks, and nobody claims it. A is reported as "succeeded" on the guest's walk.
  - `erasure-vs-attribution.mjs` (8633480):
    - before A deletes: "A: first 2026-11-09, second 2026-11-14, succeeded";
    - after A deletes: A is gone, and the guest's walk reappears as a new person, "G: … not_within_30_days".
- **Related:**
  - S7: `redeem_guest_claim` moves all of the guest's analytics even when only one walk is chosen. `walk_events` moved only "harbor"; analytics moved both "esplanade" and "harbor". The designer gave the choice so that walks that "might belong to someone else" stay behind.
  - The queue is kept per install, and `user_id` is set when events are sent (lines 57, 202, 212). So events queued by one person are credited to whoever is signed in when they flush. This is plausible; the client isn't built.
- **Verified** (S5, S7 and the erasure script).
- **Blocks:** switching analytics on.
- **Fix:**
  - One line in `events_resolved`: adopt the install's account only when `e.user_id is null`.
  - In `redeem_guest_claim`, move only events whose `walk_session` was chosen; move everything only when `p_walks` is null.
  - On the device, stamp each queued event with its owner, and flush or drop the queue at sign-in and sign-out.

**F7. "Delete my walk history" still leaves analytics behind (decision 5).**
- **Already fixed in 8633480:** the reset calls `forget_my_analytics(null)` in the same transaction. S6a: A's events went from 2 to 0; on the spec SQL they stayed at 2.
- **Still open:**
  - (a) Events queued on another or offline device are accepted after the erasure. S6c on 8633480 returned `inserted: 2`. The sync spec flushes the analytics queue after applying a reset (lines 709–711), and nothing clears that queue.
  - (b) Events from a guest session on the same browser survive (F6).
  - (c) The path for a guest without a session ("delete the guest namespace only", line 995) never calls `forget_my_analytics(install)`.
- **Verified** in SQL. The device order is plausible, from the spec's text.
- **Blocks:** switching analytics on.
- **Fix:**
  - Clear the device's analytics queue whenever it performs or applies a reset.
  - In `log_events`, skip events whose `occurred_on` is on or before the caller's `reset:all` day.
  - Call `forget_my_analytics(install)` in the guest path.

**F8. Time of day still reaches analytics, inside walk ids.**
- **Where:**
  - `walk_started`, `walk_opened`, `saved` and `plan_saved` send `walk_id` unchanged (allowlist lines 103–114; token check `^[A-Za-z0-9_:.-]{1,64}$`).
  - The app builds two kinds of id from `Date.now()`:
    - `preview:${Date.now()}` (`app/page.jsx:618`), created seconds before the walk is opened;
    - `custom:${Date.now()}` (`app/page.jsx:1815`).
- **Evidence:** `walkid-time.mjs` (8633480):
  - both events are inserted;
  - the stored ids decode to 2026-12-19 18:42:07.512 UTC, to the millisecond.
  - This contradicts spec lines 25, 155 and 555, and the claim in PROGRESS that the database refuses time of day.
- **Verified.**
- **Blocks:** switching analytics on.
- **Fix:**
  - Send a random per-walk alias for `preview:` and `custom:` ids. New custom walks can use `crypto.randomUUID()`, as `logged:` ids already do.
  - As a database backstop, refuse string props that contain 10 or more digits in a row.

**F9. Turning a guest into an account needs a confirmed email, which outside testers may not be able to receive.**
- **Where:**
  - Sync spec §7.1 (lines 883–896): `updateUser({ email })`, then a confirmation link, then a password.
  - The designer's toast (durability spec line 357), "Account created. Your walks are in it.", reads as instant.
  - Sync spec §11 step 9 and §13 risk 5 treat email only as a rate limit.
- **Evidence:**
  - Supabase docs, fetched this session:
    - an anonymous user's email must be verified before a password can be set;
    - the built-in sender delivers only to the organisation's team addresses, so anyone else needs custom SMTP.
  - Production (aggregates only): all 8 permanent accounts are email accounts, and none was confirmed within 10 s of creation. That is consistent with "Confirm email" being on.
- **Plausible** for this project: the SMTP and "Confirm email" settings can't be read through SQL. Check them in the dashboard.
- **Blocks:** the account-conversion part of the client build and the pilot's sign-ups. It does not block the SQL.
- **Fix:**
  - Decide on custom SMTP (D1).
  - Redesign the step as "check your email", with the guest still able to use the app meanwhile.

### Medium

**F10. One malformed field fails the whole batch.**
- **Where:**
  - `log_events` converts the envelope fields in `jsonb_to_recordset`, outside the per-event exception block (lines 208–209).
  - `put_profile_items` converts `deleted` outside its per-item block.
- **Evidence:** S10 (8633480): each of a `seq` of 1.5, a date of "19/12/2026" or `deleted: "maybe"` aborts the whole call.
  - This contradicts spec lines 53, 192 and 605.
  - One bad event stalls that device's queue until the 2,000-event cap starts dropping the oldest events.
- **Verified.** Does not block.
- **Fix:** loop over `jsonb_array_elements` and convert inside the block, in both functions.
- **Related low risk:** `Intl.DateTimeFormat("en-CA")` plus `split("-")` (line 470) relies on locale data for its format. Use `formatToParts`.

**F11. When a claimed guest item clashes with the account's, the guest's plan, ranking and settings win, not the account's.**
- **Where:**
  - Spec line 922, and the designer's "the account's ranking wins", say the account's value wins.
  - The mechanism says otherwise: claimed items are sent as creates, return `conflict`, and go through `merge3` with no base (§4.1, §4.3), which keeps the local fields.
- **Evidence:** `merge3-claim.mjs` runs the spec's `merge3` as written:
  - the account's family plan for 24 Dec becomes the guest's solo plan for 2 Jan;
  - a 3-walk ranking becomes `["harbor"]`.
- **Verified** (spec code).
- **Blocks:** the client code for the claim step.
- **Fix:**
  - Treat claimed creates like imports ("create if missing; on a conflict, take the server row") for plans, ranking and settings.
  - Union flags.
  - Merge lists with the same name, as the designer specified (designer spec line 365).

**F12. Gaps in censoring and identity bias the north star.**
- **What goes wrong:** these people are counted as "not within 30 days" instead of "not observed". That breaks R11's "Do not count insufficient follow-up as churn".
  - People who switch analytics off (decision 3).
  - Safari guests whose storage is cleared after 7 days. They get a new install id and a new anonymous id, so one person becomes a false non-returner plus a false new first walk.
  - People in a `Europe/*` time zone while travelling.
- **Also:** people who erase their data vanish from both the numerator and the denominator, with no trace.
- **Plausible** (by reading). Does not block the SQL.
- **Fix:**
  - Keep a dated tally of erasures with no ids: `analytics.erasures(day, n)`.
  - Add an `analytics_off` event and use it to censor (D4).
  - Split every metric by guest and account.
  - Use the roster (F4).

**F13. Team prompts can't be recorded for guest testers, and "self" is the leftover class.**
- **Where:**
  - `team_prompts` is keyed by `person_id` (line 277). For a guest that is an anonymous id or install id that nobody on the team can see. Team-prompted walks then count as `app` or `self`.
  - `cue` (lines 316–320) defaults to `self` whenever `origin` and `prompt` are missing. Any cue that isn't instrumented inflates "self-prompted only".
- **Plausible.**
- **Fix:**
  - Use the roster or a tester code (D3).
  - Make `self` require an explicit, user-started origin, and add an `unknown` class.

**F14. Deleted files depend on the person's own devices coming back.**
- **Where:** sync spec lines 141 and 993–999.
  - The person's devices remove the files.
  - Files left behind get a monthly read-only check by the lead.
- **Conflict:** decision 10 says "immediately". Someone who deletes on a phone that then dies keeps their files in Storage for weeks.
- **Plausible.**
- **Fix:** a small Edge Function with the service role that empties `file_deletions` right after the reset (D6).

**F15. A shared browser keeps data after sign-out.**
- **What happens:**
  - Sign-out clears `rt2:<uid>:*` and restores the saved guest session (lines 902–904, 948).
  - So walks a guest left on the browser pass to the next person, together with that guest's server session: logged walks, their photos and `walk_events`.
  - Decision 10 says sign-out "clears the browser".
- **Also:** the legacy `routable-profile` key is never removed after the import (§6.2). The account's full old history stays on the device, which was D4's original problem.
- **Verified** by reading. Needs a founder call (D5).
- **Fix for the legacy key:** delete it after a successful import.

**F16. H1–H6 aren't mapped to events or views.**
- **What's missing:**
  - The analytics spec never mentions H1–H6.
  - Research §0 item 6 and §10 require dated decision rules before the first tester.
  - The allowlist has no condition flags for H1 (list vs intent path) or H3 (cameo on/off), so those crossovers can't be read from events.
- **Fix:**
  - Add one table to the spec mapping each hypothesis to its event or view, or to the offline protocol.
  - Add the condition props.

**F17. Pull completeness under real concurrency is reasoned, not tested.**
- **The argument:** the design is sound on paper. Each account's advisory lock is taken before `nextval` and held to commit (lines 283, 329), and it relies on CACHE 1 and READ COMMITTED.
- **The gap:** PGlite has one connection, so no test runs two sessions at once. Op 11 says the same.
- **Fix:** a two-connection test on Postgres 17, using the Supabase CLI's local stack or a branch. That needs the user's approval for the download or the branch.

### Low

- **F18.** `forget_my_analytics(p_install)` can be called by `anon` for any install id, and any account can link any install id.
  - S8: a foreign install then resolves to account B, and an anonymous call erased its 2 rows.
  - Knowing the install id is the only key. Acceptable if the spec says so.
- **F19.** Two device-side gates:
  - Decision 4 is missing from the code sketch: `analyticsAllowed()` (lines 485–486) has no `Europe/` check.
  - `internal` is set by the device and stays set after `?internal=1`. Strip it from the URL after reading, so a team link can't silently exclude a tester.
- **F20.** Two tabs:
  - `syncOnce` returns when another tab holds the lock (`ifAvailable`, line 703).
  - A change made while the other tab is flushing waits for the next trigger.
  - Fix: on a miss, wait for the lock once and run again.
- **F21.** Activation's denominator counts any crawler that runs JavaScript with `navigator.webdriver` false. Add a user-agent bot check.
- **F22.** Supabase's API logs keep the IP and time of every `log_events` call, for the platform's retention period. Say so in the notice instead of "no IP".
- **F23.** The spec text has drifted from the tests and the code:
  - the analytics spec says "23/23" (line 657) while its suite has 24 checks;
  - §12.4's line about `uuid_extract_timestamp` is wrong on Postgres 17;
  - line 993's "nobody else's" is false (F1);
  - §4.4 presents the 512 KB batch limit as if the database enforced it.

### Opinion (simpler designs)

- **O1. Drop the dual-read window.** That removes the guard trigger, the re-import on open, the 90-day stages and `legacyImportedAt/legacyRemoved`.
  - Production has a single `profile_state` row.
  - Import once and revoke legacy writes at deploy. Old tabs already show "Reload Routable to keep saving your walks."
  - This saves a trigger, a code path and about a day.
- **O2. Ship the fixed analytics before the sync client.**
  - Measuring the gate doesn't depend on sync, and `walk_events` already supports the memo's queries.
  - This protects the pilot's observation time: the north-star window is 32 days, and the gate is 31 January.
- **O3. Event ids.** Random v4 ids would have been simpler than day-only v7 ids plus a check. The built check works; keep it.

## Founder decisions checked

| Decision | Implemented? | Evidence |
|---|---|---|
| 9: guests don't sync | On the device only; the SQL accepts guests | F2 |
| 9: PGlite 0.3.16 only if Postgres 17 | Yes: it reports 17.5 | `version.mjs` |
| 12: analytics on, with notice and off switch | On the device; switching off is counted as churn | F12 |
| 12: Europe/* sends nothing | Missing from `analyticsAllowed` | F19 |
| 12: delete erases analytics | Built: the account's events, in the same transaction. Open: queues and guest events | F7, F6 |
| 12: definitions fixed before data | Headline yes; variants and gate no; can be gamed or biased | F5, F4, F6, F12, F13 |
| 10: the eight durability decisions | Mostly. Gaps: sign-out leaves data on the browser, file deletion timing, claim clash | F15, F14, F11 |

## Before and after: spec SQL (896029b) vs built (8633480)

| Check | Spec SQL | Built 8633480 |
|---|---|---|
| Photo read and delete (F1) | Open | Open |
| Guest write volume (F2) | 53.1 MB in 4 calls | 53.1 MB in 4 calls |
| Visitor cap (F3) | Exhaustible | Exhaustible |
| Invented people (F4) | 5/5 | 5/5 |
| Shared-browser "success" (F6) | A succeeded | A succeeded |
| Reset erases the account's analytics | No (2 → 2) | Yes (2 → 0) |
| Late flush after erasure (F7) | Inserted 2 | Inserted 2 |
| Claim moves unchosen analytics | Yes | Yes |
| Event id with a time of day | Stored | Refused (invalid 1) |
| Time of day inside `walk_id` (F8) | Stored | Stored |
| One bad field (F10) | Fails the whole batch | Fails the whole batch |

## Commands run and results

All files are in `/private/tmp/claude-501/s/177148314660/scratchpad/review-specs/`. They are copies; `w2/` is untouched. Everything ran on PGlite 0.3.16 (PostgreSQL 17.5) unless noted.

- **Version check:** `node version.mjs` reports PGlite 0.3.16 as "PostgreSQL 17.5" (170005) and 0.6.3 as "PostgreSQL 19.0".
- **The spec's suites:** `test-sync.mjs` 48/48, `test-interleave.mjs` 4/4, `test-backfill.mjs` 10/10, `test-analytics.mjs` 23/24.
  - The one failure is the test's own `uuid_extract_timestamp` check, which returns null for v7 ids on Postgres 17. `uuid-pg17.mjs` confirms this.
  - Outputs are in `test-*.pg17.out`.
- **Attacks:** `attack-storage.mjs`, `attack-exhaust.mjs`, `attack-analytics.mjs` and `attack-cap.mjs`.
  - Outputs on the spec SQL are in `*.out`.
  - Outputs on the engineer's migrations (via `git show 8633480:…`) are in `built-8633480/*.out`.
- **Extra checks on the built migrations:** `built-8633480/size-check.mjs`, `erasure-vs-attribution.mjs` and `walkid-time.mjs`.
- **Plain Node:** `merge3-claim.mjs`.
- **Production** (Supabase MCP, SELECT only, aggregates):
  - Postgres 17.12, database size 14 MB.
  - Extensions: pg_stat_statements, pgcrypto, plpgsql, supabase_vault and uuid-ossp. pg_graphql, pg_cron and pg_net are absent.
  - The new functions are not present, so the migrations aren't applied.
  - `storage.objects`:
    - owned by supabase_storage_admin;
    - `postgres` may create policies on it (supautils policy_grants);
    - triggers `protect_objects_delete` and `update_objects_updated_at`.
  - `authenticated` can execute `pg_advisory_xact_lock(int,int)`.
  - `activity_photos`: 1 row, 0 outside its owner's or its activity's folder.
  - Users:
    - 11 anonymous and 8 permanent;
    - all 8 permanent accounts are email identities, all confirmed, none confirmed within 10 s.

## Scores (Super Plan §7, 0–4)

**Reliability and control: 2**
- *For:* the core SQL passes on 17.5 (48/48; 4/4 at 90/90 each; 10/10), and D1–D10 and L1–L6 are closed at the SQL level.
- *Against:* F2 (one script can make production read-only), F10 (one bad field stalls a queue), F17 (concurrency untested) and F20.
- *To raise it:* fixing F2 and F10 with tests, plus a two-session test, gives a 3. Device evidence that D1–D13 are fixed in the client gives a 4.

**Accessibility and legibility: not tested.** No UI is built yet.

**Visual excellence and consistency: not tested.** No UI is built yet.

**Relevance and decision quality: 1**
- *For:* the headline north star matches decision 6.
- *Against:*
  - the variants and the gate are missing (F5);
  - people can be invented (F4);
  - shared-browser walks are credited to the wrong person (F6);
  - censoring gaps (F12);
  - team prompts can't be recorded for guests (F13);
  - H1–H6 are unmapped (F16).
- *To raise it:* the roster, the variant and gate views and the attribution fix give a 2–3. A dry run on seeded tester timelines that reproduces every pre-registered number gives a 4.

**Emotional clarity and user agency: not tested.**
- No UI is built yet.
- Risks at the spec level:
  - the claim choice is ignored for analytics (F6);
  - the guest wins a clash (F11);
  - conversion needs an email (F9);
  - data stays on the browser after sign-out (F15).

**Privacy, cost and performance: 1**
- *For:*
  - no IP or coordinate columns;
  - the allowlist is enforced;
  - day-only ids are enforced in 8633480;
  - the analytics tables can't be reached through the API.
- *Against:* photo read and delete (F1), time of day (F8), erasure holes (F7), and cost and availability (F2, F3).
- *To raise it:* fixing F1–F3, F7 and F8 with negative tests gives a 2–3. Verifying on production after the migrations are applied gives a 4.

## Could not check

- **Two sessions at once** (F17): there is no Postgres server or Docker here, and PGlite has one connection.
- **Real Supabase services:**
  - the gateway and PostgREST body-size limits, that is, whether a 12.7 MB call gets through;
  - the Storage API delete path with `protect_objects_delete`. I checked the policies only;
  - anonymous sign-in limits and CAPTCHA;
  - the SMTP and "Confirm email" settings, which aren't readable through SQL.
- **Client behaviour:** nothing is built yet, so these were judged from the spec's text only:
  - sync, analytics, the claim UI and the sign-out check;
  - two tabs, Safari's 7-day clearing, offline queues and `Intl` formats.
- **The engineer's `npm test` in `../Routable-sync`:** not run, to leave that worktree untouched. I ran copies of its migrations at 8633480 instead. Commits after 8633480 aren't reviewed.
- **The zero-loss import checks on production:** they need the migration applied first.
- **The law:** whether a `Europe/*` time-zone rule satisfies GDPR and ePrivacy.
- **Pro-plan disk pricing.**

## Priority and next step

1. **Engineer, SQL on `feat/p0-sync`, tests first.** Port my attack scripts as failing tests. About 1–1.5 days.
   - First F1, F2 and F10 (the `put_profile_items` half).
   - Then F3, F4(a), F6, F7 (the `log_events` backstop), F8 (the backstop), F10 (the `log_events` half) and the F5 views.
2. **Revise the specs:**
   - F5 (definitions);
   - F7 and F15 (device steps);
   - F11 (the claim rule);
   - F9 (the conversion flow);
   - F16 (the H1–H6 map);
   - F19 (the Europe check);
   - F23 (text drift).
3. **Founder decisions D1–D7.** D1 and D2 are needed before the pilot plan is final.
4. **Client build.** Then a review of the SQL changes after 8633480, before anything is applied to production.
5. **Before production:** the two-session test (F17), with approval for its tooling.

## Decisions for the founder (one line each)

- **D1:** Use custom SMTP, or turn off email confirmation for the pilot, so outside testers can create accounts? The conversion step would then say "check your email".
- **D2:** Which definition governs the 31 January gate: the memo's (a start of a different walk, unprompted) or decision 6's (a completed walk, same route counts, app prompts count)?
- **D3:** Make pilot testers identifiable, by account or by a tester code shown in Profile, so the gate counts only enrolled testers?
- **D4:** When someone switches analytics off, send one final "analytics off" event, so they count as not observed rather than not returning?
- **D5:** At sign-out, also clear walks a guest left on the browser and the saved guest session? Or keep them for the next sign-in, as in the designer's 3B?
- **D6:** For files after a delete, accept removal by the person's devices plus a monthly check? Or approve a server-side job so "immediately" holds?
- **D7:** Turn on CAPTCHA (Turnstile) for anonymous sign-in before the pilot? It is an Auth setting, and it adds a check when a guest starts their first walk.
