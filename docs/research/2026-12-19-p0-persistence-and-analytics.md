# P0 research: memory-safe persistence (R1.7, R1.8, R7) and a privacy-conscious analytics foundation (R11)

Researcher, 19 December 2026. Code read on branch `feat/phase1-engagement` at `2bc9d9f`. Read-only: no repo code, database or production changes. Not legal advice.

**Labels.** **[E] evidence**: a cited source, fetched this session unless marked otherwise. **[O] observation**: something I saw in the code, a probe or Mobbin, with where and when. **[H] hypothesis**: my inference, untested.

---

## 0. Decisions these findings support

1. **Persistence: per-item rows with server-assigned versions** (option c below, in the style of CloudKit). Each walk record, favourite, planned day, list, list member and taste flag gets its own row, with a `version` that the server bumps on every accepted write. A write lands only if the device's base version still matches, so a stale write is rejected and the device re-applies it to the fresh copy. A deletion is a state of the row, so it can be undone later, and the server orders writes, not device clocks. Client UUIDs serve as idempotency keys, and an outbox on the device replays writes made offline. Today's `profile_state` row stays as a read-only backup until migration is proven. **If something must ship this week, add a `version` column to `profile_state` with a conditional update first (option a).** That costs about a day and closes the race, but it leaves the other loss paths in §2.
2. **Ending the race is not enough** (§2). Beyond the race (L1, L2), the merge itself loses data (L3–L6), and memories are also lost outside sync: guest-to-account orphaning (L8) and partial walks gone after 12 hours (L9). L3 happens every time a signed-in user does something ordinary: hearting a walk again after un-hearting it, or picking a day again after clearing one. Fix these in the same change.
3. **Guests become accounts with `updateUser()`, not `signUp()`.** Supabase's docs say `signUp()` creates a second user and leaves the guest's data with the first one. Routable calls `signUp()`, which orphans guests' server rows (walk log, logged walks, their photos) and splits each person in two for the north-star metric.
4. **A walk record exists from Start.** Reaching a stop updates it, and End changes its status (`in_progress → completed | ended_early`, plus `logged` for manual walks). A walk is kept by default. Discarding it is explicit and names what is lost, and an interrupted walk closes itself as partial after the resume window instead of disappearing.
5. **Analytics: first-party events in Supabase**, in a table separate from `walk_events`. The client logs raw facts. "Eligible", "first", "second", "meaningful" and "voluntary" are worked out in versioned SQL views, never on the device. Events go through an outbox with retries. Development, e2e and automated traffic are left out at the source. Location is never sent. Devices set to a European time zone send nothing until a consent flow exists. Pilot testers give explicit research consent, and other US visitors get disclosure plus an opt-out.
6. **Write metric definitions and the H1–H6 decision rules down, with a date, before the first tester.** Ten to twenty people give counts with honest intervals and rich qualitative evidence, not rates (§9, §10).

---

## 1. Frame

- **Q1 asks** which persistence model makes "a memory is never lost" true at 8 → 100 → thousands of accounts, across two devices, stale devices, deletions, offline use and guest-to-account moves. It informs R1.7/R1.8 (`PROGRESS.md`: Partial) and the shape of R7 partial walks.
- **Q2 asks** which analytics foundation can measure the north star (a second meaningful walk, voluntarily completed within 30 days of the first) without tracking people. It informs R11 (Missing) and the January gate.
- **Read:** `lib/profile-sync.mjs`, `lib/profile-store.mjs`, `lib/walk-session.mjs`, `lib/log-excursion.mjs`, `app/page.jsx` (sync effects, start, finish, end), `app/auth-gate.jsx`, migrations `20261121000000`, `…0003`, `20261218000000`, `docs/memos/go-no-go-measurement.md`, the 19 Dec gap analysis and journey research, and `../research_notes/…/privacy_feed_notifications_metrics.md`. That earlier note covered HEART, small-n designs, notifications and MA privacy bills. I build on it rather than repeat it.

---

## 2. Current state: how a memory can be lost today

| # | Path | Where | Kind | Effect |
|---|---|---|---|---|
| L1 | **Concurrent saves.** Reading, merging and writing are not atomic. Two devices that read the same row both write, and the second overwrites the first. | `pushProfile`, `lib/profile-sync.mjs:75–83` (`shortcut:` comment, line 75) | [O] code | The overwritten device still shows "synced". It recovers only on its next push, so the loss becomes permanent if that device's storage is lost first (L7). |
| L2 | **"Delete my walk history" can be undone by a save in flight.** The reset `upsert` races a push from another device that read the old history. | `deleteHistory`, line 141 | [O] code | The deleted history comes back: a privacy failure, not only a sync one. |
| L3 | **A tombstone can never be taken back.** `removed` is a grow-only set, unioned on every merge, so re-hearting, picking a day again, or hiding a pick again after "Unhide all" is reverted on the next push. | `mergeProfiles`, line 24; `app/page.jsx:1978, 2028, 2095–2096, 2109, 2111` | [O] **probe run 19 Dec**: re-heart after a synced un-heart → `false`; re-pick a day after a synced clear → `false` | **Deterministic** for signed-in users: the heart or day disappears about 1.5 s later. More likely to bite than L1. |
| L4 | **A list is last-writer-wins as a whole.** Adding walk A on one phone and walk B on another keeps only one. | `mergeProfiles`, line 45 | [O] probe: `["wB"]` | A list member is lost. |
| L5 | **The tombstone cap.** After 500 newer deletions, a stale device brings a deleted walk back. | line 52 | [O] probe: resurrected | Low frequency, but it breaks a deletion promise. |
| L6 | **Device clocks decide winners.** Planned day (`savedAt`), list (`editedAt`) and the reset filter (`completedAt > resetAt`) all compare device time. | lines 19, 34, 45 | [O] probe: a walk from before the reset, stamped 10 minutes fast, survives the reset | Skewed phones lose edits or keep deleted walks. |
| L7 | **Device-only data.** Guests, photos and unsynced changes live in localStorage. Safari deletes all of a site's script-writable storage, localStorage and IndexedDB included, once seven days of Safari use pass with no interaction with the site. Home-screen web apps have their own counter. | `lib/profile-store.mjs`, `lib/finds.mjs` | [E] [WebKit, Mar 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/); [H] applies to Routable guests in a Safari tab | A guest whose second walk comes after 7+ days of Safari use without opening Routable can find their first walk gone. That falls exactly in the north-star window. |
| L8 | **Guest → account orphaning.** `auth-gate.jsx:188` calls `signUp()`. Supabase's docs say this makes a second user and leaves the anonymous user's rows with the first. Storage reads require `foldername = auth.uid()`, so a guest's logged-walk photos become unreadable from the new account. | `app/auth-gate.jsx:188`; migration `…0003` read policy | [E] [Supabase: Convert an anonymous user](https://supabase.com/docs/guides/auth/auth-anonymous/convert); [O] code; **not reproduced end to end** | Photos from a guest's "Log a past walk" vanish. The guest's walk log and the account's walk log look like two people. |
| L9 | **Ending early keeps nothing durable.** `endWalk()` keeps a resumable snapshot in localStorage for 12 hours (`MAX_AGE_MS`) and never writes history. | `app/page.jsx:1122`, `lib/walk-session.mjs:4` | [O] code | R7: after 12 hours the partial walk is gone. |
| L10 | **The walk log has no retry.** `recordWalkEvent` swallows errors and nothing queues the event, so a walk finished offline is never logged. | `lib/profile-sync.mjs:99–110`, `app/page.jsx:773` | [O] code | Second walks are undercounted, more so where signal is weak. |
| L11 | **A size cliff.** `pg_column_size(data) < 512000` on one row. Each completion carries the route path (about 1.5 KB of raw JSON with catalogue paths). | migration `20261218000000` | [O] measured 19 Dec: 1.47–1.51 KB per walk raw; 300 walks = 452 KB raw, 102 KB gzip | [H] With compression, years away for catalogue walks. Custom walks with long Google paths bring it closer. When reached, every save fails at once, a cliff rather than a slowdown. |

