# Review: fixes to the analytics wiring (13dfba2..3719864, feat/p0-sync)

Independent critical review, read-only, 20 Dec 2026. Checkout: /Users/poklacki/bostonhacks/Routable-sync at HEAD 3719864. Code references below are relative to that checkout.

Evidence labels:
- **[mocked]**: I ran it against my own dev server on :3401, with mock Google and a fake Supabase answered inside the page. The browser mapped ontheway.one to 127.0.0.1 and refused every other host; map tiles got a grey pixel. The list of refused hosts was empty in every run, so no request left the machine.
- **[read]**: taken from the code or the docs.

## Verdicts

**(a) Is the edited m2 fit to apply to production? Yes, as it stands.**
- The in-place edits are small and the SQL suites cover them:
  - `history_deleted` now takes `scope` only.
  - `walk_started.origin` gains `made`.
  - `recommendation_acceptance_weekly` counts `suggestion` and `discover` opens that are started later in the same session, over every `suggestions_shown` count.
- The contract test checks that the device's lists equal the migration's, and pushes every RULES value (including `made`) through the real `log_events`.
- The metrics tests cover decision 3 (`made` reads as cue `self`; today with next_up and from_here with finish_suggestion read as cue `app`) and decision 28 (numerator 2, denominator 8).
- `npm test`: 682 passed, 0 failed, on PGlite 0.3.16 (Postgres 17.5) [mocked].
- Nothing I found needs m2 changed, with one exception that depends on a decision: if the Feed's curated picks get an origin value of their own (S-1, option b), add it to the enum before applying. After that it takes a new migration.
- Caveats:
  - Not run on real Postgres 17.12 (see "Could not test").
  - I didn't look at production at all, so check there with select-only queries that no part of m2 already exists before applying.

**(b) Is the branch fit for an internal deploy with analytics on, once m2 is applied? Yes, after M-1 is fixed.**
- M-1 is a one-line change, and the walks it mislabels can't be told apart afterwards.
- S-3 is one word; ship it with M-1.
- S-1 needs the user's decision before the gate is read on 31 Jan.
- S-2 and S-4 should be done before the first H1 read.

## Status of the findings this range claims to fix

| Claimed fix | Status | Evidence | Would its test fail without the fix? |
|---|---|---|---|
| M1 / D1: `prompt` for Next up and From here | Fixed | `PROMPT_OF` at walk start; e2e F13 rows; metrics test (cue `app`) [read] | Yes [read] |
| M2: shown events only once on screen | Fixed in the main; leftovers are S-2, S-3, W-1, W-2 | Nothing recorded under Profile or the Feed in 4 s. Right now isn't recorded when it is below the tabs (320×568 at 200%; 390×664 with a Next up). It is recorded when visible at 320, 390 and 1280 [mocked]. The walk-link flash e2e covers the flash case | Yes (flash and scroll tests) [read] |
| S1 / D5: a new app open after 30 min | Fixed | A second `app_opened`, and the surfaces recorded again under a new session after a 31-min hide [mocked, pw2/logpage.mjs]; unit test | Yes [read] |
| S2: missing erase function (PGRST202), and the erase on the off build | Fixed | **On build, guest, PGRST202:** one erase `{p_install}`, the notice "Your walk history is deleted from this browser.", nothing owed, no retry after a reload. **Off build:** a guest with an old install id gets one erase `{p_install}`; a guest who never had the on build gets none; no `log_events`; the confirm leaves usage data out [mocked]. Unit tests cover 404 PGRST202 vs 404 `{}` vs 503 | Yes [read] |
| S3 / D4: origins, `made`, reload, Forward | Fixed | List walk then reload keeps `catalogue`. Right now pick then reload keeps `discover`, with no second `walk_opened`. A Feed pick keeps `feed` through Back and Forward (Forward re-records `walk_opened`; harmless, since acceptance counts distinct pairs). `history.state` holds `{routable, origin}` plus Next's own keys. URLs hold only `?walk=<id>` [mocked]. e2e rows cover made, Walk this and Modify | Yes [read] |
| C1: delete funnel | Partly: only the funnel note in the spec | See W-4 | n/a |
| C2 / decision 5: no counts in the deletion record | Fixed | `history_deleted {scope: "browser"}` only [mocked]; contract test | Yes [read] |
| C7 / decision 4: link guest who walked skips Welcome | The behaviour was already there (`hasStoredProfile()` at 13dfba2 `app/auth-gate.jsx:53`); the new e2e is a guard | [read] | Probably not: it should pass on 13dfba2 too (not run) |
| C10 / D2: list rest after Welcome | Fixed | 320×568 at 200%: Welcome scrolled to 652, the list rests at 344 (= peek), the line sits at 98–367, above the tabs at 486. Also right at 390×844 and 1280×800. Sign-in from Welcome rests at peek. A returning guest rests at peek with and without the line [mocked] | Yes [read] |
| D3: baseline taken before the await | Fixed | [read]; unit test | Yes [read] |
| Welcome focus guard | Fixed | Sign in → Email; Back → the heading; Create → Name; a field focused in the same frame keeps focus; keyboard Enter → Name [mocked] | — |
| Walk sheet snapping | No regression seen | At 390×844 and 320×568: loads at peek; handle goes peek↔full; closed → peek; a walk and back → peek; edit and cancel normal [mocked] | — |

