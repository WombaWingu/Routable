# Analytics wiring: the plan (R11, part B)

**Date:** 20 December 2026. **Status:** not started. It waits for `fix/p0-integrity` to be reviewed and merged.
**The app is called ontheway since 20 December, at ontheway.one** (`DESIGN.md` › Copy). In the texts below, in both specs and in `prototype.patch`, read ontheway for Routable. The notice is "ontheway sends its team usage data, like which walks you finish. You can turn that off in Profile." The client already counts only ontheway.one (`112c4e8`). `lib/design-rules.test.mjs` fails if the old name comes back.
**Plan by** the engineer who built the client's six additions (`feat/p0-sync`, `0cb5e28..8694b8b`). **Decisions by** the lead.
**Specs:** `docs/designs/2026-12-19-p0-analytics-foundation.md` (the client, events and deletion; newest on `feat/p0-sync`) and `docs/designs/2026-12-20-analytics-screens.md` (the screens and their 46 acceptance criteria).

## Decided

1. **The app stops writing `walk_events` in the same deploy.** The analytics spec already says so (§9). If it kept writing, "No usage data is sent" would be false for anyone who switched analytics off. Old rows stay for the download and for "Delete my walk history". Finished walks are in the download's profile anyway. Check that nothing else relied on the guest session that write created at the start of a walk. Switching off inserts in the database is a later production change, with its own yes.
2. **Only a sign-out someone asks for clears the tester code.** If a session ends by itself, the code stays: pilot testers are guests (decision 17), and it's still the same person's browser.
3. **An erase the server hasn't confirmed** has its own words (screens spec §1 and §3.4, AC-41 to AC-46). The first sentence shows within a second of the walks going. It can't wait for the erase, which may take 15 seconds, and `deleteHistory()` in `lib/sync.mjs` only answers after it.
4. **Both DESIGN.md changes** in the screens spec (§5) are approved. They land with the screens.
5. **`app_opened` goes in auth-gate's first effect,** not in `page.jsx`, where the planner remounts once the account resolves and would count it twice.

## Rules

- **Deleting walk history,** in this order: `analytics.forgetQueued({ keepWalkSession })`, the walks' own deletes, `analytics.forget()`, then the `resume()` that the first call gave back, even when a step fails.
- **Sign-out keeps** `rt2:analytics`, `rt2:analytics:told` and `rt2:analytics:forget`.
- **A guest's Add** (sync wiring) passes the chosen walk ids, never null, while an erase is owed. Null would move the events meant to be erased to the account.
- **The migration doesn't change.** It passed its dry run on the live database on 20 December.
- **The database change goes live before the wired build.** Without it, an account's erase has nothing to ask.

## Two faults in today's delete, to fix in commit 4

The designer found them and the lead confirmed them in the code. Both are on the live site.

1. **A guest's old walk log can stay on the server without a word.** If `getSession()` returns an error (offline with an expired session, for example), `onDeleteHistory` (page 2289) treats the guest as having no session and skips the server. `forget_my_analytics` doesn't cover `walk_events`. Do what any failed delete does: nothing is deleted, and it says so.
2. **The failure sentence says "from your account" to guests,** who don't have one (`lib/profile-sync.mjs` 156).

**When sync is wired:** a guest who has a session goes through `reset_walk_history`, which deletes the old log too. The path for no session doesn't.

## Where each event is recorded

Lines are `fix/p0-integrity` at `e060beb`. Check them again after the merge.

| Event | Where |
|---|---|
| `app_opened` | auth-gate's first effect |
| `walk_opened` | `openWalk` (page 1426), once the walk really changed; also page 651 and 722, which go around it |
| `walk_started` | `advance` (page 1566) |
| `walk_ended` | finishing (page 1553) and `endWalk` (page 1200) |
| `walk_resume_offered`, `walk_resumed` | page 1234 and 1205 |
| `walk_deleted`, `walk_logged` | page 1460 and 1498; page 1312 |
| `saved`, `plan_saved` | page 1581, plus hearts and lists; the day sheet's `onSave` |
| `walk_created` | the editor's save, near page 1921 |
| `walks_browsed`, `suggestions_shown`, `prompt_*` | route-list and places-catalog |
| `memory_created`, `memory_viewed` | plan-detail 351 and walk-moments 318; a past walk opened, page 2274 |
| `share_created`, `share_link_opened`, `feed_opened` | feed 439; page 717 and 814; the Feed opening |
| `signout_started`, `signout_completed` | auth-gate 107 |
| `history_delete_opened`, `history_deleted`, `history_delete_failed` | profile 628–640 and page 2289 |
| `error_shown`, `api_usage` | where `friendlyError` is used; `pagehide` |

**Nothing to record yet,** so these come with their features: the walking bar's events, guest claim, the sign-out confirm, `sync_recovered`, `history_reset_applied` and `feedback_given`.

## Commits, in order

1. Merge the fixes. Only `.gitignore` and `lib/social.mjs` changed on both sides.
2. The client: once per app open, `ms_since_open`, `api_usage` and the app version.
3. Sign-in and sign-out, and the link flags (`?internal=1`, `?tester=`).
4. Today's delete: usage data goes too, the new sentence, and the start of a walk that's still on is recorded again.
5. Profile: the "Usage data" row, the tester code, and the corrected lines for walks that couldn't be added.
6. The first-launch line.
7. The walk events.
8. The other events.
9. Stop writing `walk_events`.
10. Browser tests, including no requests at all in a build without `NEXT_PUBLIC_ANALYTICS=on`.

**Files:** `app/auth-gate.jsx`, `page.jsx`, `profile.jsx`, `route-list.jsx`, `places-catalog.jsx`, `plan-detail.jsx`, `walk-moments.jsx`, `feed.jsx`, `styles.css`, a new `app/usage.jsx`, `lib/analytics.mjs`, `lib/profile-sync.mjs`, `lib/guest-claim.mjs`, and `e2e/`.

## Still to tidy

`lib/sync.mjs` keeps its old direct request as a fallback until `supabase/tests/sync-contract.test.mjs` goes through the new hook.
