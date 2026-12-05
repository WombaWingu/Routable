# CEO review: Routable Product Completion Report (expanded edition)

Reviewed: `Routable_Product_Completion_Report_Expanded.docx` (dated 2026-12-04)
Repo state: `main` at `1507dd9` (matches the report's graph snapshot)
Mode: **HOLD SCOPE**, strategy-only depth. Reviewer: /plan-ceo-review, 2026-12-04.

## Verdict

The report is a good map of what "finished" means and it is honest about what it has not verified. Its weak spot is time. It reads as if you have a quarter. You have 9 days to Dec 13, finals in between, and a Jan 31 kill test that it never mentions. You chose the ambitious path (Feed MVP and feed photos before Dec 13). That can work only if the walk-reliability fix lands first and the feed sits behind a switch you can turn off on the morning of the walk.

## Decision ledger

| ID | Decision | Status | Your answer |
|---|---|---|---|
| D0 | Review mode | approved | Hold scope |
| D1 | Dec 13 build contents | approved | Critical fixes **and** Feed MVP before Dec 13 |
| D2 | Photos on feed cards | approved | Add photos to shares (this reverses the rule in `supabase/migrations/20261203000000_friends_and_walk_shares.sql:5`) |
| D3 | North-star gate | approved | The memo's Jan 31 kill test is the top gate: 10 people outside the team complete a walk, and at least one starts a second walk unprompted |

## What the report gets right

- It judges the product by the transitions between screens (Discover → Plan → Walk → Memory → Share), not by the list of screens. That is the right test.
- It keeps saying "the graph proves names exist, not that they work." That is correct and rare.
- It has a P0–P3 triage (06A) and a field task script (06B). Both are ready to use on Dec 13 as written.
- Its defer list is right: no messaging, streaks, leaderboards, AI assistant or new cities.

## Findings

**CRITICAL: Walk progress does not survive a reload.** `app/page.jsx:122` keeps `step` in `useState(null)`. Only the company and buzz settings are saved (`app/page.jsx:206`, `:715`). Phones reload background tabs all the time. If a friend switches to the camera or to Messages on Dec 13, they can come back to a walk that has started over. By the report's own triage this is P0 ("lost walk data"). It has to land before any feed work.

**CRITICAL (from D2): Photos on shares is new attack surface.** Today `walk_shares` has no photo column, and the `activity-photos` bucket is private and owner-only (`20261121000003_repair_activity_photo_bucket.sql`). To show a photo to friends you need all of these:
1. A storage read policy that reuses `private.connected()` and treats a block as overriding a friendship.
2. EXIF and GPS removed before upload. Phone photos carry the exact location.
3. Signed URLs that expire quickly, so revoking a share actually cuts off access.
4. Role tests: owner, accepted friend, pending friend, a stranger who is signed in, a guest and a blocked user. Each one fetches the object directly, not through the UI.

If any of these is not done by Dec 12, ship the card without the photo. The report already says the route is the core object, so the card still works.

**WARNING: The metrics miss the number that decides the product.** Approved under D3. Rank workstreams by whether they get people outside the team to complete a walk. The existing completions trigger (`20261122115703_track_shared_route_completions.sql`) already counts completions. Add one query that leaves out team accounts. That is enough instrumentation for Jan 31, and nothing else needs adding. The report's HEART metrics become diagnostics.

**WARNING: The Feed only matters if outsiders arrive.** A friends feed among the team does not move the Jan 31 number. After Dec 13, use the feed's "Try this walk" and invite link as the way to bring outsiders in. Count the walks that start from a feed card.

**OK: Sharing privacy is further along than the report assumes.** The share audience can only be `'friends'`. Shares record the day, never the time. Stops are named public places. Blocks end friendships through a trigger. `lib/social.test.mjs` exists. The report calls this "an audit starting point." It is a good one. What is missing is role tests against the live database.

**OK: The Planner and `page.jsx` concern is real, so keep it small.** `app/page.jsx` is 1,549 lines. Do not refactor before Dec 13. Pull the walk-session state out only as far as the reload fix needs.

## Section notes (strategy-only)

1. **Architecture.** One new seam: the active walk session (id, plan, step, skipped, started_at, version) saved locally. It has to be keyed by account, so a sign-out clears it.
   ```
   Discover ──► Plan(draft) ──start──► ActiveWalk{id} ──finish──► activity (private)
                                         │ ▲                         │
                                 reload/ │ │ restore            share│ (friends, opt-in)
                                 kill    ▼ │                         ▼
                                     localStorage[acct]        walk_shares (+photo ref, D2)
                                                                     │ RLS + storage policy
                                                                     ▼
                                                           Feed ──Try this walk──► Plan(new draft)
   ```
2. **Error and rescue.** The owner must show each of these working:

   | Boundary | Failure | User sees |
   |---|---|---|
   | Walk restore | Saved session corrupt or older version | Start fresh, with "Couldn't restore your walk" |
   | Photo upload for a share | Upload fails | The share posts without the photo, the local copy stays, and Retry is offered |
   | Feed read | Offline or RLS error | Saved content, with "Couldn't refresh" |
   | Signed URL | Expired | Route sketch fallback, no broken image |
   | Share revoke | Old URL still cached | Expiry within minutes, tested |
3. **Security.** See the D2 finding. Also check that `search_people` cannot list every user from a one-character query.
4. **Edge cases.** Tapping Start walk twice must not create two sessions. Tapping Finish twice must not create two activities (the `unique(owner, source_key)` on shares is the right pattern; copy it for completions). Test a restore after midnight, and a restore after signing in as someone else.
5. **Code quality.** Reuse `lib/stop-photos.mjs` and `lib/social.mjs`. Do not add a second photo store. Note the existing shortcut at `lib/stop-photos.mjs:49`: localStorage holds about 5 MB.
6. **Tests.** Required before Dec 13: the reload-restore unit test, the six-role share and photo access test against a real Supabase branch, and the double-finish idempotency test. The 2am-Friday test is the six-role direct-fetch run.
7. **Performance.** Feed photo thumbnails need a size cap. 10 MB uploads are allowed (`file_size_limit 10485760`), so do not show them in a list at full size.
8. **Observability.** The Jan 31 query is enough. Log failed restores and failed uploads to the console. Phones are never on a debugger during a walk, so ask friends for screenshots.
9. **Rollout.** Put the feed behind a flag that defaults to off, and turn it on only after the role tests pass. Apply migrations before the deploy. Rollback means turning the flag off. A photo policy migration can be dropped without losing data.
10. **Trajectory.** D2 is a two-way door if photos stay a separate column or reference (reversibility 4/5). Keeping walk-session state out of `page.jsx` makes the later adaptive-walk work (05A) cheaper.
11. **Design.** Use DESIGN.md as written, and do not redesign anything before Dec 13. The feed card needs a stable layout with and without a photo (the report says so in 02A). Consider running `/plan-design-review` on 02–02B before building.

## Failure modes registry

| Failure | Severity | Plan covers it? |
|---|---|---|
| Walk lost on reload during the Dec 13 walk | P0 | No (fix required) |
| A friend's photo visible to a blocked or unrelated user | P0 | No (D2 adds the risk; role tests required) |
| Photo GPS metadata leaks a location | P0 | Mentioned in the report; not implemented |
| Feed is empty for outsiders | P1 | Partly (empty states specified) |
| Double finish creates two activities | P1 | Specified in the report; not verified |

## NOT in scope (unchanged from the report)

Messaging, group chats, leaderboards, streaks, AI travel assistant, new cities, monetization, live collaborative editing, a Community feed before moderation exists, and comments.

## Unresolved

- Who checks the photo role tests on Dec 12, and how you decide whether the feed flag goes on.
- Whether `search_people` needs a minimum query length.

## GSTACK REVIEW REPORT

- Skill: plan-ceo-review · Mode: HOLD SCOPE · Depth: strategy-only
- Decisions: 4 approved (D0–D3), 0 deferred, 2 open questions
- Critical gaps: 2 (walk reload, D2 photo access), Warnings: 2, OK: 2
- Status: DONE_WITH_CONCERNS. D1 and D2 together are a lot of work for 9 days during finals. The feed flag is the safety valve.
