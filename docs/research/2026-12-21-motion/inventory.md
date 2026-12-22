# How ontheway moves today

The motion audit behind [report.md](report.md), Part I. It describes commit `ca8a302` (the hardened version that went live as Op 84). The app has moved on since: the version live from 22 December is `1c0a154`. So search for the function name; line numbers are for `ca8a302` only.

**How it was made.** Three ways, and each row says which: **R** recorded in the running app ([tools/audit.mjs](tools/audit.mjs), [tools/audit-social.mjs](tools/audit-social.mjs)), **S** read in the source, **M** measured frame by frame or on the clock. Everything ran on made-up data at 390 × 760 in Chromium; opening, going back, closing, pressing and starting a walk were repeated in Safari on an iPhone simulator ([log](evidence/safari.txt), [frame by frame](evidence/safari-fixes.txt)). No request reached Google. The verdicts are our judgement, not a measurement.

**Levels**, as in the brief: **A** many times a visit, **B** a few times a walk, **C** rarely. They are our estimates. The app does count some larger moments (opened, a walk opened, started or ended, the Feed opened), but not touches like these, and we didn't look at the live numbers: that is people's data and needs your yes.

## The numbers in one place

- 33 `@keyframes`, 107 `transition` and 61 `animation` declarations (13 of them only switch something off) and 53 reduced-motion lines in `app/styles.css`; about 15 scripted movements in `app/*.jsx`. One system, and mostly a good one.
- Seven tokens (`app/motion.js`, mirrored in `:root`): 150, 150, 160, 200, 280, 340 ms and a 50 ms stagger; four curves. A test keeps the two copies equal.
- 28 of the 53 kinds of control we pressed do nothing while pressed ([record](evidence/press-recipe.txt)).
- On a processor slowed four times, the next frame after 12 common taps is painted within 32 to 88 ms. That says how busy the app is, not what you see: while your finger is down, more than half of the controls show nothing. **The app is quick. What it lacks is an answer, not speed.**

## Every movement, by place

"Turns round" means it can be reversed half-way without a jump.

### Opening the app

| Trigger | What moves | Time and curve | If interrupted | Less motion | Level | Built with | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Cold start (R, S) | The logo's line draws itself; the name rises 7 px under it | 1,500 thread; word 460 at 1,340, so 1.8 s in all | Cut off the moment the app is ready: the cover fades in 200 | Logo is simply there | A | CSS, in the first HTML (`logo.jsx`, `styles.css` 211–229) | **Keep.** It never costs anyone 1.8 s. The model for the thread |
| First visit, signed out (S) | Harbor scene fades in; the card rises 28 px; the logo carries on where the opening left it | 900 ease-out; 520 sheet curve | Plays once | Fade, 300 | C | three.js, GSAP, CSS (247–254) | **Keep** |
| Map ready (S) | The map fades in over its sketch | 200 ease-out | Turns round | Same | A | CSS (409, 1361) | Keep |

### Finding a walk

| Trigger | What moves | Time and curve | If interrupted | Less motion | Level | Built with | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pull the sheet (S) | Page scroll with three resting places | The browser's own | The finger always wins | Same | A | CSS scroll snap (459, 489) | **Keep.** Native and right |
| Open Filters (R) | The page glides up to the panel; the panel and the tab bar swap in one frame | The browser's smooth scroll | A finger wins | At once | A | `scrollSheetTo`, `page.jsx` 111 | The glide is right, the swap abrupt |
| Tap a filter chip (R) | Nothing. Colour and all counts change in one frame; the live map removes 162 lines and re-frames | – | – | – | A | `route-filters.jsx` | Mute: which number changed? |
| Focus, type, clear search (R) | A spinner while Google's names load | 800 linear, endless | – | Keeps turning | A | CSS (1419) | Keep the stillness |
| Near me; Pick a place (R, S) | Buttons press; then the list rises 6 px in three beats | 160; 220 at 0, 40 and 75 | Restarts | No movement | A | CSS (738–745) | Good; the only staged list worth its beats |
| Press a walk card (R) | Nothing on a phone. With a mouse it lifts 2 px and its photo zooms over 600 ms | 180; 600 | Turns round | Off | A | CSS (581, 2035–2047) | **Unanswered** |
| Card photo loads (S) | The photo replaces the sketch in one frame | – | – | – | A | `CardPhoto`, `route-list.jsx` 397 | Blinks |
| Open a walk (R, M) | The title travels from card to page; the rest fades. But the whole sheet flies in with it | 280 sheet curve; 160 at 160; the sheet 340 | Leaves from the old scroll place | Fades only | A | WAAPI, `page.jsx` 1512–1563 | **Broken from a scrolled list.** Below, 1 |
| Back to the list (R, M) | Nothing: list, scroll place and focus return at once | – | – | – | A | `backToList`, 1564 | Right idea. **All walks loses your place.** Below, 2. And the card you left isn't marked |
| Me, Feed or Settings, then the Map tab (R) | Nothing: the list is back at its top. After the Back button it is where you left it | – | – | – | A | `openMapScreen`, 1386 | On purpose: Map means the map. But somebody 36 walks down loses them |

