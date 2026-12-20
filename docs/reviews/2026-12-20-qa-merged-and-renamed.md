<!-- QA's final report, 20 December 2026, filed word for word by the lead. Subject: 5a7f95b (the merged P0 fixes) and e9db15c (the same plus the rename to ontheway). -->

**Verdict on `e9db15c`: not yet. Two small delete faults must be fixed first. Both are new in this deploy; today's live release has neither.** I found no other go-live fault. `f66beac`, now on the branch, changes only `PROGRESS.md`, so this covers it too.

Everything here is **mocked**: Chromium, fake Supabase, mock Google, port 3591. Nothing was tested live, on a device or by a person.

**Must be fixed before go-live**

1. **High: signed in, a delete that takes longer than about 1.5 s and then fails loses the walk anyway.**
   - Repro: sign in, open a past or saved walk, Delete, confirm, and have the server answer with an error after 2 s.
   - Expected: the walk stays. Actual: it goes from the browser and the account, while the app says "Couldn't delete Harbor stroll. Try again."
   - The server row, photos and friends' share stay, but the person can no longer reach them. A second open tab loses the walk too.
   - It happened in 33 of 33 late failures on `5a7f95b`, and again on `e9db15c` (kept at 0.5 and 1.2 s, lost at 1.8 and 2.5 s). The live release's code, run locally, keeps the walk.
   - Same cause: start a saved walk while its delete is still on its way, and the walk vanishes with no End button. If you had tapped "I'm here", the app crashes with "This page couldn't load".
   - Cause: `deleteOnline` (`app/page.jsx`, about line 1455) marks the walk as removed before the server answers, and the account sync then sends that mark.
2. **Medium: when a delete fails, its message is hidden behind the confirm box.**
   - Repro: open a walk, Delete, confirm, and have the server fail at once. Nothing visible changes. Screen readers do get the message.
   - It happened in 8 of 8 cases: phone and desktop, all four kinds of walk. The live release's code shows the message.
   - Cause: `app/styles.css:1166` covers the message placed by `:698`.

**I tried a fix for both in a scratch copy, and it works.** It changes about 7 lines: unanswered deletes go in a separate list that never syncs, and the message moves inside the confirm box. No walk was lost in 33 late failures, the crash is gone and the message shows. `npm test` passed 312/312 and e2e 230/230. It still needs a proper build, its own tests and a review. Copy: `/private/tmp/claude-501/s/177148314660/scratchpad/qa-p0-merged/fix` (compare with `otw` beside it).

**Your delete question**
- **Remove something not asked for?** Only through fault 1. In the 198 of 210 cases I could reach on `5a7f95b`, no other walk, row or photo was touched. The other 12 can't be reached by tapping: the confirm box covers Modify.
- **Leave something behind without saying so?** Yes: fault 1, and the first item under "Can wait".
- **Say something untrue?** Yes, in fault 1: it says the delete failed, but the walk is gone.

**Can wait**
- Medium, new in this deploy: reload or close right after Delete, before the server gets it, and the walk disappears while its row, any remaining photos and the share stay, with no message (4 of 4). Not covered by my trial fix.
- Low: a delete message can arrive off screen in Profile on a phone, or after visiting the Feed, directions or the editor.
- Low: a failure is never said if you open another walk from the Feed, or finish the walk, before it arrives.
- Low: when two deletes fail together, only the second is mentioned.
- Low: if photos go but the row fails, it says "Couldn't delete" with the photos already gone. Trying again finishes it.
- Low: a stop's card stays open over the list after its walk is deleted.
- Low, older: where two records share one logged walk, deleting one removes both without warning. Nobody has checked whether such pairs exist.

**What passed**

| Check | `5a7f95b` | `e9db15c` |
|---|---|---|
| `npm test` | 311/311 | 312/312 |
| Hook tests | 7/7 | 7/7 |
| `npm run e2e` | 230/230 | 230/230 |
| `npm run build` (mock settings) | passes | passes |
| Main journeys, guest and signed in | 10/10 | 10/10 |

- **The review's two repros:** neither works any more.
- **The name:** 72 screens at 320, 390 and 1280 wide, light and dark, had no old name, cut-off text or sideways scroll. At 320, "Next on an ontheway walk" wraps its last word, which still reads fine.
- **Shares:** the texts I triggered say "with ontheway" or "a walk from ontheway". The share picture tags point to https://ontheway.one, and links use whatever address the app is open on. I only read the code for the friend invite, lobby invite and calendar file.
- **Nobody loses anything:** I made a guest profile by using the live release's code, adding one planned day and one photo entry by hand. It opened in `e9db15c` with every stored key unchanged, and the walk in progress resumed. The same data in an account kept all walks, favorites, days and lists. This was at the same address; guest walks at the old address stay out of reach (decision 26).

**Not tested:** real iPhone or Safari, real Supabase, and live Google, including whether the key accepts ontheway.one. The full delete matrix ran only on `5a7f95b`; on `e9db15c` I reran both faults and the reload case. I changed no checkout, and my server is stopped.
