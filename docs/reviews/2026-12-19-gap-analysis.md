# Super Plan gap analysis, 19 December 2026

Branch `feat/phase1-engagement`, pushed at `b3b531f`. Production: Cloudflare version `f961c994` (19 Dec), deployed from `b3b531f`, so the sync, zoom-cost, caching and Next up changes below **are live**. Checked on the live site: hashed files served with `max-age=31536000, immutable`; the new code is served; zooming the map made 0 Nearby Searches (only the 4 card-photo lookups and 3 photos from the first load); `/dev` returns 404.

## Classes

| Class | Means |
|---|---|
| **Verified** | Implemented, and a test or observation listed here shows it working |
| **Unverified** | Implemented, but nothing here proves it works in the stated conditions |
| **Partial** | Some of the requirement exists; the gap is named |
| **Missing** | Not in the code |
| **Deferred** | Left out on purpose, with the reason |

"Functional" and "excellent" are separate claims. Nothing below is called excellent without a reason. Most rows that pass do so on **functional** grounds only. The plan's own bar for excellence is a human pilot, a physical iPhone and real walks in Boston (§7, §8). **None of those has happened.** So no journey in this report is rated better than "coherent with minor issues" (3 of 4).

## Test evidence this report rests on

- `npm test`: 268 pass, 0 fail.
- `npm run e2e`: 46 pass, including the new `e2e/budget.spec.mjs`.
- `npm run build`: passes.
- Production database access test (`supabase/tests/rls-check.sql`, rolled back): **23 of 23** as wanted. See §5.
- Live Google checks on dev:live, 19 Dec, under $1:
  - Zooming makes 0 Nearby Searches.
  - Tapping a Google place icon opens its card with "Start here".
  - Screenshots: `shots/2026-12-19-free-icons.png` and `-free-icon-open.png`.
- **Not done:** a physical iPhone, a real walk in Boston, a second reviewer, testers outside the team, or screen reader runs (VoiceOver or TalkBack).

---

## 1. Production integrity (the brief's first ask)

