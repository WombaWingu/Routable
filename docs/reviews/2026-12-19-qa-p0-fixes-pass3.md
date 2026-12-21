<!-- QA re-run of fix pass 3 by routable-quality-engineer, committed verbatim by the lead on 2026-12-19. Its probes, logs and screenshots are in the session scratch folder qa-p0-fixes/ (r3probe/, r3shots/). All results mocked. -->

## QA re-run of fix pass 3 (`fix/p0-integrity`, 685e13d, now 5c0fa02)

**Verdict:**
- **Internal use:** ready.
- **Closed beta:** no QA blockers are left. It still needs one iPhone check and one check against real Supabase, both covered in section 7.

D1–D5, T1–T3, N9, O1, O3 and O5 are fixed. I found one new minor defect (D6) and one new accessibility defect (K1), both described in section 1.

Every result here is **mocked**: Playwright Chromium emulating an iPhone 13, fake Supabase, mock Google. No physical device, no human tester, no live Google, no production database.

### 1. Current-state findings

**The two assertions you asked me to change** (commit `5c0fa02`; only these two changed, and the message cites N9/Op 18 and O3/Op 19):
- **`qa-p0-a11y` "finish, account unreachable", light and dark:** passes, 11.0 s and 11.2 s.
  - Within 4 s (about 3 s) it shows "Saved on this phone. Still saving to your account…" with no buttons, and axe finds 0 violations.
  - It then shows "Saved on this phone. Couldn't reach your account yet." with Try again. This arrives more than 8 s in (about 9.5 s), and axe again finds 0 violations.
- **`qa-p0-integrity` broken JPEG:** expects "pier.jpg couldn't be opened. Choose a JPEG copy instead; most photo apps can export one." It passes.

**Fixes confirmed against my own tests** (the `defect()` marks are gone, so all of these run as ordinary tests):
- **D1, a link on a first signed-in load, is fixed.**
  - My two D1 tests pass.
  - A wider probe covered:
    - guest mode unset or "1";
    - a stale or valid token;
    - token refresh delayed 0, 25 or 150 ms;
    - `?walk=`, `?share=` and an own-walk `?walk=custom:1`.
  - In all, 108 loads were tried and all 108 opened the right walk, with 0 wrong "doesn't match" or "isn't shared" messages. Before the fix this was 17 of 20 failing for `?walk` and 40 of 40 for `?share`.
  - A link opened while the account has a walk in progress opens the link and keeps the walk in progress (5 of 5).
- **D2 is fixed:** an account's first walk no longer briefly says "Couldn't reach".
- **D3 is fixed in the same browser:** my test plus `links.spec`. A fresh browser is still broken; see D6.
- **D4 is fixed:** "notes.txt isn't a photo. Choose a photo instead."
- **D5 is fixed:** the toast grows at 200% text (my test plus `walk.spec` at 320/200).
- **T1 and T2 are fixed by the clock pin.** I re-ran copies of `resume`, `walk`, `saved-walk`, `links` and `qa-p0-integrity` at Sat 20:30 and Sun 06:30 Boston time: 54/54 at each.
  - The page clock override really applied; I checked the page's `Date`.
  - At those hours `freedom-trail-lite` shows Start now / Pick a day, and Start now starts the walk. A walk can be resumed at night, and a suggested walk is offered.
  - The copies had to accept "Start now" and take the first suggested route. The committed specs still hard-code "Start walk" and "To Faneuil Hall", so they are green only because of the clock pin.
- **T3 is fixed:** the fake now upserts (`fake-supabase.spec` T3).

**O1–O5 re-checked:**
- **O1 is fixed:** the Log refusal now scrolls into view above the tab bar at 320 (`r3shots/small-logrefused-320-light.png`).
- **O2:** working as designed now. Offline, the card says "It goes to your account when you're back online", with no Try again. I did not re-test going offline and back online in this pass.
- **O3 is fixed.**
- **O4 is still there (pre-existing):** at 200% text the share and heart buttons cover the end of the title ("Harbor", "Esplanade", "Freedom"), at both 320 and 390.
- **O5 is fixed.**

**New defects:**
- **D6 (Minor): opening your own walk's address on a fresh browser lands on the list with a false message.**
  - Repro: signed in, nothing in localStorage, the walk only in the account (`profile_state`), open `/?walk=custom:1`.
  - Actual: the list, with "That walk link doesn't match any walk, so here are all of them." The walk then arrives in the profile a moment later. Reproduced 2 of 2 (pull delayed 0 ms and 1500 ms).
  - Expected: the walk opens once the account's walks arrive.
  - Cause: the link effect (`app/page.jsx` around line 701) waits only for the local profile (`profileLoaded`), not for the account's first pull (`historySynced`).
  - Repro test: "P1 own walk link, fresh browser" in `/private/tmp/claude-501/s/177148314660/scratchpad/qa-p0-fixes/r3probe/probe.spec.mjs`.
- **K1 (Minor to moderate, accessibility; new with X1): Delete walk and its confirm are hidden under the bar when using the keyboard.**
  - Repro at 390×844: open a saved walk, press Tab 12 times. "Delete walk" gets focus but sits under the plan bar.
  - Pressing Enter opens the confirm with focus on Cancel (it uses `preventScroll`). Cancel and Delete are both hidden behind Modify / Start walk; only "Delete this walk?" shows above the bar.
  - At 320 with 200% text the confirm is entirely off-screen after Enter.
  - At 1280×800 it is fine.
  - By touch it is fine: with a synthetic finger (CDP touch gesture) at 390, at 320, and at 320 with 200% text, Delete walk is reachable and the stacked confirm sits fully above the bar.
  - This is WCAG 2.2 criterion 2.4.11 (Focus Not Obscured).
  - Screenshots: `r3shots/K1-confirm-390-100.png`, `r3shots/K1-confirm-320-200.png`, `r3shots/small-touch-320-200-2-confirm.png`.
  - Repro test: "K1 keyboard delete" in `r3probe/probe2.spec.mjs`.
