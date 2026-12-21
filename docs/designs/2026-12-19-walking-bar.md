# The walking bar: browse freely while a walk is on

**Date:** 2026-12-19 · **Role:** product design · **Status:** proposed, for the lead to read. Two questions for the founder are in section 13.
**Decision it serves:** PROGRESS.md decision 14 ("Yes, walking bar", 19 Dec). While a walk is on, a bar on every screen offers Resume and End. People browse freely and the bar always takes them back. Starting a different walk asks first and names the walk it would end. Still one walk at a time. This replaces refuse-and-return and fixes H1. It's built after fix pass 2 merges.
**Lead decisions (19 Dec, recorded in PROGRESS Op 15; the designer's text below is unchanged):**
- **Line 2 reads "Walking to {stop}"** wherever this spec says "Next: {stop}" (section 0, 9.1, 9.5, AC-1). That keeps the founder's word from decision 14 and still names the stop. It ellipsizes at 320 like any line 2, and "At {stop}" is unchanged.
- **DESIGN.md:** the five changes in section 11 are accepted. They land in DESIGN.md in the same branch as the build, so the rules and the app change together.
- **Founder, decision 16 ("Yes, both"):** ending from the bar on another screen shows the walk's finish card, and reopening within 12 hours with a walk on goes straight back into the walk.
- **Durability spec:** all four changes in section 12 are accepted and noted at the top of that spec.
- **Analytics:** the events in section 14 go into the analytics allowlist on `feat/p0-sync` before analytics ships. AC-19 is tested once the analytics client exists.
- **Design check:** the `cramped-padding` findings on `mocks/walking-bar.html` are recorded as an exception, because Resume and End are full-bleed buttons that carry their own inset.

**Read with:** `docs/designs/2026-12-19-durability-experience.md` (End panel, finish card, the 12-hour Resume window, decision 10), `docs/reviews/2026-12-19-p0-fixes-review.md` (H1, H2, M4, L2, L3, L6, O1).
**Method:** the Design Arc method, run by hand, because Design Arc and SVG Lab aren't installed. Today's screens are Playwright captures of the mock-Google app. Wireframes are HTML boards. The concept is real CSS on Harbor tokens (`mocks/walking-bar.css`), injected into the running app and rendered with headless Playwright at 390×844, 320×568, 320 at 200% text, 844×390 and 1280×800, in light and dark. The bar in those renders is injected markup over a real app, not a working build. The impeccable critique ran as a degraded, delegated single-context run (section 10).
**Illustrative data:** walk and stop names come from the app's own catalogue. Stops reached, photo counts and the suggested walk "Charlestown Navy Yard to Bunker Hill Monument" are made up for layout.

Assets: `docs/designs/assets/walking-bar-2026-12-19/`
- `current/`: today's app (20 captures)
- `directions/`: three annotated boards (`d1-placement.png`, `d2-replace.png`, `d3-leave-the-walk.png`) and their source
- `mocks/`: the proposed CSS and a sheet of every bar state (`walking-bar.css`, `walking-bar.html`)
- `renders/`: the concept in the app (33 renders), the state sheet in light and dark, and `pre-critique/`

---

## 0. The decisions, on one page

| # | Decision | Recommended | Why |
|---|---|---|---|
| 1 | Where the bar lives | **Docked 8px above the tab bar** on phones. On desktop it sits above the tabs, centred over the map. Navy, the walk's own colour. | It's where the thumb is and where a now-playing bar lives. It is the same place on every screen and never covers the walk panel. |
| 2 | Where it shows | **Every screen except the walk itself.** It hides under sheets and dialogs, and while its own asks are open. | The walk screen already is the walk. Everywhere else, one tap takes you back. |
| 3 | What it says | Line 1: the walk. Line 2: "Next: {stop}" or "At {stop}". **Resume** (the whole bar) and **End** (Finish at the last stop). | It says which walk is on and where you are in it, with no counts. |
| 4 | Leaving the walk on a phone | **"← All walks" at the top of the walking sheet**, beside the grabber. Help moves up beside it. Back does the same. | Today the walk screen has no visible way out. The tab bar stays off the walk, because the map needs the room. |
| 5 | Where Resume returns | **The same stop, step, arrived state and sheet you left.** | "Always brings them back to where they were." |
| 6 | End from the bar | **The bar grows into the End ask in place.** End walk then does exactly what End on the walk does. | It's the same decision with the same words, asked where you tapped. |
| 7 | Starting another walk | **A calm ask in place of Start.** It names both walks and what's kept, and Cancel has focus. The same ask covers links, "Walk this", lobbies and Profile. | It asks first and names the walk it ends (the decision), and it closes H1. |
| 8 | Reload or reopen with a walk on | **Straight back into the walk**, at the same stop. | A reload isn't an End. Today it reads as one. |
| 9 | Small and large text | 320: the badge goes. Large text: the bar stacks into two rows, and the next stop moves into the Resume button's description. Over another walk's Start: one row. | It never covers more of the screen than it must. |

It retires the "still on" notice, every refusal to leave a walk, and the desktop notice placement (L6). It closes H1 and L2 and settles O1.

The founder's sketch was "Walking: <walk> · Resume · End". The bar keeps all of it except the word "Walking". Line 2 says it better ("Next: Granary Burying Ground"), and the width goes to the walk's name. Screen readers hear the region "Walk in progress". If the lead wants the literal word back, line 2 could read "Walking to {stop}", which ellipsizes at 320.

---

## 1. The moment and the problem

You're two stops into the Freedom Trail, at the Granary Burying Ground gate. A friend texts a link to a sunset walk for Saturday. You open it, look, maybe save it, and then you want to be back at your walk in one tap. Or you're at a crossing and check the Feed. Or you want to log yesterday's walk while it's fresh.

Today the app protects the walk by refusing: Back mid-walk keeps you on the walk with "Your walk is still on. Tap End to stop it." Profile and Feed close themselves on phones. The review found the costs. Every walk link turns into a dead end while walking (O1). A friend's link followed by Start silently ends the walk in progress (H1). Some paths hide the walk and End entirely (L2). On desktop, the notice sits far from where you tapped (L6).

What the walker needs is to know that the walk is safe, to look around without fear, to get back in one tap, and to end it on purpose. Ending should happen from anywhere, but never by accident.

---

## 2. Current state (evidence)

Captured from `Routable-sync` (mock Google, no Supabase env) at 390, 320, 320 with 200% text and 1280, light and dark, plus the review's screenshots for the fix branch. Paths are under `assets/walking-bar-2026-12-19/current/` unless they say `review:` (`docs/reviews/assets/2026-12-19-p0-fixes/`).

| # | Finding | Evidence | Label |
|---|---|---|---|
| W1 | On phones the walk screen has no visible way out. The tab bar hides on every walk page, and the walking sheet holds only the stop, Help, End and I'm here. | `walking-first-stop-390-light.jpg`, `walking-leg-390-light.jpg` | Observed |
| W2 | Back mid-walk is refused: the walk stays, with "Your walk is still on. Tap End to stop it." over the map. | `back-mid-walk-390-light.jpg`; review `phone-2-after-back.png`, `small-2-after-back.png` | Observed |
| W3 | A reload mid-walk comes back as an ended walk: "Walk ended at Granary Burying Gr…" with Start over / Resume walk. On `fix/p0-integrity` the restore still calls `setEnded(saved)` for every saved session. | `reload-mid-walk-390-light.jpg`; review `phone-3-after-reload.png`; code reading at `a52efc4` | Observed |
| W4 | The End toast names the stop you were heading to, not the last one reached. The walker reached Boston Common, ended on the way to the Granary, and was told "Walk ended at Granary Burying Ground". The branch fixed the truncation (`3fd5b2c`) but still builds the toast from `walk.stops[ended.step]`. | `ended-390-light.jpg`; code reading at `a52efc4` | Observed |
| W5 | A link to another walk mid-walk: this checkout restores walk A as ended and drops the link. The fix branch opens B, and then Start silently ends A (H1). | `link-to-other-walk-390-light.jpg`; review `phone-5-link-to-B.png`, `phone-7-started-B.png`, `phone-8-A-after-B.png` | Observed |
| W6 | Desktop: Profile and Feed open full-page mid-walk with no sign that a walk is on. The branch's notice sits bottom-right, far from the tap, and clears after about 6 s (L6). | `profile-mid-walk-1280-light.jpg`, `feed-mid-walk-1280-light.jpg`; review `desktop-1-map-tab-mid-walk.png` | Observed |
| W7 | "Walk this" (desktop) and Directions mid-walk hide the walk and End (L2). | review `p2-walkthis-midwalk-desktop.png`, `phone-13-directions-mid-walk.png` | Observed (review) |
| W8 | The floating tab bar covers list content at 390 and 320 (L3). | `list-390-light.jpg`, `list-320-light.jpg` | Observed |
| W9 | At 320 with 200% text the walk breaks. The stop title splits mid-word ("Grana / ry / Buryin / g"). The plan bar cuts "I'm here" and "Resume walk" (M4). The app is 374px wide inside a 320 screen (the map panel overflows), which pushes the tab bar off-screen under mobile emulation. | `walking-leg-320-text200-light.jpg`, `ended-320-text200-light.jpg`, `list-320-text200-light.jpg`; `probe200.mjs` | Observed. Pre-existing, R14 |
| W10 | End asks with a red, question-shaped "End walk?" button. | `end-ask-390-light.jpg` | Observed. Fixed by durability's End panel |

**What works and stays.**
- The walking strip (ringed stop number, the next stop's name in Young Serif, "Your next stop") is clear at a glance.
- The navy turn banner and stop pins hold up in dark mode (`walking-leg-390-dark.jpg`, `list-1280-dark.jpg`).
- The 12-hour walk session keeps progress.
- ConfirmStep is a good in-place house pattern: the action comes first, and Cancel has focus.

---

## 3. Patterns from other products

From Mobbin, across categories. The lead didn't pass researcher notes for this task. "Observed" means seen on the Mobbin screen or flow linked. "Inferred" means a principle drawn from several of them.

| Pattern | Seen in | Principle | Taken or rejected |
|---|---|---|---|
| Mini player docked above the tab bar | [Apple Music](https://mobbin.com/screens/c5710dec-38e5-42eb-aeaa-125ae7ae0251), [SoundCloud](https://mobbin.com/flows/ddb2a5fb-4753-46f6-84ea-5ddc29d2d6dc), [YouTube Music](https://mobbin.com/flows/1416252d-03b3-48b6-9e9e-d1d32949c441), [Matter](https://mobbin.com/flows/ec1a08a3-2813-403f-8396-ac4fc6184982), [DICE](https://mobbin.com/flows/002e3788-3115-48a2-a934-bcec24acb792), Suno, Brink | The whole bar takes you back. It's fixed to the navigation, in the same place on every screen. Apple Music's and SoundCloud's capsule above a floating tab bar matches Routable's floating glass tabs. | **Taken** (placement and the whole-body Resume). Observed. |
| A live call or huddle on every screen | [Telegram](https://mobbin.com/flows/c70e4f75-77b3-4756-843e-3b29fb69fd9e), [Slack huddle](https://mobbin.com/flows/8ee67ff7-9b7b-4345-a50f-50614734a3f6), [TextNow](https://mobbin.com/flows/7c8c3739-9bcb-4045-99bc-ea4a185db2bc), Gmail Meet, Quo, Dialpad, Character AI | Something live gets its own colour, and End sits on it as a secondary control. On desktop web it sits in the side panel or a strip. | **Taken:** its own colour, End as secondary. **Rejected:** the top strip (direction 1B). Observed. |
| An activity that keeps recording while you look elsewhere | [Strava](https://mobbin.com/screens/5c5b3efb-7084-470a-8e0c-ea3d8ed43e01), [Granola](https://mobbin.com/screens/68a8fed7-ea39-426f-8353-f114d87780dd), [Check](https://mobbin.com/screens/921accff-ec10-4977-8a5e-064dda93727f), WHOOP ([1](https://mobbin.com/screens/73c1062e-4963-4669-bb1a-bd4260d1d32b), [2](https://mobbin.com/screens/bf2d79da-8dc8-4b5e-8ddb-fbb92de5e0c5)), [Slopes](https://mobbin.com/screens/6354105c-39b0-46a8-878b-15ca9132f85a), [AllTrails completing](https://mobbin.com/flows/0e8b3765-acf9-46a0-8c75-7ac38d7fe42e), [Oura](https://mobbin.com/flows/1c79bf63-b426-405b-b0b0-4876ea1bed73), Dott | The activity keeps running while you look elsewhere, and End can sit on the indicator as a secondary control. | **Taken:** End on the bar, secondary. It asks first because ending decides what goes to your Boston: that part is Routable's rule, not theirs. Inferred. |
| An active trip or order | [Waymo](https://mobbin.com/screens/c7f8dfdf-8ab1-4ddf-877f-705e9b484c5d), [Grab ongoing](https://mobbin.com/flows/3fc0cd8d-c3ce-4278-9aa8-382ed973c14d), [Freenow](https://mobbin.com/flows/238451d6-a19c-44ab-9acc-f20011091490), [sweetgreen](https://mobbin.com/flows/0e1562be-c5a4-463a-af18-a77acb4d2198), Gojek, Honest Greens, Zomato, DoorDash | One status line says where you are in it. | **Taken:** line 2. **Rejected:** DoorDash-style step progress, because DESIGN.md has no denominators. Observed. |
| Navigation apps | Apple Maps ([1](https://mobbin.com/flows/e46bc17e-9672-47e5-8e5d-5afa4da152d4), [2](https://mobbin.com/flows/18d25f39-debe-491a-95d7-794f53f16869)), [Google Maps](https://mobbin.com/flows/80af3693-182c-4d2f-8422-646bfd215c9b), Grab, AllTrails, komoot | You minimise with a down chevron, and the route keeps running. | **Rejected** as the only way back: a chevron or pill hides which walk is on, and End (direction 1D). Observed. A "return to navigation" pill outside the navigation screen (Google Maps on Android) wasn't captured on Mobbin. That's general knowledge, unverified here. |
| Replacing something in progress | [Zocdoc](https://mobbin.com/screens/3ae545ce-a65f-457d-b54d-a2fc387d9952) shows the existing booking with "Replace existing appointment"; [Redfin](https://mobbin.com/screens/74703634-d0d1-4752-ab93-d82b1e2914cf) says "This will cancel your existing appointment", with the original and the new; [Manus](https://mobbin.com/screens/8c9143cb-b3e4-4ef3-a781-0cda13f7fdce) says the running task will end | Name the thing that ends and what happens to it. Reassure people about what's kept. | **Taken** (direction 2A). Observed. |
| "Are you sure?" interstitials; guilt | [Nike Training Club](https://mobbin.com/screens/9c711b2a-2297-45ff-aa97-d656bc5246ce), [Ultrahuman](https://mobbin.com/screens/a9044340-ddfd-4557-9aaf-79b25901ed04), [Finch](https://mobbin.com/screens/347bc5f7-470f-467e-bccb-d9f92af4dc8e); [Alan](https://mobbin.com/screens/d236c89d-8760-4f6d-b992-d531256e09dd) (streak guilt) | These ask a question without saying what happens. | **Rejected** (direction 2D, and DESIGN.md copy rules). Observed. |

---

## 4. Decision 1: where the bar lives

Board: `assets/walking-bar-2026-12-19/directions/d1-placement.png`. Each direction names the walk and takes you back. They differ in where the bar sits and what it costs the street map.

| Direction | Moment and flow | Optimises | Costs | Fails |
|---|---|---|---|---|
| **A. Dock above the tabs (chosen)** | The bar sits on Feed, the list or Profile, 8px above the tab bar. Tapping it resumes. End is at its right. | Thumb reach. One place on every screen. The walk is named, and End is one step away. | About 76px more of the bottom is covered on phones. On another walk's page it stacks with that page's Start. | Large text on a small phone (section 9.5 covers it with a compact stacked layout). |
| B. Strip at the top (call-bar model) | A navy strip under the status bar. | Stays out of the content's way at the bottom. | It's out of reach one-handed. It collides with the turn banner, toasts and "Map key". | It reads as a system alert. People ignore those. |
| C. A Walk tab | A fourth tab, "Walk". | Discoverable. | It breaks "Map · Feed · Profile" (DESIGN.md), and costs width on the 256px tab bar. | It can't name the walk or offer End. A tab is a place, not a state. |
| D. A small pill (minimised) | A pill with a dot in a corner. | The least screen. | Two taps to End, and the walk isn't named. | It doesn't fix H1: nothing on another walk's page says a walk is on. |

**The surface is navy** (`--stop`). It's the walk's colour on the turn banner and the stop pins, and the same in dark mode, where it gets a 1px edge. Glass (the tab bar's material) gives too little contrast on a busy map. Ink is the toast colour and would read as a message.

**Why A won.** It's the only direction that names the walk and offers End on every screen within thumb reach. It's also what people already know from now-playing bars. B, C and D each lose one of those. Its cost is screen height, and sections 9.2 and 9.5 limit that: one row over another walk's Start, a stacked compact layout at large text, and a raised sheet where it would cover a title.

---

## 5. Decision 2: starting another walk while one is on

Board: `assets/walking-bar-2026-12-19/directions/d2-replace.png`. Freedom Trail Lite is on, with 2 stops reached. The person opens Esplanade Sunset Loop from a friend's link and taps Start walk.

| Direction | Optimises | Costs | Fails |
|---|---|---|---|
| **A. Ask in place of Start (chosen).** The house ConfirmStep, calm: "Freedom Trail Lite is still on". The body names the new walk and what's kept. The actions are "Start this walk instead" and Cancel, with Cancel focused. | It says which walk ends and what's kept, right where the tap happened, on every size. It reuses ConfirmStep. | One more tap to switch walks. | If the body is skimmed. The button repeats "instead" so the action still says what it does. |
| B. The walking bar asks | One pattern for End and replace. | On desktop the bar is bottom-centre while Start is in the left panel, so the ask appears far from the tap (L6 again). Two Start buttons show at once. | Desktop. |
| C. Start now, offer Undo | Speed. | Undo must rebuild walk A's route and stop. A missed toast loses A to Resume-only. | The founder's decision ("asks first"), and the walker who glances away. |
| D. A dialog | Familiar, impossible to miss. | A modal for a choice that needs no protected focus. A question heading ("End Freedom Trail Lite?"). Far from the thumb. | DESIGN.md copy, and the in-place house pattern. |

**Why A won.** It's the only direction that asks first, names both walks and stays where the tap was on every size. While the ask is open, the walking bar steps aside, so the walk is named once on screen, not twice.

---

## 6. Decision 3: leaving the walk on a phone

Board: `assets/walking-bar-2026-12-19/directions/d3-leave-the-walk.png`.

| Direction | Optimises | Costs | Fails |
|---|---|---|---|
| **A. "← All walks" at the top of the walking sheet (chosen).** One row: All walks, the grabber, Help. Back does the same. | A visible exit where walk pages already put it (the walk page before Start has "All walks"). It costs about 25px of map, because the row takes the grabber's place. | Help moves from beside the stop's name to the row above. | The link is quiet (fixed after the critique: ink, weight 600, 44px tall). |
| B. A floating back pill over the map | Always visible. | Another floating control on the map, which collides with the turn banner and "Map key". | Clutter at the moment the map matters most. |
| C. Show the tab bar on the walk | Consistent with other screens. | About 76px of map while walking, and three more targets near End and I'm here. | The walking screen. |
| D. Back only (today) | Nothing to add. | Back has no visible control on the walk screen. On iPhone, a home-screen web app has no Back button at all. | First-timers, and iPhone home-screen installs. |

---

## 7. Decision 4: reopening with a walk on

| Direction | Optimises | Costs | Fails |
|---|---|---|---|
| **A. Straight back into the walk, same stop and step (chosen)** | A reload or a killed tab is not an End. The walker is mid-walk and wants the next stop. | The session needs an on/ended flag. | A reopen many hours later lands you in a walk you forgot. The 12-hour window closes it (durability 9.1). See question 2. |
| B. The walk page with Resume walk / Start over (today, durability 9.1 step 4) | Asks before assuming. | It treats an interruption as an End, and shows a wrong "Walk ended at" toast. It costs one more tap mid-street. | The founder's "always brings them back". |
| C. The list, with the bar | Calm landing after a long gap. | For a short gap, it's one more tap. | A walker reopening on the street. |

A link at reopen wins, as on the branch today: you land on the linked walk's page with the bar.

## 8. Decision 5: End from the bar

| Direction | Optimises | Costs | Fails |
|---|---|---|---|
| **A. The bar grows into the End ask in place (chosen).** End walk then does what End on the walk does and shows its result: the finish card. | Asked where you tapped. The same words and the same result as the walk's End. | A second visual for the same ask: a navy panel here, the plan bar's panel on the walk. | If the walker wanted to stay on Feed after ending. See question 1. |
| B. Go to the walk, then ask there | One ask, one look. | A context jump before you decide. Two taps. | Ending from Feed feels like being sent away. |
| C. No End on the bar | The smallest bar. | Ending takes Resume, then End. | The founder's decision names End. |

---

## 9. Specification

### 9.1 Anatomy and copy

`renders/states-sheet-light.png` and `renders/states-sheet-dark.png` show every state. The source is `mocks/walking-bar.html` and `mocks/walking-bar.css`.

- **Bar:** fixed, `--stop` navy, white text, 18px radius, 12px from the screen edges, 8px above the tab bar. It's 68px tall at 100% text (two lines), or 52px as one row over another walk's Start. `z-index: 69`: under the tab bar (70) and every sheet or dialog.
- **Resume** is the whole left of the bar, one `<button>`. It holds the ringed number of the stop you're heading to (30px, `--stop-ring`, hidden when the bar is narrower than 22.5em), the walk's title (16px/600, one line), "Next: {stop}" or "At {stop}" (14px, white at 82%) and a white "Resume" pill (32px, navy text). The target is about 306×68 at 390.
- **End** is its own button: a full-height 60×68 target with a 32px pill drawn 8px in from the bar's edge (white at 14%). It reads "Finish" at the last stop, once you've arrived. The two pills are 6px apart, and the targets meet at the boundary.
- **Region:** `<section aria-label="Walk in progress">`, placed after the page's content and before the tab bar in the DOM.

| Where | Text |
|---|---|
| Line 1 | {walk title} |
| Line 2, heading to a stop (including step 0, before the first stop) | Next: {stop} |
| Line 2, arrived and not moved on | At {stop} |
| Resume, visible / accessible name / description | Resume · "Resume {walk}" · line 2 |
| End, visible / accessible name | End · "End {walk}" |
| At the last stop, arrived | Finish · "Finish {walk}" (finishes without asking, like "Finish the walk" on the walk) |
| Screen readers, the first time the bar appears for a walk | {walk} is still on. |
| Screen readers, arrival detected while you're elsewhere | At {stop}. |
| End ask title (from the bar) | End {walk} |
| End ask body, 1, 2 or 3+ stops | As durability 9.1: "{Stop} goes to your Boston[, with your {n} photos]." · "{Stop A} and {Stop B} go to your Boston[…]." · "{Stop A}, {Stop B} and {k} other stops go to your Boston[…]." |
| End ask body, no stop, nothing made | You haven't reached a stop yet, so this walk won't go to your Boston. |
| End ask body, no stop, photos | You haven't reached a stop yet. Your {n} photos go to your Boston with this walk. |
| End ask buttons | End walk · Keep walking (focused) |
| After End from the bar, no stop, nothing made | Toast: Walk ended before the first stop · Resume (durability copy). You stay where you are. |
| After End with stops (today's build) | Toast: Walk ended at {last reached stop} · Resume (fix W4: the last reached stop, not the next one) |
| Replace ask title | {walk on} is still on |
| Replace ask body | Starting {new walk} ends it. {kept sentence} |
| Kept sentence, stops reached | The End ask's sentence, for example "Boston Common and Granary Burying Ground go to your Boston." |
| Kept sentence, no stop, nothing made | With no stop reached yet, it won't go to your Boston. |
| Kept sentence, no stop, photos | Its {n} photos go to your Boston with it. |
| Replace ask buttons | Start this walk instead · Cancel (focused) |
| Toast on the new walk after replacing | {walk on} ended at {last reached stop} · or: {walk on} ended before the first stop |
| The walk screen's exit | ← All walks |

The bar never shows distance, time, "x of y", sync status or a count.

### 9.2 Placement by size

| Size | Away from the walk | On another walk's page or the editor | On the walk itself |
|---|---|---|---|
| Phone, 390 (`renders/list-390-light.jpg`, `feed-390-light.jpg`, `profile-390-light.jpg`) | The bar sits 8px above the tab bar: its bottom is `max(14px, safe area) + 76px`. `--nav-clear` grows by the bar plus the gap, so everything that clears the tab bar today clears the bar too. The list sheet's lowest snap (`--sheet-low`) rises with it. | One row, 8px above that page's own bottom bar (measured, as `--sheet-h` is). The tab bar stays hidden, as today. The collapsed sheet rises by the bar (`--peek` 284px + bar + 12px), so the title and "Meet at" stay in view (`other-walk-390-light.jpg`). | No bar and no tab bar. "← All walks" sits at the top of the sheet (`walk-exit-390-light.jpg`, `walk-exit-arrived-390-light.jpg`). |
| Phone, 320 (`list-320-light.jpg`, `other-walk-320-light.jpg`) | The same. The badge goes, so the name and the Resume pill both fit. | The same, one row. | The same (`walk-exit-320-light.jpg`). |
| 320 at 200% text (`list-320-text200-light.jpg`, `other-walk-320-text200-light.jpg`) | Stacked: the name (up to two lines), then Resume and End side by side, each at least 44px tall. The next stop is read out, not shown. | Stacked, one name. | — |
| Phone on its side, 500px tall or less (`landscape-844-light.jpg`) | The bar sits on the left and the tab bar moves to the right, one row each, so nothing stacks. `--nav-clear` goes back to the tab bar's. | The same. | — |
| Desktop, 900px and up (`list-1280-light.jpg`, `feed-1280-light.jpg`, `other-walk-1280-light.jpg`) | Above the tabs, centred over the map: up to 420px wide and never over the 416px panel. The tabs stay visible everywhere, as today. On Feed and Profile both follow the tab bar's usual place. | The same. The replace ask is in the panel, where Start was (`replace-confirm-1280-light.jpg`). | No bar: the walk is in the panel. "← All walks" sits at the top of the panel (`walk-exit-1280-light.jpg`). |

### 9.3 Where the bar shows

| Screen | Bar |
|---|---|
| The walk on (walking, arrived, between stops) | Hidden: you're in it |
| Map home: the list, search, filters, Pick a place, Near me results | Shown |
| Another walk's page (catalogue, suggested, shared link, Feed preview, Profile) | Shown, one row over its Start |
| The editor (Modify, "Walk this") | Shown, one row over its bottom bar |
| Feed, Profile and Profile's pages (Activity, lists, settings) | Shown |
| Log a past walk | Shown. Logging never touches the walk on, and the Log page stays mounted (`app/page.jsx` keeps `LogPage` in a hidden div), so its draft survives Resume and End. |
| Directions (L2), place pages, lobby views | Shown |
| The walk's own ended page and the finish card | Hidden: the walk isn't on |
| Under a modal sheet or dialog (share, Pick a day, Map key, sign-in, Join, photo viewer) | Hidden and `inert`, back when it closes |
| While the End ask (the bar's own) or the replace ask is open | The bar is the End ask. During the replace ask it steps aside. |
| Phones with the on-screen keyboard open | Hidden, along with the tab bar |

**Taps that resume.** Opening the walk that's on from anywhere resumes it instead of showing its page. That covers its card in the list or Profile, and a link to it. So Modify and Start are never offered for the walk that's on. The Map tab, from Feed or Profile, goes to the map home with the bar: the tab browses and the bar resumes.

### 9.4 Resume: where it takes you

- **To the walk view, as you left it:** the same step (the stop you're heading to), arrived state, skipped stops and run, and the sheet at the snap you left it at (or the walking peek). The turn banner is shown or hidden as you left it. The map goes back to following you (DESIGN.md's walking camera).
- **Focus** goes to the walk strip's title (`#walk-title`), so screen readers hear "Granary Burying Ground, Your next stop".
- **History:** the page you resumed from stays behind the walk. Back, or "All walks", from the walk returns there.
- **No new Google calls:** Resume reuses the legs and route already in memory (AC-17).

### 9.5 States

| State | What the person sees |
|---|---|
| Heading to a stop | "Next: {stop}", the ringed number of that stop. |
| Arrived, not moved on | "At {stop}". |
| Between stops ("Walk to {next}" tapped) | "Next: {next stop}". |
| Arrived at the last stop | "At {stop}". End becomes Finish, which finishes without asking and opens the finish card. |
| Stops skipped | Line 2 names the stop the walk is heading to. The End ask and the kept sentence name only reached stops. |
| Arrival detected while you're elsewhere (location on) | Line 2 crossfades to "At {stop}". Screen readers hear "At {stop}." once. The arrival toast and its Undo wait for Resume. |
| End ask, stops reached | The bar grows upward into the panel: title, kept sentence, End walk / Keep walking. Keep walking has focus. Escape closes it. |
| End ask, at 200% text | The words scroll inside the panel and the two buttons stay in view (`renders/end-panel-320-text200-light.jpg`). |
| After End walk | The same as End on the walk (decision 10): the finish card (durability), or today's ended page with the corrected toast. The bar leaves. |
| After End, no stop, nothing made | You stay where you are. The bar leaves. The toast reads "Walk ended before the first stop · Resume". Focus goes to the page's heading. |
| Ended, waiting for Resume | No bar: End means the bar goes. The walk is resumable from its toast, its finish card and its page until the window closes (durability 9.1). |
| Reload or reopen, walk on, within 12 h | Back in the walk, same stop and step. No toast. |
| Reload or reopen through a link to another walk | The linked walk's page, with the bar. Nothing ends. |
| Reload or reopen, walk ended | As durability 9.1: the walk page or finish card with Resume walk. |
| 12 h with no activity | The record closes as ended early (durability). No bar. |
| Offline | The bar works the same: it's all local. The End and replace asks work offline, and records queue as in durability 9.5. |
| Saving | Never shown on the bar. The finish card's save line tells the truth (durability 9.5). |
| Suggested or shared walk (not in the catalogue) | The bar shows its title, ellipsized at 100% text (`renders/suggested-long-390-light.jpg`). Resume works after a reload, because the session keeps the walk whole (`4afefe0`). There's no card in the list, so the bar is the way back. |
| Guest or signed in | The same bar. The session key is per account (`routable.walkSession.v1.{account or guest}`). |
| Signing in mid-walk | The walk stays on. Its session moves to the account's key (R7). |
| Signing out mid-walk | Durability's sign-out check names it: see section 12. |
| Long walk or stop names | One line each with an ellipsis at 100% text. The full name is the button's accessible name and is one tap away. |
| 320, 200% text, landscape | Section 9.2. |
| Dark | Navy is unchanged and gets a 1px edge (`rgb(255 255 255 / .14)`) with a deeper shadow (`renders/list-390-dark.jpg`, `other-walk-390-dark.jpg`, `end-panel-390-dark.jpg`). |
| Forced colours | A 1px `CanvasText` border. The buttons take system colours. |
| Reduced motion | Opacity only (9.9). |
| Two tabs (desktop) | Known limit: each tab knows only its own walk. Recommended: listen for the session key's `storage` event, show the bar in the other tab, and ask before starting a second walk there. |
| Two devices | The walk on is per device. A phone's walk doesn't show on the laptop. |

### 9.6 Starting another walk

1. Any start of a walk other than the one on goes through one gate. While the ask is open, the walking bar steps aside.
2. The ask replaces the button that was tapped (`renders/replace-confirm-390-light.jpg`; no stop reached: `replace-confirm-zero-390-light.jpg`; desktop: `replace-confirm-1280-light.jpg`).
3. **Start this walk instead:** the walk on ends exactly as End walk would (decision 10: its reached stops go to your Boston as ended early), with no finish card. The new walk starts, and a toast says "{walk on} ended at {stop}". Focus goes to the new walk's strip title.
4. **Cancel:** everything stays as it was. The bar comes back, focus returns to the Start button, and the walk on keeps its step.

| Path | Opening it | Starting |
|---|---|---|
| Start on another walk's page | Allowed, with the bar | Asks |
| `?walk=` and `?share=` links mid-walk (H1) | Opens the linked walk with the bar. Nothing ends, on open or on reload. | Asks |
| Feed "Walk this" (L2) | Opens the editor with the bar. Save keeps the copy and never ends the walk on. | Asks |
| Profile: saved walks, lists, walking a past walk again | Allowed | Asks |
| Lobbies | Join never ends the walk on (it only shows the stops) | Starting the group's walk asks |
| Pick a day | Never asks: nothing starts | — |
| Log a past walk | Never asks: logging isn't walking | — |
| The walk that's on | Resumes it | — |

A known consequence: the ended walk has no finish card, so its favourite stop isn't picked. It appears in Your Boston as ended early.

### 9.7 Leaving the walk

- **Phones and the desktop panel:** the walking sheet's first row is "← All walks" (ink, weight 600, 20px arrow, 44px tall), the grabber, and Help on the right (moved up from the strip head). In the arrived state, "← All walks" sits above the photo. The grabber's drag target is the middle third of the row, so it never takes a tap meant for All walks or Help.
- **"All walks"** opens the map home with the bar. **Back** returns to the page you came from, or to All walks if you came straight in. Neither ends anything, and neither shows a notice.
- The first time the bar appears for a walk, screen readers hear "{walk} is still on." once.

### 9.8 Accessibility

- **Names:** region "Walk in progress". Buttons "Resume {walk}" (described by line 2) and "End {walk}" or "Finish {walk}". The badge is `aria-hidden`. When line 2 is hidden (one row, large text), it is clipped, not `display: none`, and stays the button's description.
- **Focus order:** the page's content, then the bar (Resume, End), then the tab bar. The focus ring is 3px `--accent-on-dark` inside each button (7.1:1 on navy). A focused control never sits under the bars: `scroll-padding-bottom: var(--nav-clear)` on the page and on every inner scroller (sheet, panel), per WCAG 2.4.11.
- **The End ask:** `role="group"`, labelled by its title. Keep walking has focus. Escape and Keep walking close it and return focus to End. **The replace ask:** ConfirmStep, Cancel focused, focus back on Start after Cancel.
- **Announced, not chatty:** one polite "{walk} is still on." per walk per session, and "At {stop}." once on arrival while you're away. Nothing on page changes. Toasts stay `role="status"`.
- **Targets:** Resume is about 306×68, End 60×68 (one row: 60×52), the stacked buttons at least 44 tall, the ask buttons 48, All walks 44.
- **Contrast:** white on navy 14.2:1; line 2 (white at 82%) 10.1:1; End text on its pill 9.2:1; navy on the white Resume pill 14.2:1; ask body 10.9:1; the "Keep walking" outline 4.1:1. The light ring (`#5B6CF0`) is 3.3:1 on navy, and the dark one (`#7889FF`) 4.6:1, above 3:1 for a graphic. Lagoon "Start this walk instead" is 4.7:1. All are unchanged in dark mode, where the navy surface gets an edge because navy on the night canvas is only 1.3:1.
- **200% text at 320:** stacked compact, nothing cut horizontally, both actions at least 44px tall (`renders/list-320-text200-light.jpg`). The app's own overflow at this size (W9, the map panel at 374px) is pre-existing and needs R14's fix. The bar can't fix it.
- **Reduced motion and forced colours:** as 9.5.

### 9.9 Motion

All motion uses CSS transitions, not keyframes, so any of it reverses from where it is when interrupted. Tokens: `--ease-out`, `--ease-drawer`.

| Moment | Purpose | Trigger | Motion | Reduced motion |
|---|---|---|---|---|
| The bar appears as you leave the walk | It shows the walk went with you, and lands with the tab bar | All walks, Back, a link | `translateY(8px)` and opacity to rest, 220ms `--ease-out`, with the tab bar | Opacity, 150ms |
| Resume | It hands over to the walk you left | Resume | The bar fades out (150ms) while the walk sheet rises with the existing sheet transition (`--ease-drawer`) | Opacity only, the sheet snaps |
| The End ask opens | The bar grows into the question, so it's clear what is ending | End | `clip-path` reveal upward from the bar's footprint, 240ms `--ease-drawer`. The words fade in over 150ms after 60ms. No layout animation. | Opacity, 150ms |
| The End ask closes | Out of the way | Keep walking, Escape | The reverse, 180ms `--ease-out` (exits are faster) | Opacity, 120ms |
| Line 2 changes | Quiet confirmation of an arrival | Arrival detected | 150ms crossfade, latest wins | Instant swap |
| The replace ask | The same as ConfirmStep today; the bar steps aside | Start | The bar fades out over 150ms. It fades back in over 220ms after Cancel. | Opacity |
| Press | Feedback | Pointer down | Scale .97 over 160ms (Resume scales the whole bar; End scales its pill) | None |

### 9.10 What it retires

- `WALK_STILL_ON` ("Your walk is still on. Tap End to stop it.") and both places that show it (`keepWalkOn`, the Back/popstate refusal).
- The refusal in `keepWalkOn`: Profile, Feed and Log open normally mid-walk.
- The refusal in `changeRoute` and `openMapScreen`: other walks open.
- The desktop notice placement (L6), and the silent replace on Start (H1).
- The reload-as-End restore (W3), and the wrong stop in the End toast (W4).

### 9.11 Engineering notes

- **Hold the walk on apart from the walk on screen.** `walkOn = { walkId, walk (only for walks outside the catalogue), step, arrived, skipped, run, sheet, banner }` lives in Home, separate from the selected walk and the view. The walking UI renders only when the selected walk is the walk on.
- **One start gate.** `requestStart(walk, via)` serves the plan bar's Start, the editor's Start, the lobby's start and Profile. If a different walk is on, it shows the replace ask; otherwise it starts.
- **Opening the walk on from anywhere resumes it.**
- **Session.** Save `walkOn` with `on: true`. Keep the `ended` snapshot as it is. On restore, `on` means walking again, with no `setEnded`. A link at load still wins: open the linked walk and keep the walk on. Moving a guest's session to the account's key on sign-in already exists (R7).
- **Measure, don't guess.** Write the bar's height into `--walking-bar-h` and the page's bottom bar into `--bottom-bar-h` with a ResizeObserver, as `--sheet-h` is, and toggle `has-walking-bar` on `<html>`. The mock CSS shows every rule: `mocks/walking-bar.css`.
- **Layers.** The bar is `z-index: 69`. Every sheet and dialog must sit above it and make it `inert` while open.
- **Directions mid-walk** must not reset walk state.
- **Effort: medium.** One new component, one state split and a start gate in `app/page.jsx`, the sheet's first row in `app/plan-detail.jsx`, a flag in `lib/walk-session.mjs`, and CSS. It removes four refusal paths.
- **Dependencies:** fix pass 2 merged (PROGRESS). The End ask reuses durability's End panel copy and finish card. If those aren't built yet, the bar ships the same copy and lands on today's ended page.

---

## 10. Impeccable critique of the concept (unedited)

> ⚠️ DEGRADED: single-context (delegated read-only run)
>
> **Target:** the walking bar concept: `mocks/walking-bar.css`, `mocks/walking-bar.html`, `renders/*.jpg`, `renders/states-sheet-*.png` (the two-line layout with actions on the name line, the bar hidden while the replace ask is open, the walk page's sheet raised by the measured bar). No PRODUCT.md exists, so this is a scoped refinement on the incumbent Harbor system.
>
> **Design Health Score**
>
> | # | Heuristic | Score | Key issue |
> |---|---|---|---|
> | 1 | Visibility of System Status | 3 | Always says a walk is on and where; no distance or time to the next stop; saving is silent by design |
> | 2 | Match System / Real World | 3 | Plain words; "goes to your Boston" is learned, not obvious |
> | 3 | User Control and Freedom | 3 | Browse freely, Resume, End asks, Cancel focused; starting another walk ends the first for good (asked first, no undo) |
> | 4 | Consistency and Standards | 3 | End is asked in a navy panel from the bar and in the plan bar on the walk: same words, two looks |
> | 5 | Error Prevention | 3 | End and replace ask; focus on the safe button; Finish at the last stop doesn't ask (as on the walk) |
> | 6 | Recognition Rather Than Recall | 4 | The walk and stop are named everywhere; the asks name both walks |
> | 7 | Flexibility and Efficiency | 3 | One tap back from anywhere |
> | 8 | Aesthetic and Minimalist Design | 3 | Two lines and two buttons at 390; heavy at 320 with 200% text and above another walk's Start |
> | 9 | Error Recovery | 3 | End keeps Resume walk; the no-stop end toast offers Resume |
> | 10 | Help and Documentation | 3 | Help moves to the sheet's top row; the bar explains itself |
> | **Total** | | **31/40** | **Good** |
>
> **Design Specificity Verdict**
>
> *LLM assessment:* grounded. Navy is the stop-pin and turn-banner colour, the ringed number is the map's stop badge, and the copy uses the product's words (walk, stop, "goes to your Boston"). The structure is the borrowed now-playing or active-trip bar, on purpose: people already know it. Missed opportunity: nothing in the bar says how far the next stop is.
>
> *Deterministic scan:* `impeccable detect --json` on `mocks/walking-bar.html`: 8 findings, 7 `cramped-padding` on `section.walking-bar` and 1 `cream-palette` (the page background `#F8F7F2`). On `directions/directions.html`: 96 findings, 78 `undersized-ui-text` and 18 `tiny-text`, all in the miniature phones (8 to 10px). URL scan at 390×844 of the state sheet: light 3 findings (2 `unbalanced-heading` in the sheet's own headings, 1 `cream-palette`), dark 2 (`unbalanced-heading`). The rendered scan did not repeat `cramped-padding`. False positives: `cramped-padding` (the bar's children are full-bleed buttons that carry their own inset); `cream-palette` (`#F8F7F2` is Harbor's `--canvas`). The detector caught the unbalanced sheet headings and the board's miniature text, which the review didn't flag.
>
> *Visual overlays:* not attempted. Delegated run, no live server, no `[Human]` tab.
>
> **Overall impression.** The bar does the one thing the founder asked, everywhere, with the product's own colour and words. The trapped feeling of refuse-and-return goes. The biggest opportunity is restraint where screens are small: at 320 with 200% text, and on another walk's page, the bar takes more room than a reminder should.
>
> **What's working**
> - One control does one thing everywhere: the bar's body resumes, End ends, on every screen.
> - The asks name things (both walks, the stops kept) and never ask a question in a heading.
> - Dark mode needs nothing new: navy is unchanged and gets an edge.
>
> **Priority issues**
> - **[P1] At 320 with 200% text the bar and tab bar cover half the screen.** Why it matters: the stacked bar (about 190px) plus the tab bar (about 80px) cover about half of a 568px screen, and focused controls can sit under them (WCAG 2.4.11). Fix: a compact stacked layout, with the next-stop line visually hidden but kept as the button's description and the name clamped to two lines; `scroll-padding-bottom` equal to the bar clearance on every scroller. Suggested command: /impeccable adapt.
> - **[P2] Another walk's page on phones stacks two bottom bars.** Why it matters: about 150px of bottom chrome, and two go-actions (Resume and Start walk) compete. Fix: over a plan bar, the walking bar becomes one row (name, Resume, End), and the next stop stays in the description. Suggested command: /impeccable distill.
> - **[P2] The walk screen's exit "All walks" is muted 14px text.** Why it matters: it's the only visible way out on a phone, and quiet for a sunny street. Fix: ink colour, weight 600, a 44px target, a 20px arrow. Suggested command: /impeccable clarify.
> - **[P3] Two tabs can each run a walk.** Why it matters: the bar in one tab doesn't know about the other. Fix: listen for the session key's `storage` event; show the bar and ask before starting in the second tab. Suggested command: /impeccable harden.
>
> **Persona red flags**
> - **Casey (one hand, sun, interrupted):** the bar is in the thumb zone at 14:1 contrast, and its whole body is Resume. Red flags: the End pill sits beside the Resume pill (End asks, so it's recoverable); the bar hides with the keyboard while searching.
> - **Sam (screen reader, keyboard, 200% text):** region "Walk in progress", two named buttons, a one-time "still on" message. Red flags: the P1 occlusion; the region landmark repeats on every page (acceptable); End ask focus must return to End.
> - **Jordan (first walk):** "Resume" and "End" explain themselves; "goes to your Boston" may not. Red flag: on the walk, the exit is a quiet link at the top of the sheet.
> - **Riley (stress):** long suggested names ellipsize at 100% text (the full name is in the button's name); a reload returns to the walk; a link to another walk opens it with the bar. Red flags: two tabs (P3); finishing from the bar while a Log draft is open must keep the draft (it stays mounted today).
>
> **Minor observations**
> - Desktop Feed and Profile: the bar and tabs sit at the map's centre, not the page column's (they follow the existing tab bar).
> - The badge's number is cryptic without the map in view.
> - The End ask's title from the bar differs from the walk's ("End {walk}" against "End the walk here"), on purpose.
>
> **Questions to consider**
> - Should the bar carry the distance to the next stop?
> - After End from the bar, would a walker rather land back where they were, or on the finish card?
>
> **Run notes.** Assessment A was written down before the explicit detector run. The editor's write-time scans of the mock files were visible earlier: no findings on the state sheet at the time, 17 `tiny-text` on the directions board. No snapshot was persisted: this is a delegated run, and `.impeccable/` is outside the designer's write ownership.
>
> Questions skipped: delegated run

**Changes made after the critique**

| Issue | Change | Evidence (before → after) |
|---|---|---|
| P1 | Compact stacked layout at large text: the next stop is clipped into the description, and the name clamps at two lines. `scroll-padding-bottom: var(--nav-clear)`. | `renders/pre-critique/320-and-200pct-before.jpg` → `renders/list-320-text200-light.jpg`, `other-walk-320-text200-light.jpg` |
| P2, stacked bars | One row (52px) over another walk's Start. The sheet's raise uses the measured bar. | `renders/pre-critique/other-walk-and-large-text-before.jpg` → `renders/other-walk-390-light.jpg`, `other-walk-390-dark.jpg`, `other-walk-320-light.jpg` |
| P2, quiet exit | "All walks" in ink, weight 600, with a 20px arrow and a 44px target. | `renders/pre-critique/replace-ask-and-exit-before.jpg` → `renders/walk-exit-390-light.jpg`, `walk-exit-arrived-390-light.jpg` |
| P3 | Specified in 9.5 (two tabs). Not mocked. | — |
| Detector | Sheet headings balanced (`text-wrap: balance`): the URL scan at 390 now finds 0 in light and dark. The board's phones are drawn at real text size and zoomed to half, with annotations at 12px and 1.4 leading on the board text: `directions.html` now finds 0. | `impeccable detect` reruns (section 16) |
| Measured | The bar is 68px at 100% text, not 64: the static clearance in the CSS is corrected. The renders always used the measured height. | `measure-insets.mjs` (section 16) |

**Detector findings kept on purpose.** `mocks/walking-bar.html` still reports 8 `cramped-padding` on `section.walking-bar`. The bar deliberately has no padding of its own. Its two children are full-bleed buttons, so the whole bar body is the Resume target (306×68 at 390) and End is a full-height 60×68 target. Each button carries the inset: the badge starts 12px in (14px at 320), text starts 13px from the top, and the End pill sits 8px in from the top and right edges, with a 10px radius inside the 18px corner. The ask panel has 16px padding. The rendered URL scan at 390×844 doesn't flag it. Adding padding to the section would shrink the targets and put a dead ring around them. `cream-palette` is the app's `--canvas`, and the lead has recorded it as an exception.

---

## 11. Proposed DESIGN.md changes (each needs the lead's yes)

1. **Walking (new rule):** "While a walk is on, a navy walking bar sits 8px above the tab bar on every screen except the walk itself. It shows the walk's name and where you're heading, and offers Resume (the whole bar) and End. It hides under sheets and dialogs, and while its own asks are open. On another walk's page it is one row above that page's Start." Why: decision 14; one control, one place.
2. **Walking (amend "Bottom nav is Map · Feed · Profile"):** "On phones the walk itself has no tab bar. '← All walks' at the top of its sheet (ink, weight 600, 44px) is the way out, and Back does the same." Why: the map needs the room while walking, and the exit must be visible.
3. **Walking (new rule):** "Starting a walk while another is on always asks first, in place of the button you tapped. The ask names both walks and what's kept, and Cancel has focus." Why: decision 14 and H1.
4. **Type (new rule):** "A persistent bar may end a line in an ellipsis at 100% text when the full text is the control's accessible name and is one tap away. At large text it wraps, and secondary lines move into the description." Why: a bar that grows with the text covers the screen.
5. The replace ask uses the calm ConfirmStep variant (`.is-calm`) from the durability mocks. If DESIGN.md doesn't have it yet, this adds it.

## 12. Changes to the durability spec

1. **9.1 step 4 (interrupted and reopened within 12 hours):** if the walk was on, it reopens in the walk. The walk page with Resume walk / Start over stays for walks that were ended.
2. **End panel title:** "End {walk}" when it opens from the bar. The walk screen keeps "End the walk here".
3. **"Walk ended at {stop}"** names the last reached stop (W4).
4. **Sign-out check (2A):** a walk that's on is one more reason to confirm. The line reads "{walk} is on. Signing out ends it." plus the kept sentence. Signing out ends it under decision 10 before the browser is cleared. The analytics reason is `walk_on`.

## 13. Decisions for the founder (one plain question each)

1. When someone ends a walk from the bar on another screen, should they see the walk's finish card (recommended), or stay where they were with a short "Walk ended" note?
2. When someone reopens the app hours later with a walk still on (within 12 hours), should it go straight back into the walk (recommended), or to the walk list with the bar?

## 14. Analytics events

Counts and enums only: no titles, stop names, coordinates or emails (as durability 13). **As built in the allowlist on `feat/p0-sync` (`1080f9f`), accepted by the lead on 19 Dec.** The database refuses any other value. `reload` covers a reopen too, because the app can't tell them apart. All of these events also carry `walk_session`.

| Event | When | Properties |
|---|---|---|
| `walk_left` | The walk view is left while the walk is on | `via` (all_walks / back / tab / link / other) |
| `walk_resumed` (extends durability's) | Resume | `where` (bar / list_card / link / reload / finish / walk_page), `minutes_away` (0_1 / 2_7 / 8_30 / 31_plus; it replaces durability's `minutes_since_end`) |
| `walk_end_opened` (extends) | An End ask opens | adds `where` (walk / bar) |
| `walk_ended` (extends) | End walk, Finish or a replace | adds `where` (walk / bar); `reason` gains `replaced`. A replace end has `reason: replaced` and no `where` |
| `walk_replace_asked` | The replace ask shows | `via` (start / link / walk_this / lobby / profile), `stops_reached` (a whole number) |
| `walk_replace_confirmed` / `walk_replace_cancelled` | Start this walk instead / Cancel | `via`, `stops_reached` |
| `walk_restored` | A reload or reopen restores a walk that was on | `minutes_since_save` (the same buckets), `landing` (walk / link) |

These measure whether people browse mid-walk and come back (`walk_left` against `walk_resumed`), and whether the replace ask prevents unwanted ends (cancel rate).

## 15. Acceptance criteria

Test ideas assume the engineer's e2e setup (own server and port, fake Supabase, mock Google; `a52efc4`).

- **AC-1** On a phone mid-walk, "← All walks" opens the list with the tab bar and the walking bar. The region "Walk in progress" holds "Resume Freedom Trail Lite" and "End Freedom Trail Lite", and line 2 reads "Next: {stop}". *Test:* 390, start, reach stop 1, tap All walks, assert by role and name.
- **AC-2** Back mid-walk does the same: no refusal, and no "Your walk is still on" text anywhere. *Test:* `page.goBack()`, assert the bar; grep the build for `WALK_STILL_ON`.
- **AC-3** Resume from the list, Feed, Profile, Log, a place page, another walk's page and Directions returns to the same step, arrived state and skipped stops. Focus is on `#walk-title`. *Test:* a loop over source pages comparing the strip title, `aria-current` stop and focused element.
- **AC-4** The bar shows and hides as the table in 9.3 says, including under the share sheet and while either ask is open. *Test:* a matrix assertion of the bar's visibility per screen.
- **AC-5** End from the bar opens the ask with the kept sentence. Keep walking has focus. Escape closes it and focus returns to End. End walk produces the same record as End on the walk (one ended-early record) and the same landing. With no stop and nothing made, you stay on the page with "Walk ended before the first stop · Resume". *Test:* e2e with a record count from the fake Supabase.
- **AC-6** At the last stop, once arrived, End reads "Finish". It finishes without asking and opens the finish card.
- **AC-7** Start on another walk while a walk is on shows the replace ask in place of Start. The ask names both walks and the kept sentence, and Cancel has focus. Cancel leaves the walk on at the same step, and the bar returns. Start this walk instead ends the first walk once (one record) and starts the new one, with the "{walk} ended at {stop}" toast. *Test:* the H1 path through `?walk=` and `?share=`.
- **AC-8** Opening `?walk=` or `?share=` mid-walk opens the linked walk with the bar, and nothing ends, including after a reload.
- **AC-9** A reload, or a new page in the same browser profile within 12 h, with a walk on returns to the walk at the same stop, step and arrived state, with no "Walk ended" toast. A walk that was ended restores as durability 9.1.
- **AC-10** For a suggested walk and a shared walk, the bar shows the title, and Resume works after a reload.
- **AC-11** "Walk this" mid-walk opens the editor with the bar. Save never ends the walk on, and Start asks. Joining a lobby never ends it, and starting the group's walk asks. Log a past walk saves without asking, and the walk stays on. A half-filled Log form survives Resume and End from the bar.
- **AC-12** At 390, 320, 844×390 and 1280, the bar never overlaps the tab bar, the page's bottom-bar buttons or, on another walk's page, its title. At 1280 it never overlaps the 416px panel. *Test:* bounding-box assertions.
- **AC-13** At 320 with 200% root text, the bar is stacked and nothing is clipped horizontally. Resume and End are at least 44px tall, and the next stop is the Resume button's accessible description. Tabbing through the page never leaves the focused element under the bars. *Test:* `html { font-size: 200% }`, tab loop, compare each focused rect with the bar's top.
- **AC-14** Screen readers hear "{walk} is still on." once per walk, and nothing on later page changes. "At {stop}." is announced once on an arrival while away. *Test:* count live-region text changes.
- **AC-15** Dark: navy is unchanged and has an edge. Forced colours: the bar has a border. *Test:* computed styles under `emulateMedia`.
- **AC-16** Reduced motion: no transforms on the bar or its asks, only opacity. *Test:* `emulateMedia({ reducedMotion: 'reduce' })`, check that transitions list only opacity.
- **AC-17** Resume, the bar and both asks make no Google calls: the mock pill's count is unchanged.
- **AC-18** The End toast names the last reached stop.
- **AC-19** The events in section 14 fire with only the listed properties.

## 16. Evidence, commands and gaps

**Evidence index** (`docs/designs/assets/walking-bar-2026-12-19/`, 64 files, 6.9 MB)
- `current/` (20, JPEG): `walk-page-390-light`, `walking-first-stop-390-light`, `arrived-390-light`, `walking-leg-390-light`, `walking-leg-390-dark`, `back-mid-walk-390-light`, `end-ask-390-light`, `ended-390-light`, `reload-mid-walk-390-light`, `link-to-other-walk-390-light`, `list-390-light`, `list-320-light`, `walking-leg-320-light`, `walking-leg-320-text200-light`, `ended-320-text200-light`, `list-320-text200-light`, `walking-leg-1280-light`, `profile-mid-walk-1280-light`, `feed-mid-walk-1280-light`, `list-1280-dark`.
- `directions/`: `d1-placement.png`, `d2-replace.png`, `d3-leave-the-walk.png`, `directions.html`.
- `mocks/`: `walking-bar.css`, `walking-bar.html`.
- `renders/` (33 JPEG and 2 PNG): `list-{390-light,390-dark,320-light,320-text200-light,1280-light,1280-dark}`, `feed-390-light`, `feed-1280-light`, `profile-390-light`, `log-390-light`, `suggested-long-390-light`, `other-walk-{390-light,390-dark,320-light,320-text200-light,1280-light}`, `replace-confirm-{390-light,390-dark,320-light,320-text200-light,1280-light}`, `replace-confirm-zero-390-light`, `end-panel-{390-light,390-dark,320-light,320-text200-light,1280-dark}`, `walk-exit-{390-light,390-dark,320-light,1280-light}`, `walk-exit-arrived-390-light`, `landscape-844-light`, `states-sheet-light.png`, `states-sheet-dark.png`. `pre-critique/`: three contact sheets of the states before the critique's changes.
- The review's screenshots cited in section 2 (`docs/reviews/assets/2026-12-19-p0-fixes/`).

**Commands and results.** The scripts live in the designer's scratchpad, outside the repo.
- Dev server: `cd Routable-sync && NEXT_DIST_DIR=.next-design npx next dev -p 3105` (mock Google, no Supabase env). Every browser script aborts `/supabase\.co/`, and every run reported 0 Supabase requests. Port 3000 was never used.
- `capture-current.mjs` produced 61 captures, pruned to 20 and re-encoded as JPEG. The desktop Map-tab capture failed on an ambiguous "Map" button (the review's `desktop-1-map-tab-mid-walk.png` covers it). The Directions link wasn't reachable in `Routable-sync` (the review's `phone-13-directions-mid-walk.png` covers it).
- `render-mocks.mjs` (proposed CSS injected into the app; phones at device scale 1.5, desktop at 1): 33 renders, then 16 and 16 again after fixes. 0 Supabase requests each run.
- `render-sheet.mjs` (state sheet, light and dark) and `render-directions.mjs` (three boards).
- `probe200.mjs`: at 320 with 200% text, the map panel and map are 374px wide. With mobile emulation the layout viewport widens to 374×664, and the tab bar sits at y = 582, off a 568 screen. So the 200% renders use a 320px layout viewport.
- `probe-peek.mjs`: on another walk's page the sheet's top moves from 560 to 488 with the bar (`--peek` 284 → 356 at the two-line height), so the title stays in view.
- `measure-insets.mjs`: the bar is 68px tall (one row 52). Content starts 12px in (14 at 320). The End pill is 8px from the top and right. The pills are 6px apart. The targets are 306×68 and 60×68.
- `impeccable detect`: first run as in section 10. Final: `mocks/walking-bar.html` 8 `cramped-padding` (deliberate, section 10); URL scan at 390×844 0 findings in light and in dark; `directions/directions.html` 0 findings.
- Assets: `to-jpeg.mjs` re-encoded the captures, and the lead's `shrink-png.mjs` cut the PNGs (2.4 MB → 0.8 MB). The total is 6.9 MB.

**Gaps.**
- No physical phone. Sunlight, reach, iOS Safari's toolbar and VoiceOver are unjudged (section 17).
- The bar is injected markup over `Routable-sync`, not a build. Its state machine, the motion and the asks' behaviour are specified, not prototyped.
- `Routable-sync` lacks the fix branch's latest UI: the wrapped toasts (`3fd5b2c`), the finish card's save line and the "still on" notice placement. Where that matters, the review's screenshots stand in.
- Lobby and Directions paths aren't rendered. Their behaviour is specified from the code and the review.
- Two tabs, sign-out mid-walk and the 12-hour close aren't exercised.
- The URL scan ran on the state sheet, not on the app with the bar.
- `Routable-sync/.next-design` (gitignored build output) is left in place.

## 17. What needs a phone or a person

1. **Sunlight and glance:** the navy bar and its white pills against the glass tab bar on a bright street.
2. **One hand while walking:** mis-taps between Resume and End (pills 6px apart, targets touching). End asks, so a mis-tap costs one tap. Measure how often it happens.
3. **First-time comprehension** (five people): do they find "← All walks"? Do they read the bar as "my walk is still going"? Do they expect End to ask?
4. **iOS Safari:** the collapsing bottom toolbar against fixed bars, the home indicator, home-screen (standalone) mode, and landscape with a notch.
5. **VoiceOver and TalkBack:** how verbose the region and the one-time message are, and the rotor's landmarks.
6. **Dynamic Type or page zoom at 200% on a real small phone:** the stacked layout, and the app's pre-existing overflow (W9).
7. **Background kill and reopen** after 1 minute, 1 hour and 11 hours: you should land in the walk.
8. **Two devices and two tabs:** confirm the limits in 9.5 are acceptable.

## 18. Privacy, sync and billing

- **Google:** no new calls. The bar renders from walk data already in memory, and Resume reuses cached legs (AC-17).
- **Personal data:** the walk session stays in `localStorage` under the account's key. It gains an `on` flag. The walk object is stored only for walks outside the catalogue, which the branch already does. Sign-out clears it per durability 2A, after ending the walk (section 12). Analytics are enums and counts only.
- **Sync:** the walk in progress is per device and isn't synced. Records written by End or by a replace follow durability 9.5.
- **Billing:** none.
