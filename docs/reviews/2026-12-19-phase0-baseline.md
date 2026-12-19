# Phase 0 baseline — 19 December 2026

Plan: Routable Super Plan ("The Sky Is the Limit"), Phase 0. Nothing in the app was changed for this report.

## Where the code stands

- Checkout: `Routable/`, branch `feat/phase1-engagement` at `7020f95` ("Refine the design across the whole walk journey", 18 Dec 23:13), clean, up to date with origin. The outer `bostonhacks` repo is a separate, mostly untracked wrapper.
- Tests: `npm test` → 259 pass, 0 fail (node --test, mock Google).
- Build: `npm run build` → passes (Next 16.2.9, static export, 7 routes).
- Dev server: one was already running on :3000 for this checkout (PID 66515, not started in this session). Checks below ran against it in the in-app browser, mock Google mode, 375×812 and desktop.
- Playwright: **not installed** in the project. The user's research protocol asks for Playwright verification; adding it is a dev dependency decision (see "Decisions needed").
- Supabase: 16 migrations, latest `20261218000100_walk_share_links.sql`. Walk history sync (`lib/profile-sync.mjs`, migration `20261218000000_walk_history_and_events.sql`) already exists. RLS was not re-tested in this pass.
- Cost (mock estimate): opening one walk from the list = 11 mock Google calls, est. $0.13; starting it and walking one leg brings it to 15 calls, est. $0.16. Real calls: 0 (mock). These are the dev monitor's estimates, not dashboard pricing.

## The 30/40 review, re-tested on this branch

| Reported issue | Result on 7020f95 | Evidence |
|---|---|---|
| P1 Back closes two layers (Pick a day, Add to a list, help) | **Fixed.** Back from each sheet closes only that sheet; the walk detail stays; URL keeps `?walk=`. A backdrop stops a second sheet opening on top of the first. | Scripted run: open sheet → `history.back()` → detail still shown, 0 dialogs, for all three sheets. |
| P1 (adjacent) focus after closing a sheet | **Broken.** Escape or Back drops focus to the page, not to the trigger ("Pick a day"). The walk detail under a sheet is not `inert`. | `document.activeElement` after Escape = page root. |
| P2 map occlusion, location off, stop 1→2 | **Reproduces.** On the 1→2 leg the map frames stops 1 and 3; stop 2 (the leg's destination) is below the sheet and not on screen. Band between banner (bottom 243px) and sheet (top 499px) is 256px tall on 375×812. | Screenshot in session; marker query found only stops 1 and 3 rendered. Mock map path (`app/boston-map.jsx:82-92`). Google map path (`app/google-boston-map.jsx:78-121`) not tested live. |
| P3 suggestion rationale | Not re-tested in depth. "What now" cards show a full reason ("Because you liked Market to Harbor, open when you’d get there"). | Home screen read. |
| P3 Profile raw errors (`profile.jsx:398,444,611,616`) | **Fixed for the reported lines** (now `friendlyError`). **Still leaking elsewhere:** `app/feed.jsx:236, 323, 451, 459` and `app/log-page.jsx:695` show `failure.message` directly. | grep. |
| P3 mid-walk Back | **Fixed.** Back keeps the walk and announces "Your walk is still on. Tap End to stop it." | Live-region text after `history.back()` mid-walk. |
| P3 toast / completed colour | Not re-tested this pass. | — |
| Deferred: photo credit "Mo…", "From here" noise, area labels | Credit clipping still listed in `TODOS.md`. Others not re-tested. | — |

## New findings from this pass

1. ~~**Contradictory status mid-walk.**~~ **Withdrawn in Phase 1.** The text comes from the Log page, which stays mounted inside a `hidden` wrapper (`app/page.jsx:2111`), so it is neither shown nor announced. My query counted hidden nodes. An e2e test now guards that it never becomes visible.
2. **Find prompt shows during directions.** On the walking leg the sheet shows "A sign worth reading twice · Snap". The plan says optional noticing prompts are suppressed during directions and turns. Product decision, not a bug. Severity: P3.
3. **Turn banner title truncates** at 375px ("Head toward the next stop (mock)" clipped by the close button). Severity: P3.

## Discovery matrix

| Area | State |
|---|---|
| Curated walks, list/map, "Walking with" select, Pick a place, Open now, day picker | Works (54 walks visible) |
| Overlay/back stack | Works; focus return missing |
| Active-walk map framing | Broken (P2) |
| Mid-walk Back | Works |
| Walk history sync, finish card, lists, share links, days | Present (commit 0485d50); durability/idempotency not re-tested |
| Friends feed, swipe, badges | Present; raw error text in 4 places |
| User-facing error mapping | Incomplete (feed, log page) |
| Playwright e2e | Not present |
| Real-device iPhone checks | Not done (no device in this session) |
| Live Google cost per journey | Not measured (mock only, by design) |

## Phase 1 progress (19 Dec, uncommitted)

Playwright added (`@playwright/test`, `playwright.config.mjs`, `e2e/walk.spec.mjs`, `npm run e2e`, iPhone 13 viewport on Chromium, mock Google only). Before the fixes 3 of 5 specs failed; after them 6/6 pass (5 assertions + 1 screenshot spec). `npm test` 260/260. Build passes.

| Defect | Root cause | Change |
|---|---|---|
| P2 leg destination off-screen | (a) the walking frame held only the current turn's path, never the stop you walk to (`app/page.jsx` `navFocus`); (b) the full walking card left a 108px map band on a 390×664 phone; (c) the location note could sit over the leg | Frame = current turn + leg destination. A new stretch opens with the sheet at its peek strip (map leads; the card returns at each stop, per the plan's "map leads while moving, sheet leads at a stop"). Both maps frame above `.map-notice`. The mock map re-frames when banner/sheet/notice resize instead of on two timers. |
| Help sheet loses focus on Back | Native `<dialog>` unmounted without `close()`; in dev React's double mount recorded the dialog title as the opener | Opener kept in a ref and refocused on unmount; `showModal` guarded. |
| Raw vendor errors | `failure.message` shown directly | `friendlyError` in `feed.jsx` (4), `log-page.jsx` (1), `events-section.jsx` (1), `places-catalog.jsx` (1); unit test for RLS/JWT/fetch/constraint text. |
| Find prompt during directions | — | Hidden while the sheet is at its peek strip (default on a stretch); one tap or drag shows it. |

