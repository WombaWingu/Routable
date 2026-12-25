# How things move

What may move, for how long and why is in `DESIGN.md` › Motion. This is how the code does it, and what breaks when it's done differently. The research behind it, with every movement specified: [docs/research/2026-12-21-motion](../research/2026-12-21-motion/README.md).

| Where | What it does |
|---|---|
| `:root` in `app/styles.css`, `DUR` and `EASE` in `app/motion.js` | Lengths and curves, once for each. `lib/design-rules.test.mjs` fails if the two differ |
| "The press" in `app/styles.css` | How every control answers a finger: `--give` is how much it shrinks, `--press-dim` how it darkens, `--press` the tint behind rows and words. It weighs nothing (`:where`), so any `transition` of a control's own wins over it and must start with `var(--press-ease)` |
| `reducedMotion()` | The phone's setting or the app's own (`data-motion`). The app's setting also switches the stylesheet's reduced-motion rules on (`lib/motion-choice.mjs`), so CSS needs nothing extra |
| `move(el, to, { from, at, ms, ease, fade })` | Takes something to its styles from what is on screen now. The next call takes over half-way. With Less motion what would travel is simply there |
| `ghost(el)` | Leaves a fading picture where something stood, as it looked, so React can take the real one away at once. The parent must be positioned |
| `slide(els, change, { at })` | Runs `change`, then lets each of `els` that's still there travel from where it stood to where it stands now: what's below a panel makes room or closes up. With `flushSync`, `change` can be a state. `at` lets what goes fade first |
| `Count` in `app/count.jsx` | A line with numbers in it: only those that changed cross. `--at` says what the old and the new one share, the start of the slot or its middle |
| `release(y, v, up, low)` | Where a sheet goes when a finger lets it go (`to`), how long that takes (`ms`), and the share of the way it has gone at each moment (`at`): it sets off at the finger's speed |
| `drawn(time)`, `reaches(share)` | The thread's curve for a line drawn frame by frame, and when it gets to a stop ("The walk's line", below) |
| `drawer(time)` | The same for something that goes somewhere and that only a script can move: our own map under a card |
| `FlipList` | Rows that slide to their new places when `order` changes, with everything that stands round the list. A row that goes fades where it stood, one that joins rises and glows once, and `lead` (the one you moved) passes over the others. With `as="div"` it holds several lists, and a row can travel from one to another (friend requests) |
| `restsAt(el)`, `shifted(el)` | Where something will rest, asked while it's still moving; how far down it is moved at this moment |
| `leave(el, then)`, `stay(el)` | `leave` plays a thing's way out (its `.is-leaving` styles), then does the rest. `stay` calls it back: it turns round where it is. `leave` waits for the element's own animations, not for its children's. It shows each of its transitions by a script's copy: Safari can end the transition itself half-way (rule 22) |
| `heedSwipe(event)`, `swiped()` | On an iPhone a swipe back slides the page itself, and the event says so (`hasUAVisualTransition`: true for a swipe, false for the Back button, seen in Safari 27.3 in the simulator). `onPop` notes it, and for a third of a second whatever would move is simply there: ask `swiped()` before anything that plays on the way back or forward. The blank frames at the end of the slide (one to four) are Safari's: it takes its own picture away on one message and brings the page back on the next (WebKit, `endSwipeGesture`); an empty page has them too |
| `placeSheet(at)` in `app/page.jsx` | Another page is about to show in the sheet. Before the first frame of it, the page is put in its place and the sheet sets off from the edge you could see |
| `scrollSheetTo(y, instant)` | Every scroll the app makes. `y` may be a function, for a place that can move meanwhile; once another scroll has begun it isn't asked any more, because what it measures may be gone. It rests the page's snap points while it moves, and leaves the page to a finger that comes down on the sheet (rule 35) |
| `useSheet(onClose, first)`, `Sheet` in `app/sheet-head.jsx` | A small sheet over the page (Share, Invite, a list, a day, a time). Every way out calls `sheet.close`: it plays the way down, hands the focus back and lets the page scroll at once, and `onClose` takes it away at the end. `first` is what gets the focus. It stands at the end of the page, wherever it's opened from: from inside the list the tabs lay over its buttons, and a tap on "Add event" opened Me |
| `PageSheet` with `from={{ picture, name }}` in `app/page-sheet.jsx` | A page that opens out of what you touched. `carried()` measures both ends and says what travels: the picture, the little route in its corner, the name if it's set in the same lines at both ends. An empty list means nothing could be followed, and the page fades. `towards()` in `app/photo-viewer.jsx` does the sum: the same part of the picture at the same size, cut to the card's corners. `from` holds elements, not rectangles: the way home is measured when you leave |
| `pressed()` in `app/layers.js` | What a thing that opens gives the focus back to. `document.activeElement` isn't it on an iPhone: Safari gives a tapped button no focus. The same file notes on `<html>` whether the app is worked by hand (`data-tapped`), and `app/styles.css` leaves the ring out then |
| `useQuestion(root, first, home, calm)` in `app/confirm-step.jsx` | A question in the page: "are you sure" (`ConfirmStep`), or why you're reporting something. It has the focus while it's there. Called off, the focus goes back to the button that asked, or to that button's menu if the menu has closed; with that gone too, to the first button left where the question sat |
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
14. A question in a page or a dialog (`useQuestion`) takes Escape for itself with `preventDefault`. Stopping the event isn't enough: the browser closes the dialog anyway, and the page under it hears the key too (15).
15. A page under a dialog hears its keys too: React listens on `document`, so `stopPropagation` in a component stops nothing else that listens there. `usePageDialog` leaves Escape alone when it comes from a dialog, when a question on the page has taken it (`defaultPrevented`), and while anything stands over the page (`openLayers()`): a sheet isn't a `<dialog>`, and one Escape closed Share and Me under it.
16. An animation counts from the frame before it was asked for. After heavy work (a whole page was just built) its first part is over before anyone sees it: set `startTime` in the next frame, as `PageSheet` does. What a script draws frame by frame starts its clock with its first frame too (`run` in `app/use-thread.js`): the thread's started with the tap, so with the processor slowed four times half of the way was gone before anyone saw it move.
17. `getAnimations({ subtree: true })` also returns the stylesheet's own transitions. Cancel yours, and leave those with a `transitionProperty` alone.
18. An animation that keeps hold of its last frame (`fill: both` or `forwards`) keeps its element on a layer of its own, and the next card then covers this one's open menu. What comes in uses `backwards`.
19. What a script moves by `transform` in every frame can't have the press's transition as well: it includes `transform`, and the thing trails 160 ms behind. Google's name did, behind the sheet.
20. **A frame that hides what's outside it can still be scrolled by a script.** `scrollIntoView`, and a focus given to something out of sight, move every `overflow: hidden` frame around it, and no finger scrolls it back. "4 comments" in the Feed opened a friend's walk with its Back button 317 px above the screen that way. So the map's frames, Google's too, and the pages over the page are `overflow: clip`. The part of such a page that does scroll is `position: relative`: a label only a screen reader hears is placed absolutely, hangs out of an unplaced one and gives the frame something to scroll.
21. **Safari's address bar folds as you scroll a page up, and opens at once when a script takes the page to its top.** The window grows and shrinks by 40 px, and whatever hangs from its bottom edge moves with it. So on a phone what has to stand still over the map (the map itself, the place's card, the sheet at rest) is measured from the top, in `svh`, which stays the same.
22. **When its window changes its height, Safari ends every transition that is running**, a fade as well; what moved jumps to its end. Keyframes and a script's animations go on. What may be under way while the page goes to its top is moved by script (`move`, `leave`).
23. Asking for a computed style, an offset or `getAnimations()` right after changing something makes the browser work out the whole page's styles again. In a loop that's once per item: a chip changed 25 numbers and took 24 passes. Ask only for what is moving (`Count` keeps the running animation and looks at its `playState`), or ask for everything first and change it after.
24. A rule whose last part is one `:is()` or `:where()` of several is tried on every element, each time. Write the list out (`lib/design-rules.test.mjs`).
25. **Safari moves a `clip-path` a frame or two after the transforms that run beside it.** What has to pass behind something passes behind a ground of its own colour, not under a moving clip.
26. **A stretch of a walk is framed once,** for the turns as tall as they'll be (`TURNS_FOOT`): with your location off, because with it on the map goes where you go. They say so then, and are a line taller; framed for less, one stretch in seven was framed twice. When its directions come, the turns grow or a message shows, the map moves only if one of them now covers part of the stretch (`allClear` in `app/map-math.js`). It used to jump three or four times on every leg. Beside the list too: Google's map left 100 px at the top there, and the turns reach 203 (`widePadding`).
27. **A frame can fall between two pieces of React's work.** On a busy phone it comes after a page was taken off and before its clean-up ran, or between an effect that sets state and the drawing that follows. So a timer or an observer first looks whether its element is still there, and whoever hands the focus on asks where it is in the layout effect of that same drawing, never in an earlier effect. Slowing the processor six times brings such faults out (`Emulation.setCPUThrottlingRate`).
28. **What is only a picture any more is never a place for the focus.** What folds away stays on the page for a moment, `inert`, with buttons in it. Whoever looks for "the first button" leaves those out (`ConfirmStep`).
29. **An element that's used again has no entrance.** `@starting-style` plays only for one that's new, and React keeps the same `<p>` while its words change. A line that has to come in gets a `key` of its own; one whose change a screen reader should hear keeps it.
30. **React puts some rows into the page anew when their order changes,** and a transition in the stylesheet doesn't run for those. What fades in a row that has moved is faded by script.
31. **Whoever answers late asks first whether it's still wanted:** Google about a place, the phone about where you are. By then you may have picked something else (`chosenNow` in `app/page.jsx`). Compare the place's id, not the object: a place Google has found is a new object, and "Near me" once gave way to that without a word.
32. **A ref that copies a state is as old as the last drawing.** Two answers can come in one go. Both then read the walk as it was, and the second took out the stop the first had put in. Write the ref together with the state (`putDraft` in `app/page.jsx`).
33. **A button that waits keeps its size, its place and the focus.** It's `aria-disabled`: a disabled one loses the focus. Its two words share one cell (`.says`), so nothing beside it moves, and it doesn't give again under a finger until it's done.
34. **Measure where a thing will rest, not where it is,** when it may be on its way in or out (`restsAt` in `app/motion.js`). A stretch was framed while the turns were still coming down, for 8 px too few.
35. **A finger outranks a scroll of the app's own.** A glide goes on under it, and Safari then takes the page back to where the finger has it: tap the list's handle, swipe on at once, and the page twitched by 150 px. So `scrollSheetTo` stops as a finger comes down on the sheet. From its first pixel on the page is the finger's, and snaps again *before* it lifts, or Safari lets it rest anywhere; if it only touched, the glide goes on. A wheel or trackpad has the page too: the browser finishes the glide, and the app doesn't touch it any more. Two traps: Safari doesn't hear a `scrollTo` to where the page already is, so stopping means one pixel further. And a `scrollend` doesn't mean the page has arrived. It may be the end of an instant jump, told when the glide after it is on its way, or Chrome broke the glide off to show the first letter you typed. If the page stands two frames later and isn't there, it glides on.
36. **Safari has a picture of the page a swipe back leads to only if that page's history entry lets the browser restore the scroll,** or if both pages are scrolled alike (WebKit, `ViewGestureControllerIOS.mm`, `canUseSnapshot`). The app puts every page back itself, and phase 0 had said so (`scrollRestoration = "manual"`) for all of them: from a walk back to the list there was bare ground under the finger, and for another 0.4 s once the walk had slid away. So `pushEntry` leaves `auto` behind on the entry it covers, and `onPop` says `manual` before Safari gets to it. On iPhones and iPads only: Chrome's engine has read the setting by then, and put the list at 0 instead of 1,362 px. A swipe *forward* still goes over bare ground, because the entry on top stays `manual`; otherwise a reload could land in the wrong place. So does a swipe back after Safari's own Forward: the app wrote no entry over the list then, so the list still says `manual` (seen in the simulator, 24 December).
37. **A map that gets another height throws everything on it by half the change.** Google centres what it shows in the new box at once: 131 px as you set off. The app's own view came 150 ms later and glided it back. So the step that changes the height moves the camera along (`moveCamera` in a layout effect; a ResizeObserver hears of it one painted frame too late), and nothing stirs. **But Google sets off to a view from what it drew last:** a `fitBounds` asked for in the same step forgets the hold, and everything jumps after all. So that step's view waits until the hold is drawn, and of several the last one counts (`ask` in `app/google-boston-map.jsx`; there used to be two for every step). Where nobody sees the map go, because a page or the pulled-up sheet is only just leaving it, and with Less motion, it's there at once. Our own map does the same (`app/boston-map.jsx`). `shortcut:` a second tap while the map is still gliding (0.25 to 0.6 s) cuts to where it was going first; Google says where it's going, not where it is.
38. **Google's name and credits come after the map says it's drawn,** 11 ms later on this Mac. The app looked for them at that moment, found none, and took Google's markup for changed: every phone ran the fallback, a map cut off at the sheet's edge. `awaitCredits` waits for them, five seconds at most. **And Google's name is a link inside a line, which nothing moves,** neither `translate` nor `transform`: it lay under the sheet. One rule in `styles.css` makes it a block. The stand-in had both wrong, so no test saw it; it builds them like the real map now.
39. **A reload keeps the browser's history, and the app starts anew.** Phones throw a tab away and load it again when you come back, and the entries of what was open are still under the page. The app counted from nothing and put one more on top: a Back that did nothing, and no way Forward. So each entry the app writes says how deep it is and where the list was left (`entryState` in `app/page.jsx`), and the count starts from the entry the page was loaded on. What doesn't open again, a sheet or Me, is stepped over without a word, but only once the walk on the address and a walk in progress have had their chance (`settled`). And going back is final: a walk that was waiting for the list of walks doesn't open after all. Forward is known by the same number: an entry deeper than what's open is a sheet or an edit you've closed, and there's nothing to open again, so the app steps back without a word. It used to count as Back, and closed the walk. (On the development server Next asks for the page anew after a reload and wipes what the entry says; a build doesn't.)
40. **Where you left the list is a card, not a number of pixels.** `openWalk` keeps how far down the list the card you tapped is, from the list's own top (from the screen's, a keyboard shifts it). Back puts that card where it was on the screen, also when "Next up" has come above it, or the search you had is gone after a reload. The list is placed twice before anything is painted: as it's drawn, and in the next frame, because for the entry a swipe can lead to (rule 36) the browser puts its own scroll back after `popstate`, and that's 0. The second time is called off if another page opens before it.
41. **What's loaded later is one kind of thing for as long as it's there.** React starts a thing over when its kind changes. The replay was drawn directly if its code was here, else through `lazy()`, and that was asked anew at every change of the page: opened before its code came, the film began again at the page's next change, a minute later at the latest, and the focus had nowhere to go back to. Choose once, as it opens (`Replay` in `app/page.jsx`).
42. **A neighborhood's first time on Me plays once, so somebody has to remember that it hasn't.** A finish writes down which neighborhoods no walk had reached before it (`newOnMap` in `app/page.jsx`, `keepUnseen` in `lib/own-storage.mjs`), on this phone only: in the profile, another phone would play it too. Me reads that as it opens and forgets it at once, so leaving early or a reload never brings it back. Signed in, it does so only once the account has answered (`settled`): until then nobody knows whether you'd been there before. Then it asks the history itself (`freshOn`), and a walk deleted since plays nothing. The movement is CSS (`.is-new-way`, `.is-new-place`), and the marks go once it has played: left there, it would start again when Less motion is switched off.
43. **The map in Me measures itself before its first frame, and remembers.** How much of it the names take depends on the screen and on the size of the text, so `YourMap` asks first and draws then, both before anything is painted; the page is put in its place after that. Where each picture stood is kept on this phone (`spots`, from its place and in its own size) and costs something to leave: worked out anew each time, one ordinary walk sent pictures across town.
44. **What travels sets off from where you can see it, sideways too.** A walk's name comes to its page from its card. "Right now" scrolls sideways, and `shownTitle` only asked whether the card was in sight from top to bottom. A walk opened by its link, with its card past the right edge, brought its name in from out there; the page was 604 px wide for a quarter of a second, and a phone draws a page like that smaller, all of it. A name that isn't whole on the screen doesn't travel: the page is simply there.

