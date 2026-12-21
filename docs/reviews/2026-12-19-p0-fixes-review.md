<!-- Independent review by routable-critical-reviewer, committed verbatim by the lead on 2026-12-19. Screenshot paths `shots/…` resolve to `assets/2026-12-19-p0-fixes/…`. -->

# Critical review: fix/p0-integrity (75816ef..0df2207, 6 commits)

Reviewer: routable-critical-reviewer (read-only). Date: 2026-12-19. Worktree: /Users/poklacki/bostonhacks/Routable-p0-fixes. HEAD is 0df2207 and the tree is clean.

Evidence labels used below:
- **[unit]**: `npm test`.
- **[e2e-mock]**: Playwright against my dev server on :3121, mock Google, Supabase aborted.
- **[fake-backend]**: the real UI and real supabase-js, pointed at an in-memory fake project `https://reviewfake.supabase.co`. It is answered by `context.route`, websockets are closed, and no request left the machine.
- **[harness]**: the branch's lib modules run in real Chromium with a fake storage client.
- **[static]**: from reading the code.

Nothing was run on a device, against live Google or against a real Supabase.

## Bottom line

- **Upload privacy (R1.9): met.** I checked the bytes that would be uploaded. There is no EXIF or GPS, no original file name, and the paths are random.
- **Exact deletion (R1.9): met for the reported defect.** A saved walk no longer takes the logged walk with the same title. Two gaps remain where deleting one walk removes another walk's server row (M1, M2). For guests both are new: the base never deleted guest rows at all.
- **Navigation never ends a walk (R7): partly met.** Moving around inside the app is now safe. Two gaps remain:
  - A link to another walk followed by Start silently throws away the walk in progress (H1).
  - Suggested walks and walks opened from a share link cannot be resumed after a reload or reopen (H2).
- **No regressions found against the base.**
- **Merge advice:** it is safe to merge into `feat/phase1-engagement` as an improvement once M1 and M2 are fixed. Each fix is 1–3 lines plus a unit test. Do not record R7 or R1.9 deletion as done: H1 and H2 should be the next P0 items.

## Verdict per requirement

### R7: navigation never ends a walk — partly met

What holds:
- **Desktop 1280×800 [e2e-mock]:**
  - The Map, Feed, Profile and Log tabs all keep the walk on.
  - Picking a walk in Profile closes Profile and returns to the walk with the "still on" notice.
  - The arrived state survives the Map tab.
  - End, then opening another walk, then coming back still shows Resume. So does a reload.
  - After finishing, the session is cleared and the Map tab works.
  - Screenshots: `shots/desktop-1-map-tab-mid-walk.png` to `desktop-5-after-end-tap.png`.
- **Phones 390×844 and 320×568 [e2e-mock]:**
  - The tab bar is hidden while walking, so the tab paths don't apply.
  - Back keeps the walk and shows the notice (`shots/phone-2-after-back.png`, `shots/small-2-after-back.png`).
  - A reload offers Resume, and Resume restores stop 1 (`phone-3`/`phone-4`, `small-3`/`small-4`).
- **Opening a walk from the map mid-walk:** not reachable, so not applicable [static + e2e-mock]. The mock map draws only the active walk, the Google map has `clickableIcons: !focused`, and stop cards hide Add.

What fails:
- **H1:** a link to another walk, then Start, silently discards the walk in progress.
- **H2:** walks that are not in the catalogue cannot be resumed after a reload.

Unclear state, but nothing lost:
- "Walk this" from the Feed, and lobbies (L2).
- Directions mid-walk (L2).

Lobbies were not run: the flag is off by default and they need a backend. From the code, `openLobby`, `closeLobby` and `walkLobby` don't go through `keepWalkOn`; `walkLobby` → `createWalk` is refused and returns to the walk.

### R1.9: deletion is exact — met for the reported defect, two gaps

All four checks are [fake-backend].
- **Saved walk and logged walk with the same title (p2-delete.mjs):**
  - Deleting the saved walk sends `DELETE /rest/v1/activities?status=eq.planned&id=eq.activities-8` and removes only that row.
  - The completed `activities-12` with the same title stays.
  - Deleting the logged walk then sends `id=eq.activities-12`.