- **Focus after a delete (Minor, probably older than this pass):** after deleting by keyboard, focus falls to `BODY` on the list.

**Problems that predate this pass:**
- **O6 (Low, data integrity): an instant reload after Delete brings the walk back.**
  - Repro: delete a saved walk, then reload within the server's response window.
  - Actual: the `activities` row is gone, but the walk comes back locally and stays in `profile_state`, with an `outingId` that no longer exists. Reproduced 1 of 4 (wait 0 ms); waits of 300, 1000 and 3000 ms behave correctly.
  - Cause: `deleteSelectedCustomWalk` (`app/page.jsx` around 1418) removes the walk locally and writes the deletion marker (tombstone) only after the server delete resolves.
  - Repro test: `r3probe/probe3.spec.mjs` "R1".
- **O7 (Moderate, accessibility): the list header overflows at 320 wide with large text.**
  - At 175% text and above, the "Find a walk" heading (323 px wide) and the "Pick a place" chip (right edge at 370) are wider than the screen. The page scrolls sideways (scroll width 370–374).
  - In the emulated phone the layout viewport widens to 374×664, the bottom tab bar ends up below the visible screen, and Playwright could not tap Profile.
  - Clock time makes no difference. No CSS for these elements changed in this pass.
  - This is WCAG criterion 1.4.10 (Reflow). Real iOS Safari zoom is unverified.
  - Screenshot: `r3shots/nav-320-200.png`; probe `r3probe/overflow2.spec.mjs`.

**Checked and fine:**
- A deleted saved walk that had a walk kept for Resume: no Resume after reload, and the walk session is cleared.
- Saved walk: the bar shows Modify and Start walk, Start walk starts the walk, and Delete walk is gone during a walk.
- At 320 with 200% text, these surfaces lay out correctly: the finish card's still-saving line, the Resume and Start over stack, the toast, and the delete confirm by touch.

### 2. Choices
- I did not commit tests for D6 and K1, because the brief limited my edits to the two assertions. They are runnable probes in the scratchpad.
- I checked the T1/T2 flows at other hours with clock-shifted copies of the specs rather than editing the committed specs.
- For K1 I used CDP touch gestures as well as the mouse wheel. Wheel scrolling snaps the sheet back at 320, which a finger does not, so wheel-only failures are not counted as defects.

### 3. Before and after
- D1 `?share`: 40 of 40 failed before; 0 of 108 link loads fail now.
- Home initial JS: 361,136 B gzip in 13 chunks, up 916 B from 360,220 at b8960ff.
- Screenshots are in `/private/tmp/claude-501/s/177148314660/scratchpad/qa-p0-fixes/r3shots/` (53 files).

### 4. Commands and real counts (all mocked)

| Run | Time (EST) | `npm test` | Hook tests | Build | e2e |
|---|---|---|---|---|---|
| A (tree identical to 5c0fa02) | 18:29–18:31 | 300/300 | 7/7 | exit 0 | 125/125 in 1.9 min (82 engineer, 43 QA) |
| B (fresh, at 5c0fa02) | 20:41:53–20:43:52 | 300/300 | 7/7 | exit 0 | 125/125 in 1.9 min |

- `git status` was unchanged by both e2e runs.
- Clock-shifted runs: 54/54 at 20:30 and 54/54 at 06:30.
- Probes: 24/26 (the 2 failures were my own harness clicking inside the closed sheet; re-done another way), then 3/5, 5/5, and the touch runs 3/3.
- Screenshot pass: 36/42. The 6 failures were harness issues, or the O7 tab bar being off-screen.

**Housekeeping:**
- My server on :3199 is stopped, and `.next-qa` and `.next-qa-build` are removed.
- I never touched :3000, :3197 (outside `npm run e2e`) or :3297.

**Known gaps:**
- No device or human checks.
- No real Supabase sync.
- O2 offline-to-online not re-tested.
- The toast overlapping "Map key" at 320 with 200% text: the dev-only Google cost pill sits in the way, so it can't be judged.

### 5. Privacy, sync and billing
- D6 and O6 are sync edges. Neither exposes data.
- O6 can leave a walk that points to a row that no longer exists.
- All Google calls were mock; no billing.

### 6. Scores
Not applicable; this is QA, not a review.

### 7. Priority and next steps
1. **K1:** keep focus and the confirm clear of the plan bar, for example with bottom scroll padding the height of the bar on the sheet, or by scrolling the confirm into view when it opens.
2. **D6:** wait for the first account pull before handling the link when signed in.
3. **O7:** let the list header wrap at large text.
4. **O6:** remove the walk locally (with its deletion marker) before the server delete.

**Closed-beta gates:** a physical iPhone pass (HEIC refusal, a real walk with Resume and the finish sync states) and a two-device sync check against real Supabase. Both need a human, and the Supabase check needs your approval.

### 8. Decisions that need the user
- Whether K1 and O7 (accessibility at large text and with a keyboard) block the closed beta or wait for the public release.
- Approval for the device and real-Supabase checks in section 7.

Skipped: offline-to-online on the finish card, VoiceOver, and real iOS zoom. The O7 and K1 behaviour on a real phone is inferred from Chromium emulation.
