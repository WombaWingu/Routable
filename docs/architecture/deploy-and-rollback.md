# Going live, and going back

**Every step here needs the founder's yes.** A push or merge to `main` on GitHub publishes ontheway.one by itself in about 90 seconds. The repository is public.

## The app

```bash
git fetch origin && git log --oneline origin/main..HEAD
```

1. Read that list: it's what everyone will be able to see. Look for keys and personal details.
2. Run everything: `npm test`, `npm run e2e`, `npm run test:pg17`, `npm run build`. The build refuses to go out with our own places in it unless they're meant to be ([places.md](places.md), `scripts/places/release.mjs`).
3. Push the tested commit:

```bash
git push origin HEAD:main
```

4. Wait a minute after the new version shows up. On 22 December a page opened within seconds of the switch stayed blank; 20 of 20 opened right after that. The likely cause is files from two versions at once, not confirmed; a reload would fix that.
5. Check: ontheway.one opens; its files match the build; Welcome, Map, Feed and Settings open signed out.
6. Write the version in `PROGRESS.md` (`npx wrangler@4 deployments list`).

**Go back:** `npx wrangler@4 rollback <version id>`. Live now: the newest in `npx wrangler@4 deployments list` (25 December, Op 108). The one before: `4d5d20c8-ced8-41db-89c1-31ec00f7e6fd` (without lights for the places people add themselves, and with bare ground past the city line), then `972d7220-a788-4337-8a70-a14bbcd4bdef` (without your Boston as lights, places on the map and walks before an event), then `2a1a05ee-7928-461f-89bb-1a99d71e03db` (the same app; only the walk to the Snowport market has no end there), then `d183d364-dc10-4dda-8ae8-893cd9124899`, then `7e362f0e-7b7b-4462-937c-b89981de43a0`, then `ee30b609-3967-43f7-bffc-0c64f9b8268b` (the same app as that, except what it knows about Harvard Bridge), then `5d5a561f-84c4-4a64-9ec7-5b41441490e2`, then `ee15a3b2-77e4-48e0-9678-287d8e248433`. The next push publishes again, so revert the commit too.

**Going back to `4d5d20c8`** loses nothing. A place somebody put on their map keeps its spot inside the walk; that version doesn't read it, and lists the place under "Not on the map" again.

**Going back to `972d7220`** (before your Boston as lights, places on the map and walks before an event, live since 25 December) loses nothing. The map of lights keeps nothing of its own. A walk somebody put together with places from our list stays, with the names and positions of its stops. A walk kept for an event forgets the event's news. **To switch off one part only,** take its line out of `.env.production` and push.

**Going back to `d183d364`** (before the moment for a new neighborhood, live since 24 December, 19:09 UTC) loses nothing: what the phone remembers of the map in Me is simply not read, and the pictures stand on the walks again.