- **Network drop during delete (p2-offline.mjs):** the walk stays on the phone and on the server, and the message reads "Couldn’t delete this walk. Try again." That is correct.
- **Gaps:** M1 (title fallback) and M2 (save cache).
- **Accounts:** they use the same code (`deleteSavedOuting` only checks for a session). This is covered by [unit] `lib/save-outing.test.mjs`. I ran the UI only as a guest with an anonymous session.

### R1.9: uploads carry no hidden personal data — met

**Logged-walk photos** [fake-backend] p2-photos.mjs, from the multipart bytes on the wire:
- Stored at `activity-photos/guest-1/activities-2/<uuid>.jpg`.
- Part header `filename="blob"`, `Content-Type: image/jpeg`.
- No `Exif\0`. None of the planted GPS, description, Make or Model strings appear.
- 12,586 bytes for the phone JPEG; 4,421 bytes for the transparent PNG.
- `activity_photos` rows point at the new paths.

**Orientation and transparency** [harness]:
- Orientation 6 is applied (1200×1600, red half on top).
- JPEG segments are only `FFE0`/`FFE2`.
- The transparent PNG gets a white background (corners 255,255,255).

**Profile picture** [fake-backend] p2-avatar.mjs, as a signed-in account:
- Stored at `profile-avatars/acct-1/<uuid>.jpg`, `filename="blob"`, no EXIF, 384×512.
- `profiles.avatar_path` is updated.

**Undecodable photos (HEIC)** [fake-backend], on the Log page:
- The Log page reads "Photo 2 is a HEIC file, which this browser can’t open. Remove it, or add it as a JPEG or PNG." with 0 uploads (`shots/p2-heic-alert.png`).
- The profile picture reads "This photo is a HEIC file…" with 0 uploads (`shots/p2-avatar-heic.png`).

**Size limits:**
- A 17.2 MB JPEG is accepted. A 23.6 MB JPEG gets "Use image files no larger than 20 MB each." [e2e-mock]
- A 39.7 MB, 48 MP JPEG is redrawn in 289 ms on desktop Chromium to 2048×1536, 1.37 MB [harness].

**Friends can still see photos and avatars** [static]. The new paths satisfy `(storage.foldername(name))[1] = auth.uid()`. The avatar friend-read policy (20261210000000) matches on `avatar_path = objects.name`. Share photos already used a redraw.

**Not covered:** files uploaded before this branch still carry EXIF and their original names. That needs a decision from the user.

### No regressions — none found

- [unit] 280/280 tests and 7/7 hook tests pass.
- [e2e-mock] with no Supabase env: 47 of 50 pass. The 3 failures are all in `e2e/share.spec.mjs` (lines 4, 11, 16): the `?share=` handler returns early without a Supabase env. That spec is not in the diff, but I did not run the base to prove those failures pre-date the branch.
- [e2e-mock] with the fake env: 49 of 49 pass (shots.spec excluded).
- Budget, mocked:
  - Discover ≈ $0.288 (ceiling $0.30).
  - Open a walk ≈ $0.024.
  - Start to finish ≈ $0.094.
  - Feed and Profile $0.
- axe (wcag2a/aa/21a/21aa), light and dark, has no violations on:
  - the walk still on after Back (phone) and after the Map tab (desktop);
  - Resume after a reload;
  - Log photos with the size error;
  - both HEIC alerts.

## Findings

### Critical
None.

### High

**H1. Starting a walk from a link silently ends the walk in progress.** Defect. The base dropped the walk even earlier; this branch keeps it until Start, then drops it silently.

Repro [e2e-mock], 390:
1. Open `/?walk=freedom-trail-lite`, tap Start walk, I’m here, Walk to Granary Burying Ground. The session is at step 1.
2. Go to `/?walk=esplanade-sunset-loop`. The page says nothing about the walk in progress and offers no Resume (`shots/phone-5-link-to-B.png`, `phone-6-list-after-link.png`).
3. Tap Start walk. There is no confirmation, and the session becomes B step 0 (`phone-7-started-B.png`).
4. Go back to A. Only "Start walk" is offered (`phone-8-A-after-B.png`).

