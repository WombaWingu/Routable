# Review: analytics wiring, third round of fixes (R11)

Range `ea07172..bd9f2be` on `feat/p0-sync`, reviewed read-only on 20 December 2026. Paths are relative to `~/bostonhacks/Routable-sync` unless given in full.

- **[mocked]**: I ran it, in the browser or as a unit test, with mock Google and a fake Supabase.
- **[read]**: I read the code but didn't run it.

## Verdicts

**(a) m2 can be applied to production as it stands.** In this range only its comments changed, and its tests pass. First add the missing list of `source` values (V-2): that is one line now, but a new migration once m2 is applied. Also check that production has no part of m2 yet; I had no production access.

**(b) The branch is fit for an internal deploy with analytics on, once m2 is applied.** I found no blocker and no must-fix.
- Fix V-3 before the deploy if you can, and in any case before anyone outside the team uses it.
- Settle V-1 before the first H1 read.

## Status of the findings

| Finding | Status | Evidence | Would its test fail without the fix? |
|---|---|---|---|
| M-1: Start with 2 stops counted as a suggestion | Fixed | Recorded as `walk_opened` source `made` and `walk_started` origin `made`, with the same walk id [mocked] | Yes: F13 expects `made` and no suggestion open [read] |
| S-2: `walks_browsed` at rest on phones | Fixed | Never recorded at rest on phones 320 to 430 px wide; recorded at 1280×800 [mocked] | Yes [read] |
| S-3: Log page left the sheet behind it active | Fixed | Nothing recorded behind Log; 60 Tabs never reached the sheet or map; the count comes back on Map [mocked] | Yes [read] |
| W-1: edge cases in the on-screen check | Partly: 3 of 4 points | The last report of a batch wins, a covering page restarts the second, and a resize re-measures the tabs. The desktop cut is still there (V-4) | Yes: the three tests fail on the old rule [mocked] |
| W-2: slivers counted as shown | Fixed, as you defined it | 8% and 25% don't count; 38% counts after one second. Written into spec §7.1 and the view's comment | Yes: fails on the old rule [mocked] |
| W-3: `made` missing from saved origins | Fixed | The list now comes from the allowlist | Yes: fails on the old file [mocked] |
| W-4: delete funnel's scope had two sources | Fixed | Signed in with the account's history not loaded: opened as `account`, deleted as `account` [mocked] | Yes [read] |
| W-5: delete text didn't mention usage data | Fixed | On the sending build, Usage data says the delete takes it too. On the build that sends nothing, neither the row nor the confirm mentions usage data [mocked] | Yes [read] |
| W-6: spec housekeeping | Partly | View comments are right. Three spec numbers are still stale (V-5) | The view-comment test fails on the old m2 [mocked]; nothing checks the spec's counts |
| W-7: suggested walk ids could be traced back | Fixed; see V-3 | See "Suggested walks' ids" | Yes: fails on the old file [mocked] |
| W-8 / N2: area chips' `aria-controls` | Fixed | axe finds nothing, chip closed and open, light and dark [mocked] | Yes: the known-failure pin is gone [read] |
| N1: flaky sync test | Fixed for the reported test | 20 of 20 runs pass; a sibling test can still tie (V-5) [mocked] | Not applicable |
| N3: failed erase on the build that sends nothing | Fixed | The message says only that the walk history is deleted, and the erase stays queued for retry [mocked] | Yes [read] |
| N4: origin after "Edits discarded" | Fixed | From the Feed the walk starts as `feed`, from the list as `made` [mocked] | Yes [read] |

## New findings

There are no blockers and no must-fixes.

### V-1. Should fix: the "shown" count depends on the phone's layout, and taps put part of it back

This follows from the definition chosen for W-2; it isn't a coding mistake. The rule is in `lib/on-screen.mjs:7`, and the tap calls are in `app/route-list.jsx` (lines 117 and 211–236).

A list counts once a third of its first card has been clear of the tabs for a second, and a tap on it counts it at once. At rest, these states stay under a third. Window sizes are close to Safari's with its toolbars showing, not measured on a device [mocked]:

