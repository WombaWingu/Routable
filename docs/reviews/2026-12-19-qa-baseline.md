# QA baseline, P0 wave 1 (19 December 2026)

Quality engineer, read-only on product code. Branch `feat/phase1-engagement` at `2bc9d9f`. Every result says how it was obtained: **unit** (node --test), **e2e mock** (Playwright, mock Google, Supabase aborted), **ad hoc mock** (a Playwright or node script in the session scratchpad, not a repo spec), **production DB, rolled back** (one transaction that ends in an error, with before/after row counts), **curl of the live site** (static files only, no browser, so no Google calls). Nothing here was run on a physical device, by a human, or against live Google.

## 1. Summary for `PROGRESS.md`

| ID | Status | Evidence (this report) |
|---|---|---|
| Tests | Verified | `npm test` 269/269 + hooks 6/6 (0.6 s). `npm run e2e` 47/47, 0 flaky, 33.2 s (the register's "46/46" is out of date by one test). Build passes (Next 16.2.9, webpack, 7 static routes). |
| R1.5 Deployment version | **Verified** (curl + local builds) | Live = the product code of `b3b531f` (identical to `d5ad729`, `f5cf079`, `2bc9d9f`, which change no product files); not `ceb6916` or earlier. All 37 hashed JS/CSS files on live are byte-identical to a local build of `2bc9d9f`; the live `index.html` is byte-identical to the local `out/` written 19 Dec 11:04. The Cloudflare version id (`f961c994`) can't be seen with curl and stays a claim. |
| R1.7 Concurrency-safe persistence | Partial, **9 defects reproduced** | Unit replays of the real `lib/profile-sync.mjs` (section 6). Lost update, delete-history race, undo-after-delete lost forever, removed events coming back, list edits lost, two-tab guest loss (ad hoc mock e2e), sign-out leak. |
| R1.8 User isolation | **Verified at database level** (production DB, rolled back) | 28/28 as wanted: the existing `supabase/tests/rls-check.sql` (23) plus 5 new cases for `profile_state` and `walk_events` (another user can't delete, upsert over or update them). 0 rows left behind. These two rolled-back checks ran **before** the lead's note that the SQL guard hadn't loaded for this wave. Since then production has had SELECTs only; future write checks go to PGlite (section 7). Isolation on the device is **not** met: one browser keeps one profile across accounts (D4). |
| R1.8 Two devices | Unit only | Real-account procedure in section 8, waiting for approval. |
| R2.3 Cost per journey | Partial | Budget spec (mock) plus ad hoc mock runs for repeat visit, share link and planning. Not covered: creating a share link, the third planned stop, the feed with real friends. No billing reconciliation. |
| R2.4 Performance | Partial, **mock** | First-load JS for `/` is 318 kB gzip for modern browsers (358 kB only if you count the `noModule` polyfills, which they don't download). three.js: 151 kB gzip, lazy. Slow 4G, mock build: welcome card at 4.9 s, first map tile at 6.8 to 7.8 s cold; 0.7 to 0.8 s warm. Not a phone. |

## 2. Suites

| Command | Result | Duration |
|---|---|---|
| `npm test` | 269 pass, 0 fail (lib) + 6 pass (hooks) | 0.61 s wall |
| `npm run e2e` (reuses the founder's mock dev server on :3000) | 47 pass, 0 fail, 0 flaky, 0 skipped. By file: a11y 12, walk 7, finish 6, plan 6, budget 5, share 3, narrow 2, surfaces 2, banner 1, next-up 1, places 1, shots 1 | 33.2 s |
| `npx playwright test e2e/budget.spec.mjs`, twice | 5/5 both times, identical counts | 25.8 s, 26.4 s |
| `NEXT_DIST_DIR=.next-prod npm run build` | exit 0 | 5.6 s (webpack cache warm) |

**Hygiene defect D11 (low):** `npm run e2e` rewrites 18 tracked screenshots in `docs/reviews/shots/` (`narrow`, `next-up`, `places`, `shots` and `surfaces` specs write there), so every run leaves the tree dirty. I restored them with `git checkout -- docs/reviews/shots/`. Fix: write to `test-results/` unless an env var asks for review shots.

**Build-folder note:** with `output: "export"`, Next 16 treats a custom `distDir` as the *export* folder. So `NEXT_DIST_DIR=.next-prod` puts the static site in `.next-prod/` (and leaves the deploy folder `out/` untouched), but the build's own files still go to `.next/`. The dev server was not disturbed: Next 16 dev uses `.next/dev/`, and :3000 answered 200 throughout. `.next-prod/` now holds a fresh live-config build of `2bc9d9f` (chunk names identical to live).

## 3. Bundle and performance

All sizes from the live-config build of `2bc9d9f`, which is byte-identical to the deployed bundle (section 4). gzip -9 unless marked "live" (measured transfer from Cloudflare).

| What | Size | Note |
|---|---|---|
| `/` first-load JS, 13 scripts | 357.6 kB gz (1,119.8 kB raw) | This is the "358 KB" claim. It includes `polyfills` (39.4 kB gz), which has `noModule` and isn't downloaded by modern browsers |
| `/` first-load JS, modern browsers | **318.2 kB gz**; live: 317.2 kB br, 318.9 kB gzip | Largest: app page 93.8 kB, React DOM 62.8 kB, 60.8 kB shared chunk |
| `/` CSS | 29.3 kB gz (167 kB raw) | Render-blocking |
| `/_not-found` | 125.7 kB gz | |
| three.js chunk (`b536a0f1…`) | **150.9 kB gz** (608.6 kB raw); live 152.7 kB br | Plus 3.9 kB for vanta. Lazy: after the welcome card is up, never under Save-Data. It **is** loaded under reduced motion, to draw one still frame |
| supabase-js (lazy) | about 66 kB gz in 2 chunks | On the path to the welcome card: the session check waits for it |

The claims check out: 358 kB (counting polyfills) and three.js at 151 kB.

**Load timing (mock).** Mock build (`NEXT_PUBLIC_GOOGLE_MODE=mock`, live config otherwise) served on 127.0.0.1:3105 by a small gzip server with Cloudflare-like headers (immutable `/_next/static`, ETag revalidation for HTML). Headless Chromium, iPhone 13 profile, CDP "Slow 4G" (562.5 ms RTT, 1.44 Mbps down), 3 runs each. Supabase and Google hosts blocked through CDP (`Network.setBlockedURLs`, not `page.route`, which turns the HTTP cache off). Blocked: 0 Google requests attempted; 4 to 8 Supabase reads blocked per load.

| Run | FCP | Welcome card ready | First map tile painted | JS transferred | Long tasks before map |
|---|---|---|---|---|---|
| Cold first visit, CPU 1x | 1.35 s | 4.89 to 4.91 s | 6.83 to 7.75 s (tap at 5.2 s) | 551 kB | 0 |
| Cold first visit, CPU 4x | 1.34 to 1.35 s | 4.90 s | 6.85 to 7.75 s | 551 kB | one of 51 ms |
| Warm repeat visit (returning guest), CPU 1x | 0.60 s | (skipped) | 0.68 s | 0 (26 of 27 requests from cache) | 0 |
| Warm, CPU 4x | 0.61 s | (skipped) | 0.80 s | 0 | 0 |

- **Critical path, cold** (waterfall): HTML 0.59 s → 13 first-load chunks done by 3.55 s (the page chunk finishes last) → supabase-js chunks 3.56 to 4.49 s → fonts and `welcome-lines.json` → card at 4.9 s. After the tap, 10 OSM tiles (about 340 kB of PNG) take 2 to 2.9 s.
- **three.js doesn't delay the map** when you tap straight away: with its chunk blocked, the first tile came at 7.57 s and 8.57 s, against 7.75 s with it.
- **Limits:** with Supabase blocked, the session check fails at once; on a real network it adds at least one round trip (about 0.56 s on slow 4G) before the card. The mock map is the app's own OSM map. Production draws Google's map, which this run didn't measure (the earlier "about 8 s to tiles" claim was about Google's map). This was a Mac with CPU throttling, not a phone. Nothing was changed, so neither actual nor perceived performance moved in this wave.

## 4. Deployment version (R1.5)

Production URL: `https://routable.boston-routable.workers.dev/` (`wrangler.jsonc` name `routable`; `metadataBase` in `app/layout.jsx`). Checked with curl only.

1. The live `index.html` (12,214 bytes, `cf-cache-status: HIT`) references the same 13 scripts and 1 stylesheet as a local build of `2bc9d9f`. The two files differ only in Next's build id, which is random for every build (live `pBn_di-…`, mine `Lk6zDA6…`).
2. All 37 hashed JS/CSS files on live are byte-identical to that local build (sha256). `_buildManifest.js` and `_ssgManifest.js` have identical contents under the two build ids. `routes.json`, `welcome-lines.json` and `manifest.webmanifest` are identical too. `/dev` and `/dev/feed-cards` return 404 on live.
3. The live `index.html` is byte-identical to the local `out/index.html`, build id included (written 19 Dec 11:04). So live is that exact `out/` folder.
4. Which commits produce it: in a throwaway worktree (`$TMPDIR/rt-b3b531f`, `npm ci`), `b3b531f` and `2bc9d9f` built byte-identical static output (37/37 files). `ceb6916` differs in 3 files (CSS, chunk 227, the page chunk), so it is ruled out. Between `b3b531f` and `2bc9d9f` the only product-path change is the `test` script in `package.json`. Worktree builds differ from main-checkout builds only in webpack module ids, which are derived from the path. So comparisons must stay within one folder, and the deployed bundle was built in the main checkout.
5. **Live = `b3b531f` product code.** The Cloudflare version id `f961c994` needs `wrangler deployments list`, which is gated, so it stays a claim. The worktree was removed (`git worktree remove --force`, then `prune`), along with its copy of `.env.local`.

## 5. Google calls per journey (mock)

Prices from `lib/api-budget.mjs` (estimates, not invoices). "Spec" = `e2e/budget.spec.mjs`, two identical runs. "Ad hoc" = a scratchpad script against the same mock server, with Supabase aborted (the share RPC was given a fake share, as `e2e/share.spec.mjs` does). Ad hoc numbers aren't gated by any test.

| Journey | Calls | Est. cost | Source |
|---|---|---|---|
| Discovery: open, See the walks, scroll | 12 Place Details + 12 photos | $0.288 (ceiling $0.30) | spec |
| Pan and zoom the app's own map | 0 | $0 | spec (the Google map making none is a live **claim**) |
| Open a walk (deep link) | 1 Details + 1 photo | $0.024 | spec |
| Walk start → finish (Esplanade, after opening) | 3 Details + 4 photos + 3 Routes | $0.094 | spec |
| Feed + Profile | 0 | $0 | spec |
| Repeat visit, same tab (reload, browse) | 7 + 7 | $0.168 | ad hoc |
| Repeat visit, new tab | 7 + 7 | $0.168 | ad hoc |
| Open a share link (guest) | 1 Details + 1 photo | $0.024 | ad hoc (fake share) |
| Planning: Pick a place, type 13 letters | 2 Details + 2 photos + 1 Autocomplete | $0.051 | ad hoc |
| Planning: two anchors (cumulative) | 3 Details + 4 photos + 2 Autocomplete | $0.085 | ad hoc |
| **Not covered:** creating a share link (needs a signed-in fake backend); the third stop and starting a planned walk; Near me; a feed with real friends' shares; the live Google map (tiles, idle events) | — | — | — |

- **Repeat visits pay again.** Place and photo caches are in-memory `Map`s (`lib/place-profile.mjs`, `lib/directions.mjs`), so a reload or a new tab re-fetches every card you scroll past. The count depends on how far the list scrolls: 7+7 here, 12+12 on the first visit. A spec should fix the scroll distance.
- **Missing specs to add:** repeat visit (reload and new tab, fixed scroll); share link open; share link create (fake backend); planning with two anchors and the third pick, through to start; Near me (granted and denied).

## 6. Persistence findings (R1.7, R1.8)

Code read: `lib/profile-sync.mjs`, `lib/profile-store.mjs`, `lib/walk-session.mjs`, `lib/save-outing.mjs`, the sync effects in `app/page.jsx:712-775`, the deletion handlers (`page.jsx:1340-1450, 1650-1665, 2060-2125`), `app/auth-gate.jsx`, and migrations `20261218000000` and `20261219120000`. Production schema read-only: `profile_state(user_id, data, updated_at)`, no version column, no triggers; 7 policies as in the migration. Production had 62 auth users (54 anonymous), 1 `profile_state` row and 59 `walk_events` rows before and after my checks.

How sync works: `pushProfile` reads the account row, merges it with this device's copy (`mergeProfiles`: union by id, tombstones in `removed`, a reset marker `resetAt`), then upserts. It runs 1.5 s after any change, again when the tab comes back to the foreground, and again on `online` after a failure. Each browser keeps one `localStorage` profile (`routable-profile`) with an `owner` field.

The experiments are throwaway node tests that import the real modules, run against a fake `profile_state` whose reads and writes can be interleaved. Where the page has logic of its own (adopting the merged profile, deletion handlers, the sign-in expression), they replay it. All 12 ran green: each assertion encodes today's behaviour, and the controls pass.

| # | Defect | Repro (evidence) | Severity |
|---|---|---|---|
| D1 | **Two tabs, guest: a finished walk is lost.** Each tab writes its whole in-memory profile to `localStorage`, and nothing listens for `storage` events. | Tab B open on Home; finish Esplanade in tab A (stored: 1 completion); heart a walk in tab B (stored: 0 completions); a new tab reads 0. **Ad hoc mock e2e.** Signed-in users heal through the account copy if tab A pushed first; guests don't. | High: a memory lost silently |
| D2 | **Undo after a synced delete never sticks** (hearts, a walk's day, Save for later, hidden picks, forgotten tastes). The client removes its tombstone on redo, but the merge unions `removed` from both sides, so the account's tombstone filters the item out again. That walk can then never be hearted, planned or saved again on any device. | Unit replay X3 (heart → un-heart → heart: gone about 1.5 s later), X3b (plan), X3c (saved copy). Needs more than 1.5 s between the undo and the redo. | High for signed-in users |
| D3 | **Removing one of your events comes back** while signed in: `onRemove` (`page.jsx:2064`) writes no tombstone, and the union restores it. | Unit replay X4. | Medium |
| D4 | **Shared browser: sign-out leaves the history behind.** Sign-out (`auth-gate.jsx:90`) doesn't clear `routable-profile`. The next guest on that browser sees A's walks. If that guest walks and B then signs in, `owner A ≠ B` discards the guest's walk. | Unit replay X8 of `page.jsx:730`; the leak itself comes from reading the code (not e2e: it needs a fake auth session). | High: privacy |
| D5 | **"Delete my walk history" can be undone by a race.** A device whose read came before the reset and whose write landed after it overwrites `{ resetAt }` with the old history, and the deleting phone gets it back on its next pull. | Unit X2 with forced ordering. The window is the read-to-write gap, about one round trip. | Medium: deletion not final |
| D6 | **Lost update.** Two devices saving at once: the server keeps one device's walk. It heals only when the losing device saves or comes to the foreground again; if it never does (lost phone, cleared browser), the walk never reaches the account. This is the `shortcut:` at `profile-sync.mjs:75`. | Unit X1, plus the heal. | Medium |
| D7 | **A list edited on two phones**: last `editedAt` wins the whole list, so a walk added on the other phone drops out. | Unit X5. | Low to medium |
| D8 | **Offline at open never syncs until reload.** If the first pull fails, `historySynced` stays false: no push, no retry on `online`, the foreground listener isn't attached, and the finish card says "saving" indefinitely. | Code reading (`page.jsx:722-745`); not yet run. | Medium |
| D9 | **Device clock decides deletions and conflicts.** A phone running 2 h slow finishes a walk after another phone's reset and the walk is dropped (X6); plans and lists also resolve by device clock. | Unit X6. | Low |
| D10 | **More than 500 deletions**: the oldest tombstone falls off and a stale device brings that item back. | Unit X7. | Low |
| D12 | **Guest history isn't linked to the account.** Sign-up and sign-in (`auth-gate.jsx:188, 198`) start a new user id, so guest-era `walk_events` (and logged outings) stay under the anonymous user: "Delete my walk history" after signing in doesn't remove them, and the second-walk metric splits one person in two. | Code reading; 54 of 62 production users are anonymous. | Medium (privacy, R11) |
| D13 | **Each completion stores the walk's whole path** (average 1.6 kB, up to 4.8 kB). `profile_state` has a 512 kB cap, and once it's hit every upsert fails with no message to the user. About 330 walks uncompressed, more after TOAST compression. | Size estimate over the 44 catalogue walks. | Low now |

What already holds:
- Unit: a stale phone's save doesn't wipe another phone's walk; a deletion reaches the account; a clean phone gets the whole history; a guest's walks join an account that has its own; a replayed finish is one entry.
- e2e mock: the finished walk is in history once and survives a reload; reload mid-walk resumes; delete and export work.
- Production DB, rolled back: a retried finish with the same session id adds nothing (2 rows: started and finished); another user writing with your session id is silently ignored (0 rows); two upserts by the owner leave the last one.

## 7. Test plan: concurrency-safe persistence (R1.7, R1.8)

Levels:
- **U:** unit with fakes (`lib/*.test.mjs`).
- **L:** local Postgres. PGlite replays all 17 migrations and runs `rls-check.sql` 23/23, per the engineer's `docs/engineering/2026-12-19-p0-audit.md`. This is where server-side rules, RLS and a merge RPC get tested with real SQL. It replaces rolled-back checks on production.
- **E:** e2e with two browser contexts and a fake backend.
- **P:** production with real test accounts. Needs the founder's approval (section 8).

The tests state outcomes, not mechanisms, so they judge any of the three models (optimistic concurrency, server-side merge, event log) the same way.

**Harness to build first.**
- **U:** a fake `profile_state` with a deterministic scheduler. Each device's push is split into read and write steps, and the test enumerates every interleaving of 2 to 3 devices (small enough to run exhaustively). After a final sync round, it checks the invariants below. Variants of the fake implement compare-and-set on a version (optimistic concurrency), an atomic merge RPC, or an append-only event table.
- **E:** `e2e/fake-supabase.mjs`. One in-memory store in the test process, shared by two contexts through `context.route` handlers for `rest/v1/profile_state` (GET, and POST with `merge-duplicates`), `rest/v1/walk_events` and `auth/v1/*`. A signed-in session is seeded into `localStorage` with `addInitScript`. Each write can be held and released, to force an interleaving.

**Invariants every test checks:**
- **I1:** nothing finished on any device is missing from the account after one more sync round, unless a later delete or reset says so.
- **I2:** a later undo beats an earlier delete.
- **I3:** after both devices sync once more, they hold identical profiles.
- **I4:** a reset is final; nothing completed before it returns.
- **I5:** no user's data appears in another user's view, on the server or on the device.

| # | Scenario | Level | Setup | Assertion | Today |
|---|---|---|---|---|---|
| T1 | Simultaneous writes from two devices | U, L (the chosen model's SQL), then E | Both read R0, then both write (all interleavings) | I1 on the server **before** either device re-syncs; I3 after | **Fails** (D6, X1) |
| T2 | Stale device | U (exists), E | B loads, A adds a walk and a heart, B comes to the foreground (visibilitychange) | B shows A's changes within 3 s; B's next save keeps them | Unit passes; E not built |
| T3 | Conflicting edits, same list | U | A adds x and B adds y to list L, both stale | L holds x and y on both devices | **Fails** (D7) |
| T3b | Same walk finished on both devices | U | Two sessions of walk w, one per device | Two entries, one per session; the same session replayed is one | Passes |
| T4 | Delete on A while B edits | U, E | A deletes completion c; B, stale, hearts another walk | c stays deleted everywhere; B's heart survives | Passes (unit) |
| T4b | Undo after a synced delete | U, E | Heart → un-heart → sync → heart | Heart present on both devices after sync (I2) | **Fails** (D2: X3, X3b, X3c) |
| T4c | Remove your own event | U | Add, sync, remove, sync | Event gone everywhere | **Fails** (D3) |
| T4d | Tombstone cap | U | 501 deletions, then a stale device | Nothing deleted comes back | **Fails** (D10) |
| T5 | Offline, then reconnect (after loading) | E | Context offline; finish a walk; finish card says "kept on this phone"; back online | Pushed without a reload; other device shows it | Code says it passes (`online` retry); untested |
| T5b | Offline at open, online later | E | Supabase routes fail on load, then recover | Syncs without a reload; finish card is honest meanwhile | **Fails** (D8) |
| T5c | Delete-history race | U, L, E | B's read before A's reset, B's write after | I4 on server and both devices | **Fails** (D5, X2) |
| T5d | Clock skew | U | B's clock 2 h slow; A resets; B finishes a walk | B's new walk survives | **Fails** (D9) |
| T6 | Guest → account migration | U (exists), E | A guest with 2 walks signs in to an account with 1 | 3 walks on this device and on a second device | Unit passes |
| T6b | Guest after a sign-out on the same browser | E | A signs out; guest browses and walks; B signs in | Guest sees nothing of A's; the guest walk is kept (or the user is asked); A's walks never reach B | **Fails** (D4) |
| T6c | Guest's walk log follows the account | L, P | Guest walks, then signs up | `walk_events` for that person under one id; deleting history removes the guest-era rows | **Fails** (D12) |
| T7 | Account sync across devices | E, then P | A finishes on device 1 | Device 2 shows it within 3 s of foreground, with nothing extra | Unit passes; P waits on approval |
| T8 | User isolation, server | L (move the 5 new cases into `rls-check.sql` and run it on every migration); production SELECT-only spot checks | `rls-check.sql` plus the 5 new cases | 28/28 as wanted | **Passes** (production, rolled back, 19 Dec) |
| T8b | User isolation, device | E | A signs out and B signs in on the same browser | B's views and `localStorage` hold none of A's history | **Fails** (D4) |
| T9 | Partial or ended-early walk | U (exists), E | End mid-walk; reload within 12 h; reload after 12 h | Resume offered, then gone; `started` without `finished` logged once. Once R7 ships: the partial walk is kept as a memory | Partial: resume passes; nothing is saved for an ended walk (R7 Missing) |
| T10 | Idempotent finish under retries | U (exists), production DB rolled back (done), E | Double tap Finish; retry the push; replay on a second device | One completion; 2 `walk_events` rows per session | Passes. Untested: a double swipe on "Mark walked" (`page.jsx:1655` uses a random id) |
| T11 | Two tabs, same browser (guest) | E (two pages, one context) | Finish in tab A; change something in stale tab B | Walk kept in storage and on reload | **Fails** (D1, ad hoc) |
| T12 | Profile near the 512 kB cap | U | Profile of 350 walks | Sync succeeds, or the user is told and nothing is lost locally | Not run (D13) |

Order: T11, T4b, T6b/T8b, T5c and T1 first (silent loss or privacy), then T3, T5b, T4c, the rest. Every failing row becomes a test that fails before its fix.

## 8. Two-device check with real accounts (procedure for the founder's approval)

**Needs approval for:** creating 2 accounts on production Auth; the app writing their rows (`profile_state`, `walk_events`, `profiles`, and possibly 1 or 2 anonymous guest users); deleting all of it afterwards (founder, in the dashboard). No Google cost if run on the mock dev server (recommended); about $0.30 to $0.60 per device session if run on the live site.

- **Accounts:** `qe_sync_a` and `qe_sync_b`. The founder creates them in Supabase dashboard, Authentication, Add user, auto-confirm, on email addresses the founder controls (plus-addressing works), with passwords the founder sets and types. Agents never see or enter them.
- **Devices:** device 1 is the founder's iPhone, Safari, private tab. Device 2 is the Mac in Chrome, an incognito window. Both open the mock dev server: `http://<Mac LAN IP>:3000` on the phone (the IP must be in `allowedDevOrigins`) and `http://localhost:3000` on the Mac. That's mock Google, the production database, and the same sync code as live. Location stays off; walks are tapped through with "I'm here".
- **Before:** the QE records read-only counts for the two user ids (expect 0 rows). Clocks: both devices on automatic time.

| Step | Do | Expected (target) | Expected today |
|---|---|---|---|
| 1 | D1 signs in as A and finishes the Esplanade walk | Finish card says synced within about 3 s; SQL: 1 completion, 2 `walk_events` with one session id | Same |
| 2 | D2 signs in as A | Profile shows the walk within 3 s | Same |
| 3 | D2 left in the background. D1 hearts walk X, finishes walk Y. D2 comes to the foreground | X and Y on D2 within 3 s | Same |
| 4 | Count "3, 2, 1" and both heart different walks at once; wait 5 s; background and foreground both | Both hearts on both, and in SQL | Server may show one until both re-sync (D6); record it |
| 5 | D1 deletes Y in Profile; D2, not refreshed, hearts walk Z; both foreground | Y gone on both, Z hearted on both | Same |
| 6 | D1 un-hearts X, waits 5 s, hearts X again | X hearted on both | **X disappears within about 2 s (D2)** |
| 7 | D2 offline (Wi-Fi off), finishes walk W; finish card; Wi-Fi on | Pushed by itself; D1 shows W after foreground | Same, if the page loaded while online |
| 8 | D1 "Delete my walk history"; D2 foreground | History gone on both; SQL: `walk_events` 0, `profile_state` = `{resetAt}` | Same (the race in D5 is too narrow to hit by hand) |
| 9 | D2 signs out, taps See the walks as a guest | Guest sees no walks | **Guest sees A's walks (D4)** |
| 10 | Guest on D2 finishes a walk, then signs in as B | Guest walk joins B; none of A's | **Guest walk dropped (D4)** |
| 11 | D1 (new private tab): guest finishes walk V, then signs in as A | A has its walks plus V, on both devices | Same |
| 12 | Read-only SQL as QE | Each user's row holds only its own data | Same (rolled-back RLS check already passes) |

**Evidence:** a screenshot per step with time, read-only SQL output before and after, and a note of anything unexpected.

**Cleanup:**
1. In the app, "Delete my walk history" for A and for B.
2. The founder deletes both users in the dashboard. That cascades to `profile_state`, `walk_events` and `profiles`. It doesn't remove avatar or photo objects in storage; none should exist from this procedure.
3. The founder deletes the 1 or 2 anonymous users the guest steps created. The QE identifies them read-only by `is_anonymous` and creation time inside the test window.
4. The QE confirms 0 rows for all those ids.

Time: about 45 minutes.

## 9. Readiness verdict

- **Internal use: yes.** Suites green, deploy verified, isolation holds in the database. Known defects are listed above.
- **Closed beta: not yet.** Gating items:
  - D1 two-tab loss
  - D2 undo after delete
  - D4 sign-out leak
  - D3 removed events coming back
  - D5 delete-history race (at least a server-side guard)
  - the fake-backend e2e harness, with T1, T4b, T5c, T6b, T8b and T11 passing
  - the section 8 check passing on real accounts
  - D11, so the suite stops dirtying the tree
- **Public release: no.** On top of the beta gates:
  - a concurrency-safe model with T1 passing before any re-sync
  - D8 offline at open
  - D12, the guest identity and deletion
  - D9 clock skew
  - measured performance on a physical phone with Google's map
  - cost reconciled against billing, and the missing journey specs
  - physical-device and outside-tester walks (Part V)

## 10. Commands, side effects, cleanup

- **Commands run:**
  - `npm test`; `npm run e2e` (as `npx playwright test --reporter=list,json`); `budget.spec` twice
  - `NEXT_DIST_DIR=.next-prod npm run build`, three times: live config, mock config, live config again
  - a worktree at `b3b531f`, then `ceb6916`, then `2bc9d9f` (`npm ci`, `npm run build`), then removed
  - curl of live HTML and static files
  - Playwright perf, waterfall and cost scripts, and the two-tab script, all in the session scratchpad
  - `node --test` on the sync experiments
  - Supabase `execute_sql`: 4 read-only queries and 2 `BEGIN … ROLLBACK` checks. The rollbacks ran before the lead's note that the guard hook hadn't loaded; production has been SELECT-only since.
- **Side effects, all reverted or untracked:** 18 tracked screenshots rewritten by e2e, restored with `git checkout`. `.next/` build files (dev unaffected). `.next-prod/` (gitignored) holds the live-config build of `2bc9d9f`. A temporary server on :3105, stopped. Production: 0 rows left (62 users, 1 `profile_state` row, 59 `walk_events` rows before and after).
- **Scratch evidence** (may be cleared): `/private/tmp/claude-501/s/177148314660/scratchpad/{sync/experiments.test.mjs, sync/two-tabs.mjs, perf/, cost/journeys.mjs, rls-qe.sql}`. The experiments become repo tests when the lead assigns the files.
- **Not checked:** the Google map's load time; any physical device; live Google; billing; the third planning stop; share creation; `markLobbyWalked` double swipe; the 512 kB cap in practice.

## 11. Decisions for the founder

1. Approve creating two production test accounts (`qe_sync_a`, `qe_sync_b`) and running section 8 on the mock dev server, with deletion afterwards.
2. Decide whether guests' walk logs should follow them into an account (link the anonymous user, or move the rows server-side). This affects deletion and the second-walk metric.
3. Decide whether sign-out should clear this browser's walk history (privacy on shared devices) or keep it, offering it to the next account that signs in.
4. Decide whether the closed beta waits for the concurrency-safe model (T1), or only for the silent-loss and privacy fixes (D1 to D5).