## Places on the map

On a phone a place's card (`app/place-profile.jsx`) stands beside the map, up to 56% of the screen, and the map stays in use. Tap another place and the card stays; its words change. Wider than 600 px, and over a page such as a friend's walk, it's the dialog it was. Which of the two is decided when it opens (`openCard` in `app/page.jsx`) and kept.

| Where | What it does |
|---|---|
| `openCard(place, back)` | Opens a card, or puts another place in the one that's up. `back` is where the page was, and only a row or a search result gives one: from the map you stay at the map |
| `closer` | The card's own way out, for whoever has to close it: the bare map, a walk tapped on the map, a stop without a card |
| `cardBeside()` in `app/map-math.js` | The card while it stands beside the map, and nothing once it's leaving. Both maps and the lift ask it |
| `roomFor(place, view, others)` in `app/map-math.js` | How far the map has to go. As the card comes it makes room for the walk's pins, once and all together, if they still fit. After that it only moves for a place that's covered or out of sight. It sets off 50 ms after the card; with Less motion both are there at once |
| `anchors`, `placeFocus` in `app/page.jsx` | The places you plan around, on the list. They are the walk's own numbered pins, on both maps, joined by its line, and stay the same pins once they're a walk. As you choose one the map goes there, once, unless you can see it already (zoom 15 or closer), and it wears the ring. Taking it out, closing a card, coming back to the list or a window of another size moves nothing |
| `sheetEdge()` in `app/map-math.js` | Where the sheet's upper edge will stand over the map, also while it's pulled up over it. A walk is framed for that, never for the strip that happens to be left |
| `covered(width)` in `app/map-math.js` | What always lies over the map: the sheet's strip on a phone; on a wide screen the list at the left and the tabs at the foot. A walk used to be framed with one of its stops half under the tabs |
| `keep(drawn, wanted, make)` in `app/google-boston-map.jsx` | Markers by a key. The same place keeps its marker, so its ring, its press and the focus live through a new list |
| `drawCurtain(opens, y)`, `dropCurtain()` in `app/page.jsx` | From a row to the map: the sheet's edge goes down like a curtain, behind the card and on to the window's foot, and the list on it stays where it is. The page isn't scrolled. The curtain stays open while the card is up, and closing the card draws it up again; from another place on the map you stay at the map, and it's dropped. Whatever else needs the sheet drops it first |
| `spots`, `onSpot`, `onView` on both maps | The places you could add while you put a walk together (`app/use-places-layer.js`). The map says where it is once it has come to rest, the page says which places have a pin there (`lib/places-layer.mjs`), and both maps draw them. With them on it the map is yours, as when you pick a place: opening the editor, or a sheet that makes the map shorter, frames nothing as long as the walk is in sight (`framesDraft`, `reframe`) |
| `lift(glide)` in `app/page.jsx` | What stands along the map's foot (our buttons, Google's name and credits, a message) is never covered: it rides with the sheet, and with the card |

