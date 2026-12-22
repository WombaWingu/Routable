# How things move

What may move, for how long and why is in `DESIGN.md` › Motion. This is how the code does it, and what breaks when it's done differently. The research behind it, with every movement specified: [docs/research/2026-12-21-motion](../research/2026-12-21-motion/README.md).

| Where | What it does |
|---|---|
| `:root` in `app/styles.css`, `DUR` and `EASE` in `app/motion.js` | Lengths and curves, once for each. `lib/design-rules.test.mjs` fails if the two differ |
| "The press" in `app/styles.css` | How every control answers a finger: `--give` is how much it shrinks, `--press-dim` how it darkens, `--press` the tint behind rows and words. It weighs nothing (`:where`), so any `transition` of a control's own wins over it and must start with `var(--press-ease)` |
| `reducedMotion()` | The phone's setting or the app's own (`data-motion`). The app's setting also switches the stylesheet's reduced-motion rules on (`lib/motion-choice.mjs`), so CSS needs nothing extra |
| `move(el, to, { from, at, ms, ease, fade })` | Takes something to its styles from what is on screen now. The next call takes over half-way. With Less motion what would travel is simply there |
| `ghost(el)` | Leaves a fading picture where something stood, as it looked, so React can take the real one away at once. The parent must be positioned |
| `slide(els, change)` | Runs `change`, then lets each of `els` travel from where it stood to where it stands now: what's below a panel makes room or closes up. With `flushSync`, `change` can be a state |
| `Count` in `app/count.jsx` | A line with numbers in it: only those that changed cross. `--at` says what the old and the new one share, the start of the slot or its middle |
| `release(y, v, up, low)` | Where a sheet goes when a finger lets it go, and a curve that sets off at the finger's speed |
| `drawn(time)`, `reaches(share)` | The thread's curve for a line drawn frame by frame, and when it gets to a stop |
| `FlipList` | Rows that slide to their new places. With `as="div"` it holds several lists, and a row can travel from one to another (friend requests) |
| `restsAt(el)` | Where something will rest, asked while it's still moving |
| `leave(el, then)` | Plays a thing's way out (its `.is-leaving` styles), then does the rest |
| `heedSwipe(event)`, `swiped()` | On an iPhone a swipe back slides the page itself, and the event says so (`hasUAVisualTransition`: true for a swipe, false for the Back button, seen in Safari 27.3 in the simulator). `onPop` notes it, and for a third of a second whatever would move is simply there: ask `swiped()` before anything that plays on the way back or forward. The one blank frame at the end of the slide is Safari's; an empty page has it too |
| `placeSheet(at)` in `app/page.jsx` | Another page is about to show in the sheet. Before the first frame of it, the page is put in its place and the sheet sets off from the edge you could see |
| `scrollSheetTo(y, instant)` | Every scroll the app makes. It rests the page's snap points while it moves |
| `useSheet(onClose, first)`, `Sheet` in `app/sheet-head.jsx` | A small sheet over the page (Share, Invite, a list, a day, a time). Every way out calls `sheet.close`: it plays the way down, hands the focus back and lets the page scroll at once, and `onClose` takes it away at the end. `first` is what gets the focus |
| `PageSheet` with `from={{ picture, name }}` in `app/page-sheet.jsx` | A page that opens out of what you touched. `carried()` measures both ends and says what travels: the picture, the little route in its corner, the name if it's set in the same lines at both ends. An empty list means nothing could be followed, and the page fades. `towards()` in `app/photo-viewer.jsx` does the sum: the same part of the picture at the same size, cut to the card's corners. `from` holds elements, not rectangles: the way home is measured when you leave |
| `pressed()` in `app/layers.js` | What a thing that opens gives the focus back to. `document.activeElement` isn't it on an iPhone: Safari gives a tapped button no focus. The same file notes on `<html>` whether the app is worked by hand (`data-tapped`), and `app/styles.css` leaves the ring out then |
| `useNeverShorter()` in `app/never-shorter.js` | For a list you search in: while it's open it keeps the height it had. At the end of a page a shorter one moves everything you see |
| `useLayer(close, open)`, `openLayers()` in `app/layers.js` | What Back closes. A layer on its way out isn't one any more, and the history is counted after a render, not in it: what closed may have opened something in its place |
| `closers(close, leaving)` in `app/layers.js` | The keys of a `<dialog>` that is a layer. Android sends its Back to an open dialog as a "cancel" that can be refused only once: the first closes it, and one that comes while it's still leaving is for the page under it. A second Escape does nothing |
| `app/google-boston-map.jsx`, `app/boston-map.jsx` | The live map, and the one development and most tests draw. A rule about the camera goes into both |