Same with a friend's link `/?share=<uuid>` [fake-backend] p2-sharelink.mjs: B starts with no confirmation and A no longer offers Resume (`shots/p2-share-link-midwalk.png`).

Cause:
- The restore effect keeps A only as an `ended` snapshot when a link opens another walk (app/page.jsx:1157-1161).
- `advance()` from step null calls `setEnded(null)` (app/page.jsx:1451).
- No other walk's page reads `ended`.

Impact: tapping a friend's link mid-walk and pressing Start loses where you were, which stops you'd skipped and the photo roll. It also contradicts the in-app behaviour, which refuses to replace a walk.

Direction: on any walk page, when a live session exists for another walk, show "Your walk on Freedom Trail Lite is still on · Resume". Make Start on another walk a confirm step that names the walk it ends. Add an e2e for link → Start at 390.

**H2. Suggested walks and shared-link walks cannot be resumed after a reload or reopen.** Defect. It pre-dates the branch but falls inside R7's definition.

- **Suggested walks** (`preview:` ids, from Pick a place / Near me / Build from here) are never written to the session (app/page.jsx:1168).
  - Repro [e2e-mock]: Pick a place → Boston Common → "To Faneuil Hall…" → Start → step 1 → reload. The app shows "Find a walk", offers no Resume and has nothing stored (`shots/phone-12-suggested-after-reload.png`).
- **Share-link walks** (`share:` ids) are saved, but `?share=` was removed from the URL. After a reopen the walk is not in `allWalks`, so the restore returns early forever and a stale session stays in storage.
  - Repro: p2-sharelink.mjs step 5 [fake-backend], `shots/p2-share-walk-after-reload.png`.
- The branch's R7 e2e uses only a catalogue walk, at 1280 only.

Impact: the main first-run path (suggestions) and friends' links lose the walk on any reload or killed tab.

Direction: store the walk itself (id, title, stops) in the session record for walks outside the catalogue, and restore from it. Add an e2e covering a suggested walk and a reload.

### Medium

**M1. The title fallback in `deleteSavedOuting` deletes another walk's server row.** Defect. New for guests.

Repro [fake-backend] p2-fallback.mjs. A guest has two walks named "My walk":
- A was saved online (row `act-A`, `outingId` kept).
- B was saved on this device only (one stop is not a Google place, so it has no `outingId`).

Open B → Delete walk → Delete. The app sends `DELETE /rest/v1/activities?status=eq.planned&name=eq.My+walk`, which deletes `act-A`. The phone keeps A, pointing at a row that no longer exists.

Cause: lib/save-outing.mjs:64-68 applies the title path to every `custom:` walk without an `outingId`. Device-only walks never get one, so the comment's exit condition ("drop the title path once no saved walk lacks an outingId") can never be met. It also sends a pointless DELETE for every device-only walk.

Impact: A's "Walk saved." promise is silently broken (it disappears from the user's other phones). This is the "another item with the same title" the requirement forbids. It is rare today: all 54 catalogue walks have place ids, and only the built-in fallback walks (newbury, harbor) lack them. But the default title "My walk" makes a name collision plausible.

Direction, smallest first:
- Skip the title path when any stop lacks a `placeId`. `savePlan` never saves those online (app/page.jsx:1800).
- Limit the title path to `custom:<ms>` ids older than this release.
- Long term: a one-time pass that attaches `outingId`s to old walks, then delete by id only.

**M2. The save cache attaches later walks to an earlier server row.** Defect. The cache pre-dates the branch; the branch now stores its id on each walk.

The cache lives in `savedOuting` (app/page.jsx:196, 1801-1813). It is keyed by `title|placeIds` and never cleared.

Repro 1 [fake-backend] p2-dup.mjs, saving the same change twice in one visit:
1. Modify Esplanade, remove Public Garden, Save. The message is "Walk saved." and row `activities-8` is created.
2. Do the same edit again and Save. The message is "Walk saved." again, but no new insert happens: two walks on the phone now both point at `activities-8`. The cache skips the unique-name check that would otherwise refuse the duplicate name.
3. Delete the second copy. `id=eq.activities-8` deletes the first copy's row.