## Findings

### Blocker
None.

### Must fix

**M-1. "Start with 2 stops" counts as an accepted recommendation** [defect]
- **Where:** `app/page.jsx:2328` (`onStartTwo={() => planFromStart({ stops: [next] })}`) leads to `openSuggestion`, `app/page.jsx:677–680` (`walkOrigin.current = "suggestion"`, `walk_opened {source: "suggestion"}`). The button at `app/route-list.jsx:258` doesn't call `shown()`.
- **Repro** [mocked, 390×844, pw2/origins.mjs]:
  1. Pick a place → Boston Common.
  2. Add a place you already know → Public Garden.
  3. Wait for the three third stops.
  4. Start with 2 stops → Start walk.
- **Recorded:**
  - `suggestions_shown {surface: pick_a_place, count: 3}`
  - `walk_opened {source: suggestion, walk_id: preview:klfhlpkaonllhghh}`
  - `walk_started {origin: suggestion}`
- **Impact:**
  - The person chose both stops and turned down the three recommendations, yet `recommendation_acceptance_weekly` counts the walk in its numerator (m2:568–574).
  - Tapped within a second of the third stops appearing, or while they sit under the tabs, the numerator gains a walk and the denominator gains nothing.
  - The id is a `preview:` hash like every suggestion's, so these walks can't be separated later.
  - No test covers this button: `e2e/analytics-review.spec.mjs` never uses "Start with 2 stops".
- **Direction:** treat it as a walk you made, under decision 3's rule:
  - origin `made`, which m2 already allows;
  - no `walk_opened` with source `suggestion` (`source` is a free token, so m2 needs no change);
  - add an F13 row for it.

### Should fix

**S-1. The Feed's curated picks count as a social cue** [definition; needs a decision]
- **Where:** `app/page.jsx:2425` (`RoutablePicks … onOpenWalk={id => openWalk(id, false, null, "feed")}`, unchanged since 13dfba2). m2:403 turns origin `feed` into cue `social`; m2:614 is the gate's social row. Spec line 513 and the F13 test now enshrine it.
- **Repro** [mocked, pw2/origins.mjs]: as a guest, Feed → "From ontheway — Walks we picked for this time of year." → first pick → Start walk. Recorded: `walk_opened {source: feed, walk_id: southie-brunch-to-snowport}` and `walk_started {origin: feed}`.
- **Impact:**
  - A walk the app picked counts in the gate's "from a link or the feed (a social cue)" row and in H4 ("friends' reusable walks are actionable social proof"), and drops out of "self-prompted only".
  - A guest's Feed holds only these picks, so every guest Feed walk counts as social.
  - The Super Plan's H4 test is a template card from a known friend versus a curated public choice; this merges the two arms.
  - It can be corrected later, because curated picks carry catalogue slugs and friends' walks carry `share:` or `custom:` ids. So it doesn't block the deploy, but it must be settled before the gate is read.
