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
19. What a script moves by `transform` in every frame can't have the press's transition as well: it includes `transform`, and the thing trails 160 ms behind. Google's name did, behind the sheet.
20. **A frame that hides what's outside it can still be scrolled by a script.** `scrollIntoView`, and a focus given to something out of sight, move every `overflow: hidden` frame around it, and no finger scrolls it back. "4 comments" in the Feed opened a friend's walk with its Back button 317 px above the screen that way. So the map's frames, Google's too, and the pages over the page are `overflow: clip`. The part of such a page that does scroll is `position: relative`: a label only a screen reader hears is placed absolutely, hangs out of an unplaced one and gives the frame something to scroll.
21. **Safari's address bar folds as you scroll a page up, and opens at once when a script takes the page to its top.** The window grows and shrinks by 40 px, and whatever hangs from its bottom edge moves with it. So on a phone what has to stand still over the map (the map itself, the place's card, the sheet at rest) is measured from the top, in `svh`, which stays the same.
22. **When its window changes its height, Safari ends every transition that is running**, a fade as well; what moved jumps to its end. Keyframes and a script's animations go on. What may be under way while the page goes to its top is moved by script (`move`, `leave`).
23. Asking for a computed style, an offset or `getAnimations()` right after changing something makes the browser work out the whole page's styles again. In a loop that's once per item: a chip changed 25 numbers and took 24 passes. Ask only for what is moving (`Count` keeps the running animation and looks at its `playState`), or ask for everything first and change it after.
24. A rule whose last part is one `:is()` or `:where()` of several is tried on every element, each time. Write the list out (`lib/design-rules.test.mjs`).
25. **Safari moves a `clip-path` a frame or two after the transforms that run beside it.** What has to pass behind something passes behind a ground of its own colour, not under a moving clip.
26. **A stretch of a walk is framed once,** for the turns as tall as they'll be (`TURNS_FOOT`). When its directions come, the turns grow or a message shows, the map moves only if one of them now covers part of the stretch (`allClear` in `app/map-math.js`). It used to jump three or four times on every leg.
27. **A frame can fall between two pieces of React's work.** On a busy phone it comes after a page was taken off and before its clean-up ran, or between an effect that sets state and the drawing that follows. So a timer or an observer first looks whether its element is still there, and whoever hands the focus on asks where it is in the layout effect of that same drawing, never in an earlier effect. Slowing the processor six times brings such faults out (`Emulation.setCPUThrottlingRate`).
28. **What is only a picture any more is never a place for the focus.** What folds away stays on the page for a moment, `inert`, with buttons in it. Whoever looks for "the first button" leaves those out (`ConfirmStep`).
29. **An element that's used again has no entrance.** `@starting-style` plays only for one that's new, and React keeps the same `<p>` while its words change. A line that has to come in gets a `key` of its own; one whose change a screen reader should hear keeps it.
30. **React puts some rows into the page anew when their order changes,** and a transition in the stylesheet doesn't run for those. What fades in a row that has moved is faded by script.
31. **Whoever answers late asks first whether it's still wanted:** Google about a place, the phone about where you are. By then you may have picked something else (`chosenNow` in `app/page.jsx`). Compare the place's id, not the object: a place Google has found is a new object, and "Near me" once gave way to that without a word.
32. **A ref that copies a state is as old as the last drawing.** Two answers can come in one go. Both then read the walk as it was, and the second took out the stop the first had put in. Write the ref together with the state (`putDraft` in `app/page.jsx`).
33. **A button that waits keeps its size, its place and the focus.** It's `aria-disabled`: a disabled one loses the focus. Its two words share one cell (`.says`), so nothing beside it moves, and it doesn't give again under a finger until it's done.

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
| `lift(glide)` in `app/page.jsx` | What stands along the map's foot (our buttons, Google's name and credits, a message) is never covered: it rides with the sheet, and with the card |

What each of these got wrong once:

- **`show()` gives nothing that `showModal()` does.** No Escape, no Back on Android, nothing behind it out of reach. So the card listens for Escape on the document, it's a layer like any other (`useLayer`), and what it covers is `inert`: the sheet and the tab bar, never the map.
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
- **Arriving moves the card, not the map.** At a stop the map keeps the frame you walked by; "Walk to …" shows the next stretch.
- **What is folded away is hidden** (`visibility`, by the names of its parts), or the keyboard would walk through it. That happens as it lands, never on the way.
- **The compass asks once.** An iPhone doesn't say whether it may be used; no reading for a second means it has to ask. The next leg starts from that answer (`learnt` in `app/compass-dial.jsx`), so its turns don't grow a second after they came.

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
- **A change of state in a layout effect draws the page twice, and at once.** React then also runs the effects that were meant for after the first picture. Our own map told itself about an empty line each time the list opened, and the usage line came in together with its status, which a screen reader may then not read. `useThread` runs in a layout effect: say `null` when there's no line.

## A walk you've finished

The walk is written first. Then the card you were holding goes up to the top with the whole finish page on it, and the walk draws itself, once.

