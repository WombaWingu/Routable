# P0 sync foundation: per-item rows, server versions and a device outbox

*Implementation spec, wave 2, 19 December 2026. Author: engineer. Status: revised after the independent review (`docs/reviews/2026-12-19-p0-specs-review.md`: F1–F23, O1–O3) and the decisions of 19 Dec (the lead's O1, O2, D5, D6 and F11; the founder's D1–D4 and D7), and again after the re-review (`docs/reviews/2026-12-19-p0-sync-rereview.md`: F29, F32, F35–F38 here; the rest in the companion) and decision 17. The SQL is built and tested on `feat/p0-sync` (`supabase/migrations/20261219190000_profile_items.sql`). Nothing is applied or deployed.*

**Inputs:**
- `docs/engineering/2026-12-19-p0-audit.md` (the audit)
- `docs/research/2026-12-19-p0-persistence-and-analytics.md` §2–§5, L1–L11 (the research)
- `docs/reviews/2026-12-19-qa-baseline.md`: D1–D13 and T1–T12 are the acceptance criteria
- `docs/plan/2026-12-19-sky-programme.md`: R1.7, R1.8 and R7

**Companion:** `docs/designs/2026-12-19-p0-analytics-foundation.md`.

**Out of scope here:** the durability experience (screens and words) is the designer's, in `docs/designs/2026-12-19-durability-experience.md` (finished the same day). This spec gives it states and data, not copy. §1.4 maps every need in its §5 and §15 to this spec and names the differences.

