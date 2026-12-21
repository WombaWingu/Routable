# QA: R11 analytics wiring, feat/p0-sync a9f9b73..fcb3de6

Quality engineer, 20 Dec 2026. Independent of the engineer's tests and of the critical review (`docs/reviews/` at 3df89ba), read only after my own runs to cross-reference.

**Evidence kind, for every result below unless a line says otherwise: e2e with mock Google and a fake Supabase answered inside the page** ("mocked"). The browser opened the analytics-on build as `ontheway.one` mapped to this machine, so the client's own host check passed. Nothing here is live Google, the production database, a physical device or a person. Supabase was answered or blocked in every browser script. No :3000, no `.next-review`, no port 3401.

## Verdict

| Step | Ready? | Gating items |
|---|---|---|
| Internal deploy with analytics on (the team and testers only) | **Yes, with conditions** | m1 and m2 applied to production first (they aren't, per PROGRESS.md; not checked by me). D1 fixed, or the team agrees not to read `north_star_30d_self_only` until it is. A real-iPhone pass of pagehide and the 30-minute return. |
| Closed beta | **No** | D1, D3, D4 fixed. The critical review's M2 (recommendation acceptance surfaces) fixed. D2 decided. VoiceOver and Safari checked on a phone. |
| Public release | **No** | All of the above, plus the critical review's S2 decision (erase on an analytics-off build), and one week of internal data reconciled against Google's billing console for `api_usage`. |

Privacy held everywhere I looked: no name, place, coordinate, email or free text in any payload; nothing sent before the line was wholly seen for a second; no usage data with the switch off, from Europe, on localhost or on an analytics-off build (an erase still goes when the person deletes their history, as the foundation spec says; the review's S2 is the open question of that erase on an off build). The defects are all about **counting wrong**, not about sending what shouldn't go. That is why an internal deploy is acceptable and a beta is not: the numbers it would produce for decisions are wrong in known ways.

## 1. Defects, ranked by severity

Each has a test that passes while the defect is there (Playwright `test.fail`) and fails once it is fixed, so the fix removes the mark. `QA_SHOW_DEFECTS=1` runs them as plain tests to show each defect's own failure.

### D1. Medium. `walk_started` never carries `prompt`, so app-prompted starts count as self-prompted

Also the critical review's M1 (found independently).

- **Steps (mocked):** Next up: open a walk, Pick a day, today, Save, All walks, tap the Next up card, Start walk. From here: finish a walk, open a From here suggestion, Start walk.
- **Expected:** `walk_started.props.prompt` is `next_up` / `finish_suggestion` (analytics spec §7.1; the view `analytics.walk_sessions.cue` reads `props->>'prompt'` to classify a start as `app`).
- **Actual:** no `prompt` key on any `walk_started`. `prompt_shown` and `prompt_acted` are recorded, so the client knows; it just doesn't pass it on (app/page.jsx builds `started` without it).
- **Impact:** `north_star_30d_self_only` counts Next up and From here starts as self-cued, so the self-prompted north star is inflated. Foundation spec F13 warned about this exact case.
- **Tests:** `qa-analytics-journeys.spec.mjs` › J3 (From here), J4 (Next up).

### D2. Medium-low. AC-1 fails at 320×568 with 200% text for a new guest who comes through Welcome

Also the critical review's C10; the engineer's test notes it and sets guest mode to step around it.

- **Steps (mocked):** 320×568, root font 200%, new browser, `/`, Welcome, See the walks.
- **Expected:** the line is the first thing under the sheet's handle, whole and above the tabs (AC-1 names this size).
- **Actual:** the list keeps Welcome's scroll (`scrollY` 823). The line sits at y = -381, above the window. Nothing is seen, so nothing is sent, until the person scrolls up or opens a walk. At 320 px with 100% text it works (y = 160, told, sent).
- **Impact:** consent-safe. But large-text newcomers who only browse are never counted, which skews any accessibility-related reading of the data. The scroll carry-over predates R11.
- **Test:** `qa-analytics-edges.spec.mjs` › 320×568 with 200% text › AC-1 a new guest, from Welcome.

### D3. Medium-low. `api_usage` misses the Google calls a page makes while the client is still reading the session

New (not in the critical review).

- **Where:** `lib/analytics.mjs` `start()`: `reported ??= calls() ?? {}` runs after `await session()`. Every Google call made before that line is in the baseline and never reported.
- **Steps (mocked):** a returning guest (`routable-guest-mode` = 1) with a stored session that has expired, so supabase-js refreshes it; the refresh is answered after 3 s (a slow phone network). Open `/?walk=esplanade-sunset-loop`. The walk page renders at once and makes its Google calls. Hide the tab.
- **Expected:** `api_usage` for that app open = the tab's calls: `{details: 1, photos: 1}`.
- **Actual:** `{}`. Nothing reported. Deterministic in 2 of 2 runs.
- **Also seen** under load in the first full-suite run (5 workers): an earlier version of H1 got `{photos: 2, routes: 2}` against `{details: 1, photos: 2, routes: 1}` made, i.e. the load-time `details` call fell before the baseline even with no refresh. Access tokens last an hour, so most return visits refresh.
- **Impact:** the per-journey cost the programme tracks under-counts exactly the calls that cost most (Place details and photos on a walk page). No privacy effect.
- **Suggested direction (the engineer's call):** take the baseline synchronously at `start()`'s first line, before any await.
- **Test:** `qa-analytics-edges.spec.mjs` › H2.

### D4. Low-medium. A walk opened from the list, then the page reloaded, starts with `origin: link`

New (related to, but not, the critical review's S3 and C5).

- **Steps (mocked):** `/`, open Esplanade Sunset Loop from the list (address becomes `/?walk=…`, `history.state.routable` true), reload, Start walk.
- **Expected:** `walk_started.origin` = `catalogue`. The app already knows this is its own address: `app_opened.entry` is `direct` and no `walk_opened` or `share_link_opened` is recorded on the reload.
- **Actual:** `origin: link`. The link effect calls `openWalk(id, false, null, "link")` without checking that the address is the app's own.
- **Impact:** the view reads `origin = link` as a social cue, so it inflates the gate's "from a link or the feed" and lowers the self-only count.
- **Test:** `qa-analytics-journeys.spec.mjs` › J7.

### D5. Low. A return after 30 minutes hidden starts a new session but records no `app_opened`

Also the critical review's S1.

- **Steps (mocked):** open `/`, hide the tab, advance the page clock 31 minutes, show it, browse.
- **Expected:** a new `app_opened` for the new session (spec: once per app open, "a page load, or a return after 30 minutes away").
- **Actual:** a new `session_id`, but no `app_opened`, `walks_browsed` or `suggestions_shown`, because the effects that record them don't re-run.
- **Impact:** views read the first `app_opened` per install, so the damage is limited: the session count and recommendation acceptance's denominator.
- **Test:** `qa-analytics-edges.spec.mjs` › A3.

### Observations, not defects

- `ms_since_open` is always 0 under e2e's pinned clock, so its value can't be checked here. That's a harness limit.
- After End walk (ended early), leaving the page and coming back offers the walk again (`walk_resume_offered` with the ended walk's `walk_session`). The engineer's test "walk events: opened from the list, started, ended early, resumed, finished" makes this a designed flow, so I report it only so the views don't treat `walk_ended` as final.
- `walk_logged` carries `walk_session` = the `activities` row id. This is allowed by the allowlist, and links to a row the team already holds.
- Under a heavily loaded machine (5 workers), E1's sign-in took over 15 s once. Its timeouts are raised; that was a harness timeout, not a product failure.
- A Playwright artifact, not the product: during a real navigation away, Chromium's emulated user agent reverts to the headless default at `pagehide`, so the client's bot check (correctly) refuses to send. H1 pins the user agent in the page, as a real phone's never changes.
- The critical review's S2 says my S1 "accepts the erase" with the switch off. It does, because the foundation spec says so in plain words: the erase "is the person's request, not usage data, so it goes even with the switch off". S2 concerns an analytics-off **build** with a signed-in delete, which my F1 doesn't cover (F1 deletes as a visitor, which sends nothing). The rule for that case is the review's decision 1.

## 2. Acceptance criteria (screens spec AC-1 to AC-46)

"Engineer" is `e2e/usage.spec.mjs` unless named; "QA" is my files. All are mocked unless the line says unit.

| AC | Status | Evidence |
|---|---|---|
| AC-1 | **Partial (D2)** | Met at 390×844, 844×390, 1280×800, light and dark (engineer), and at 320 with 200% for a returning guest (engineer). Fails at 320 with 200% for a new guest from Welcome (QA, D2) |
| AC-2 | Verified | engineer "AC-2"; QA J5 |
| AC-3 | Verified | guest: engineer "AC-3, AC-6", QA J1. Signed in: QA "AC-3 signed in" (nothing before the second, then `log_events` and `analytics_installs`) |
| AC-4 | Verified | engineer "AC-4" |
| AC-5 | Verified | engineer "AC-5" |
| AC-6 | Verified | engineer "AC-3, AC-6" |
| AC-7 | Verified | engineer "AC-7, AC-8"; card positions with and without the line: QA "AC-7" (two contexts, ±1 px) |
| AC-8 | Verified | engineer "AC-7, AC-8" |
| AC-9 | Verified | engineer "AC-9" |
| AC-10 | **Partial** | the content and focus parts: engineer "AC-10, AC-16". "Every stop still in view on the map" and the sheet edge moving by the line's height: not tested by anyone |
| AC-11 | Verified | 390: engineer "AC-11"; 320 with 200%: QA "AC-11 at 320×568 with 200% text" |
| AC-12 | Verified | engineer "AC-12" |
| AC-13 | Verified | engineer "AC-13" |
| AC-14 | Verified | engineer "AC-14", "a European time zone"; QA S1 (switch off through whole journeys) |
| AC-15 | Verified | engineer "AC-1, AC-15" |
| AC-16 | Verified | engineer "AC-10, AC-16"; QA K1 |
| AC-17 | Verified | engineer "AC-17" |
| AC-18 | Verified | engineer "AC-1, AC-18" at 1280×800 |
| AC-19 | Verified | no walks: engineer "AC-19, AC-20"; 12 walks: QA "AC-19" |
| AC-20 | Verified | engineer "AC-19, AC-20" |
| AC-21 | Verified | engineer "AC-21, AC-24"; QA J9 |
| AC-22 | **Partial** | the 503 path: engineer "AC-22". Off while the browser is offline: not tested |
| AC-23 | Verified | engineer "AC-23" |
| AC-24 | Verified | engineer "AC-21, AC-24" |
| AC-25 | Verified | engineer "AC-25" |
| AC-26 | Verified | `e2e/analytics.spec.mjs` "AC-26" |
| AC-27 | Verified | engineer "AC-27" |
| AC-28 | Verified | engineer "AC-28" |
| AC-29 to AC-33 | Verified | engineer "AC-29 to AC-33"; QA J9 (`tester_code_entered` exact) |
| AC-34 | Verified | engineer "AC-34, AC-35"; QA S1 and J8 (switch and `told` kept after sign-out) |
| AC-35 | Verified | engineer "AC-34, AC-35" |
| AC-36 | Verified | engineer (the confirm's sentence) |
| AC-37 | Verified | engineer "AC-37" (online and start); QA E1 (an account's failed erase is never asked with another account's token, and goes first when that account is back) |
| AC-38 | Verified | unit: `lib/guest-claim.test.mjs` "the refusal line says what the button does…" |
| AC-39 | **Partial** | axe clean, no sideways scroll, 44 px and 13 px for: the line (light, dark, on the list and a walk's page), the open row at 320/200%, the delete lines (guest and signed in, light and dark, 320/200%). Every other state in the table (Off waiting, European, tester-code errors, AC-44's two-sentence line mid-timeout) was not run through axe by anyone |
| AC-40 | Verified | unit: `lib/design-rules.test.mjs` |
| AC-41 | Verified | engineer "AC-41, AC-44, AC-45"; QA "320×568 … the delete line" |
| AC-42 | Verified | engineer "AC-42"; `e2e/analytics.spec.mjs` "AC-42" |
| AC-43 | Verified | engineer "AC-43"; QA X2 |
| AC-44 | Verified | engineer "AC-41, AC-44, AC-45" |
| AC-45 | Verified | engineer "AC-41, AC-44, AC-45" |
| AC-46 | Verified | engineer "AC-46" |

Not testable here: VoiceOver, Dynamic Type, Safari's own `pagehide` and `sendBeacon`/keepalive behaviour, sunlight legibility, and whether people read the line. They need the planned iPhone pass and people.

## 3. Journeys (analytics on, then off)

All mocked; volumes from `qa-analytics-journeys.spec.mjs`'s per-journey log.

| Journey | Result | Events | Requests | Bytes sent |
|---|---|---|---|---|
| First launch (J1) | the exact line; nothing before the second; then `app_opened`, `walks_browsed`, `suggestions_shown` as a visitor with the publishable key | 3 | 1 | 994 |
| A guest's walk, list to finish (J2) | walk events under one guest session made for them; visitor events with the key; `api_usage` on hide | 8 | 4 | 2,903 |
| A walk link and two reloads (J5) | `share_link` open, `share_link_opened` and `walk_opened` once; reloads add only an `app_opened` each (plus the list's own two) | 11 | 3 to 5 | 3,311 to 3,674 |
| A friend's share link and a reload (J6) | opened once as `share`; no second link open | pass | | |
| Sign in from Welcome, then sign out (J8) | the waiting batch goes as a visitor first, then the install is linked once; sign-out events under the session | 5 | 3 | 1,641 |
| See what's sent, tester code, Off (J9) | `tester_code_entered` and `analytics_off` exact; nothing after Off | 5 | 3 | 1,627 |
| Privacy sweep (P1): share link, heart, planned day, custom walk, logged walk | no secret string in any body | 13 | 4 | 4,653 |
| Delete my walk history (engineer AC-41 to AC-46; QA E1, X2, 320 line) | the erase goes before any usage data; retried as the person who asked only | pass | | |
| Switched off through all of the above (S1) | zero `log_events` and `analytics_installs`; any erase carries `{p_install: null}`; storage holds only `"off"` | pass | | |
| Analytics-off build, same journeys (F1) | zero usage requests; nothing stored | pass | | |

Batching depends on timing, so request counts vary between runs (J5 gave 5 requests in one run, 3 in another). At these sizes a heavy day of use is a few kilobytes. Requests are batched; nothing is sent per tap.

## 4. Requests and privacy (R1, P1)

- `log_events` bodies are exactly `{events}`; each event has exactly `app_version, event_id, install_id, internal, name, occurred_on, props, seq, session_id, tester`. Every prop key is in `ALLOWED[name]`, every required key is present, and every value is within `RULES` (`lib/analytics-allowlist.mjs`), across every event of every journey.
- The account link is `[{install_id}]` with that account's own token; the erase is `{p_install}` with the asking person's token; visitor batches carry the publishable key. No cookie on any request. The only hosts contacted are the fake Supabase and the app's own (map tiles excluded).
- P1 typed and saved distinctive secrets (a walk named "Zelda Secretwalk", a custom walk's place, a share link's title and stop names, a planned day). None appeared in any raw request body. A custom walk's `walk_id` is a hash (`/^[a-z_]{1,20}:[a-p]{16}$/`).
- Event ids are UUIDv7 with only the Boston day in their time bits (midnight UTC of the Boston day), so an id carries no time of day. R2: in `Asia/Tokyo`, `occurred_on` is still the Boston day.
- **Shortcut (known):** e2e can't see what `navigator.sendBeacon`/keepalive does after the page is gone in Safari. H1 shows the events are queued at `pagehide` and land on the next open with no duplicate.

## 5. Edges

| Test | Result |
|---|---|
| O1 offline at first launch | 3 to 6 tries in 17 s on the 1, 4, 10 s backoff, same ids each time; each event lands once when back |
| O2 503 | retried with the same ids; no duplicates |
| A1 one `app_opened` per page load | through walks, Profile, Feed, back and a sign-in: 1. A reload: +1 with `first_on_device` false |
| A2 hidden 5 minutes | same session, no second open |
| A3 hidden 30 minutes | D5 |
| H1 `pagehide` on a real navigation away | every call after the start reported once; no event twice |
| H2 slow session refresh | D3 |
| R3 two tabs at once | each tab's open lands, nothing lost, no event id stored twice |
| E1 two accounts and a failed erase | never asked with the other account's token; asked first when the account is back, before its events |
| K1 keyboard | handle, See what's sent, Close, then the list; on a walk's page Close then the walk; Shift+Tab from the handle reaches the Map key |
| 320×568 with 200% text | the open row (AC-11) and the delete line fit with no sideways scroll, ≥13 px, axe clean. The list line from Welcome: D2 |

## 6. Suite results (exact)

| Command | Result |
|---|---|
| `npm test` (node --test, then the hook guard tests) | 676 passed, 0 failed (`node --test`); hook guards 7 passed, 0 failed; exit 0 |
| `npx playwright test` (E2E_PORT=3297, E2E_USAGE_PORT=3298, mock Google) | 343 tests, 343 as expected, 0 flaky, exit 0 (3.8 min, 5 workers). That is 337 passes plus my 6 defect pins failing as expected (J3, J4, J7, A3, H2, the 320 AC-1). An earlier full run had 2 failures in my own new tests (H1's expectation, E1's timeout under load); both were test faults, fixed before this run |
| `npm run build` (NEXT_DIST_DIR=.next-prod, default env) | exit 0; routes /, /_not-found, /dev/feed-cards, /dev/lobby, /dev/walk-moments, /manifest.webmanifest |
| My three files alone | 34 tests, 34 as expected (28 passes, 6 defect pins), exit 0, 1.4 min |

**Production export (no React Strict Mode), analytics on, served statically, fake Supabase, mock Google** (a scratchpad script, not committed, so this is a one-off observation, not a test in the suite): 9 of 9 checks passed. The line shows and nothing goes in its first 600 ms. After the second, exactly one `app_opened`, one `walks_browsed`. `app_version` is `0.1.0-fcb3de6`. A reload is one more `app_opened` with `first_on_device: false` and no line. One `walk_started` and one `walk_ended` share a `walk_session`. `api_usage` after a real navigation away equals the tab's calls (`{details: 4, photos: 6, routes: 1}`). No event id twice, and no console warning about analytics. `ms_since_open` is real here (about 2.2 s), so it does carry a value outside the pinned e2e clock.

**Bundle (production export, gzip, the JS and CSS `/` loads at first paint, both built with the same env: analytics on, mock Google, fake Supabase):** JS 355.0 KB at a9f9b73, 365.9 KB at fcb3de6 (+10.9 KB, +3.1%). CSS 29.2 KB to 29.7 KB. 14 files each. This is actual weight added to every first load, not perceived; it's small against the map, and I didn't measure load time.

## 7. Coverage gaps

- AC-10's map half (every stop still in view after Close); AC-22 offline; AC-39's other states through axe.
- The critical review's M2 (`suggestions_shown` on the wrong surfaces, and counted during a walk link's first frames): I didn't test it. It is a Must-fix in that review.
- An analytics-off build with a signed-in history delete (the review's S2): not covered by F1.
- Safari, iOS `pagehide` and bfcache, VoiceOver, Dynamic Type, a real 30-minute return: device only.
- No check against production: whether m1 and m2 exist, and whether `log_events` accepts this client's payloads at the real database. That needs the lead and the user.

## 8. Files

- `e2e/qa-analytics-journeys.spec.mjs`: J1 to J9 and P1 (inherited from an earlier QA run, fixed: J9 now flushes, P1 rewritten).
- `e2e/qa-analytics-edges.spec.mjs`: O1, O2, A1 to A3, H1, H2, S1, R1 to R3, AC-3 signed in, AC-1/AC-11 and the delete line at 320 with 200%, K1, X1, X2, E1, AC-7, AC-19.
- `e2e/qa-analytics-off.spec.mjs`: F1, on the analytics-off build.
