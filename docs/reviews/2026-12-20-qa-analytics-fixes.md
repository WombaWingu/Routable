# QA: the R11 analytics fixes, feat/p0-sync 13dfba2..3719864

Quality engineer, 20 Dec 2026 (runs 00:30 to 01:30 UTC, 21 Dec). This is a re-test of my earlier report, `docs/reviews/2026-12-20-qa-analytics.md`. I wrote my own tests first and read the engineer's `e2e/analytics-review.spec.mjs` only to avoid duplicating it.

**Evidence kind:** every result below is **mocked** unless a line says otherwise. That means mock Google, plus a fake Supabase answered inside the page (or PGlite for the SQL). The browser opened the analytics-on build as `ontheway.one`, mapped to this machine, so the client's host check passed. Nothing here is live Google, production, a physical device or a person. Supabase was answered or blocked in every browser script. No deploys, no pushes, no real accounts.

**Ports.** For most of the session, another agent's Playwright run in the replay worktree held :3297, and later :3299 too. So:
- The first full run put the analytics-off server on :3299.
- The one-off production check was served on :3298.
- The final full run used :3297 and :3298, as briefed, once :3297 was free.
- No port outside 3297–3299 was used.

## Verdict

| Step | Ready? | Gating items |
|---|---|---|
| Internal deploy with analytics on (team and testers), once m2 is applied | **Yes** | 1. Apply m2 as it is now (it was edited in this range: `history_deleted` without counts, origin `made`, the new acceptance view). This needs the user's approval. 2. After applying, run a select-only check that `log_events` accepts this client's events; V2 shows PGlite does. 3. The planned iPhone pass in the first internal week. |
| Closed beta | **Not yet; close** | 1. The iPhone pass: VoiceOver reads the line; Safari's `pagehide`/keepalive; a real return after 30 minutes; Dynamic Type. 2. The critical reviewer's re-review of this range. 3. About a week of internal data, read through the views with select-only queries, as a sanity check on real rows. None of my new findings gates a beta. |
| Public release | **No** | All of the above, plus: 1. One week of `api_usage` reconciled with Google's billing console. 2. First-time users reading the line (human). 3. N2 fixed (an accessibility failure on Profile, older than this work). 4. The sync-test flake (N1) fixed, so the suite can be trusted as a release gate. |

The two metrics that were wrong last time, north star self-only and recommendation acceptance, now record correctly at every surface I could reach. The session count and the gate's social row do too. Privacy still holds: no name, place, coordinate, clock time or free text in any payload. The fixes added no field that could carry one.

## 1. Suite results (exact)