### The map

| Trigger | What moves | Time and curve | If interrupted | Less motion | Level | Built with | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tap a stop (R) | The pin swaps to a larger one in one frame | – | – | – | A | `setIcon`, `google-boston-map.jsx` 964 | Abrupt |
| The place card opens (R) | Slides up over a dimmed map | 340 sheet curve | Turns round | Fade | A | CSS, `<dialog>` (1388–1402) | Good way in, wrong kind of layer: the map goes dead |
| The place card closes (M) | Nothing. Gone in the next frames, though the CSS asks for 200 ms. The page under it is back at the stop you tapped, but not after the Back button | 0 | – | – | A | `PlaceProfile` is unmounted first | **Broken.** Below, 3 |
| After closing (S) | A ring stays on the place you looked at while you're exploring the list. On a walk's page there is no ring: the pin you opened simply stays large | 280 | Turns round | Fade | A | CSS (2520–2525), `HtmlMarker` | **Keep.** A lovely idea |
| Tap a second place (R, M) | Nothing: the first tap only closes the card | – | – | – | A | modal `<dialog>` | **Costs a tap.** Below, 4 |
| Any change to the walks shown (R) | Every line, pin and label is removed and made again, then the camera re-frames | Google's own | – | – | A, B | one effect, `google-boston-map.jsx` 782–854 | **Broken.** Below, 5 |
| Follow me (S) | The camera eases to where you are and which way you face | Exponential, tau 280, 30 a second at most | A pinch takes over | Steps | B | `use-navigation-camera.js` | **Keep** |

### A walk's page

| Trigger | What moves | Time and curve | If interrupted | Less motion | Level | Built with | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hero photo ready (R, S) | Fades up from scale 1.04 | 280 ease-out | Plays once | Fade | A | CSS (585) | Good |
| Heart (R) | Pops .7 → 1.15 → 1 while a ring bursts to 1.6 | 320; 450 built-in ease-out | Restarts | Off, with the colour change | A | keyframes (1546–1550) | Too much, and the map jumps under it |
| Press the heart (R) | Nothing | – | – | – | A | – | **Unanswered** |
| Travel choice (S) | Nothing: the chosen half swaps | – | – | – | B | `plan-detail.jsx` | Abrupt |
| Open a leg's Options, further down the page (R, M) | The whole page is thrown up or down, then slides back | 340 up, 200 down, sheet curve | Not tried | A blink instead | B | the walking sheet's observer, which also runs here, `page.jsx` 1230–1252 | **Broken.** Below, 8 |

### Changing a walk

| Trigger | What moves | Time and curve | If interrupted | Less motion | Level | Built with | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Add to walk on a place, then Cancel (M) | The editor opens over almost the whole map. Cancel drops the list to its bar | The browser's smooth scroll | A finger wins | At once | B | `startEditing`, `cancelEditing`, `page.jsx` 1752, 1832 | **Broken.** Below, 9 |
| Open Add a stop (R) | The page glides to the panel; it asks for that twice | The browser's smooth scroll | A finger wins | At once | B | `scrollIntoView`, `plan-editor.jsx` | Fine |
| Drag a stop (R, S) | The row lifts to 1.02 with a shadow; neighbours make room; walking times fade | 160; 200 | Turns round | Finger still leads | B | CSS (2506–2514), `plan-editor.jsx` | **Good** |
| A stop joins (R) | The row drops in 10 px, glows; others slide | 280; 900 in-out; 200 | Starts from where rows are | Fade | B | WAAPI, `flip-list.jsx` | **Good** |
| A stop leaves (R) | The row is gone; others close up | 200 | Same | At once | B | same | Fine; the row itself has no exit |
| Any of these, on the map (R) | Everything remade, `fitBounds` twice | – | – | – | B | the draft's id changes with every edit, `draftWalk`, `page.jsx` 402 | **Broken.** Below, 5 |
| Save a new walk (S) | Its line draws | 1,100: smoothstep on Google's map, thread curve on the app's | Drawn once | At once | B | `google-boston-map.jsx` 808–820; CSS 1783 | Good, but two maps, two curves |