| Item | Class | Evidence |
|---|---|---|
| **Database access rules** | **Verified** | `supabase/tests/rls-check.sql` ran against production with 4 throwaway users (A; friend B; stranger C; guest G), all rolled back. Afterwards there were 0 test rows (checked). Results: **23/23**. (a) Pending or stranger reads of shares and profiles: 0. (b) Friend reads A's shares: 2, but can't edit or delete them: 0. (c) After a block: 0. (d) Cross-user `walk_events` and `profile_state` reads and writes: denied. (e) C can't change A and B's friendship: 0. (f) Username rename: denied. (g) Guest: can't read shares or send a friend request; keeps its own events. (h) Anon: no access to the `walk_shares` or `profile_state` tables. A link share opens (1); a friends-only share by id (0) and a revoked link (0) don't. |
| **Advisors** | **Partial** | `create_profile_for_new_user` can be called as an RPC. Fix: `supabase/migrations/20261219120000_revoke_trigger_function_rpc.sql` (written, **not applied**; production change needs your OK). Postgres refuses to run trigger functions outside a trigger, so this is hygiene, not an exploit. "Leaked password protection off" is a dashboard setting, yours to flip. The anonymous-sign-in warnings are intended (guests). |
| `places` insert policy | **Partial** | Any signed-in user can insert any row (`with check (true)`). Guests count as signed in, so a script could fill the catalogue. Not exploited (only seed rows). Fix: a rate limit, or restrict inserts to the owner plus a size cap. Not done: it needs a product decision on who may add places. |
| **Migration status** | **Partial** | Production records 11 migrations; the repo has 16 files. The 7 November files predate migration tracking, but their tables exist live. The 2 production-only patches are already folded into `20261218000000_walk_history_and_events.sql`. **Schema matches; only the history record differs.** Fix: `supabase migration repair --status applied <7 versions>`. Not done: it writes to production's migration table. |
| **Cross-device sync** | **Partial → fixed in code, not live** | **Defect found:** `pushProfile` overwrote the whole account row. A phone that had been open a while would erase a walk saved from another phone. Reproduced in `lib/profile-sync.test.mjs` ("two phones open at once", failed before the fix). **Fix:** read, merge, then write; the app adopts what other phones added and re-reads when it comes back to the front. 3 new tests pass. **Limit:** two saves in the same instant can still race (marked `shortcut:`; a version column closes it). **Not verified on two real devices:** that needs two real accounts on two phones, and creating accounts needs your OK. Production data: 8 accounts, 1 with a synced history row. So sync has barely been exercised by real users. |
| **Deployment verification** | **Verified for `e920ff42`** | Live index 200 in 0.21 s. `out/index.html` holds the Maps bootstrap. `/dev` is a 404 on live. Places appear on the live site. **`ceb6916` is not deployed.** |
| **Google spend per journey** | **Verified (mock counts mirror Google's billing)** | `e2e/budget.spec.mjs`. Discover (open and browse): 12 Details + 12 Photos ≈ **$0.29**. Open a walk: ≈ $0.02. Walk start to finish: 3 Details + 4 Photos + 3 Routes ≈ $0.09. Feed and Profile: **$0**. Pan and zoom on the Google map: **$0** (verified live). |
| Pan/zoom makes no calls (§5) | **Verified (was failing)** | It used to search one new grid area per settled pan or zoom. Now `AUTO_NEW_CELLS = 0`: Google's own place icons (no Places charge) show and open the place card. Our markers appear after "Search this area". Live-checked. |
| Discovery cost | **Partial** | $0.29 per first browse comes from card photos (a Details call plus a photo per card). The plan says "keep the curated catalogue… independent of new paid calls". **Your call:** sketches on list cards with photos only on the detail page (≈ $0.02), or our own licensed photos ($0). |
| **Production performance** | **Partial** | First-load JS is **358 KB gzipped**. three.js (151 KB gz) loads lazily for the welcome water scene, so first-time visitors pay it. Supabase (51 KB gz) is lazy. **Defect found:** live served hashed JS with `max-age=0, must-revalidate`, so each visit re-checked every file. **Fix:** `public/_headers` caches `/_next/static/*` for a year (not live). Not measured: Core Web Vitals on a real phone (LCP, INP). The earlier readiness report measured an ~8 s tile wait on simulated slow 4G. |

---

## 2. Journeys (§3)

| Requirement | Class | Evidence / gap |
|---|---|---|
| Discover: "Find a walk" + "Pick a place", no login or location needed | **Verified** | Home screenshot `shots/2026-12-19-free-icons.png`. Guests browse and start (e2e `finish.spec`). |
| Cards: title, time, stops, availability label | **Verified** | Route cards; Right now cards now carry photos. |
| Works without images | **Verified** | Sketch fallback (`CardPhoto`), and the photo kill switch `NEXT_PUBLIC_GOOGLE_PHOTOS=off`. |
| Keeps map extent on Back | **Unverified** | No test. |
| Walking with as an intent control | **Partial** | It ranks by company (`rankForCompany`). Has category, line, when, cost and time filters. **Missing:** a 30/60/90 time control phrased as intent, a starting neighbourhood, and optional interests in one compact control. Filters survive map/list switches (not tested across Back). |
| Explanation when no match | **Verified** | `route-filters.jsx`, `route-list.jsx` (clear filters). |
| Open now / at arrival / unknown | **Partial** | "Open when you’d get there", "Hours unknown" and "Hours checked …" exist (`lib/availability.mjs`, tested). **Missing:** an explicit "Closed at your planned time" label, an open-at-arrival **filter with a count**, and substituting a problematic stop. |
| Two-anchor planning | **Partial** | `start` + `next`, `onStartTwo`; suggestions from the anchor. Weights are `transition .35 / distance .30 / popularity .20 / fit .15`, not the plan's 30/25/20/15/10. Popularity counts **routes a place appears in** and is labelled "popular"; the plan forbids calling that verified popularity. Reorder by drag **and** up/down buttons, remove, undo: `plan-editor.jsx`. |
| Sparse coverage | **Verified (functional)** | "Routable doesn’t have a walk near …" + build from here. User-started scoped search ("Search this area"). |
| Route detail: why it fits, access limits | **Partial** | Stops, time, availability, "Pick a day", start ≠ save. **Missing:** a "why this fits you" line and access limitations (no wheelchair or step-free data anywhere). |
| Walking: map leads, framing clears banner and sheet | **Verified in browser, not on a phone** | `shots/2026-12-19-leg-1-2-after.png`; e2e framing tests. A physical iPhone is untested. |
| Location denied, manual progress, external handoff | **Verified** | "I’m here" manual advance; directions links (`directions-panel.jsx`). |
| Off-route handling | **Missing** | No off-route detection or message. |
| Pocket mode, haptics | **Deferred (correctly)** | Android only (`app/haptics.js`); the iPhone browser can't vibrate, as the code says. No promise in the UI. |
| Colour cameo: optional, once, on a calm leg | **Verified (functional)** | `lib/prompts.mjs cameoFor`. No pre-walk choice. **Unverified:** whether it interrupts on a real street (H3 needs a pilot). |
| Completion: full vs partial vs manual vs interrupted | **Partial** | Full finish, manual log and reload-resume exist (e2e). **Missing:** a distinct **partial / ended-early** record. Ending a walk early saves nothing. |
| Idempotent completion, delete | **Verified** | e2e "in history once, survives reload"; "deleted … stays deleted after reload". `walk_events` writes are idempotent per session. |
| Save state honest | **Verified** | "Saved on this phone. Sign in to keep it on all your devices." (e2e). |
| One next suggestion | **Unverified** | "From here" exists; whether it distracts from closure was never reviewed with users. |
| Your Boston: Log a past walk under Profile | **Verified** | `log-page.jsx`; no fabricated geometry. |
| Export, delete | **Verified** | `exportHistory`, `deleteHistory` with tombstones (tests). |
| Friends feed: username, invite link, no contacts | **Verified (functional)** | Friend requests by exact username; invite link; accept/decline/block/report. RLS proven (§1). |
| "Try this walk" / "Save for later" | **Verified** | `feed.jsx`. |
| Explore separate from Friends | **Verified** | "From Routable" section labelled. |
| Map scopes All / Public / Friends | **Verified (functional)** | `page.jsx` scope state. |
| Return: Save for Saturday / My next walk | **Verified (functional)** | "Pick a day" writes a day and an `.ics` file. **Added 19 Dec:** "Next up" on Home lists dated plans, soonest first (`e2e/next-up.spec.mjs`). Starts from it are logged with origin `today`. Whether it brings people back is unmeasured (H5). |
| Return: memory resurfacing | **Deferred** | The plan says wait for real history. Correct. |

## 3. The 30/40 review defects (§4)

| Defect | Class | Evidence |
|---|---|---|
| P1 overlay and Back stack | **Verified** | e2e: "Back closes one sheet and focus returns"; "Escape closes a sheet". Forward and deep link: not tested. |
| P2 map occlusion | **Verified in browser** | Leg screenshots. Not tested on a small physical iPhone in landscape. |
| P3 suggestion rationale | **Verified** | Two-line reasons. |
| P3 raw errors | **Verified** | `lib/friendly-error.mjs` is used across Profile, Feed, Log and Places. The remaining `error?.message` reads in `page.jsx` only classify errors, never show them. |
| P3 mid-walk Back | **Verified** | e2e "mid-walk Back keeps the walk and says so". |
| P3 toasts, completed colour | **Unverified** | Shared status regions exist (aria-live in 5 components). No test covers placement or colour consistency. |
| Photo credit, From here, area labels | **Partial** | Credit is legible (`PhotoCredit`). "From here" is not yet simplified to one action. |

## 4. Architecture (§5)

| Requirement | Class | Evidence |
|---|---|---|
| Owner-only rows, share policies, revocation | **Verified** | §1 RLS run. |
| Tombstones: deleted items don't come back | **Verified** | `mergeProfiles` tests, plus the new "deletion reaches the account through the merge". |
| Guest → account migration | **Verified (unit)** | "a guest's two local walks survive signing in". Not e2e (fixtures block Supabase). |
| Photos: EXIF removed from share copies | **Verified (code)** | Re-encoded through canvas (`lib/social.mjs toBlob`). No test checks for EXIF. |
| Feature flags, kill switches | **Verified** | `NEXT_PUBLIC_GOOGLE_DISCOVERY`, `NEXT_PUBLIC_GOOGLE_PHOTOS`. |
| Event taxonomy, analytics | **Missing** | Only `walk_events` (started/finished per day). **The plan's activation, first-walk success and 30-day retention can't be computed for browse-only visitors.** They are computable for starters. Production: 53 starts and 5 finishes from 54 guests, mostly development traffic (no way to exclude it: missing). |
| Google per-journey ceiling before live calls | **Verified** | `e2e/budget.spec.mjs` ceilings. |

## 5. Phase gates (§6)

| Phase | Verdict |
|---|---|
| 0 Baseline | **Met**: `2026-12-19-phase0-baseline.md` |
| 1 Walk never breaks | **Met in browser; physical iPhone missing** |
| 2 First walk + durable finish | **Partial**: two-device recovery only in unit tests; no partial-finish record |
| 3 Intent and coverage | **Partial**: closed-at-time label, open-at-arrival filter, intent control and access constraints missing |
| 4 Feed | **Met functionally**: logged-out link preview works (RLS); spam limits on `places` open |
| 5 Personal meaning and return | **Partial**: Next up added; reminders opt-in not built (correctly) |
| 6 Craft and hardening | **Not met**: no second reviewer, no device pilot |

## 6. Research and proof contract (§1, §7)

| Requirement | Class |
|---|---|
| Mobbin complete journeys for each major flow | **Partial**: walking only (phase 0). Discovery, planning, feed, completion, Your Boston and return were **not** researched. Next step in this session. |
| Design Arc three-direction comparison per journey | **Partial**: city companion chosen at plan level; per-journey alternatives not recorded |
| Surface × state inventory with observed results | **Partial**: e2e covers about half the rows; dark mode screenshotted |
| 0–4 dimension scores with evidence | **Not done for this round** |
| Human pilot, 10 outside testers | **Missing**: the January gate depends on it |

## 7. Release definition (§8): verdict

**Not a release candidate.** It's functionally sound in the browser, and the security rules are proven. Four blockers remain:
1. **No physical-device walk.**
2. **No outside testers.**
3. **The cross-device fix isn't deployed or tested on two devices.**
4. **No measurement of activation or retention for browsers.**

## Decisions waiting on you

1. Apply the RPC-revoke migration to production.
2. Repair the migration history record (7 versions).
3. Deploy `ceb6916` (sync fix, no-cost zoom, caching).
4. Create two test accounts for a real two-device sync check.
5. Discovery photos: sketches on list cards (≈ $0.02 per browse) vs today's ≈ $0.29.
6. Turn on leaked-password protection (dashboard).