## Rules that each broke at least once

1. The state changes first. Movement explains it afterwards, and nothing waits for it.
2. Read where a thing is before cancelling its animation, and start the next from there. Ask for an animation's `.finished` before cancelling it, or it never settles.
3. A finger and an animation never write the same `transform`.
4. A `<dialog>` plays its way out first and is closed after. Safari shows nothing once `close()` was called.
5. What travels is no resting place: `scroll-snap-align: none` while it moves, or Safari takes the page along.
6. Whatever watches for a new height must ask where the sheet *was*, not where it was when it last looked.
7. **The map holds still** unless a different walk is shown. The list it shows is a new array every time a heart changes, so compare the walks and their paths. The view you left is the one on which the map last came to rest with the list on it. When the list shows other walks (filters, a search, friends' walks arriving), the map stays as long as one of them can be seen above the resting sheet (`anyInView` in `app/map-math.js`), and it waits while the filters are open: `FILTERS_DONE` says when they aren't.
8. Never make a second map: Google bills a map, not a camera move.
9. `scale` for a press, never `transform`: many controls are already moved by one. Something centred with `transform: translate(-50%)` drifts when it's pressed; centre it with `translate`.
10. An attribute may show what a finger touched before React knows (`data-touched` on a tab): the page isn't rendered twice for it. Whoever sets it takes it away again, on every way out.
11. After opening something the focus goes to its name, with `preventScroll`: a walk's, or the list's heading when there is no card to go back to. In the editor it goes to the sheet, which is called "Edit walk" then. Not after a link or a reload: nobody has touched the page yet. Where the page changes in the same render, hand it over in a layout effect: a frame later is sometimes too early (the new page isn't there) and sometimes too late (a question that closes has given the focus to a button far down the page, and the browser scrolls to it).
12. A finger is timed by its own events (`event.timeStamp`), never by when the code hears of them: a busy page hears late, or of all of it at once. A touch the phone takes away (`pointercancel`) has no speed.
13. Paper stays solid; fade what's written on it. A bar that is half there shows what's behind it. What travels goes on top: the walk's name passes over the bar, and the bar's buttons come once it has passed.
14. A question inside a dialog (`ConfirmStep`) takes Escape for itself with `preventDefault`. Stopping the event isn't enough: the browser closes the dialog anyway.
15. A page under a dialog hears its keys too: React listens on `document`, so `stopPropagation` in a component stops nothing else that listens there. `usePageDialog` leaves Escape alone when it comes from a dialog.
16. An animation counts from the frame before it was asked for. After heavy work (a whole page was just built) its first part is over before anyone sees it: set `startTime` in the next frame, as `PageSheet` does.
17. `getAnimations({ subtree: true })` also returns the stylesheet's own transitions. Cancel yours, and leave those with a `transitionProperty` alone.
18. An animation that keeps hold of its last frame (`fill: both` or `forwards`) keeps its element on a layer of its own, and the next card then covers this one's open menu. What comes in uses `backwards`.

## How it's tested

`e2e/frames.mjs` reads what's on the screen in every painted frame, at its very end: after layout and the app's own observers, just before it's painted. It taps where things stand. A click made by script hid two faults, and a test that only looks at the end sees none of them. Lengths aren't measured, because a busy machine stretches them; the tokens are.

The suite pins only the date (`pinDate` in `e2e/test.mjs`). Playwright's own clock also replaces the browser's frames, timers and event times, and then "before the next paint" isn't: 1 frame in 60 instead of 60.

`e2e/live-map.spec.mjs` runs the live map against `e2e/fake-google-map.js`, which draws lines and markers and writes down what it's asked to do. It proves what we ask of Google, not how Google's own camera looks. Nothing reaches Google.

Playwright's browser isn't Safari. `likeSafari(page)` makes a tap leave the focus where an iPhone leaves it (seen in iOS 27.3 in the simulator). With requests intercepted the browser's caches are off, so a second copy of a photo is asked for again in a test and not in the app.

Tests: `e2e/motion`, `motion-helper`, `answer`, `answer.social`, `carry.social`, `sheets`, `live-map`, `me` (nothing moves; a neighborhood and its picture; the focus on an iPhone), `craft`, `off-route`; `lib/design-rules`, `motion-choice`. `node docs/research/2026-12-21-motion/tools/press-sweep.mjs http://localhost:<port> out.json [less] [dark]` presses every control on nine screens and should print four zeros, with "53 kinds of control" or more above them: none at all means the pages didn't load.
