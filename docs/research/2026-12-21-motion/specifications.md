# Specifications

Part III of the [report](report.md): how to build each of the 18 movements we recommend.

**How to read one.** A timeline says what moves, when, for how long and on which curve. A table answers the rest. Then what stays still, and a "Done when" list to test against. Times are in milliseconds from the trigger. "Role" says how much attention a thing asks for: the *lead* is what you should follow, *support* makes way for it, *decoration* could go, *static* doesn't move.

**How sure we are.** Every "How to build it" starts with one of these:

- **Proven**: tried on the running app, with made-up data and without changing an app file.
- **In the lab**: works in the prototype; the app's own code hasn't been tried.
- **From the source**: worked out from the code, not tried.

**Phase 0 has been written and tried**: each mend alone, then all of them together on one whole trip, in Chromium on the mock map and on the live one (with a stand-in for Google), and by hand in Safari's simulator. Those edits are in [`tools/try-fixes.mjs`](tools/try-fixes.mjs) (`FIXES`, `STYLES`). Then we built it from the code in this document and nothing else, in a copy of the version that's live since 22 December, and ran the app's own tests on it. That, a last review of the result and our own last run through it showed seven mistakes in it, [corrected here since](report.md#technical-feasibility); now it does what the trials do ([record](evidence/phase-0-newest.txt)). [`tools/phase-0.patch`](tools/phase-0.patch) is that build, for `main` at `1c0a154`. On a new branch of `main`, in the repository's root: `git apply <this folder>/tools/phase-0.patch` (in any other folder git says nothing and does nothing). Its tests are still to be written; the "Done when" lists say which. Before and after, frame by frame: [Chromium](evidence/try-fixes.txt), [Safari on an iPhone simulator](evidence/safari-fixes.txt), [the same by hand](evidence/safari-by-hand.txt).

**Line numbers** are for commit `ca8a302`, the one we measured. The app has moved on since. On the version that's live from 22 December (`1c0a154`) nearly all the same lines are there: most files haven't changed, but in `app/page.jsx` a line can be 121 lines away, in `app/styles.css` and `app/plan-detail.jsx` 17. So search for the function's name.

**Prototypes.** M1 to M14 can be played in the [lab](prototypes/index.html): open the file in a browser, no server needed. Their timelines are the lab's own record of what moved. M15 to M19 and M21 have no prototype, and nobody has reviewed how they feel: treat their numbers as a starting point.