| List and state | First card above the tabs | Counted |
|---|---|---|
| Right now, no plan: 320×568, 375×548, 360×640 | 6–27% | No |
| Right now, no plan: 375×629 and larger | 45–91% | Yes |
| Right now with a plan (Next up sits above it): every phone, 320 to 430 px wide | 0–27% | No |
| Pick a place: 375×548, 360×640, 375×629 | 0%, 18%, 31% | No |
| Pick a place: 390×664 and larger | 44–100% | Yes |
| Near me and Find stops after it: 360×640 | 16%, 32% | No |
| Walks list: every phone | 0% | No (by definition: the first walk card sits below the fold) |

- **Effect:** in the "No" states, people who look add nothing to the acceptance denominator, but people who tap add the full count at once.
- **Repro:** at 360×640, 3 seconds of looking recorded nothing. Tapping the first pick and starting it recorded 2 picks shown, one open and one start [mocked].
- **Impact:** acceptance reads highest where the layout hides the picks. On phones, that includes everyone with a plan. H1 compares acceptance by condition, so a condition that moves the cards would change the number for that reason alone. Nothing recorded shows which app opens were affected.
- **Direction:**
  - Add `via` (`view` or `tap`) to `suggestions_shown`, in m2 and in the device's list, while m2 can still be edited in place. The read can then leave out, on both sides of the ratio, app opens where the picks counted only because of a tap.
  - Or judge the card's top (photo and title, about 64 px) instead of a third of its height.
  - At the least, write the bias into the metric's definition before the H1 read.

### V-2. Should fix before m2 is applied: `walk_opened.source` has no list of allowed values [read]

- **Where:** m2 line 68 and `lib/analytics-allowlist.mjs:59` only cap `rank`. The acceptance view reads `source` at m2 line 573.
- **Problem:** the spec (line 113) and m2's own comment (line 62) say every prop a metric reads has its values listed. This one doesn't.
- **Impact:** a typo, or a new value from S-1, would be accepted and would quietly drop out of acceptance.
- **Direction:** in both places, list the nine values the app already uses for `walk_started.origin`: catalogue, suggestion, from_here, discover, saved, today, link, feed, made.

### V-3. Should fix: a random key is kept on the phone where usage data is off or in Europe [mocked]

- **Where:** `trackWalk` (`app/page.jsx:880`) works out the walk's id, which creates the key, before `track` checks whether usage data is allowed.
- **What happens:** with the switch off, or in a European time zone, opening a suggested walk writes `rt2:analytics:secret` to the browser. Nothing is sent, and no event or install id is stored.
- **Why it matters:** the screens spec says "Nothing is kept or sent" in these cases (`docs/designs/2026-12-20-analytics-screens.md:213`). In Europe, keeping it without consent is the kind of question the foundation spec already leaves to a lawyer (line 334).
- **Direction:** create the key only when an event will be recorded, or keep it in memory while usage data is off. Extend the AC-14 test to check that no new `rt2:` key is written.

### V-4. Can wait: on desktop, the tab cut runs across the whole window [mocked]

This is W-1's fourth point, still open (`bottomCover()`, `app/usage.jsx:21`). On desktop the tabs sit beside the side panel, but the rule still cuts 82 px across the full width.

At 1280×800 with a plan, 62% of the first walk card shows in the panel, clear of the tabs, and `walks_browsed` isn't recorded. No view reads that event yet, but H1's query will.

**Direction:** where the sheet is a side panel, cut only where the tabs overlap the card.

### V-5. Can wait: small ones

- **N1's sibling:** "P7-1: an Add tapped after the delete still lands" (`supabase/tests/sync-contract.test.mjs:439`) can still tie. With a 25 ms clock it failed 5 of 42 runs [mocked]. Add the same `apart()` wait after the `before` delete in `waitingAdd`. It affects tests only: the app doesn't use the sync client yet.
- **Stale spec numbers (W-6), all in `docs/designs/2026-12-19-p0-analytics-foundation.md`:**
  - line 589 says 10 metrics tests; there are 14
  - line 692 says 61 analytics tests; there are 71
  - line 422 gives `saveForLater` as line 1445; it is now 1667
- **Spec line 207** says the key is also replaced on "every reset heard later". That path is in the sync client, which the app doesn't use yet [read].
- **Two gaps in the shown rule [read]:**
  - Tapping Right now's "Not for me" doesn't count the picks as seen, though the person plainly saw them.
  - A place card opened over the sheet doesn't stop the cards behind it from counting. The definition names only Profile, the Feed and Log.