The probe script is `/private/tmp/claude-501/s/177148314660/scratchpad/merge-probe.mjs` (temporary). The cases worth turning into failing tests in `lib/profile-sync.test.mjs`:

```js
// L3: a heart given again after a synced un-heart must survive the next push (fails today)
let server = mergeProfiles({ favorites: [], removed: ["fav:w1"] }, { favorites: ["w1"], removed: [] });
const phone = { ...server, favorites: ["w1"], removed: withTombstone(server.removed, "fav:w1", false) };
assert.ok(mergeProfiles(phone, server).favorites.includes("w1"));
// L4: the same list edited on two phones keeps both walks (fails today: ["wB"])
// L6: a walk done before a reset, stamped by a fast clock, is still removed (fails today)
```

**Scale of exposure.** [O] The gap analysis (a claim, not re-checked by me) counts 8 accounts and 1 synced history row. Sync has barely been used, so this is the cheapest moment to change the model: migrating 8 rows now beats migrating a pilot cohort in February.

---

## 3. Q1: the options compared

| | (a) Version column on the one row (OCC) | (b) Server-side merge in a locked transaction | **(c1) Per-item rows, server versions (recommended)** | (c2) Append-only event log | Sync engine (PowerSync, Zero, Electric) | CRDT with HLC per field |
|---|---|---|---|---|---|---|
| Simultaneous writes | Closes L1/L2: a stale write fails and is retried after a re-merge | Closes L1/L2 by serialising on `SELECT … FOR UPDATE` | Different items never collide. The same item uses a per-item conditional write | Appends never collide. Folding the log needs an ordering rule | Server-authoritative. Default per-field LWW (PowerSync) | Converges by construction |
| Stale devices | Must re-pull before its write lands | Merged on the server | A stale item write is rejected and re-applied to the server copy | Replays its events | Upload queue, server decides | Merges |
| Delete vs edit | **Unchanged: L3–L6 remain** | Same merge rules unless rewritten | Explicit per kind (table below). Re-adding is just a newer state | A delete event. Erasing content breaks immutability | Delete-wins recommended | OR-Set semantics needed (add-wins) |
| Offline replay | Whole-document re-merge | Whole-document re-merge | Outbox of item states, idempotent by key and base version | Outbox of events, idempotent by id | Built in | Built in |
| Guest → account | Unchanged (local merge) | Unchanged | Same uid via `updateUser()`. Items carry UUIDs, so a union is safe | Same | Same | Same |
| Clock skew | Still decides plans and lists (L6) | The server can stamp time, but offline edits still carry device time | **Server order. Device time only displayed** | Needs an ordering rule | Server order | HLC bounds skew, but a fast clock still wins within it |
| Supabase RLS | The existing update policy works | Invoker function, RLS applies | **Simplest: one row per owner item, `user_id = auth.uid()`** | Same | Through your own write API | N/A |
| Migration | `add column version bigint default 0`. Nothing moves | New function | Explode the 8 rows into items. Keep the legacy row read-only | Synthesise events from the rows | New service plus a client store | A rewrite |
| Ops cost | None | Merge rules written twice (JS and PL/pgSQL) | One table and one small RPC. Smaller syncs (changed items only) | Compaction or snapshots needed | A third-party service plus a WASM SQLite bundle | A library plus stored history |
| Testability here (no local Postgres) | Easy | **Hard**: true concurrency needs two committed sessions, which `BEGIN…ROLLBACK` can't show | Single-statement conditional upserts carry Postgres's own atomicity guarantee. Client logic is pure JS | Medium | Hard | Medium |
| Effort | ≈1 day | ≈2–3 days | ≈3–5 days with migration and tests | 5+ days | 1–2 weeks plus vendor | 2+ weeks |

### Precedents, written as findings

**CloudKit: per-record change tags (the model for c1).**
- **Observed [E]:** By default, CloudKit saves a record only if the local change tag matches the server's. Otherwise it returns `serverRecordChanged` with three copies: client, server and ancestor. The app merges into the server copy and saves again ([Apple: ifServerRecordUnchanged](https://developer.apple.com/tutorials/data/documentation/cloudkit/ckmodifyrecordsoperation/recordsavepolicy/ifserverrecordunchanged.md); [Apple: serverRecordChanged](https://developer.apple.com/documentation/cloudkit/ckerror/serverrecordchanged.md)).
- **Why it may work:** conflicts become rare (per record, not per account) and explicit (the client sees both versions).
- **Applies:** each Routable item carries `version`. `put_profile_items` rejects mismatches and returns the server row, and the client re-applies the user's intent.
- **Could go wrong:** a retry loop under contention. With one person and 2–3 devices, contention is near zero [H]. Bound retries at 3 with jitter.
- **Validate:** exhaustively interleave two simulated devices against an in-memory fake with the same conditional semantics. Disconfirmed if any interleaving loses an item id.