**Evidence labels:**
- **[PGlite]** ran in a scratch PGlite copy: the 19 repo migrations (renamed on 19 Dec to production's recorded versions) replayed from empty, then the SQL below.
- **[prod-read]** a plain SELECT on production on 19 Dec.
- **[code]** read in the repo.
- **[design]** not built yet.

---

## 0. In one page

**What changes:**
- **One table, `profile_items`.** It holds one row for each thing a person keeps:
  - a walk, a memory, a heart, a planned day
  - a list, and each walk on a list
  - a custom walk, a hidden pick, a forgotten taste
  - an event, the ranking, a setting

  The server stamps every row with a version from one sequence.
- **One write path, `put_profile_items(items, seen_reset)`.** Each item carries the version it was based on, and it lands only if that is still the server's version. Otherwise the server's row comes back; the device merges once and sends again.
- **One read path:** rows with `version > cursor`, in version order.
- **Deletion is a row state** (`deleted = true`, no content).
- **"Delete my walk history"** is one server call. It removes the history rows (items, the walk log, logged walks, shares), queues the photo files for removal, and leaves one marker. A device that hasn't heard about the reset can't write until it has.
- **The device keeps one record per item** in localStorage: its value, the version it was based on, and whether it still needs sending. That record is the outbox.
- **A walk becomes a record at Start (R7)** and is updated at each arrival. Ending early keeps it.
- **Guests:**
  - A new account keeps the guest's user id through `updateUser()`.
  - Signing in to an existing account shows what would move; the walks the person chooses move through a one-time hand-over code.
- **`profile_state` is imported once and made read-only at the deploy** (O1, decided 19 Dec), then kept 90 days as a backup. There is no dual-read window.

**What it fixes:**
- D1–D10, D12 and D13. D11 is test hygiene and is fixed by the test plan.
- L1–L11, except L7 (Safari's 7-day deletion of guest storage). Decided: no guest sync in P0, and Safari guests are told about the 7-day rule (§7.4).
- What the founder decided on 19 Dec from the durability spec (§1.4, §7.3).

The full mapping is in §10.

**Validation [PGlite 0.3.16, Postgres 17.5]: `node --test supabase/tests/` passes 150/150:**
- `profile-items.test.mjs` 46
- `attacks-profile-items.test.mjs` 7: the review's attacks on this migration, each failing before its fix
- `interleave.test.mjs`: 4 merge scenarios, each 90/90 interleavings (a naive merge fails 3 of the 4)
- `backfill.test.mjs` 10
- `migrations.test.mjs` 3
- `rereview.test.mjs` 22: the re-review's scenarios, 3 of them this migration's (F37)
- `walk-events-cap.test.mjs` 4: today's `walk_events` capped at 200 rows a day per person (re-review F35)
- the companion's `analytics.test.mjs` 27, `attacks-analytics.test.mjs` 8, `metrics.test.mjs` 10, `gate-dry-run.test.mjs` 4, `decision-18.test.mjs` 5

The results are quoted in §12.

**What needs the user:** §14.

---

## 1. Decisions

### 1.1 Decided by the lead (recorded here, not reopened)
- **Per-item rows with server-assigned versions.** The server decides the order of conflicts. Device clocks are for display only.
- **A write lands only if its base version still matches.** It goes through a small `security invoker` function, so RLS applies.
- **Deletion is a row state.** No tombstone list, no 500 cap.
- **Client UUIDs are the idempotency keys.** A device outbox replays offline writes, and pulls are incremental by a server cursor.
- **`profile_state` is imported once at the deploy, made read-only then, and kept 90 days as a backup** (O1, decided 19 Dec: no dual-read window, no guard trigger, no re-import).
- **Rejected:** a server-side merge, and an append-only event log.
- **PGlite is a devDependency** for SQL, RLS and RPC tests. Its limits:
  - no lock contention
  - no Auth, Storage or PostgREST
  - Postgres 17.5, against production's 17.12 (the same major version; `migrations.test.mjs` fails if that changes)

  So the SQL uses nothing newer than PG17 (audited in §12.4), and every migration gets a production `BEGIN … ROLLBACK` dry run before it is applied (§11, step 3).

### 1.2 Decided here

**Table shape: one generic table with checks per kind, not one table per kind.**

*Why:*
- One conflict protocol, one RLS set, one cursor, one backfill, one erasure statement and one test matrix.
- A typed design needs a put function, RLS policies and tests for each table, and a pull that unions them; that is about three times the surface that can be wrong.
- What typed tables would add (columns the database checks) is covered by per-kind CHECKs:
  - a walk's `status` must be one of four values
  - a memory's `walk` must be a `walk:` key
  - a deleted row has no content
  - a 128 KB cap per item
- Plus one server-side rule that matters for memories: a memory can't be added under a deleted walk.
- Counting and reporting don't read this table at all; they read `analytics_events` (companion spec).

*When to revisit:* if a kind needs server-side queries across people (none does today), give that kind its own table.

**Two tabs (D1): per-item records, synchronous writes, a revision check and `storage` events. Web Locks guard only the sync cycle.**
- *How it works:*
  - Each item is its own localStorage key, so two tabs that change different things can't overwrite each other.
  - A tab that changes an item compares the item's stored revision with the revision its view was built from. If another tab changed the item in between, it runs the same three-way merge the sync uses (§4.3) before writing.
  - `storage` events refresh the other tabs' views within the same second.
  - Writes are synchronous, so a tab closed right after a tap can't lose the tap.
  - Only one tab runs the sync cycle at a time (`navigator.locks`, `ifAvailable`). A tab that misses the lock waits for it once and then runs, so a change made while another tab flushes doesn't wait for the next trigger (review F20).
- *Why not a lock around every write:* `navigator.locks` is asynchronous, so a lock there would open exactly the window in which a closing tab loses its last write.
- *Rejected alternatives:*
  - Whole-document saves plus a `storage` listener: still a read-modify-write race on one key.
  - Leader election with one writing tab: complex, and a dead leader stalls saving.
  - Moving to IndexedDB now: a bigger change than P0 needs. It stays a follow-up for photo bytes (§13).

**Outbox: the item store is the outbox.**
- *How it works:*
  - Every change marks its item dirty, so ten edits to one walk before a send are one entry.
  - Each entry keeps the base version and base value the change was made on, which is what the three-way merge needs.
  - Entries go out in the order they first became dirty, in batches of at most 100 items and 512 KB. The database refuses a batch over 100 items or 600 KB (review F2).
  - Each cycle pulls before it pushes. A cycle allows at most 3 conflict rounds, then waits for the next trigger.
- *Rejected:*
  - An operation log: it needs replay rules, compaction and per-operation ids, and per-item state already makes a resend idempotent.
  - Request ids: the item key and its base version already identify a write.
- *Analytics:* events are append-only, so they keep a separate queue that the same loop flushes (companion spec §3).

### 1.3 The argument that lost: "a version column first"

My wave-1 plan was to ship a version column on `profile_state` first, as a small staged step, and move to per-item rows later. It lost, and the reasons hold:
- Production has exactly one `profile_state` row [prod-read], so there is no population of at-risk data for a stopgap to protect.
- The stopgap closes only L1 and L2. The merge it keeps still lets device clocks decide plans, lists and resets (L6), keeps the 500-tombstone cap (L5) and keeps un-deletable tombstones (L3).
- R7 needs a durable walk record, which the single document can't hold without the size cliff (L11). That would have forced a second migration and a second backfill a few weeks later, over data that had by then started to matter.

Doing the per-item migration once, while the data is one row, is cheaper and safer than doing two.

### 1.4 Alignment with the durability spec

The founder adopted all eight of the designer's recommendations on 19 Dec, so they are requirements here. Walk status names are the designer's: `in_progress`, `completed`, `ended_early`, `logged`. The designer's spec (§5, §9 and §15 there) needs the following from sync; each is covered:

| The designer needs | Here | Difference, if any |
|---|---|---|
| Per-item walk records born at Start, with an `ended_early` status | §2.2 | None |
| A `kept` flag (0 stops and nothing made: not kept, purged when the resume window ends) | §2.2: `kept: false`, deleted by the owning device after 12 h | None |
| A walk left open more than 12 h closes as `ended_early` at its last reached stop | §2.2: `status: ended_early`, `endReason: "timeout"` | `interrupted` is dropped from the CHECK (the lead's decision, Op 11). Other devices *display* a stale `in_progress` walk the same way until its owner closes it |
| An outbox with bounded retries and a terminal `rejected` state | §4.1, §5.2, §5.5: attempts at 1, 4 and 10 s, then `failed` while retries continue in the background; an `invalid` outcome is `rejected` | This spec adds `full` (device storage refused the write), which the designer's table lacks; it needs words |
| An idempotent guest claim that can move a chosen subset, plus upgrade in place for new accounts | §7: redeeming twice is a no-op, and a chosen subset moves only those walks [PGlite] | The claim begins after sign-in, once the person has chosen, because the device keeps the guest's session (§7.2) |
| A history-reset marker on server time, which offline phones apply to items started before it, sparing walks in progress | §8.2: the marker carries a server version and server `updated_at`; the reset rule in §8.2 | "Made before" for an item the server never saw needs a time (its first write here, §8.2). It uses the device clock **corrected by the last known server offset**, so a constant skew (T5d) cancels out; §8.2 |
| A server-side delete covering logged walks, shares and storage files | §8: one call (`reset_walk_history`) deletes the rows atomically and queues the file paths | The deleting device removes the files through the Storage API as soon as the call succeeds (SQL can't delete them). The queue is the fallback for the person's other devices, and the lead's monthly check catches the rest (§11). No Edge Function unless the pilot shows leftovers (D6, decided 19 Dec) |
| An export that includes logged walks | §8.3, §9 | None |
| Storage-event sign-out across tabs (AC-13) | §9, `app/auth-gate.jsx` | None |

---

## 2. The data model

### 2.1 Keys and values by kind

A key is `<kind>:<id>`. The id is the app's own id (a UUID, or a catalogue walk id). Keys are at most 300 characters. A legacy custom walk id that already starts with `custom:` becomes `custom:custom:<uuid>`, which is valid: the kind is the part before the first colon.

| Kind | Key | Value | On conflict (§4.3) | From the legacy profile |
|---|---|---|---|---|
| `walk` | `walk:<walk session uuid>` | the walk record (§2.2) | record: delete wins; fields three-way; `visited` and `skipped` merged as sets | `completions[]` |
| `memory` | `memory:<uuid>` | §2.3 | record: delete wins; refused under a deleted walk | none (new) |
| `custom` | `custom:<id>` | the custom walk, as today | record | `customWalks[]` |
| `fav` | `fav:<walk id>` | `{}` | flag: the last change to arrive wins | `favorites[]` |
| `plan` | `plan:<walk id>` | today's plan entry (`day`, company, …) | fields three-way | `plans[]` |
| `list` | `list:<id>` | `{ name, … }` | record | `lists[]` |
| `member` | `member:<list id>\|<walk id>` | `{ list, walk }` | flag | `lists[].walkIds` |
| `taste` | `taste:<category>` | `{}` (category switched off) | flag | `taste.off` |
| `notfor` | `notfor:<walk id>` | `{}` (hidden pick) | flag | `taste.notFor` |
| `event` | `event:<id>` | my event, as today | record | `myEvents[]` |
| `ranking` | `ranking:all` | `{ ids: [...] }` | whole value, the last change to arrive wins (*shortcut: one row, fine for a list of a few dozen ids; split per id if ranking becomes collaborative*) | `ranking` |
| `setting` | `setting:<name>` | `{ v }` | the last change to arrive wins; **survives a reset** | unknown top-level keys, e.g. `avatarPath` |
| `reset` | `reset:all` | `{}` | written only by the server | `resetAt` (not imported) |

**Order:**
- Favourites are shown newest first, which is the order of their server versions [PGlite: `fav:a,fav:b` for legacy `[a, b]`].
- The import writes the newest favourite last, so it gets the highest version and keeps its place.

### 2.2 The walk record (R7)

`walk:<walk session id>`. The walk session id is `walkRun.current.activityId` in `app/page.jsx` (1430), which is already the `walk_events` session id. `app/plan-detail.jsx` makes its own `run` UUID for photos today; it takes this id instead. That one id then names:
- the walk record
- its memories
- its photos on the device
- its `walk_events.session_id`

```json
{
  "status": "in_progress | completed | ended_early | logged",
  "kept": true, "endReason": "user | timeout", "endStop": "the last stop reached, or null",
  "walkId": "esplanade", "title": "…", "area": "Back Bay", "category": "…",
  "source": "premade | custom | lobby | shared_copy | logged | preview",
  "origin": "catalogue | feed | link | saved | today | discover | suggestion | from_here | lobby",
  "stops": [{ "id": "…", "name": "…" }],
  "visited": ["stop id"], "skipped": ["stop id"],
  "pick": "stop id or null",
  "startedAt": "ISO, device clock, display only", "endedAt": "ISO or null", "day": "YYYY-MM-DD (Boston)",
  "minutes": 42, "measured": true,
  "planned": { "miles": 1.8, "minutes": 40 },
  "device": "install id of the device that ran it",
  "activityId": "uuid, logged walks only",
  "path": "only when the route can't be derived from walkId (lobby, preview); never for catalogue walks (D13)"
}
```

**Lifecycle:**

| Moment | Write | Notes |
|---|---|---|
| Start | create, `status: in_progress`, a snapshot of the stops, `startedAt`, `device` | Guests: on the device only, unless `SYNC_GUESTS` (§7.4) |
| Arrival at a stop | add the stop to `visited` | Two tabs or devices arriving at different stops: the sets merge [PGlite 90/90] |
| Skip | add the stop to `skipped` | |
| Finish | `status: completed`, `endedAt`, `minutes` (ended − started, measured on this device), `measured: true` | The finish card's pick is written when the person makes it, and can change later |
| End early | `status: ended_early`, `endReason: user`, `endStop`, `minutes`, with `visited` (the stops reached) as it stands | Kept. Resume within 12 h sets it back to `in_progress` (the same record: one walk, never two). With 0 stops and nothing made: `kept: false`, and the owning device deletes it when the resume window ends (decided: written, then discarded, so Resume still works; a photo, find or note makes it `kept: true`) |
| Never ended | the owning device (`device` = this install), opening more than 12 h after the last activity, sets `ended_early`, `endReason: timeout`, `endedAt` = the last arrival | Other devices show a stale `in_progress` record the same way until then. Replaces today's silent expiry (L9) |
| Log a past walk | `status: logged`, `activityId`, `measured: false` | Uses a client UUID for the activity, so a retry is one row |
| Legacy import | `status: completed` or `logged`, `measured: false` | Planned stats are labelled as planned, never as actual |

**The legacy `completions` view** is derived from records with status `completed`, `ended_early` (when `kept`) or `logged`, newest first, mapped to today's completion shape. So `completionFor`'s consumers keep working. `in_progress` records never appear in the history (the designer's rule).

### 2.3 Memories

`memory:<uuid>`:

```json
{ "walk": "walk:<session>", "type": "photo | find | note | cameo", "at": "ISO, device clock, display only",
  "stopId": "…", "leg": { "from": "stop id", "to": "stop id" }, "findId": "…", "prompt": "…",
  "device": "install id", "stored": "device" }
```

**What is synced and what isn't:**
- **The bytes stay on the device.** The server only records that the memory exists and which device holds it, so another device can say so honestly instead of showing nothing.
- **A shot's `point` (its location) is not synced.** It stays with the bytes on the device.
- **A note's text is synced.** It is the person's own content, in their own account.
- **Existing photos and finds** from before this change stay on the device under the owner's namespace (§5.1). Old shots can't be linked reliably to walk records, because their `run` isn't a completion id, so no memory items are made for them. *shortcut: pre-migration photos have no server record; acceptable because they were never synced before either.*

---

## 3. Server SQL (built: `supabase/migrations/20261219190000_profile_items.sql`)

The migration in the repo is the source of truth. This section says what it does and why, without copying it: the copy drifted (review F23).
- **Target:** production Postgres 17.12. It uses nothing newer than 17 (§12.4).
- **Version:** the file's version is provisional; it is renamed to production's when applied (§11).

**Grants and `search_path`, reviewed function by function:**

| Object | Runs as | Who may call it | Why |
|---|---|---|---|
| `put_profile_items(items, seen_reset)` | invoker | `authenticated` only (revoked from `public` and `anon`). Anonymous sessions are refused inside while `SYNC_GUESTS` is off | RLS applies to every row it touches |
| `reset_walk_history(p_install)` | definer, `search_path ''` | `authenticated` | It deletes across tables, queues files, and writes the marker clients can't. It also erases the person's analytics (`forget_my_analytics(p_install)`, decision 12) once that migration is applied; `p_install` is the asking browser, which keeps the rest of that day's analytics (re-review F29) |
| `confirm_file_deletions()` | definer, `search_path ''` | `authenticated` | Clears the caller's queue entries whose files are gone; it reads `storage.objects` |
| `begin_guest_claim`, `redeem_guest_claim` | definer, `search_path ''` | `authenticated` | They move rows between two users and never take a user id (§7.2) |
| `private.profile_items_stamp`, `private.activity_photo_path` | trigger functions, `search_path ''` | revoked from everyone | Callable only as triggers |

**What the migration contains, in order:**
1. **The table and its versions:**
   - one sequence, `private.profile_item_version`
   - `public.profile_items`, with RLS on own rows. Select, insert and update are granted for the invoker function only; there is no delete grant
   - the pull index `(user_id, version)`
   - the stamp trigger. It draws the version under a per-account advisory lock, sets `updated_at` from the server clock, and refuses any client write that didn't come through the functions
2. **`put_profile_items`.**
   - **Per call:**
     - It refuses an anonymous session while `SYNC_GUESTS` is off (`is_anonymous` in the JWT, error 42501; review F2). Turning guest sync on means replacing that line, after reviewing the limits below for free sessions.
     - It refuses a batch over 100 items or 600 KB, whole (22023).
     - It refuses the whole batch with `reset` if `seen_reset` is behind the account's marker.
   - **Per item, inside its own exception block,** so one malformed field is that item's `invalid` and the rest land (review F10). It:
     - converts `key`, `value`, `deleted` and `base`
     - applies the kind rules (CHECKs on the table): a walk's status is `in_progress`, `completed`, `ended_early` or `logged`; a memory's `walk` is a `walk:` key; a deleted row has no content; 128 KB per value
     - refuses a memory under a deleted walk (`parent_deleted`)
   - **Per account** (review F2: 5,000 items of 128 KB would be 640 MB, past the Free plan's 500 MB):
     - a create when the account already holds 5,000 live items is `invalid`; deleted items don't count, but bringing one back does (re-review F37)
     - a create when the account holds 20,000 rows in all, deleted ones included, is `invalid` with "Deleting your walk history clears them", so create-and-delete can't grow the table without end. *shortcut: only a full reset clears deleted rows; fine while accounts hold hundreds, revisit with pruning of deleted rows every device has seen.*
     - so is any write that would take the account's values past 10 MB
     - each message says what the person can do ("Delete some to save more")
     - *shortcut: an edit counts its whole new value against the 10 MB, not the difference; fine at pilot sizes.*
3. **The delete:** `reset_walk_history(p_install)`, `public.file_deletions`, the "Read queued files" and "Delete queued files" Storage policies, and `confirm_file_deletions()` (§8).
4. **The guest claim:** `private.guest_claims`, `begin_guest_claim` and `redeem_guest_claim` (§7.2). The redeem moves the analytics events of the chosen walks only, or all of the guest's when every walk is chosen (`p_walks` null; review F6).
5. **Photos:**
   - **The path trigger** (`private.activity_photo_path` on `activity_photos`; review F1). For a client (`anon` or `authenticated`), the first two folders of `storage_path` must be the caller's id and the row's `activity_id`.
     - Without it, a guest could insert a row naming another person's file, then read, delete or queue it through the claimed-photo policies. The attack is kept as a test.
     - It matches the app's uploads: `lib/log-excursion.mjs` builds `<uid>/<activity id>/<uuid>-<name>`.
   - **The "Read claimed activity photos" and "Delete claimed activity photos" policies.** Photos of claimed walks stay in the guest's folder, so reading and deleting them follow the ownership of their `activity_photos` row.

**No longer in it:** the `profile_state` guard trigger. Under O1 the legacy table becomes read-only at the deploy instead (§6.3).

**Notes on choices in the SQL:**
- **No side door.** A client could otherwise `upsert` straight into `profile_items` through PostgREST, which would be a blind last-writer-wins write: exactly the bug class this removes.
  - The stamp trigger refuses any write that carries a client JWT and didn't come through one of the three functions. The functions mark the transaction with `set_config('routable.write_path', 'rpc', true)`, which clients can't call.
  - There is no DELETE grant.
  - Migrations and the SQL editor carry no JWT, so admin work is unaffected [PGlite].
- **Version order without gaps in what a reader can see.**
  - A per-account advisory lock (`7301`, `hashtext(user_id)`) is taken before `nextval` and held until commit, so one account's versions commit in increasing order. A pull with `version > cursor` therefore can't skip a row that commits late.
  - A `hashtext` collision only makes two accounts take turns.
  - `authenticated` already has EXECUTE on `pg_advisory_xact_lock` [prod-read].
  - Contention itself can't be tested in PGlite (one connection); see §13.
- **The global sequence** leaks a rough count of all writes to a client that watches its own version numbers. That is acceptable for this product. A per-account counter would cost a row lock per write.
- **Reset scope is the designer's 4A.** It deletes every walk record, memory, favourite, ranking, saved walk, planned day, list, event and taste, plus the walk log, logged walks (stops and photo rows cascade) and walks shared with friends. It keeps settings (the avatar path), the account, name, friends and memberships, as today's reset keeps `avatarPath`. Deleting shares and logged walks is the founder's question 5 in the designer's spec; if the answer is no, remove those two statements.
- **Photo files are queued, not deleted, in SQL.** `storage.protect_objects_delete` blocks direct deletes [prod-read].
  - The reset inserts every path into `public.file_deletions` in the same transaction.
  - The deleting device then removes them through the Storage API (§8.1).
  - A DELETE must also pass a SELECT policy, and a claimed walk's photo loses its read policy when its row goes. So there is a matching "Read queued files" policy [PGlite: the first version without it removed 2 of 3 files].
- **Photos of claimed walks stay in the guest's Storage folder.** Storage paths can't be moved from SQL, and direct deletes are blocked by `storage.protect_objects_delete` [prod-read]. So reading and deleting a photo also follow ownership of its `activity_photos` row. Uploads stay limited to the person's own folder.

---

## 4. Writing, pulling and every conflict case

### 4.1 Write

Each call is `rpc('put_profile_items', { items, seen_reset })`. Each item is `{ key, value, deleted, base }`:
- `base: null` means "create".
- `base: n` means "I last saw version n".

The function returns one row per item: `(item_key, outcome, item_version, item_deleted, item_value, server_now)`. `server_now` is the server's clock for the call (§5.2).

| Outcome | Meaning | The device then |
|---|---|---|
| `applied` | Landed. `item_version` is the new version | Marks it clean with base = `item_version`. If it was changed again while the request was in flight (its revision moved), it stays dirty, rebased on `item_version` |
| `conflict` | The base was stale, or a create found the key taken. The server's current row comes back | Merges once (§4.3) with base = the stored base value, local = the device's value, server = the returned row; sends again if the result differs from the server's |
| `missing` | An update whose row no longer exists (after a reset, or a claim moved it) | Resends as a create (base null) |
| `parent_deleted` | A memory whose walk is deleted | Deletes the memory locally (delete wins), with its bytes |
| `invalid` | The item broke a check (message in `item_value`), including a `visited` or `skipped` that isn't a list (pass 5, P5-5) | Marks the item `rejected`, keeps it on the device, stops resending it, shows `rejected` with "Download it" (§5.5). The rest of the batch is unaffected |
| `reset` (one row, `reset:all`) | This device hasn't seen the latest history reset. Nothing in the batch landed | Pulls, applies the reset (§8.2), then pushes again |

### 4.2 Pull

```js
const { data, error } = await client.from("profile_items")
  .select("key,value,deleted,version,updated_at")   // updated_at: the reset marker's server time (§8.2)
  .eq("user_id", uid)              // RLS already restricts; this lets the (user_id, version) index serve it
  .gt("version", cursor)
  .order("version", { ascending: true })
  .limit(500);                     // loop until fewer than 500 rows come back
```

**Applying each pulled row, in version order:**
- `reset:all` with a version above `seenReset`: apply the reset (§8.2).
- Any other row at or below `seenReset` is skipped: the reset already removed it, and this is a late answer. Settings are the exception, as they survive a reset (pass 5, P5-8).
- The local record is clean or absent: replace it with the server row.
- The local record is dirty and the row is newer than its base: merge (§4.3), and rebase on the row.
- After the batch: `cursor` = the last version.

The cursor moves only on pull, never on push. A push result tells the device its own versions, not whether other writes landed in between.

### 4.3 Merging (once, on the device)

This is the prototype that was validated over every interleaving [PGlite, `test-interleave`]:

```js
const RECORD_KINDS = new Set(["walk", "memory", "custom", "list", "event"]);
const SET_FIELDS = new Set(["visited", "skipped"]);
export function merge3(kind, base, local, server) {
  if (server.deleted && RECORD_KINDS.has(kind) && !local.restore) return { deleted: true, value: null }; // delete wins
  if (local.deleted) return { deleted: true, value: null };
  if (server.deleted) return { deleted: false, value: local.value }; // a flag turned on again: arrival order wins
  const value = { ...server.value };
  for (const field of new Set([...Object.keys(local.value ?? {}), ...Object.keys(server.value ?? {})])) {
    const b = base?.[field], l = local.value?.[field], s = server.value?.[field];
    value[field] = SET_FIELDS.has(field) ? setMerge(b ?? [], l ?? [], s ?? [])
      : same(l, b) ? s : l;            // a field this device didn't change takes the server's value
  }
  return { deleted: false, value };
}
// setMerge: (server ∪ added locally) − removed locally, where added/removed are local vs base
```

**Two rules beyond the code:**
- **Legacy imports never merge.** An imported item that meets a conflict always takes the server row, because an import means "create if missing", not "this is what I want" [PGlite: re-import never resurrects a user's deletion].
- **Claimed creates resolve by kind, never by `merge3` with no base** (review F11). With no base, `merge3` keeps every local field, so the guest's plan and ranking would replace the account's. The rules are in §7.2, step 3.
- **`restore`** is an explicit "undo delete" on a record (for example the Undo toast after marking a lobby walk as walked). It sends the record with `restore: true` and base = the deleted row's version. Without it, delete wins.

### 4.4 Every case

| Case | What happens | Evidence |
|---|---|---|
| **Simultaneous saves, different items** (T1) | Different keys never meet. Both land | [PGlite] 90/90 interleavings, three devices |
| **Simultaneous saves, same item** (T1, D6) | The first lands. The second gets `conflict` with the first's value, merges and resends. Nothing is lost before either device syncs again (I1) | [PGlite] "first lands, second gets a conflict…"; plan day + company 90/90 |
| **Stale device** (T2) | Its write's base is old, so it gets `conflict` and the server row, then merges. Coming to the foreground pulls first, so the view updates before any write | [PGlite] "stale device (base v1) can't overwrite" |
| **Delete vs edit** (T4) | For records, delete wins in every order. An edit to a deleted walk merges to deleted; a memory under a deleted walk is refused | [PGlite] 90/90; `parent_deleted` |
| **Re-add after delete** (T4b, D2, L3) | Deletion is a state with a version. Hearting again is a newer write with base = the deleted row's version, so it lands | [PGlite] "heart again after a synced un-heart lands" |
| **Remove your own event** (T4c, D3) | A row delete like any other; there is no union to bring it back | covered by the same path |
| **Many deletions** (T4d, D10, L5) | No cap: every deletion is its own row | by construction |
| **A list edited on two phones** (T3, D7, L4) | Each member is its own row; both adds survive | [PGlite] "two phones adding different walks to one list both survive" |
| **Same walk on two tabs or devices** (T3b) | Two sessions are two keys. The same session replayed is one row | [PGlite] visited union 90/90 |
| **Offline replay** (T5, T5b, D8) | Dirty records wait. The `online` and `visibilitychange` events, focus and the backoff timer start a cycle; there is no first-pull gate | e2e (§10) |
| **Retry after a lost acknowledgement** (T10) | A create replayed finds its own row: `conflict` with an equal value, so the device marks it clean. An update replayed is either `applied` again (same value, new version) or `conflict`; both converge | [PGlite] "a retried create (ack lost) is a conflict carrying the server row" |
| **Reset race** (T5c, D5, L2) | Writes with `seen_reset` below the marker are refused whole. After the deploy, old cached clients can't write the backup at all (O1, §6.3) | [PGlite] "D5/L2…"; the deploy-time revoke test |
| **Clock skew** (T5d, D9, L6) | No device time decides a conflict. The one place a time is compared (§8.2, for items the server never saw) uses the device clock corrected by the last known server offset, so a phone 2 h slow still keeps a walk it started after the reset | unit (§10) |
| **Two tabs** (T11, D1) | §1.2 and §5.3 | e2e (§10) |
| **Invalid or oversize item** (T12, D13, L11) | Refused alone with a reason; the rest of the batch lands; the item stays on the device and the person is told. One malformed field makes only that item invalid (review F10). Limits, all enforced by the database: 128 KB per item; 100 items and 600 KB per batch (the device sends at most 512 KB); 5,000 items and 10 MB per account | [PGlite] "invalid items are refused one by one"; `attacks-profile-items` F2 and F10 |
| **Device storage full** | The local write fails: state `full`, which is loud (§5.5). Nothing is claimed as saved | unit (§10) |

---

## 5. The device: store, outbox, sync loop, tabs and state

### 5.1 Local layout (localStorage)

| Key | Holds |
|---|---|
| `rt2:<owner>:i:<item key>` | `{ v, d, b, bv, dirty, seq, rev, src, bad }`: value, deleted, base version, base value (only while dirty), dirty, first-dirty order, revision, `legacy` if imported, failure message |
| `rt2:<owner>:meta` | `{ cursor, seenReset, seq, legacyImported, claim }` |
| `rt2:<owner>:photos`, `rt2:<owner>:finds` | today's `routable.walkPhotos.v1` and `routable.finds.v1`, unchanged in shape, now per owner |
| `rt2:<owner>:recent`, `rt2:<owner>:company`, `routable.walkSession.v1.<owner>` | today's recent searches, company and walk session, per owner |
| `rt2:install` | the install id (random UUID): device ownership of walks and memories, and analytics |

**What `owner` is:**
- the account's user id when signed in
- `guest` otherwise

So people on one browser never see each other's data (D4, T8b), and sign-out clears the account's namespace (decided, §7.3).

**Size:**
- The item store is small: the only production profile (27 KB as one row) explodes to 30 items [prod-read + PGlite].
- Photos remain the main consumer of the ~5 MB localStorage budget. Moving their bytes to IndexedDB is a follow-up (§13).

### 5.2 The sync cycle (`lib/sync.mjs`)

```
syncOnce(owner):
  if owner is guest and not SYNC_GUESTS: flush the walk_events and analytics queues; state = "device"; return
  lock = navigator.locks?.request("rt2:sync:" + owner, { ifAvailable: true })   // another tab syncing: wait for it once, then run (F20)
  pull until < 500 rows (§4.2)
  for round in 1..3:
    batch = dirty, not rejected, ordered by seq; at most 100 items and 512 KB
    if empty: break
    results = rpc put_profile_items(batch, seenReset)
    if a result is "reset": pull, apply the reset, continue
    apply each result (§4.1), re-reading each record and comparing rev before writing it
  then flush the walk_events queue, the analytics queue, and the file-deletion queue (§8.1)
  if anything is still dirty (a big push, or walks a pending claim just brought): the next cycle in 1.5 s (pass 6, P6-3)
  state per §5.5
```

**Triggers:**
- app start
- `online`
- `visibilitychange` to visible
- `focus`
- 1.5 s after the last local change
- immediately after a walk finishes, so the finish card reaches `synced` quickly

**On a network or server error:** retry at 1, 4 and 10 s (the designer's three attempts), then every 30 s and then 60 s, with ±20% jitter. Reset on success. `online` and `visibilitychange` skip the wait.

**Stop (pass 7, P7-2):** `stop()` comes before any change of session (sign-out, another account). It ends a running cycle, the first one included: no further push round, queue, retry or timer, and an answer still on its way writes nothing here. A request sent after the change would carry the next person's session, so wait for `stop()` (it resolves once the cycle is over) inside sign-out's 5 s cap, then change the session. What wasn't sent stays dirty. `start()` runs it again.

**On an expired session (401):** state `signed_out` ("Sign in again"). Records stay dirty.

**Right after a guest becomes an account** (§7.1), the device calls `refreshSession()` before its first cycle. Until the token refreshes it still carries `is_anonymous: true`, and `put_profile_items` refuses guests (§3). Supabase's docs say the same ("Refresh the session after linking").

**Server time:** a wrapper around the Supabase client's `fetch` (`createClient(…, { global: { fetch } })`) reads each response's `Date` header and keeps `serverOffset = server − device` in `meta`. A browser may never see that header: the gateway's CORS reply lists no `Access-Control-Expose-Headers` (the lead's check, 19 Dec). So each successful `put_profile_items` also teaches the offset from its `server_now`, taken as the moment halfway between sending and the answer; the `Date` header wins when the browser can read it. With no offset learned yet, the offset is 0: the device clock as it is. Every local record also stores `t`, the device time of its first write plus the offset at that moment (0 for a legacy import, §8.2). Only the reset rule for items the server never saw reads it (§8.2); nothing else compares times.

**When `navigator.locks` is missing** (Safari before 15.4), the cycle runs without the lock. *shortcut: two tabs may then sync at once, which is wasteful but safe, because the server's compare-and-set and the revision check decide.*

### 5.3 Writing from the app without rewriting it

About 23 call sites use `updateProfile(old => ({ … }))` [code: `app/page.jsx` 714…2122]. They keep working:
- `updateProfile` builds the next legacy-shaped view, explodes both views with the same mapping as the import (`explodeLegacy`), and writes only the items that changed.
- An id that disappears from an array becomes a delete of that item.
- `removed` and `withTombstone` are ignored, then removed in a cleanup pass.

The tab keeps the revision of every record its view was built from. A write whose record has moved on (another tab wrote it) runs `merge3` first. A `storage` event for `rt2:<owner>:i:*` rebuilds the view.

**Guard rail:** a property test checks that `explodeLegacy(buildView(items))` equals `items`, and that diffing random view edits and applying them reproduces the new view (§10). This is the main defence against a field that silently doesn't sync.

### 5.4 Ordering, coalescing and fairness

- **One entry per key.** The latest value wins locally; arrivals during a walk coalesce.
- **Entries go out in first-dirty order.** An item that keeps changing doesn't starve older ones, and a walk record reaches the server before memories made after it.
- **A `rejected` (`invalid`) entry is set aside.** It never blocks the queue.

### 5.5 What the person is told (D8)

The finish card's `savedWhere` and the Profile footer read one state:

| State | When | Bounded? |
|---|---|---|
| `device` | guest without sync (the designer's three guest lines: Safari, other browser, home-screen app) | — |
| `saving` | a request in flight, at most 3 s after the finish | yes: after 3 s it becomes `slow` or one of the states below |
| `slow` | still saving 3 s after the finish, online, fewer than 3 failed attempts: "Saved on this phone. Still saving to your account…", no buttons (the fix branch's finish card, N9) | until it lands, or 3 attempts fail; a slow network never reads as a failure (the lead's call, 19 Dec, Op 29) |
| `synced` | the server confirmed | — |
| `offline` | `navigator.onLine` is false, or the fetch failed at the network (supabase-js answers that with status 0). Any other error, a bug included, is a failed attempt toward `failed`, never `offline` (P5-5); and a set field that isn't a list merges as an empty one | retries on `online` |
| `failed` | online, but 3 attempts (1, 4, 10 s) failed, never on time alone: "Couldn't reach your account yet." with "Try again", which runs a cycle | background retries continue |
| `rejected` | the server refused the item permanently (`invalid`) | terminal; "Download it" |
| `signed_out` | 401, the session expired ("Sign in again") | until the person signs in |
| `full` | localStorage refused the write: this change may not be kept (not in the designer's table; needs words) | — |

supabase-js retries a pull (a GET) that got no answer, 503 or 520 up to 3 times, after 1, 2 and 4 s (postgrest-js 2.119), so such a cycle takes about 7 s to fail, and `failed` comes later than the 1, 4 and 10 s backoff suggests. The words never promise a time (pass 5, P5-12).

**Per walk:** the finish card shows the state of that walk's record (dirty or clean), not the whole store. A signed-in walk still dirty 2 s after finishing gets the designer's "On this phone only" tag, and the Profile footer counts such walks. The words are the designer's. Today's `SAVED` map in `app/walk-moments.jsx` gains `slow`, `offline`, `rejected`, `signed_out` and `full`.

---

## 6. Migration and backfill from `profile_state`

### 6.1 The mapping (`explodeLegacy`, validated [PGlite])

- **`completions`**, newest last → `walk:<id>`, `{ ...completion, status: "logged" if its walkId starts with "logged:" or its category is "Logged excursion", else "completed", measured: false }`.
- **`customWalks`** → `custom:<id>`.
- **`favorites`**, reversed → `fav:<id>`.
- **`ranking`** → `ranking:all`.
- **`plans`** → `plan:<walkId>`.
- **`lists`** → `list:<id>`, plus `member:<id>|<walkId>` for each walk on the list.
- **`taste.off`** → `taste:<category>`.
- **`taste.notFor`** → `notfor:<id>`.
- **`myEvents`** → `event:<id>`.
- **Unknown top-level keys** → `setting:<key>` (production has `avatarPath`, which must survive).
- **`removed`** → deleted rows of the right kind, unless the item is live:
  - a bare UUID becomes both a walk and an event
  - `custom…` ids become `custom:`
  - `list:` ids become `list:`
  - `notfor:` ids become `notfor:`

### 6.2 Where the import runs

**On the device, in the new build, through the same write path.** There is no server-side backfill. With one production row, the person's own device is the safest migrator: it has the local copy too, and every write goes through the same checks.

**The import** (O1: once for the server row; the local key whenever it exists):
1. Explode the local `routable-profile`, if it exists and its `owner` matches.
2. For accounts on first open (no `legacyImported` in `rt2:<owner>:meta`), also explode `profile_state.data`. It stays readable; nobody can write it after the deploy.
3. Union the two, and write the items with `src: legacy`, `base: null`.
4. Sync. An import that meets a conflict takes the server row (§4.3).
5. Once the sync confirms the items:
   - record `legacyImported: true`
   - **delete the local `routable-profile` key** (review F15, D5). The account's old history must not stay on a shared device; the server row stays as the backup.

**If the local key comes back,** an old tab on this device wrote it after the import. The next open imports it again by the same steps, so a walk finished in an old tab isn't lost. Its creates meet the server's rows and take them, so nothing is resurrected.

**Production shape [prod-read]:**
- 1 row, 27,116 bytes
- 12 completions (all with UUID ids), 11 custom walks, 2 favourites, 3 ranking ids, 3 `removed` entries (all `notfor:`)
- 0 lists, plans or events
- `avatarPath`

The production-shaped fixture explodes to 30 items: walk 12, custom 11, fav 2, ranking 1, setting 1, notfor 3 [PGlite].

### 6.3 Old cached clients (O1, decided 19 Dec: no dual-read window)

There is no service worker [code], so "old clients" are open tabs and home-screen apps still holding the old bundle in memory.

- **At the deploy,** legacy writes are revoked in the same step as the client deploy (§11, step 6): `revoke insert, update on public.profile_state from authenticated;`.
  - SELECT stays, so the new build can import the row once.
  - The reset, a definer function, can still delete it.
- **An old tab after the revoke:**
  - Its `pushProfile` upsert fails with "permission denied".
  - The app's existing handling shows its failed-sync state and retries on `online` [code: `app/page.jsx`, `lib/profile-sync.mjs`].
  - Today's build has no "Reload Routable" message. The review quoted one, but it was the removed guard trigger's text.
  - Its local copy stays on that device, and the next open of the new build imports it (§6.2).
- **New clients never write `profile_state`.** There is no re-import of the server row, no guard trigger, and no `legacyImportedAt` or `legacyRemoved`.
- **Tested [PGlite]** (`profile-items.test.mjs`, account L): after the revoke, the old tab's write is refused, the row stays readable for the import, and a reset still deletes it.

### 6.4 Zero-loss checks (read-only SQL, run on production after the person has opened the new build)

Per-kind counts. Every legacy array length must be ≤ the matching item count:

```sql
select s.user_id,
  jsonb_array_length(coalesce(s.data -> 'completions', '[]')) legacy_walks,
  (select count(*) from public.profile_items i where i.user_id = s.user_id and i.kind = 'walk') walk_items,
  jsonb_array_length(coalesce(s.data -> 'customWalks', '[]')) legacy_custom,
  (select count(*) from public.profile_items i where i.user_id = s.user_id and i.kind = 'custom' and not i.deleted) custom_items,
  jsonb_array_length(coalesce(s.data -> 'favorites', '[]')) legacy_favs,
  (select count(*) from public.profile_items i where i.user_id = s.user_id and i.kind = 'fav' and not i.deleted) fav_items,
  jsonb_array_length(coalesce(s.data -> 'removed', '[]')) legacy_removed,
  (select count(*) from public.profile_items i where i.user_id = s.user_id and i.deleted) deleted_items
from public.profile_state s;
```

Id containment. Must return **0 rows**; anything returned is a legacy id with no item, live or deleted:

```sql
with s as (select user_id, data from public.profile_state),
legacy as (
  select user_id, 'walk:' || (c ->> 'id') k from s, jsonb_array_elements(coalesce(data -> 'completions', '[]')) c
  union all select user_id, 'custom:' || (w ->> 'id') from s, jsonb_array_elements(coalesce(data -> 'customWalks', '[]')) w
  union all select user_id, 'fav:' || (f #>> '{}') from s, jsonb_array_elements(coalesce(data -> 'favorites', '[]')) f
  union all select user_id, 'plan:' || (p ->> 'walkId') from s, jsonb_array_elements(coalesce(data -> 'plans', '[]')) p
  union all select user_id, 'list:' || (l ->> 'id') from s, jsonb_array_elements(coalesce(data -> 'lists', '[]')) l
  union all select user_id, 'member:' || (l ->> 'id') || '|' || (m #>> '{}') from s, jsonb_array_elements(coalesce(data -> 'lists', '[]')) l, jsonb_array_elements(coalesce(l -> 'walkIds', '[]')) m
  union all select user_id, 'taste:' || (t #>> '{}') from s, jsonb_array_elements(coalesce(data #> '{taste,off}', '[]')) t
  union all select user_id, 'notfor:' || (t #>> '{}') from s, jsonb_array_elements(coalesce(data #> '{taste,notFor}', '[]')) t
  union all select user_id, 'event:' || (e ->> 'id') from s, jsonb_array_elements(coalesce(data -> 'myEvents', '[]')) e
  union all select user_id, 'ranking:all' from s where jsonb_array_length(coalesce(data -> 'ranking', '[]')) > 0
  union all select user_id, 'setting:' || k from s, jsonb_object_keys(data) k
    where k not in ('completions','customWalks','favorites','ranking','plans','lists','taste','myEvents','removed','resetAt','name','owner')
)
select l.user_id, l.k from legacy l
where not exists (select 1 from public.profile_items i where i.user_id = l.user_id and i.key = l.k)
  and not exists (select 1 from public.profile_items r where r.user_id = l.user_id and r.key = 'reset:all');
```

**[PGlite] results:**
- On the production-shaped fixture, counts match 12/11/2/3 and containment returns `[]`.
- The negative control (one item removed) is reported.

### 6.5 Steps and rollback (O1)

| Step | Gate to enter | What changes | Rollback |
|---|---|---|---|
| 0. Schema | user approval | m1 applied when the sync client is ready (the lead's call, 19 Dec; §11 step 4): new tables and functions, one trigger on an existing table (`activity_photos`, F1) and Storage policies. m2 (analytics) may already be live | Before any client uses it: the drop list in §11, step 4. Nothing is lost, because nothing has written |
| 1. Deploy and revoke | step 0 verified, and the sync client passes its gates | The new client ships. In the same step: `revoke insert, update on public.profile_state from authenticated;`. New clients import once; old tabs can't write the backup | Redeploy the previous build **and** `grant insert, update on public.profile_state to authenticated;`. The old build reads `profile_state`, which holds everything up to the deploy. Walks recorded since live in `profile_items` and come back on roll-forward. Nothing is deleted |
| 2. Drop the backup | 90 days after step 1 | Export `profile_state` to a file the founder keeps, then `drop table public.profile_state;` and remove the import code | From the export only. Destructive: needs its own approval |

**Two rollback notes:**
- *shortcut: after a rollback grant, a person who reset in the new build and still has an un-reloaded old device could write old history back into the backup; there is no guard any more. That needs a rollback and such a device at once, and a rollback is an incident anyway.*
- **Dropping `profile_items` after step 1 destroys data.** It needs an export first and its own approval.

---

## 7. Guest → account

### 7.1 A new account: keep the user id, through "check your email" (`updateUser`; review F9, D1)

This applies when a guest with an anonymous session creates an account. It follows Supabase's convert flow ("Convert an anonymous user", fetched 19 Dec). With "Confirm email" on, the user stays anonymous until they confirm, and a password can be set only after that.

1. **Ask.** The guest enters an email, and `updateUser({ email })` sends Supabase's "Change email address" message.
   - The screen says to check their email, and that they can keep using Routable meanwhile: their walks stay on this device, and nothing is lost if they never confirm.
   - The device keeps `rt2:guest:pending = { email, sentOn }`. No password is ever stored.
2. **Meanwhile.** The guest stays a guest in every respect: walks on the device, `SYNC_GUESTS` off.
   - Profile shows that the account is waiting for the email to be confirmed, with "Resend" and "Use a different email". The words are the designer's.
   - "Resend" calls `updateUser({ email })` again. Supabase rate-limits it, so the button waits 60 s between sends.
3. **Confirm,** in one of two ways:
   - **The link.** Opened in this browser, the app loads with the session in the URL (the client uses the implicit flow) and asks for a password: `updateUser({ password })`.
     - Opened in another browser (a mail app's), that browser signs in as the same user and asks for the password there.
     - This browser finds out at its next `refreshSession()` (on focus and on visibility). It sees `is_anonymous: false`, says the account is ready, and asks for a password if none was set.
   - **The 6-digit code** from the same email, typed into this browser: `verifyOtp({ email, token, type: 'email_change' })`.
     - It needs `{{ .Token }}` in the template (§11, step 9).
     - It is the dependable path when a mail app opens links in its own browser.
4. **Then:**
   - `refreshSession()` before the first sync. Until the token refreshes it still carries `is_anonymous: true`, and `put_profile_items` refuses guests (§3).
   - The guest's local items move into the account's namespace as creates (a new account keeps everything: decided), and sync.

**Why this path:** the user id never changes, so every server row stays theirs: `walk_events`, `activities` with stops and photo rows, Storage paths under `<uid>/…`, and analytics. This fixes D12 and L8 for new accounts with no data movement at all.

**Delivery (D1, decided 19 Dec): custom SMTP through a dedicated Gmail sender,** set up by the founder.
- The founder pastes the app password into Supabase's SMTP field. The team never handles it.
- Supabase's built-in sender reaches only the organisation's team addresses, so without custom SMTP an outside tester never gets the email (review F9).

**Manual linking: unsettled until tested** (re-review F38; PROGRESS says the same). Supabase's docs make it a prerequisite only for `linkIdentity` (OAuth, such as Google): "Linking an email or phone identity doesn't need it." That is the docs' claim, not a result: nobody has yet turned a real guest into an account through `updateUser()` with manual linking off. §11 step 9 tests it with the sender address before the sync client ships; if the call is refused, manual linking goes on as part of that step (an Auth setting, the user's approval).

**`signUp()` stays only for a visitor with no anonymous session** (who has no server rows). Their local guest items move into the new account automatically.

**Errors:**
- **`email_exists` (422):** "you already have an account". It routes to the sign-in path (§7.2) with the email filled in.
- **An expired or reused link:** the screen offers "Resend".
- **The email never arrives:** "Use a different email". The guest loses nothing.

### 7.2 An existing account: see what would move, then choose (decided: 3B)

This applies when a guest signs in to an account that already has walks.

**Keeping the guest's identity on this browser.** Before signing in to the account, the device copies the guest's Supabase session (its refresh token) into `rt2:guest:session`. Sign-out discards it, together with the guest's walks, after the sign-out check has listed them first (D5, decided 19 Dec: "the next person sees nothing"). So:
- while the account stays signed in, the browser's guest stays one guest, with one anonymous user
- a guest whose walks were left (Leave) can still bring them at a later sign-in on this browser, until a sign-out
- the claim can begin *after* sign-in, once the person has chosen

The flow:
1. Sign in as the account (`signInWithPassword`, or the existing flow).
2. If the guest namespace holds walks, show the claim step. Its preview is read from the device: the 2 newest walks plus "and {k} more", and counts of favourites, plans and photos.
3. **Add:**
   1. With a second Supabase client on the saved guest session (`persistSession: false`), call `begin_guest_claim(token)`. The token is 32 random bytes as hex. The server stores only `sha256(token)`, bound to the caller, who must be anonymous. The claim expires in 24 h, and a new claim replaces the old one.
   2. As the account, call `redeem_guest_claim(token, walks, saved)`:
      - `walks`: the chosen walk session ids, or null for all
      - `saved`: bring favourites, plans, lists and saved outings

      In one transaction, for the chosen walks only, it moves:
      - their `walk_events`
      - their logged walks (`activities` by id; stops and photo rows follow by foreign key)
      - their walk records and memories

      If `saved`, it also moves the other items and the saved outings; a planned name that clashes gets ` (guest xxxx)` instead of failing.

      It moves the analytics events of the chosen walks, or all of the guest's when every walk is chosen. The events of walks left with the guest stay the guest's, so erasing the guest's data later erases them too (review F6). What wasn't chosen stays with the guest.
   3. Move the chosen local items from `rt2:guest` into the account's namespace as **claimed creates** (`src: claim`). A claimed create that meets a conflict is resolved by kind, never by `merge3` with no base, which would keep the guest's fields (review F11; decided 19 Dec):
      - **`plan`, `ranking`, `setting`:** take the account's row, as an import does (§4.3). The account's family plan for 24 Dec stays; the guest's solo plan doesn't replace it.
      - **Flags** (`fav`, `member`, `taste`, `notfor`): union. The flag is on if either side has it on.
      - **`list`:** a guest list whose name matches an account list (trimmed, case-insensitive) merges into it, as the designer specified: its `member:` items are re-keyed to the account's list id, and the guest's list item isn't written. Otherwise the list is created. A claim made before this browser pulled the account's lists is caught at the pull: the account's list row takes in the claimed list of its name, which was never sent (pass 5, P5-7; each cycle pulls every page before it pushes). *Known limit:* if another device creates a list of that name between this browser's pull and its push, both lists land and the person sees two of one name; rare, and nothing is lost.
      - **Walk records, memories, custom walks and events** have UUID keys, so they don't clash.

      This step runs only once the redeem has landed (pass 5, P5-3), so a claim never lands half: until then the walks stay in the guest namespace, and the redeem waits in the outbox. It retries on no answer, 401, 408, 429 and 5xx, the walk log's rule (one `retryable()` for both, P5-11). Refused for good (expired, not a guest's): nothing moves here either, `meta.claimNotice` holds a line for the person (placeholder until the designer's), and the claim step comes back, as the guest still has walks and no claim is pending.

      Then push.
4. **Leave:** nothing moves now. The walks stay with this browser's guest, hidden while signed in. The step comes back at the next sign-in on this browser, and sign-out lists them first among what would be lost (D5).
5. **Retries and double taps:** the redeem is an outbox entry. Redeeming a token again is a no-op that returns `{"already": true}`, even after the 24 h expiry, so a retry whose first answer was lost still hears it landed (pass 6, P6-1); another account is refused. The local move writes creates, so repeating it changes nothing. Two taps on Add make two codes, and the second replaces the first on the server: the first's refusal clears only its own claim and shows nothing while the second is pending, and a redeem that lands clears the notice (pass 6, P6-2).
6. **A delete cancels an Add still waiting** (pass 7, P7-1): the claim keeps the moment Add was tapped (`at`, the device clock, corrected by the offset when compared). A reset heard later with T after it, or a delete on this phone, drops the claim, even with the redeem's answer on its way. The walks stay the guest's, and the claim step offers them again. An Add tapped after the delete still lands, even if this phone hears of that delete only later (P6-5's rule: a guest's walk counts from the Add). *Known limit:* if another device's delete lands in the seconds between this phone's pull and the redeem at the end of the same cycle, the redeem still lands and the walks come back. Closing that needs `redeem_guest_claim` itself to refuse a code begun before the account's last reset.

**[PGlite] results:**
- Moving everything moved `{"items":1,"activities":2,"walk_events":1}`.
- A chosen subset moved only that walk, its log, its logged walk and its memory. The other walk, the favourite and the saved outing stayed with the guest, and a second tap was a no-op.
- Before the claim the account couldn't read the guest's photo; after it, it could. Another guest still couldn't.
- Wrong, expired, guest-redeemed and stolen codes all failed.

**Why a definer function is acceptable here.** Supabase's anonymous-auth guide warns against definer functions that act on an anonymous user's id passed in by the client, because that would let anyone claim anyone's rows. These functions never accept a user id:
- `begin` binds the caller, and the caller must be anonymous.
- `redeem` binds the caller, which must be permanent, and finds the guest only through the hash of a secret that the guest's own session registered.

The secret is random hex, not a UUID: RFC 9562 §8 says UUIDs must not be used as security capabilities. It lives only in memory and the outbox, next to the guest's refresh token, which already grants more than the claim does.

*shortcut: if the guest's saved refresh token has expired (Supabase time-boxes sessions only if configured), `begin` fails and nothing moves; the walks stay with this browser's guest. Upgrade path: a support-side claim by the lead.*

### 7.3 The settled experience decisions, and what the code does

The founder adopted the designer's eight recommendations on 19 Dec. These are requirements, not options:

| Decided | What the code does |
|---|---|
| **A walk that ends early is kept, with a normal finish** | `ended_early` with what was actually walked: `visited` (stops reached), `minutes` (real time), `endStop` (the last stop reached), `endReason` (§2.2) |
| **A walk ended before the first stop, with nothing made, isn't kept in Your Boston; the End step says so first** | **Written, then discarded.** The record exists from Start, and for accounts it reaches the server then. End writes `ended_early`, `kept: false`. The owning device deletes the record (a row state with no content) when the 12 h resume window ends, so Resume works until then. A walk with a photo, find or note is always `kept: true` |
| **Sign-out clears this browser, only after checking nothing unsaved would be lost** (with D5, decided 19 Dec) | A cycle runs first (5 s cap). The check then lists, **first**, what a guest left on this browser: walks in `rt2:guest:*`, which go with the saved guest session. Then it lists what is still unsaved for the account: dirty walk records by title and stop, other dirty items by count, and memories whose bytes exist only on this device. The confirm step names them. **Clearing deletes:** `rt2:<uid>:*`, `rt2:guest:*`, `rt2:guest:session` (discarded, not restored), `rt2:guest:pending`, `rt2:tester`, the legacy `routable-profile` key, the analytics events that couldn't be sent (the cycle first flushes the queue under the session that is still valid, so the last walk's `walk_ended` isn't lost; what's left would otherwise go under the next session), and every owner's photos, finds, recent searches, company and walk session. **It keeps** `rt2:install` (a random id, not personal), `rt2:internal` (a team device), and analytics' `rt2:analytics`, `rt2:analytics:told` and `rt2:analytics:forget` (the switch, the line seen, and an erase still owed; companion §3). The supabase-js `SIGNED_OUT` event, plus `storage` events, clear other tabs within 2 s (AC-13). The next person starts as a new guest (D4, T8b) |
| **A guest signing in to an existing account sees what would move, and chooses** | §7.2: idempotent, and able to move a chosen subset. A new account upgrades in place (§7.1) |
| **"Delete my walk history" removes everything, immediately and for good** | §8. No restore window: rows go in one transaction, and files are removed right after |
| **A phone offline during a delete applies it on reconnect: walks started before it go, a walk in progress stays** | §8.2, with a marker on server time |
| **Saving status stays quiet unless a walk isn't safe; "Saving…" ≤3 s; bounded retries end in `rejected`** | §5.5 |
| **Safari guests are told about the 7-day rule** | No sync change. §7.4 says exactly what is browser-only and what is on the server |

### 7.4 What a guest has, and where it is (wave-1 H3)

`SYNC_GUESTS` stays off (decision 9), and the database enforces it: `put_profile_items` refuses anonymous sessions (§3; review F2). Anonymous users have the `authenticated` role, so the whole protocol would work for them, but:
- Supabase rate-limits anonymous sign-ins to 30 per hour per IP, which a kickoff on one Wi-Fi network can hit.
- Anonymous users are not cleaned up automatically [Supabase docs].

Turning it on is the only fix for Safari's 7-day deletion (L7). Decided 19 Dec: not in P0; Safari guests get the 7-day warning (decision 10).

| Guest data | Where | When it reaches the server |
|---|---|---|
| Walk records (all states), memories, favourites, rankings, custom walks, plans, lists, hidden picks, tastes, events, settings | **This browser only** (`rt2:guest:*`) | Never, unless `SYNC_GUESTS`; or on Add (§7.2), into the account |
| Photo and find bytes, the walk session, recent searches, company, the install id, the analytics queue | **This browser only** | Never (analytics events are sent, not the queue) |
| `walk_events` (started and finished, per walk session) | **Server, under the anonymous user** | At walk start, which signs the guest in anonymously (`excursionSession`, `app/page.jsx:772`) |
| Logged walks (`activities`, `activity_stops`, `activity_photos`) and their photo files in `activity-photos/<anon id>/` | **Server, under the anonymous user** | When the guest logs a past walk (`lib/log-excursion.mjs`) |
| Saved outings (planned `activities`) | **Server, under the anonymous user** | `lib/save-outing.mjs` |
| Group walk (lobby) membership | **Server, under the anonymous user** | Joining or creating a lobby (`lobbySession`, `app/page.jsx:1559`). Not moved by a claim: the account isn't in the lobby |
| Analytics events | **Server**: `user_id` null before a session, the anonymous id after | Each flush (companion spec) |

So Safari's 7-day rule takes everything in the first two rows. The server rows survive, but nothing on the device can reach them after a wipe: the guest's session lives in the same storage. That is the honest content of the designer's line.

---

## 8. "Delete my walk history" (decided: everything, now, for good)

### 8.1 On the device that deletes

**Signed in, or a guest with an anonymous session:**
1. `rpc('reset_walk_history', { p_install: install })`. In one transaction it:
   - deletes every item except settings
   - deletes the walk log
   - deletes logged walks with their stops and photo rows, including claimed ones
   - deletes the walks shared with friends
   - deletes the legacy row
   - queues every photo file path (activity photos wherever they sit, and share photos) in `public.file_deletions`
   - erases the person's analytics (`forget_my_analytics(p_install)`, decision 12). The database records the erasure, and keeps the rest of that day's events from this browser only (re-review F29)
   - writes the marker and returns its version R

   [PGlite] Afterwards the account holds only `reset:all` and `setting:avatarPath`. 3 files are queued: own, claimed (in the guest's folder) and a share photo. With the path trigger (§3, review F1), a person can only hold rows naming files in their own folders, so a reset can't queue anyone else's file; the review's attack is now a test.
2. **Locally:**
   - delete every item except settings
   - set `seenReset = R`
   - delete the owner's photo and find stores
   - clear the analytics queue (review F7), except the events of a walk kept in progress (decision 10). This one runs first, before the server call, so a batch already in flight lands before the erasure rather than after it (pass 4, P4-2; `forgetAnalytics` hook = `analytics.forgetQueued`, resumed once the server answers, even if it fails). Then the device records that walk's `walk_started` again, because the erasure removed the one already sent (companion §3). The database ignores events dated before the reset day, and that day's events from any other browser.
3. **Remove the files at once, on this device** (D6, decided 19 Dec):
   - `storage.from(bucket).remove(paths)` for the queued paths, then `rpc('confirm_file_deletions')`, which returns how many are still waiting.
   - The policies let the person remove exactly the files queued for them, even in a former guest's folder, and nobody else's [PGlite: removed 3, others 0, waiting 0].
   - `file_deletions` is the fallback: any of the person's devices retries at its next sync until it returns 0, and the lead's monthly check (§11, step 13) catches files no device came back for.
   - No Edge Function unless the pilot shows leftovers.

**Guest without a session:** delete the guest namespace, then run `analytics.forget()` (the `eraseAnalytics` hook), so their usage data goes too (review F7) and is asked for again if the server doesn't answer (companion §3).

**On failure of step 1:** nothing is deleted, locally or on the server. The existing message ("nothing was deleted") stays true.

*Unreachable at once:* after step 1 no row points at the files, and friends' read policy for share photos requires the share row. The files themselves are gone within seconds on the deleting device. If that device fails before step 3, they go at the next sync of any of the person's devices, or at the lead's monthly check (§11, step 13).

### 8.2 On a device that hears about it later (decided: before the delete goes, in progress stays)

When a pull returns `reset:all` with version R and server time T (`updated_at`) above `seenReset`:
- **Every item the server had before the reset goes** (base version below R), including legacy imports.
- **Every item the server never saw goes if it dates from before T:**
  - made on this device, walk records included: by its first write `t` (the lead's call, pass 6, P6-5). A guest's walk added to the account counts from the Add
  - a legacy import: an imported walk by its `startedAt`; anything else imported goes. An import's `t` is 0, and stays 0 when the person edits it before its first sync
  - a walk this device only pulled, waiting to be sent again as a create: by its `startedAt`
  - all on the device clock **corrected by the last known server offset** (§5.2)
- **Kept:**
  - this device's walk that was in progress at the time of the delete (decision 10, item 6; durability §9.4 step 7; the lead's call, pass 5, P5-4): still `in_progress`, whatever its time, or ended at or after T (`completedAt`, or `endedAt` when ended early, plus the offset, ≥ T), so a walk finished offline before this phone heard stays, with its memories and photos. Another phone's walk comes back when that phone hears (Op 29)
  - items first written here at or after T, sent as creates: a past walk logged after the delete stays, whatever date it carries, like a favourite made at the same moment (pass 6, P6-5)
  - settings
- **Memories and photo bytes follow their walk.**
- **The analytics queue:** events dated on or before T's Boston day are dropped (review F7). The database ignores them anyway. *Known limit (re-review F29):* a walk kept in progress here, on a device other than the one that reset, isn't counted if it ends on the reset's day; from the next day its events count. The lead's call: drop the other browsers' same day rather than let late events through.
- Then `seenReset = R`, the push resumes, and Profile shows the one-time line with T's Boston day.

**Why the clock here does not reopen D9:**
- Conflict order never uses time.
- This one rule needs "made before" for items the server never saw. A constant skew cancels, because the offset is measured at every sync: from the server's `Date` header when the browser can read it, otherwise from each successful put's `server_now` less half the round trip (Op 29). So a phone 2 h slow still keeps a walk started after the reset (T5d), once one put has taught it the offset.
- A device that has learned no offset yet (it has never put anything, and can't read `Date`) uses its own clock as it is, offset 0 (the lead's call, Op 29). What it made before T goes and what it made after stays, as long as its clock is right; a phone whose clock is wrong and has never put anything can misjudge items near T by that error. Before Op 29 such a device kept everything, which let a reset heard later spare everything an offline phone made before it.
- The residual error is clock drift since the last sync (seconds), plus the `Date` header's 1 s resolution or, from a put, an asymmetric round trip (at most half of it).

### 8.3 Also

- **F11:** `deleteSelectedCustomWalk` deletes `activities` by name, so one deletion can hit another walk with the same title. Delete by `activityId`. A single walk's "Delete this walk" removes that walk's files through the Storage API first (the claimed-photo policies allow it while the rows exist), then the record, then the activity.
- **Download my walks first:** the export reads items, `walk_events`, and logged walks (`activities` with stops and the photo list), which today's export omits (AC-20).

---

## 9. Client changes, file by file

**Order (O2, decided 19 Dec): analytics ships first.**
- `lib/analytics.mjs` and its emit points (companion §3) need nothing from this list. It makes the install id itself and flushes its own queue.
- The sync client follows. When it lands, `syncOnce` calls the same flush (§5.2), and "Delete my walk history" moves to `reset_walk_history`.

**New:**
- **`lib/items.mjs`:**
  - kinds and keys
  - `explodeLegacy(profile)`: the mapping in §6.1, moved from the validated scratch code
  - `buildView(items)`: the legacy-shaped profile view, with `completions` derived from walk records
  - `diffViews(old, next)`: item writes
  - `merge3`, `setMerge`
- **`lib/item-store.mjs`:**
  - the per-owner localStorage layout (§5.1)
  - synchronous `writeItems` with the revision check
  - `loadItems`, `onItemsChanged` (`storage` events)
  - quota errors surfaced as `full`
  - `moveNamespace(from, to, { walks, saved })` for the claim step. It writes claimed creates and resolves clashes by kind (§7.2, step 3: the account's plan, ranking and settings win; flags union; same-name lists merge)
  - `unsaved(owner)`: what the guest left on this browser first, then dirty records with titles and stops, other dirty items by count, and memories whose bytes are only here (for the sign-out check, §7.3). Not built yet: it comes with the wiring (below)
- **`lib/sync.mjs`:**
  - `createSync({ client, owner, uid, store })`: the cycle (§5.2), triggers, backoff, the Web Lock (wait once on a miss, F20), the server-time offset (the `Date` header, else a put's `server_now`), and reset application (§8.2)
  - a state emitter
  - queues for `walk_events` (`upsert(…, { onConflict: "session_id,kind", ignoreDuplicates: true })`, which fixes L10), analytics, and file deletions (§8.1)
- **`lib/legacy-import.mjs`:** reads `profile_state` once and the local `routable-profile` whenever it exists; imports, then deletes the local key (§6.2–6.3).
- **`lib/guest-claim.mjs`:** keeps and restores the guest session (`rt2:guest:session`); generates the token (`crypto.getRandomValues`); `begin` on a second client with the guest session; `redeem(walks, saved)`; the pending redeem in `meta.claim`; the preview from the guest namespace.

**Built with the wiring, not before** (pass 5, the lead's calls and the reviewer's musts):
- `unsaved(owner)` in `lib/item-store.mjs`, which the sign-out check (D5) needs
- moving the photo and finds stores along with the items on a claim (§7.2) and an upgrade (§7.1)
- a device e2e against a mock Supabase, on its own port

**Changed:**
- **`lib/profile-store.mjs`:**
  - `loadProfile` and `saveProfile` become `buildView(loadItems(owner))` and `writeItems(diffViews(…))`.
  - The legacy key is read only by the import.
  - `completionFor` builds a walk record and stops copying the route path for catalogue walks (D13).
- **`lib/profile-sync.mjs`:**
  - `mergeProfiles`, `pushProfile`, `pullProfile`, `withTombstone` and `remoteShape` retire. The legacy read moves to `legacy-import.mjs`.
  - `deleteHistory` clears the analytics queue but a kept walk's events (waiting for a batch in flight), calls `reset_walk_history` with the install id, then removes the queued files at once (§8.1).
  - `recordWalkEvent` enqueues instead of swallowing errors.
  - `exportHistory` reads items, `walk_events`, and logged walks with stops and the photo list (AC-20).
- **`lib/walk-session.mjs`:**
  - The session id is the walk record's id.
  - After 12 h the owning device closes the record as `ended_early` (`endReason: timeout`, at its last reached stop), or deletes it if `kept: false`, instead of letting it vanish (L9).
- **`lib/stop-photos.mjs`, `lib/finds.mjs`:**
  - The stores move to per-owner keys.
  - Adding a shot or find also writes a `memory:` item, with no location.
  - `PHOTO_KEYS` follows the owner.
- **`lib/walk-days.mjs`, `lib/lists.mjs`:** drop the `savedAt` and `editedAt` comparisons (L6). Lists become list and member items through the view.
- **`lib/my-events.mjs`:**
  - Removing an event deletes the item (D3).
  - Fix the header comment: events say they are "never sent anywhere" but are synced to the account.
- **`lib/log-excursion.mjs`:** the activity id is a client UUID made before the first attempt, so retries don't duplicate. It writes a `logged` walk record.
- **`lib/recent-searches.mjs`:** per-owner key (the next person on a shared browser saw your searches).
- **`app/page.jsx`:**
  - Replace the sync effects (712–766) and the `historySynced` gate with `useSync()`; this fixes D8.
  - `savedWhere` comes from the sync state and the walk's record.
  - `advance` (1385–1437: the start at 1427–1431, each arrival, the finish), `endWalk` and `resumeWalk` (1122–1137) write the walk record.
  - Session restore (1143–1164) closes sessions older than 12 h (`ended_early`, timeout) or purges unkept ones.
  - The deletes (1340–1384) go by id (F11).
  - `markLobbyWalked` and its undo create a record and delete it with `restore` (no tombstones).
  - `onDeleteHistory` (2118) runs §8.
  - `routable.company.v1` moves per owner.
- **`app/auth-gate.jsx`:**
  - Sign-up with an anonymous session is the "check your email" flow (§7.1): `updateUser({ email })`, the pending state with Resend and a different email, the link or the 6-digit code, then `refreshSession()` and the password. `email_exists` routes to sign-in.
  - Before a guest signs in, save the guest session. After sign-in, show the claim step when the guest namespace holds walks; Add runs begin → redeem → local move (§7.2).
  - Sign-out: cycle, then the check (the guest's leftovers first), then clear everything in §7.3, including the guest namespace and session (D5). `onAuthStateChange('SIGNED_OUT')` clears other tabs (AC-13).
- **`app/plan-detail.jsx`:** `run` (256–300) becomes the walk session id passed down from `page.jsx`. The pick and the time taken persist into the record (today they live in memory only).
- **`app/walk-moments.jsx`:** the `SAVED` states gain `offline`, `rejected`, `signed_out` and `full`. Copy is the designer's.
- **`app/profile.jsx`:**
  - The history list comes from walk records, including the states the designer chooses to show.
  - The footer shows the sync state.
  - Delete and export run §8.
- **`app/log-page.jsx`:** passes the client UUID through.
- **`e2e/test.mjs`:** the sync specs install the fake backend instead of aborting `supabase.co`.

**Unchanged:**
- `lib/supabase.mjs`
- `lib/api-budget.mjs`: **no new Google calls** anywhere in this change.

---

## 10. Test plan

**Layers:**
- **U:** a unit test in `lib/*.test.mjs`.
- **P:** PGlite, in `supabase/tests/*.test.mjs`. Plain `node --test` already discovers this folder (checked with Node 26), so both U and P run in `npm test`.
- **E:** Playwright, in `e2e/*.spec.mjs`, run by `npm run e2e`. The specs use two browser contexts (two devices), or two pages in one context (two tabs), against `e2e/fake-supabase.mjs`.

**The fake backend** is an in-memory JS port of `put_profile_items`, the pull, `reset_walk_history` and the claim. It is served through `context.route('**/*.supabase.co/**')` with state shared across contexts. A parity test (P) runs one operation script against the real SQL in PGlite and against the fake, and requires identical outcomes and version order, so the fake can't drift from the SQL.

**Runtime:** `node --test supabase/tests/` runs the 12 suites (150 tests) in 7–7.5 s on the build machine (two runs on 19 Dec, suites in parallel), each booting PGlite and replaying the 19 migrations plus the three new ones. The harness is `supabase/tests/pglite.mjs`.

| Test (file) | Layer, runner | Asserts | Covers |
|---|---|---|---|
| `supabase/tests/profile-items.test.mjs` (46) | P, `npm test` | §12.1 | T1, T2, T4, T4b, T5c, T6c, T8, T10; D2, D3, D5, D6, D7, D9, D10, D12, D13; L1–L6, L8, L11; AC-16 and AC-17 (rows and the file queue); the O1 revoke |
| `supabase/tests/attacks-profile-items.test.mjs` (7) | P, `npm test` | §12.1: the review's F1, F2 and F10, each failing before its fix | R1.8, T12 |
| `supabase/tests/interleave.test.mjs` (4 × 90) | P, `npm test` | every pull/push order of three devices converges with nothing lost | T1, T3, T3b, T4; D6, D7; L1, L4 |
| `supabase/tests/backfill.test.mjs` (10) | P, `npm test` | §6 mapping, counts, containment, no resurrection | migration zero-loss; D13 |
| `supabase/tests/migrations.test.mjs` (3) | P, `npm test` | PGlite is Postgres 17; every migration replays from empty; the repo's `rls-check.sql` gives 23 results, all as wanted (isolation of the new tables is in the suites above) | T8, R1.8 |
| `supabase/tests/fake-parity.test.mjs` | P, `npm test` | the JS fake matches the SQL outcome for outcome | keeps every E test honest |
| `lib/items.test.mjs` | U, `npm test` | `merge3` per kind; round trip `explodeLegacy(buildView(x)) = x`; random view edits diff and apply exactly; seeded random operations on three simulated devices converge with no lost id | T3, T4, T4b, T4c, T4d; D2, D3, D7, D10; L3–L5 |
| `lib/item-store.test.mjs` | U, `npm test` | per-owner isolation; revision check merges a stale tab's write; quota gives `full`; `moveNamespace` for all, a subset, and Leave; `unsaved()` names dirty walks and device-only photos (with the wiring) | D1, D4 (unit), T6, T8b (unit), T12; AC-10, AC-15 |
| `lib/sync.test.mjs` | U, `npm test` | the cycle against the fake: offline at open then online syncs with no reload; `saving` ≤3 s, then `slow` for a save that is slow but lands (never `failed`); `failed` only after 3 failed attempts; `rejected` is terminal; `signed_out` on 401; every outcome of §4.1; reset on reconnect removes items made before T (one never synced), keeps one made after (a past walk logged after T too) and a walk in progress, also with a 2 h slow clock; pending redeem and file-deletion retries | T5, T5b, T5c, T5d; D5, D8, D9; L2, L6, L10; AC-19, AC-21 |
| `lib/walk-session.test.mjs` (extend) | U, `npm test` | record lifecycle: start, arrival, end early (`visited`, `minutes`, `endStop`), resume on the same record, closed as `ended_early` after 12 h by the owning device only; zero stops and nothing made is `kept: false` and purged after the window; with a photo it is kept | T9; L9; AC-4, AC-5, AC-6, AC-7 |
| `lib/legacy-import.test.mjs` | U, `npm test` | the server row is imported once; the local key is imported whenever it exists and then deleted; an import never merges | O1, F15 |
| `e2e/sync.spec.mjs` | E, `npm run e2e` | two contexts: T1 (both save, both see both), T2 (foreground shows the other's heart within 3 s), T4/T4b, T5/T5b (route fails at load, then recovers; finish card honest meanwhile), T5c, T7 | D2, D5, D6, D8 |
| `e2e/tabs.spec.mjs` | E | one context, two pages: finish in A, change B while stale, reload: the walk is kept | T11, D1 |
| `e2e/guest-account.spec.mjs` | E | a guest with 2 walks signs in to an account with 1, sees the claim step, chooses Add: 3 on both devices (T6, AC-15); the account's plan and ranking survive a clash, hearts union, a same-name list merges (F11); Leave keeps them under the guest and the step returns; a double-tapped Add moves once (AC-16); a new account through "check your email": the guest keeps walking while unconfirmed, then confirms by code, keeps its user id and walks (AC-14, F9); A signs out (the guest's leftovers listed first, then the unsaved walk, AC-10): nothing of A's or the guest's remains; a new guest walks, B signs in: the guest sees none of A's, and A's never reach B (T6b, T8b, AC-9); a second tab clears within 2 s (AC-13) | D4, D5, D12; L8 |
| `e2e/walk.spec.mjs` (extend) | E | double-tap Finish is one record and 2 `walk_events` (T10); end early then reload within and after 12 h with `page.clock` (T9) | T9, T10; L9 |
| `e2e/finish.spec.mjs` (extend) | E | the finish card's state follows the walk's record: `saving` → `synced` within 3 s; `offline`; `failed`; `rejected`; `signed_out`; the "On this phone only" tag after 2 s and its removal on sync | D8; AC-21, AC-22 |
| `e2e/delete-history.spec.mjs` | E | against the fake: delete removes rows and files and empties Activity (AC-17); a failure changes nothing (AC-18); the export includes logged walks (AC-20) | D5; AC-17, AC-18, AC-20 |

**Every QA and research id, and where it is tested:**
- D1 tabs; D2 items, sync, sync.spec; D3 items; D4 item-store, guest-account; D5 profile-items, sync; D6 interleave, sync.spec; D7 profile-items, interleave
- D8 sync, sync.spec, finish; D9 sync; D10 items (by construction: no cap); D12 profile-items (claim), guest-account; D13 backfill, items (no path for catalogue walks)
- D11: the e2e specs write screenshots to `test-results/` unless `REVIEW_SHOTS=1` (the QA fix; the lead decides if it rides along)
- T1–T12 as in the table. T12 becomes "a 128 KB item is refused alone and the person is told", because the 512 KB whole-profile cliff no longer exists
- L1 interleave; L2 profile-items, sync; L3–L5 items, profile-items; L6 sync; L7 a decision (§7.4), not a test; L8 profile-items, guest-account; L9 walk-session, walk; L10 sync; L11 profile-items

**Gates before handing back the build:** `npm test`, the full `npm run e2e` and `npm run build`, with exact counts reported. `lib/design-rules.test.mjs` passes for the UI changes.

---

## 11. Production rollout: ordered, gated steps

Every step needs the user's approval through the lead unless it is marked read-only. Costs:
- **Google:** no new calls.
- **Supabase:** no new paid features. Rows are small: about 1–3 KB per walk record and about 200 B per memory.
- **Requests:** about 8 small calls per walk with 6 stops (debounced), plus a pull on each foreground.

| # | Step | Exact SQL or command | Effect | Rollback | Approval |
|---|---|---|---|---|---|
| 1 | Reconcile the migration history (audit §6, option 1) | **Done by the lead on 19 Dec, with the founder's approval.** The repo files now carry production's versions (19 files), and a PGlite replay of the renamed folder passes, as does `rls-check.sql` (here too: §12.1) | — | — | done |
| 1b | Verify, read-only | `select version from supabase_migrations.schema_migrations order by 1;` must equal `ls supabase/migrations`. The lead reports they now match exactly (19 files; the revoke migration was applied and stamped `20261219182153`) | — | — | none |
| 2 | Add to the repo | **Done on `feat/p0-sync`** (Op 11 and the review fixes): `20261219190000_profile_items.sql`, `20261219190100_analytics_events.sql`, the `supabase/tests/` suites, `@electric-sql/pglite` 0.3.16 (Postgres 17.5) | `npm test` runs the SQL | revert the commits | done (decision 9) |
| 3 | Production dry run, run again right before step 4 | `begin;` + the migration body without its own `begin;`/`commit;` + the checks below + `rollback;` then `select to_regclass('public.profile_items') is null as left_nothing;` | Proves it applies on the real 17.12 schema and grants, and that no photo row planted before it would keep cross-account access (re-review F36: the trigger checks new rows only). Takes brief locks: `storage.objects` (policies), `activity_photos` (trigger and index), each for milliseconds | rollback is built in | lead (allowed: `BEGIN … ROLLBACK` leaving nothing) |
| 4 | Apply: `analytics_events` once its re-review fixes are reviewed (analytics is switched on only after O7 passes); `profile_items` when the sync client is ready (the lead's calls, 19 Dec) | MCP `apply_migration` for each; rename each repo file to its stamped version in the same commit. They no longer depend on each other: `log_events` reads nothing from `profile_items` (re-review F28), and `reset_walk_history` and `redeem_guest_claim` check for the analytics objects before using them. `walk_events_daily_cap` goes with the analytics migration or on its own (rollback: `drop trigger walk_events_daily_cap on public.walk_events; drop function private.walk_events_daily_cap();`) | §6.5 step 0 | Before any client writes: `drop function public.put_profile_items(jsonb,bigint), public.reset_walk_history(uuid), public.confirm_file_deletions(), public.begin_guest_claim(text), public.redeem_guest_claim(text,uuid[],boolean), private.profile_items_stamp(), private.activity_photo_path() cascade; drop policy "Read claimed activity photos" on storage.objects; drop policy "Delete claimed activity photos" on storage.objects; drop policy "Read queued files" on storage.objects; drop policy "Delete queued files" on storage.objects; drop table public.profile_items, public.file_deletions, private.guest_claims; drop sequence private.profile_item_version; drop index public.activity_photos_storage_path_idx;` | user |
| 5 | Verify, read-only | `rls-check.sql` (it rolls back by itself) + `get_advisors(security)` + `select has_function_privilege('anon','public.put_profile_items(jsonb,bigint)','execute');` (false) + `select relrowsecurity from pg_class where oid = 'public.profile_items'::regclass;` (true) | — | — | none |
| 6 | Deploy the sync client, and revoke legacy writes in the same step (O1) | `npm test && npm run e2e && npm run build`, then the lead's usual `wrangler` deploy, then `revoke insert, update on public.profile_state from authenticated;` | §6.5 step 1. The one existing account imports on its next open; old tabs show their failed-save state | redeploy the previous build and `grant insert, update on public.profile_state to authenticated;` | user (deploy and SQL) |
| 7 | Import check, read-only | the two §6.4 queries | 0 missing ids; counts ≥ legacy | — | none |
| 8 | Two-device check | the founder's phone and laptop: T7 (a walk appears within 3 s of foreground), T4b, T5b in airplane mode, T11 | — | — | the founder runs it |
| 9 | Auth email, before the sync client ships (D1) | **The founder:** custom SMTP through the dedicated Gmail sender (`smtp.gmail.com`, port 465, the Gmail address as username and sender, sender name "Routable"; the app password goes only into Supabase's SMTP field). **The lead checks:** "Confirm email" is on; Site URL and Redirect URLs cover `https://routable.boston-routable.workers.dev`; the "Change email address" template reads sensibly for a guest finishing an account and includes `{{ .Token }}` (the 6-digit code, §7.1); a test sign-up with the sender address reaches it (Auth logs). Manual linking stays off: the email path doesn't need it; only a later Google sign-in for guests would | Outside testers can confirm an account | revert the template; switch SMTP off | user (Auth settings) |
| 10 | Pre-launch, not the pilot (D7) | Turn on CAPTCHA (Turnstile or hCaptcha) for anonymous sign-ins, and review the anonymous sign-in rate limit (30 per hour per IP), before any public launch. No CAPTCHA for the pilot (decided 19 Dec) | Abuse protection for anonymous sign-ins | switch it off | user |
| 11 | Drop the backup, 90 days after step 6 | export `select user_id, data, updated_at from public.profile_state` to a file the founder keeps, then `drop table public.profile_state;` | Ends the backup | from the export only | user (destructive) |
| 12 | Optional: anonymous-user cleanup | `delete from auth.users u where u.is_anonymous and u.created_at < now() - interval '90 days' and not exists (select 1 from public.walk_events w where w.user_id = u.id and w.on_date > current_date - 90) and not exists (select 1 from public.activities a where a.user_id = u.id) and u.id not in (select guest_id from private.guest_claims where claimed_by is null);` (Supabase's documented pattern, narrowed: a browser's guest now persists across sign-ins (§7.2), so only guests idle for 90 days with no logged walks go). Today: 11 anonymous users (the re-review's read-only count, 19 Dec) [prod-read]. Held by the lead until re-review F32 was fixed: `had_session` now keeps a deleted guest's analytics from being credited to an account on the same browser | Removes abandoned guests and their walk logs | none (destructive) | user |
| 13 | Monthly, read-only | `select count(*), min(queued_on) from public.file_deletions;`. Files still queued after 30 days belong to people whose devices never returned; the lead removes them with the service role (Storage API) after approval | — | — | none (the removal: user) |
| 14 | Daily, read-only (re-check M2) | the size check in the analytics spec §6: database size, today's analytics events and today's `walk_events` rows. Above 250 MB, or 25 MB in a day, the lead tells the founder; the analytics stop (`revoke execute on function public.log_events(jsonb) from anon, authenticated;`) needs their yes | — | `grant` it back | none (the stop: user) |

**Checks inside the step 3 dry run (before `rollback`):**

```sql
select to_regclass('public.profile_items') is not null as table_ok,
  has_function_privilege('authenticated', 'public.put_profile_items(jsonb, bigint)', 'execute') as put_ok,
  not has_function_privilege('anon', 'public.put_profile_items(jsonb, bigint)', 'execute') as anon_denied,
  not has_table_privilege('authenticated', 'public.profile_items', 'delete') as no_delete,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'profile_items') = 3 as policies_ok,
  (select count(*) from pg_trigger where tgname in ('profile_items_stamp', 'activity_photo_path')) = 2 as triggers_ok,
  (select count(*) from pg_policies where schemaname = 'storage' and policyname in
    ('Read claimed activity photos', 'Delete claimed activity photos', 'Read queued files', 'Delete queued files')) = 4 as storage_ok,
  -- re-review F36: the trigger checks new rows only, so no existing photo row may sit outside its walk's owner/activity folders
  (select count(*) from public.activity_photos p join public.activities a on a.id = p.activity_id
    where (storage.foldername(p.storage_path))[1] is distinct from a.user_id::text
       or (storage.foldername(p.storage_path))[2] is distinct from a.id::text) = 0 as photo_rows_ok;
```

Every column must be true; `photo_rows_ok` is the one that can change between runs, so the dry run is repeated right before step 4. On 19 Dec production had 1 photo row and 0 failing the rule (the re-review's read-only query). If it is ever false, the rows it lists are reviewed with the user before applying. It is a pre-apply check only: once m1 is live, a claimed walk's photos stay in the guest's folder (§3), and this query would list them too. [PGlite, without m1: one row planted in another account's folder is the one it lists.]

---

## 12. Validation results

### 12.1 `profile-items.test.mjs` [PGlite]: 46/46, and the review's attacks: 7/7

Every check passed:
- the 19 repo migrations, renamed to production's versions (`20261121000000_create_route_schema.sql` … `20261219182153_revoke_trigger_function_rpc.sql`), replay from empty (565 ms including boot); m1 applies, and applies again unchanged (idempotent)
- **Creates and conflicts:**
  - a create with no base lands
  - a retried create (acknowledgement lost) is a conflict carrying the server row
  - an un-heart with the current base lands; a deleted row keeps no content
  - **D2/L3:** hearting again after a synced un-heart lands
  - a stale device (base v1) can't overwrite: the conflict returns the server's current row
  - two devices from the same base: the first lands, the second gets a conflict with the first's value
  - **D7/L4:** two phones adding different walks to one list both survive
- **No side door:**
  - a direct insert, a blind update and a hard delete by the owner are all refused ("Save through put_profile_items()." / "permission denied for table profile_items")
  - a client-supplied version is ignored
- **The cursor:**
  - the pull is ordered by server version and strictly increasing (4,6,7,8,9)
  - an incremental pull returns only rows after the cursor, deletions included
- **Isolation:**
  - B sees none of A's items; B's update touches 0 rows; B can't insert for A; B's put with A's key and version is B's own key (`missing`)
  - `anon` has no SELECT and no EXECUTE
  - the reset marker can't be written directly
- **Validation:**
  - invalid items are refused one by one (invalid ×4, applied ×1)
  - a batch over 100 items is refused whole
  - a live item with no value is refused
- **R7:**
  - walk record: created at Start, updated at an arrival, closed as `ended_early` with its pick
  - a photo memory references its walk, with the bytes on the device
  - delete wins: a memory added by a stale device to a deleted walk gets `parent_deleted`
- **Reset:**
  - it keeps settings (the avatar)
  - it deletes every walk-history row, the walk log and the legacy row; one marker remains ("9 rows -> 1; walk_events 0; profile_state 0")
  - **D5/L2:** a device that hasn't seen the reset writes nothing and is told `reset` with the marker version
  - after acknowledging, its kept walk lands
  - a second reset gets a newer marker
  - **O1:** after the deploy-time revoke, an old tab's write to the legacy row is refused ("permission denied"), the row stays readable for the import, and a reset still deletes it
  - *removed with the guard trigger (O1):* the two checks that an old client can't write deleted history back, and that legacy `updated_at` is the server's clock
- **Claim** (the guest's items are seeded directly, since guests can no longer write items: F2):
  - before the claim, the account can't read the guest's photo
  - only a guest can register a hand-over; a guest can't redeem; a wrong code moves nothing
  - the claim moved `{"items":1,"activities":2,"walk_events":1}`
  - afterwards the account reads the photo left in the guest's folder
  - a clashing planned name gets a suffix ("Sunday plan (guest c948)")
  - redeeming twice is a no-op, and another account can't redeem
  - a hand-over lasts 24 h, and an expired one moves nothing
  - a chosen subset moves only that walk (its log, logged walk and memory); the rest stays with the guest; a second tap is a no-op (`{"items":2,"activities":1,"walk_events":1}`)
  - another guest still can't read the moved photo
- **The full delete (4A):**
  - reset also deletes logged walks (including claimed ones), their photo rows, shares and the walk log; settings and the marker stay (`{"acts":0,"photo_rows":0,"shares":0,"events":0,"items":"reset:all,setting:avatarPath"}`)
  - it queues every photo file: own, claimed (in the guest's folder) and share photos, and nobody else's (true since the path trigger, F1; at `8633480` a guest could make it queue another person's file)
  - the person removes exactly their queued files, even in the guest's folder; others can't; confirming empties the queue ("others 0; removed 3; waiting 0")
- **Regression:** `supabase/tests/rls-check.sql` after m1 and m2 gives 23 results, all as wanted (18 counted lines plus 5 allow/deny lines; `migrations.test.mjs`)

**The review's attacks, ported as tests (`attacks-profile-items.test.mjs`).** Each failed at `8633480` and passes after its fix:

| Finding | Before the fix (`8633480`) | After |
|---|---|---|
| F1, photo rows | a guest inserted rows naming another person's files, then read 2 of their photos, deleted 2, and queued their paths | the row is refused ("A photo must sit in your own folder for this walk."). Replayed: 0 read, 0 deleted, 0 queued, both files remain. The person's own row in their own folder still lands |
| F2, guest writes | a guest's put was allowed | refused (42501) |
| F2, batch size | a 12.7 MB call was allowed and the table grew 13,312,000 bytes; a 660 KB batch landed | both refused whole; the table's size is unchanged; a batch under 600 KB lands |
| F2, items per account | the 5,001st item applied | refused alone with "5,000"; edits still land |
| re-review F37, deleted items in the cap (`rereview.test.mjs`) | at 5,000 rows, 100 deleted, a new walk still refused | it lands; a brought-back item counts again; 20,000 rows in all stay bounded |
| F2, bytes per account | no limit | a write past 10 MB is refused alone; a small one lands |
| F10, one bad field | "whole call failed: invalid input syntax for type boolean" | only that item is `invalid`; the rest land |

### 12.2 `test-interleave` [PGlite]: 4/4 scenarios, 90/90 interleavings each

Three devices, every order of pull and push, real SQL, the prototype merge:
- different items (heart, list member, walk record): all kept, devices converge
- the same plan edited on two devices (day, company), plus a third heart: both field changes survive
- one walk, two tabs arriving at different stops, a third device picking a favourite stop: `visited` is the union
- delete vs edit on a walk record: delete wins in every order

**Mutation check:** with a merge that simply keeps the local value, 1/4 scenarios pass. The other three pass 0/90, 0/90 and 45/90 interleavings, so these tests can catch a broken merge.

### 12.3 `test-backfill` [PGlite]: 10/10

- the production-shaped profile imports every item (30 items, 4,185 bytes of legacy jsonb)
- per-kind counts match (12 walks, 11 custom, 2 favourites, 3 removed → 3 deleted rows)
- id containment `[]`
- logged walks import as `logged` and the rest as `completed`, all `measured: false`
- importing again is a no-op
- a re-import never resurrects a deletion
- the negative control is detected
- lists, members, plans, tastes, hidden walks, events and settings import, and legacy deletions become typed deleted rows
- favourites keep their newest-first order (`fav:a,fav:b`)

### 12.4 Production facts and the PG17 audit [prod-read, 19 Dec]

**Production facts:**
- `server_version` 17.12
- `profile_state` is owned by `postgres`; `postgres` has `bypassrls`; definer functions are owned by `postgres`
- `anon` has no USAGE on schema `private`
- `authenticated` reads `activities` and `activity_photos`, and can execute `pg_advisory_xact_lock(int, int)`
- extensions: `pgcrypto` 1.3, `uuid-ossp`, `pg_stat_statements`, `supabase_vault`; **no `pg_cron`**, no server `uuidv7()`
- Storage triggers: `protect_objects_delete`, `update_objects_updated_at`
- none of the new objects exist yet
- 54 anonymous users, 0 older than 30 days (my count on the morning of 19 Dec; the re-review's read-only count later that day was 11 anonymous and 8 permanent users, 14 MB, re-review F38)
- last `profile_state` write: 2026-12-19

**PG17 audit:** the repo's PGlite is 0.3.16, which reports PostgreSQL 17.5, and `migrations.test.mjs` fails on any other major version. So every suite passing is itself the check that nothing newer than 17 is used. The SQL uses:
- `sha256()` (11)
- `gen_random_uuid()` (13)
- advisory locks
- `jsonb_to_recordset`, `jsonb_each`
- plpgsql exception blocks
- `security invoker` functions
- `set_config`
- policies, partial indexes

**Not used: `uuid_extract_timestamp`.** On Postgres 17 it reads only version-1 UUIDs and returns null for a v7 id (checked on 17.5; v7 support arrived in 18). The day-only id CHECK and the analytics test read the first 48 bits instead (review F23).

---

## 13. Effort and risks

**Effort, sync** (one engineer): about 12–14 days.

| Work | Days |
|---|---|
| Migration and suites moved into the repo (mostly done in scratch) | 1 |
| `items`, `item-store`, adapter and the property tests | 3 |
| `sync` loop, states and queues | 2 |
| Walk record (R7) wiring and memories | 1.5 |
| Guest flows ("check your email", the claim step with a chosen subset and its conflict rules, the sign-out check) | 2.5 |
| The full delete (files queue, export with logged walks) | 0.5 |
| Legacy import (the server row once, the local key whenever it exists) | 0.5 |
| Fake backend, parity test and e2e specs | 2 |
| Rollout steps with the lead | 0.5 |

**Risks:**
1. **The adapter misses a field.** A field missing from `explodeLegacy` or `buildView` silently doesn't sync. *Mitigation:* the round-trip and random-edit property tests (§10), and an `unknown key → setting:` fallback so nothing is dropped.
2. **Lock behaviour under real concurrency** (review F17): now tested on a real Postgres 17.12, opt-in, `npm run test:pg17` (embedded-postgres in `supabase/pg17/`, the founder's yes, decision 20). Two puts on one account take turns and another account's doesn't wait; a pull during an uncommitted put never skips the version that commits late; two creates of one key give `applied` and `conflict`; a reset and a put on one account wait for each other in either order, and a put that hasn't heard the reset lands nothing. The design needs only per-account ordering, and per-account traffic is a person's own devices, so contention is low. *Mitigation:* the locks carry the cursor rule, and the pg17 tests show it, each deliberate break caught. There is no client-side full pull from cursor 0 (dropped, the lead's call, pass 5, P5-9); if the pilot shows drift, revisit.
3. **localStorage limits:** about 5 MB, with photos first in line. Safari also deletes a guest's storage after 7 days without a visit (L7). *Mitigation:* the `full` state is loud; `SYNC_GUESTS` and IndexedDB for photo bytes are follow-ups and decisions.
4. **Old in-memory clients** (home-screen apps on iOS) may live for days. *Mitigation (O1):* after the revoke they show their existing failed-save state, and their local copy is imported at the next open of the new build (§6.2–6.3).
5. **Email delivery on conversion.** Decided (D1): custom SMTP through a Gmail sender, which Google limits to 500 messages a day. *Mitigation:* §11, step 9 checks delivery before the sync client ships; the 6-digit code covers mail apps that open links in their own browser.
6. **PGlite version drift** (§12.4). *Mitigation:* pin 0.3.x, plus the production dry run.
7. **One trigger on an existing table** (`activity_photos`, F1) and policies on `storage.objects` are the only changes that touch today's app. *Mitigation:* the trigger matches the app's upload paths and ignores the service role and migrations. The Storage policies only widen reading and deleting to files whose rows the person owns, or that were queued for them.
8. **File removal depends on the person's devices** (D6). The deleting device removes them at once; if it fails first, files stay in Storage (unreachable through the app) until another of the person's devices syncs or the lead's monthly check (§11, step 13).
9. **The saved guest session** (§7.2) keeps a second refresh token in the browser while someone is signed in. It is the browser guest's own token, sign-out discards it (D5), and it grants nothing over the account.
10. **No CAPTCHA in the pilot** (D7). Anonymous sessions can't write items (F2). With free guest sessions, limited only by the anonymous sign-in limit (30 an hour per IP by Supabase's default; production's isn't checked), someone can still add:
    - `auth.users` rows;
    - analytics events: 300 per guest session a day, and 30,000 a day for all guest sessions together (re-check M2, the lead's call; was 2,000 per session with no pool, about 549 MB a day from one IP);
    - `walk_events` rows: 200 per person a day, counted by the server's insert time (`20261219232505_walk_events_daily_cap.sql`, live since 19 Dec; before it, one statement took 10,000). There is no pool across guests here: at 720 guests a day from one IP, about 59 MB a day. The app stops writing `walk_events` once the analytics client ships (§14).

    Visitors without a session add up to 10,000 analytics events a day together (about 3 MB). Guests can't link installs, and an account links at most 20.
    *Mitigation:* the exposure is the Free plan's 500 MB (14 MB used on 19 Dec). The lead runs a daily read-only size check (§11, step 14; analytics spec §6) until decision 7's move to Pro, and CAPTCHA comes before any public launch (§11, step 10).

---

## 14. Decisions

**Decided 19 Dec, and built into this spec:**
- **The founder's eight experience decisions** (decision 10): §2.2, §5.5, §7 and §8.
- **Decision 9** ("Yes, all six"): `SYNC_GUESTS` off for P0, now enforced in SQL; PGlite 0.3.16 as a dev dependency.
- **The lead's:**
  - `interrupted` dropped from the walk status (Op 11)
  - O1: import once, revoke at the deploy, keep the backup 90 days (§6)
  - O2: analytics before the sync client (§9, §11)
  - `walk_events`: capped at 200 rows a day per person until the app stops writing it, when the analytics client ships (§11, risk 10)
  - D5: sign-out clears the browser completely, the guest's leftovers listed first (§7.3)
  - D6: the deleting device removes the files at once (§8.1)
  - F11: claim conflicts resolved by kind (§7.2)
- **The founder's decision 15** ("Yes, all five"):
  - D1: a Gmail SMTP sender, and "check your email" (§7.1, §11 step 9)
  - D7: no CAPTCHA for the pilot; on before any public launch (§11, step 10)
  - D2–D4 are in the companion spec.
- **The founder's decision 18** ("Yes, all three"): activation and social conversion count browsers; the gate counts a tester under every cue; events may arrive up to 7 days late (companion §4, §7.2). Nothing in this spec's sync changes; the analytics queue's "too old to send" is 7 days.

**Still needing the user, one line each:**
1. Apply the analytics migration once the re-review fixes are reviewed, and `profile_items` with the sync client (§11, step 4; the lead's calls).
2. Deploy the sync client and revoke legacy writes in the same step (step 6), after analytics is live.
3. The Auth email steps (step 9): Gmail SMTP set up by the founder, the template with `{{ .Token }}`, the Site URL check.
4. Drop the backup after 90 days (step 11). Destructive.
5. Anonymous-user cleanup (step 12): no longer blocked by F32; it waits until the analytics migration is applied, then needs its own yes from the founder (the lead, Op 20).
6. Leftover photo files (step 13): the lead removes queued files older than 30 days with the service role.
7. The two-connection concurrency tests (review F17) run on a local Postgres 17.12 only when asked (`npm run test:pg17`, after `npm --prefix supabase/pg17 ci --ignore-scripts`); `npm test` doesn't run them, and the app's installs never download it.
8. Follow-up, not P0: IndexedDB for photo bytes.

The analytics decisions are listed in the companion spec, §9.