What each of these got wrong once:

- **`show()` gives nothing that `showModal()` does.** No Escape, no Back on Android, nothing behind it out of reach. So the card listens for Escape on the document, it's a layer like any other (`useLayer`), and what it covers is `inert`: the sheet and the tab bar, never the map.
- **The list's own rule must end with the list's view.** On a phone the map never shows the list from further off than zoom 13, and a map that hasn't drawn yet can't say its zoom, so that is looked at once more when it has. By then a link may have opened a walk that needs zoom 12, and it was cut off (`context.near` in `app/google-boston-map.jsx`).
- **The last place's words fade over the next one's** (`ghost`), so the card is never empty, and nothing you can tap moves when Google answers: what Google adds comes after what was there.
- **Google is asked where you stop,** 300 ms after the last tap, because each new place is billed. A place looked at before is simply there. A pin's kind comes from what we know: `fetchPlaceType` is a paid call of its own unless the card has asked already.
- **A tap within half a second of the map's own move only stops the map.** It was aimed at a pin that has just gone, and would have closed the card.
- **The pin grows and its ring comes up where it stands** (`::after` and `scale` on its face). The pin itself never moves for it: a name beside it steps 12 to 16 px aside. A neighborhood's or a river's name that would lie on one of the walk's pins, or where its ring comes, waits for a closer zoom: it used to hide the stop's number.
- **The focus is on the place's name** after every tap, and on the pin or the row again once the card sets off. The ring for keys is drawn inside the name's box, because the card cuts off what's outside.
- **Behind a curtain the list still stands where it stood.** Whoever asks how much of the map is covered counts the card alone (`cardEdge` in `app/google-boston-map.jsx`), and whoever remembers the page for the way back asks `pageAt()`, not the window: Cancel in the editor once brought back a list pulled up over the map.

