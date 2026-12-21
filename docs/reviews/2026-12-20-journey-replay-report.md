# Motion system and Journey Replay: build report

20 December 2026 · branch `feat/journey-replay` (worktree `../Routable-replay`, cut from `feat/ontheway` at `d9b072c`)

> **Update, later on 20 Dec:** this report describes the first checkpoint (`4df0a69`). The finalization changed several things below: older walks show planned stops as rings, distance says "planned route", friends' walks replay from the Feed, the postcard has a preview with an optional date, and the ending was reworked. PROGRESS.md Op 66 is current.

**Status: developed and tested with mock Google. Committed as `4df0a69`, then finalized (Op 66); not pushed, not deployed, not tried on a phone, not seen by any user.** No database, Auth, billing or Google change.

## In short

Two things were built for the motion design brief:

1. **A motion system:** one set of duration and easing tokens that the stylesheet and JavaScript share, so every animation in the app draws from the same numbers.
2. **Journey Replay:** a finished walk retold as a short, full-screen story, from the walk's name and day through the line drawing itself across Boston, its stops and photos, to the whole walk among all your others. It ends on Watch again, Share with friends, and Save as a postcard.

The replay draws only what the app actually kept. It never presents the planned route as a GPS track, never invents a time or a pace, and never names a stop the walker skipped.

One independent reviewer checked the work. Its 2 blockers and 11 other findings are fixed, the blockers and honesty fixes with regression tests. All suites pass: unit 326/326, hook guards 7/7, e2e 262/262, and the production build.

## 1. The motion system

| Token | Value | Used for |
|---|---|---|
| `--dur-instant`, `--dur-exit` | 150 ms | colour and hover changes, things leaving |
| `--dur-quick` | 160 ms | presses and small state changes |
| `--dur-base` | 200 ms | ordinary transitions |
| `--dur-moderate` | 280 ms | cards and panels |
| `--dur-large` | 340 ms | sheets, the replay's arrivals |
| `--stagger` | 50 ms | the gap between items in a group |
| `--ease-out`, `--ease-in-out`, `--ease-drawer` | the existing custom curves, plus in-out | entering, moving, sheets |

- **Stylesheet:** 96 hard-coded timings in `app/styles.css` now use the tokens. No value changed; the reviewer confirmed this by script.
- **JavaScript:** [app/motion.js](../../app/motion.js) holds the same numbers (`DUR`, `EASE`), plus `reducedMotion()` and `viewTransition()`. The map sheet's Web Animations in `app/page.jsx` now use them instead of literals.
- **Guard:** a design-rules test fails if the CSS and JS values drift apart. The existing rule against weak easing on `transform` now also covers token durations.
- **Unchanged:** existing motion (press scale, sheet curves, GSAP, Lenis and Vanta roles, reduced-motion fallbacks) stays as it was.

## 2. Journey Replay

### What the walker sees

| Part | Length | What happens |
|---|---|---|
| Opening | 2.6 s | "Saturday afternoon · Dec 19", the walk's name and its area, over a dimmed Boston of every ontheway walk and the T lines |
| Departure | 1.3 s | The camera comes down to street level at the first stop |
| Exploration | 5–12 s in all, scaled by the walk's length | The line draws itself, with a soft light at its head; the camera follows and nearby areas and water are named |
| Discovery: stops | 1.3 s each (0.9 s past eight stops) | Each stop lights up and its name and note set, then leave as the line moves on |
| Discovery: photos | 2.3 s each, ten at most | Each photo arrives as a print, develops from soft grey to sharp, then pins small to where it was taken |
| Reflection | 3 s | The camera pulls back to the whole walk; its name and facts ("4 stops · 2.2 mi · 4 photos") |
| Your Boston | 3.4 s | Every walk you've done appears in green: "Your Boston: walked in 7 neighborhoods" |
| Ending | until you choose | Facts, a roll of your photos, Watch again, Share with friends, Save as a postcard |

A typical walk plays in under a minute. A wash of light follows the time of day the walk ended: morning, afternoon, evening or night.

Screenshots (mock dev, seeded data):

| | |
|---|---|
| ![Opening, 320×568](replay/2-opening-320.jpg) | ![A stop, 390×664](replay/3-stop-390.jpg) |
| ![A photo developing](replay/4-photo-390.jpg) | ![Reflection](replay/6-reflect-390.jpg) |
| ![Ending, 390×664](replay/7-end-390.jpg) | ![Entry on Profile](replay/1-profile-entry-390.jpg) |

There are also captures of the ending at 320×568 with 200% text (`replay/9-end-320-text200.jpg`) and in landscape (`replay/10-end-landscape.jpg`).

### Where to open it

A "Replay the walk" button, with the walk's own route drawing, appears in four places:
- the finish card, right after a walk;
- a past walk opened from history;
- a plan you've already walked;
- each walk card in Profile.