**Going back past `feat/motion`** (live since 24 December, 16:44 UTC) to `7e362f0e` loses nothing. A suggested walk saved meanwhile shows and opens there as one of your own (tried with that version's code). The times Op 102 saves with what you give and take back are carried along unread. The thirteen faults it mended come back.

**Going back past `feat/personal`** (live since 23 December, 01:55 UTC) to `5d5a561f` loses nothing. What people said they like stays in their profile; that version doesn't use or show it.

**Going back past `feat/convergence`** (live since 23 December) to `ee15a3b2` loses nothing and hides nothing, while its three new switches are off: it saves nothing the older version doesn't know, and asks the database for nothing new.

**Going back past `feat/foundation`** (live since 22 December) loses nothing, but the old version **won't show** two things until you go forward again:

- **Photos and finds from the way, recent searches and "walking with" of people who are signed in.** The new version keeps them per account, under keys the old one doesn't read. They stay in the browser. Delete my walk history on the old version doesn't reach them.
- **A copy set aside for another account in the same browser.** It waits there for that person.

A walk ended early on the new version shows on the old one as a "0 mi route", because the old one has no such thing. So prefer a fix over going back, unless the app doesn't open.

## A backup we know we can restore

The project is on Supabase's free plan, which keeps no backup. Supabase's own export (`supabase db dump`) needs Docker, which this Mac doesn't have, and an export nobody has restored isn't a backup. So we have our own tool, `supabase/pg17/backup.mjs`. It reads everything in one moment, writes a file only you can open, restores it into a real Postgres 17 on this Mac, and compares every table. If one row differs, it says so.

**The founder runs it, because it needs the database password** (the one set when the project was made, not the Supabase login; Database › Settings sets a new one, and the app doesn't use it). Once: `npm --prefix supabase/pg17 ci --ignore-scripts`, and Supabase's certificate, `prod-ca-2021.crt`, in Downloads (Database › Settings › SSL). Then, from the project's folder. The password is gone when the command ends:

```bash
(read -rs "PGPASSWORD?Type or paste the database password, then press Return (nothing shows as you type): " && echo "\nGot it." && export PGPASSWORD PGHOST=db.<project id>.supabase.co PGUSER=postgres PGSSLROOTCERT=~/Downloads/prod-ca-2021.crt && node supabase/pg17/backup.mjs save)
```

That address needs IPv6. On a network without it, take host and user from Connect › Session pooler (`postgres.<project id>`).

It ends with "every row the same", or the file can't be relied on. Then rehearse the whole waiting release on that copy. Nothing leaves the Mac:

```bash
node supabase/pg17/backup.mjs rehearse ~/ontheway-backups/<file>
```

Every line must say `ok`: each database change applies and touches nobody's rows; every account opens the new version with nothing missing; a second device sees the same; an old tab can't save the old way; going back works; going forward again loses nothing.

**If something is lost later** (`compare` and `put-back` ask the live database, so they need the password: the same line as `save`, with the other command at its end)**:**

| What happened | Do |
|---|---|
| Not sure | `backup.mjs compare <file>` lists the tables that aren't as they were. It only reads |
| Rows are gone | `backup.mjs put-back <file> public.profile_state` says how many; add `--write` to put them back. It never changes a row that's there, and refuses if one would point at nothing. Name every table the rows hang on. **It would also bring back what people deleted on purpose**, so only for tables and moments you're sure of |
| Rows were changed | Restore on this Mac, look, and mend by hand. No automatic way: what's there now may be newer |
| The whole project is gone | The paid plan's own backup. Rebuilding a new project from our file hasn't been tried |

**In the file:** walks, words, emails and password hashes. Keep it off GitHub and shared drives; delete it when the release has settled. **Not in it:** photo files (no Supabase backup has them, on any plan) and sign-in sessions, so a guest can't be brought back.

**Tried:** all of it, on Postgres 17 with made-up people (`supabase/pg17/release.pg17.mjs`), and on 22 December production's 29 tables had exactly the shape our files make. **On production, 22 December:** the founder saved it (34 tables, 569 rows, every row the same after restoring), and the rehearsal on that copy said `ok` on all 14 lines. **Not tried:** putting rows back into production, or rebuilding a new project from the file.

## The database: four changes wait

None is applied. The first three don't depend on each other; the fourth needs the third.

| Order | File | What people notice | Needs |
|---|---|---|---|
| 1 | `20261222120000_catalogue_limits.sql` | "Walked by" drops on 6 walks, 13 in all, because guests stop counting | Nothing |
| 2 | `20261219190100_analytics_events.sql` | Nothing until usage data is switched on | Nothing |
| 3 | `20261219190000_profile_items.sql` | Nothing until the sync version is live | Then the sync release, below |
| 4 | `20261222130000_journey_photos.sql` | Nothing until photo keeping is switched on | Number 3, live and settled |

### For each one

1. **Back up first, and rehearse on the copy.** The next section. No change goes in without a backup that has been restored the same day.
2. **Rehearse on production, undone.** Run the file's body, without its own `begin;` and `commit;`, between `begin;` and `rollback;`, with the checks below before the rollback. Files 2 and 3 passed this on 20 December; repeat it on the day.
3. **Apply** with Supabase's `apply_migration`. It gives the file its own number: rename ours to match, in the same commit.
4. **Check:** `supabase/tests/rls-check.sql` (undoes itself), Supabase's security advisor, and the row counts of `auth.users`, `activities`, `walk_shares` and `profile_state`, the same as before.

### 1. Catalogue limits

Check, before the rollback and again after applying:

```sql
select (select count(*) from pg_constraint where conname = 'places_google_place_id_shape') = 1 as shape_ok,
  (select count(*) from pg_trigger where tgname = 'limit_places') = 1 as limit_ok,
  (select count(*) from pg_indexes where indexname = 'walk_shares_activity_idx') = 1 as index_ok,
  (select count(*) from public.places) as places, (select sum(completed_users) from public.popular_routes) as walked_by;
```

Go back:

```sql
alter table public.places drop constraint places_google_place_id_shape;
drop trigger limit_places on public.places;
drop index public.walk_shares_activity_idx;
```

and run the function `private.refresh_shared_route_completions` again as it is in `20261122115703_track_shared_route_completions.sql`. No row is lost either way: counts are worked out from the walks.

### 2. Usage data

Checks and undo: `docs/designs/2026-12-19-p0-analytics-foundation.md` §10. Then see [usage-data.md](../operations/usage-data.md) before switching it on.

### 3. The sync release

The biggest change waiting, and the one that fixes the most: two phones at once, a guest's photos, deletes. Full steps: `docs/designs/2026-12-19-p0-sync-foundation.md` §11.

1. Apply `profile_items`. Nothing uses it yet.
2. In one sitting: put `NEXT_PUBLIC_ITEM_SYNC=on` in `.env.production`, push, and when it's live stop the old way of saving:

```sql
revoke insert, update on public.profile_state from authenticated;
```

   Between the push and this line, an old tab could still save the old way. It would be brought over at that person's next open.
3. Check that nothing is missing: `supabase/tests/import-check.sql` lists only people who haven't opened the new version yet. Then the founder's two devices ([beta.md](../operations/beta.md), steps 13 and 14).

Go back: the app first (`wrangler rollback`), then

```sql
grant insert, update on public.profile_state to authenticated;
```

What was saved while the new version was live stays in `profile_items`, which the old version doesn't read. Each browser turns its own copy back into the old profile when it next opens the app ([sync.md](sync.md)); until then, what only it had is missing elsewhere, and what was deleted on it is back. **So go back within hours or not at all**; after that, fix forward. The old copies stay for 90 days.

### 4. Keeping walk photos

What it is: [photos.md](photos.md). A later release than sync, never the same day: if something goes wrong, it should be clear which one did it.

1. Say yes to the privacy text first (`docs/legal/privacy.md`, "Photos"): this is the first time photos from a walk leave the browser.
2. Apply `journey_photos`. Check:

```sql
select (select count(*) from pg_trigger where tgname = 'profile_items_forget_memories') = 1 as trigger_ok,
  (select count(*) from pg_policies where policyname = 'Room for more photos' and permissive = 'RESTRICTIVE') = 1 as limit_ok,
  (select count(*) from storage.objects where bucket_id = 'activity-photos') as files;
```

3. Put `NEXT_PUBLIC_KEEP_PHOTOS=on` beside `NEXT_PUBLIC_ITEM_SYNC=on` in `.env.production` and push.
4. On two of the founder's devices: keep a photo on one, see it on the other, delete it there, see it gone from the first and from the `files` count above.

Go back: take the switch out and push. Nothing is lost: kept photos stay in the account, unseen, and each browser still shows its own. **Leave the database change in:** it's what removes a photo's file when its walk is deleted.

## Never

- Apply a file that hasn't been rehearsed the same day.
- Run test scripts against production: they make real users. Browser tests block Supabase for this reason.
- `wrangler deploy` from a worktree: it has no `.env.local`, so the site would go out without its keys.
