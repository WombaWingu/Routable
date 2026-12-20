<!-- QA's report on the delete fix, 20 December 2026, filed word for word by the lead. Subject: aa1925b on feat/ontheway (the merged P0 fixes, the rename to ontheway, and the fix for QA's two delete faults). -->

**Verdict on `aa1925b`: yes, it can go live. Both faults are fixed, and I found nothing new.** Everything was mocked: Chromium, fake Supabase, mock Google, port 3591. Nothing was tested live, on a device or by a person.

**Suites**
- `npm test` passed 312/312, the hook tests 7/7, and `npm run build` finished with mock settings.
- `npm run e2e` passed 249/249 (3.3 min).

**My own checks (391)**
- I ran them on the production build, served on 3591. 390 passed. The one failure, the error message on a phone held sideways in dark mode, came from load: run alone it passed twice, along with the other 15 sideways cases.
- To make sure they can catch a fault, I first ran a slice on `e9db15c`: all 14 failed there, catching both old faults.

**Delete matrix (294 cases)**
- Every kind of walk: logged, logged opened from the list, saved, catalogue, and a walk that's gone.
- Every outcome: a success, a network failure, or a server error, answered right away or after 0.5, 1.2, 1.8 or 2.5 s, as a guest and signed in.
- Every place you might be by then: on the page, the list, Profile, the Feed, another walk, the same walk on another day, directions, or editing it. Also on a walk you started meanwhile, with and without "I'm here".
- After each, I checked the browser's profile, the account's `profile_state` and its marks, the rows, the photo files and the share.

**Results**
- **Nothing was lost before the answer came.** With a failure, everything was kept everywhere.
- **With a success**, exactly that walk's records, row, photos and share went. Look-alikes stayed, including the same walk on another day and a version you saved while the delete was on its way.
- **A walk you started meanwhile** goes on. After a reload it offers Resume, and finishing saves it exactly once, both in the browser and the account.
- **Messages:** every one I saw was true.
- **Reloads (48 checks, all as expected):**
  - Before the server got the delete, after the photos went, or after everything went but the answer was lost: the walk shows again.
  - Deleting it again then works, says "Deleted …", and leaves nothing on the server.
  - A reload just after a successful delete keeps the walk gone.
- **Second tab:**
  - In the second tab the walk ends up kept or gone, matching the outcome, and that tab's own changes (a heart) are kept.
  - Both tabs deleting the same walk is fine.
  - A second tap sends one delete. Back on the walk's page, the button shows "Removing…".
- **The failure message (40 checks)** sits inside the confirm, uncovered, at 320×568, at 390×664 with normal and 200% text, held sideways, and on desktop, in light and dark. Contrast is 5.4 in light and 6.2 in dark. It goes away on Cancel, and Try again works.
- **A walk whose row is already gone** can still be modified and saved (a new row) and walked to the finish.

**Other checks, all passed:**
- **Main journeys:** 10 of 10, as a guest and signed in, with no Google requests and no page errors.
- **Live-release profile:** a profile made by the live release (`b3b531f`) opens with nothing lost, both as a guest (storage unchanged) and in an account.
- **The review's repros** and the earlier delete sequences behave as expected. What they still show is on your known list.

**Can wait (all already on your list, seen again):** delete messages that arrive while you're in Profile, the Feed, directions or the editor show off screen, also on desktop. The rest are D4, D10, D11, D12 and D14.

**Not tested:** real iPhone or Safari, real Supabase, live Google (including whether the key accepts ontheway.one), and Cloudflare serving the build.

**Risk:** a reload after a delete that went through but whose answer was lost shows the walk until it's deleted again. That's your stated decision.

Logs and specs are in `/private/tmp/claude-501/s/177148314660/scratchpad/qa-p0-merged/logs` and `/private/tmp/claude-501/s/177148314660/scratchpad/qa-p0-merged/new/qa`. My server is stopped and no checkout was changed.