Where the browser supports view transitions, the button's drawing grows into the replay. Every route back out works: the close button, Escape, the system Back button, and the end's buttons. Closing returns to whatever was underneath (Profile, the finish card) and puts focus back on the button that opened it.

### Design principles (from the Mobbin study)

| Reference | What we took | What we did not copy |
|---|---|---|
| AllTrails recap | The title and date over dimmed geography; numbers held for the end; one share action | Its stats screen and its brand |
| Lapse | Photos as physical prints that develop | Its camera mechanics |
| Retro | The day gives the photos their meaning | Its weekly grid |
| Apple Fitness completion | A quiet arrival at the end, then the date | Rings and achievement language |

### Honesty rules

The app stores the walk's planned route, not a GPS trace (PROGRESS R7). The replay keeps to what was recorded:

| Question | Rule |
|---|---|
| Is the line where they walked? | Never claimed. The end reads "The line is the walk’s route, not a GPS track.", or "The line is drawn stop to stop, not the streets walked." for friends' walks and walks with no route. |
| Time, pace, steps? | Never shown. The facts are stops, miles and photos only. |
| Which stops? | New finishes record the stops actually visited (`completion.walked`), so a skipped stop is never named, lit or counted. Older finishes recorded only a count: they use the walk's stops while the walk still has that many, and otherwise name none. |
| Time of day? | Shown only for walks finished live in the app. Logged walks (date only) and friends' walks (marked walked when swiped) show the day alone, with no light wash. |
| Which photos? | Photos now carry the walk session's id, the same id the finish keeps, so they match exactly, resumes included. Older photos match by time: at most 4 hours before the finish, and only the latest attempt. An attempt abandoned earlier never lends its photos. |
| Where does a photo sit? | Where it was taken, if location was on and the spot is within 250 m of the line. Otherwise spread along the stretch between the two stops it was taken between. Otherwise in the ending's roll only. |

### Control and accessibility

- **Controls:** play/pause and close stay at the top (44 px). The scrubber has a tick for each chapter. Keys: Space or K to pause, ←/→ by chapter, Home and End. Tapping the picture pauses.
- **Reduced motion:** the replay becomes a still frame. The whole walk stays framed, the line appears stop by stop, and words and photos fade without travelling. Every control still works.
- **Screen readers:** a live caption speaks each part (the stop's name, the photo's prompt, the ending's facts). The dialog is labelled "Replay of …". On Profile, each Replay button is described by its walk's title, so several buttons can be told apart.
- **Small screens and big text:** at 320×568, at 200% text and in landscape, the end panel scrolls instead of covering Close, and its buttons wrap. On wide screens the ending keeps a phone-width column.
- **axe:** WCAG A/AA checks pass on the replay in light theme with reduced motion. (The replay is always dark, whatever the theme.)

### How it works

- **[lib/replay.mjs](../../lib/replay.mjs)**, pure and unit-tested, turns a finish into a *story*: the line in metres, stops in walking order, photo moments, facts and the day. It turns the story into a *timeline* of beats and answers, for any time t, where the camera is, how much line is drawn, and which photo is featured.
- **[app/journey-replay.jsx](../../app/journey-replay.jsx)** is a modal `<dialog>` holding one SVG map plus HTML labels and prints. A single `requestAnimationFrame` loop writes transforms and opacity straight to the DOM, so React renders only when the beat changes. The loop runs only while playing and visible, pauses when the tab is hidden, and caps a dropped frame so no moment is skipped. Because every frame comes from t alone, pause, scrub, chapters, Watch again and reduced motion all share one path.
- **[app/replay-button.jsx](../../app/replay-button.jsx)** is the entry button. It fetches the replay's code when it appears, and the page then renders the replay without a loading step, so the transition has a first frame to grow into. An error boundary handles a failed fetch: the page stays, says "The replay didn’t load. Check your connection and try again." for 4 seconds, and the next tap tries again.
- **Postcard:** a 1080×1350 image drawn on the phone as the ending arrives, with the route, stops, up to three of your photos, the title, the day and the facts. A tap opens the system share sheet straight away (iPhone allows sharing only right after a tap) or downloads the image. Repeated taps don't stack.
- **Share with friends:** hands over to the existing share sheet, so the walk's privacy choices apply as they do from the finish card. It appears only when signed in with social features ready.

### Cost and performance

- **Google:** none. The backdrop is the app's own walk lines (the sign-in screen's file, usually already cached), the T map that ships with the app, and the app's own area names. The reviewer counted zero Google requests over a full walk plus replay.
- **Code size:** the replay is a separate ≈13 KB chunk. The main bundle carries only the button.
- **Rendering:** transforms and opacity only. The photo develop effect blurs one image for about a second. Stroke widths are set per frame so lines stay crisp at any zoom.
- **Measured:** a median frame of 16 ms at 6× CPU slowdown in headless Chromium (reviewer). **Not measured on a phone.**
- **Dependencies:** none added.

## 3. Independent review