### Walking

| Trigger | What moves | Time and curve | If interrupted | Less motion | Level | Built with | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Arrive, next stop (R) | The sheet moves to its new height | 340 up, 200 down, sheet curve | Animates from the last layout, not from what you see | At once | B | `ResizeObserver` + WAAPI, `page.jsx` 1230–1252 | Good until touched. For a moment on the way down there is bare ground under the card |
| Start walk (R, M) | The card jumps up most of the screen, then falls to its strip | 0, then 200 | Same | At once | B | the same, and `sheetPeek` set one render late, 1180 | **Broken.** Below, 7 |
| Grab the sheet while it moves (M) | Nothing: it ignores the finger until its move ends | – | **That is the fault** | – | B | `dragWalkSheet`, 1186–1229 | **Broken.** Below, 6 |
| Directions appear (R) | Banner drops 8 px | 240 | Plays once | Fade | B | CSS (1677) | Good |
| A turn is near (S) | The dial swells 6%, or the arrow flashes blue; a tilt when you're off course | 240, 200 × 2, 450, 100 × 3 | Restarts | Colour flash and a blink | B | WAAPI, `nav-banner.jsx` 18–36 | Good: earns its place |
| Arrive (R) | Photo fades up; a note "Arrived at … Undo" for 5 s | 280 at 60; 200 at 200, out 150 | Waits while held | Fades | B | CSS (1686, 1714–1728) | **Good.** The note is a model |
| Walked part turns green (S) | One frame | – | – | – | B | `google-boston-map.jsx` 856–870 | Missed chance |

### Finishing and remembering

| Trigger | What moves | Time and curve | If interrupted | Less motion | Level | Built with | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Finish a walk (R) | The page rises; heading, favourite, buttons rise in turn; the walk draws; stops light one by one; photos develop | 340; 500 at 140 and 200; 360 at 260 and 300; 1,100 at 220; 280 each; 900 at 360 with a 14 px blur | Buttons work throughout | Fades | B | CSS (1774–1826, 2290) | Beautiful, in three layers; the stops lag the line |
| Pick a favourite there (R) | The photo you already saw fades in again | 280 | – | Fade | B | same rule | Slip |
| Replay (S, R) | Opens from its sketch; every frame is a function of time | 340 view transition, then the story | Pause, scrub, skip | Still frames | C | `lib/replay.mjs` | **Keep.** The best thing here |
| Open Me (R) | Every neighborhood picture is set down; the last walk draws | 280 each, 40 apart; 900 at 200 | Restarts | Off | A | CSS (2793–2797) | **Repeats on every visit** |
| Open a neighborhood (R) | Its picture grows into the page | 340; 200; 280 at 90 | Closing waits | Fade | B | `page-sheet.jsx` 15–45 | Good way in |
| Close it (R) | The page fades and drops 16 px | 150 | – | Fade | B | same | Forgets the picture |

### Other people

| Trigger | What moves | Time and curve | If interrupted | Less motion | Level | Built with | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Open Feed; Friends / Community (R) | Cards rise 8 px, 50 ms apart | 280 | Restarts | Fade | A | CSS (2093); `<ol key={look}>` remounts | Fine once; **repeats on every switch** |
| Open a shared walk (R) | Its picture grows into the page | 340; 280 at 90 | – | Fade | A | `page-sheet.jsx` | **Good**; the name doesn't come along |
| Close it (R) | The page fades | 150 | – | Fade | A | same | Forgets the picture |
| I'd walk this; Save on a shared walk (R) | The icon drops 5 px; the count fades | 200; 160 | – | Fade | A | CSS (2971–2973) | Generic |
| Send a comment or message (R) | Nothing: it appears | – | – | – | B | `walk-talk.jsx`, `shared-walk.jsx` | Abrupt; the words are right |
| Add a friend's idea (R) | Both buttons grey out; a new stop appears in the strip above | 280, then a smooth scroll | – | At once | B | CSS (3042) | **Disconnected** |
| Share, Add to a list (S) | The sheet rises; it has no way out | 320 keyframes; out 0 | Can't be turned round | At once | B | CSS (2139) | Half finished |
| Accept a friend (S) | The row changes in one frame | – | – | – | C | `friends.jsx` 92 | Abrupt |
| Photos (S) | A photo opens from its thumbnail and goes home; between photos nothing moves | 280, 200 | A second close is ignored | Fades | B | `photo-viewer.jsx` | Good ends, missing middle |