Repro 2 [fake-backend] p2-stale.mjs, saving again after a delete:
1. Save, then delete. The row is gone.
2. Make the same edit and Save. The app says "Walk saved.", sends 0 inserts, and the new walk carries `outingId: activities-8`, a row that no longer exists.

Impact: deleting one walk removes another walk's row, and "Walk saved." appears when nothing was saved.

Direction: clear `savedOuting.current` once `createWalk` succeeds (the cache exists only for a retry after the route step fails) and in `deleteSelectedCustomWalk`. Add a unit or e2e test.

**M3. Photos are checked after the walk row is written; a failed rollback hides the HEIC message and leaves a duplicate walk on the server.** Defect. The ordering pre-dates the branch; the branch's new HEIC failure arrives after the inserts.

Repro [fake-backend] p2-heic-rollback.mjs:
1. On the Log page, add a JPEG and a HEIC. The connection drops during the rollback (the fake aborts the DELETE).
2. The alert reads "Could not confirm removal of the unfinished outing. Please retry." The HEIC message is lost, and the wording uses "outing", which DESIGN.md forbids.
3. The server keeps a completed row with 2 stops.
4. Remove the HEIC and Save. The server now has two "Heic walk" completed rows; the phone has one.

Even when the rollback works, each failed HEIC save makes 5 extra database calls: activity insert, places upsert and select, stops insert, delete (p2-photos.mjs log).

Code: lib/log-excursion.mjs:34-59 inserts first, and the redraw happens inside `uploadExcursionPhotos` (:101). Its comment "stops the save before any upload" is true for Storage, not for the database.

Direction: call `redrawPhotos` at the top of `saveLoggedExcursion`, before the insert. This is a reorder of a few lines.

**M4. At 320×568 with 200% text, Resume is pushed off-screen after a reload while "Start over" stays visible.** Defect, accessibility. Pre-existing, but it hits R7 at 320.

Evidence: `shots/small-200pct-resume.png` [e2e-mock]. At 390 both buttons fit.

Impact: a low-vision walker sees only the button that throws the walk away.

Direction: let the plan bar wrap or stack at large text, and put Resume first.

**M5. A HEIC is accepted silently when picked, and the Save-time message refers to "Photo 2" among thumbnails that have no numbers.** Defect, accessibility and UX. The positional message is new; the thumbnails pre-date the branch.

Evidence:
- In Chrome a HEIC thumbnail is a broken image showing its alt text "Photo to upload" (`shots/p2-heic-alert.png`).
- Every remove button is labelled "Remove image" (app/log-page.jsx:757-758), so a screen-reader user can't tell which one is photo 2.

Direction:
- Check decodability (or the `hei[cf]` test) in `addImages` and refuse there with the same message.
- Label the controls "Photo 2 of 3" and "Remove photo 2".

### Low

**L1. A friend's share link opened mid-walk is sometimes ignored.** Defect, a race. Observed in 3 of 10 mocked runs (p2-share-race.mjs, p2-sharelink.mjs): the page lands on the walk in progress ("Walk ended at … Resume") instead of the friend's walk, with no message.

Cause: the restore effect (app/page.jsx:1147-1164) works from a stale `selectedWalkId`. Its effect can run after the share handler's updates, so it selects A again. `linkAtLoad` covers `?walk=` but not `?share=`.

Direction: read `shareIdFromSearch` into `linkAtLoad` too.

**L2. Some mid-walk paths hide the walk behind another view.** Defect, unclear state; nothing is lost.
- **Feed "Walk this" on desktop** [fake-backend] p2-walkthis.mjs opens the editor for the friend's walk. There is no End button, no walking strip and no "still on" notice (`shots/p2-walkthis-midwalk-desktop.png`).
  - Save returns you to the walk in progress with "Walk saved.", but the new walk is not opened. A reload still offers Resume.
  - `walkThis` → `startEditing` (app/page.jsx:1476-1497) does not use `keepWalkOn`. Lobbies would behave the same way (not run).