One reviewer (`routable-critical-reviewer`, read-only, mock Google) got the requirement and the changes, not the implementer's reasoning. Its scores were given **before** the fixes and have not been re-scored since: reliability 1, accessibility 2, visual 2, relevance 2, emotional clarity 3, and 3 for privacy, cost and performance.

| Finding | Fix |
|---|---|
| **Blocker:** Watch again stopped at the opening (the scrubber was gone at the end and drawing hit a null) | Drawing tolerates the missing scrubber; e2e checks that Watch again plays |
| **Blocker:** a failed code load replaced the page with an error | Error boundary with a message; e2e checks that the page stays |
| Skipped stops replayed as visited | Finishes record the stops visited; unit and e2e tests |
| Time of day invented for logged and friends' walks | Day only, no light, for walks without a recorded hour; unit test |
| Stop-to-stop lines called "the route" | Their own wording; unit test |
| Photos dropped after a resume, or borrowed from an earlier attempt | Matched by the walk session's id, with a tighter time rule for older photos; unit test |
| Escape closed Profile too | The replay's Escape stops there; e2e test |
| End panel covered Close at 200% text and in landscape | Panel capped below the controls and scrolls; buttons wrap |
| Focus fell to the page; duplicate "Watch again"; identical Replay buttons on Profile | Focus moves to Watch again and back to the opener; the top button hides at the end; Profile buttons described by their title |
| Reduced motion still slid two captions | Reduced-motion rule now matches them |
| Print frames sized from the screen (small photos on desktop) | Frame sized from the print: a 291×344 photo in a 320×400 print, was 218×195 |
| Map names crowding the ending's words | Names fade as the walk is gathered up |
| First open missed its view transition; repeated postcard taps; JS tokens unused | Code rendered without a loading step once fetched; taps guarded; tokens now used by the sheet's animations |

A first full test run after the fixes failed 22 existing tests. The new Replay button's spoken name included the walk's title, so anything finding a walk by its title found two buttons. The title is now the button's description instead, and every test passes.

## 4. Tests

| Suite | Result | Notes |
|---|---|---|
| `npm test` | 326/326 + hook guards 7/7 | 12 replay tests: photo matching (four cases), visited stops, day-only finishes, stop-to-stop lines, stop order, photo placement, facts without time, timeline continuity, a camera that never jumps or zooms more than 5% between frames, chapters, more than ten photos |
| `e2e/replay.spec.mjs` | 6/6 | Finish card → replay; pause holds; End; Watch again plays; Back closes to the finish card; zero Google requests; rapid open and close; reduced-motion still frame + axe; Escape keeps Profile; a skipped stop is never named; failed load |
| `npm run e2e` (all) | 262/262 | mock Google, fake Supabase |
| `next build --webpack` | pass | replay in its own chunk |

Checked by eye: 390×664, 320×568, 320×568 at 200% text, 844×390 landscape, 1024×768, dark replay over both app themes.

## 5. Not verified

- **Physical phones:** frame cost on a mid-range phone, Safari's view transition, the iPhone share sheet with the postcard, Android Back.
- **Screen readers:** the live caption and the scrubber's changing value may both speak each part. Untested with VoiceOver or TalkBack.
- **Signed in:** Share with friends from the replay, and logged-walk photos stored in the account (blocked in the offline test setup).
- **Retry after a failed load:** in dev, Turbopack remembers the failed chunk, so a second tap shows the message again. The webpack production build should fetch it fresh; untested.
- **Older finishes:** walks finished before this change kept only a stop count. One that skipped a stop still shows all the walk's stops, as Profile already does.
- **Sync:** `completion.walked` is a new field in the profile JSON. It merges like the rest today; the planned per-item sync on `feat/p0-sync` should carry it too.

## 6. Decisions for you

1. **Does the postcard carry the day?** It does now. DESIGN.md leaves the day out of shared links; a postcard is something the walker chooses to send.
2. **Commit:** the work is uncommitted on `feat/journey-replay`.
3. **Deploy:** needs your yes (manual wrangler deploy from the main checkout, not this worktree, which lacks `.env.local`).

## 7. Files

**New:**
- `lib/replay.mjs`
- `lib/replay.test.mjs`
- `app/journey-replay.jsx`
- `app/replay-button.jsx`
- `app/motion.js`
- `e2e/replay.spec.mjs`
- `docs/reviews/replay/` (screenshots)

**Changed:**
- `app/styles.css`: tokens, token swaps, replay styles
- `app/page.jsx`: replay layer, Back and history, error boundary, visited stops on finish, motion tokens
- `app/plan-detail.jsx`: entry button, photo run = walk session id
- `app/profile.jsx`: entry button, shared photo loader
- `app/walk-moments.jsx`: entry button on the finish card
- `app/icons.jsx`: play, pause, replay
- `lib/design-rules.test.mjs`
- `DESIGN.md`: Motion and Journey Replay rules
- `PROGRESS.md`: Op 65

About 1,030 new lines across the six new code and test files, plus 394 insertions and 108 deletions in existing files.
