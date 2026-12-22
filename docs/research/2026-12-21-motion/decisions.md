# Everything, decided

The brief names well over a hundred interactions. This is what each one does. There are three kinds:

- **Moves**: something travels, grows or draws itself.
- **Answers**: colour, opacity or a pressed look, in place.
- **Still**: it simply changes. That is a decision too.

Every control also answers the finger ([M4](specifications.md#m4-every-control-answers)), so that isn't repeated. Times are in milliseconds. The reasons, curves and code are in the [specifications](specifications.md). "Not there today" marks what the app doesn't have; we don't propose adding it.

## Places on the map

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You choose a place | Moves | Its pin grows under your finger and gets a ring, 160 | M2 |
| Its card opens | Moves | Up from the bottom, 340. The map stays usable | M2 |
| You choose the next place | Moves | That pin grows, the last one settles in 100. The card stays; its words and picture change | M2 |
| You close the card | Moves | Down in 200. The pin stays large, so you see where you were | M2 |
| You choose a stop in a walk's list | Moves | The same pin and card. The map moves only if the pin is covered | M2 |
| You save the walk | Answers | Its line and its pins' rings are rose at once. Single places can't be saved today | M3 |
| Places are suggested to you | Still | In the list only, as today. The map keeps to walks and to what you chose | M16 |
| Names and places appear as you zoom | Answers | They fade in where they are, 160 | [Map](specifications.md#the-map) |
| Pins gather into a group | Still | Not there today. If ever: the group fades, its pins fade in | [Map](specifications.md#the-map) |
| All other pins | Still | Always. Nothing pulses or bounces | M2 |

## The camera

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You choose a place or a stop | Still | Unless the card covers it: then the smallest move that shows it | M2 |
| You open a walk | Moves | One framing of that walk | M1 |
| You go back to the list | Still | The map is where you left it, at once | M1 |
| You set off | Moves | One framing of the first stretch. The map keeps its height on the way | M21 |
| On to the next stop | Moves | One framing of the next stretch | M11 |
| You ask where you are | Moves | One glide there, as today | [Map](specifications.md#the-map) |
| It follows you | Moves | As today. It lets go the moment you touch the map | M21 |
| You drag the sheet | Still | Until the sheet rests | M5 |
| You filter, save, or switch to night | Still | Always | M3, M6 |
| You add, remove or move a stop | Still | Unless the new stop is out of sight | M8 |
| A new location, a message, a picture | Still | Always | [Map](specifications.md#the-map) |

## The walk's line

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| A walk is opened | Still | Its line is alone on the map in the first frame, behind the sheet | M1 |
| You've made a walk and saved it | Moves | It draws once from your start, 900. Its numbers are already there | M8 |
| A stop joins at the end | Moves | The line runs on to it, 340 | M8 |
| A stop joins in between | Moves | The line bends out to fetch it, 340 | M8 |
| A stop goes | Moves | The line pulls straight, 280 | M8 |
| The order changes | Moves | It lets go of one stop and takes it up in its new place, 340 | M8 |
| You've walked a stretch | Moves | It turns green the way you came, 420 | M11 |
| Directions, any time | Still | They never wait for a line | M21 |

## The sheet and the map

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You drag it | Moves | One to one with your finger | M5 |
| You let go | Moves | To the nearer height, at your finger's speed, 200 to 420 | M5 |
| You touch it while it moves | Moves | It stops in your hand | M5 |
| You tap its handle | Moves | To its other height, 340 | M5 |
| You scroll the list | Moves | The browser's own scrolling and resting places, as today | M5 |
| A place's card opens over it | Still | The sheet stays where it is underneath | M2 |
| You open a walk | Moves | The sheet goes to the walk's height; the walk's name comes along | M1 |
| You go back | Answers | The list is simply there, where you left it. The card you left is tinted for a moment, 900 | M1 |
| You open a leg's Options on a walk's page | Still | They open in place. Nothing else moves; today the page is thrown up to 402 px | M1 |
| You change tab | Still | The page is replaced. The Map tab goes to the map, as today; Back returns you to your place in the list | M7 |

## Search

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You tap the field | Still | The cursor and the keyboard | M15 |
| You type | Still | Each letter, at once | M15 |
| Places are found | Still | They take rows that were kept for them. Nothing shifts | M15 |
| It's loading | Answers | Two grey rows hold the place | M15 |
| You choose a result | Moves | Its pin and its card, as on the map | M15, M2 |
| You clear it | Still | The list is back where it was | M15 |
| Nothing is found | Still | Words, and a way on | M15 |

## Picking a place to start

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You pick it | Moves | Its pin takes a 1, and so does the first row, together, 160 | M16 |
| Walks from there arrive | Answers | As one group, 160. You're comparing them, so you need them all | M16 |
| You choose the next place | Moves | The line runs from 1 to it, 340 | M16, M8 |
| You go on planning | Still | The start keeps its 1, its name and its place | M16 |
| You take the start away | Answers | The 1 fades, 150 | M16 |

## Suggestions

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| A new set | Answers | The old one fades in 100, the new one in 160, in the same places | M17 |
| Another walk instead | Answers | The same | M17 |
| A second or third stop is offered | Answers | One group, in place | M17 |
| You choose one | Moves | It joins the walk | M8 |
| You change who you're with, the time, the cost or the distance | Answers | Words say what is true now: "Three walks under an hour" | M17 |
| It takes longer than about 300 ms | Answers | "Looking…". Never a delay we made up | M17 |
| "Not for me" | Answers | The next one takes its place, 160 | M17 |

## Filters

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You choose a chip, or take it off | Answers | Its colours, 100 | M6 |
| The counts change | Answers | Only the numbers that differ cross, 7 px, 160 | M6 |
| A choice has no walks left | Answers | It fades to its off look, 100 | M6 |
| You open Filters | Moves | The panel comes down 8 px, 200 | M6 |
| You close them | Answers | It fades in 100 and the list closes up | M6 |
| You reset | Answers | All chips together, 100 | M6 |
| From one group of filters to another | Still | They're all on one page: you scroll | M6 |
| The walks below | Still | They're replaced in place | M6 |

## Changing a walk

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You add a stop | Moves | Line, number and row, as above | M8 |
| You put one in between | Moves | The rows make room together, 200 | M8 |
| You take one off | Moves | Its row fades in 100, the rest close up | M8 |
| You swap one for another | Moves | Not one step today. A removal and an addition, each as above | M8 |
| You undo | Moves | The same movement back | M8 |
| You pick up a row | Moves | It lifts by 3% with a shadow, 100 | M8 |
| You carry it | Moves | One to one. Past the ends it gives a fifth of the way | M8 |
| Its neighbours | Moves | Each makes room as you pass it, 200 | M8 |
| Walking times while you carry | Answers | They step back; they aren't true just then | M8 |
| You let go | Moves | Into its place, 160. Then the line, once | M8 |
| You cancel | Moves | Back, 200. The line never moved | M8 |
| Time, distance, cost, number of stops, arrival times | Answers | Right at once. Only the numbers that changed cross. Nothing counts up | M8 |

## Walking

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You set off | Moves | The card goes down to its strip, once, 200. The first instruction drops in, 200 | M21 |
| Walk, T or bike | Moves | The chosen part slides across, 160 | M4 |
| A turn is near | Moves | As today: the dial swells once by 6%, or the arrow flashes blue | M21 |
| The next instruction | Answers | As today | M21 |
| The distance left | Still | Digits just change. You read them at a kerb | M21 |
| You arrive | Moves | The number turns green, the stretch follows, the card rises | M11 |
| "I'm here" | Answers | As above. A note says so, with Undo | M11 |
| On to the next stop | Moves | The card goes down, 200 | M11 |
| Your location is lost, or found | Answers | The dot pales or fills, and words say it, 160 | M21 |
| You end early | Moves | Back to the walk's page, 340 | M21 |
| Vibration | – | Android only, only if switched on, as today. Nothing on an iPhone | [Vibration](specifications.md#vibration) |

## Feed

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| It loads the first time | Moves | As today: cards rise 8 px, the first five 50 ms apart. Once | M1 |
| Friends / Community | Answers | The chosen half slides, 160. The cards are simply there | M4, M1 |
| You open a walk | Moves | Its picture and its name come along, 340 | M1 |
| You close it | Moves | The picture goes home, 200. The Feed is where you left it | M1 |
| "Show more" | Still | More cards, below what you're reading | M1 |
| You open a photo | Moves | From its thumbnail and back, as today | – |
| From photo to photo | Still | As today: the next one takes its place. Following the finger is [turned down](report.md#what-we-turned-down) for now | – |
| You open the walk on the map | Moves | Like any walk | M1 |
| You open someone's page | Moves | A page like any other. Their picture comes along if it's on screen | M1 |
| "I'd walk this" | Moves | Two footsteps, left then right. The new count crosses the old | M1 |
| You take it back | Answers | They fade, 100 | M1 |
| You save a walk | Answers | The mark fills, "Save" becomes "Saved" | M4 |
| You add it to a list | Answers | The tick appears, 100. The sheet leaves downward | M4, M19 |
| Somebody else's reaction arrives | Still | The count changes | M1 |

## Talking

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You open the comments | Moves | The walk's page opens at them | M1 |
| You tap the box | Still | The keyboard is enough movement | M10 |
| You send | Moves | The box empties at once; your words rise 8 px, 200, marked "Sending…" | M10 |
| It has arrived | Answers | "Sending…" goes. Only when the server has it | M10 |
| It failed | Answers | It stays, says why, and offers "Send again" | M10 |
| A message comes in | Still | It appears. You didn't cause it | M10 |
| You suggest a place | Moves | A message with a dashed card, as above | M10 |
| You add a friend's idea | Moves | After the server's yes, its picture travels to its number, 340 | M10 |
| Adding it fails | Answers | The reason, beside the button | M10 |
| You ask someone to be a friend | Answers | "Add" becomes "Requested", 100 | M4 |
| You accept | Moves | After the yes, the row moves to your friends, once, 200 | M4 |
| You invite someone to a walk | Answers | The word changes. The sheet leaves downward | M4, M19 |
| You mark a shared plan as walked | Answers | The row's words change. No celebration: the finish page has it | M4 |

## Your Boston and memories

| When | Kind | What happens | Spec |
| --- | --- | --- | --- |
| You open Me | Still | Everything is there | M14 |
| The first time after a new neighborhood | Moves | Your walk draws itself, 900. Once | M14 |
| Your collection grows | Moves | The same moment. The neighborhood's picture is set down beside the walk, 280 | M14 |
| You open a neighborhood | Moves | Its picture grows into the page, as today, and goes home when you close it | M1 |
| From month to month | Still | Not there today; Me has one chart of six months. If ever: a 160 cross-fade | – |
| You open an old walk | Moves | Like any walk. Its line is already drawn | M1 |
| Its photos, its stops | Moves | As anywhere else | M2 |
| From one memory to the next | Moves | Back to the list, then the next: no carousel | M1 |
| Back to the map of the city | Moves | The picture goes home, 200 | M1 |
| You finish a walk | Moves | One line draws, 900, and each stop lights as it gets there | M13 |
| The replay | Moves | Only when you ask. Pause, skip and scrub as today | M13 |

## Controls, everywhere

| What | Kind | What happens | Spec |
| --- | --- | --- | --- |
| A button, pressed and let go | Answers | On in 100, off in 160 | M4 |
| Switched off | Still | It looks off, and says why where that isn't obvious | M4 |
| Waiting | Answers | Its words change at once: "Saving…" | M4 |
| Worked, or didn't | Answers | "Saved", or "Couldn't save" and why. No green flash, no shaking | M4 |
| Filters | Answers | Colour, 100 | M6 |
| A switch | Moves | Not there today. The thumb crosses, 160 | M4 |
| One of a few (theme, travel, Friends / Community) | Moves | The chosen half slides, 160 | M4 |
| A tick in a list | Answers | It appears, 100 | M4 |
| A card, chosen | Answers | .985 and a tint | M4 |
| A card, opened | Moves | What you were looking at comes along | M1 |
| A card, sent away | Answers | It fades in 100; the rest close up in 200 | M8, M17 |
| Cards arriving in a list | Still | They're there. No cascade | M17 |
| A tab | Answers | On from the moment you touch it. The page is just there | M7 |
| Back | Moves | A page, a sheet or a picture goes back the way it came, shorter; the list is simply there. After a swipe from the edge, Safari's own slide only | M1 |
| The focus, for a keyboard or a screen reader | Still | Goes at once to what's new, or back to where you were | [Focus](specifications.md#where-the-focus-goes) |
| Undo offered | Moves | A note rises 8 px, 200, and waits while you touch it, as today | M8 |
| An error | Answers | Words, next to what failed | M4, M10 |
| Loading | Answers | Kept places, true words. A spinner only where there's nothing else to show | M15, M17 |
| Nothing here yet | Still | Words and one way on | M15 |
| A photo arrives | Answers | Over its sketch, 200, once | M18 |
| A sheet closes | Moves | Down, 200 | M19 |
| Counts and totals | Answers | Only those that changed, the whole number | M6, M8 |
| Progress while walking | Answers | The line turns green. No percentages | M11 |
| Your numbers and the six months' chart | Still | They're facts to read | M14 |