### Everywhere

| Trigger | What moves | Time and curve | If interrupted | Less motion | Level | Built with | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Press a button (R) | Scale .97 | 160 ease-out | Turns round | Off | A | CSS | Good, where it exists. It does show in Safari on an iPhone, which by default ignores `:active` |
| Press a card, chip, link, heart, pin (R) | **Nothing**, and the browser's own grey flash is off (184) | – | – | – | A | – | **Unanswered**, 28 kinds |
| Change tab (R) | The button's press | 160 | – | – | A | 872–883: "No motion: it's tapped all day" | Right about the page, late with the colour |
| The tab bar gives way (S) | `display: none` in one frame | – | – | – | A | 889, 1302 | Abrupt |

## Nine things that are broken

These are faults, not matters of taste. They come first in the plan whatever a scoring table says. Mends were tried on the running app, and work, for all but the fourth and half of the fifth: the map's camera holds still, its lines are still remade ([Chromium](evidence/try-fixes.txt), [Safari](evidence/safari-fixes.txt), [Safari by hand](evidence/safari-by-hand.txt)). No app file was changed.

1. **Opening a walk from a scrolled list** ([strip](evidence/try-open-today.jpg)). The page is replaced while it is still scrolled, so the walk's sheet starts thousands of pixels above the screen and flies in from there, taking the name with it. For 47 of the 54 walks the name is off the screen at first or on the way ([all 54](evidence/opening-walks.txt)). The first four in the list throw it up to 337 px above the screen and settle after about 500 ms, not the 280 it asks for; the next few bring it in from below; from about the 15th on it starts above the screen, 2,475 px from the 36th. In 12 of the 13 we filmed there is nothing to read for 50 to 170 ms: you see an empty map, or a white page with the name drifting off it. Almost every opening on a phone starts from a scrolled list. Safari does the same: 320 px above for the 5th, 3,421 for the 36th. On a wide screen the name leaves the top of its panel and glides back down.
2. **All walks loses your place in the list** (records: [Chromium](evidence/try-fixes.txt), [Safari](evidence/safari-fixes.txt), [Safari by hand](evidence/safari-by-hand.txt)). Open the 36th walk of 54 and tap All walks: the page, which was 4,654 px down, is now at 857, and you're looking at the first walks. In Chromium it happened every time we tapped, clicked or pressed Enter, and never with the browser's Back. In Safari on an iPhone, Back and the swipe from the edge mostly do it too. The app does put the list back where it was. But it adds the walk to the browser's history only after the walk's page is showing, so the browser remembers the place of that shorter page, and scrolls there last. On a wide screen the list has its own scroll and keeps its place. Two things hid this: the app's test goes back with the browser's Back, and we first clicked by script, after which Chromium doesn't do it.
3. **The place card's way out never plays** ([strip](evidence/today-place-card-close.jpg), [timings](evidence/place-card-exit.txt)). React takes the card away before its 200 ms exit can start: it is gone 58 ms after Back and 72 ms after the X. On an iPhone it couldn't play even if React waited: Safari closes a `<dialog>` at once, whatever its stylesheet says ([check, 9](evidence/safari.txt)). It is the only panel in the app that relies on that; photos and pages play their way out first and close after.
4. **A second place takes two taps** ([evidence](evidence/second-place.txt)). The card is a modal dialog, so the map under it can't be touched.
5. **The live map is torn down by small changes** ([counts](evidence/audit-live-map.json), against a local stand-in for Google's map). Saving a walk removes and remakes 3 lines and 4 pins and zooms the camera out a step. Each edit in the planner remakes everything and re-frames twice. And if you had moved the map before you opened a walk, going back shows your view for a moment and then throws it away for the whole city. It costs no money (Google bills a map load, not a camera move), but it moves the city under people's fingers.
6. **The walking sheet can't be caught** ([trace](evidence/sheet-grab.txt)). With the finger pulling up 96 px, the sheet went on falling for five more steps, then hopped 14 px and followed. Safari [does the same](evidence/safari-by-hand.txt). And a long slow drag that ends in a flick springs back, because its speed is averaged over the whole drag.
7. **Start walk makes the card jump, then fall** ([strip](evidence/try-start-today.jpg)). Its top goes from 476 px to 179 in one frame, then falls to 606. The walk begins in one render and the card folds to its strip in the next, so for a frame the whole page's sheet is pinned to the bottom of the screen. The live map has no height at all in that frame and zooms from 14 out to 3 and back. Safari shows the same jump, 688 to 210. We first reported "seven re-framings" here; that was our own test tool scrolling the page before it tapped, and it's corrected.
8. **Tapping a leg's Options throws the page** ([record](evidence/try-fixes.txt)). On a walk's page, scrolled down to its list of stops, the button you tapped jumps away and slides back over 200 to 340 ms: by up to 264 px if you came from the list ([11 of the 13 walks we tried](evidence/opening-walks.txt)), by 402 if you came by a link, and by 767 one way and 603 the other in Safari. The code that carries the pinned card to a new height while you walk also runs on this page, and replays the distance to wherever the page was scrolled the last time its height changed. Whatever else changes on that page while it's scrolled can set it off. After Modify, a change and Cancel, the card of a walk opened from the list flies out of the top of the screen (−492 px) and falls back.
9. **Eight more ways leave you in the wrong place** ([record](evidence/try-fixes.txt), [the editor in pictures](evidence/try-editor.jpg)). A friend's link opens with the page 602 px down: the walk's name is 52 px above the top of the screen, and that's the first thing an invited friend sees. A suggested walk (Near me), a reload in the middle of a walk and coming back from a walk's directions leave its page over the whole map, 412 px too high. Add to walk, in a place's card opened from the list or its map, opens the editor with its top at 68 px and not at 334: the map, with the stop you just added, is behind it. Cancel then leaves the list folded down to its bar, and so does deleting a walk of your own from far down its page. In Safari, [by hand](evidence/safari-by-hand.txt), the editor covers the map the same way, and Cancel pulls the list back up over it. All seven work out the page's place from the page that is still showing, or don't put it anywhere. And on a wide screen, choosing a stop throws the panel to its top, so when you close the card the stop is gone.

**And a small one.** Tap Map when you're deep in the list, or after Me, the Feed or Settings from there. In Chromium the page glides up for three quarters of a second, jumps the last 403 px and stops 33 px too low ([73 times of 76](evidence/map-tab.txt)). Safari lands right. It isn't in phase 0; the [specification](specifications.md#m1-opening-a-walk-and-coming-back) has a cure we tried.

**And a fault you don't see.** After 13 of the 25 actions we tried with the keyboard, nothing has the focus any more ([record](evidence/focus.txt)): opening a walk, Modify, moving or removing a stop, I'm here, finishing. The next Tab goes on from somewhere near, but a screen reader probably isn't told what has changed, or where it is. We didn't try one.

## Where features disagree with each other

| What | Here | There |
| --- | --- | --- |
| Going back from a walk you opened in Me | Back and All walks lead to the map's list, and Me is gone | If you delete the walk you do land in Me: the app knows where you came from (`returnTo`, `page.jsx` 247) |
| Closing | The photo viewer sends the photo home | Shared walks and neighborhoods forget where they came from; the place card, share and list sheets blink out |
| Drawing a walk | Thread curve on the app's own map, the logo and the finish | Smoothstep on Google's map; in-out on Your Boston |
| A list that changes | `FlipList` slides rows from where they were | Friend requests, saved lists and the talk's strip jump |
| Arriving in a list | "Never stagger lists seen many times a day" (DESIGN.md) | The Feed does it on every switch, Your Boston on every visit |
| Times | Tokens | 180, 220, 240, 320, 360, 450, 460, 500, 520 and 1,100 ms written by hand |
| Curves | The app's four | Built-in `ease-out` on the heart's ring, built-in `ease` on two dialogs |
| Pressing | .97 on buttons, .98 on the hero, .985 on shared pictures | Nothing on 28 kinds of control |

## How long people wait

Tap to the next painted frame, production build, processor slowed four times, median of three ([data](evidence/latency-4x.json)). This is a Mac's Chromium pretending to be slow, not a phone.

| | ms | | ms |
| --- | ---: | --- | ---: |
| Open Filters | 32 | Close the place card | 40 |
| Choose a chip | 32 | Back to the list | 64 |
| Take it off | 56 | Tab: Me | 88 |
| Show the walks | 32 | Tab: Settings | 48 |
| Open a walk | 56 | Tab: Map | 48 |
| Heart | 32 | Tap a stop | 40 |

## What we could not see

- A real phone. Safari ran in Apple's simulator: right for behaviour, not for smoothness, heat or battery.
- Google's own camera movement. We counted what the app asks for against a local stand-in; how Google draws it is from Google's documentation.
- An Android phone, in any form. Chromium on a Mac stood in for it.
- The press test covered the walk pages, planner, Me and Settings, not the Feed or the conversation.