- **Directions mid-walk (pre-existing)** removes the walk UI and End, zooms out to greater Boston and shows the tab bar (`shots/phone-13-directions-mid-walk.png`).

Direction: route these through `keepWalkOn`, or keep the walk strip and End visible.

**L3. The floating tab bar covers content.** Defect, pre-existing (R14).
- After Save profile with a HEIC, the message sits at y 557–611 and the bar at 582–650 (viewport 664), so its second line is hidden (`shots/p2-avatar-heic.png`).
- On the Log page the bar intercepts taps on place suggestions at 390 and 320; Playwright reported "bottom-nav intercepts pointer events".

**L4. Two misleading file-type cases.**
- A HEIC with an empty `type` gets "Use image files no larger than 20 MB each." [harness]
- The avatar input's `accept` lists `image/heic,image/heif` (app/profile.jsx:491), but Chrome then rejects the file at Save.

**L5. Copy against DESIGN.md.** Pre-existing strings, now reachable through the new paths.
- "outing" appears in "You already have an outing with that name." (lib/save-outing.mjs) and "…unfinished outing. Please retry." (lib/activity-stops.mjs:29). DESIGN.md says never "outing".
- The Log page mixes "images" and "photo".
- The confirm button reads "End walk?", a question.

**L6. The desktop "still on" notice is easy to miss.** Taste.
- It appears in the bottom-right corner, far from the tab you tapped and from End.
- It is partly cut off at the bottom edge next to the map attribution (`shots/desktop-1-map-tab-mid-walk.png`).
- It is a status message that clears after about 6 s, and focus stays on the Map tab.
- It says "Tap End" on desktop.

### Opinion

**O1.** Refusing and returning protects the walk, but it turns every walk link in Map, Feed and Profile into a dead end while walking. An alternative is to let people browse freely with a persistent "Walking: Freedom Trail Lite · Resume · End" pill. That pill would also solve H1, because every page would show it.

**O2.** "Add it as a JPEG or PNG" is not actionable for most people. Either convert in the browser, or say how to do it on an iPhone.

### Process hazards

**P1. `npm run e2e` overwrites tracked PNGs.** Six specs (shots, surfaces, narrow, next-up, places, budget) write into `docs/reviews/shots/`. My two runs modified 17 and then 16 tracked files. I restored them both times with `git restore -- docs/reviews/shots/`; the tree is clean.

**P2. `playwright.config.mjs` uses `reuseExistingServer: true` on :3000.** In a worktree, `npm run e2e` silently tests whatever is already running on :3000.

**P3. The suite's result depends on the environment.** share.spec fails without a Supabase env.

**P4. Test gaps.**
- The new R7 e2e runs only at 1280 and only with a catalogue walk.
- The upload unit tests fake `createImageBitmap` and the canvas, so they prove the wiring, not the stripping. The stripping is shown only by my harness and the wire capture.

## Before and after [static]

- **Deletion.**
  - Before: accounts deleted every row with the title, completed and logged walks included, and guests deleted nothing on the server.
  - After: only planned rows are deleted, by id, with the title fallback (M1).
- **Uploads.**
  - Before: the original file was uploaded at `<uuid>-<safeFileName>` with its own content type, EXIF intact.
  - After: a redrawn JPEG at `<uuid>.jpg`, at most 2048 px (photos) or 512 px (avatars).
- **R7.**
  - Before: `changeRoute` cleared `ended`, so opening any walk dropped Resume.
  - After: in-app opening is refused mid-walk and Resume survives links, until Start (H1).

## Privacy, sync and billing implications

- **New uploads** are clean on the wire (see above).
- **Older uploads** keep their EXIF and file names. Signed URLs for friends still serve them. Suggested read-only sizing, to run only with the user's OK:
  ```sql
  select bucket_id, count(*) from storage.objects
  where bucket_id in ('activity-photos','profile-avatars')
    and name !~ '/[0-9a-f-]{36}\.jpg$'
  group by 1;
  ```
  I did not run it.