## The card you walk with

On a phone it's folded to a strip on the way, so the map leads, and it's up at a stop. **The strip is the same card, further down.** `app/use-walk-sheet.js` keeps one number, `y`: 0 with all of it showing, `far` with only the strip. A finger, a tap and the walk going on all move that number, each from where it is at that moment, and everything that goes with the card is worked out from it. While it moves nothing is measured, laid out or rendered; only transforms change.

| Where | What it does |
|---|---|
| `useWalkSheet({ sheet, before, phase, step, lift })` | Gives `grab` (the finger), `toggle` (the handle, by a tap or the keyboard) and `folded`. Each part of the card has a function of `y`; `go` runs them all on one clock, as 33 samples of one curve |
| `mapFoot(panel)` | What stands along the map's foot (our buttons, Google's name and credits, a message) and how far it rides up. What would come under the turns steps aside (`data-aside`), and a message does as soon as the card leaves its strip. Google's credits never do |
| `walkCard`, `WALK_CARD` in `app/map-math.js` | Where the card's edge is as a strip, and where it rests or is going. The event says "goes" and "rests", after a tap or a finger only: when a stop is reached or left, the map has its own word |
| `roomWithCard(...)` in `app/map-math.js` | If the raised card covers your next stop, the map brings it into sight. It only lends that room: with the card the map goes back, unless you've moved it since |
| `.app[data-walk] .map-panel` in `app/styles.css` | While you walk the map fills the screen and goes on behind the card. It never changes its height, so it never has to be framed again for a card |

What each of these got wrong once:

- **The map used to end where the card was going to stand.** A finger pulling the card down uncovered up to 230 px of bare ground, and every fold made the map change its zoom.
- **The buttons stand still because they move back.** The card goes up and its bar goes down by as much, on the same clock. Two animations made in one script start together, in Safari too (measured: not a pixel). One made a frame later trembles.
- **The bar grows when End asks.** Its line and the question rise with the name, the buttons stay under your thumb on a ground of their own, and the question comes out from behind them. "End" stays where it is, dimmed: when it left, "I'm here" grew into its place, and a second tap meant for End arrived there.
- **A photo that turns out not to exist** takes its place away while the card is still on its way. What stood under it is counted from where it was really seen, not from where it would rest.
- **A finger can catch the card while its bar is still growing.** What is still to come (`lag`, `late`) is kept as it is until the finger lifts, and then goes on.
- **What is folded away is hidden** (`visibility`, by the names of its parts), or the keyboard would walk through it. That happens as it lands, never on the way.
- **The compass asks once.** An iPhone doesn't say whether it may be used; no reading for a second means it has to ask. The next leg starts from that answer (`learnt` in `app/compass-dial.jsx`), so its turns don't grow a second after they came.