**Missing numbers.** We began with 22, and the review left 18. M9 is now part of [M8](#changing-the-order), M12 of [M1](#a-friends-walk) and M22 of [M4](#m4-every-control-answers). M20, photos that follow your finger from one to the next, is [turned down](report.md#what-we-turned-down).

| | Movement | Level | Phase | Work |
| --- | --- | --- | --- | --- |
| [M1](#m1-opening-a-walk-and-coming-back) | Opening a walk, and coming back | A | 0; a friend's walk 1 | Medium; small |
| [M2](#m2-choosing-a-place) | Choosing a place | A | 0 its way out; 1 the rest | Small; large |
| [M3](#m3-saving-a-walk) | Saving a walk | A; first time C | 0 the map; 1 the heart; 3 the keepsake | Small, each |
| [M4](#m4-every-control-answers) | Every control answers | A | 1 | Medium: one recipe replaces 87 rules, 64 more change with it |
| [M5](#m5-the-sheet-can-be-caught) | The sheet can be caught | A | 0; pulling it up from its strip 1 | Small; medium |
| [M6](#m6-filters) | Filters | A | 1 | Small |
| [M7](#m7-tabs-answer-on-touch) | Tabs answer on touch | A | 1 | Small |
| [M8](#m8-the-line-joins-bends-and-pulls-straight) | The line joins, bends and pulls straight; changing the order | B | 2 | Large |
| [M10](#m10-a-friends-idea-joins-the-walk) | A friend's idea joins the walk | B | 2 | Medium |
| [M11](#m11-arriving) | Arriving | B | 3 | Medium |
| [M13](#m13-finishing-a-walk) | Finishing a walk | B | 3 | Medium |
| [M14](#m14-a-new-neighborhood) | A new neighborhood | C | 1 its stillness; 3 the moment | Small |
| [M15](#m15-search) | Search | A | 1 | Small |
| [M16](#m16-picking-a-place-to-start) | Picking a place to start | B | 2 | Medium |
| [M17](#m17-new-suggestions-take-the-old-ones-place) | New suggestions take the old ones' place | B | 2 | Small |
| [M18](#m18-pictures-over-their-sketch) | Pictures over their sketch | A | 1 | Small |
| [M19](#m19-sheets-leave-the-way-they-came) | Sheets leave the way they came | B | 1 | Small |
| [M21](#m21-setting-off-and-finding-your-way) | Setting off, and finding your way | B | 0 | Small |

---

## What they share

### Four kinds of movement

| Kind | When | Length | Curve |
| --- | --- | --- | --- |
| **Answer** | Every touch, in place | 100 on, 160 off | `ease` for colour, `--ease-out` for the rest |
| **Carry** | You go somewhere: the one thing you were looking at comes along | 340 there; 200 back, or at once | `--ease-drawer` |
| **Join** | A walk really changes: its line moves | 280 to 340; 420 when you've walked it | `--ease-thread` |
| **Keep** | Rare, and once | 900 | `--ease-thread` |

A movement that is none of these isn't built.

### Lengths, curves and limits

Five of the eight lengths are the app's own. Three are new. They go in `:root` (`app/styles.css` 97–109) and in `DUR` (`app/motion.js`), `lib/design-rules.test.mjs` 125–134 must compare them too, and DESIGN.md lists them (65). The curves are all the app's own.

| Token | ms | For |
| --- | ---: | --- |
| `--dur-answer` **new** | 100 | Under the finger. Words that change. Whatever steps out of the way |
| `--dur-exit` | 150 | Leaving, by fading |
| `--dur-quick` | 160 | Letting go. Small things arriving. Every fade with Less motion |
| `--dur-base` | 200 | Rows making room. Cards and sheets going down |
| `--dur-moderate` | 280 | A line pulling straight. A picture being set down |
| `--dur-large` | 340 | Cards and sheets coming up. A picture or a name travelling. The line joining |
| `--dur-map` **new** | 420 | The least nudge of the map. A stretch you walked turning green |
| `--dur-moment` **new** | 900 | Kept moments. The tint on the card you left |
| `--stagger` | 50 | Every start is a whole number of these |

`--dur-instant` (150) stays as it is. `--dur-thread` (1,500) stays the logo's alone.

| Limit | Value |
| --- | --- |
| Scale under a finger | .97 for buttons; .94 for things under about 50 px; .985 for cards |
| Scale on arriving | From .94 up. Dots and icons under about 30 px may start lower (.6 to .86), because 4% of 12 px can't be seen. Never from 0 |
| Scale while carried | 1.03 |
| Distance on arriving | 8 px; numbers 7 px. A thing that *travels* goes the whole way |
| Opacity | The full range, on `ease`, 100 to 200 ms |
| Colour | Never from blue to rose or back by fading: halfway lies purple, which [DESIGN.md](../../../DESIGN.md) rules out. Those change at once |
| Overshoot | None. A spring only when a finger lets go, and it doesn't pass its mark |
| Blur | None |
| Loops | Only a spinner while something is really loading, and a replay someone started |

### When people don't wait

| They… | What happens |
| --- | --- |
| tap again quickly | The new tap starts from what is on screen. Nothing queues |
| turn back | It turns round where it is, on the shorter way back |
| touch something that's moving | It stops under the finger and follows it |
| swipe back from the edge of an iPhone | Safari slides the page itself. Ours doesn't play on top: skip it when the `popstate` event has `hasUAVisualTransition` ([checked](evidence/safari.txt)) |
| leave | It ends behind them. A kept moment doesn't come back |
| change their mind before an answer arrives | The answer still decides what is said. Nothing claims what isn't true yet |
| use a keyboard or VoiceOver | The focus moves at once and never waits for movement ([where to](#where-the-focus-goes)) |

For whoever builds it. Each of these broke at least once, in the lab or on the running app:

1. Change the state first; let movement explain it afterwards. The page underneath is always right.
2. A delayed change that belongs to an older action must be made true the moment a new action starts.
3. Except what isn't true yet: a server's answer comes when it comes, with Less motion too.
4. Read where a thing is *before* cancelling its animation, then start from there.
5. An animation cancelled before you ask for `.finished` gives a promise that never settles. Ask first.
6. A finger and an animation must never write the same `transform`.
7. While a picture travels there is one of it: hide the original from the moment it sets off, not before.
8. Work out where it lands *after* any scrolling that happens on the way.
9. Remove old pins by reference, not by id: a stop that is taken off and put back has the same id.
10. The thread never lets go of a stop that keeps its place. Every edit changes one stop.
11. A scale on an outer `<svg>` also scales a stroke marked `non-scaling-stroke`. Scale a `<g>` inside it.
12. A drawing run by script writes its last frame itself when it ends.
13. Put the page back with `scrollSheetTo(y, true)`, not with `scrollTo` and not by leaving it to the browser. The page has resting places (`scroll-snap-type`), and Chromium slips to the nearest one when the layout changes.
14. A `<dialog>` plays its way out *first* and is closed *after*. Safari shows nothing once `close()` has been called, whatever the stylesheet says ([check, 9](evidence/safari.txt)).
15. Whoever asks where a card is while it moves gets the moving place. Take its own shift out: `restsAt(el)`, in [the helper](#the-helper).
16. A thing that watches for a new height and replays the distance must know where the card *was*, not where it was the last time it looked. If the page has scrolled since, it replays the scroll.
17. What travels is no resting place. A snap point is worked out from where a card is *drawn*, its `transform` included ([the standard](https://www.w3.org/TR/css-scroll-snap-1/#scroll-snap-area)), so Safari can take the page along with it ([record](evidence/safari-by-hand.txt)). While it moves, give it `scroll-snap-align: none`.

### Where the focus goes

Someone with a keyboard or a screen reader has a place on the page, as a finger has. **Today the app loses it after 13 of the 25 presses we tried with a keyboard** ([record](evidence/focus.txt)): the control you pressed is gone and nothing takes its place. A keyboard mostly goes on from nearby. A screen reader probably isn't told that anything changed; we didn't try one.

| After | It goes to | Today |
| --- | --- | --- |
| Opening a walk | Its name, `#walk-title` | Lost, unless you came from Me or the Feed |
| A walk, or Start here, chosen in a place's card | The walk's name; the sheet. Once the card is gone: while it is open, nothing behind it can have the focus | Lost |
| All walks, Back | The card you left | Right |
| Back on the list with no card to go to: a deleted walk, a place's card, directions | The list's heading | Right after a delete, lost after the others |
| Ending a walk before its first stop | The walk's name | "Resume walk", far down: the page jumped to it and covered the note that offers Resume |
| Opening a place; closing it | The card's name; what you opened it with | The X; right |
| Show the walks | Filters | Lost |
| Modify | The sheet, which is called "Edit walk" while you plan (`#sheet`) | Lost |
| Cancel, Save | The walk's name | Lost |
| Moving a stop as far as it goes | The other arrow on its row | Lost |
| Removing a stop; adding a suggested one | Undo | Lost |
| Undo | What came back, on its Remove button. Nothing came back: the first row | Lost when it was the last change |
| I'm here | The stop's name | Lost |
| Undoing that; on to the next stop | I'm here | Lost |
| Finishing | The page's heading | Lost |

*Proven* for opening a walk, and Cancel and Save on the way back to one (M1), and for what you choose in a place's card (M2), *in the lab* for most of the others, where every demonstration is checked for it. Focus the new thing once React has drawn it, with `preventScroll: true`. The stop's name and the finish page's heading (`app/walk-moments.jsx` 173, 213) need `tabIndex={-1}` first, as the walk's name has. A tap shows no ring; a key does (`:focus-visible`). So does a focus that's taken before anyone has touched the page: after a link or a reload, leave it alone.

### The helper

[`tools/motion-helper.mjs`](tools/motion-helper.mjs) is what we asked `app/motion.js` to gain: about 60 lines, 2 kB compressed, no library, eight tests in a real browser. It's there since 22 December, and its tests are `e2e/motion-helper.spec.mjs`.

| Function | Does |
| --- | --- |
| `move(el, to, { from, at, ms, ease, fade })` | Takes an element to the styles in `to`, starting from what is on screen. The next call takes over at any moment. With Less motion, what would travel is simply there |
| `ghost(el, ms)` | Leaves a fading copy where something stood, so React can take the real one away at once |
| `release(y, v, up, low)` | Where a sheet goes when the finger leaves it, how long it takes, and a spring that starts at the finger's speed |
| `drawn(time)`, `reaches(share)` | The thread curve for lines drawn frame by frame, and when a line gets to a stop |

```js
move(card, { transform: "translateY(0%)" }, { from: { transform: "translateY(100%)" }, ms: DUR.large, ease: EASE.drawer, fade: true });
```

And two small ones that phase 0 already needs, for what moves (M1, rule 15) and for everything that closes (M2, M19):

```js
/** Where something will rest, asked while it may still be on its way there. Undefined when there's nothing to ask. */
export const restsAt = el => el ? el.getBoundingClientRect().top - new DOMMatrix(getComputedStyle(el).transform).m42 : undefined;

/** Plays a thing's way out (its .is-leaving styles), then does the rest. Asked again on the way, it does nothing. */
export function leave(el, then) {
  if (!el || el.classList.contains("is-leaving")) return false;
  el.classList.add("is-leaving");
  Promise.allSettled(el.getAnimations().map(animation => animation.finished)).then(then);
  return true;
}
```

CSS transitions stay the first choice wherever one element changes state. The helper is for things that measure where they start.

### The map

On `GoogleBostonMap`, the map people use. The app's own `BostonMap` (used by `npm run dev` and the tests) should follow the same rules, so that tests see them.

**Never make a new map.** Google bills a map load, not a camera move ([source](references.md#technical-sources)). `MapView` is made once (`app/page.jsx` 2373) and nothing here may remount it, key it, or add another.

**Lines and stops are kept, not remade.** Today one effect (`app/google-boston-map.jsx` 782–854) removes and remakes every line, stop and label whenever the walks, the favourites, the finished walks or the theme change, then re-frames. Two steps:

- *Phase 0: the camera holds still. Proven*, against a stand-in for Google's map. Remember which walks were framed last, and leave the camera alone when they are the same walks on the same paths:

  ```js
  const framed = useRef([]);                                   // beside lastPalette, 781
  // 833, in place of `if (recolorOnly) {`
  const last = framed.current, same = wasActive === activeWalkId && walks.length === last.length
    && walks.every((item, i) => item.id === last[i].id && item.path === last[i].path && item.paths === last[i].paths);
  framed.current = walks;
  if (recolorOnly || same) {
  ```

  Compare the ids *and* the paths, not the list: `availableWalks` (`app/page.jsx` 353–358) is built again whenever a heart changes, so the list itself is always new. After this a heart, taking it back, a finished walk and a theme switch ask nothing of the camera. The lines are still made again.

  Today the way back to the list restores the view you had, and 150 ms later the new height throws it away and shows the whole city. So a view that was put back stays, until the list shows other walks.

  That makes it matter *which* view is put back. Today it is whatever the map shows when a walk opens. That can be the view of the directions you came from, or, with a walk's link, a list that was framed a moment ago and hasn't had its last zoom step yet (`fitWalks`, 79). So keep the view on which the map last came to rest with the list on it:

  ```js
  const putBack = useRef(false);                                        // beside browseView, 329: the list is as you left it

  if (focusRef.current?.length) fitPoints(context, focusRef.current);   // 444
  else if (!putBack.current) fitWalks(context, walksRef.current);

  // before the effect that draws the walks, 782: the view to come back to is where the map last came to rest with the list on it
  const listShown = !activeWalkId && !directions;
  useEffect(() => {
    if (!context || !listShown) return;
    const { map } = context;
    const idle = map.addListener("idle", () => { browseView.current = { center: map.getCenter().toJSON(), zoom: map.getZoom() }; });
    return () => idle.remove();
  }, [context, listShown]);

  // in that effect `enteringWalk` (789) and its block (791–794) go. 838–841, after the view was put back:
    putBack.current = true;
  } else {
    putBack.current = false;
    if (listShown && walks.length) browseView.current = null; // the list shows other walks, and the kept view isn't theirs
    fitWalks(context, walks);
  }
  ```

  The price: once you've come back from a walk, turning the phone doesn't frame the city again; the map keeps its middle and its zoom.
- *Phase 2: the lines last. From the source.* Keep lines in a `Map` by walk id and stops by place id. Recolour with `setOptions`, reshape with `setPath`, and frame only when a different walk is shown. A draft needs an id that lasts: `draftWalk` (`app/page.jsx` 402–407) builds its id from its stops, so every edit looks like a new walk. Give it one id per editing session that still starts with `draft:`, because the map looks for that.

**The open walk's stops become buttons.** From the source. `placeMarker` (216) already puts a real `<button>` on the map through `HtmlMarker` (164). Do the same for stops, with the picture `stopMarker()` draws inside. CSS can then grow them, and a keyboard and VoiceOver can reach them. Google's own images can only be swapped. If this has to wait, set `optimized: false` on today's markers (826 and 577): [Google's guide](https://developers.google.com/maps/documentation/javascript/examples/marker-accessibility) says that, with the click listener they already have, is what lets a keyboard and a screen reader in. Not tried.

**Two kinds of camera move.** Our map shows whole zoom levels only, so changing the zoom can't look smooth, whoever does it.

| | When | How |
| --- | --- | --- |
| **Nudge** | Something you chose is covered. Zoom stays | `map.panBy(0, dy)`. Google glides it when the distance is smaller than the map. If it proves slow or can't be interrupted, drive `moveCamera` ourselves as the walking camera does (`use-navigation-camera.js`) |
| **Fit** | A different walk or stretch is shown | One view, with `fitBounds`, set while the sheet covers the map if it can be. Asking twice for the same view does no harm; asking for a second one does |

When the lab goes on to the next stop, it shows a fit as a smooth 420 ms glide. **On the live map we have not seen that, and it may well cut.** Setting `isFractionalZoomEnabled` might change it; it needs a look at the live map, which needs a yes first.

| Moment | The camera |
| --- | --- |
| Choosing a place or stop | Still. A nudge only if the card covers it (M2) |
| Heart, filters, day and night | Still (M3, M6) |
| Opening a walk | One view, behind the sheet (M1) |
| Back to the list | Where you left it, at once, and it stays there (M1) |
| Adding, removing, reordering | Still. One fit only if the new stop is out of sight (M8) |
| Setting off; on to the next stop | One fit to that stretch (M21, M11) |
| Locate me | One `panTo`, as today |
| Following you | The walking camera as today: it lets go the moment you touch the map |
| Dragging the sheet | Still. One nudge after, only if something you chose is covered (M5) |
| A new location, a message, a picture | Never |

**Names and places as you zoom.** They pop in and out in one frame today (`display`, `app/styles.css` 1484–1519). Fade them where they are, 160, with `@starting-style`. Nothing grows or scatters. The app groups no pins today; if it ever does, the same rule: the group fades, its pins fade in.

With Less motion, use `moveCamera` in place of `panBy` and `panTo`: it goes there at once. Today that setting doesn't reach Google's glide.

### Less motion

`prefers-reduced-motion` or the app's own setting (`lib/motion-choice.mjs`; scripts ask `reducedMotion()`). The app's setting rewrites the stylesheet's reduced-motion rules, so a rule under that media query obeys it by itself.

- Nothing travels, grows or draws itself.
- Colour and opacity still change, all together, in 160 ms at most, with no delays.
- Nothing said by movement is lost: the end state, its words and what a screen reader hears are the same.
- Waiting for a server's answer stays.
- A finger still leads what it drags.

### Speed

- Animate `transform`, `scale`, `opacity` and `clip-path`. Colour on small things is fine, and so is the press recipe's `brightness()` on one control at a time.
- Not `height`, `width`, `top` or `blur()`. The 14 px blur on the finish page's photos goes (`roll-develop`, `app/styles.css` 1824).
- Two exceptions repaint, briefly: a line drawing itself (`stroke-dashoffset` on one small SVG) and `setPath` on one Google line. One at a time, 900 ms at most.
- Read positions once, then write once, before the frame is painted.
- Budget, on a processor slowed four times: a press shows within 100 ms, no single task longer than 50 ms in the frame after a tap, and no more than two dropped frames in any movement. How to measure it is in the [report](report.md#performance-testing).

### Vibration

| Where | What there is |
| --- | --- |
| iPhone, in a browser or on the home screen | Nothing: `navigator.vibrate` doesn't exist there ([checked](evidence/safari.txt)). Tapping a real switch input is reported to give the system's own tick; the app once used a hidden one to fake a tap and dropped it as undocumented (`app/haptics.js`). We agree with dropping it |
| Android | `buzz()` (`app/haptics.js` 14) works, and the walking Buzz setting uses it |
| A native iPhone app | Apple's feedback generators. Not available to a web app, so nothing here may depend on them |

We recommend no new vibration.

### Testing

- `npm test` runs `lib/design-rules.test.mjs`: the lengths in CSS and in JavaScript must match, no built-in curve on a transform, hover only where there is a mouse.
- The end-to-end files that cover touched places are named under each M. Run `craft`, `a11y` and `narrow` after every one.
- The recorders in [`tools/`](tools/) can be pointed at a new build: they are how the "today" numbers were made, so before and after compare fairly. [`try-fixes.mjs`](tools/try-fixes.mjs) measures everything in phase 0, [`where-focus-goes.mjs`](tools/where-focus-goes.mjs) the focus.
- **Tap, don't call `click()`.** A click made by script hid two faults from us: the list losing its place in Chromium, and our own first mend pulling the page up in Safari. Playwright's `tap()`, `click()` and `press()` are real input. In Safari's simulator use a finger: [`safari-fixes.mjs`](tools/safari-fixes.mjs) with `&run=hand` prints where the page is after every tap.

---

## M1 Opening a walk, and coming back

The walk you tapped carries you: its name goes straight to where it will stay, and the map behind is already showing the way.

Level A · Phase 0, a friend's walk 1 · [Play it](prototypes/index.html#open/carry) · [there](storyboards/open.jpg) · [back](storyboards/open-back.jpg) · on the running app: [today](evidence/try-open-today.jpg), [mended](evidence/try-open-carry.jpg)

![Opening a walk, frame by frame](storyboards/open.jpg)

| Opening | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The sheet | Lead | 0 | 340 | drawer | `transform`: from the top edge you could see (the top of the screen, if the list was scrolled) down to where it rests |
| The walk's name | Lead | 0 | 340 | drawer | `transform`: from its card to its place, scale about .57 to 1. Its move and the sheet's add up to one straight path |
| The walk's details and buttons | Support | 150 | 160 | ease | `opacity`, all together, once the name has passed. The app does this already, 10 ms later: leave it. The heart and Share come with the sheet |
| The list, the tab bar, other walks' lines | Static | – | 0 | – | Gone in the first frame, behind the sheet |
| This walk's line, its stops, the camera | Static | – | 0 | – | In place in the first frame, behind the sheet |

| Coming back | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The list and the map | Static | – | 0 | – | There at once, both exactly as you left them |
| The card you left | Decoration | 0 | 900 | ease | A tint (`--accent-soft`) fades off it |

| | |
| --- | --- |
| **Screen** | The list and a walk's page. On wide screens the panel beside the map stays where it is and only the name travels in it |
| **Trigger** | Tapping a walk's card, a Right now card or a walk's line; a walk in Me, the Feed or on a place's card; a suggestion; a link, yours or a friend's; a reload in the middle of a walk; back from its directions. Back: All walks, the browser's Back, a swipe. The editor too: Add to walk, Modify, Cancel, Save |
| **Problem today** | The page is replaced while it is still scrolled, then scrolled back. For 47 of the 54 walks the name is off the screen at first or on the way ([all of them](evidence/opening-walks.txt)): the first four in the list throw it up to 337 px above and settle after about 500 ms, not the 280 it asks for; from the 36th it starts 2,475 px above. In 12 of the 13 we filmed there is nothing to read for 50 to 170 ms. All walks loses your place in the list when it's really tapped (a click made by a script hides it); in the iPhone simulator the browser's Back and the swipe mostly do too. A keyboard loses its place on the way in. And the live map throws away the view you had |
| **Improvement** | Nothing leaves the screen and comes back. You know where you are in both directions |
| **From → to** | The list at any scroll position → the walk's page at rest. And exactly back |
| **If interrupted** | Back on the way in: the list is simply there. A finger that scrolls wins at once, because the page's scroll is the browser's and the sheet's move only adds to it. A second tap can't land: the list is gone from the first frame. After a swipe back everything is put back the same way, with nothing playing on top of Safari's own slide |
| **How to build it** | *Proven*, in Chromium and in Safari's simulator, there also by hand. The code is below |
| **Less motion** | The page is in its place at once, and its details fade in, 160. The tint stays |
| **Performance** | One measurement, two transforms. The live map is asked three times on opening, as today; but for one view, not three |
| **Files** | `app/page.jsx` `openWalk` 1512, `openSuggestion` 682, `closeDirections` 1502, a friend's link 786, a walk that comes back after a reload 1323, the name's layout effect 1555, `backToList` 1564, `landAfterDelete` 1636, `startEditing` 1737, `cancelEditing` 1823, `closeLobby` 1937, `savePlan` 2145, the observer 1231–1252, the effect that listens for Back 2330. `app/boston-map.jsx` `fitFocus` 95. `app/google-boston-map.jsx` `sheetInset` 84. Tests: `places`, `plan`, `craft`; one line changes in `usage` |

### The code

An opening leaves a mark. The page is put in its place in the same frame, before anything is measured or painted.

```js
const opened = useRef(null);                                      // beside titleFrom, 1549
function placeSheet(at) { markSheet(); opened.current = at ?? {}; } // another page is about to show. at: a place to go back to; without one, the page's own

// openWalk's last branch, 1542, in place of the two frames of waiting:
} else placeSheet();

// before the name's layout effect, 1555. This one has no list of dependencies: it runs after every render and acts when it was asked to
useLayoutEffect(() => {
  const to = opened.current;
  if (!to) return;
  opened.current = null;
  const old = Math.max(0, sheetTopBefore.current ?? 0);           // the top edge you could see
  scrollSheetTo(to.y ?? peekY(), true);                           // on a phone the page scrolls…
  sheet.current.scrollTop = to.top ?? 0;                          // …on a wide screen the panel does
  sheetTopBefore.current = sheetTopLast.current = null;           // or the observer replays the list's place
  const rests = restsAt(sheet.current), shift = rests < 0 ? 0 : old - rests; // back far down a page its top edge isn't on the screen: nothing to carry
  const still = { scrollSnapAlign: "none" };                      // rule 17: while it travels the page mustn't rest on it
  if (shift && !reducedMotion()) sheet.current.animate([{ transform: `translateY(${shift}px)`, ...still }, { transform: "none", ...still }],
    { duration: DUR.large, easing: EASE.drawer });
  // the page you came from is gone, and the focus with it. After a link or a reload nobody has touched the page yet, and the focus stays where a page starts
  if (navigator.userActivation?.hasBeenActive) requestAnimationFrame(() => document.querySelector("#walk-title")?.focus({ preventScroll: true }));
});
```

**Every other change of page needs that line too.** Each page has its own resting place, and `collapseSheet()` works it out from the page that is still showing. So today ([record](evidence/try-fixes.txt))

- a suggestion, or a reload in the middle of a walk, ends with the walk's page over the whole map;
- after a friend's link the walk's name is above the top of the screen: the first thing an invited friend sees is a page without its name;
- Add to walk on a place opens the editor over almost the whole map, its top at 68 px and not at 334. Cancel then leaves the list folded down to its bar, and so does deleting a walk from far down its page.

`placeSheet();` goes in place of `collapseSheet();` wherever the page changes:

- in `openSuggestion` (710), after a friend's link (787), in `closeDirections` (1508), `backToList` (1569), `landAfterDelete` (1640), `startEditing` (1752), `closeLobby` (1946) and `savePlan` (2207);
- where a walk comes back after a reload, after `setView("detail");` (1324). Nothing puts that page in its place today;
- in `cancelEditing` (1832) as `placeSheet(changed ? null : editStart);`, with `y: window.scrollY, top: sheet.current?.scrollTop` added to `setEditStart` (1746). Cancel brings you back to where you tapped Modify. After a change it brings you to the top of the page instead: "Edits discarded · Undo" lies on the map, and further down the card would cover it.

Everywhere else the page stays the same one, and so does `collapseSheet()`.

**Don't leave `still` out.** Without it three of ten openings in Safari ended with the page pulled up: the card stood 64 px from the top of the page instead of 430, over most of the map ([record](evidence/safari-by-hand.txt)): `scrollSheetTo` turns the page's resting places on again about 60 ms later, while the card is still on its way. We saw it work in iOS 27.3. If you support an older Safari that doesn't animate this property, set it as a style and take it off when the animation ends or is cancelled.

The rest is one line each:

- **The name** (1562) takes `DUR.large` in place of `DUR.moderate`: only with the same time and curve do the two moves add up to a straight path.
- **Both maps** ask where the sheet will *rest*, not where it is (rule 15), with `restsAt` from [the helper](#the-helper): `restsAt(document.querySelector(".bottom-sheet")) ?? box.bottom` in `boston-map.jsx` 95, and `.map(restsAt)` in `google-boston-map.jsx` 88. Without this they frame the walk for a sheet that is still at the top.
- **Turned back half-way**: `backToList` cancels the sheet's animations in the same frame it scrolls (1571), or the list finishes the walk's journey: `for (const animation of sheet.current?.getAnimations() ?? []) animation.cancel();`.
- **The card you left** gets its tint where it gets the focus (1573), and only there: it isn't tinted on the way in. `DUR.moment` and `--dur-moment` are [new](#lengths-curves-and-limits).

  ```js
  const card = document.querySelector(`.route-card[data-walk="${CSS.escape(place.id)}"]`);
  card?.focus({ preventScroll: true });
  card?.animate([{ backgroundColor: "var(--accent-soft)" }, {}], { duration: DUR.moment, easing: "ease" });
  ```
- **The focus** (1524): that line goes. The effect above gives the walk's name the focus after every opening, not only from Me and the Feed. **Don't leave out its condition**: without it, a friend who opens a link sees the walk's name with the keyboard's ring around it.
- **The page keeps still afterwards** (1237–1245). The observer that moves the pinned card while you walk also runs on a walk's page, and replays the distance to wherever the page was scrolled at its last change. That is why tapping a leg's Options [throws the page](evidence/try-fixes.txt) by up to 402 px, and further in Safari, and slides it back. Cancel in the editor of a walk you opened from the list is the same fault: the card flies up out of the screen (its top at −492 px) and falls back. It also takes a card that is still moving for one at rest, so Start walk tapped just after opening a walk makes the card jump:

  ```js
  const top = restsAt(el), moving = el.getBoundingClientRect().top - top;   // 1238: where it will rest, and how far from there it is drawn
  const before = sheetTopBefore.current ?? (sheetTopLast.current == null ? null : sheetTopLast.current + moving);
  sheetTopBefore.current = null;
  sheetTopLast.current = walkPhase ? top : null;                            // on a walk's page a new height moves nothing

  for (const animation of el.getAnimations()) animation.cancel();           // 1245, just before el.animate: one journey at a time
  ```
- **A scroll that ends may be an earlier one** (`scrollSheetTo`, 111–132). This belongs with the point above, because that replay also hid a flaw. When another scroll ends just after the page has set off, `land` takes that for its own end, and the page can come to rest with the card still pulled up, over the message "Edits discarded · Undo". Two of the app's own tests caught us there. So it waits until the page has moved; the timer still lands a scroll that never does:

  ```js
  const move = ++sheetMove, start = window.scrollY;                 // 114
  const land = event => {                                           // 121
    if (event && window.scrollY === start) return;                  // the end of an earlier scroll: this one hasn't moved yet
  ```

- **One of the app's tests has to wait for the card** (`e2e/usage.spec.mjs`, 508). It takes a page at its top for a card at rest, then measures the walk's name. Now the page is at its top from the first frame, and the card arrives 340 ms later:

  ```js
  await expect.poll(() => page.evaluate(() => scrollY + document.querySelector(".bottom-sheet").getAnimations().length)).toBe(0); // the sheet has come to rest
  ```

Coming back to your place is one line, the first in the effect that listens for Back (2330):

```js
window.history.scrollRestoration = "manual"; // the app puts every page back itself
```

The app does put the list back. But the browser remembers a place for every page too, and goes there last. For the list it's the wrong one: a walk enters the browser's history only once its page is showing, so what is kept is the place of that shorter page. In Chromium that spoils All walks, in Safari Back and the swipe too. And a list you had pulled up for a search jumps up again over the map.

**Don't take this line alone.** The browser also put back two pages that the app didn't: a walk under its editor, and whatever lies under a place's card. The first is `editStart` above, the second [M2's `from`](#phase-0-its-way-out). After a reload the list is at rest, as on a first visit. Today, if you were further down, it then stands over almost the whole map.

**Not ours to change, but look at them.** They are the same today and with our mends:

- A walk opened from Me doesn't go back to Me. All walks and Back both lead to the map's list. The app knows where you came from (`returnTo`, 247) and uses it only after a walk is deleted (1637). Going back there would keep the promise this movement makes.
- From a walk's directions the browser's Back goes to the list, past the walk. The page's own Back goes to the walk, but to its top, not to the stop you came from.
- A walk can be on the screen twice, as a Right now card and in the list. Its name then travels from the upper one, whichever you tapped (`shownTitle`, 1550). It should take the tapped card's own.
- On a phone a message over the map ("Loading the map…", or about your location) stands at its top (`app/styles.css` 493), and the live map takes everything below it for covered (`sheetInset`, `app/google-boston-map.jsx` 84). A view framed while one shows squeezes the walks into 120 px. *From the source.*
- A tap on Map from deep in the list, or after Me, the Feed or Settings from there, ends badly in Chromium: the page glides for three quarters of a second, jumps the last 403 px and stops 33 px too low ([record](evidence/map-tab.txt)). The glide takes longer than the 700 ms `scrollSheetTo` waits for it. Let only the last screen be a glide. Tried on top of phase 0, it's at rest after 550 ms, 24 times of 24. It isn't in the patch, and it needs the line for Back above: without that line the browser puts the list back over the map.

  ```js
  const move = ++sheetMove; let start = window.scrollY;                    // 114, as phase 0 leaves it but for the `let`
  root.style.scrollSnapType = "none";                                      // 116
  if (!instant && Math.abs(start - top) > window.innerHeight) {            // further than a screen: go near first, then glide
    window.scrollTo({ top: top + Math.sign(start - top) * window.innerHeight, behavior: "instant" });
    start = window.scrollY;
  }
  ```

**Smaller still.** Without `shift` the page is simply in its place, and the name flies over it from its card: no journey for the sheet, and no change to the maps. It mends the same faults ([strip](evidence/try-open-place.jpg)). We recommend the version above, because it hides the change of map behind the sheet.

**What doesn't move, and why.** The list's cards don't come back one by one: you've seen them. The map isn't dimmed: it is half of what you came for. Pictures don't fly: the name is enough, and two things travelling compete.

**Done when**

- From every card in the list the name never leaves the space between its card and its place, and no painted frame is without it. [`opening-walks.mjs`](tools/opening-walks.mjs) opens all 54.
- Everything is still 340 ms after it started.
- Back, by the app's button, the browser's and a swipe, finds the page at the same scroll for those three walks. It still does after closing a stop's card and after Modify, then Cancel. Use real taps. `e2e/craft.spec.mjs` 38 goes back with `page.goBack()`, which works today: add the same test with a tap on All walks, which doesn't.
- In Safari, opened by hand ten times, half of them straight after a swipe, the page is at its top in every frame.
- Opened from Me, the Feed, a link, a friend's link, a suggestion, a place's card or on a wide screen, after a reload in the middle of a walk, and back from its directions, the page is at rest and at its top, with the walk's name on the screen.
- Add to walk on a place opens the editor with the map above it. Cancel, the browser's Back, and deleting a walk from far down its page bring the list to where it rests, never folded to its bar. After Modify, Cancel shows the walk where you tapped Modify if you changed nothing, and its top if you did. The sheet goes to each place once: no frame anywhere else first.
- Start walk, tapped a tenth of a second after a walk was opened: the card goes on from where it is.
- With less motion, the phone's setting or the app's own, nothing travels. `try-fixes.mjs` checks both, and all the ways in.
- Tapping a leg's Options doesn't move that button. After Modify, a change and Cancel the card only ever comes down, and Undo can be tapped.
- All walks shows the live map as you left it, also when you looked at directions in between, and when a search had left the list empty. After a walk's link it shows the city, as a first visit does.
- The focus is on the walk's name after opening, and on its card after Back. With Enter it has a ring, with a tap none. After a link or a reload there's no ring.
- The live map's record shows one view on opening; after Back, the old centre and zoom, and nothing after that.
- [`try-fixes.mjs`](tools/try-fixes.mjs) and [`safari-fixes.mjs`](tools/safari-fixes.mjs) measure all of these. Then see it on a real iPhone.

### A friend's walk

The picture and the name you were looking at come with you, and the picture goes home when you leave.

[Play it](prototypes/index.html#post/carry) · [there](storyboards/post.jpg) · [back](storyboards/post-close.jpg)

![Closing a friend's walk](storyboards/post-close.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The picture | Lead | 0 | 340 | drawer | `transform`, `clip-path`: from its card to the top of the page |
| The walk's name | Lead | 0 | 340 | drawer | `transform`, 28 to 36 px. If it needs another line on the page, it fades in instead |
| The Feed | Support | 0 | 100 | ease | `opacity` to 0 |
| Everything else on the page | Support | 100 | 160 | ease | `opacity`, all together |
| **Closing:** picture and name | Lead | 0 | 200 | drawer | Back into the card |
| everything else | Support | 0 | 100 | ease | `opacity` to 0. The Feed is back from 50, in 160 |
| **I'd walk this:** left foot, right foot | Lead | 50, 150 | 100 each | ease | `opacity`, 3 px, scale from .8 |
| its colour; the count | Support | 0 | 100; 160 | ease | The colour changes; the new count crosses the old |

| | |
| --- | --- |
| **Screen** | The Feed, a shared walk's page, a neighborhood's page |
| **Trigger** | Tapping a card's picture or name; Back, the arrow, Escape; "I'd walk this" |
| **Problem today** | Opening is one of the app's best movements. Closing forgets it and fades the page out. The Feed's cards rise again on every switch between Friends and Community. The reaction is a generic bounce |
| **Improvement** | You always know which card you came from. And the reaction is ontheway's own: footsteps |
| **If interrupted** | Closed while it opens: the picture turns round from where it is. Its card scrolled out of sight: no journey, the page fades out in 150 |
| **How to build it** | *In the lab.* `PageSheet` already measures the thumbnail on the way in (`towards()`). Do the same in `close()`: if the thumbnail is still on screen, animate the picture back to it, then `dialog.close()`. For the name, pass its rectangle beside `from`. *From the source:* `<ol key={look}>` in `app/feed.jsx` 248 remounts the list and replays `feed-arrive`; keep a set of the ids already shown since the app was opened, and give only new ones the class. Footsteps: two small paths in the button's icon, one after the other |
| **Less motion** | A 160 cross-fade both ways. Footsteps are simply there |
| **Performance** | One picture with a clip, as today |
| **Files** | `app/page-sheet.jsx` 15. `app/photo-viewer.jsx` `towards` 14. `app/shared-walk.jsx` `Actions` 87, `ShareCard` 108. `app/feed.jsx` 82, 248. `app/styles.css` 2093, 2971. Tests: `social`, `craft` |

**What doesn't move, and why.** Nothing in the Feed until you ask. More cards loading at the end just appear, under what you're reading. No count climbs.

**Done when**

- The arrow, Escape and the Back button all send the picture home when its card is in view. After a swipe back the Feed is simply there.
- The Feed is at the same scroll place, and no card enters twice.
- Reacting and taking it back five times quickly ends in the right state and count. If the server says no, the reaction goes back and says so.

---

## M2 Choosing a place

The pin answers under your finger, the card follows, and the map stays yours while the card is up.

Level A · Phase 0 its way out, 1 the rest · [Play it](prototypes/index.html#pins/step) · [first place](storyboards/pins.jpg) · [the next one](storyboards/pins-next.jpg) · closing on the running app: [today](evidence/try-close-today.jpg), [mended](evidence/try-close-mended.jpg)

![Choosing a place, then the next one](storyboards/pins-next.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The pin you touched, and its ring | Lead | 0 | 160 | ease-out | `scale` so that 26 px reads as 36; ring `opacity` |
| The card | Lead, second beat | 0 | 340 | drawer | `transform`, up from the bottom edge |
| The last pin | Support | 0 | 100 | ease-out | Back to its size |
| On to another place: the card's words and picture | Lead | 0 | 100 out, 160 in | ease | `opacity`. The card itself stays |
| The camera | Support | 50 | 420 or none | drawer | The least nudge that shows the pin |
| Closing: the card | Lead | 0 | 200 | ease-out | `transform`, down. On wide screens it fades, 150. The pin stays chosen |

| | |
| --- | --- |
| **Screen** | The list's map, a walk's page, while walking. Up to 600 px wide; above that the card stays a small dialog as today, with the same mended exit |
| **Trigger** | Tapping a pin, a stop in the list, a place in search, a name on the map |
| **Problem today** | The pin swaps in one frame. The card is a modal: it dims the map, and the next pin takes two taps. And its way out never plays: it is gone 58 to 72 ms after you close it, because React takes it away first. On an iPhone it couldn't play even if React waited |
| **Improvement** | Hop from place to place with one tap each. Closing returns you to a map that still shows where you were |
| **From → to** | Nothing chosen → one pin large, card up. Next place: same card, new words. Closed: card gone, pin still large |
| **If interrupted** | Another pin while the card is rising: it keeps rising and its words change. Closed while it rises: it turns round. The X twice: the second does nothing. Back twice: the second is for the page under the card, as today. Dragging the card down by its top edge is not part of this |
| **How to build it** | Its way out: *proven*, in Chromium and in Safari's simulator, code below. The rest: *in the lab*, steps below |
| **Google's cost** | Opening a place asks Google for its details once, then it is remembered (`fetchPlaceProfile`). Hopping gets easier, so it could ask more often. Show the walk's own words at once and ask Google only after the card has rested on a place for 300 ms. *Not tried* |
| **Less motion** | Pin, ring and card at once; the card fades, 160 in and 150 out |
| **Performance** | One transform on the card, one on each of two pins. In phase 1 there is no backdrop left to paint |
| **Files** | `app/place-profile.jsx` `PlaceProfile` 42. `app/layers.js` 15. `app/page.jsx` `selectStop` 499, `pickPlace` 540, `closePlace` 723, `onSelectStop` 2445, the card itself 2535. `app/google-boston-map.jsx` `placeMarker` 216, the selection effect 964–972. `app/styles.css` 1305–1316, 1389–1402. Tests: `places`, `a11y`, `narrow` |

### Phase 0: its way out

It leaves the way the app's photos and pages already do: play first, close after ([the helper](#the-helper)).

```js
// layers.js 15–24: a layer is what Back closes. One that's on its way out isn't a layer any more
export function useLayer(close, open = true) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    const layer = { close: () => latest.current() };
    set([...stack, layer]);
    return () => set(stack.filter(item => item !== layer));
  }, [open]);
}

// place-profile.jsx, with a new prop onLeave
const [leaving, setLeaving] = useState(false);
const close = () => { if (leave(dialog.current, () => dialog.current?.close())) { setLeaving(true); onLeave?.(); } };
const stay = event => { event.preventDefault(); close(); };       // the X is a form, Escape a "cancel": both would close it at once
useLayer(close, !leaving);                                         // 50: so a second, quick Back leads to the list, as it does today
// <dialog onClose={onClose} onSubmit={stay} onCancel={stay} …>; the four dialog.current.close() (75, 77, 83, 118) become close(). In 118
// it goes last, as in the others, or the walk starts from a page that has already gone back: onOpenWalk?.(item.id); close();

// page.jsx: a stop opened from the walk's list, or a place found by its name, took the page up to the map. Put it back as the card starts to leave.
// The place is kept with the card: a stop that has none (a place Google doesn't know) must leave nothing behind for the next card
// And only the page goes up, not what scrolls inside the panel: on a wide screen that lost the stop you had just chosen
onSelectStop={index => { const from = window.scrollY; selectStop(index); setPlaceProfile(card => card && { ...card, from }); scrollSheetTo(peekY()); }}   // 2445
onLeave={() => { if (placeProfile.from != null) scrollSheetTo(placeProfile.from, true); }}                                                               // 2535
// in pickPlace, 544
const from = window.scrollY;
openPlace(place.placeId, { name: place.name, address: place.detail, point: place.point });
setPlaceProfile(card => card && { ...card, from });

// page.jsx, in backToList after `setView("list");`, 1567: a stop's card still on its way out goes with its walk, or it keeps the focus from the list
setPlaceProfile(null);

// page.jsx, at the end of closePlace, 723: a walk or a start chosen in the card couldn't have the focus while the card was open
requestAnimationFrame(() => { if (document.activeElement === document.body) (document.querySelector("#walk-title") ?? sheet.current)?.focus({ preventScroll: true }); });
```

```css
/* styles.css, after 1403. The :not([open]) rules (1312, 1315, 1393, 1401, half of 1399) then do nothing and can go, and so can `overlay` and
   `display` in the transitions. Keep every @starting-style (1313, 1316, 1394, 1402): that is the card's way in */
.place-profile[open].is-leaving { opacity: 0; transform: scale(.97); transition: opacity var(--dur-exit) ease, transform var(--dur-exit) var(--ease-out); }
.place-profile[open].is-leaving::backdrop { background-color: transparent; transition: background-color var(--dur-exit) ease; }
@media (max-width: 600px) {
  .place-profile[open].is-leaving, .place-profile[open].is-leaving::backdrop { transition-duration: var(--dur-base); }
  .place-profile[open].is-leaving { opacity: 1; transform: translateY(100%); }
}
@media (prefers-reduced-motion: reduce) { .place-profile[open].is-leaving { opacity: 0; transform: none; transition-duration: var(--dur-exit); } }
```

For those 200 ms the page behind can't be tapped yet, as with the app's other panels. Start here, Add to walk and the name of a walk do something else in the moment they close the card. It then leaves on top of the page that comes next ([record](evidence/try-fixes.txt)). Directions still takes the card away at once, as today: `openDirections` (1455) removes it before it could leave. And if you chose the place on Google's map, the focus may go back to the map and not to the walk's name, as today: a tap can leave it there, and a closing dialog returns it to where it was.

The app's photos and its other pages have the same 150 ms in which a second Back does nothing, today. The new argument of `useLayer` would mend them too; we left them alone.

### Phase 1: one tap per place

1. Stops become buttons, see [the map](#the-map); CSS `scale` on `.is-chosen`.
2. One card stays, and its contents cross. Today the whole card has the `key` (2535). Move it to what is *inside* the dialog: without any key the card would show the last place's details under the new name for one render.
3. On phones open it with `dialog.show()`, not `showModal()`: `position: fixed`, above the tab bar (70) and below the share sheets (80), no backdrop. Up to 56% of the screen high, and longer content scrolls inside it.
4. A dialog that isn't modal doesn't close on Escape by itself: handle Escape, Back (`useLayer`), the X and a tap on the bare map. The focus goes to the place's name (`tabIndex={-1}`) and, on closing, to what opened it.
5. The nudge: compare the pin's rectangle with where the card's top will be, then `map.panBy(0, difference)`.

**What doesn't move, and why.** The other pins: you aren't choosing them. The pin's number doesn't fly to the card: clear once, busy by the tenth pin (it's in the lab as "The number travels"). The map doesn't centre on each place: following every tap makes people dizzy and loses the neighborhood around it.

**Done when**

- *Phase 0:* after the X, Back, Escape and a tap beside it, the card is on its way for 200 ms, and the page is back at the stop, or the list as you had it for your search, from the first of those frames. `try-fixes.mjs` checks all four. A stop that has no card leaves nothing behind for the next one. Back twice, quickly, leads to the list. On a wide screen the panel is still at that stop.
- *Phase 1:* five places in a row take five taps, and the card never leaves the screen.
- The map can be dragged and pinched while the card is up, and a pin that isn't covered never moves it.
- VoiceOver hears the place's name when it opens, and the focus is back on the pin after it closes.
- Hopping over five places within a second asks Google for the last one only.
- It works on a phone 568 px high. We only tried 760: the card may leave too little map there.

---

## M3 Saving a walk

The heart fills and the walk is rose where it lies. The very first time, its line comes off the map as a keepsake.

Level A; the keepsake is C · Phase 0 the map, 1 the heart, 3 the keepsake · [Every save](prototypes/index.html#save/rose) · [the first](prototypes/index.html#save/first) · [frames](storyboards/save.jpg)

![Saving a walk](storyboards/save.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The heart | Lead | 0 | 160 | ease; ease-out | Its fill fades in and grows from .86 to 1. No overshoot |
| The walk's line and its pins' rings | Lead | 0 | 0 | – | Rose at once |
| Taking it back: the heart | Support | 0 | 150 | ease | Its fill fades out. The line is blue at once |
| **First save only:** the line, as a small copy | Lead | 50 | 340 | drawer | `transform` to a note above the walk's buttons; it fades in over the first 100 |
| The note's words | Support | 100 | 160 | ease | `opacity`. Stays 4 s, or until touched; gone in 100 |

| | |
| --- | --- |
| **Screen** | A walk's page; the heart on a shared walk and on the finish page uses the heart alone |
| **Trigger** | Tapping the heart |
| **Problem today** | The heart pops to 115% and a ring bursts for 450 ms. Behind it the live map throws away 3 lines and 4 pins, makes them again and zooms out a step |
| **Improvement** | You see what saving did: this walk is rose now, here and in the list. Nothing jumps |
| **From → to** | Outline heart, blue line → filled heart, rose line |
| **If interrupted** | A second tap turns the heart round from where it is. The keepsake leaves at once if you take the save back |
| **How to build it** | The map holding still: *proven* against a stand-in for Google's map; the code is under [the map](#the-map). The heart: *from the source*. Replace the `heart-pop` and `heart-burst` keyframes (`app/styles.css` 1546–1549) with a transition on the fill's `opacity` and `scale`. The keepsake: *in the lab*. It is the walk's drawing from `sketchRoute`, moved with `move()`; keep its stroke at a constant 4 px (rule 11). Show it only when this person has no saved walk at all, so a second device never repeats it |
| **Why the line doesn't fade** | Halfway between the walk's blue and the favorites' rose lies purple, which DESIGN.md rules out. We had it fading at first; the review saw the purple |
| **Said aloud** | `role="status"`: "Saved. It's in Me, under Saved and next." |
| **Less motion** | The heart fades, 160 and 150, without growing. The keepsake fades in where it would land |
| **Performance** | One small path fades and grows. On the live map no camera call. Until phase 2 its lines are still made again |
| **Files** | `app/heart-button.jsx` 10. `app/google-boston-map.jsx` 782–854, 444. Tests: `walk`, `craft` |

**What doesn't move, and why.** The camera. The pins' size. No confetti, no ring: the walk changing colour *is* the reward, and it stays true tomorrow.

**Done when**

- Tapping the heart ten times quickly leaves the state and the colour agreeing, and the camera has not moved.
- The live map's record shows no camera call for a heart, on a walk's page and in the list.
- No painted frame shows a line between blue and rose.
- The keepsake appears once per person, never for someone who already has a saved walk.
- With Less motion and with VoiceOver, the same words are heard.

---

## M4 Every control answers

Whatever you touch shows it was touched, in its own size, before anything else happens.

Level A · Phase 1 · [Play it](prototypes/index.html#press/answer) · [frames](storyboards/press.jpg)

![Every control, pressed](storyboards/press.jpg)

| Kind of control | On | Off | What changes |
| --- | ---: | ---: | --- |
| Buttons, chips, tabs | 100 | 160 | scale .97, 6% darker |
| Small round buttons | 100 | 160 | scale .94, 6% darker: 3% of 44 px can't be seen |
| Cards | 100 | 160 | scale .985, 6% darker: 3% of 360 px is a lurch |
| Rows, words, anything see-through | 100 | 160 | A 6% tint behind them; rows and words don't shrink |
| The sheet's handle | 100 | 160 | Its bar darkens |
| All of these at night | 100 | 160 | Surfaces lighten instead. Lagoon buttons, photos and drawings still darken, so white words stay readable |
| Segmented control (Friends / Community) | – | 160 in-out | The filled half slides |
| A switch (the app has none yet) | – | 160 | The thumb moves, the colour crosses |
| A button that has to wait | 0 | – | Its words change at once: Saving…, then Saved, or Couldn't save |

| | |
| --- | --- |
| **Screen** | Everywhere |
| **Trigger** | A finger or a mouse going down. A key press doesn't animate |
| **Problem today** | 28 of 53 kinds of control do nothing while pressed, among them all 54 walk cards, and the browser's own grey flash is switched off. On a slow phone a tap gives no sign until the page changes |
| **Improvement** | You know the app felt you. This is the most repeated movement there is |
| **From → to** | Rest → pressed → rest. Disabled controls don't answer: they are visibly off, and their label says why where it isn't obvious |
| **If interrupted** | Transitions turn round by themselves. Starting to scroll doesn't flash a card: in Safari a swipe that starts at once never shows the press |
| **How to build it** | *Proven.* Use [`tools/press-recipe.css`](tools/press-recipe.css): one rule for everything and one line for each kind that differs. First delete the 87 separate `:active` rules (54 scale something, 31 switch that off for Less motion, 2 tint a row; `.map:active` stays). Then look at the 64 rules that give a control a transition of its own, because the recipe weighs nothing (`:where`) and each of them wins over it: 38 were only there for the old press, so delete them; the other 26 start with `var(--press-ease)` ([the list](evidence/press-transitions.txt)). It uses `scale`, not `transform`, so it can't fight a control that is already moved, and `filter`, not a shadow or a background, so a selected chip keeps its edge and a photo darkens too |
| **Proof** | On the running app, 53 kinds of control on nine screens, by day, at night, and both with Less motion: none silent, none that jumps instead of easing, none too faint to see, none with words under 4.5:1 ([record](evidence/press-recipe.txt)) |
| **Failure** | Colour and words. No shaking: it scolds, and it says nothing a screen reader can hear |
| **Less motion** | Nothing shrinks. The darker shade stays, so every control still answers |
| **Performance** | `scale` and `filter` on one element at a time, both drawn by the graphics chip. `:active` costs nothing at rest |
| **Files** | `app/styles.css`; the recipe has the list of classes. Tests: `craft`, `a11y`, `lib/design-rules.test.mjs` |

### Friend requests

The same rule for waiting, on Friends: a quiet word, not a party. *From the source.*

- Add becomes "Requested". Accept becomes "Accepting…" at once, and "Friends" only when the server has said yes.
- The accepted person's row then goes once from Requests to Friends, 200, with the app's own `FlipList` (`app/friends.jsx` 92). Today they vanish from one list and appear in the other.
- If it fails, the button comes back with the reason beside it.
- Heard: "You and Ana are friends". No celebration: friendship isn't an achievement.

An invitation to a walk (`app/lobby-sheets.jsx` `InviteSheet` 29) follows the same rules.

**What doesn't move, and why.** Nothing around the control. No ripple: it's another platform's signature. Disabled controls stay still.

**Done when**

- `node tools/press-sweep.mjs <address>` prints four zeros (silent, jumping, too faint, unreadable), by day, with `dark`, with `less` and with both.
- A browser test keeps it that way: on the main screens, every `button, a[href], summary, select, label.chip` has `scale` in its computed `transition-property`. That fails the day somebody gives a control a transition of its own and forgets the press.
- Seen held down on a real iPhone **and a real Android phone**. In Chromium pretending to be a phone, a quick tap showed the press only after the finger had left ([record](evidence/press-when.txt)). If a real Android does that too, start the press from `pointerdown` with a `data-pressed` attribute.
- "Friends" never shows before the server has answered.

---

## M5 The sheet can be caught

If your finger lands on a moving sheet, it is in your hand at that instant.

Level A while walking · Phase 0; pulling it up from its strip 1 · [Play it](prototypes/index.html#sheet/caught) · [frames](storyboards/sheet.jpg)

![The sheet, caught on its way down](storyboards/sheet.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| Finger down | Lead | 0 | 0 | – | The sheet stops exactly where it is |
| Finger moving | Lead | – | – | one to one | `transform`. Past either end, a fifth of the distance |
| Letting go | Lead | 0 | 200 to 420, by distance | a spring from the finger's own speed, no overshoot | `transform` to the nearer height |
| Tapping the handle | Lead | 0 | 340 up, 200 down | drawer | `transform` |
| The map | Static, then support | after it lands | 420 or none | drawer | One nudge, only if your next stop is covered |

| | |
| --- | --- |
| **Screen** | The pinned card while walking and at a stop. The sheet you browse with is the page's own scroll, with resting places: already the browser's own, so leave it |
| **Trigger** | A finger on the handle, the stop's name or the arrival photo (`[data-sheet-drag]`) |
| **Problem today** | A finger that lands during the 340 ms move is ignored: it pulled up 96 px while the sheet went on falling for five more steps, then the sheet hopped 14 px. From its strip the sheet only follows a fifth of the way. And speed is averaged over the whole drag, so a slow start hides a quick flick: the sheet springs back |
| **Improvement** | The sheet is a thing you hold. That is the difference between an app and a page |
| **From → to** | Card height ↔ strip height, from anywhere between |
| **If interrupted** | This *is* the interruption. A second finger is ignored. If the system takes the touch away, treat it as letting go at speed 0 |
| **How to build it** | Phase 0: *proven*, in Chromium and by hand in Safari's simulator ([record](evidence/safari-by-hand.txt)); code below. Ship it with M21's shadows. Phase 1: *in the lab*, with real touches in Safari's simulator |
| **Less motion** | The finger still leads. Letting go is a 160 ms fade to rest |
| **Performance** | One transform, written directly, no React state while the finger moves. The map is resized once, at the end: resizing it on the way costs a repaint of everything |
| **Files** | `app/page.jsx` `dragWalkSheet` 1186–1230, the observer 1231–1252. `app/plan-detail.jsx` 395, `app/walk-moments.jsx` 81, 173. Tests: `walk`, `craft` |

### Phase 0: catch it, and believe the flick

In `dragWalkSheet`:

```js
// 1191: take a sheet that is on its way over where it is
const startY = event.clientY, peek = sheetPeek, held = new DOMMatrix(getComputedStyle(el).transform).m42;
const trail = [[performance.now(), startY]];                       // the finger's last 80 ms
for (const animation of el.getAnimations()) animation.cancel();
if (held) el.style.transform = `translateY(${held}px)`;

// 1193: the finger's way counts from `held`. Past either end the sheet gives a fifth of it, and never more than 24 px upwards
const shift = d => {
  const at = held + d;
  if (peek) return d < 0 ? held + Math.max(-24, d * 0.2) : at > 0 ? at * 0.2 : at;
  return at < 0 ? Math.max(-24, at * 0.2) : at;
};

// in `move`, after dy (1196)
trail.push([performance.now(), e.clientY]);
while (trail.length > 2 && trail[0][0] < performance.now() - 80) trail.shift();

// 1207, in place of `if (!moved) return;`: a tap lets the sheet finish the move it interrupted. The handle's own click turns it round
if (!moved) {
  el.style.transform = "";
  if (held) el.animate([{ transform: `translateY(${held}px)` }, { transform: "none" }], { duration: DUR.base, easing: EASE.drawer });
  return;
}

// 1209: how fast the finger was when it left, not on average
const velocity = (e.clientY - trail[0][1]) / Math.max(1, performance.now() - trail[0][0]);
```

**It needs [M21's shadows](#m21-setting-off-and-finding-your-way).** On its way down the card is already as short as its strip. Caught early it hangs up to 220 px above its place, and without them you see the map and bare page under it.

As it was tried it is `FIXES.grab` in [`try-fixes.mjs`](tools/try-fixes.mjs).

### Phase 1: pull it up from its strip

The strip hides parts of the card with `display: none` (`app/styles.css` 1650–1657), so there is nothing to pull up. When the finger starts to move: show the card first, `flushSync(() => setSheetPeek(false))`, and hold it at the strip's height by `transform`. Letting go: `release(y, v, up, low)` gives the target, the time and the spring. `--sheet-h` changes once, after it has landed. The observer (1231–1252) must not start a move of its own while a finger or a release is in charge. `touch-action: none` on the handle only.

**Measure the `flushSync` first.** It draws a component of 2,671 lines again while a finger is moving. If that takes longer than 50 ms on the slowed processor, give the card its hidden parts with `clip-path` instead of `display: none`, and nothing has to be drawn again.

**What doesn't move, and why.** The map holds still while you drag: a city that slides about under your thumb is exactly what makes people queasy.

**Done when**

- `node tools/sheet-grab.mjs`: at every step the sheet is within 2 px of the finger.
- Caught at 50, 150 and 250 ms into its move, both ways, it never jumps by more than 2 px.
- A flick of 60 px in under 100 ms changes height, also at the end of a slow drag. A slow drag of 60 px goes to the nearer height.
- The handle still works with a tap, Enter and Space, and says whether it's open.
- The same with a real finger on a real iPhone.

---

## M6 Filters

The chip answers. Then only the numbers that changed move.

Level A · Phase 1 · [Play it](prototypes/index.html#filters/tint) · [frames](storyboards/filters.jpg)

![Choosing a filter](storyboards/filters.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The chip, under the finger | Lead | 0 | 100 | ease-out | scale .97, 6% darker |
| The chip, chosen | Lead | on lifting | 100 | ease | Its colours |
| A count that changed: the new number | Support | 0 | 160 | ease-out | `opacity`, 7 px: up when it grew, down when it shrank |
| the old number | Support | 0 | 100 | ease-out | `opacity`, 7 px the other way |
| Chips with no walks left | Support | 0 | 100 | ease | Fade to their off look |
| Opening the panel | Lead | 0 | 200 | ease-out | `opacity`, down 8 px from the Filters button; the list below makes room |
| Closing it | Support | 0 | 100; list 150 | ease; ease-out | The panel fades, the list closes up |

| | |
| --- | --- |
| **Screen** | The list, Filters open |
| **Trigger** | Tapping Filters, a chip, Clear all, Show the walks |
| **Problem today** | The chip and every count change in one frame, so nothing says which numbers moved. The live map removes 162 lines and re-frames on every chip |
| **Improvement** | You see the effect of the choice you just made, and can make the next one immediately |
| **From → to** | Chip off, counts for the old choice → chip on, counts for the new |
| **If interrupted** | Four chips in a second: each number starts from what it shows. No count waits for another |
| **How to build it** | *In the lab.* The chips already come back from React with new counts. A small `Count` component compares the old number with the new one and, if they differ, crosses the whole number in a slot of fixed width (`font-variant-numeric: tabular-nums`). Its text for screen readers is the plain number. The panel uses `@starting-style`; it is `hidden` today, so give it `display` with `allow-discrete`. The list moves with `transform`, not by animating height. *From the source:* leave the camera alone while Filters is open; on Show the walks, one fit if none of the walks left is in view |
| **Less motion** | The chip's colour crosses; numbers and panel change at once, the panel with a 160 fade |
| **Performance** | About ten chips and one count change per tap. Results appear in place, with no entrance: cards that perform on every tap would triple the work |
| **Files** | `app/route-filters.jsx` `RouteFilters` 18. `app/styles.css` 510–513, 1276–1302. `app/google-boston-map.jsx` 782. Tests: `places`, `narrow` |

**What doesn't move, and why.** Counts that didn't change. The results. The chips' order: they stay where your thumb learned them.

**Done when**

- Choosing a chip that changes four of twenty counts moves exactly four numbers.
- Six chips in two seconds: every count ends right, nothing is left half-faded.
- The next painted frame after a tap comes no later than today (32 ms on the slowed processor).
- The map's record shows no camera call for a chip.

---

## M7 Tabs answer on touch

The tab is on from the moment you touch it. The page is then simply there.

Level A · Phase 1 · [Play it](prototypes/index.html#tabs/touch) · [frames](storyboards/tabs.jpg)

![Changing tab](storyboards/tabs.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The tab under the finger: its colour and mark | Lead | touch-down | 100 | ease | `color`; the mark's `opacity` |
| The tab you're leaving | Support | touch-down | 100 | ease | The same, off |
| The finger slides away | – | then | 100 | ease | Both go back |
| The page | Static | when ready | 0 | – | Replaced |
| The tab bar leaving and returning | Support | 0 | 200 | ease-out | `transform` |

| | |
| --- | --- |
| **Screen** | The tab bar, everywhere |
| **Trigger** | A finger going down on a tab. The bar leaves when a walk's own buttons take its place |
| **Problem today** | The tab shrinks by 3% and nothing else happens until the new page has been built: it turns dark 136 ms after the touch on the slowed processor. The bar vanishes in one frame |
| **Improvement** | It feels immediate, without a single millisecond of real speed-up |
| **From → to** | One tab on → another tab on. Never both, never neither |
| **If interrupted** | Another tab before the first page is ready: the mark follows the last touch |
| **How to build it** | *Proven* ([record](evidence/tab-on-touch.txt)). CSS alone made it slower. On `pointerdown` set `data-touched` on the button: an attribute, not React state, so the page isn't rendered twice. `pointercancel`, or letting go outside the bar, removes it; so does a layout effect once the page has changed. In CSS, `[data-touched]` looks chosen, and `.bottom-nav:has([data-touched])` switches the others off. Measured: dark at 81 ms after the touch, against 136 today, never pale in between. For the bar's leaving, replace `display: none` (`app/styles.css` 889, 1302) with `transform` and `visibility` |
| **Your place** | As today. The Map tab goes to the map on purpose, with the list at rest (in Chromium 33 px below it, from deep in the list: [cure](#m1-opening-a-walk-and-coming-back)); the Back button brings the list back where you left it ([record](evidence/safari-fixes.txt)) |
| **Less motion** | The same. The bar comes and goes at once |
| **Performance** | One attribute. The page's own work is unchanged |
| **Files** | `app/page.jsx` the nav, 2648–2668. `app/styles.css` 839–892. Tests: `craft`, `a11y` |

**What doesn't move, and why.** The page doesn't slide or fade: 200 ms of waiting, on almost every visit, for ever. The mark doesn't travel across the bar: two things to look at while a whole page changes. Both are in the lab.

**Done when**

- `node tools/tab-on-touch.mjs` on the real build shows the tab dark before the finger lifts, and off again if it slides away.
- `aria-current` still changes only with the page.
- A key press changes tab with no movement.

---

## M8 The line joins, bends and pulls straight

The line on the map is the walk. When a stop joins, the line goes and fetches it. When you change the order, it lets go of that one stop only, like beads on a string.

Level B · Phase 2 · Play it: [adding](prototypes/index.html#add/thread), [the order](prototypes/index.html#reorder/thread) · Frames: [at the end](storyboards/add.jpg), [in between](storyboards/add-between.jpg), [taken off](storyboards/remove.jpg), [moved](storyboards/reorder.jpg)

![A stop joins in the middle of a walk](storyboards/add-between.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| Added at the end: the line | Lead | 0 | 340 | thread | Runs on from the last stop |
| its number | Lead | 200 | 160 | ease-out | scale from .8 |
| Added in between: the line | Lead | 0 | 340 | thread | Bends out from where it passes nearest |
| its number | Lead | 150 | 160 | ease-out | The same |
| Taken off: the line | Lead | 0 | 280 | thread | Pulls straight between its neighbours |
| its pin and its row | Support | 0 | 100 | ease | `opacity` to 0 |
| The rows | Support | 0 | 200 | ease-out | Make room or close up, all together |
| A new row | Support | 50 | 200 | ease-out | `opacity`, 8 px |
| Times, distance and totals that changed | Support | 0 | 100 out, 160 in | ease-out | The new number crosses the old, 7 px |
| Undo | Lead | 0 | as above | thread | The same movement back |
| **Saved:** the real path | Lead | 0 | 900 | thread | Draws once, over the dashes |

| | |
| --- | --- |
| **Screen** | Planning and changing a walk |
| **Trigger** | Add, Remove, Undo; "Add to the walk" on a place; dragging a stop's number; the up and down buttons; Save |
| **Problem today** | The list is good. The map isn't: every edit throws the route away, makes it again and re-frames twice, so you can't see what your change did |
| **Improvement** | You see your own decision happen, on the city |
| **From → to** | n stops → n ± 1, or the same stops in another order. Every other stop is untouched and on the line throughout |
| **If interrupted** | Another edit takes the line from the shape it has at that moment, old bends included. An Undo during an add is just the next edit |
| **How to build it** | *In the lab.* The rule is `Route.string()` in [`prototypes/parts.js`](prototypes/parts.js), 12 lines: each stop is a knot; a new stop's knot starts at the nearest point of the stretch it joins, a removed one ends at the nearest point of the stretch it leaves; every knot moves by `drawn(time)`. Checked at 2,352 positions, with edits cutting into each other: no staying stop ever left the line. It works in metres: scale longitude by the cosine of the latitude first. *From the source:* on the live map feed it to `setPath`; that needs lines kept by id and a draft id that lasts ([the map](#the-map)). `FlipList` (`app/flip-list.jsx` 10) already moves the rows: keep it, set a joining row to 8 px and 200, and `ghost()` a leaving one. Keep the glow on a joining row (900): with the sheet pulled up the map is covered, and then the row is all there is to see |
| **While planning** | Straight dashes, as today, at 70%: dashes say "not final yet". The real path is asked for once, on Save. No extra request |
| **The focus** | On Undo after a stop goes or a suggested one is added. On what came back after an Undo ([all of it](#where-the-focus-goes)) |
| **Less motion** | Line and rows change at once. The new row fades in 160 |
| **Performance** | `setPath` on one line of at most ten points for 340 ms. One at a time |
| **Files** | `app/plan-editor.jsx` `PlanEditor` 17, `AddStop` 147. `app/flip-list.jsx`. `app/page.jsx` `draftWalk` 403, `addPlace` 1756, `moveStop` 1802, `removeStop` 1811, `undoEdit` 1816. `app/google-boston-map.jsx` 782, `drawRoute` 300, `DRAW_MS` 322. `app/boston-map.jsx`. Tests: `plan`, `craft`, `narrow` |

**What doesn't move, and why.** The camera, unless the new stop is out of sight: then one fit. The other stops. Totals don't count up: a number that spins can't be read while it does.

**Done when**

- Adding, removing and undoing in quick succession never shows the line away from a stop that stays.
- The live map's record: no `fitBounds` when the new stop is in view, one when it isn't.
- A screen reader hears "Added Old North Church as stop 3", as today, once.
- The totals are right the moment the edit is made, whatever is still fading.

### Changing the order

![Moving a stop up the list](storyboards/reorder.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| Lifting the row | Lead | 0 | 100 | ease-out | scale 1.03, shadow |
| Carrying it | Lead | – | – | one to one | `transform`. Past the ends, a fifth |
| Its neighbours | Support | as you pass each middle | 200 | ease-out | `transform` |
| Numbers on the rows | Support | as you pass | 100 out, 160 in | ease-out | The new number crosses the old |
| Walking times between rows | Support | 0 | 160 | ease | Step back while you carry; return worked out again |
| Letting go: the row | Lead | 0 | 160 | ease-out | To its place |
| Letting go: the line | Lead | 0 | 340 | thread | Off the stop's old place, on at its new one |
| Cancelled | – | 0 | 200 | ease-out | Row back. The line never moved |

- **Today** the drag itself is good. On letting go the map is remade and re-framed, and all the numbers change at once.
- **How to build it.** *In the lab.* Keep what `startDrag` (`app/plan-editor.jsx` 26) does. Add resistance past the ends, the changing numbers and the resting walking times. On release call `onMove` as today: `FlipList` settles the row, and the map strings the line once, told which stop was moved. While you drag, the map is told nothing. Styles: `app/styles.css` 2508–2511.
- **If interrupted.** Pick the row up again before it lands: it is caught where it is. Pressing Save mid-way takes the new order. If the system takes the touch away (a call, a second finger), row, numbers, times and line are as before.
- **Less motion.** The finger still leads and the shadow stays. Rows and line change at once.
- **What doesn't move, and why.** The line stays still while you carry. In the lab's "Re-strung at every step" it follows as you pass each neighbour: vivid, and it pulls your eye off your thumb.

**Done when**

- Dragging the last of four stops to second moves the line once, after letting go.
- The up and down buttons do the same for a keyboard. The focus stays on the button used, and goes to the other one when the stop can't go further.
- It works on a phone 320 px wide with a name on two lines. **The lab can't show that**: its phone is always 390 wide.

---

## M10 A friend's idea joins the walk

You see the idea leave the conversation and take its place in the walk. But only once it's true.

Level B · Phase 2 · [Play it](prototypes/index.html#suggest/travel) · [when it works](storyboards/suggest.jpg) · [when it fails](storyboards/suggest-fails.jpg)

![A suggestion becomes stop 3](storyboards/suggest.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| Tapped: the button's words | Lead | 0 | 100 | ease | "Adding…" |
| Until the answer | Static | – | – | – | Both buttons wait |
| **Yes:** the strip of stops | Support | answer | 200 | ease-out | Makes room |
| the suggestion's picture | Lead | answer | 340 | drawer | `transform`, 60 px square to a 26 px disk |
| its number | Lead | answer + 240 | 100 | ease | Takes over from the picture |
| the card | Support | answer | 160 | ease | Dashed edge turns solid; buttons go |
| **No:** the reason | Lead | answer | 100 | ease | Beside the button, which comes back |
| Sending a message | Lead | 0 | 200 | ease-out | Leaves the box at once, rises 8 px, marked "Sending…" |

| | |
| --- | --- |
| **Screen** | A shared walk's conversation |
| **Trigger** | "Add to the walk" on a suggestion; Send; Send again |
| **Problem today** | Both buttons go grey and nothing is said until the server answers. Then a stop appears in the strip, two hundred pixels from where you're looking. A failure is written at the end of the page |
| **Improvement** | The one place where talking turns into a plan, made visible |
| **From → to** | Suggested (dashed edge) → added (solid edge, check, number) or back to suggested with a reason |
| **If interrupted** | Leave the page while it waits: the answer still arrives, and the walk is right when you return. No second tap: the buttons are off. If someone else decided first, say so beside the card, with nothing travelling |
| **How to build it** | *In the lab.* In `Suggestion`, show "Adding…" when `busy`. In `run()`, keep the picture's rectangle; after `decide` answers yes and the strip has the new stop, scroll the strip to its place first, measure, then `move()` one copy of the picture from the card to the number. Put an error beside the card it belongs to, not at the page's end. Messages already have `sending`, `failed` and `sent`: only the rise is new. *Never* start the travel before the answer: the lab's "Travels at once" shows why |
| **Said aloud** | "Adding." Then "Langone Park is stop 3." Or the reason. The buttons are gone after a yes, so the focus goes to the card |
| **Less motion** | No travel. The stop and the solid card fade in together in 160, and still only after the answer |
| **Performance** | One picture, one transform |
| **Files** | `app/walk-talk.jsx` `useTalk` 27, `WalkTalk` 109, `Suggestion` 204. `lib/talk.mjs`. `app/styles.css` 3042. Tests: `social`, `a11y` |

**What doesn't move, and why.** Messages from others simply appear: they weren't your action. The conversation doesn't scroll away from what you're reading.

**Done when**

- With the answer held back 5 s, nothing on the page says or shows the stop as added.
- With a failure, the reason is within one card's height of the button, the focus stays on the button, and it works again.
- "Sent" appears only after the server's row is back.
- The picture lands within 4 px of its number, also when the strip had to scroll.

---

## M11 Arriving

The stretch you've just walked turns green the way you walked it, once, while the card rises.

Level B · Phase 3 · [Play it](prototypes/index.html#arrive/green) · [frames](storyboards/arrive.jpg)

![Arriving at a stop](storyboards/arrive.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The number you reached | Lead | 0 | 160 | ease | Turns green |
| The arrival card | Lead | 0 | 340 | drawer | `transform`; its photo and words are on it after 100 |
| The stretch you walked | Support | 50 | 420 | thread | Green grows from the last stop to this one |
| "Arrived at …", with Undo | Support | 100 | 200 | ease-out | `opacity`, 8 px |
| **On to the next stop:** the card | Lead | 0 | 200 | drawer | Down |
| the map | Support | 100 | Google's | – | One fit to the next stretch |

| | |
| --- | --- |
| **Screen** | While walking |
| **Trigger** | "I'm here"; "Walk to …" |
| **Problem today** | Clear and calm already, once [M21](#m21-setting-off-and-finding-your-way)'s jump is mended. The walked part changes colour in one frame behind the card, so few people see it |
| **Improvement** | A quiet "you did that", in the material of the walk |
| **From → to** | Walking, stretch in blue → at the stop, stretch in green |
| **If interrupted** | "Walk to …" at any moment: the green is finished at once and the card goes down. Undo takes the green back in 200 |
| **How to build it** | *In the lab.* In the green effect (`app/google-boston-map.jsx` 856–870) keep the finished part as it is and grow one new line from the previous stop with `partOfPath` and `setPath`, by `drawn(time)`. Only when a stop was just reached: never when the page loads or the theme changes. *From the source:* a walk with a T or bike leg has several `paths` and shows no green today; leave that as it is |
| **Vibration** | As today: a short tick on Android if Buzz is on. Nothing on an iPhone |
| **Less motion** | Green at once. The card fades in 160 |
| **Performance** | One `setPath` loop of 420 ms, four or five times a walk |
| **Files** | `app/google-boston-map.jsx` 856–870. `app/walk-moments.jsx` `ArrivalCard` 169, `ArrivalToast` 267, `NextLeg` 259. `lib/part-of-path.mjs`. Tests: `walk` |

**What doesn't move, and why.** While you walk, only the instruction changes. No cheering, no hopping pin: pleasant at the first stop, in the way by the third. DESIGN.md says "Active walking gets none of this"; the green stretch is one careful exception, so it's a [founder's decision](report.md#what-we-need-from-you).

**Done when**

- Nothing moves on the map between two arrivals except you.
- The green plays on arriving, and not after a reload, an Undo and redo of the page, or a theme switch.
- Every button on the card works from its first frame, and the focus is on the stop's name.
- Read outdoors in sunlight on a real phone: the number, the name and the next button are clear while it moves.

---

## M13 Finishing a walk

Your own walk, drawn as you walked it, in under a second. Everything else is there from the first frame.

Level B · Phase 3 · [Play it](prototypes/index.html#finish/short) · [frames](storyboards/finish.jpg)

![Finishing a walk](storyboards/finish.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The page | Support | 0 | 340 | drawer | `transform`, up. Its words and buttons are on it |
| The walk's line | Lead | 100 | 900 | thread | `stroke-dashoffset`. The walk's real shape |
| Each stop | Lead | when the line gets there | 160 | ease-out | `opacity`, scale from .6 |
| Asking for the replay | Lead | 0 | 340 | drawer | `clip-path`: the picture opens to the whole screen |
| Leaving it | Lead | 0 | 200 | drawer | Back into the picture |

| | |
| --- | --- |
| **Screen** | The finish page; the same page opened from Me |
| **Trigger** | "Finish the walk"; "Replay your journey" |
| **Problem today** | Three layers of entrance on one page (at 140, 200 and 300 ms) and a drawing until 1,320. The stops light on a steady beat while the line doesn't run steadily, so they lag behind it. Photos develop through a 14 px blur |
| **Improvement** | It feels like an arrival, and it lets you go: you may be standing outside in the cold |
| **From → to** | At the last stop → finished, saved, with your walk on the page |
| **If interrupted** | Any button works from the first frame, and leaving ends the drawing. Scrolling doesn't stop it |
| **How to build it** | *In the lab.* The finish is saved in `advance` (`app/page.jsx` 1668) before anything moves: keep that. Remove the delays on `.finish-head`, `.finish-favorite`, `.finish-ask`, `.finish-kept` and `.finish-facts`, and the blur in `roll-develop`: photos fade in 160 as they load. Draw the line in `--dur-moment`. Give each circle in `WalkDrawing` a delay of `100 + 900 × reaches(share)`, where `share` is how far along the line's length its stop is. Opened later from Me: no drawing. The focus goes to the heading, which needs `tabIndex={-1}` |
| **The replay** | Never starts by itself. It is one tap away, and it is the best thing in the app already: leave it as it is |
| **Less motion** | The page fades in 160 with the drawing finished |
| **Performance** | One small SVG for 900 ms; removing the blur is the largest saving on the page |
| **Files** | `app/walk-moments.jsx` `FinishCard` 198. `app/replay-button.jsx` `WalkDrawing` 23, `ReplayButton` 47. `app/styles.css` 1774–1826, 2290. Tests: `finish`, `replay` |

**What doesn't move, and why.** The heading, the facts, the buttons: things to read shouldn't arrive in turns. No points, no confetti, no "3 of 23": DESIGN.md says so, and it is right.

**Done when**

- Filmed, each stop lights within one frame of the line reaching it, on a walk with uneven stretches.
- Everything is still by 1,160 ms, and every button works at 0.
- Finish pressed twice saves one walk, as today.
- With the network off, the page and its words are the same, and nothing says it has reached the server when it hasn't.

---

## M14 A new neighborhood

The walk that took you there draws itself, and the neighborhood's picture is set down beside it. Once. Every other day, nothing moves.

Level C, a handful of times a year · Phase 1 its stillness, 3 the moment · [Play it](prototypes/index.html#discover/line) · [frames](storyboards/discover.jpg)

![Back Bay joins Your Boston](storyboards/discover.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| Your walk | Lead | 200 | 900 | thread | `stroke-dashoffset`, from its first stop |
| The neighborhood's picture | Support | 1,000 | 280 | ease-out | Set down *beside* the walk: `opacity`, 10 px, scale from .94 |
| The other walks and pictures | Static | – | 0 | – | – |

| | |
| --- | --- |
| **Screen** | Me, Your Boston |
| **Trigger** | The first time Me opens after a finish that added a neighborhood. Once |
| **Problem today** | Every time Me opens, all the pictures are set down again and the last walk draws again, so a new neighborhood looks like any Tuesday. And with four or more neighborhoods the pictures lie on top of the walks |
| **Improvement** | The city you've made for yourself visibly grows, and only by what you really did |
| **From → to** | Your Boston as you last saw it → the same, with one more walk in green and one more picture beside it |
| **If interrupted** | Leave early and it's finished behind you. It never replays |
| **How to build it** | *In the lab.* `newAreas()` (`lib/your-boston.mjs` 41) already names what a finish added: keep those names on the device (a key of their own, like `routable.company.v1`; not in the profile, which the account carries to other devices), play when Me opens, and clear them as it starts. The movement exists: today's `map-set-down` and `walk-draw` (`app/styles.css` 2795–2798) do it on every visit and to everything. Give it to the new walk and the new picture only |
| **Its stillness (phase 1)** | Take those two animations off the ordinary visit. One edit, and Me stops performing every day |
| **Beside, not on top** | *From the source.* `YourMap` keeps the pictures off the walks only up to three neighborhoods (`avoid`, 74). Try it for more, down to the size where they no longer fit; not tried. *Built on 24 December:* pushing isn't enough, a picture on the middle of a line is pushed from both sides and stays. A search (`beside`) finds each a spot near its place; the walk that's drawing itself is kept clear, the others as far as that goes without sending a picture across town |
| **In view** | *Found on 24 December, in Safari in the simulator.* At a phone's height the lower part of the map lies under the tabs, and Back Bay's picture came down there, unseen. So before anything plays, the page brings the new walk and its picture into view above the tabs |
| **Said aloud** | "Back Bay is new on your map." The finish page already uses these words |
| **Less motion** | The line is there; the picture fades in, 160 |
| **Performance** | One line and one picture, once |
| **Files** | `app/your-map.jsx` `YourMap`. `app/your-boston.jsx`. `lib/your-map.mjs` `beside`. `lib/your-boston.mjs` `freshOn`. `lib/own-storage.mjs`. `app/styles.css`. Tests: `new-neighborhood`, `me`, `lib/your-map` |

**What doesn't move, and why.** The rest of the city. Nothing says how much is left: a blank part of the map is just the city. Two stronger versions are in the lab and [turned down](report.md#what-we-turned-down), because they claim more than you did: one fills in the whole neighborhood, the other inks in the small streets around your walk.

**Done when**

- It plays once per new neighborhood, also after a reload, and never on a second device.
- Two new neighborhoods in one walk play together, not one after the other.
- Someone with sixty walks opens Me and nothing moves.
- With four, seven and twelve neighborhoods, no picture covers the new walk.

---

## M15 Search

Nothing between your thumb and the letters.

Level A · Phase 1 · Not prototyped

| Element | Starts | Lasts | What changes |
| --- | ---: | ---: | --- |
| Focus, typing, clearing | 0 | 0 | The browser's own. No movement |
| Suggestions | when they come | 0 | In place, together. While Google's names load, two grey rows of the same height hold their place |
| Choosing a place | 0 | 160 and 340 | Its pin and its card, as M2 |
| No results | 0 | 0 | Words at once, with a way on |

| | |
| --- | --- |
| **Screen** | The list's search; "Search places" in the planner |
| **Trigger** | Focus, a letter, the X, a result, a recent search |
| **Problem today** | Nearly none: it is still, which is right. Places arrive under a spinner and push what's below them |
| **Improvement** | Nothing jumps under your finger just as you're about to tap it |
| **From → to** | List → results → the place's card, or back to the list as it was |
| **If interrupted** | Each letter replaces the last answer. An old answer that arrives late is dropped, as today |
| **How to build it** | *From the source.* Reserve the rows in `PlaceResults` (`app/route-list.jsx` 58) while `loading`, in place of the spinner. The app's own places come first and don't move when Google's are added below. Search waits 300 ms after the last letter: keep it, it saves paid requests |
| **Less motion** | The same |
| **Performance** | Fewer layout shifts than today |
| **Files** | `app/route-list.jsx` 58. `app/route-filters.jsx` 50. `app/page.jsx` `pickPlace` 540. Tests: `places` |

**What doesn't move, and why.** The search field doesn't grow, slide or dim the page. You came to type.

**Done when** results can be tapped without shifting while Google's names load, and typing on the slowed processor drops no letters.

---

## M16 Picking a place to start

The place you pick becomes stop 1, on the map and in the list, at the same moment.

Level B · Phase 2 · Not prototyped; its parts are M2, M8 and M17

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The pin takes a 1 | Lead | 0 | 160 | ease-out | scale from .8 |
| "Walks from Old North Church", with the same 1 | Lead | 0 | 160 | ease | `opacity` |
| The suggestions, when ready | Support | when ready | 160 | ease | `opacity`, as one group |
| Choosing one: the line | Lead | 0 | 340 | thread | Runs from 1 to the next stop |

| | |
| --- | --- |
| **Screen** | Find a walk: "Pick a place" and "Near me" |
| **Trigger** | Choosing a place while the search asks where you are; then choosing a suggestion |
| **Problem today** | You pick a place and the page changes to a list of cards. The place you chose is a heading, and its pin looks like any other |
| **Improvement** | Your choice is the beginning of something. It keeps its number, 1, through everything that follows |
| **From → to** | An empty question → stop 1 → stops 1 and 2, joined |
| **If interrupted** | The X takes the 1 away in 150. Another pick replaces it in place |
| **How to build it** | *From the source.* `StartHere` (`app/route-list.jsx` 178) shows its `AnchorRow` only once there are routes: show the first row, "1 Old North Church", from the moment of picking, and give the map's pin the same badge (`stopMarker(1)`). "Building…" stays on the suggestion you tapped, as today, and the line runs when the walk is really there |
| **Less motion** | Both 1s are there at once. The line is simply there |
| **Performance** | One pin, one row. No request beyond today's |
| **Files** | `app/route-list.jsx` `StartHere` 178, `AnchorRow` 170, `ThirdStops` 240. `app/page.jsx` `pickPlace` 540. Tests: `places`, `plan` |

**What doesn't move, and why.** The suggestions don't arrive one by one: you're choosing between them, so you need them all. The recommendation engine isn't touched.

**Done when** the same number is on the pin and in the row in the same frame, with a slow network the 1 is there long before the suggestions, and VoiceOver hears the start's name once.

---

## M17 New suggestions take the old ones' place

When you change what you're asking for, the answers change where they are.

Level B · Phase 2 · Not prototyped

| Element | Starts | Lasts | Curve | What changes |
| --- | ---: | ---: | --- | --- |
| The control you changed | 0 | 100 | ease | M4 and M6 |
| The old set | when the new one is ready | 100 | ease | `opacity` to 0 |
| The new set | with it | 160 | ease | `opacity`, together, in the same places |

| | |
| --- | --- |
| **Screen** | Right now, Walks from …, A third stop |
| **Trigger** | Changing who you're with, the day, time, budget or distance; asking for others; hiding a suggestion |
| **Problem today** | The cards are swapped in one frame, or stand still while something loads, and nothing says which |
| **Improvement** | You see that it listened, without a show |
| **From → to** | One set → another. A hidden suggestion: the next one takes its place |
| **If interrupted** | Change three things quickly: only the last answer is shown. The old set stays readable and tappable until then |
| **How to build it** | *From the source.* `ghost()` the old list and fade the new one in place. Say what is true in words, in a `role="status"` line (`ThirdStops` has a live region already): "Three walks under an hour". If the answer takes longer than about 300 ms, it says "Looking…". Never add a delay: some research says people value visible effort, but inventing effort is a lie |
| **Less motion** | The same, 160 |
| **Performance** | Give the group a minimum height so the page below doesn't jump |
| **Files** | `app/route-list.jsx` `WhatNow` 81, `StartHere` 178, `ThirdStops` 240. Tests: `places` |

**What doesn't move, and why.** No shuffling, no skeleton shimmer, no staged thinking. The engine that chooses is untouched.

**Done when** the answer appears in the frame it's ready, and nothing below the group shifts by more than 1 px.

---

## M18 Pictures over their sketch

The photo fades in over the drawing that kept its place.

Level A · Phase 1 · Not prototyped

| Element | Starts | Lasts | Curve | What changes |
| --- | ---: | ---: | --- | --- |
| The photo | when it has loaded | 200 | ease | `opacity` over the sketch, once |

| | |
| --- | --- |
| **Screen** | Walk cards, Right now, stops in suggestions |
| **Trigger** | The image's own `load` event |
| **Problem today** | The sketch is swapped for the photo in one frame, so a scrolling list blinks |
| **Improvement** | The list feels still while it fills |
| **From → to** | Sketch → photo on top of it |
| **If interrupted** | Nothing to interrupt. A photo already in the browser's memory is there at once, with no fade |
| **How to build it** | *From the source.* In `CardPhoto` (`app/route-list.jsx` 397) keep the sketch under the image; start the image at `opacity: 0` and set `data-ready` on `load`. If `img.complete` is already true, skip the fade. Don't touch when photos are asked for: each one is paid for and capped |
| **Less motion** | The same: it is only a fade |
| **Performance** | One opacity per picture; at most three or four at a time |
| **Files** | `app/route-list.jsx` `CardPhoto` 397. `app/styles.css` near 516. Tests: `craft` |

**What doesn't move, and why.** No zoom, no blur-up: 54 cards of it would be a show.

**Done when** scrolling the whole list shows no one-frame swap, coming back to it shows no fade at all, and the number of photo requests is the same as before.

---

## M19 Sheets leave the way they came

What rose from the bottom goes back down.

Level B · Phase 1 · Not prototyped

| Element | Starts | Lasts | Curve | What changes |
| --- | ---: | ---: | --- | --- |
| The sheet, in | 0 | 340 | drawer | `transform`, from its own height |
| Its backdrop, in | 0 | 200 | ease | `opacity` |
| Both, out | 0 | 200 | ease-out | The same, back |

| | |
| --- | --- |
| **Screen** | Share, Add to a list, Invite, Join. From 720 px wide they fade and scale from .97 in the middle, 200 in and 150 out |
| **Trigger** | Opening; the X, the backdrop, Escape, Back, or finishing the task |
| **Problem today** | They rise in 320 and vanish in one frame. Keyframes can't be turned round |
| **Improvement** | It's clear where they went, and closing one feels as finished as opening it |
| **From → to** | Below the screen ↔ resting |
| **If interrupted** | Closing while it rises turns it round |
| **How to build it** | *From the source*, with M2's proven way out. Replace the keyframes (`app/styles.css` 2137–2142) with a transition and `@starting-style`, and add the `.is-leaving` styles. Every way of closing calls [`leave(sheet, onClose)`](#the-helper), so React takes the sheet away only after it has gone; from that moment the backdrop catches no taps (`pointer-events: none`). Safari on iOS 27.3 supports `@starting-style` ([check](evidence/safari.txt)); older ones show the sheet at once, which is fine |
| **The phone's Back** | Today it closes Share and Add to a list by removing them (`app/page.jsx` 2333). Let each sheet register its own way out with `useLayer`, as the place card does, and take it out of `sheetOpen` (2295). Invite and Join aren't in that list at all: by the code, Back closes what is *under* them. Read, not tried |
| **The focus** | Back to what opened the sheet when it starts to leave, not when it's gone. Today that happens as it's removed |
| **Less motion** | Fade, 160 in and 150 out |
| **Performance** | One transform and one opacity |
| **Files** | `app/share-sheet.jsx` 45, `app/list-sheet.jsx` 11, `app/lobby-sheets.jsx` 13. `app/layers.js` `useLayer`. Tests: `social`, `a11y` |

**What doesn't move, and why.** Fields and buttons inside: the sheet brings them.

**Done when** every way of closing plays the exit, Back included; the focus returns at once; and the page under it can be tapped as soon as the backdrop starts to go.

---

## M21 Setting off, and finding your way

One calm change from looking at a walk to walking it. After that, only the instruction changes.

Level B · Phase 0 · Not prototyped; tried on the running app: [today](evidence/try-start-today.jpg), [mended](evidence/try-start-mended.jpg)

![Start walk, mended](evidence/try-start-mended.jpg)

| Element | Role | Starts | Lasts | Curve | What changes |
| --- | --- | ---: | ---: | --- | --- |
| The walking card | Lead | 0 | 200 | drawer | `transform`: down once, from the walk's page to its strip |
| The walk's buttons, the tab bar | Static | – | 0 | – | Replaced behind it |
| The camera | Support | 0 | Google's | – | To the first stretch |
| The banner | Lead | 100 | 200 | ease-out | `opacity`, 8 px from the top |
| **While walking:** the instruction | Lead | when it changes | 200 | ease-out | As today (`playCue`) |
| the distance | Static | – | 0 | – | Digits just change |
| location lost, found | Support | when it happens | 160 | ease | The dot pales or fills; words say it |
| **Ending early:** the page | Lead | 0 | 340 | drawer | Up, back to the walk's page, as today. On the version that's live from 22 December it's the finish page: then [M13](#m13-finishing-a-walk) applies |

| | |
| --- | --- |
| **Screen** | A walk's page to walking; directions; transport mode |
| **Trigger** | "Start walk", "I'm here", "Walk to …"; Walk, T or bike; a new turn; losing the signal; "End walk" |
| **Problem today** | The card jumps up over the map and then falls into its strip: its top goes from 476 px to **179** in one frame, then slowly to 606. For that moment the map has no height at all, so the live map went from zoom 14 to 3 and back, on our stand-in for Google's. "I'm here" does the same the other way. After that it is right: a calm screen with one changing line |
| **Improvement** | One look at the first stretch, then go |
| **From → to** | The whole walk → its first stretch, with the first instruction |
| **If interrupted** | A touch on the map takes the camera, as today; Recentre gives it back. A new turn during a cue replaces it |
| **How to build it** | The card and the map: *proven*, in Chromium and in Safari's simulator, code below. The banner and the cue are in the patch, a line or two each. The dot: *from the source*. The cue's line is a repair in `playCue` (`app/nav-banner.jsx` 24): with Less motion the off-course cue blinks three times in 300 ms, which is the limit for flashing in one second; one dim of 200 says the same. Announce turns as today: only the instruction is `aria-live` |
| **Vibration** | Android only, and only with Buzz on, as today. The cue is always also a word and a picture |
| **Battery** | No loops. The camera draws at most 30 times a second, and only when you move. Not measured on a phone |
| **Less motion** | The card and the map are in their places at once. The banner fades in, 160 |
| **Performance** | One layout where there are two, and no map resized to nothing. The live map is still framed twice, for the same view: that does no harm |
| **Files** | `app/page.jsx` 200, 1155, 1180, 1231–1252, `advance` 1668. `app/styles.css` 1632. `app/use-navigation-camera.js` 30. `app/nav-banner.jsx` `playCue` 24, `NavBanner` 37. Tests: `walk` |

### The code

Today an effect folds the card one render *after* the walk has started. In between, the tall card is measured, and the map is given what's left: nothing. So set it while rendering, [the way React describes](https://react.dev/reference/react/useState#storing-information-from-previous-renders): React then starts that render over before anything reaches the page.

```js
// page.jsx, in place of the effect, 1180
const stage = `${walkPhase}:${step}`, [foldedFor, setFoldedFor] = useState(null); // the stretch or stop the card was last folded or unfolded for
if (foldedFor !== stage) { setFoldedFor(stage); setSheetPeek(walkPhase === "walking"); }

// in the layout effect, after `const app = el.parentElement;`, 1235: the map gets its height in the same frame
if (walkPhase === "walking") app.style.setProperty("--sheet-h", `${el.offsetHeight}px`);
```

```css
/* styles.css 1632: a short card on its way down from where a tall one stood shows more of itself below, not bare ground.
   The soft shadow comes last, or its grey edge lies on the paper */
.app[data-walk] .bottom-sheet { box-shadow: 0 120px var(--paper), 0 240px var(--paper), 0 360px var(--paper), 0 480px var(--paper), 0 -6px 24px rgb(40 34 32 / .15); }
```

```css
/* styles.css 1677: the banner comes in once the card has made room */
.nav-banner { animation: nav-in var(--dur-base) var(--ease-out) 100ms both; }
/* 1757, with Less motion: at once, and only a fade */
.nav-banner, .arrival-toast { animation-name: walk-fade; animation-duration: var(--dur-quick); animation-delay: 0ms; }
```

```js
// nav-banner.jsx, the last line of playCue, 35: with Less motion one dim, not up to three
if (frames) el.animate(reduce ? BLINK : frames, { ...options, ...(reduce && { duration: DUR.base, iterations: 1 }), easing });
```

**What doesn't move, and why.** The next stop doesn't pulse. The route doesn't flow. The distance doesn't roll: you read it at a glance, at a kerb. Direction comes first, and movement that isn't direction could be mistaken for it.

**Done when**

- After "Start walk" the card's top only ever goes down, and after "I'm here", from its strip, only up. `try-fixes.mjs` measures both.
- The live map's record never shows a zoom below 10 on starting a walk.
- The handle still folds and unfolds the card at every stop and on the way. Unfold it, end the walk and start it again: the card is folded.
- A walk of ten minutes shows no movement but you, the instruction and the numbers.
- Every state can be told apart in greyscale.