- **Sync:** M1 and M2 can delete another walk's row. M2 can also show "Walk saved." for a walk that exists only on this device. A failed delete keeps both copies, which is correct.
- **Billing:**
  - No Google calls were added; budget.spec numbers are unchanged.
  - Each failed HEIC save costs 5 extra database calls, and can leave an orphan row (M3).
  - Each device-only delete sends one wasted DELETE.
- **Performance:** a full-size decode happens before the downscale, roughly 190 MB of bitmap for a 48 MP photo. This is untested on phones. `createImageBitmap` resize options could reduce it.

## Scores (0–4, Super Plan §7, scoped to this branch)

- **Reliability and control: 2.**
  - Evidence: in-app tabs, Back, Profile picks, End → Resume and reload → Resume all work for catalogue walks, and a failed delete is safe. Against that: H1, H2, M1, M2, M3 and L1.
  - To raise it: fix H1, H2, M1 and M2, and add e2e at 390 for link → Start and for a suggested walk with a reload.
- **Accessibility and legibility: 2.**
  - Evidence: axe is clean in light and dark on all new states. The notice uses `role=status` and errors use `role=alert`. At 200% the notice fits at 390 and 320. Against that: M4 (Resume clipped), M5 (positional message with unnumbered labels), L3 (message under the tab bar), L6 (notice far from focus, clears after 6 s).
  - To raise it: fix M4 and M5, and keep messages clear of the tab bar.
- **Visual excellence and consistency: 2.**
  - Evidence: new messages reuse the existing styles in light and dark. Against that: the broken-image HEIC thumbnail, the desktop notice cut off in the corner, and the alert under the tab bar.
  - To raise it: refuse HEIC at pick time, and place the notice next to End.
- **Relevance and decision quality: not scored.** The branch changes no recommendations.
- **Emotional clarity and user agency: 2.**
  - Evidence: "still on" explains why nothing happened, and the delete failure message is clear. Against that: the silent discard (H1), the silent loss after a reload (H2), a false "Walk saved." (M2), the hidden HEIC message and "outing" jargon (M3), and the editor hiding the walk (L2).
- **Privacy, cost and performance: 3.**
  - Evidence: new uploads are verifiably stripped and renamed, smaller files cut storage, and no Google calls were added. Against that: older uploads are untouched, M3's extra calls and orphan rows, M1's cross-row delete, and phone memory is untested.
  - To raise it: a backfill decision, reordering the redraw, and a test on a real device.

## Not tested, and why

- **Real devices:**
  - iOS Safari HEIC decoding and pickers;
  - memory for 20 MB or 48 MP photos;
  - Android picker MIME types.
  No device was available in this run.
- **Real Supabase:** RLS, Storage policies, friend avatar reads, the unique index. Read from the code and exercised only against the fake; production was not touched.
- **Lobbies:** the flag is off by default and they need a backend.
- **Deleting as an account in the UI:** only guests were run; the account path is the same code and is unit-tested.
- **The base commit:** I did not run 75816ef to confirm the share.spec failures pre-date the branch.
- **Other gaps:** Forward navigation, going offline mid-walk, signing in mid-walk (the session key changes per user), and live Google.

## Decisions for the user (the lead to ask)

1. Backfill or purge older photos and avatars that still carry EXIF and original names. This is a production Storage write.
2. Keep 2048 px JPEG copies instead of originals for logged-walk photos (and 512 px avatars).
3. Mid-walk navigation: refuse and return (as now), or browse freely with a persistent walk pill.
4. Starting another walk while one is on: ask first, or keep both resumable.
5. HEIC: convert in the browser (adds a decoder) or ask people for a JPEG or PNG.

## Housekeeping

- My dev servers on :3121 and the static harness on :3131 are stopped.
- `/Users/poklacki/bostonhacks/Routable-p0-fixes/.next-review/` (my build folder, gitignored) is left in place and is safe to delete.
- Scripts, the fake backend (`fakesb.mjs`), logs and screenshots are in `/private/tmp/claude-501/s/177148314660/scratchpad/review-p0/`. Screenshots are under its `shots/` folder; every `shots/…` above is in `assets/2026-12-19-p0-fixes/` next to this report (the 21 cited screenshots, re-encoded as palette PNGs to save space; the full set of 46 stayed in the review's scratch folder).