- **Direction** (pick one):
  - (a) open curated picks as `discover` and record `suggestions_shown {surface: "feed"}` (no m2 change; they then count as recommendations);
  - (b) give them an origin of their own (add it to m2's enum before applying);
  - (c) keep `feed`, and make the cue `social` only when the walk id isn't a catalogue slug.

**S-2. `walks_browsed` is recorded with no walk on screen** [defect against what the event means]
- **Where:** `app/route-list.jsx:296–298`. The observed box is the whole `.route-list` section ("What now and walks": Find a walk, Right now and the list).
- **Repro** [mocked, pw2/onscreen.mjs; pw2/shots/onscreen-320x568.png]: a returning guest on the list at rest. At 320×568, 390×664 and 390×844, no part of the first walk card is above the tabs. Yet `walks_browsed {surface: list}` is recorded a second after every app open.
- **Impact:** on phones the event means "the list was the first screen", so H1's list-versus-intent reading (the spec's H1 row uses it) carries no signal. No view reads it, so m2 is unaffected.
- **Direction:** observe the walk list itself ("Walks in Boston" and its cards), not the whole section.

**S-3. The "Log a past walk" page doesn't hide the list, for the on-screen rule or for keyboards** [defect; the keyboard part predates this range]
- **Where:** `app/page.jsx:2123` reads `const overlay = showProfile || showFeed || undefined;`.
  - The Log page (`.log-form-page`: fixed, inset 0, z-index 50) isn't in that list.
  - `useOnScreen` treats the list as covered only when it is inside an `inert` element (`app/usage.jsx:43`).
- **Repro** [mocked, pw2/covered.mjs and pw2/logpage.mjs]:
  1. Open the app, go straight to Profile, then Log a past walk. The list under the Log page gets recorded (`suggestions_shown`, `walks_browsed`).
  2. On the Log page, hide the tab for 31 min and come back. That is a new app open (a second `app_opened`), and the hidden list is recorded again under the new session: list records go from 2 to 4.
  3. On the Log page, Tab runs out of the page into the map's controls, then every control of the list behind it: Near me, Pick a place, the Right now cards, search, filters, each walk.
- **Impact:** a small over-count of all three on-screen events. Keyboard and screen-reader users can reach a page that is hidden.
- **Direction:** add `showLog` to `overlay` (one word). Change the spec's On screen rule from "under Profile or the Feed" to "under any page".

**S-4. A reload between opening and starting loses the acceptance** [defect, or a limit to write down]
- **Where:** the session id lives only in memory (`lib/analytics.mjs:178`), and the spec says a reload records no new `walk_opened`. m2:570–572 pairs an open with a start only inside one session.
- **Repro** [mocked, pw2/history.mjs]: Right now pick → reload on its page → Start walk. `walk_opened {source: discover}` lands in session 240590d2 and `walk_started {origin: discover}` in e738eeed. The origin survives (good), but the view never pairs the two. `ms_since_open` also restarts at the reload.
- **Impact:** acceptance is under-counted, and decision time shortened, whenever the page reloads between choosing and starting. On iPhones Safari often reloads a backgrounded tab, which is exactly the "choose now, walk later" pattern.
- **Direction:** either:
  - keep the session (id, seq, openedAt, the once-set) in sessionStorage so a reload continues the same app open; or
  - re-record the open on a reload (acceptance counts distinct session–walk pairs, so nothing is counted twice);
  - failing both, add it to the spec's known limits before the H1 read.

### Can wait

