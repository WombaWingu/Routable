# P0 sync foundation: per-item rows, server versions and a device outbox

*Implementation spec, wave 2, 19 December 2026. Author: engineer. Status: draft for the lead. Nothing here has been applied, committed or deployed.*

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
- **`profile_state` becomes a read-only backup** for 90 days.

**What it fixes:**
- D1–D10, D12 and D13. D11 is test hygiene and is fixed by the test plan.
- L1–L11, except L7 (Safari's 7-day deletion of guest storage), which stays an open decision (§7.4, §14).
- What the founder decided on 19 Dec from the durability spec (§1.4, §7.3).

The full mapping is in §10.

**Validation [PGlite]:**
- 48/48 server checks
- 4 merge scenarios, each 90/90 interleavings (a naive merge fails 3 of the 4)
- 10/10 backfill checks
- 24/24 analytics checks

The results are quoted in §12.

**What needs the user:** §14.

---

## 1. Decisions

### 1.1 Decided by the lead (recorded here, not reopened)
- **Per-item rows with server-assigned versions.** The server decides the order of conflicts. Device clocks are for display only.
- **A write lands only if its base version still matches.** It goes through a small `security invoker` function, so RLS applies.
- **Deletion is a row state.** No tombstone list, no 500 cap.
- **Client UUIDs are the idempotency keys.** A device outbox replays offline writes, and pulls are incremental by a server cursor.
- **`profile_state` stays as a read-only backup for 90 days.**
- **Rejected:** a server-side merge, and an append-only event log.
- **PGlite is a devDependency** for SQL, RLS and RPC tests. Its limits:
  - no lock contention
  - no Auth, Storage or PostgREST
  - a newer Postgres than production's 17.12

  So the SQL uses nothing newer than PG17 (audited in §12.4), and every migration gets a production `BEGIN … ROLLBACK` dry run before it is applied (§11, step 3).

### 1.2 Decided here

**Table shape: one generic table with checks per kind, not one table per kind.**

*Why:*
- One conflict protocol, one RLS set, one cursor, one backfill, one erasure statement and one test matrix.
- A typed design needs a put function, RLS policies and tests for each table, and a pull that unions them; that is about three times the surface that can be wrong.
- What typed tables would add (columns the database checks) is covered by per-kind CHECKs:
  - a walk's `status` must be one of five values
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
  - Only one tab runs the sync cycle at a time (`navigator.locks`, `ifAvailable`).
- *Why not a lock around every write:* `navigator.locks` is asynchronous, so a lock there would open exactly the window in which a closing tab loses its last write.
- *Rejected alternatives:*
  - Whole-document saves plus a `storage` listener: still a read-modify-write race on one key.
  - Leader election with one writing tab: complex, and a dead leader stalls saving.
  - Moving to IndexedDB now: a bigger change than P0 needs. It stays a follow-up for photo bytes (§13).

**Outbox: the item store is the outbox.**
- *How it works:*
  - Every change marks its item dirty, so ten edits to one walk before a send are one entry.
  - Each entry keeps the base version and base value the change was made on, which is what the three-way merge needs.
  - Entries go out in the order they first became dirty, in batches of at most 100 items and 512 KB.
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
| A walk left open more than 12 h closes as `ended_early` at its last reached stop | §2.2: `status: ended_early`, `endReason: "timeout"` | The lead's list also had `interrupted`. The CHECK still accepts it, but the client never writes it. Other devices *display* a stale `in_progress` walk the same way until its owner closes it. **The lead may drop `interrupted` from the CHECK** (§14) |
| An outbox with bounded retries and a terminal `rejected` state | §4.1, §5.2, §5.5: attempts at 1, 4 and 10 s, then `failed` while retries continue in the background; an `invalid` outcome is `rejected` | This spec adds `full` (device storage refused the write), which the designer's table lacks; it needs words |
| An idempotent guest claim that can move a chosen subset, plus upgrade in place for new accounts | §7: redeeming twice is a no-op, and a chosen subset moves only those walks [PGlite] | The claim begins after sign-in, once the person has chosen, because the device keeps the guest's session (§7.2) |
| A history-reset marker on server time, which offline phones apply to items started before it, sparing walks in progress | §8.2: the marker carries a server version and server `updated_at`; the reset rule in §8.2 | "Started before" for an item the server never saw needs a time. It uses the device clock **corrected by the last known server offset**, so a constant skew (T5d) cancels out; §8.2 |
| A server-side delete covering logged walks, shares and storage files | §8: one call (`reset_walk_history`) deletes the rows atomically and queues the file paths | Files are removed by the person's own devices through the Storage API right after the call (SQL can't delete them), not by a server job; stragglers get a lead check (§11, step 13) |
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
  "status": "in_progress | completed | ended_early | logged (interrupted: accepted, not written; §1.4)",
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

## 3. Server SQL (migration draft, validated in PGlite)

Target: production Postgres 17.12. File name on apply: `supabase/migrations/<stamp>_profile_items.sql`, stamped per the audit §6 process rule. Grants and `search_path` were reviewed function by function:

| Function | Runs as | Who may call it | Why |
|---|---|---|---|
| `put_profile_items` | invoker | `authenticated` only (revoked from `public` and `anon`) | RLS applies to every row it touches |
| `reset_walk_history` | definer, `search_path ''` | `authenticated` | It must delete rows across tables (items, the walk log, logged walks, shares), queue files and write the marker that clients can't |
| `confirm_file_deletions` | definer, `search_path ''` | `authenticated` | Clears the caller's queue entries whose files are gone; it reads `storage.objects` |
| `begin_guest_claim`, `redeem_guest_claim` | definer, `search_path ''` | `authenticated` | They move rows between two users. They never take a user id as input: the caller is `auth.uid()` and the other side is the secret's owner (see §7.2) |
| `profile_items_stamp`, `profile_state_guard` | trigger functions, definer, `search_path ''` | revoked from everyone | Callable only as triggers |

