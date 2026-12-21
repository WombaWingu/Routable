# Routable: plan implementation and release readiness (2026-12-19)

Branch `feat/phase1-engagement`, commits `92a7574`…`b12c75c` (local only, nothing pushed or deployed).
Every check ran in Chromium (Playwright, iPhone 13 profile 390×664, plus 320×568), mock Google, **offline from the live Supabase project** (e2e/test.mjs blocks it).

| Check | Result |
|---|---|
| Unit (`npm test`) | 265 / 265 |
| e2e (`npm run e2e`) | 40 / 40 |
| axe WCAG 2.1 A/AA, 6 surfaces × light/dark | 0 violations (14 elements over images/map not measurable) |
| Impeccable detector, all `app/*.jsx` + styles.css | 0 findings |
| `npm run build` | passes |

## Defects found and fixed (each now has a test that fails without the fix)

| Severity | Defect | Phase |
|---|---|---|
| Critical (data loss) | Finishing a shared-route walk **dropped the walk** if the public finished-count call failed (seen with Supabase 429) | 2 |
| Critical (data loss) | **Reloading mid-walk** on the walk's own link lost the walk: no Resume offer | 2 |
| High | Home "Right now" cards were **blank**, and any tap on them **hid the walk permanently** | 6 |
| High | Finish card said "Saved to your Boston" for guests, whose walk is only in this browser | 2 |
| Medium | Finishing twice (retry/replay/sync) could add the walk twice to history | 2 |
| Medium | "Meet at … / T line" cut by the button bar on a collapsed walk | 6 |
| Medium | Dark finish tick 1.6:1 contrast | 6 |
| Low | "Early start" badge for a 12:30 am walk (false statistic) | 5 |
| Low | Finished stops on hearted walks drawn rose, against DESIGN.md (walked green wins) | 1 |
| Low | Top overlays didn't clear the notch; bounce easing on the heart | 1 / 6 |

Phase 1 walking fixes: see `2026-12-19-phase0-baseline.md`.

## Per phase: what's proven in code, what isn't

- **Phase 2, durable finish:** guest finish with no photo/account, reload, resume, idempotent finish, delete one walk, export, delete all, honest save status. Two-device merge is unit-tested (`mergeProfiles`), not run on two real devices.
- **Phase 3, planning:** no-match search, location blocked, "why it fits" copy, open-on-arrival, overnight/unknown hours. Two-anchor planning and outside-coverage use existing code; **not re-tested against live Google**.
- **Phase 4, sharing:** share payload has no start location, dropped pins, time or companions (unit); guest link live/revoked/offline (e2e). **Row-level security not tested against a real database**; whether `20261218000100_walk_share_links.sql` is applied to production is unchecked.
- **Phase 5, return:** export and delete-all tested; no default push/reminder prompts exist.
- **Phase 6, craft:** detector + axe clean; independent reviewer's 6 defects fixed.

## Open items (owner: you)

1. **Human gates the plan requires, which code can't meet:** a real walk in Boston on a phone, 10 outside testers, the January go/no-go. Nothing here substitutes for them.
2. **Not run:** real Google map (billed; needs your OK for `dev:live`), physical iPhone (notch, sun glare), landscape, 200% text, VoiceOver.
3. **Review items left as opinion, not defects:** Profile puts Appearance above Your Boston; Feed has a "← Map" button that repeats the tab; floating nav covers the search row at rest on Home; dark mode shows light mock tiles (real dark Google style unverified).
4. **Not done from the plan:** Mobbin/Design Arc research was done for the walking screen only, not for every surface; no video evidence of Back/framing/completion; no network-count-per-journey report.

## Live Google check

Ran `dev:live` on localhost:3011 (own build folder via `NEXT_DIST_DIR`, so the mock server on :3000 kept running). Google refused the map: `RefererNotAllowedMapError`, the key's website restrictions don't include localhost:3011. 1 call counted ($0.02 estimate). **Observed:** the app fell back to its own map within a few seconds and the walk stayed usable, which is correct. **Not tested:** the real Google map, directions and Places on a walk. Needs localhost:3011 added to the key's allowed referrers, or the :3000 mock server stopped so live can use :3000.

**Second run, on localhost:3000** (mock server stopped for it, then restarted), in-app Chromium 390×664, dark:
- The real Google map loads with the route and all 4 stops, but **the map area stays empty for ~5–7 s** on a walk opened by link. That's a perceived-performance item, not fixed.
- Leg 1→2: real Directions ("Head east for 0.2 mi", then "Turn right toward Frances Appleton Brg · Take the stairs"). Stop 1 (ticked) and stop 2 sit between the banner (bottom 175px) and the card (top 510px). "Location is off" said once; Next turn steps through Google's own steps.
- Cost: **24 calls, ~$0.26 estimated** for Home + one walk to its first leg; most of it is Home's nearby-place searches. Under every dev cap.
- After the restart, the walk came back as "Walk ended at Charles River Esplanade · Resume" (the Phase 2 reload fix, seen live).
- Not run: finishing the walk on the live map, Places photos, light mode on the live map.

## Map load time (fixed 2026-12-19)

Measured with live Google, Playwright Chromium 390×664, simulated slow 4G (150 ms RTT, 1.6 Mbps):

| | Google script starts | First tile requested | Map painted |
|---|---|---|---|
| dev, before | 6.4 s | 10.6 s | 12.8 s |
| dev, after | 0.5 s | 9.1 s | 11.6 s |
| production build, after | 1.7 s | 8.4 s | — (see note) |

- **Cause:** the Maps script was only requested after all of the app's own JS had loaded and run, then its modules after that.
- **Fix 1:** the SDK starts from the page `<head>` (`googleEarlyScript` in lib/google-maps.mjs), and the `maps` library is fetched as soon as it lands. A script download isn't billed; the map load still happens at `new Map()`.
- **Fix 2:** until Google's tiles paint, the map area shows the walk's own route and stops (`RouteSketch`, from data already on the device), then fades into the real map. Evidence: `shots/2026-12-19-map-loading-sketch.png` (tiles held back on purpose).
- **Refused key, checked on the production build at localhost:3011:** the early script's auth failure still reaches the app, which switches to its own map.
- **What's still slow:** on slow 4G the tiles wait for the app's own JS (~8 s in production). That's the app's bundle size, not Google. Not addressed here.
- Opt-in live check: `npx playwright test --config playwright.live.mjs` with `npm run dev:live` on :3000.
- Live calls for this work: about 6 page loads, well under $1 estimated.

## Map places (fixed 2026-12-19)

- **Defect (high):** zoomed in, the Google map never showed places, so none could be tapped. A ref object read as "a walk is being followed" (always true), which turned off the automatic place search and hid "Search this area". Present since commit 383124c.
- **Fix:** reads `camera.active`; on phones the search covers the map above the sheet. The app's own map (mock, and the fallback) now draws the same places.
- **Proof:** real Google on dev:live: zoom in, places appear, tap one, Start here, "Walks from …". Live site after deploy `e920ff42`: 4 places plus "Search this area" at street zoom (`shots/2026-12-19-live-site-places.png`). Mock: `e2e/places.spec.mjs`.
- **Deployed:** the live site runs `feat/phase1-engagement` by a manual `wrangler deploy`, ahead of `main` until PRs #9 and #10 merge.