## Arriving at a stop

"I'm here": the card comes up, and the map makes room above it for the stop and the way you came, in one glide, at the same zoom. The stop's number turns green with a check, and the stretch you've just walked turns green once, from the last stop to this one (420 ms). Undo takes all of it back.

| Where | What it does |
|---|---|
| `useArrival(...)` in `app/use-arrival.js` | One hook for both maps: how much of the walk is green in every frame, and how far the map goes. Call it before the effect that frames a stretch: by then the room it lent is back |
| `walkedLegs(walk)` in `lib/thread.mjs`, `ways` on the walk the maps get (`app/page.jsx`) | A line for each leg you've walked, as far as the last stop you were at. A leg by T or bike has none |
| `roomForWay(...)`, `roomWithCard(...)` in `app/map-math.js` | Between the note and the card's edge the stop has 44 px to itself, and of a longer way as much shows as there's room for. The room is lent: it goes with the card, with Undo and at the next stretch, unless you've moved the map yourself |
| `turnsFoot()`, `noteFoot()` in `app/map-math.js` | Where the turns and the note end once they're in, asked while they may still be on their way |
| `sideMargins(...)`, `BESIDE_BUTTONS` in `app/map-math.js` | The live map's buttons stand at the left, just where a walk's south-western stop comes to lie. A walk, or a stretch of it, moves over as far as that stop needs and no further, and never so far that a pin is cut at the other side: the room at the right is for the names |
| `paintGreen` in `app/google-boston-map.jsx`, `green` in `app/boston-map.jsx` | The green lies over the walk's own line, as wide as that. On Google's map each leg keeps the line it has |
| `.pin-face[data-done]` in `app/styles.css`, `crossPicture` in `app/motion.js` | The number and the check cross where the pin stands (160) |
| `useFadesOut(ref)` in `app/fades-out.js` | What stands over the map fades in its place when it goes (100), and what comes instead waits for that: the turns, the note that you've arrived |

What each of these got wrong once:

- **The stop you had reached lay under its own card,** and turned green there, where nobody saw it.
- **The green ended at the nearest bend.** On a walk that passes a place twice that was the wrong pass, after a skipped stop it ran on to the stop you had left out, and a leg you rode was green as well. Now it goes by the walk's legs.
- **Green is a change only at two moments:** as you arrive, and as you take that back. After a reload, at night, back at a stop or on to the next one half-way through, it's put there at once. `useArrival` compares the walk, the stop and whether you're there; a new object for the same walk is none of these.
- **The walking camera cut to every stretch.** It starts from where the map stands now, if that is the same whole zoom and less than a screen away. It aims twice before it shows its first frame, so ask what has been shown, not what was aimed at.
- **The button you tapped is gone in the next render, and the focus with it.** On arriving it goes to the stop's name; after Undo and "Walk to …" to "I'm here".
- **A walk you've done before was green all along while you walked it again.** While you walk, only today's stretches count.

## The walk's line

What you're planning is joined by dashes: on the list from the second place you choose, in the editor from the start. **The line is a string and the stops are its beads.** Whatever you change, the line goes from the shape it has on the screen to the new one, and every stop that stays is on it all the way. Once it's a walk, its real path draws itself over the dashes, which give way ahead of it.

| Where | What it does |
|---|---|
| `restring(shape, stops, moved)` in `lib/thread.mjs` | The line's shape after any share of the way. A stop that joins starts at the nearest spot on the line and pulls it out; one that goes lets it pull straight; one that's moved does both. `shape` is what is drawn now, old bends and all, so a change can cut into another at any moment |
| `drawOver(walk, joined)`, `stopShares(walk)` in `lib/thread.mjs` | For a walk that's real now: what is there of its path and what is left of the dashes, and how far the line has got at each stop |
| `useThread(plan, walk, made, draw)` in `app/use-thread.js` | Plays both and tells the map what to draw in every frame. `plan` is the walk you're changing or the places you've chosen on the list. `made` is the walk that has just come of it (`justMade` in `app/page.jsx`): with `joined`, how many of its stops the dashes joined, it runs out from your places in 340 ms; saved, it takes 900. On a phone with the list pulled up it waits until the map shows |
| `joining(...)`, `joinPin(pin, at)` in `app/use-thread.js` | When each new pin comes up: with the line's end, or by the time the path gets there |
| `stopKeys(stops)`, `framesDraft(...)` in `app/map-math.js` | A name for each pin that goes with its place, so it stays the same pin; and whether the map has to go and frame the walk you're changing: as you open it, then only for a stop you've added that's out of sight |
| `changeDraft(next, message, stop)` in `app/page.jsx` | Every change in the editor. `stop` is the one it was about: the line lets go of that one, and its row passes over the others. A friend's change has none |
| `startDrag` in `app/plan-editor.jsx` | The stop is under your finger to the pixel, the others make room as it passes them, and the numbers change with them. The map hears of it when you let go |
| `routeLine`, `keep` in `app/google-boston-map.jsx` | Lines and pins that stay the same ones. A heart or the night only dresses them anew |

What each of these got wrong once:

- **Every edit made another walk.** The draft was named after its stops, so each change took all lines and pins off the map, made them anew and framed the walk again. It keeps one name from Modify to Save.
- **A new pin came up whenever it was put on the map,** and one that was out of sight then popped in long after its line. What a new pin does is settled by the change, as a time for each.
- **A place lost its kind on the way into the editor,** and Longfellow Bridge its bridge, for good once it was saved. `primaryType` goes wherever a stop goes.
- **Near the end of the page the browser pulls everything down** when a row goes, and only the rows glided. Now all of it does.
- **A place you pick is there at once,** with its number, while Google is still asked where it is (`looking` in `app/page.jsx`: a start without a `point`). It takes the search results' place without a glide. "Looking…" speaks up after 280 ms and keeps the room for the answer, and everything over the walks (add another place, time, budget, mood) stands there from the tap too: it used to come with the answer and push the walks 170 px down. "Recent" used to flash up as the search emptied, just while the page worked out where to go, and the heading landed above the screen's edge.
- **A change of state in a layout effect draws the page twice, and at once.** React then also runs the effects that were meant for after the first picture. Our own map told itself about an empty line each time the list opened, and the usage line came in together with its status, which a screen reader may then not read. `useThread` runs in a layout effect: say `null` when there's no line. The same map did it once more by setting its first height there; that one is its `ResizeObserver`'s. "AC-1, AC-15" in `e2e/usage.spec.mjs` notices, and only that.

## A walk you've finished

The walk is written first. Then the card you were holding goes up to the top with the whole finish page on it, and the walk draws itself, once. "Finish the walk" is gone, so the focus goes to the walk's name. "Share this walk" comes up right where it was: like the buttons on the way (`is-under-thumb`) it and "Done" take no finger for the 350 ms the page needs to come, or a second tap on Finish opened Share. Keys and screen readers aren't held up. **Departs from the approved M13,** where every button worked at once.

| Where | What it does |
|---|---|
| `touches(sketch, r)` in `lib/route-sketch.mjs`, `reaches(share)` in `app/motion.js` | How much of the line is there when its end touches each stop's circle, and when that is on the thread's curve. A stop lights then (`--at` on its circle). The curve lands so softly that its last hundredth takes a tenth of a second: a stop at the end that waited for the line's very last bit would light long after the eye had seen it arrive |
| `FinishCard`'s `drawn` (`app/walk-moments.jsx`) | What is drawn: the line you walked, and only the stops you were at |
| `finishSeen` in `app/page.jsx`, `still` on `WalkDrawing` | Signing in mounts the page anew, with the same finish card on it. The drawing is simply there then: it has been drawn |
| `swap(change, chosen)` in `FinishCard` | Picking a favorite stop, changing it, skipping it. What was there fades where it stood (`ghost`), what's below closes up (`slide`), the new comes in where the old was. The focus goes to "Change", back to the stop you had chosen, or to the heading, and the page goes along until your stop stands whole above the buttons: on every size its name and "Change" came up behind them. The room there is `--plan-bar-clear`, the page's own scroll padding |
| `StopPhoto`'s `ready` | A photo comes in when it's loaded, never before, and its credit with it. One that fails is no photo |

## Saving a walk

The heart fills where it stands, and the walk is rose at once: its line, its rings and its glow. Halfway between blue and rose lies purple, so nothing fades there. **The first walk you ever save also shows where it went:** its line comes off the map and lands, small, in a row of the walk's bar that says where to find it. After four seconds, or a touch, the row is gone.

| Where | What it does |
|---|---|
| `lineLooks(...)` in `lib/map-style.mjs` | A walk's color, for both maps: green once walked, else rose once saved, else blue. Our own map used to draw every walk in blue |
| `neverSaved()` in `app/use-saved.js` | Whether this is the first, asked at the tap: no heart is kept, and none was ever taken back. Signed in, it says no until the account has answered, so a second phone never repeats it. After "Delete my walk history" it says no as well: what's gone may have held one |
| `Keepsake` in `app/keepsake.jsx` | The row, and the copy of the line on its way there. The copy lies over the whole page (`.keepsake-flight`): the panel on a wide screen would cut it off. It sets off as wide as the line it comes from and gets finer as it gets smaller; drawn as wide as on the map, a small one's bends run together |
| `screenPath` on both maps, `pathOnScreen(...)` in `app/map-math.js`, `laidOver(...)` in `lib/route-sketch.mjs` | The map says where a path lies on the screen at that moment, and the small drawing is laid exactly over it. If the line can't be seen there, because the page is pulled up over the map, the row simply has its drawing |

What it got wrong on the way:

- **The note first stood on the page,** over the walk's facts, and one text could be read through the other. At the map's foot it would lie on Google's name, on the map's buttons and often on a stop. As a row of the bar its ground covers what's under it before its own words come.
- **On the drawer's curve the copy was a third of the way before anyone could see it.** On the thread's you see it come off the line.
- **In development React runs an effect twice,** and the second copy inherited the first one's `visibility: hidden`. What an effect sets by hand, its clean-up takes back.

## Your Boston as lights

`NEXT_PUBLIC_LIVING_CITY`; how it's built: [living-city.md](living-city.md). Three movements, each of the four kinds: the picture in Me opens into the map (*Carry*), a replay's stops become lights (*Keep*), and a neighborhood's first time comes on in Me if no replay has shown it (*Keep*). Otherwise Me stands still.

| Where | What it does |
|---|---|
| `makeAtlas` in `app/living-city/atlas.js` | One camera, `{ x, y, m }` in metres and metres to a pixel. A finger, a wheel, keys, buttons and `go` all move it; `put` moves what's painted and the names along. The next plate is painted while the camera is on its way, for where it's going (`aim`), and fades in once it has arrived |
| `show({ from })` in the same file, `frame()` in `your-city.jsx` | The full view begins as the picture you touched: a copy of its plate on the same spot of the screen, seen through a window of its size. Round it the city goes on in a few strokes until it's painted. The window opens and the camera sets off, both in `--dur-large` on the drawer's curve. Closed where it opened, it goes back the same way (`--dur-base`); moved about in, it fades, because it wouldn't fit any more |
| `paintEnding` in `ending.js` | Every frame is a function of the time. Two plates of the city, the lights from before, and each stop's own light in two layers (what it lights, and its points) are painted while the film plays, 4 ms at a time. Then the browser only moves and fades them. They lie under the film's drawing, so its line stays on the real streets a moment longer and is gone before a stop lights up. `finish` runs what's left in 150 ms |
| `script` in `lib/living-city.mjs` | When what happens: 2.3 s, 1.6 for a walk you know. However many lights there are, they share one stretch |
| `useEnding` in `use-ending.js` | Settles at the reflection whether it plays, draws the end's panel once unseen to know the room it takes, and lends the film the ending's camera while the film fades |