```sql
-- DRAFT (spec validation, not in the repo): per-item profile rows with server-assigned versions.
-- Target: production Postgres 17.12. Uses nothing newer than 17.
begin;

-- 1. Versions come from one server sequence. A per-account advisory lock is taken before a version is drawn and held
--    until commit, so for one account versions commit in increasing order and "version > cursor" never skips a row.
create sequence if not exists private.profile_item_version as bigint;
revoke all on sequence private.profile_item_version from public, anon, authenticated;

create table if not exists public.profile_items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  kind text not null,
  value jsonb,
  deleted boolean not null default false,
  version bigint not null default 0,          -- always set by the trigger below; a client value is ignored
  updated_at timestamptz not null default now(), -- server clock, for support and display only; never for ordering
  primary key (user_id, key),
  constraint profile_items_key check (char_length(key) <= 300 and key ~ '^[a-z]+:[^[:cntrl:]]+$'),
  constraint profile_items_kind check (kind = split_part(key, ':', 1)
    and kind in ('walk', 'memory', 'custom', 'fav', 'plan', 'list', 'member', 'taste', 'notfor', 'event', 'ranking', 'setting', 'reset')),
  constraint profile_items_deleted_has_no_content check (deleted = (value is null)),
  constraint profile_items_value check (value is null or (jsonb_typeof(value) = 'object' and pg_column_size(value) <= 131072)),
  constraint profile_items_walk_status check (kind <> 'walk' or deleted
    or value ->> 'status' in ('in_progress', 'completed', 'ended_early', 'interrupted', 'logged')),
  constraint profile_items_memory_walk check (kind <> 'memory' or deleted or value ->> 'walk' is null or value ->> 'walk' like 'walk:%')
);
create index if not exists profile_items_pull on public.profile_items (user_id, version);

create or replace function private.profile_items_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- every client write goes through put_profile_items(), so "a write lands only if its base matches" has no side door
  -- (a direct PostgREST upsert would be a blind last-writer-wins write). Migrations and the SQL editor carry no JWT.
  if current_setting('routable.write_path', true) is distinct from 'rpc' and (select auth.role()) in ('anon', 'authenticated') then
    raise exception 'Save through put_profile_items().' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(7301, hashtext(new.user_id::text));
  new.version := nextval('private.profile_item_version');
  new.updated_at := now();
  if new.deleted then new.value := null; end if; -- a deletion keeps the key only, never the content
  return new;
end $$;
revoke all on function private.profile_items_stamp() from public, anon, authenticated;
drop trigger if exists profile_items_stamp on public.profile_items;
create trigger profile_items_stamp before insert or update on public.profile_items
  for each row execute function private.profile_items_stamp();

revoke all on public.profile_items from anon, authenticated;
grant select, insert, update on public.profile_items to authenticated; -- insert/update for the invoker function only
-- no DELETE: a deletion is a row state the cursor can see; only reset_walk_history() removes rows, and leaves a marker
alter table public.profile_items enable row level security;
drop policy if exists "own items: read" on public.profile_items;
drop policy if exists "own items: create" on public.profile_items;
drop policy if exists "own items: change" on public.profile_items;
drop policy if exists "own items: delete" on public.profile_items;
create policy "own items: read" on public.profile_items for select to authenticated
  using (user_id = (select auth.uid()));
-- the history-reset marker is written only by reset_walk_history()
create policy "own items: create" on public.profile_items for insert to authenticated
  with check (user_id = (select auth.uid()) and kind <> 'reset');
create policy "own items: change" on public.profile_items for update to authenticated
  using (user_id = (select auth.uid()) and kind <> 'reset') with check (user_id = (select auth.uid()) and kind <> 'reset');

-- 2. The one write path. Each item: { key, value, deleted, base }. base null = "create"; base n = "I last saw version n".
--    Lands only if base still matches; otherwise returns the server's row so the device can merge and resend.
create or replace function public.put_profile_items(items jsonb, seen_reset bigint default 0)
returns table (item_key text, outcome text, item_version bigint, item_deleted boolean, item_value jsonb)
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  it jsonb;
  k text;
  del boolean;
  val jsonb;
  reset_at bigint;
  r public.profile_items;
begin
  if me is null then raise exception 'Sign in to save to your account.' using errcode = '42501'; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 then
    raise exception 'Send between 1 and 100 items.' using errcode = '22023';
  end if;
  perform set_config('routable.write_path', 'rpc', true);
  perform pg_advisory_xact_lock(7301, hashtext(me::text)); -- resets and writes for this account take turns
  select p.version into reset_at from public.profile_items p where p.user_id = me and p.key = 'reset:all';
  if coalesce(reset_at, 0) > coalesce(seen_reset, 0) then
    -- this device hasn't seen the latest "Delete my walk history": nothing it sends lands until it has
    return query select 'reset:all'::text, 'reset'::text, reset_at, true, null::jsonb;
    return;
  end if;
  for it in select e from jsonb_array_elements(items) e loop
    k := it ->> 'key';
    del := coalesce((it ->> 'deleted')::boolean, false);
    val := case when del then null else it -> 'value' end;
    item_key := k; item_value := null;
    begin
      if k is null or split_part(k, ':', 1) = 'reset' then
        raise exception 'Not a profile item.' using errcode = '22023';
      end if;
      if split_part(k, ':', 1) = 'memory' and not del and exists (select 1 from public.profile_items p
          where p.user_id = me and p.key = val ->> 'walk' and p.deleted) then
        outcome := 'parent_deleted'; item_version := null; item_deleted := null;
        return next; continue;
      end if;
      if jsonb_typeof(it -> 'base') = 'number' then
        update public.profile_items p set value = val, deleted = del
          where p.user_id = me and p.key = k and p.version = (it ->> 'base')::bigint
          returning p.* into r;
      else
        insert into public.profile_items as p (user_id, key, kind, value, deleted)
          values (me, k, split_part(k, ':', 1), val, del)
          on conflict (user_id, key) do nothing
          returning p.* into r;
      end if;
      if found then
        outcome := 'applied'; item_version := r.version; item_deleted := r.deleted;
      else
        select p.* into r from public.profile_items p where p.user_id = me and p.key = k;
        if not found then
          outcome := 'missing'; item_version := null; item_deleted := null;
        else
          outcome := 'conflict'; item_version := r.version; item_deleted := r.deleted; item_value := r.value;
        end if;
      end if;
    exception when data_exception or integrity_constraint_violation then
      outcome := 'invalid'; item_version := null; item_deleted := null; item_value := to_jsonb(sqlerrm);
    end;
    return next;
  end loop;
end $$;
revoke all on function public.put_profile_items(jsonb, bigint) from public, anon;
grant execute on function public.put_profile_items(jsonb, bigint) to authenticated;

-- 3. "Delete my walk history" (the designer's 4A scope): every item but settings, the walk log, logged walks with their
--    stops and photo rows, walks shared with friends, and the legacy row, in one transaction. One marker remains, so a
--    device that hasn't heard can't write the old history back. Photo files can't be deleted from SQL
--    (storage.protect_objects_delete), so their paths are queued for the person's own devices to remove (section 7).
create table if not exists public.file_deletions (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket text not null,
  path text not null,
  queued_on date not null default ((now() at time zone 'America/New_York')::date),
  primary key (user_id, bucket, path)
);
revoke all on public.file_deletions from anon, authenticated;
grant select on public.file_deletions to authenticated;
alter table public.file_deletions enable row level security;
drop policy if exists "see own queued files" on public.file_deletions;
create policy "see own queued files" on public.file_deletions for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.reset_walk_history()
returns bigint language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); marker bigint;
begin
  if me is null then raise exception 'Sign in to delete your account''s history.' using errcode = '42501'; end if;
  perform set_config('routable.write_path', 'rpc', true);
  perform pg_advisory_xact_lock(7301, hashtext(me::text));
  -- files first (while the rows that locate them still exist): logged-walk photos wherever they sit (a claimed walk's
  -- photos stay in the guest's folder), anything left in the person's own folders, and share photos
  insert into public.file_deletions (user_id, bucket, path)
    select me, 'activity-photos', p.storage_path from public.activity_photos p
      join public.activities a on a.id = p.activity_id where a.user_id = me
    union select me, o.bucket_id, o.name from storage.objects o
      where o.bucket_id in ('activity-photos', 'share-photos') and (storage.foldername(o.name))[1] = me::text
    on conflict do nothing;
  delete from public.walk_shares s where s.owner = me;      -- shared walks leave friends' feeds
  delete from public.activities a where a.user_id = me;     -- logged walks; stops and photo rows cascade
  delete from public.walk_events w where w.user_id = me;
  delete from public.profile_state s where s.user_id = me;
  -- everything the history holds goes; settings (the avatar path) stay, as they do today
  delete from public.profile_items p where p.user_id = me and p.kind not in ('reset', 'setting');
  insert into public.profile_items as p (user_id, key, kind, value) values (me, 'reset:all', 'reset', '{}')
    on conflict (user_id, key) do update set value = '{}'::jsonb
    returning p.version into marker;
  return marker;
end $$;
revoke all on function public.reset_walk_history() from public, anon;
grant execute on function public.reset_walk_history() to authenticated;

-- A queued file may be seen and deleted by the person it was queued for, even in a guest's folder (a DELETE must also
-- pass a SELECT policy, and the claimed-photo one went with its row); then the device confirms.
drop policy if exists "Read queued files" on storage.objects;
drop policy if exists "Delete queued files" on storage.objects;
create policy "Read queued files" on storage.objects for select to authenticated
  using (exists (select 1 from public.file_deletions d
    where d.user_id = (select auth.uid()) and d.bucket = storage.objects.bucket_id and d.path = storage.objects.name));
create policy "Delete queued files" on storage.objects for delete to authenticated
  using (exists (select 1 from public.file_deletions d
    where d.user_id = (select auth.uid()) and d.bucket = storage.objects.bucket_id and d.path = storage.objects.name));

create or replace function public.confirm_file_deletions()
returns integer language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n integer;
begin
  delete from public.file_deletions d where d.user_id = me
    and not exists (select 1 from storage.objects o where o.bucket_id = d.bucket and o.name = d.path);
  select count(*) into n from public.file_deletions d where d.user_id = me;
  return n; -- files still waiting; the device tries again on its next sync
end $$;
revoke all on function public.confirm_file_deletions() from public, anon;
grant execute on function public.confirm_file_deletions() to authenticated;

-- 4. Legacy row during the migration window: server clock on every write; refused once the account has been reset in
--    the new store (an old tab must not write deleted history back into the backup).
create or replace function private.profile_state_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profile_items p where p.user_id = new.user_id and p.key = 'reset:all') then
    raise exception 'Reload Routable to keep saving your walks.' using errcode = '55000';
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function private.profile_state_guard() from public, anon, authenticated;
drop trigger if exists profile_state_guard on public.profile_state;
create trigger profile_state_guard before insert or update on public.profile_state
  for each row execute function private.profile_state_guard();

-- 5. Guest -> existing account. While still a guest, the device registers a secret it made; after signing in it
--    redeems the secret. Only the guest session can register a claim on its own rows, and only the holder of the
--    secret can redeem it, once, within 24 hours (the secret sits beside the guest's refresh token, which already
--    grants more than this; 24 h lets the outbox retry a redeem that failed offline).
create table if not exists private.guest_claims (
  token_hash bytea primary key,
  guest_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  claimed_by uuid references auth.users(id) on delete cascade
);
revoke all on private.guest_claims from public, anon, authenticated;

create or replace function public.begin_guest_claim(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or not coalesce((select u.is_anonymous from auth.users u where u.id = me), false) then
    raise exception 'Only a guest can hand over their walks.' using errcode = '42501';
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Bad hand-over code.' using errcode = '22023'; end if;
  delete from private.guest_claims c where c.guest_id = me;
  insert into private.guest_claims (token_hash, guest_id, expires_at)
    values (sha256(convert_to(p_token, 'UTF8')), me, now() + interval '24 hours');
end $$;
revoke all on function public.begin_guest_claim(text) from public, anon;
grant execute on function public.begin_guest_claim(text) to authenticated;

-- p_walks: the walk session ids the person chose to bring (null = all); p_saved: favourites, plans, lists, saved outings
-- and the rest (true = bring them). What isn't chosen stays with the guest, so a later claim can still bring it.
drop function if exists public.redeem_guest_claim(text);
create or replace function public.redeem_guest_claim(p_token text, p_walks uuid[] default null, p_saved boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  claim private.guest_claims;
  n_events int := 0; n_activities int := 0; n_items int := 0;
  walk_keys text[] := (select array_agg('walk:' || w) from unnest(p_walks) w);
  chosen text[];
begin
  if me is null or coalesce((select u.is_anonymous from auth.users u where u.id = me), true) then
    raise exception 'Sign in to your account first.' using errcode = '42501';
  end if;
  select * into claim from private.guest_claims c where c.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8')) for update;
  if claim.guest_id is null or claim.expires_at < now() or (claim.claimed_by is not null and claim.claimed_by <> me) then
    raise exception 'That hand-over has expired. Your walks are still on this phone.' using errcode = '22023';
  end if;
  if claim.claimed_by = me then return jsonb_build_object('already', true); end if; -- a retried or double-tapped redeem
  if claim.guest_id = me or not coalesce((select u.is_anonymous from auth.users u where u.id = claim.guest_id), false) then
    raise exception 'That hand-over isn''t from a guest.' using errcode = '22023';
  end if;
  update private.guest_claims c set claimed_by = me where c.token_hash = claim.token_hash;

  update public.walk_events w set user_id = me
    where w.user_id = claim.guest_id and (p_walks is null or w.session_id = any(p_walks));
  get diagnostics n_events = row_count;
  -- planned names are unique per person (completed ones aren't): a clashing guest draft gets a suffix
  update public.activities a set name = left(btrim(a.name), 80) || ' (guest ' || left(a.id::text, 4) || ')'
    where a.user_id = claim.guest_id and a.status <> 'completed' and p_saved
      and exists (select 1 from public.activities b where b.user_id = me and b.status <> 'completed'
                  and lower(btrim(b.name)) = lower(btrim(a.name)));
  -- logged walks are chosen by id (a logged walk's record is walk:<activity id>); saved outings come with p_saved.
  -- Stops and photo rows follow by FK.
  update public.activities a set user_id = me
    where a.user_id = claim.guest_id
      and case when a.status = 'completed' then p_walks is null or a.id = any(p_walks) else p_saved end;
  get diagnostics n_activities = row_count;
  -- items (only if guests sync items): chosen keys the account lacks move; a chosen key the account has stays the
  -- account's (the guest copy goes); unchosen keys stay with the guest
  perform set_config('routable.write_path', 'rpc', true);
  perform pg_advisory_xact_lock(7301, hashtext(claim.guest_id::text));
  perform pg_advisory_xact_lock(7301, hashtext(me::text));
  chosen := array(select p.key from public.profile_items p
    where p.user_id = claim.guest_id and p.kind <> 'reset'
      and case p.kind when 'walk' then p_walks is null or p.key = any(walk_keys)
                      when 'memory' then p_walks is null or p.value ->> 'walk' = any(walk_keys)
                      else p_saved end);
  update public.profile_items p set user_id = me
    where p.user_id = claim.guest_id and p.key = any(chosen)
      and not exists (select 1 from public.profile_items q where q.user_id = me and q.key = p.key);
  get diagnostics n_items = row_count;
  delete from public.profile_items p where p.user_id = claim.guest_id and p.key = any(chosen);
  if to_regclass('public.analytics_events') is not null then -- the same person, whatever they chose to bring
    execute 'update public.analytics_events set user_id = $1 where user_id = $2' using me, claim.guest_id;
  end if;
  return jsonb_build_object('walk_events', n_events, 'activities', n_activities, 'items', n_items);
end $$;
revoke all on function public.redeem_guest_claim(text, uuid[], boolean) from public, anon;
grant execute on function public.redeem_guest_claim(text, uuid[], boolean) to authenticated;

-- 6. Photos of claimed walks stay in the guest's folder (Storage can't rename across owners from SQL), so reading and
--    deleting also follow ownership of the activity_photos row. Uploads stay own-folder only.
create index if not exists activity_photos_storage_path_idx on public.activity_photos (storage_path);
drop policy if exists "Read claimed activity photos" on storage.objects;
drop policy if exists "Delete claimed activity photos" on storage.objects;
create policy "Read claimed activity photos" on storage.objects for select to authenticated
  using (bucket_id = 'activity-photos' and exists (select 1 from public.activity_photos p
    join public.activities a on a.id = p.activity_id
    where p.storage_path = storage.objects.name and a.user_id = (select auth.uid())));
create policy "Delete claimed activity photos" on storage.objects for delete to authenticated
  using (bucket_id = 'activity-photos' and exists (select 1 from public.activity_photos p
    join public.activities a on a.id = p.activity_id
    where p.storage_path = storage.objects.name and a.user_id = (select auth.uid())));

commit;
```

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
- **Photo files are queued, not deleted, in SQL.** `storage.protect_objects_delete` blocks direct deletes [prod-read]. The reset inserts every path into `public.file_deletions` in the same transaction, then the person's devices remove them through the Storage API (§8.1). A DELETE must also pass a SELECT policy, and a claimed walk's photo loses its read policy when its row goes, so there is a matching "Read queued files" policy [PGlite: the first version without it removed 2 of 3 files].
- **The legacy guard** fires only after an account has a reset marker. Until then old clients are unaffected, except that `updated_at` now comes from the server's clock (needed for the import's change detection, §6.3).
- **Photos of claimed walks stay in the guest's Storage folder.** Storage paths can't be moved from SQL, and direct deletes are blocked by `storage.protect_objects_delete` [prod-read]. So reading and deleting a photo also follow ownership of its `activity_photos` row. Uploads stay limited to the person's own folder.