**Postgres guarantees for single-statement writes.**
- **Observed [E]:** `ON CONFLICT DO UPDATE` always ends in exactly one atomic insert or update, even under high concurrency. A row that fails the `WHERE` condition is locked but neither updated nor returned ([PostgreSQL 19 docs, INSERT](https://www.postgresql.org/docs/current/sql-insert.html)). Under Read Committed, an `UPDATE` that meets a concurrently updated row waits, then re-checks its `WHERE` on the new version ([Transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)).
- **Applies:** an item write such as `insert … on conflict (user_id, key) do update … where profile_items.version = $base` is race-free without explicit locks. A missing returned row means a conflict.
- **Could go wrong:** PostgREST's upsert can't express that `WHERE`, so a small SQL function is needed. It should be `security invoker`, Supabase's default and recommendation ([Supabase: functions](https://supabase.com/docs/guides/database/functions)), so RLS still applies.

**Figma: the server orders, not device timestamps.**
- **Observed [E]:** Figma uses its central server as the authority, not true CRDTs. The last value to reach the server wins per property, with no timestamps, and the client ignores conflicting server updates until its own change is acknowledged ([Wallace, Oct 2019](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/)).
- **Applies:** Routable always syncs through Supabase, so arrival order replaces `savedAt`/`editedAt` comparisons and removes L6 at no cost. That makes HLC or CRDT machinery unnecessary for a single owner's data [H].

**Replicache, PowerSync, Electric (sync engines).**
- **Observed [E]:** Replicache gives each client mutation a sequential id and applies mutations exactly once in order. The server is authoritative and clients rebase pending mutations ([How Replicache works](https://doc.replicache.dev/concepts/how-it-works)). Rocicorp put Replicache into maintenance mode with Zero as its successor (Replicache site, via search summary; Zero 1.0 reported by InfoQ in 2026; **secondary**). PowerSync drains a client upload queue against a backend you write, defaults to per-field last-write-wins, and recommends a delete-wins strategy ([PowerSync: update conflicts](https://docs.powersync.com/usage/lifecycle-maintenance/handling-update-conflicts)). Electric syncs reads only and leaves the write path to your own API ([Electric: writes](https://electric.ax/docs/guides/writes)).
- **Applies:** none of them removes the need to choose conflict rules. Each adds a service, a vendor and (for SQLite-in-browser engines) a bundle on top of a first load that is already 358 KB of gzipped JS (`PROGRESS.md` R2.4, a claim) [H]. **Borrow the protocol ideas** (idempotent per-client operations, server authority, client rebase) **without the dependency.**

**CRDTs and hybrid logical clocks.**
- **Observed [E]:** CRDTs guarantee convergence without coordination ([Shapiro et al. 2011](https://consensus.app/papers/details/w:44a5a9f6-27d8-4a05-9bfe-b8857e30891a/?utm_source=claude_code)). HLCs keep causality while staying close to physical time (Kulkarni et al., "Logical Physical Clocks", OPODIS 2014, [DOI](https://doi.org/10.1007/978-3-319-14472-6_2); found by search, not read in full). Local-first argues for user ownership with CRDTs ([Kleppmann et al. 2019](https://consensus.app/papers/details/w:1aeb5c13-595b-4970-8e6d-f5f0f6e44964/?utm_source=claude_code)).
- **Applies:** today's `removed` list behaves like a two-phase set, where a removed element can never return; that is L3. Per-item state rows with server versions give "add after remove" semantics without CRDT metadata. **Use a CRDT only if lists become editable by several people at once.**

**Strava: idempotent offline uploads.**
- **Observed [E]:** uploads are asynchronous. `external_id` should be unique, and a repeat upload is rejected as a duplicate of the existing activity ([Strava uploads](https://developers.strava.com/docs/uploads/)).
- **Applies:** a walk's session UUID is its idempotency key everywhere: the record key, `walk_events.session_id` and analytics `event_id`s. The code already does this for completions (`completionFor(…, run.activityId)`) [O].

**Not verified.** Linear's sync engine: its page summarises a talk without describing the mechanism. Day One's sync conflicts: the technical PDF could not be opened (no renderer here; the fetch returned compressed bytes). Apple Notes: only secondary reverse-engineering sources suggest a mergeable CRDT-like format. None is used as evidence above.

---

## 4. Q1 recommendation: per-item rows with server versions

### Shape (a sketch for the engineer, not a migration)

`profile_items(user_id uuid default auth.uid(), key text, kind text, data jsonb, deleted boolean default false, version bigint, updated_at timestamptz default now(), primary key (user_id, key))`, with four owner-only policies like `profile_state` and a per-row size check (for example 64 KB).

- **Keys:** `walk:<sessionId>`, `fav:<walkId>`, `plan:<walkId>`, `list:<id>`, `member:<listId>:<walkId>`, `taste:<category>`, `notfor:<walkId>`, `custom:<id>`, `event:<id>`, `ranking`. Deterministic keys for flags mean "hearted on two phones" is the same row, not a duplicate [H].
- **Write:** `put_profile_items(items jsonb)` (security invoker). For each item, insert, or update where the version matches the base. It returns the rejected keys with their server rows. The client re-applies the user's intended change to that server row and retries (at most 3 times).
- **Pull:** for now, every item of the user, on focus and on sign-in. A few hundred small rows per person is cheaper than today's whole-document pull plus push. Add an incremental pull later (`updated_at > cursor − 5 min`, applied idempotently) [H]. Sequence numbers can commit out of order, which is why the overlap window matters.
- **Offline:** an outbox in localStorage per uid, holding item states rather than diffs. Replay is idempotent because each write states "this item should now be X, given base v".

### Conflict rules per kind (decide once, test each)

| Kind | Rule | Why |
|---|---|---|
| Walk record (completed, partial, logged) | Core facts (walk, start day, stops reached, status) are set once. Note and favourite stop follow last arrival at the server. **Delete wins** over a concurrent edit; a stale edit to a deleted walk is dropped, and the device says so once. | A deletion is an explicit, privacy-relevant choice. Facts don't change. |
| Favourite, planned day, hidden pick, forgotten taste | A state per key (on/off, or the day); the last write to reach the server wins | Removes L3: re-adding is a newer state |
| List | The list row (name, deleted) plus one row per member | Removes L4: concurrent adds both survive |
| Ranking | One row, conditional write plus rebase (re-insert this phone's moved walk into the server order) | Rarely concurrent; low stakes [H] |
| History reset | One RPC sets every walk-related item to `deleted, data = null, version+1` and records `reset_at = now()` from the server clock. Writes from a stale device carry old versions, so they are rejected. | Closes L2 without device clocks. One edge case is in §14 (Q1). |

### Guest → account

- **A new account** converts the anonymous user with `updateUser({ email })`, then sets a password once the email is confirmed. Supabase says this keeps the user and their data ([convert](https://supabase.com/docs/guides/auth/auth-anonymous/convert)) [E]. Every server row (`walk_events`, `activities`, photos) stays valid, and the analytics identity stays one person. This fixes L8 for the main path.
- **An existing account** follows Supabase's advice: read the guest's data first, then write it as the signed-in user. Its warning about moving rows by user id is explicit [E]. For server-side guest rows (logged walks and photos), the engineer chooses between a short-lived claim token issued while still anonymous and a storage read policy keyed on owning the `activity_photos` row. Both are owner-checked [H].

### Migration with nothing lost

1. Add the table, the function and RLS. Production needs the founder's approval.
2. Test the server-side explosion of the 8 legacy rows inside `BEGIN … ROLLBACK`, compare per-kind counts with the legacy JSON, prove 0 rows were left behind, then apply with approval.
3. The new client merges local legacy profiles into items on first run (idempotent by key). It also keeps merging `profile_state` while its `updated_at` is newer than the migration, because cached old PWA builds may still write it. **The legacy row stays read-only for 90 days** [H].
4. Export and delete move to items. The 90-day window closes only when no legacy write has been seen for 30 days.

### Tests (no local Postgres)

- **Pure JS:** seeded random-operation tests (no new dependency). They check convergence (two devices, any order), idempotency (applying twice changes nothing), and no lost id (every created key exists or is deleted on purpose), plus the L3–L6 cases from §2.
- **Exhaustive interleavings** of two devices' read and write steps against an in-memory fake that mirrors the SQL conditional semantics.
- **SQL shape on production in `BEGIN … ROLLBACK`:** a stale base version returns no row; a correct one bumps the version. RLS is checked the way `PROGRESS.md` R1.8 reports (23/23 with throwaway users, a claim), proving 0 rows left.
- **e2e** with two Playwright contexts on the fake server: offline (`setOffline`), a closed context mid-push, and a skewed clock in one context.
- **Manual, after approval:** two real devices on the approved test accounts, plus an iPhone home-screen app for storage behaviour. The 7-day Safari cap can't be fast-forwarded, so document it rather than claim it.

### When I'd choose differently

- If **nothing can change before January except a column**: (a) now, documented as closing L1 and L2 only.
- If **lists or notes become editable by several friends at once**: a CRDT (OR-Set or text) for those fields only.
- If **a native iOS app arrives** with long offline periods and local queries: CKSyncEngine or PowerSync-style SQLite on device.
- If **"how this walk changed" becomes a feature**, or audit is a requirement: an event log (c2) for walk sessions.
- If a person ends up with **more than about 5,000 items**: incremental pull with cursors becomes mandatory.

---

## 5. R7: how premium apps keep interrupted or unfinished activities

Mobbin iOS previews, inspected 19 Dec 2026, low resolution. "n of N" means screens seen out of screens in the flow.

| App, flow | Seen | Principle | Kept or rejected |
|---|---|---|---|
| Garmin watch manual, "Stopping an Activity" (Instinct Solar) | Manual page | Stop offers Resume, **Resume Later**, Save and Discard. A stopped activity is saved automatically after 30 minutes ([Garmin](https://www8.garmin.com/manuals/webhelp/GUID-A298EB1C-21D9-430F-8D06-A2CC74E5D5E9/EN-US/GUID-996CC115-E86F-4FA9-8C13-1405A9A7485F.html)) [E] | **Keep:** the default is to keep, and suspending is a first-class state |
| Polarsteps, Trip detail ([flow](https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp)) | 2 of 2 | The trip exists from its start, as a live travelling state with a now marker on its timeline. Finishing is a date or status, not a save [O] | **Keep:** the record is born at start. Reject the stats banner (views, likes) |
| Strava, Starting a record ([flow](https://mobbin.com/flows/e6356a85-1710-4b88-b329-e6d3df02d2b6?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp)) | 3 of 6 | A 10-second, 0.01 km run is saved and listed. Saving has **no minimum**, and the save form offers Resume [O] | **Keep** |
| Strava, Completing / Publishing an activity ([1](https://mobbin.com/flows/43164ca7-ef57-4eab-a081-8c12407234bc?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp), [2](https://mobbin.com/flows/a5ac4455-5b84-443a-b0e3-4273865a507e?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp)) | 5 of 14, 4 of 10 | Manual activity is a separate creation path with entered date and stats. A private-notes field says only you can see it [O] | **Keep:** manual entry is separate and private notes are explicit. **Reject:** the weekly streak counter on Home |
| Hevy, Discarding a workout ([flow](https://mobbin.com/flows/93017c0f-88bb-4d12-8cec-d68083fb6583?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp)) | 2 of 2 | A bar offering resume or discard for the workout in progress stays visible across tabs [O] | **Keep:** an in-progress walk is visible app-wide |
| WHOOP, Discarding a workout ([flow](https://mobbin.com/flows/519676a6-329e-484a-96e9-0d46a983f527?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp)) | 3 of 4 | Discard names what is lost and asks for confirmation [O] | **Keep:** the destructive action is explicit |
| AllTrails, Deleting an activity ([flow](https://mobbin.com/flows/3ce9fcd6-a043-4c11-8811-fab4def7f290?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp)) | 3 of 3 | Paused is a durable state, and delete is a separate confirmed menu item [O] | **Keep** |
| Fitbit, End a workout ([flow](https://mobbin.com/flows/0d378bb1-4e8e-4203-81db-1bcd6316b596?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp)) | 3 of 3 | Refuses to save because not enough distance was tracked, then offers Discard or Resume [O] | **Reject:** a minimum that throws away a real experience |
| Ladder, Ending a workout ([flow](https://mobbin.com/flows/24b6a3d8-d598-4faf-90ce-77310dd9898b?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp)) | 3 of 5 | Asks why you're exiting early. Exiting is framed as losing the data, next to a percentage-complete figure [O] | **Reject:** loss by default and percentage framing. **Maybe:** an optional one-tap reason after the walk, never during it |
| Goodreads, Completing a book; Headway, Marking as finished ([1](https://mobbin.com/flows/7cf5a788-1e2f-4e12-84ae-1c88346f0937?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp), [2](https://mobbin.com/flows/61bfbff8-9671-4614-8722-dff60f1ae18f?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp)) | 3 of 4, 3 of 4 | Progress is recorded as the page reached. In-progress items have their own continue shelf. Rating has an explicit no-rating option [O] | **Keep:** record the stops reached, not a percentage. **Reject:** Blinkist's days-toward-goal counter that urges you to keep going ([flow](https://mobbin.com/flows/188ab660-3519-424b-a9fd-91c5755895bf?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp), 3 of 4) |

**Not verified:** Apple HealthKit's workout recovery API (only forum threads found, no primary doc opened). Day One's draft and in-progress handling (no source).

**What this means for Routable** [H]:
- One `walk` item per session, keyed by the session UUID. Status is `in_progress → completed | ended_early`, with `logged` for "Log a past walk". The item records stops reached and skipped, the start day, the end, notes, a favourite stop, and photo references with `stored_on: "device"`.
- **The bytes never sync, but the fact that photos exist does.** Another device can then say "3 photos from this walk are on your iPhone" instead of pretending none exist.
- **An interrupted walk** (tab killed, phone call) shows Resume until the window closes. Today's 12-hour window is a reasonable start. After that it closes itself as `ended_early`, Garmin-style, and is never deleted silently.
- **Labels** (wording is the designer's call; the principles are mine):
  - completed: "Walked"
  - partial: "Walked 2 of 4 stops". Never "incomplete", "failed" or a percentage.
  - manual: "Logged", with no route line unless the user picked stops
  - in progress: "Paused · Resume"
- Unreached stops read as not visited this time, never "missed".
- **Discard** is explicit, names what is lost and asks for confirmation. A walk with zero stops reached needs a rule (§14, Q4).
- **Metrics keep partial walks separate** from completions (§9), while the archive treats them as real experiences. As R7 puts it, "an incomplete itinerary is not an incomplete experience".

---

## 6. Q2: the analytics options compared

| | **First-party events in Supabase** | PostHog (standard mode, EU or US cloud) | PostHog cookieless (`cookieless_mode: "always"`) | Plausible, Fathom, Umami style |
|---|---|---|---|---|
| Event funnels | SQL views | Built in | Built in, per day only | Plausible funnels on a higher tier (secondary source); Fathom unknown |
| **30-day cohort retention** | **Yes** (stable uid) | Yes, with `identify()` | **No**: visitors without cookie consent show up as new people every day, because the salt changes daily ([PostHog](https://posthog.com/docs/privacy/cookieless-tracking)) [E] | **No**: Plausible says its daily-salted identifier can't recognise the same visitor on another day ([data policy](https://plausible.io/data-policy)) [E]. Fathom rotates its salt daily at midnight UTC ([Fathom](https://usefathom.com/docs/troubleshooting/hashes-salts)) [E] |
| Identity, guest → account | Anonymous uid → same uid via `updateUser`, or a link table | `identify()` merges the anonymous person into the identified one. A second identify is refused ([PostHog identify](https://posthog.com/docs/product-analytics/identify.md)) [E] | Avoid `identify()`. `alias()` is dropped [E] | None by design |
| Deduplication | `event_id` primary key with `on conflict do nothing` | `uuid` per event | Same | N/A |
| Excluding dev and bot traffic | At source (§7) plus exclusion views | Internal-user filters and bot transforms | **No bot detection or GeoIP in cookieless server-hash mode** [E] | Some built in |
| Minimisation | Total control. No IP column | Receives IP and user agent; transforms can strip them | IP and user agent hashed server-side with a daily salt [E] | IP and user agent hashed, not stored [E] |
| New processor or SDK | None | A third party plus an SDK bundle | Same | A third party plus a small script |
| Cost | ≈$0 marginal. [H] about 30k rows/month at 100 users | 1,000,000 events/month free. $0.00005 per event in the first paid tier. Identified events add a separately priced add-on. EU or US hosting chosen at sign-up ([pricing](https://posthog.com/pricing)) [E] | Same | Plausible about $9/month for 10k pageviews; Fathom about $15/month for 100k (**secondary, unverified**) |

**Conclusion [H, from the E above]:** the north star needs one stable identifier per person for at least 30 days. Privacy-first cookieless tools are built not to have one. PostHog can have one, but that brings a new processor, an SDK and, in standard mode, the same consent position as first-party analytics. Routable already holds a stable, RLS-protected uid for every walker (the anonymous or account uid) and already analyses with SQL (`go-no-go-measurement.md`). **First-party wins at 10–100 users.** Keep the event contract stable so events can later be forwarded server-side to PostHog if dashboards or experiments are worth a processor.

### Obligations (not legal advice; confirm with counsel before an EU or paid launch)

- **US / Massachusetts.** [E, secondary] The Massachusetts Data Privacy Act (S.2619, H.5479) was still in conference at the latest record I found (meetings on 7 and 30 July 2026). I found nothing showing it enacted, and **current status is unverified** (malegislature.gov did not answer). Both versions treat precise geolocation as sensitive data (per the earlier note's Foley Hoag source). [E, secondary] The Massachusetts Supreme Judicial Court held in *Vita v. New England Baptist Hospital* (24 Oct 2024) that tracking website browsing isn't a *communication* under the state Wiretap Act, while noting other claims may exist. [E, secondary] CalOPPA requires a conspicuous privacy policy from operators collecting personal information from California residents, including how the site responds to Do Not Track. [H] Practical floor for the US:
  - an accurate privacy notice (it must match what the app does)
  - no sale of data
  - no precise location in analytics
  - 13+ (18+ for the pilot)
  - an opt-out
  - analytics deleted along with "Delete my walk history"
- **EU visitors.** [E] Article 5(3) of the ePrivacy Directive covers JavaScript that "instructs the browser of the user to send asynchronous requests". The EDPB says such access is clearly within Art. 5(3), whether or not the information is personal data ([EDPB Guidelines 2/2023 v2.0, 7 Oct 2024](https://edpb.europa.eu/system/files/2024-10/edpb_guidelines_202302_technical_scope_art_53_eprivacydirective_v2_en_0.pdf), §§10, 33). Consent applies unless an exemption fits. [E] France's CNIL exempts audience measurement from consent only under strict conditions: inform users, let them object, audience measurement only, no cross-referencing, one publisher, truncated IP, trackers living at most 13 months ([CNIL sheet 16](https://www.cnil.fr/en/sheet-ndeg16-use-analytics-your-websites-and-applications)). [E, secondary] The EU Digital Omnibus proposes an audience-measurement exemption, but it is **not law**: the Council's position of 21 Oct 2026 keeps cookies in ePrivacy, and Parliament has no final text. [E] GDPR Article 3(2)(b) reaches non-EU controllers that monitor people's behaviour while that behaviour takes place in the EU ([Art. 3](https://gdpr-info.eu/art-3-gdpr/)).
- **[H] A time-zone gate.** A device whose `Intl` time zone is `Europe/*` sends no analytics. The check runs locally and sends nothing, and the EDPB treats local processing that doesn't leave the device as outside *gaining access*. A European visiting Boston usually has a Boston time zone and is not in the EU for Art. 3(2) purposes. This is a legal interpretation for counsel, not a conclusion.

---

## 7. Q2 recommendation: the foundation

- **Table:** `analytics_events`, separate from `walk_events`, which stays as the user's own log for export. Each row has:
  - `event_id uuid primary key`, a client UUIDv7, time-ordered ([RFC 9562](https://www.rfc-editor.org/rfc/rfc9562.html)) [E]
  - `device_id uuid`, random, stored locally, analytics only
  - `user_id uuid default auth.uid()`, null before any session
  - `session_id uuid`, one per app open
  - `name text`, checked against an allowlist
  - `props jsonb`, under 2 KB, no free text
  - `occurred_on date`, the Boston day on the device when the event happened
  - `seq int`, the order within a session
  - `app_version text`
  - `received_on date`, the server's day
  - **No time of day and no IP column**, as with `walk_events`. Durations travel as props in milliseconds, computed on the device.
- **Writes:** insert-only RLS (`with check (user_id is not distinct from auth.uid())`), with no select for clients. The founder reads with the service role, as today.
  - **Visitors without a session (browse-only)** need one of three options:
    - (i) the `anon` role may insert, with strict checks and a per-device daily cap trigger. This is my pick for the pilot [H].
    - (ii) an anonymous session for every visitor. Supabase warns this grows the database, and anonymous sign-in defaults to 30 per hour per IP, which a group kickoff on one Wi-Fi could hit ([Supabase anonymous](https://supabase.com/docs/guides/auth/auth-anonymous)) [E].
    - (iii) a Cloudflare Worker endpoint.
- **Deduplication:** an outbox with retries, keeping each event's `event_id` across attempts, plus `on conflict do nothing`. Once-per-session events also carry a local flag. This fixes L10 for analytics, and the same pattern should carry `walk_events`.
- **Leaving out dev, test and automation:**
  1. Builds send nothing unless `NEXT_PUBLIC_ANALYTICS=on`, set only for the production deploy.
  2. Nothing is sent when `navigator.webdriver` is true. The W3C spec sets it to true when the browser is under remote control ([WebDriver](https://www.w3.org/TR/webdriver2/)) [E], which covers Playwright.
  3. Nothing is sent unless the hostname is production.
  4. Team devices opt in with a one-time `?internal=1`. Their events are flagged, so the live pipeline stays testable, and excluded in every view. A `team_ids` table covers accounts.
  5. Eligibility is decided in views, never by deleting rows.
- **Minimisation:** no coordinates, addresses or free text. "Area" means only the catalogue's neighbourhood label for a walk. Raw events are deleted after 13 months; aggregates are kept [H, CNIL-inspired].
- **Consent and disclosure:** pilot testers sign an informed research consent covering usage events, diaries and interviews, with withdrawal at any time. US visitors get one honest line at first run plus a Profile switch. The default (on with notice, or off) is the founder's call (§14). EU time zones send nothing.

---

## 8. Event taxonomy (raw facts only)

Every event also carries the common fields listed in §7.

| Event | When | Props (no free text, no location) | Programme items it serves |
|---|---|---|---|
| `app_opened` | First render of an app open | `entry`: direct, share_link, invite, home_screen; `first_on_device` | Eligible first visits, return visits |
| `walks_browsed` | A list or map of walks shown, once per surface per session | `surface`, `result_count`, `filters_on` (a count) | Route browsing |
| `walk_opened` | Walk detail opened | `walk_id`, `source` (catalogue, suggestion, discover, feed, link, saved, from_here, next_up), `rank` | Selection, recommendation acceptance |
| `suggestions_shown` | Right now, Near me or Pick a place shows picks | `surface`, `count` | Recommendation acceptance denominator |
| `walk_created` | A custom walk is built | `anchors` (0–2), `stops` | Route creation |
| `walk_started` | Start | `walk_session`, `walk_id`, `source_kind`, `origin`, `ms_since_open` | Actual starts, decision usefulness |
| `walk_resume_offered` / `walk_resumed` | Reload with a saved session / Resume tapped | `walk_session` | Interruptions and resumptions |
| `walk_ended` | Finish, End, or auto-close after the window | `walk_session`, `status` (completed, ended_early), `stops_reached`, `stops_total`, `reason` (optional, after the walk) | Full and partial completions |
| `walk_logged` | Log a past walk saved | `days_ago` bucket, `has_photos` | Manual records |
| `saved` | Heart, list add, place saved | `what` (walk, place), `where` (favourite, list) | Saved places and walks |
| `plan_saved` | Pick a day | `days_ahead` | H5 |
| `memory_created` | Photo, cameo, note or favourite stop added | `kind`, `phase` (walking, finish, later) | Memory creation |
| `memory_viewed` | A past walk's page or memory opened | `surface`, `age_bucket` (0–1, 2–7, 8–30, 31+ days) | Memory retrieval |
| `share_created` / `share_link_opened` | Sender shares / recipient opens | `kind`, `recipient_state` (guest, signed_in) | Shared-link visits, social conversion |
| `feed_opened` | Feed tab | none | Feed-originated journeys (via `walk_started.origin`) |
| `prompt_shown` / `prompt_acted` | Any cue the app starts (finish suggestion, Next up, any future reminder) | `prompt` | **Classifying "voluntary"** |
| `feedback_given` | A post-walk micro-question answered | `item`, `value` (1–5) | Satisfaction, annoyance |
| `api_usage` | Session end, from `lib/api-budget.mjs` counters | `details`, `photos`, `routes` counts | API spend per meaningful journey |
| `error_shown` | A user-visible error | `area` (sync, auth, map, save) | Guardrails |

**Derived only (never logged):** eligible, first visit, first completion, distinct second walk, voluntary, meaningful.

---

## 9. Metric definitions

Every metric counts **people**, after exclusions. A window that hasn't closed is **"not yet observed"**, never a failure.

| Metric (HEART) | Numerator | Denominator | Window and censoring |
|---|---|---|---|
| Activation (Adoption) | Eligible people whose first `walk_started` falls within 7 days of their first `app_opened` | Eligible people whose first `app_opened` was 7+ days ago | Fewer than 7 days: not yet observed |
| First-walk success (Task success) | First walk sessions ending `completed` within 12 h | First walk sessions started 12+ h ago | Partials and logged walks reported on their own lines |
| Decision usefulness (Task success) | Median and range of `ms_since_open` at the first start or plan of a session, plus self-rated fit (1–5) | Sessions with a decision | No targets on time, so no punitive timers |
| Recommendation acceptance | Suggestion-sourced opens that lead to a start or plan in the same session | Suggestions shown | Per session |
| **Voluntary second-walk start, 30 days** (Retention) | Eligible first completers with a voluntary `walk_started` on a later Boston day within 30 days | **Eligible first completers with 30+ days of follow-up** | Fewer than 30 days: "not yet observed", listed with days observed |
| **North star: voluntary second completion, 30 days** | Same, with `walk_ended: completed` | Same | Same. Add a Kaplan–Meier curve with an at-risk table once follow-up varies ([Kaplan & Meier 1958](https://consensus.app/papers/details/w:9b0a3a2f-f0bb-48fd-a2c9-065ed68b6f20/?utm_source=claude_code)) [E]. At n ≤ 20, show each person's timeline. |
| Memory retrieval (Engagement) | People who viewed a memory 7+ days old within 30 days of creating it | People with a memory 7+ days old and 30+ days of follow-up | Censored as above |
| Social conversion | Recipients who start a walk within 14 days of opening a link; feed-origin starts | Distinct recipients with 14+ days of follow-up | Censored |
| Satisfaction and annoyance (Happiness) | Counts at each scale point. "Did Routable pressure or interrupt you?" | Answers | Weekly. Report the distribution, not a mean |
| API spend per meaningful journey | Estimated Google cost from `api_usage` | Completed walks in the same period | Weekly |

**Definitions to fix before the pilot (§14):**
- **Second walk:** a later Boston day, a different session, and a completion. The main version counts any walk; a sensitivity version requires a different `walk_id` (today's memo requires that, which excludes re-walking a loved route).
- **Meaningful:** completed. The sensitivity version adds partial walks with 2+ stops reached.
- **Voluntary:**
  - *self-initiated*: catalogue, discover, saved, today, next up, with no team prompt logged within 7 days
  - *app-cued*: a `prompt_shown` acted on
  - *social*: link or feed invite
  - *team-prompted*: from the tester sheet
  - In the pilot, the tester's own answer to **"Whose idea was this walk?"** is ground truth, and logs are the proxy. Any disagreement is reported.

**Small-n reporting.** [E] Brown, Cai & DasGupta recommend the Wilson or Jeffreys interval for small n ([2001](https://consensus.app/papers/details/w:9874c59a-623c-4fcd-b84d-7513e2357257/?utm_source=claude_code)). Computed 19 Dec (Wilson 95%):
- 1/10 → 1.8–40.4%
- 3/10 → 10.8–60.3%
- 5/10 → 23.7–76.3%
- 4/20 → 8.1–41.6%
- 0/10 → upper bound 25.9% (exact one-sided); the rule of three gives 30% (Hanley & Lippman-Hand, *JAMA* 1983;249:1743, via PubMed PMID 6827763)

[O] The chance that at least one of 10 testers meets a problem affecting 10% of people is 65%, and 88% with 20. For a 1% problem it is 10% and 18%. **So the pilot will find common problems and miss rare ones, including rare sync losses. Rare losses need the automated interleaving tests in §4, not testers.**

---

## 10. Running H1–H6 with 10–20 testers

**Overall protocol** [H unless cited]:
- Pre-register the definitions and decision rules above, dated.
- At intake, ask about winter leisure-walking habits. January in Boston is a strong rival explanation for "no second walk".
- Recruit about half the testers **in friend pairs**, or H4 has no network.
- Run a dated prompt log.
- Use diaries: an end-of-walk entry under 1 minute, plus a weekly entry. Diary methods capture experience in its everyday context and favour within-person comparison (Bolger, Davis & Rafaeli 2003, via PubMed, [DOI](https://doi.org/10.1146/annurev.psych.54.101601.145030)) [E].
- Shadow 3–5 walks.
- Hold a 30-minute exit interview.
- On sample size: resampling a 60-user study, the worst random set of 10 users still found 80% of usability problems and the worst set of 20 found 95%, while some sets of 5 found only 55% (Faulkner 2003, via PubMed, [DOI](https://doi.org/10.3758/bf03195514)) [E]. **That is enough for finding problems, not for estimating rates.**

| Hypothesis | Design | Supports | Disconfirms | Qualitative fit |
|---|---|---|---|---|
| **H1** Contextual discovery eases the first choice | Within-subject, counterbalanced: current list vs the intent path, with matched scenario cards ("60 min, with a friend, from Back Bay, Saturday 4 pm"), 2 per condition, on the tester's own phone | Most testers (say ≥7 of 10) reach a *feasible* pick (by a pre-written rubric) as fast or faster, and their "why this one?" cites the scenario | Slower for most, more infeasible picks, or 3+ distrust the reasons | Think-aloud; code the explanations |
| **H2** A durable finish and archive raise voluntary return | Prototype comparison of both finishes, then the field: a 7-day unaided retrieval task on a second device; memory views of older walks | ≥8 of 10 find their walk on a second device unaided; the archive is named unprompted as a reason to return | The finish feels like work; no unprompted revisits; **any lost memory** (one is enough) | Diary; exit interview ("show me where you'd look") |
| **H3** Optional colour noticing adds richness without load | AB/BA crossover on testers with 2+ walks, cameo on vs off. Single-case comparison per person | Higher richness (1–7) and more specific details recalled at 7 days on cameo walks, with no rise in "pulled my attention to the phone" | Interference rises; a tester mentions looking at the phone while crossing; it feels like a duty; recall is unchanged | End-of-walk diary; 7-day free recall; shadowing |
| **H4** A friend's reusable walk is actionable social proof | Within-subject choice: a friend's template vs a matched curated card, positions counterbalanced; a privacy check ("what can your friend see about you?"). Field: friend pairs | Friend card saved or started at least as often, with equal or higher confidence and correct privacy understanding; 1–2+ feed- or link-origin walks in the field | No preference; treated as entertainment; anyone feels exposed or misreads the privacy | Interviews on exposure; diary |
| **H5** Self-chosen plans lower friction | Field: plan → start within 3 days of the day picked; stale plans; reminders only if asked for | A real share of second walks start from Next up or Today; testers say planning helped | Plans go stale; reminders feel naggy; second walks come from elsewhere | Diary ("what made it happen or not": weather, friends) |
| **H6** Craft builds confidence through legibility | Blinded, counterbalanced pairs with matched function; comprehension questions, errors and time; an outdoor sunlight check | Equal or better objective comprehension and errors, plus higher confidence | Only liking scores rise; errors or time get worse; contrast fails outdoors | Think-aloud. **Don't count liking as usability**: beauty inflates perceived usability ([Tractinsky et al. 2000](https://consensus.app/papers/details/w:76fc6cd1-b486-4c10-ad06-25c9cc5a9805/?utm_source=claude_code)), though strong usability differences can reverse that ([Tuch et al. 2012](https://consensus.app/papers/details/w:add69d75-da77-4b3b-8cd2-54d3f12a1a65/?utm_source=claude_code)) [E] |

The thresholds above ("≥7 of 10") are **pre-registered decision rules, not significance tests**. Report every person's result, not only the totals.

---

## 11. Challenges: where the plan, the code or we could be wrong

- **"A version column would close that"** (the code comment at `profile-sync.mjs:75`) is right about L1 and too narrow for the founder's standard. L3 is deterministic and more likely to cost a user a plan than the race is [O].
- **"Photos stay on the device" plus Safari's 7-day cap** puts guests' first memories at risk exactly when the north star needs them [E + H]. An anonymous uid doesn't help, because ITP clears its token too. Honest durability copy, home-screen installs and accounts are the levers. Device test: an iPhone home-screen app and a Safari tab, observed over two weeks of normal use.
- **The go/no-go memo's "second walk"** counts *starts* of a *different* walk. The north star says *completed* and *meaningful*. Re-walking a favourite may be the most meaningful return there is [H]. That definition needs the founder.
- **`walk_events` mixes the user's export with the founder's counting**, and it drops offline events (L10). Keep it as the user's log and move counting to the analytics table.
- **Guest retention will be undercounted.** A cleared Safari store makes the returning guest a new device. Report guest retention as a lower bound [H].
- **A January pilot confounds the app with weather.** Collect the reasons people didn't walk, and don't read a weak January as a weak product without that [H].
- **Partial-by-default could clutter history** when someone taps Start by mistake. Hence the zero-stops rule in §14.

---

## 12. Original hypotheses, ranked by user value × confidence

1. **A walk born at Start can't be lost at the end** (high value, high confidence). Validate with fault-injection e2e: kill the tab at every step and check that a record exists with the right stops reached; also offline finishes. Disconfirmed by any step that leaves no record.
2. **Server order beats device time** (high, high). Validate with unit tests on skewed clocks (±10 min, ±1 day) across every kind. Disconfirmed if any outcome depends on device clocks.
3. **Honest durability labels lead people to choose accounts for memories they care about**, without nagging (high, medium). Validate in the pilot: "where is this walk kept?" comprehension at 9 of 10 or better; account creations at finish, with reasons from interviews. Disconfirmed by confusion, or by account creation felt as pressure.
4. **Re-walking a loved route is a meaningful return** (medium, medium). Validate by classifying pilot second walks (same route or new) and asking whether a repeat felt meaningful. Disconfirmed if testers describe repeats as filler.
5. **A prompt ledger makes "voluntary" measurable** (medium, high). Validate by checking every second walk can be classified, with at most 1 in 10 disagreeing with the tester's own answer.
6. **"Walked 2 of 4 stops" reads as an experience, not a failure** (medium, medium). Validate by showing testers partial-walk cards in the exit interview and asking whether they would keep them and how they feel. Disconfirmed if most describe failure or want them hidden.
7. **A time-zone gate keeps analytics out of EU consent scope while sending nothing** (low user value, needs counsel). Validate with counsel review.

---

## 13. Patterns rejected

- **Streaks and goals.** Strava's weekly streak counter and Blinkist's days-toward-goal counter create obligation and contradict autonomy.
- **Minimum-distance refusals** (Fitbit) and **loss as the default exit** (Ladder's lose-data exit). They throw away real experiences.
- **Percentage progress on a walk** (Ladder). It frames a walk as an unfinished task.
- **Session replay, ad pixels and fingerprinting.** They are not minimal, and replay is the usual wiretap-litigation surface outside Massachusetts.
- **Cookieless hashing presented as "anonymous" analytics** of individuals. It can't measure the north star and still processes IPs.
- **An event log as the store for the user's own data.** It makes erasure ("Delete my walk history") contradict immutability.
- **A sync-engine dependency for a single owner's data.** It brings a service, a bundle and a vendor for problems that per-item versions solve.

---

## 14. Open questions only the founder (or testers) can answer

1. **History deleted on one phone while another phone is offline** holding a walk from a few minutes earlier: should that walk be deleted too (delete wins, today's behaviour), or kept?
2. **What counts as the north-star second walk:** any later completed walk, or only a different route? Should partial walks with 2+ stops count as "meaningful"?
3. **Analytics default for US visitors outside the pilot:** on with a clear first-run line and a switch, or off until switched on?
4. **A walk ended with zero stops reached:** keep it as a record ("Started, didn't get going"), ask once in the end sheet, or don't keep it?
5. **Raw analytics retention:** 13 months then deleted, keeping aggregates? And should "Delete my walk history" also delete usage events? I propose yes.
6. **Production approvals needed later:** the new table, the function and RLS; switching sign-up to `updateUser` (an Auth flow change); test accounts for the two-device check; whether the Supabase plan is Free, which pauses after 1 week of inactivity ([pricing](https://supabase.com/pricing)) [E], something a quiet January week could trigger.
7. **For testers:** do partial-walk cards read as failure? Can they say where their walks are kept? Whose idea was their second walk?

---

## 15. Sources and what I could not open

**Fetched this session [E]:**
- PostgreSQL 19 docs (INSERT, transaction isolation)
- Supabase docs: anonymous sign-ins, Convert an anonymous user, database functions, pricing
- Apple CloudKit docs (`ifServerRecordUnchanged`, `serverRecordChanged`)
- Figma multiplayer post (2019)
- Replicache "How it works"
- PowerSync update conflicts
- Electric writes guide
- Strava uploads API
- Garmin Instinct Solar manual
- WebKit ITP post (2020)
- PostHog: cookieless tracking (via Firecrawl), persistence, identify, pricing
- Plausible data policy
- Fathom hashes and salts
- CNIL sheet 16
- EDPB Guidelines 2/2023 v2.0 (via Firecrawl)
- GDPR Art. 3 (gdpr-info.eu reproduction)
- W3C WebDriver
- RFC 9562
- Stripe idempotent requests
- Papers, read at abstract level via Consensus search, not full text (Rodden et al. 2010 HEART, Kaplan & Meier 1958, Brown et al. 2001, Tractinsky et al. 2000, Tuch et al. 2012, Hassenzahl & Monk 2010, Shapiro et al. 2011, Kleppmann et al. 2019)
- Papers, read at abstract level via PubMed: Hanley & Lippman-Hand 1983 (PMID 6827763, no DOI returned); Faulkner 2003, [DOI](https://doi.org/10.3758/bf03195514); Bolger et al. 2003, [DOI](https://doi.org/10.1146/annurev.psych.54.101601.145030)

**Secondary only:**
- Hybrid logical clocks (Kulkarni et al. 2014): found by web search, not read
- Massachusetts bill status
- *Vita v. New England Baptist*
- CalOPPA details
- Digital Omnibus status
- Rocicorp and Zero status
- Plausible and Fathom prices
- Umami salt rotation (left out)
- Apple Notes internals (left out)

**Could not open:**
- malegislature.gov (timed out)
- Day One's sync technical PDF (compressed bytes; no PDF renderer installed)
- Linear's sync talk (video only)
- Apple HealthKit recovery docs (only forums found)

**Note:** a Supabase docs page and Linear's page each contained a message addressed to AI agents (asking for documentation feedback, or to connect an MCP server). I did not act on either.

**Mobbin:** low-resolution previews, screens counted per flow in §5. Seen on 19 Dec 2026.