Mobbin references for the framing decision: Google Maps, Apple Maps and Grab navigation (banner top, thin ETA strip bottom); Citizen "Walk with me" (you and destination framed together); American Airlines indoor directions. Principle taken: while moving, the destination of the current leg is always inside the map area nothing covers. Not copied: layouts, colours or controls.

Evidence: `docs/reviews/shots/2026-12-19-leg-1-2-after.png`, `-card-up.png`.

Not verified: the Google map path live (mock only, by the cost rule), a real iPhone, landscape, 200% text.

### Impeccable critique of the walking leg (dual-agent: design review + detector)

- Detector: source files clean (nav-banner, page, walk-moments, boston-map). Live page: one `cream-palette` warning on `body` (#F8F7F2). Kept: it is the plan's verified brand cream.
- Design review: peek-by-default and destination framing judged right for this screen. Heuristics 2–3 of 4 (no 0s or 1s). Fixed now: "Location is off" was said twice (banner + map notice), and the notice covered the route with the card up. The map notice now stays quiet while the banner shows its own location-off row; other notices (e.g. "Your walk is still on") still show. Fixing this exposed a bug in my own change: the hidden Log page has a second `.map-notice`, so every notice lookup is now scoped to its own map.
- Open from the review, not done (proposals):
  1. The peek strip doesn't say it's the destination: add "Walking to · 0.5 mi" above the stop name; "Stops · Next: Hatch Shell" reads as if Hatch Shell were next.
  2. "Next turn" (the most-tapped control with location off) and "Use compass" sit at the top, out of thumb reach; the banner is ~230px tall.
  3. "End" sits next to "I'm here"; check its confirmation.
  4. With the card raised the map band is too short for the leg; re-fit or accept.
  5. The "?" button's purpose isn't obvious to a first-timer.

### Walking-strip fixes (from the design review)

| Review issue | Change |
|---|---|
| Strip didn't say it's the destination | Subtitle reads "Your next stop" (was the walk title). "2 of 4" was tried and removed: DESIGN.md › Walking bans counts against a total, and `lib/design-rules.test.mjs` caught it. |
| "Stops · Next: Hatch Shell" ambiguous | "Stops · Then: Hatch Shell" (the list only shows while walking to a stop). |
| Next turn out of thumb reach; tall banner | With location off on a walk, Next turn moves into the bottom bar between End and I'm here (precedent: American Airlines indoor directions on Mobbin, Prev/Next in the bottom sheet). Banner location row shortened to "Location is off. Tap Next turn below."; banner ~45px shorter at 390px. Directions outside a walk keep Next turn in the banner. |
| End beside I'm here | No change needed: End already asks twice ("End" → "End walk?") and Resume brings the walk back. Next turn now sits between them. |
| Bare "?" | A "Help" pill (craft floor bans glyphs as icons); accessible name "Help: how a walk works". |

Checks: e2e 10/10 (adds strip/Next-turn test and 320px light/dark no-overflow tests), unit 260/260, build passes. Evidence: `shots/2026-12-19-leg-1-2-after.png`, `-card-up.png`, `-leg-320-light.png`, `-leg-320-dark.png`.

Second Impeccable pass (dual-agent): heuristics 29/40; prior issues 1, 2, 4, 5 resolved, 3 partly (Next turn now in reach; Use compass still top). Detector: no findings on the walking screen. Fixed after it: the strip's live region now covers only the stop name (Help was re-announced at each stretch). Still open: Snap and I'm here both filled teal with the card up (two primaries); banner ~43% of a 320px screen (3-line instruction); muted grey text in glare is unmeasured; the heart-pop bounce easing on the walk page (`styles.css:1458`, outside this screen).

### Last two review issues

- **Two filled teal buttons with the card up.** On a walk, Snap is now outlined (`.walk-strip .snap-take`), so I'm here is the only filled button. "Use compass" in the banner is outlined too (it was solid white), so the turn instruction stays the loudest thing.
- **Banner too tall on small phones.** At ≤360px the arrow tile is 44px (was 60) and the instruction 16px (was 20). On 320×568 the banner now ends at ~182px (was ~242px): instruction on 2 lines, not 3.
- e2e 11/11 (adds a 320px test: banner bottom within the top third, and only I'm here filled with the card up). Unit 260/260. Build passes.
