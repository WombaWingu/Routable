# Going live, and going back

**Every step here needs the founder's yes.** A push or merge to `main` on GitHub publishes ontheway.one by itself in about 90 seconds. The repository is public.

## The app

```bash
git fetch origin && git log --oneline origin/main..HEAD
```

1. Read that list: it's what everyone will be able to see. Look for keys and personal details.
2. Run everything: `npm test`, `npm run e2e`, `npm run test:pg17`, `npm run build`.
3. Push the tested commit:

```bash
git push origin HEAD:main
```

4. Wait a minute after the new version shows up. On 22 December a page opened within seconds of the switch stayed blank; 20 of 20 opened right after that. The likely cause is files from two versions at once, not confirmed; a reload would fix that.
5. Check: ontheway.one opens; its files match the build; Welcome, Map, Feed and Settings open signed out.
6. Write the version in `PROGRESS.md` (`npx wrangler@4 deployments list`).

**Go back:** `npx wrangler@4 rollback <version id>`. Live now: `ee15a3b2-77e4-48e0-9678-287d8e248433`. The one before: `6830c9c8-4ae2-4697-890d-f8d96ccffeb0`. The next push publishes again, so revert the commit too.

**Going back past `feat/foundation`** (live since 22 December) loses nothing, but the old version **won't show** two things until you go forward again:

- **Photos and finds from the way, recent searches and "walking with" of people who are signed in.** The new version keeps them per account, under keys the old one doesn't read. They stay in the browser. Delete my walk history on the old version doesn't reach them.
- **A copy set aside for another account in the same browser.** It waits there for that person.

A walk ended early on the new version shows on the old one as a "0 mi route", because the old one has no such thing. So prefer a fix over going back, unless the app doesn't open.

## The database: four changes wait

None is applied. The first three don't depend on each other; the fourth needs the third.

| Order | File | What people notice | Needs |
|---|---|---|---|
| 1 | `20261222120000_catalogue_limits.sql` | "Walked by" drops on 6 walks, 13 in all, because guests stop counting | Nothing |
| 2 | `20261219190100_analytics_events.sql` | Nothing until usage data is switched on | Nothing |
| 3 | `20261219190000_profile_items.sql` | Nothing until the sync version is live | Then the sync release, below |
| 4 | `20261222130000_journey_photos.sql` | Nothing until photo keeping is switched on | Number 3, live and settled |

### For each one

1. **Back up first.** The project is on Supabase's free plan, which has no backup we can restore. Export the tables to a file you keep. The simplest is one command, run by the founder, because it needs the database password. **Not tried here.** Afterwards, search the file for `profile_state` and `auth` to see that both are in it.

```bash
npx supabase@3 db dump --remote=<project id> --data-only --use-copy -f ~/ontheway-backup-$(date +%F).sql
```

   It doesn't include photo files (no Supabase backup does, on any plan), and it holds people's private data: keep it off GitHub, delete it when it's no longer needed.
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
3. Check that nothing is missing: the two queries in §6.4 of the design. Then the founder's two devices ([beta.md](../operations/beta.md), steps 13 and 14).

Go back: the app first (`wrangler rollback`), then

```sql
grant insert, update on public.profile_state to authenticated;
```

What was saved while the new version was live stays in `profile_items` and in each browser, but the old version doesn't read it. **So go back within hours or not at all**; after that, fix forward. The old copies stay for 90 days.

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
