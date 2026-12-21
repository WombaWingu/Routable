# QA: the R11 analytics fixes, round 3, feat/p0-sync ea07172..bd9f2be

Quality engineer, 21 Dec 2026 (runs from 02:17 UTC). This re-tests the third round of fixes: my N1–N4 (`2026-12-20-qa-analytics-fixes.md`) and the second review's M-1, S-2, S-3 and W-1 to W-8 (`2026-12-20-analytics-fixes-review.md`). S-1 and S-4 wait for the user and are out of scope. I wrote my own tests in `e2e/qa-analytics-round3.spec.mjs` and read the engineer's only to avoid repeating them.

**Evidence kind:** every result is **mocked** unless a line says otherwise: mock Google, a fake Supabase answered inside the page, PGlite for the SQL. The browser opened the analytics-on build as `ontheway.one`, mapped to this machine. Nothing here is live Google, production, a physical device or a person. Supabase was answered or blocked in every browser script. Three of my scratch geometry probes didn't block map tiles, so they loaded real OpenStreetMap tiles; no personal data was involved.

**Ports:** 3297 and 3298 were free, and only they were used. My servers are stopped.

## Verdict

| Step | Ready? | Gating items |
|---|---|---|
| Internal deploy, analytics on | **Yes** | 1. Settle S-1 before m2 is applied, if the answer could give the Feed's picks an origin of their own: that changes m2's list. 2. The user's yes to apply m2 as at `bd9f2be` (only its comments changed in this range), then a select-only check. 3. The critical reviewer's verdict on this range (filed at `b671315`; I haven't read it, so this judgement is independent of it). In the first week: the iPhone pass. |
| Closed beta | **Not yet; close** | 1. The iPhone pass (VoiceOver, Safari's `pagehide` and keepalive, a real 30-minute return, Dynamic Type, real flings). 2. **N5 fixed**: an outside tester could wipe their account after a confirm that says "from this browser". 3. S-1 and S-4 decided, and C1 (below) before H1 is read. 4. About a week of internal data read through the views. |
| Public release | **No** | All of the above, plus: 1. a week of `api_usage` reconciled with Google's billing console; 2. first-time users reading the line (human); 3. N6 and N7 fixed. |

Every finding is fixed except one part of W-1, the desktop cut, which this range didn't claim to fix (N8). The sync flake is gone. The two metric errors that would have polluted the first weeks of data (M-1 and S-2) no longer happen.

## 1. The findings, re-tested

| Finding | Status | My evidence |
|---|---|---|
| N1 sync flake | **Fixed** (test only) | `npm test` 5 of 5 clean. `sync-contract` alone 30 of 30 on the real clock, and 12 of 12 on my 25 ms coarse clock. The old test file on the same code: 12 of 12 failed. The fix waits 30 ms, so a clock coarser than that would still tie (8 of 8 failed at 50 ms). Node's clock ticks every 1 ms, so this is only a note. |
| N2 / W-8 area chips | **Fixed** | N2 passes unpinned, closed and open. My AC-39 axe helper now covers the chips too. |
| N3 off-build failed erase | **Fixed** | F2, tightened: with the erase failing, the line stays exactly "Your walk history is deleted from your account and this browser.", and the erase is still retried. |
| N4 Edits discarded | **Fixed as decided** | O9 now expects `feed`. Control R3-N4: a list walk's discarded edit brought back is `made`. Testing it found N6. |
| M-1 Start with 2 stops | **Fixed** | R3-M1: opened and started as `made` under one `walk_id`; nothing accepted; the three third stops it turned down stay in the denominator. R3-M1b (control): adding a third stop instead is `suggestion`, accepted once. |
| S-2 walks_browsed | **Fixed** | Section 2, at four sizes. A tap on a 15% sliver counts at once, before its `walk_opened`. One consequence for the lead: C1. |
| S-3 Log page | **Fixed** | R3-S3: no control in the list or map can take focus under it. A 31-minute return on it opens a new app open and records nothing under it. After Map, Right now records in the new app open. Logging a past walk still works (P1). |
| W-1 edge cases | **Three of four fixed** | (a) Last entry of a batch: unit test only; a browser can't be made to batch on demand. (b) A fresh second after Profile closes: 1,050 ms on dev, 1,007 ms on the export (it was 649). (c) The bar measured again on resize: R3-W1b, which fails on a build without the listener. (d) The desktop cut: **still there, N8**. |
| W-2 slivers | **Fixed as defined** | Section 2: 27% of the first pick isn't shown; 42% is. |
| W-3 origin after a reload | **Fixed** | R3-W3: started, reloaded mid-walk, resumed, ended and started over: `made` both times, with the same `walk_id`. |
| W-4 delete scope | **Fixed** | R3-W4: signed in with the history unreadable, the delete opens and completes as `account`. Its confirm still uses the old source: N5. |
| W-5 off-build copy | **Fixed** | F1, extended: the Usage row doesn't mention deleting usage data. |
| W-6 housekeeping | **Fixed** [read] | The device test counts (71 and 6) match, three line references land where they say (I didn't recount the 97 SQL tests), no "decision 2" is left, and m2's diff is comments only. |
| W-7 suggested-walk ids | **Fixed** | R3-W7: the id is the hash keyed with this install's secret, not the plain hash of the stops; the same at open and start; the secret is in no request; the erase replaces it. |

### The engineer's edits to my tests

Every edit keeps the test's intent, and none loosens it beyond the new rule.

| Edit | Verdict |
|---|---|
| J1 | Same three events, still nothing before the line's second. The list's event now needs a scroll. |
| M2-4 (three sizes) | Kept. Its helper, `seeWalks`, can't lift the sheet from its rest at 390×844: 120 px wheel steps snap back. It failed 4 of 4 on the production export, though it passed on dev. I turned snap off in that test: 12 of 12 on the export. |
| M2-5 | Stricter: the walk cards are in view when Profile opens. |
| M2-6 | Kept. After its scroll at 390×664 both Right now (48 to 239 px) and the first walk card (404 to 522) are whole above the tabs (582), so the hidden-tab check still covers both. Measured 3 of 3. |
| O9 | Follows the lead's decision. |
| Axe helper, N2 | Stricter: the chips are no longer left out, and both states are checked. |

## 2. The on-screen rule on the production build

Production export of HEAD: analytics and events on, mock Google. My measurement is independent of the product's: the share of the first card in view, clipped by the window, scrolling parents and the bar. Dev gave the same figures. "Yes" means recorded.

**The list, at rest, then after a scroll that brings the first walk card up:**

| Size | Next up | Right now | Walk cards | After the scroll |
|---|---|---|---|---|
| 390×664 | none | 55%, yes | 0%, no | all recorded, once each |
| 390×664, a plan | 100%, yes | 0%, no | 0%, no | all, once each |
| 390×844 | none | 91%, yes | 0%, no | all, once each |
| 390×844, a plan | 100%, yes | **27%, no** | 0%, no | all, once each |
| 320×568 | none | 6%, no | 0%, no | all, once each |
| 320×568, a plan | 100%, yes | 0%, no | 0%, no | all, once each |
| 1280×800 | none | 100%, yes | 100%, yes | the same |
| 1280×800, a plan | 100%, yes | 100%, yes | **62% in view, no** (N8) | all, once each |

So at rest on a phone, `walks_browsed` is never recorded. It takes a scroll to the walk cards or a tap on one.

**Walks offered from a start, at rest with no touch** (Pick a place / Near me / Find stops after it, three offered each):

| Size | First walk in view | Recorded at rest |
|---|---|---|
| 390×664 | 47% / 42% / 51% | yes, all three |
| 390×844 | 100% each | yes |
| 320×568 | 0% each: the first walk rests under the tabs | no; a tap records it |
| 1280×800 | 100% each | yes |

After a tap, each is recorded exactly once. Find stops after it needs events on, so it ran on the export only; the suite says so in its annotations.

## 3. New findings, ranked

**N5. Medium. Older than this range (0485d50). The delete's confirm can understate what it deletes.**
- **Steps:** signed in, with the account's history unreadable (or not loaded yet, as on a new phone with a slow connection). Profile › Delete my walk history › confirm.
- **Confirm:** "This deletes every finished walk… from this browser…"
- **Actual:** the delete removes the account's `walk_events` and resets its `profile_state`, on every device. The done line then says "from your account and this browser".
- **Expected:** the confirm names the account.
- **Direction:** the confirm can use `deleteScope`, which W-4 already passes to Profile, instead of `savedToAccount`.
- **Why medium:** it can't be undone and goes further than promised, but the trigger is rare.
- **Test:** N5 (`test.fail` pin).

**N6. Low-medium. Older (8052da2). "Edits discarded" brings a Modify edit back, but it can't be saved as it is.**
- **Steps:** a list walk › Modify › remove a stop › Cancel › the toast's action.
- **Actual:** the edit is back on screen, but the button reads "No changes yet" and is off until something else changes. `startEditing` takes the restored draft as the starting point.
- **Direction:** the discarded draft keeps its original starting point. The Feed's Walk this isn't affected.
- **Test:** N6 (pin).

**N7. Low-medium, accessibility. Older (the initial commit). The Log page's place fields fail axe.**
- `<input type="text" aria-expanded aria-controls>` (app/log-page.jsx, `PlaceField`): a text box can't have `aria-expanded` (`aria-allowed-attr`, WCAG 4.1.2). `aria-controls` also names a list that exists only with results, the same pattern as N2.
- **Direction:** make it a combobox, or drop `aria-expanded`.
- **Test:** N7 (pin).

**N8. Low. The last part of W-1: on desktop, a walk card in plain view isn't counted.**
- The tabs sit beside the side panel (x 720–976; the panel is at 16–416), but `bottomCover()` cuts their height across the whole window.
- At 1280×800 with a plan, the first walk card is 62% in view, its title readable, and `walks_browsed` isn't recorded at rest. It is only an under-count.
- **Direction:** count only bars that are over the card.
- **Test:** N8 (pin).

**C1. A decision for the lead: scrolling past the first card.**
- The rule judges the list on its first card. If someone flicks past it within its second and reads the cards below, they are never counted as browsing unless they tap one.
- R3-S2c shows it: first card 126 px above the screen, fourth card whole, 3 seconds, nothing recorded; a tap then records it.
- It follows the rule as decided. But H1 reads browsing against intent, and this under-counts browsing.
- **Options:** judge the walk list on any of its cards (a third of one, for a second), which still keeps slivers out; or keep the rule and write this limit into the definition.

**Notes, no action needed:**
- The W-7 secret is made whenever a suggested walk is opened, even with usage data Off (R3-W7b), and by the same code on the off build [read]. It never leaves the browser.
- The bar is measured again only when the window changes size. A text-size change without a resize keeps the old margin [read].

## 4. Before and after

**Usage data per journey** (production exports of both commits, each with its own version of the tests):

| Journey | ea07172: events, requests, bytes | bd9f2be | Why |
|---|---|---|---|
| First launch (J1) | 3, 1, 655 | 3, 1, 334 | the same events; only what had left when measured differs |
| Guest walk, list to finish (J2) | 7, 4, 2,582 | 7, 4, 2,582 | the same |
| Walk link and two reloads (J5) | 5, 3, 1,670 | 5, 3, 1,670 | the same |
| Sign in, then out (J8) | 3, 3, 965 | 3, 3, 965 | the same |
| See what's sent, a tester code, Off (J9) | 3, 3, 967 | 3, 3, 967 | the same |
| Privacy sweep (P1) | 12, 4, 4,337 | 12, 4, 4,337 | the same |

J1's test now scrolls to the cards. On an iPhone-sized screen, a first launch with no scroll goes from 3 events to 2.

**First load, gzip:** JS 366.4 to 366.8 KB (+0.4 KB, 13 files both), CSS the same. This is actual weight, not perceived, and negligible. I didn't measure load time.

## 5. Commands and results

| Command | Result |
|---|---|
| `npm test`, 5 runs in a row, and once more at the end | each: **689 of 689 passed, hook guards 7 of 7**, exit 0 |
| `sync-contract`, 25 ms clock, 12 runs | 12 of 12 clean (29 of 29 tests each). The old file: 12 of 12 failed |
| `sync-contract`, real clock, 30 runs | 30 of 30 clean |
| `npm run e2e` at `bd9f2be`, before my tests | **409 passed**, 0 failed, 0 flaky, 4.9 min |
| `npm run e2e`, final, with my tests | **437 tests in 31 files, 437 as expected** (my 4 pins count as expected), 0 failed, 0 flaky, 6.4 min, exit 0 |
| `npm run build` on `git archive bd9f2be`, default env | **exit 0**, 8 s, six static routes |
| My journeys, round-3 and fixes specs on the production export | 59 passed, 1 failed (M2-4 at 390×844, the helper above). Fixed: M2-4 12 of 12 |
| The final round-3 spec on the production export | 28 of 28 as expected (4 pins), 2.4 min |
| R3-W1b on an export with the resize listener removed (control) | fails, as it should |

## 6. Privacy, sync and billing

- **Privacy:** P1 passes on dev and the export: no name, place, title, position or clock in any payload. Suggested-walk ids can no longer be matched to places. The secret never leaves the browser.
- **Sync:** no product code changed; N1 is a test fix.
- **Billing:** no new Google calls [read]. Mock calls only.

## 7. Choices I made

- **Asserting the rule:** a card is asserted only when it is clearly on one side of a third (under 0.30, over 0.37). Everything else is recorded in the annotations.
- **Both builds:** the on-screen tests ran on dev in the suite and on the production export with the same assertions.
- **Defects as pins:** N5 to N8 are `test.fail` pins (`QA_SHOW_DEFECTS=1` shows them failing). C1 asserts today's rule, so it flips if the lead changes it.
- **My own files only:** I changed one line of M2-4 and tightened F1 and F2. I didn't touch `e2e/usage.mjs`: `seeWalks` needs snap off to work at 390×844.

## 8. Coverage gaps

1. **Device or person:** the whole iPhone pass, real flings above all, since the rule depends on how long a card stays in view.
2. **Production:** m2 applied and its views on real rows; PGlite only here.
3. **Right now with three picks:** the pinned clock offers two, so a sideways swipe that hides the first pick wasn't tested. The same rule applies (C1).
4. **Real Google spend:** mock calls only.

## 9. Decisions

- **User:** S-1 before m2 is applied, if the Feed's picks may get their own origin; S-4 before the first H1 read; the yes to apply m2.
- **Lead:** C1; N5 before a closed beta.

## 10. Files

- `e2e/qa-analytics-round3.spec.mjs` (new, 28 tests, 4 of them pins).
- `e2e/qa-analytics-fixes.spec.mjs`: M2-4 scrolls with snap off.
- `e2e/qa-analytics-off.spec.mjs`: F1 checks W-5; F2 checks N3's exact line.