**W-1. Edge cases in `useOnScreen`** [small defects]
- `app/usage.jsx:47` reads the first IntersectionObserver entry of a batch (`([entry])`). When one callback carries both "entered" and "left" (a fling on a busy main thread), the stale first one wins. Use the last entry [read].
- After Profile or the Feed closes, the once-a-second check for a covering page records at its next tick, not after a fresh second: 649 ms after closing Profile [mocked].
- The tab bar's height is measured once (`bottomCover()`), so rotation or a text-size change keeps the old margin [read].
- On desktop the 82 px cut runs across the whole viewport, although the tabs sit to the right of the panel. This only under-counts, and harmlessly [mocked].

**W-2. Slivers count as shown** [definition; the spec's "at least partly" allows it] [mocked]
- At 320×568, Right now is recorded with 14 px of its card photos above the tabs and no title readable. At 390×844 with a Next up, 54 px.
- `count` is every pick in the carousel, though about 1.5 show at 390 px.
- So the acceptance denominator means "offered while partly visible", not "seen". Fine if intended; say so in the metric's definition.

**W-3. `lib/walk-session.mjs:7`: `ORIGINS` lacks `made`** [read]
- Its comment still cites `walk_events`, which the app no longer writes.
- An editor walk in progress loses its saved origin across a reload. Today the walk's own `?walk=custom:` history entry restores `made` anyway, so the effect is close to zero. One-word fix.

**W-4. Second half of C1: the funnel's `scope` comes from two sources** [read]
- `history_delete_opened` takes it from `savedToAccount` (`app/profile.jsx:663`, fed by `historySynced` at `app/page.jsx:2402`).
- `history_deleted` and `history_delete_failed` take it from `signedIn` (`app/page.jsx:2416`).
- A signed-in person whose history hasn't synced opens the delete as `browser` and completes it as `account`.

**W-5. Off-build copy** [mocked, pw2/offbuild.mjs]
- The Usage row says "“Delete my walk history”, at the end of this page, deletes the usage data sent about you too." (`app/usage.jsx:169`), right under "No usage data is sent from this browser, whatever you choose here."
- Meanwhile the confirm leaves usage data out on that build, per decision 1.
- The sentence is true, since the erase is asked for on any build, but it reads as a contradiction.
- The screens spec's AC-36 still expects the sentence in every confirm; that spec wasn't touched in this range.

**W-6. Foundation spec housekeeping** [read]
- The header and §8 still say 90/90, metrics 10 and device 61/61; `npm test` is now 682/682.
- Line 140 still says "not yet wired into the app".
- Line references such as `app/page.jsx:1322` are stale.
- The same rule is called "decision 2, 20 Dec" in the spec and "decision 28, 20 Dec" in the SQL comments.
- The view comments still open with "v1 2026-12-19 (decided)" although their definitions were settled on 20 Dec.

**W-7. Privacy copy, older than this range** [read]
- Near me and Pick a place walks are sent as `preview:` plus a hash of their stops' place ids in order (`lib/analytics.mjs:84–99`).
- Pick a place's first stop is the place the person said they are at now. With a list of Boston place ids, the team could recover it.
- The Usage row says "Never your name, your location…" and warns only about "a walk you made".
- Either leave the start stop out of the hash, or widen that sentence.

**W-8. Accessibility, older than this range** [mocked: axe on Profile]
- `aria-valid-attr-value`: the area chips' `aria-controls="area-panel"` points at a panel that exists only while an area is open (`app/profile.jsx:132–135`).
- axe's other two hits on Profile came from my own seeded data and are not real.

## Scores (Super Plan §7, 0–4)

- **Reliability and control: 3.**
  - Evidence: 682/682 tests; the delete and erase paths hold under PGRST202 and on the off build; origins survive reload, Back and Forward; the sheet rests where it should [mocked].
  - Not 4: S-3 and S-4; nothing run on a real device.
  - Raise with: S-3, S-4, and a pass on Safari on an iPhone.
- **Accessibility and legibility: 3.**
  - Evidence: Welcome focus is fixed; the first-launch line is whole and above the tabs at 320×568 with 200% text [mocked].
  - Not 4: Tab reaches the hidden list behind the Log page (S-3); W-8; no VoiceOver.
  - Raise with: S-3, W-8, a VoiceOver pass.
- **Visual excellence and consistency: 3** (narrow scope).
  - Evidence: rest positions are consistent at 320, 390 and 1280 px, with and without the line [mocked].
  - This range makes no layout changes, and I ran no impeccable critique.
- **Relevance and decision quality: 2.**
  - The metrics the gate and H1 read have four labelling or definition errors: M-1 inflates acceptance, S-1 inflates the social cue, S-2 empties the browse signal, S-4 under-counts acceptance.
  - Raise with: fix M-1 and decide S-1, S-2 and S-4 (score 3); then a dry run of the views on a week of internal data (score 4).
- **Emotional clarity and user agency: 3.**
  - Evidence: deleting never shows a false failure; the confirm promises only what the build does; the switch and the line are unchanged [mocked].
  - Not 4: W-5, W-7.
- **Privacy, cost and performance: 3.**
  - Evidence: nothing new leaves the browser (request log, refused-host list empty) [mocked].
  - The origin lives only in `history.state`, never in a URL or a share [mocked].
  - The off build sends only the person's own erase [mocked].
  - No Google calls were added in this range [read].
  - Not 4: W-7, and no check against production.

## Privacy, sync and billing
- **Privacy:**
  - No new kind of data leaves the browser.
  - `history_deleted` now sends less.
  - The erase goes with the person's own session or install id.
  - The consent gate is unchanged (`track()` checks the switch and `enabled()` before queueing) [read].
- **Sync:** no change.
- **Billing:** no new Google calls. "Start with 2 stops" builds a route, as it did before this range.

## Commands run and results
- `npm test`: 682 passed, 0 failed; hook guards 7/7.
- Analytics-on dev server on :3401 (`NEXT_DIST_DIR=.next-review`, mock Google, fake Supabase at `e2e.supabase.invalid`). Scripts run: smoke, onscreen, covered, welcome, focus, origins, history, logpage, snapping, erase.
- Analytics-off server on the same port, for offbuild.
- Both servers are stopped and port 3401 is free.
- Scripts are in /private/tmp/claude-501/s/189997467184/scratchpad/pw2/ and screenshots in /private/tmp/claude-501/s/189997467184/scratchpad/pw2/shots/.
- Working tree: the checkout has uncommitted files I didn't make, presumably QA's: ` M e2e/qa-analytics-off.spec.mjs`, `?? e2e/qa-analytics-fixes.spec.mjs`, `?? e2e/qa-analytics-views.spec.mjs`. I wrote nothing in the repo.

## Could not test
- `npm run test:pg17` (real Postgres 17.12): it opens a second port, and I was limited to 3401.
- Production: not touched at all, not even `list_migrations`.
- Real devices: a real iPhone and Safari (tab reloads after backgrounding, IntersectionObserver under real flings), VoiceOver, 844×390 landscape and rotation. On the sheet I tested only handle taps and scripted scrolling, not drags.
- Other flows: multiple tabs, and signed-in flows on the analytics-on build beyond what the e2e covers.
- The project's Playwright suite: that is QA's lane.

## Decisions needing the user
1. What are the Feed's curated "From ontheway" picks: a social cue (as now), a recommendation (`discover`), or an origin of their own? If their own, decide before m2 is applied.
2. Should a page reload continue the same app open (keeps acceptance and decision time across Safari's tab reloads) or start a new one (as now)?

(M-1 doesn't need the user: decision 3 already says a walk you made is `made`.)

## Next step
1. Fix M-1 and S-3, each about one line, with an F13 row and a test that the Log page covers the list.
2. Get the two decisions above.
3. Apply m2, with the new origin value if decision 1 asks for one, then deploy internally.
4. Do S-2, S-4 and W-1 before the first H1 read.

Skipped: the pg17 suite, a real iPhone, VoiceOver and anything in production. Risk: walks mislabelled by M-1 can't be separated after the fact, so fix it before analytics goes on.