What each of these got wrong once:

- **A plate painted for where the camera was** when the list came in the middle of a glide: a strip of bare ground at one side. What's painted is painted for where it's going.
- **The names went away in the first frame** of the opening and came back half a second later. They're chosen for where the map is going, are there from the start and travel along.
- **A stop slid across the map to its light.** Our own position of a long park can be 900 m from where the film has the stop. The film's stops fade with the film, and each comes again where its light will be.
- **The picture lost its left half as it opened** on a wide screen, where the list stands beside the map. There the view fades in and out.
- **The page jumped as the city came.** It's put in its place in the first frame, while the picture is still only a dark window.
- **Painting that began with the replay** cost its opening three long frames. It begins once the film runs.
- **One painting in one go** held the film for up to a tenth of a second. Everything is painted in steps, and a square of houses in several.
- **A guessed cost for each step** made a fast phone as slow as a slow one: five seconds behind the film, so whoever skipped to the end got the old ending. The cost is measured now.
- **Turned on its side while it rests**, the upright picture stood there, cut off in the middle. What was painted for another shape of screen steps aside, and is there again at once when that shape is back.

## What people say

In a walk's conversation and in the comments on a shared walk, **what you did yourself moves, and what others do is simply there.** Nobody else's words move what you're reading or the box you write in.