| Command | Result |
|---|---|
| `npm test`, first run, 00:30 UTC | `node --test`: 682 tests, 680 passed, **2 failed**: `supabase/tests/sync-contract.test.mjs` T5c and §8.2 (T5d). That is the flake in §9, reproduced on its own. Hook guards: not reached, since `&&` stopped after the failure. Exit 1. |
| `npm test`, four reruns, 01:20 UTC | Run 1: 682 tests, 680 passed, 2 failed (T5c, §8.2), exit 1. Runs 2–4: **682 of 682 passed, hook guards 7 of 7**, exit 0. **Overall: 2 of 5 `npm test` runs failed, always on those two tests.** |
| `E2E_PORT=3299 E2E_USAGE_PORT=3298 npm run e2e`, first full run | 401 tests: **400 passed, 1 failed**, 0 flaky, 4.6 min. The failure was my new M2-1: its expected count was read before Right now had rendered, a test fault. Fixed, and passing in the run below. |
| `E2E_PORT=3297 E2E_USAGE_PORT=3298 npm run e2e`, final | **402 tests in 30 files, 402 as expected** (N2's `test.fail` pin counts as expected), 0 flaky, 0 failed, 4.8 min, exit 0. Up from 343 last time: this range added the engineer's tests plus mine. |
| `npm run build` (default env) | **exit 0**, 18 s. Routes: `/`, `/_not-found`, `/dev/feed-cards`, `/dev/lobby`, `/dev/walk-moments`, `/manifest.webmanifest`. Run on an exact copy of HEAD (`git archive 3719864`) in the scratchpad, not in the checkout: the checkout's `out/` (19:28) may be someone's deploy artifact, and a build would overwrite it. |
| My five files alone | 66 tests: journeys 10, edges 23, off 3, fixes 28, views 2. One is a defect pin (`test.fail`), N2. |

The six `defect()` markers the engineer removed (J3, J4, J7, A3, H2, the 320 AC-1) are gone, and those tests now pass as plain tests. That is the proof each defect is fixed.

## 2. My earlier defects

| | Status | Evidence (mocked unless said) |
|---|---|---|
| D1 `walk_started` has no `prompt` | **Fixed, verified** | J3 (`from_here` + `finish_suggestion`) and J4 (`today` + `next_up`), unmarked and passing. New: O5 shows the prompt survives a reload of the Next up walk, with `prompt_acted` recorded once. Production export (no dev double effects): P4 got both prompts. |
| D2 AC-1 at 320×568, 200% text, from Welcome | **Fixed, verified** | AC-1 (320, 200%) from Welcome passes unmarked: the line is whole above the tabs. New: SH1 measured the sheet resting exactly at peek on first load at 390, 320 and 1280, with and without the line. |
| D3 `api_usage` misses calls while the session loads | **Fixed, verified** | H2 passes unmarked. The reported counts equal the tab's calls with a 3 s session refresh. H1, the leave-page report, still counts nothing twice. |
| D4 a list walk reloaded starts as `link` | **Fixed, verified** | J7 passes unmarked: `catalogue`, no `share_link_opened`. New: O4 (a Right now pick reloaded stays `discover`, with no second `walk_opened`); O3 (a walk you made, reloaded: `made`, with no new `walk_opened`, which also closes the review's C5). |
| D5 a return after 30 minutes has no `app_opened` | **Fixed, verified (mocked); device not checked** | A3 passes unmarked. Production export, P3: a second app open with its own `app_opened` (`first_on_device: false`), `walks_browsed` and `suggestions_shown`. A real iPhone return is still untested. |

## 3. The critical review's findings

| | Status | Evidence |
|---|---|---|
| M1 | Fixed | as D1 |
| M2 | **Fixed** | §4 below: each surface, the walk-link flash and the view |
| S1 | Fixed | as D5 |
| S2 (decision 1) | **Fixed as decided; one copy question (N3)** | F2 on the analytics-off build, signed in. The confirm has no usage-data sentence. With the erase answering, it is asked once, with `{p_install: null}` and the account's token, and never again after `online` and a reload. With it failing, it is asked again as the same account and stays owed. No `log_events` or `analytics_installs` in either case. The engineer's tests cover the 404 `PGRST202` path; the unit test covers "any other 404 stays owed". |
| S3 (decision 3; the lead's Walk this rule) | Fixed | §5 |
| C1 | Spec only | The funnel now counts `history_deleted` as an open (foundation spec). No client change; read, not tested. |
| C2 (decision 5) | Fixed | V2 on PGlite. A count-free `history_deleted` is stored. One with `walks` and `photos` is refused whole (`invalid: 1`), not trimmed. The current client trims the counts before sending (`checkProps`, unit C2), so this only matters for an older client, and none was deployed with analytics on. |
| C7 (decision 4) | Holds | G1 (new, analytics-on build). A new browser comes by a walk link and starts the walk before the line's second is up. The next visit goes straight to the walks: no Welcome, no sign-up, nothing sent. The engineer's `guest-return.spec.mjs` covers the off build. |
| C10 | Fixed | as D2 |

## 4. M2: recommendation surfaces and acceptance

| Surface | `suggestions_shown` | When recorded | Open → start join | Evidence |
|---|---|---|---|---|
| Right now | `right_now`, count = picks on screen | once on screen for a second; a tap counts at once | `walk_opened` `discover`, then `walk_started` with the same `walk_id` in the same session | M2-1; prod P3 |
| Pick a place | `pick_a_place`, count = offered | the same | `preview:` id identical from open to start | M2-2 |
| Near me | `near_me`, count = offered | the same | the same | M2-2 |
| Build from here | `build_from_here`, count 1 | as its walk opens. An empty offer (no walks near, no popular) records nothing | the same `preview:` id | M2-3 (Lexington) |
| After an event | `after_event`, count 3 | once on screen | the same `preview:` id | **production export only** (P1): events are behind `NEXT_PUBLIC_EVENTS=on`, which production sets and the e2e servers don't |
| Popular walks under Build from here | the start's surface, count = popular | the same | `suggestion` | read only: the fake has no popular routes |

**Never on a walk link's flash.**
- M2-4: at 390×844, 320×568 and 1280×800, for both a new browser and a returning one with a Next up plan, a walk link records `walk_opened` and none of `walks_browsed`, `suggestions_shown` or `prompt_shown`. Back on the list, `walks_browsed` goes once.
- Production export (P2): the same.
- Under Profile (M2-5): nothing is recorded until Profile closes, then once.
- In a hidden tab (M2-6): nothing until a second after it's back.

**The view, on PGlite (V1, my own rows).**
- Denominator: the sum of every shown count, all surfaces, the team's internal rows left out.
- Numerator: opens from `suggestion` or `discover` started later in the same app open, each walk once.

Results for the week (my rows give 4 over 14):
- Counted (4): the Right now pick that was started; a Pick a place walk opened twice and started twice, counted **once**; Build from here; the app open that crosses midnight (below).
- Not counted:
  - opened but never started;
  - started before the open;
  - started in another app open;
  - a catalogue open;
  - a start with a different `walk_id`;
  - internal rows.
- An app open that crosses Sunday midnight counts in the open's week; the start's week gets no row of its own.

One known limit, by the view's design: an open from a recommendation followed by a start of the same walk reopened from the list still counts as accepted. The spec accepts it.

## 5. Origins and prompts per start surface

| Start surface | origin (prompt) | After a reload | Back, then Forward | Evidence |
|---|---|---|---|---|
| List card | `catalogue` | `catalogue` | | J7, engineer D4 |
| Right now | `discover` | `discover`, no second open | `discover` | O4, engineer S3 |
| Pick a place, Near me, Build from here, after an event | `suggestion` | (no address of its own) | | M2-2, M2-3, prod P1 |
| Next up | `today` (`next_up`) | `today` (`next_up`), `prompt_acted` once | | J4, O5, prod P4 |
| The finish's From here | `from_here` (`finish_suggestion`) | | | J3, prod P4 |
| Walk link | `link` | `link`, no new opens (J5) | `link` (O6) | J5, O6 |
| Walk link, Modify, Cancel | `link` | | | O1 |
| Walk link, Modify, Save | `made` | `made` (engineer S3) | `made`, `share_link_opened` once | O2 |
| List walk, Modify, Save | `made` | `made`, no `walk_opened` for the reload | | O3 |
| Feed, Walk this, Save | `feed` | **not testable with the fake** (gap 4) | `feed` | O7, engineer |
| …then Modify and Save again | `made` | | | O8 |
| …edited, Cancel, "Edits discarded" brought back, Save | `made` | | | O9, see N4 |

Forward onto a walk records `walk_opened` again (O6: two `link` opens, one `share_link_opened`). That is a new open from the person's side, and the acceptance view dedupes per app open, so I don't count it as a defect. Anyone reading `walk_opened` raw should know it.

## 6. Acceptance criteria: what changed

All 46 ran in the suites. Every row not listed here is unchanged from the earlier report and passed again.

| AC | Last time | Now | Evidence |
|---|---|---|---|
| AC-1 | Partial (D2) | **Verified** | 320×568 with 200% text, from Welcome (QA edges, engineer D2). Resting places measured in SH1. |
| AC-10 | Partial (map half untested) | **Verified** | AC-10 (new). After Close on a walk link's page, the sheet's edge came down 102 px for a 101.8 px line (±2). All 4 stops stayed on screen above the sheet before and after. The map re-centred them 51 px lower (half the line) and didn't drop any. Focus and content parts: the engineer's test. |
| AC-22 | Partial (offline untested) | **Verified** | AC-22 (new): Off with the browser offline and the server unreachable. The waiting sentence appears. After a reload the row reads Off, with the sentence at once. When the server answers, exactly one `analytics_off` goes and the sentence leaves. Axe is clean on the waiting state. |
| AC-36 | Verified | **Verified, changed by decision 1** | The sentence is on the analytics-on build only. Off build: F2, engineer. |
| AC-39 | Partial | **Verified for the analytics UI; N2 named** | Axe in light and dark on: the Off waiting state; the European row (`Europe/Paris`); a refused tester code (`pilot01`, `aria-invalid`); the delete line while the erase hangs (AC-44's state). Earlier states pass again. The same Profile page fails axe on N2, an older defect in the area chips that is outside the analytics UI. |

## 7. Regressions

| Check | Result |
|---|---|
| Welcome's focus (J8, a809d3b) | J8 passes. W1 (new): Sign in puts focus in Email and typing lands there. A field focused before Welcome's frame (a password manager) keeps focus; the in-page check waits for React's microtask commit. |
| First-load sheet position and snapping (SH1, new) | 390×844: peek at 280 px told, 382 px with the line. 320×568: 158 and 282. 1280×800: 0 (side panel, no peek). `scroll-snap-type` is restored each time. A 40 px touch drag (CDP synthesized gesture) lands on a resting place: back to peek at 390; at 320 with the line, on the full stop (344), the nearer one. |
| Analytics-off build | F1 (visitor) sends nothing. F2: signed in, the erase is asked once and the confirm has no usage-data sentence; with a failing erase it's retried as the same account. The engineer's off-build tests pass too. |

## 8. New findings, ranked

### N2. Low-medium (accessibility, older than this work). Profile's area chips point `aria-controls` at a panel that isn't there

- **Where:** app/profile.jsx:132. Each closed chip has `aria-controls="area-panel"`, but `#area-panel` is rendered only once an area is open (line 135). Since 0485d50, 18 Dec.
- **Steps (mocked):** a browser with one finished walk in Back Bay, then Profile.
- **Expected:** axe clean (AC-39 holds for every state on the page).
- **Actual:** axe `aria-valid-attr-value` (WCAG 4.1.2) on each chip.
- **Fix direction (the engineer's call):** set `aria-controls` only while the panel exists.
- **Test:** `qa-analytics-fixes.spec.mjs` › N2 (`test.fail` pin). AC-39's own axe helper leaves the chips out so it checks the states it names.

### N3. Low (copy; decision). On a build that sends no usage data, a failed erase still says "Your usage data couldn't be deleted"

- **Steps (mocked):** analytics-off build, signed in, delete walk history, with the erase answering 503.
- **Actual:** "Your walk history is deleted from your account and this browser. Your usage data couldn't be deleted just now, so ontheway tries again whenever you're signed in here."
- **Why it's odd:** the confirm a moment earlier said nothing about usage data (decision 1), and the Profile row reads "Not sent".
- **Decision:** decision 1 covers only the confirm. Either keep the line (data may have gone from another device) or hide the second sentence on such a build, where the retry stays silent.
- **Impact:** none today. Production would run the analytics-on build, and on an off build the 503 path is rare.
- **Test:** `qa-analytics-off.spec.mjs` › F2 "the erase fails" (the line is recorded as an annotation).

### N4. Low (decision). "Edits discarded" brings back a Walk this edit, but it saves as `made`

- **Steps (mocked):** Feed › Walk this › move a stop › Cancel › the "Edits discarded" toast's action › Save › Start.
- **Actual:** `origin: made`.
- **Why:** `startEditing` clears the Feed cue, and the toast reopens through it.
- **The spec:** its words ("including after that edit is cancelled, gives `made`") support this. The lead's rule ("Walk this keeps `feed` through the editor") arguably covers undoing a slip of the thumb.
- **Impact:** a rare path, and it lowers the social row only slightly.
- **Test:** `qa-analytics-fixes.spec.mjs` › O9 asserts today's `made`. If the lead wants `feed`, the assertion flips.

### N1. Test only (informational, the side item). The sync-contract flake: see §9

No product defect was found in the range itself.

### Harness notes (not product)

- Playwright's `context.setOffline(true)` sets `navigator.onLine` to false but still lets `page.route` answer requests. My first AC-22 draft therefore "sent" `analytics_off` while offline. The test now makes the fake server refuse too.
- Signed in, a reload of a saved custom walk never reopens with the fake Supabase. The link waits for an account pull the fake doesn't complete. I couldn't test that reload (gap 4). This is not evidence of a product defect.

## 9. The sync-contract flake (T5c and §8.2 / T5d)

**Cause: a same-millisecond tie, not the day boundary.**

**Mechanism:**
1. In §8, phone c writes `fav:c`, then syncs.
2. The fake's `before` hook makes phone a delete the history before c's push lands.
3. `applyReset` keeps an item not yet sent when its first-write stamp `t >= T`, where `T` is the reset's server time (lib/sync.mjs, `after`).
4. The write and the reset are normally 1–2 ms apart. When they fall in the same millisecond, `fav:c.t === T` and it is kept: instrumented run, `t = T = 1797813093421`.
5. T5c then sees two puts `[["reset"],["applied","applied"]]` and `fav:c` on the server.
6. §8.2 fails as a knock-on: `fav:c` is in phone b's keys and on the server.

**Evidence** (scratch copy of the test with logging; product code untouched; PGlite reads `Date.now`, so shifting `Date` moves the server's `now()` too):

| Run | Result |
|---|---|
| Real clock, 00:30–00:31 UTC | failed 3 of 3, then passed |
| Real clock, 30 runs of the repo file at 00:32 UTC | **4 of 30 failed** |
| Clock shifted to 12:00, 23:59:59, 00:00:01, 05:00 UTC | passed each time (gap 1–2 ms) |
| Clock ticking every 25 ms (as a busy machine can make a write and a delete share a tick), shifted to 12:00 and 17:00 UTC | failed 2 of 2: T5c and §8.2 |
| The same coarse clock on the repo file, real time of day, 12 runs | T5c and §8.2 failed in **10 of 12**. A P7-1 test failed in 2 of 9 counted runs (`claim.at + offset >= T`, the same tie, for an Add and a delete) |

The engineer's "near midnight" was a coincidence of timing; nothing in this path reads the date.

**Direction (not mine to change):**
- **Test:** make the order visible to the clock. In the `before` hook, wait a few ms between the write of `fav:c` and `deleteHistory()` (`fav:late` already waits 20 ms). Do the same for P7-1's Add and delete.
- **Product (a choice for the engineer and lead):** a tie keeps the item (`>=`). That is the safer side for "a memory must never be lost". The device's server-time estimate is only good to about half a round trip, so the product can't order a write and a delete within milliseconds anyway.

**Repro:**
- Run `node --test supabase/tests/sync-contract.test.mjs` 30 times; expect about 4 failures.
- Deterministic, at any time of day: preload a coarse clock with `node --import ./coarse.mjs --test supabase/tests/sync-contract.test.mjs`, where `coarse.mjs` is:

```js
const real = Date.now.bind(Date), step = 25;            // every 25 ms
Date.now = () => Math.floor(real() / step) * step;
const D = Date;
globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now()); } static now() { return D.now(); } };
```

T5c and §8.2 fail in most runs (10 of 12 here): a 25 ms tick makes the tie likely, not certain. Now and then a P7-1 test fails too, from the same tie. My scratch probes are deleted.

## 10. Privacy sweep and data per journey, compared

**Privacy (all mocked; same checks as last time, all pass):**
- P1 typed and saved distinctive secrets: a logged walk named "Zelda Secretwalk", a share link's title and stop names, a custom walk's place, a planned day. None appeared in any raw `log_events` body.
- Every event in every journey has exactly the envelope fields, allowed props only, required props present, values within `RULES`. R1: `{events}` only, the account link `{install_id}`, the erase `{p_install}`, each with the right token, and no host but the fake and the app.
- New values introduced by the fixes: the surfaces `near_me`, `pick_a_place`, `after_event` and `build_from_here`; origin `made`; prompt values on `walk_started`. All are tokens with no place in them.
- Near me's start point is part of an in-memory once-key (`trackOnce`'s third argument), never stored or sent.

| Journey | Last time: events, requests, bytes | Now | Why it changed |
|---|---|---|---|
| First launch (J1) | 3, 1, 994 | 3, 2, 667 (one event still queued when measured) | the list and Right now now wait a second on screen, so they go in a later batch |
| Guest walk, list to finish (J2) | 8, 4, 2,903 | 7, 4, 2,582 | no `suggestions_shown`: at 390×664 Right now sits under the tabs and is never seen (M2, as designed) |
| Walk link and two reloads (J5) | 11, 3 to 5, 3,311 to 3,674 | **5**, 3, 1,670 | the list's flash no longer counts on each load (M2's second cause) |
| Sign in, then out (J8) | 5, 3, 1,641 | 3, 3, 965 | the list wasn't on screen for a second before Profile |
| See what's sent, tester code, Off (J9) | 5, 3, 1,627 | 3, 3, 967 | the same |
| Privacy sweep (P1) | 13, 4, 4,653 | 12, 4, 4,337 | the same rule |

Batching depends on timing, so request counts vary between runs. Less is sent now, and what goes is what was seen.

## 11. Bundle

**Measurement:** production export, gzip (Node default level), the JS and CSS `/` loads at first paint. Both commits were built the same way from `git archive` copies: analytics on, mock Google, fake Supabase.

| | 13dfba2 (= fcb3de6's product code) | 3719864 | Change |
|---|---|---|---|
| JS, 13 files | 1,135.5 KB raw, 366.2 KB gzip | 1,137.2 KB raw, 367.0 KB gzip | **+0.8 KB gzip (+0.2%)** |
| CSS, 1 file | 29.7 KB gzip | 29.7 KB gzip | 0 |
| `index.html` | 2.8 KB gzip | 2.8 KB gzip | 0 |

This is actual weight on every first load, not perceived, and it is negligible. Last time's 365.9 KB for fcb3de6 differs by 0.3 KB from 13dfba2 here only because these copies had no git, so a shorter version string, and a different chunk split (14 files then, 13 now). The comparison above is like for like. I did not measure load time.

## 12. Coverage gaps

1. **Device or person:** VoiceOver reading the line; Safari `pagehide`/keepalive and bfcache; a real 30-minute return; Dynamic Type; whether people read the line.
2. **Production:** whether m2 is applied, its grants, and how the views behave on real rows. Only PGlite here.
3. **After an event, in the suite:** the e2e servers lack `NEXT_PUBLIC_EVENTS=on`, so `after_event` was tested once, on the production export (P1), not by a suite test.
4. **A signed-in reload of the Feed's Walk this copy:** the fake never completes the account pull the link waits for. O7 tests Back and Forward instead. Check a reload on a real account in the iPhone pass.
5. **Popular walks under Build from here:** the fake has no popular routes, so this is read, not run.
6. **Real Google spend:** mock calls only.

## 13. Files and commit

- `e2e/qa-analytics-fixes.spec.mjs` (new, 28 tests):
  - M2-1 to M2-6
  - O1 to O9
  - G1
  - AC-10, AC-22, AC-39 (light and dark)
  - W1, SH1 (390, 320, 1280)
  - N2
- `e2e/qa-analytics-views.spec.mjs` (new): V1 (the acceptance view on PGlite), V2 (`log_events` with the new values).
- `e2e/qa-analytics-off.spec.mjs`: adds F2, the erase answering and failing.
- One-off scratch checks, not committed: the production export (P1 to P4), the sync-flake probes. Their build folders and probe files are deleted.