---

## 4. Writing, pulling and every conflict case

### 4.1 Write

Each call is `rpc('put_profile_items', { items, seen_reset })`. Each item is `{ key, value, deleted, base }`:
- `base: null` means "create".
- `base: n` means "I last saw version n".

The function returns one row per item: `(item_key, outcome, item_version, item_deleted, item_value)`.

| Outcome | Meaning | The device then |
|---|---|---|
| `applied` | Landed. `item_version` is the new version | Marks it clean with base = `item_version`. If it was changed again while the request was in flight (its revision moved), it stays dirty, rebased on `item_version` |
| `conflict` | The base was stale, or a create found the key taken. The server's current row comes back | Merges once (§4.3) with base = the stored base value, local = the device's value, server = the returned row; sends again if the result differs from the server's |
| `missing` | An update whose row no longer exists (after a reset, or a claim moved it) | Resends as a create (base null) |
| `parent_deleted` | A memory whose walk is deleted | Deletes the memory locally (delete wins), with its bytes |
| `invalid` | The item broke a check (message in `item_value`) | Marks the item `rejected`, keeps it on the device, stops resending it, shows `rejected` with "Download it" (§5.5). The rest of the batch is unaffected |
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
| **Reset race** (T5c, D5, L2) | Writes with `seen_reset` below the marker are refused whole. An old cached client can't write the old history into the backup either | [PGlite] "D5/L2…", "an old cached client can't…" |
| **Clock skew** (T5d, D9, L6) | No device time decides a conflict. The one place a time is compared (§8.2, for items the server never saw) uses the device clock corrected by the last known server offset, so a phone 2 h slow still keeps a walk it started after the reset | unit (§10) |
| **Two tabs** (T11, D1) | §1.2 and §5.3 | e2e (§10) |
| **Invalid or oversize item** (T12, D13, L11) | Refused alone with a reason; the rest of the batch lands; the item stays on the device and the person is told. Limits: 128 KB per item, 100 items and 512 KB per batch | [PGlite] "invalid items are refused one by one" |
| **Device storage full** | The local write fails: state `full`, which is loud (§5.5). Nothing is claimed as saved | unit (§10) |