| Where | What it does |
|---|---|
| `TalkEnd` in `app/talk-end.jsx` | Stands at the end of the conversation and looks at the page just before and just after each change. If you were near the newest words it keeps them in view; else what you're reading stays where it is, and what's missing below is kept free. It lets your words rise out of the box, a suggestion you said yes to join the walk, and what you took back go |
| `asked`, `decide` in `useTalk` (`app/walk-talk.jsx`) | Your yes or no to a suggestion: on its way, or refused and why. It's kept in the page, not in the conversation, so you can leave while the server is asked. Nothing is shown as done before the server has said so; an answer that got lost was still your yes if the list says it was you No answer within 8 s says so, and yet it may come: a late one still counts, and the card says "Your yes got through after all." The same words when you've tapped the opposite meanwhile: the first one stands, and nobody else is said to have decided |
| `stops` in `WalkTalk` | The strip leaves out a place you've said yes to until its card says so too. The news can come before the answer, and the two still change together |
| `fly`, `aim` in `TalkEnd` | The suggestion's picture on its way to its number. The strip is scrolled there first and measured then. If the numbers move on while it's in the air, it goes to where its own is now |
| `hold`, `glide`, `drop` in `Comments` (`app/shared-walk.jsx`) | The same for comments, on a page that scrolls as one piece. `hold` changes something with the box where it is, `glide` lets the page travel after a change of yours, `drop` takes a comment out and gives the focus to the one beside it |
| `.share-talk.is-first` (`app/styles.css`) | "4 comments" in the Feed opens the walk at its comments. Their part is as high as the page from the start (`--high`, less `--clear` under the page's buttons), so their heading is at the top in the first frame, nothing moves as they come in, and what stands over them is just out of sight |

What each of these got wrong once:

- **A message from someone else was drawn a frame too low,** behind the box you write in, and then the list jumped. What has to be scrolled is scrolled in the same drawing, not in an effect after it.
- **What goes and what takes its place could be read through each other.** What goes fades first, and the rest closes up `--stagger` later: words you take back, and the buttons of a suggestion once you've decided. A line that changes where it stands gives way at once, and the new one fades in. The other way round, your words rise once the others have made room.
- **A picture that's still fading makes the page longer:** `scrollHeight` counts it. The room under a conversation is measured to `.talk-end` itself.
- **A picture a hair too narrow** broke its last word into a second line. Browsers cut a length to 1/64 px, so `ghost` makes its picture .02 px wider.
- **By the time the server answers, the page may be closed or the comment gone.** Whoever moves something looks whether it's still there. If it isn't, only what's known changes: a comment deleted while its page was closing left the wrong number in the Feed.
- **The page went to the comments before they had come,** and stopped short: at 480 of 664 px, whether there was one or fourteen. A page can't be scrolled to where there's nothing yet, so the room is made first.

## An iPhone's keyboard

Safari lifts what you type in over the keys by scrolling, and scrolling is what our pages and sheets are made of. What it does, measured with real taps in the simulator (iOS 27.3, 402 × 714; never on a phone):

- **It wants the middle of the field in the middle of what the keys leave,** and measures the field as it gets the focus, or at the tap if it had the focus already. What's shown can go up by as much as the keys take. If more is wanted, or less than nothing (a field near the top), the document behind scrolls by the rest.
- **Whatever makes the document shorter while it's being lifted takes the lift back,** and the keys lie over the box. It's a race: set at the focus, a shorter document held in most rounds and not in all. Set as the finger comes down it always did.
- **A lift that ends past the document's end** can be taken back by any change in the next 400 ms. So there's room for keys lower than reckoned.
- **Snapping takes it back too,** once a finger has scrolled the list. So on an iPhone the page doesn't snap while you're in a field (`@supports (-webkit-touch-callout: none)`). Other browsers go on snapping: without it the page could rest between two places, and as you left the field it jumped from under your finger and the tap was lost.
- **On a busy phone it takes the lift back by itself:** if the page's first frame after the tap comes late (90 ms did it), the page is back where it was 50 ms after the lift, and until you type a letter the box is under the keys. The live version does the same.
- **A scroll of the app's own meanwhile adds up with the lift:** the list's search ended 500 px above the screen. And a focus with `preventScroll` isn't lifted at all before the first letter.
- It says the keys are gone as they set off. `innerHeight` and `scrollY` mean something else while they're up; `documentElement.clientHeight` stays what it was, also with the address bar folded.
- **A focus the app gives during a real tap brings the keys up at once,** also over a sheet that's still below the edge. After a click made by script they don't come, and that hid it from us.

What the app does about it, for what you type in on a page or a sheet (`app/layers.js`):

| Where | What it does |
|---|---|
| `hold` | From the moment a finger is on a field, the document ends at the foot of the screen, on bare ground, one pixel further than where it stands, or 41 while the height of the keys is a guess or nobody sees what's behind. At its very end it stays exactly as long as it is. The walks under a page have nowhere to go, and don't show between its foot and the keys |
| `measured` | A field that couldn't get to the middle without the document's help says for that one measurement that it stands where it can: lower down, or higher up. The page goes up and down with the keys and the walks behind hold still. A field that stands high enough isn't moved at all |
| `done`, `letGo` | Puts the document back, and where it was, 400 ms after the keys have gone, at the next touch, or before the sheet of walks is scrolled (`scrollSheetTo`) |
| `bring` | 450 ms after the keys have come: whatever Safari has left out of sight is brought to the middle of what they leave, in one glide. Not from under a finger that's on the page again |
| `lifts` | An iPhone's or iPad's browser, whichever it is. Only there `measured` and `bring` do anything, and only there the app doesn't scroll for the search itself |
| `byFinger`, in `useSheet` (`app/sheet-head.jsx`) | A sheet opened with a finger gives its title the focus, not its field: you see it before a keyboard comes. Opened with the keys, you can type at once |
| `data-keys` on `<html>` | There for as long as the keys are up, and with it the tabs go down, as they do for a walk's own buttons: lifted along with a field in the list, they lay across the keyboard's edge. Not "a field has the focus": Android's Back puts the keys away and leaves the focus in the field, and nobody would have tabs |

The list's search and "Pick a place" (`app/page.jsx`, `app/route-filters.jsx`) are in the page itself, below everything you could do now. On an iPhone Safari's lift brings the field up over the keys; elsewhere the page glides there once (`searchTop`), and the browser's own cut of 500 px in one frame is held back (`preventScroll`). The first letter takes away what stands over the field, and the last one deleted brings it back: Chrome holds the page by itself, in Safari the field was gone until the second letter, so `search` puts the difference right in the same frame. Typed while the page is still gliding up, the place it's going to has moved too, and `search` sets off anew; Chrome's old glide ran on past the field. From the field on, the list is at least a screenful (`.list-search`), or with few answers the page would be too short to stay there. The ✕ leaves the focus in the field, and the keys up, if that's where it was.

What stays: as Safari's lift sets off, the map and the chips' row are bare ground for about 100 ms, in the live version too. The first keys of a visit are taken for 330 px high, which they are on nearly every iPhone. If they aren't, the dimmed walks behind a sheet move by up to 41 px once, and are put back. With the phone on its side nobody knows how low the first ones are, so there the document keeps its length. On its side and with Safari's row of tabs open, the keys leave 0 to 4 of the page's 292 px: whatever you type in is under them, with or without us.

To test it, `keyboard(page)` in `e2e/frames.mjs` does to the page what Safari does: it measures, lifts, scrolls the document for the rest, and takes it all back if the document is too short, or snaps, or it's told the phone is busy (`up(330, { late: true })`). That proves our arithmetic, not Safari's. After a change here, look in the simulator: real taps from start to end, several rounds, the address bar open and folded, the page behind at its very end, a page at rest and one that keeps drawing.

## How it's tested

`e2e/frames.mjs` reads what's on the screen in every painted frame, at its very end: after layout and the app's own observers, just before it's painted. It taps where things stand. A click made by script hid two faults, and a test that only looks at the end sees none of them. Lengths aren't measured, because a busy machine stretches them; the tokens are.

The suite pins only the date (`pinDate` in `e2e/test.mjs`). Playwright's own clock also replaces the browser's frames, timers and event times, and then "before the next paint" isn't: 1 frame in 60 instead of 60.

`e2e/live-map.spec.mjs` runs the live map against `e2e/fake-google-map.js`, which draws lines and markers and writes down what it's asked to do. It proves what we ask of Google, not how Google's own camera looks. With `window.__mapGlides` it takes a view the way the real one was measured to: told at once, drawn from the next frame on, from what it drew last. Nothing reaches Google. `e2e/place-card.spec.mjs` has the card on our own map; a rule about places is tested on both.

Playwright's browser isn't Safari. `likeSafari(page)` makes a tap leave the focus where an iPhone leaves it, and `addressBar(page)` folds and opens a bar (`svh` stays, the window's height changes). Both copy what was seen in Safari in the simulator, iOS 27.3. With requests intercepted the browser's caches are off, so a second copy of a photo is asked for again in a test and not in the app.

While you walk: `walked` reads the green, the walk's line, the stop, the note and the card in every frame, and `share` says how much of the walk is green whatever the zoom. `rested(page)` waits for the button under your thumb, which takes no tap for its first 350 ms.

For the line `strung` reads the dashes and the pins in every frame, `offLine` says how far a stop is from the line at its worst, and `beads` when each pin comes and goes. `lib/thread.test.mjs` does the same for the arithmetic with walks and changes made up at random.

Between people: `e2e/social-town.mjs` runs the real access rules in a database of its own, and can hold an answer back (`lateAnswer`) or lose it. Many lines at once are put in by that server, a second apart: a person is stopped from writing that fast, and lines of the same moment have no order.

Tests: `e2e/motion`, `motion-helper`, `answer`, `answer.social`, `talk.social`, `carry.social`, `sheets`, `place-card`, `live-map`, `arrive`, `thread`, `editor`, `places`, `keepsake`, `me` (nothing moves; a neighborhood and its picture; the focus on an iPhone), `craft`, `off-route`; `lib/design-rules`, `motion-choice`, `thread`, `map-math`. `node docs/research/2026-12-21-motion/tools/press-sweep.mjs http://localhost:<port> out.json [less] [dark]` presses every control on nine screens and should print four zeros, with "53 kinds of control" or more above them: none at all means the pages didn't load.