| Where | What it does |
|---|---|
| `touches(sketch, r)` in `lib/route-sketch.mjs`, `reaches(share)` in `app/motion.js` | How much of the line is there when its end touches each stop's circle, and when that is on the thread's curve. A stop lights then (`--at` on its circle). The curve lands so softly that its last hundredth takes a tenth of a second: a stop at the end that waited for the line's very last bit would light long after the eye had seen it arrive |
| `FinishCard`'s `drawn` (`app/walk-moments.jsx`) | What is drawn: the line you walked, and only the stops you were at |
| `finishSeen` in `app/page.jsx`, `still` on `WalkDrawing` | Signing in mounts the page anew, with the same finish card on it. The drawing is simply there then: it has been drawn |
| `swap(change, chosen)` in `FinishCard` | Picking a favorite stop, changing it, skipping it. What was there fades where it stood (`ghost`), what's below closes up (`slide`), the new comes in where the old was. The focus goes to "Change", back to the stop you had chosen, or to the heading |
| `StopPhoto`'s `ready` | A photo comes in when it's loaded, never before, and its credit with it. One that fails is no photo |

## What people say

In a walk's conversation and in the comments on a shared walk, **what you did yourself moves, and what others do is simply there.** Nobody else's words move what you're reading or the box you write in.

| Where | What it does |
|---|---|
| `TalkEnd` in `app/talk-end.jsx` | Stands at the end of the conversation and looks at the page just before and just after each change. If you were near the newest words it keeps them in view; else what you're reading stays where it is, and what's missing below is kept free. It lets your words rise out of the box, a suggestion you said yes to join the walk, and what you took back go |
| `asked`, `decide` in `useTalk` (`app/walk-talk.jsx`) | Your yes or no to a suggestion: on its way, or refused and why. It's kept in the page, not in the conversation, so you can leave while the server is asked. Nothing is shown as done before the server has said so; an answer that got lost was still your yes if the list says it was you |
| `stops` in `WalkTalk` | The strip leaves out a place you've said yes to until its card says so too. The news can come before the answer, and the two still change together |
| `fly`, `aim` in `TalkEnd` | The suggestion's picture on its way to its number. The strip is scrolled there first and measured then. If the numbers move on while it's in the air, it goes to where its own is now |
| `hold`, `glide`, `drop` in `Comments` (`app/shared-walk.jsx`) | The same for comments, on a page that scrolls as one piece. `hold` changes something with the box where it is, `glide` lets the page travel after a change of yours, `drop` takes a comment out and gives the focus to the one beside it |

What each of these got wrong once:

- **A message from someone else was drawn a frame too low,** behind the box you write in, and then the list jumped. What has to be scrolled is scrolled in the same drawing, not in an effect after it.
- **What goes and what takes its place could be read through each other.** What goes fades first, and the rest closes up `--stagger` later. The other way round, your words rise once the others have made room.
- **A picture that's still fading makes the page longer:** `scrollHeight` counts it. The room under a conversation is measured to `.talk-end` itself.
- **A picture a hair too narrow** broke its last word into a second line. Browsers cut a length to 1/64 px, so `ghost` makes its picture .02 px wider.
- **By the time the server answers, the page may be closed or the comment gone.** Whoever moves something looks whether it's still there. If it isn't, only what's known changes: a comment deleted while its page was closing left the wrong number in the Feed.

## How it's tested

`e2e/frames.mjs` reads what's on the screen in every painted frame, at its very end: after layout and the app's own observers, just before it's painted. It taps where things stand. A click made by script hid two faults, and a test that only looks at the end sees none of them. Lengths aren't measured, because a busy machine stretches them; the tokens are.

The suite pins only the date (`pinDate` in `e2e/test.mjs`). Playwright's own clock also replaces the browser's frames, timers and event times, and then "before the next paint" isn't: 1 frame in 60 instead of 60.

`e2e/live-map.spec.mjs` runs the live map against `e2e/fake-google-map.js`, which draws lines and markers and writes down what it's asked to do. It proves what we ask of Google, not how Google's own camera looks. Nothing reaches Google. `e2e/place-card.spec.mjs` has the card on our own map; a rule about places is tested on both.

Playwright's browser isn't Safari. `likeSafari(page)` makes a tap leave the focus where an iPhone leaves it, and `addressBar(page)` folds and opens a bar (`svh` stays, the window's height changes). Both copy what was seen in Safari in the simulator, iOS 27.3. With requests intercepted the browser's caches are off, so a second copy of a photo is asked for again in a test and not in the app.

For the line `strung` reads the dashes and the pins in every frame, `offLine` says how far a stop is from the line at its worst, and `beads` when each pin comes and goes. `lib/thread.test.mjs` does the same for the arithmetic with walks and changes made up at random.

Between people: `e2e/social-town.mjs` runs the real access rules in a database of its own, and can hold an answer back (`lateAnswer`) or lose it. Many lines at once are put in by that server, a second apart: a person is stopped from writing that fast, and lines of the same moment have no order.

Tests: `e2e/motion`, `motion-helper`, `answer`, `answer.social`, `talk.social`, `carry.social`, `sheets`, `place-card`, `live-map`, `thread`, `editor`, `places`, `me` (nothing moves; a neighborhood and its picture; the focus on an iPhone), `craft`, `off-route`; `lib/design-rules`, `motion-choice`, `thread`, `map-math`. `node docs/research/2026-12-21-motion/tools/press-sweep.mjs http://localhost:<port> out.json [less] [dark]` presses every control on nine screens and should print four zeros, with "53 kinds of control" or more above them: none at all means the pages didn't load.