- **Also seen, already in QA's list as N6:** a Modify edit brought back by "Edits discarded" can't be saved until something else changes; the button says "No changes yet". It is older than this range (8052da2).

## The "shown" rule

- **Is it sound?** The mechanism is: all six of its unit tests pass, and four of them fail on the old rule [mocked]. The weak part is the definition combined with counting taps at once (V-1).
- **Is it the same everywhere?** Yes. Right now, the Near me and Pick a place lists, Next up's prompt and the walks list all use the same check. Build from here counts as it opens, by earlier decision.
- **What it leaves uncounted at rest:** the states in V-1's table, plus the desktop case in V-4.

## Suggested walks' ids

- **Can an id give away where the person was?** Not by testing lists of places. The hash includes a random key that stays on the phone; only someone with that phone's storage could check places against it.
- **Is the key ever sent, or kept after an erase?** Never sent: it wasn't in any request body. "Delete my walk history" removes it, and the next suggested walk gets a new key and a different id [mocked]. A failed erase also removes it [read].
- **Does the same walk on the same install keep its id?** Yes, including after a reload [mocked]. The id changes on another install, after an erase, or if the browser clears the site's storage. A signed-in person on two devices can therefore show the same suggested walk as a "different route" in `north_star_30d_different_route` [read].

## S-1 and S-4

Nothing in this range makes either one harder.
- **S-1:** if its answer adds a new source value, put that value in V-2's list before m2 is applied.
- **S-4:** the key survives a reload, so a suggested walk keeps its id across one. Both of S-4's possible fixes need that.

## Scores

| Dimension | Score | Evidence | What would raise it |
|---|---|---|---|
| Reliability and control | 3 | M-1, S-2, S-3, N3 and N4 behave as specified; 689 of 689 tests pass [mocked] | V-4, N1's sibling test, a pass on a real iPhone |
| Accessibility and legibility | 3 | Tab stays on the Log page; area chips pass axe, light and dark [mocked] | VoiceOver on both, and 200% text |
| Visual excellence and consistency | Not tested | The only visible change is one sentence under Usage data; I ran no visual review | A visual pass on that row |
| Relevance and decision quality | 2 | Acceptance depends on where the cards rest (V-1), and an unknown source isn't refused (V-2) | V-1 and V-2, then a dry run of the views on the first internal week |
| Emotional clarity and user agency | 3 | Delete and failure messages now match what each build actually does [mocked] | V-3, so "off" keeps nothing |
| Privacy, cost and performance | 3 | Ids can't be traced with a list of places, the key is never sent, and no script asked for an outside host [mocked] | V-3, and a check of what production sends after the deploy |

## Commands and results

- `npm test`: 689 passed, 0 failed; hook guards 7 of 7.
- **New tests against the old code** (copies from `ea07172` in my scratch folder):
  - the W-3, W-7 and view-comment tests fail, as they should
  - the on-screen tests fail 4 of 6 on the old rule: W-1's three and W-2
- **`supabase/tests/sync-contract.test.mjs`:** 20 of 20 runs passed on the normal clock, and 37 of 42 with a 25 ms clock. All 5 failures were in the P7-1 test above.
- **My browser scripts, on port 3401 only,** against builds with analytics on and off. They covered the cards at rest (phones and desktop), M-1, S-3, W-4, W-5, W-7, W-8 (axe), N3, N4, the tap rule (V-1) and the stored key (V-3).
- **Refused hosts:** none, in every script that listed them. One measuring script, `heights.mjs`, didn't list them.
- Port 3401 was free before I started. My server is stopped and the port is free again. I changed nothing in the checkout; the two e2e files `git status` shows are QA's.
- Scripts and screenshots are in `/private/tmp/claude-501/s/189997467184/scratchpad/pw3`.

## Not tested

- The Playwright suite and the Postgres server tests: they need ports other than 3401.
- A real iPhone, Safari or VoiceOver.
- Production: the host and consent checks, the live database, and whether any of m2 is already there.
- Real Google.

## Decisions for the user

1. **How should acceptance treat picks nobody was recorded seeing (V-1)?** I'd add `via` now, because it costs one line while m2 can still be edited. Changing the rule can come later if the data shows it's needed.
2. **Should S-1 be settled before m2 is applied?** I'd settle it first: if its answer adds a source value, waiting means a second migration.