---

## 5. The device: store, outbox, sync loop, tabs and state

### 5.1 Local layout (localStorage)

| Key | Holds |
|---|---|
| `rt2:<owner>:i:<item key>` | `{ v, d, b, bv, dirty, seq, rev, src, bad }`: value, deleted, base version, base value (only while dirty), dirty, first-dirty order, revision, `legacy` if imported, failure message |
| `rt2:<owner>:meta` | `{ cursor, seenReset, seq, legacyImportedAt, legacyRemoved, claim }` |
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
  lock = navigator.locks?.request("rt2:sync:" + owner, { ifAvailable: true })   // another tab syncing: return
  pull until < 500 rows (§4.2)
  for round in 1..3:
    batch = dirty, not rejected, ordered by seq; at most 100 items and 512 KB
    if empty: break
    results = rpc put_profile_items(batch, seenReset)
    if a result is "reset": pull, apply the reset, continue
    apply each result (§4.1), re-reading each record and comparing rev before writing it
  then flush the walk_events queue, the analytics queue, and the file-deletion queue (§8.1)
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

**On an expired session (401):** state `signed_out` ("Sign in again"). Records stay dirty.

**Server time:** a wrapper around the Supabase client's `fetch` (`createClient(…, { global: { fetch } })`) reads each response's `Date` header and keeps `serverOffset = server − device` in `meta`. Every local record also stores `t`, the device time of its first write plus the offset at that moment. Only the reset rule for items the server never saw reads it (§8.2); nothing else compares times.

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
| `saving` | a request in flight, at most 3 s after the finish | yes: after 3 s it becomes one of the states below |
| `synced` | the server confirmed | — |
| `offline` | `navigator.onLine` is false, or the fetch failed at the network | retries on `online` |
| `failed` | online, but 3 attempts (1, 4, 10 s) failed; "Try again" runs a cycle | background retries continue |
| `rejected` | the server refused the item permanently (`invalid`) | terminal; "Download it" |
| `signed_out` | 401, the session expired ("Sign in again") | until the person signs in |
| `full` | localStorage refused the write: this change may not be kept (not in the designer's table; needs words) | — |

**Per walk:** the finish card shows the state of that walk's record (dirty or clean), not the whole store. A signed-in walk still dirty 2 s after finishing gets the designer's "On this phone only" tag, and the Profile footer counts such walks. The words are the designer's. Today's `SAVED` map in `app/walk-moments.jsx` gains `offline`, `rejected`, `signed_out` and `full`.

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

**On first open of the new build** (no `rt2:<owner>:meta`):
1. Explode the local `routable-profile`, if its `owner` matches.
2. For accounts, also explode `profile_state.data`, which stays readable.
3. Union the two, and write the items with `src: legacy`, `base: null`.
4. Sync. An import that meets a conflict takes the server row (§4.3).
5. Record `legacyImportedAt` = `profile_state.updated_at`, and `legacyRemoved` = its `removed` set.

**Production shape [prod-read]:**
- 1 row, 27,116 bytes
- 12 completions (all with UUID ids), 11 custom walks, 2 favourites, 3 ranking ids, 3 `removed` entries (all `notfor:`)
- 0 lists, plans or events
- `avatarPath`

The production-shaped fixture explodes to 30 items: walk 12, custom 11, fav 2, ranking 1, setting 1, notfor 3 [PGlite].

### 6.3 Dual-read window and old cached clients

There is no service worker [code], so "old clients" are open tabs and home-screen apps still holding the old bundle in memory. Until they reload, they read and write `profile_state` as today.

**What new clients do:**
- On each open (and on foreground), read `profile_state.updated_at`. It is now the server's clock (guard trigger).
- If it is newer than `legacyImportedAt`, an old client wrote, so import again:
  - Items the server lacks are created.
  - Ids newly in `removed` since `legacyRemoved` become deletes of live items.
- New clients never write `profile_state`.

**What old clients can and can't do:**
- An old tab's additions are picked up within one open.
- An old tab's re-add after a delete stays broken inside that tab (D2) until it reloads.
- After a history reset in the new build, old clients can't write the backup at all (guard trigger, [PGlite]). They see the existing error path with "Reload Routable to keep saving your walks."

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

### 6.5 Stages and rollback

| Stage | Gate to enter | What changes | Rollback |
|---|---|---|---|
| 0. Schema | user approval | `m1` applied: new table, functions, two triggers on existing tables (`profile_state` guard, Storage policies) | Before any client uses it: `drop` statements in §11, step 4. Nothing is lost, because nothing has written |
| 1. New client | step 0 verified | New clients read and write items and import the legacy row. Old tabs write the legacy row until reload | Redeploy the previous build. It reads `profile_state`, which still holds everything up to stage 1 plus old-tab writes. Walks recorded in between live in `profile_items` and come back on roll-forward. Nothing is deleted |
| 2. Legacy read-only | ≥14 days with no `profile_state` writes (`select max(updated_at) from public.profile_state`, server clock) | `revoke insert, update on public.profile_state from authenticated;` (select stays for the import, delete for the reset) | `grant insert, update on public.profile_state to authenticated;` |
| 3. Drop | 90 days after stage 1, and ≥30 days with no legacy writes | Export, then drop the table, the guard and the client import code | From the export only. Destructive: needs its own approval |

**Two rollback rules:**
- **Rolling back the client keeps the guard trigger.** For an account that reset in the new build, the old build then can't write. That is a handful of people at most, they get a clear error, and the alternative (old history written back into the backup and re-imported) breaks the deletion promise.
- **Dropping `profile_items` after stage 1 destroys data.** It needs an export first and its own approval.

---

## 7. Guest → account

### 7.1 A new account: keep the user id (`updateUser`)

This applies when a guest with an anonymous session creates an account. It is the Supabase convert flow, fetched 19 Dec:
1. `updateUser({ email })` sends a confirmation link. The user stays anonymous until the link is clicked.
2. After confirmation, `updateUser({ password })`.
3. Refresh the session.

**Why:** the user id never changes, so every server row stays theirs: `walk_events`, `activities` with stops and photo rows, Storage paths under `<uid>/…`, and items if guests sync. This fixes D12 and L8 for new accounts with no data movement at all.

**`signUp()` stays only for a visitor with no anonymous session** (who has no server rows). Their local guest items move into the new account automatically: a new account keeps everything (decided).

**Errors:**
- An `email_exists` (422) means "you already have an account". It routes to the sign-in path (§7.2) with the email filled in.
- The confirmation email uses the project's "Change email address" template, which must read sensibly for a guest. Template text is an Auth setting: approval in §11.

### 7.2 An existing account: see what would move, then choose (decided: 3B)

This applies when a guest signs in to an account that already has walks.

**Keeping the guest's identity on this browser.** Before signing in to the account, the device copies the guest's Supabase session (its refresh token) into `rt2:guest:session`. After signing out, `setSession` restores it. So:
- the browser's guest stays one guest, with one anonymous user
- a guest whose walks were left on this browser can still bring them at a later sign-in (the designer's "the step returns at the next sign-in")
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

      If `saved`, it also moves the other items and the saved outings; a planned name that clashes gets ` (guest xxxx)` instead of failing. It moves the guest's `analytics_events`, because it is the same person. What wasn't chosen stays with the guest.
   3. Move the chosen local items from `rt2:guest` into the account's namespace as creates. On a clash, the account's value wins for plans, ranking and settings, and flags union. Then push.
4. **Leave:** nothing moves. The walks stay with this browser's guest, hidden while signed in, and the step returns at the next sign-in.
5. **Retries and double taps:** the redeem is an outbox entry. Redeeming a token again is a no-op that returns `{"already": true}`; another account is refused. The local move writes creates, so repeating it changes nothing.

**[PGlite] results:**
- Moving everything moved `{"items":1,"activities":2,"walk_events":1}`.
- A chosen subset moved only that walk, its log, its logged walk and its memory. The other walk, the favourite and the saved outing stayed with the guest, and a second tap was a no-op.
- Before the claim the account couldn't read the guest's photo; after it, it could. Another guest still couldn't.
- Wrong, expired, guest-redeemed and stolen codes all failed.

**Why a definer function is acceptable here.** Supabase's anonymous-auth guide warns against definer functions that act on an anonymous user's id passed in by the client, because that would let anyone claim anyone's rows. These functions never accept a user id:
- `begin` binds the caller, and the caller must be anonymous.
- `redeem` binds the caller, which must be permanent, and finds the guest only through the hash of a secret that the guest's own session registered.

The secret is random hex, not a UUID: RFC 9562 §8 says UUIDs must not be used as security capabilities. It lives only in memory and the outbox, next to the guest's refresh token, which already grants more than the claim does.

*shortcut: if the guest's saved refresh token has expired (Supabase time-boxes sessions only if configured), the server-side rows can't be claimed; the local walks still move. Upgrade path: a support-side claim by the lead.*

### 7.3 The settled experience decisions, and what the code does

The founder adopted the designer's eight recommendations on 19 Dec. These are requirements, not options:

| Decided | What the code does |
|---|---|
| **A walk that ends early is kept, with a normal finish** | `ended_early` with what was actually walked: `visited` (stops reached), `minutes` (real time), `endStop` (the last stop reached), `endReason` (§2.2) |
| **A walk ended before the first stop, with nothing made, isn't kept in Your Boston; the End step says so first** | **Written, then discarded.** The record exists from Start, and for accounts it reaches the server then. End writes `ended_early`, `kept: false`. The owning device deletes the record (a row state with no content) when the 12 h resume window ends, so Resume works until then. A walk with a photo, find or note is always `kept: true` |
| **Sign-out clears this browser, only after checking nothing unsaved would be lost** | A cycle runs first (5 s cap). The store then lists what is still unsaved: dirty walk records by title and stop, other dirty items by count, and memories whose bytes exist only on this device. The confirm step names them. Clearing deletes `rt2:<uid>:*` and the owner's photos, finds, recent searches, company and walk session. The supabase-js `SIGNED_OUT` event, plus `storage` events, clear other tabs within 2 s (AC-13). The next person sees only `guest` (D4, T8b) |
| **A guest signing in to an existing account sees what would move, and chooses** | §7.2: idempotent, and able to move a chosen subset. A new account upgrades in place (§7.1) |
| **"Delete my walk history" removes everything, immediately and for good** | §8. No restore window: rows go in one transaction, and files are removed right after |
| **A phone offline during a delete applies it on reconnect: walks started before it go, a walk in progress stays** | §8.2, with a marker on server time |
| **Saving status stays quiet unless a walk isn't safe; "Saving…" ≤3 s; bounded retries end in `rejected`** | §5.5 |
| **Safari guests are told about the 7-day rule** | No sync change. §7.4 says exactly what is browser-only and what is on the server |

### 7.4 What a guest has, and where it is (wave-1 H3)

`SYNC_GUESTS` stays off. Anonymous users have the `authenticated` role, so the whole protocol would work for them [PGlite: guests G and H], but:
- Supabase rate-limits anonymous sign-ins to 30 per hour per IP, which a kickoff on one Wi-Fi network can hit.
- Anonymous users are not cleaned up automatically [Supabase docs].

Turning it on is the only fix for Safari's 7-day deletion (L7). It stays an open decision (§14).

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
1. `rpc('reset_walk_history')`. In one transaction it:
   - deletes every item except settings
   - deletes the walk log
   - deletes logged walks with their stops and photo rows, including claimed ones
   - deletes the walks shared with friends
   - deletes the legacy row
   - queues every photo file path (activity photos wherever they sit, and share photos) in `public.file_deletions`
   - writes the marker and returns its version R

   [PGlite] Afterwards the account holds only `reset:all` and `setting:avatarPath`. 3 files are queued: own, claimed (in the guest's folder) and a share photo. Nobody else's are.
2. Locally: delete every item except settings, set `seenReset = R`, and delete the owner's photo and find stores.
3. Remove the queued files through the Storage API (`storage.from(bucket).remove(paths)`), then `rpc('confirm_file_deletions')`. It returns how many are still waiting, and the sync loop retries until it returns 0. The policies let the person remove exactly the files queued for them, even in a former guest's folder, and nobody else's [PGlite: removed 3, others 0, waiting 0].

**Guest without a session:** delete the guest namespace only.

**On failure of step 1:** nothing is deleted, locally or on the server. The existing message ("nothing was deleted") stays true.

*Unreachable at once:* after step 1 no row points at the files, and friends' read policy for share photos requires the share row. The files themselves are gone within seconds on the deleting device, or at the next sync of any of the person's devices. Stragglers (no device ever returns) get a monthly read-only check by the lead (§11, step 13).

### 8.2 On a device that hears about it later (decided: before the delete goes, in progress stays)

When a pull returns `reset:all` with version R and server time T (`updated_at`) above `seenReset`:
- **Every item the server had before the reset goes** (base version below R), including legacy imports.
- **Every item the server never saw goes if it was started before T:**
  - walk records by `startedAt`, other items by their first write `t`
  - both on the device clock **corrected by the last known server offset** (§5.2)
- **Kept:**
  - a walk with `status: in_progress`, whatever its time
  - items started after T, re-based as creates
  - settings
- **Memories and photo bytes follow their walk.**
- Then `seenReset = R`, the push resumes, and Profile shows the one-time line with T's Boston day.

**Why the clock here does not reopen D9:**
- Conflict order never uses time.
- This one rule needs "started before" for items the server never saw. A constant skew cancels, because the offset is measured from the server's `Date` header at every sync. So a phone 2 h slow still keeps a walk started after the reset (T5d).
- A device that has never synced has no offset. It treats its items as started after T, so they are kept.
- The residual error is clock drift since the last sync (seconds) and the `Date` header's 1 s resolution.

### 8.3 Also

- **F11:** `deleteSelectedCustomWalk` deletes `activities` by name, so one deletion can hit another walk with the same title. Delete by `activityId`. A single walk's "Delete this walk" removes that walk's files through the Storage API first (the claimed-photo policies allow it while the rows exist), then the record, then the activity.
- **Download my walks first:** the export reads items, `walk_events`, and logged walks (`activities` with stops and the photo list), which today's export omits (AC-20).

---

## 9. Client changes, file by file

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
  - `moveNamespace(from, to, { walks, saved })` for the claim step (§7.2)
  - `unsaved(owner)`: dirty records with titles and stops, other dirty items by count, and memories whose bytes are only here (for the sign-out check, §7.3)
- **`lib/sync.mjs`:**
  - `createSync({ client, owner, uid, store })`: the cycle (§5.2), triggers, backoff, the Web Lock, the server-time offset from the `Date` header, and reset application (§8.2)
  - a state emitter
  - queues for `walk_events` (`upsert(…, { onConflict: "session_id,kind", ignoreDuplicates: true })`, which fixes L10), analytics, and file deletions (§8.1)
- **`lib/legacy-import.mjs`:** reads `profile_state` and the local `routable-profile`; runs the import and re-import (§6.2–6.3).
- **`lib/guest-claim.mjs`:** keeps and restores the guest session (`rt2:guest:session`); generates the token (`crypto.getRandomValues`); `begin` on a second client with the guest session; `redeem(walks, saved)`; the pending redeem in `meta.claim`; the preview from the guest namespace.

**Changed:**
- **`lib/profile-store.mjs`:**
  - `loadProfile` and `saveProfile` become `buildView(loadItems(owner))` and `writeItems(diffViews(…))`.
  - The legacy key is read only by the import.
  - `completionFor` builds a walk record and stops copying the route path for catalogue walks (D13).
- **`lib/profile-sync.mjs`:**
  - `mergeProfiles`, `pushProfile`, `pullProfile`, `withTombstone` and `remoteShape` retire. The legacy read moves to `legacy-import.mjs`.
  - `deleteHistory` calls `reset_walk_history`, then removes the queued files (§8.1).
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
  - Sign-up with an anonymous session uses `updateUser`. `email_exists` routes to sign-in.
  - Before a guest signs in, save the guest session. After sign-in, show the claim step when the guest namespace holds walks; Add runs begin → redeem → local move (§7.2).
  - Sign-out: cycle, then the unsaved check, then clear, then restore the guest session (§7.3). `onAuthStateChange('SIGNED_OUT')` clears other tabs (AC-13).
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

**Runtime today [PGlite]:**
- `test-sync` 0.70 s
- `test-interleave` 1.68 s
- `test-backfill` 0.63 s
- `test-analytics` 0.85 s

Each figure includes booting PGlite and replaying the 19 migrations.

| Test (file) | Layer, runner | Asserts | Covers |
|---|---|---|---|
| `supabase/tests/profile-items.test.mjs` (scratch `test-sync`, 48 checks) | P, `npm test` | §12.1 | T1, T2, T4, T4b, T5c, T6c, T8, T10; D2, D3, D5, D6, D7, D9, D10, D12, D13; L1–L6, L8, L11; AC-16 and AC-17 (rows and the file queue) |
| `supabase/tests/interleave.test.mjs` (4 × 90) | P, `npm test` | every pull/push order of three devices converges with nothing lost | T1, T3, T3b, T4; D6, D7; L1, L4 |
| `supabase/tests/backfill.test.mjs` (10) | P, `npm test` | §6 mapping, counts, containment, no resurrection | migration zero-loss; D13 |
| `supabase/tests/rls-check.test.mjs` | P, `npm test` | the repo's `rls-check.sql` (23 results) plus profile_items, claim and analytics isolation | T8, R1.8 |
| `supabase/tests/fake-parity.test.mjs` | P, `npm test` | the JS fake matches the SQL outcome for outcome | keeps every E test honest |
| `lib/items.test.mjs` | U, `npm test` | `merge3` per kind; round trip `explodeLegacy(buildView(x)) = x`; random view edits diff and apply exactly; seeded random operations on three simulated devices converge with no lost id | T3, T4, T4b, T4c, T4d; D2, D3, D7, D10; L3–L5 |
| `lib/item-store.test.mjs` | U, `npm test` | per-owner isolation; revision check merges a stale tab's write; quota gives `full`; `moveNamespace` for all, a subset, and Leave; `unsaved()` names dirty walks and device-only photos | D1, D4 (unit), T6, T8b (unit), T12; AC-10, AC-15 |
| `lib/sync.test.mjs` | U, `npm test` | the cycle against the fake: offline at open then online syncs with no reload; `saving` ≤3 s; attempts at 1, 4 and 10 s then `failed`; `rejected` is terminal; `signed_out` on 401; every outcome of §4.1; reset on reconnect removes items started before T (one never synced), keeps one started after and a walk in progress, also with a 2 h slow clock; pending redeem and file-deletion retries | T5, T5b, T5c, T5d; D5, D8, D9; L2, L6, L10; AC-19, AC-21 |
| `lib/walk-session.test.mjs` (extend) | U, `npm test` | record lifecycle: start, arrival, end early (`visited`, `minutes`, `endStop`), resume on the same record, closed as `ended_early` after 12 h by the owning device only; zero stops and nothing made is `kept: false` and purged after the window; with a photo it is kept | T9; L9; AC-4, AC-5, AC-6, AC-7 |
| `lib/legacy-import.test.mjs` | U, `npm test` | re-import after an old-tab write; newly removed ids become deletes; an import never merges | dual-read window |
| `e2e/sync.spec.mjs` | E, `npm run e2e` | two contexts: T1 (both save, both see both), T2 (foreground shows the other's heart within 3 s), T4/T4b, T5/T5b (route fails at load, then recovers; finish card honest meanwhile), T5c, T7 | D2, D5, D6, D8 |
| `e2e/tabs.spec.mjs` | E | one context, two pages: finish in A, change B while stale, reload: the walk is kept | T11, D1 |
| `e2e/guest-account.spec.mjs` | E | a guest with 2 walks signs in to an account with 1, sees the claim step, chooses Add: 3 on both devices (T6, AC-15); Leave keeps them under the guest and the step returns; a double-tapped Add moves once (AC-16); a new account keeps its user id and walks (AC-14); A signs out (unsaved walk named first, AC-10), a guest walks, B signs in: the guest sees none of A's, and A's never reach B (T6b, T8b, AC-9); a second tab clears within 2 s (AC-13) | D4, D12; L8 |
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
| 2 | Add to the repo | `supabase/migrations/<stamp>_profile_items.sql` (§3) and `<stamp>_analytics_events.sql` (companion), each stamped later than `20261219182153` (the latest production version), the `supabase/tests/` suites, and `@electric-sql/pglite` as a devDependency pinned to 0.3.x (the PG17 line; confirm with `select version()` after install, otherwise keep 0.6.x and the PG17 audit in §12.4) | `npm test` runs the SQL | revert the commit | user (package download; commit) |
| 3 | Production dry run | `begin;` + the migration body without its own `begin;`/`commit;` + the checks below + `rollback;` then `select to_regclass('public.profile_items') is null as left_nothing;` | Proves it applies on the real 17.12 schema and grants. Takes brief locks: `profile_state` (trigger), `storage.objects` (policies), `activity_photos` (index), each for milliseconds | rollback is built in | lead (allowed: `BEGIN … ROLLBACK` leaving nothing) |
| 4 | Apply | MCP `apply_migration` for `profile_items`, then `analytics_events`; rename the repo files to the stamped versions in the same commit | Stage 0 | Before any client writes: `drop function public.put_profile_items(jsonb,bigint), public.reset_walk_history(), public.confirm_file_deletions(), public.begin_guest_claim(text), public.redeem_guest_claim(text,uuid[],boolean), private.profile_items_stamp(), private.profile_state_guard() cascade; drop policy "Read claimed activity photos" on storage.objects; drop policy "Delete claimed activity photos" on storage.objects; drop policy "Read queued files" on storage.objects; drop policy "Delete queued files" on storage.objects; drop table public.profile_items, public.file_deletions, private.guest_claims; drop sequence private.profile_item_version; drop index public.activity_photos_storage_path_idx;` | user |
| 5 | Verify, read-only | `rls-check.sql` (it rolls back by itself) + `get_advisors(security)` + `select has_function_privilege('anon','public.put_profile_items(jsonb,bigint)','execute');` (false) + `select relrowsecurity from pg_class where oid = 'public.profile_items'::regclass;` (true) | — | — | none |
| 6 | Deploy the client | `npm test && npm run e2e && npm run build`, then the lead's usual `wrangler` deploy | Stage 1. The one existing account imports on its next open | redeploy the previous build (§6.5) | user (deploy) |
| 7 | Import check, read-only | the two §6.4 queries | 0 missing ids; counts ≥ legacy | — | none |
| 8 | Two-device check | the founder's phone and laptop: T7 (a walk appears within 3 s of foreground), T4b, T5b in airplane mode, T11 | — | — | the founder runs it |
| 9 | Auth email check | Dashboard → Auth → Email templates → "Change email address": read it as a guest converting. Supabase's built-in sender has a low hourly limit; check it before a group event | — | — | user (Auth setting, if changed) |
| 10 | Stage 2 | `revoke insert, update on public.profile_state from authenticated;` | Old clients can no longer write the backup | `grant insert, update on public.profile_state to authenticated;` | user |
| 11 | Stage 3 | export `select user_id, data, updated_at from public.profile_state` to a file the founder keeps, then `drop trigger profile_state_guard on public.profile_state; drop function private.profile_state_guard(); drop table public.profile_state;` | Ends the window | from the export only | user (destructive) |
| 12 | Optional: anonymous-user cleanup | `delete from auth.users u where u.is_anonymous and u.created_at < now() - interval '90 days' and not exists (select 1 from public.walk_events w where w.user_id = u.id and w.on_date > current_date - 90) and not exists (select 1 from public.activities a where a.user_id = u.id) and u.id not in (select guest_id from private.guest_claims where claimed_by is null);` (Supabase's documented pattern, narrowed: a browser's guest now persists across sign-ins (§7.2), so only guests idle for 90 days with no logged walks go). Today: 54 anonymous users, 0 older than 30 days [prod-read] | Removes abandoned guests and their walk logs | none (destructive) | user |
| 13 | Monthly, read-only | `select count(*), min(queued_on) from public.file_deletions;`. Files still queued after 30 days belong to people whose devices never returned; the lead removes them with the service role (Storage API) after approval | — | — | none (the removal: user) |

**Checks inside the step 3 dry run (before `rollback`):**

```sql
select to_regclass('public.profile_items') is not null as table_ok,
  has_function_privilege('authenticated', 'public.put_profile_items(jsonb, bigint)', 'execute') as put_ok,
  not has_function_privilege('anon', 'public.put_profile_items(jsonb, bigint)', 'execute') as anon_denied,
  not has_table_privilege('authenticated', 'public.profile_items', 'delete') as no_delete,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'profile_items') = 3 as policies_ok,
  (select count(*) from pg_trigger where tgname in ('profile_items_stamp', 'profile_state_guard')) = 2 as triggers_ok,
  (select count(*) from pg_policies where schemaname = 'storage' and policyname in
    ('Read claimed activity photos', 'Delete claimed activity photos', 'Read queued files', 'Delete queued files')) = 4 as storage_ok;
```

---

## 12. Validation results

### 12.1 `test-sync` [PGlite]: 48/48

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
  - an old cached client can't write deleted history back into the legacy row ("Reload Routable to keep saving your walks.")
  - a second reset gets a newer marker
  - legacy `updated_at` is the server's clock
- **Claim:**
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
  - it queues every photo file: own, claimed (in the guest's folder) and share photos, and nobody else's
  - the person removes exactly their queued files, even in the guest's folder; others can't; confirming empties the queue ("others 0; removed 3; waiting 0")
- **Regression:** `supabase/tests/rls-check.sql` after m1 gives 23 results, all as wanted (18 counted lines plus 5 allow/deny lines)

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
- 54 anonymous users, 0 older than 30 days
- last `profile_state` write: 2026-12-19

**PG17 audit:** the scratch PGlite is 0.6.3, which reports PostgreSQL 19. The SQL uses only features available in 17 or earlier:
- `sha256()` (11)
- `gen_random_uuid()` (13)
- advisory locks
- `jsonb_to_recordset`, `jsonb_each`
- plpgsql exception blocks
- `security invoker` functions
- `set_config`
- policies, partial indexes

The analytics test reads the event id with `uuid_extract_timestamp`, also 17.

---

## 13. Effort and risks

**Effort, sync** (one engineer): about 12–14 days.

| Work | Days |
|---|---|
| Migration and suites moved into the repo (mostly done in scratch) | 1 |
| `items`, `item-store`, adapter and the property tests | 3 |
| `sync` loop, states and queues | 2 |
| Walk record (R7) wiring and memories | 1.5 |
| Guest flows (`updateUser`, the claim step with a chosen subset, the sign-out check) | 2 |
| The full delete (files queue, export with logged walks) | 0.5 |
| Legacy import and re-import | 1 |
| Fake backend, parity test and e2e specs | 2 |
| Rollout steps with the lead | 0.5 |

**Risks:**
1. **The adapter misses a field.** A field missing from `explodeLegacy` or `buildView` silently doesn't sync. *Mitigation:* the round-trip and random-edit property tests (§10), and an `unknown key → setting:` fallback so nothing is dropped.
2. **Lock behaviour under real concurrency is untested.** PGlite has one connection, and the production dry run is one transaction. The design needs only per-account ordering, and per-account traffic is a person's own devices, so contention is low. *Mitigation:* the cursor invariant also has a client-side safety net. A full pull from cursor 0 runs once a week; it is one request and repairs anything a skipped row could have missed.
3. **localStorage limits:** about 5 MB, with photos first in line. Safari also deletes a guest's storage after 7 days without a visit (L7). *Mitigation:* the `full` state is loud; `SYNC_GUESTS` and IndexedDB for photo bytes are follow-ups and decisions.
4. **Old in-memory clients** (home-screen apps on iOS) may live for days. *Mitigation:* the dual-read window, the guard trigger, and stage 2 waits for 14 quiet days.
5. **Email limits on conversion.** Supabase's built-in sender is rate-limited; a group sign-up event could hit it. *Mitigation:* check before the event (§11, step 9). Custom SMTP is a separate decision.
6. **PGlite version drift** (§12.4). *Mitigation:* pin 0.3.x, plus the production dry run.
7. **Two triggers on existing tables** (`profile_state`) and policies on `storage.objects` are the only changes that touch today's app. *Mitigation:* the guard fires only for accounts with a reset marker, and the Storage policies only widen reading and deleting to files whose rows the person owns, or that were queued for them.
8. **File removal depends on the person's devices.** If every device is lost right after a delete, files stay in Storage (unreachable through the app) until the lead's monthly check (§11, step 13).
9. **The saved guest session** (§7.2) keeps a second refresh token in the browser while someone is signed in. It is the browser guest's own token, it is cleared with the guest namespace, and it grants nothing over the account.

---

## 14. Decisions for the user

The founder's eight experience decisions (the designer's §0 and §12, adopted 19 Dec) are settled and built into §2.2, §5.5, §7 and §8, so they are not listed here. What remains, one line each:

1. **`SYNC_GUESTS`:** sync guests' items under their anonymous user, so Safari's 7-day deletion can't take them, at the cost of anonymous sessions for more visitors? (Recommended: not for P0; revisit with the pilot's guest numbers.)
2. **`walk_events`:** stop writing it once analytics is verified? Walk records and analytics supersede it, and guests would no longer need an anonymous session at walk start.
3. **`interrupted` (lead):** drop it from the walk status CHECK, since the designer's flow never writes it (§1.4)? Keeping it costs nothing.
4. **PGlite:** approve adding it as a devDependency (a package download), pinned to 0.3.x.
5. **Apply and deploy:** approve applying the two migrations (§11, step 4), the deploy (step 6), and the sign-up change to `updateUser` with a check of its email template (step 9).
6. **The legacy backup:** approve stage 2 (revoke legacy writes, after 14 quiet days) and later stage 3 (export and drop).
7. **Anonymous-user cleanup** (§11, step 12): now, later or never.
8. **Leftover photo files** (§11, step 13): approve the lead removing queued files older than 30 days with the service role.
9. **Email before group events:** check Supabase's built-in sender limit, or approve custom SMTP, before a sign-up event.
10. **Follow-up, not P0:** IndexedDB for photo bytes.

The analytics decisions are listed in the companion spec, §9.
