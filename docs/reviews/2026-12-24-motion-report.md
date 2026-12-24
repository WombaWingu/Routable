# Motion report

24 December 2026 · branch `feat/motion` · phases 0 to 3 of the approved plan ([research](../research/2026-12-21-motion/report.md), [specifications](../research/2026-12-21-motion/specifications.md))

> **Released on 24 December, 16:44 UTC, on the founder's yes** (Op 104 in the [log](../../DEVELOPMENT_LOG.md)). Below is the report as it was given before that: "this branch" is what's live now, "live" the version before. New since: the live site was looked at with Google's real map, the ninth map load of the ten allowed, and nothing was wrong. Afterwards the founder said that it works well on their iPhone, without naming the steps of section 8, and the real service answered an iPhone's sign-ins, saves and a finished walk without an error. Android hasn't seen it. The last piece, the moment for a new neighborhood, followed the same day (Op 105).

## 1. Summary

Everything in the approved plan is built, except the one-time moment for a new neighborhood, which waits for your look at its prototype. The work is on the branch `feat/motion`, on this Mac only. **I have pushed and deployed nothing.** Phase 0 and the first part of phase 1 have been live since 22 December, because that day's release took them along.

| Claim | True for this branch? |
|---|---|
| **Implemented** | Yes, with the exception above |
| **Automatically verified** | Yes: made-up data, Chrome's engine, this Mac (section 5) |
| **Independently reviewed** | Yes: after phase 0, twice over the whole, once over the newest mends (section 5) |
| **Seen on Google's real map** | Yes, from this Mac, within the cap you asked for (section 7) |
| **Seen in Safari** | Only in Apple's iPhone simulator, not on a phone |
| **Seen on a real phone** | **No** (section 8 is the list for it) |
| **Deployed** | **No**, except what went live on 22 December |
| **Useful to real people** | **Not known** |

## 2. What people will notice

One idea runs through all of it: the walk is a thread, and whatever you do to a walk happens to its thread.

| Where | Now | Before |
|---|---|---|
| **Any button** (live) | Answers a finger. One that waits says so in its own place ("Adding…") and keeps its size | 28 of 53 kinds of control did nothing when pressed |
| **List to walk and back** (partly live) | The walk's name travels from its card to its place on the page. Back, the list stands where you left it, the card you came from lit for a moment | On 47 of 54 walks the name left the screen on the way, and "All walks" lost your place |
| **Place to place** | On a phone the card stands beside the map. Tap the next pin and only the words change: five places take five taps | The map was dimmed and out of reach: ten taps |
| **Planning** | A place you pick is on the map at once and the thread runs to it. Take a stop off, move it, undo: the line goes along | The line was made anew each time |
| **A suggestion** | Opens and draws itself from its first place to its last | It appeared |
| **With friends** | A friend's idea leaves the conversation and becomes a stop, only once the server has said yes. If the answer comes late, the card says so | Nothing told "asked" from "done" |
| **Arriving** | The stretch you've just walked turns green, once, and the map makes room for it above the card | The stop turned green under its own card, unseen |
| **Finishing** | The page is there at once. One thing plays: the walk draws itself, and each stop lights as the line touches it | Three layers over 1.3 seconds, the lights on a beat of their own |
| **The first walk you ever save** | Its line leaves the map and lands beside "Saved. It's in Me, under Saved and next." Once per person | Nothing said where it went |

With Less motion on, each of these is still, or a short fade. None of it loops or bounces, and nothing people see many times a day draws itself. No library was added.

**Small things you may stumble over:** photos on the finish page are simply there, they no longer develop out of a blur. A stretch by T or bike never turns green. A walk you've done before starts blue again while you walk it again. The tabs step aside while a phone's keyboard is up. "Overview" on the map is now "Route".

## 3. Where I departed from the specifications

Say so if you'd rather have any of these the other way.

- **The first save (M3).** The note is a row in the walk's own bar, not on the map, and the line flies in 420 ms on the thread's curve, not in 340 on the drawer's.
- **Place to place (M2)** is for phones. Wider screens keep the small dialog. As the card comes up, the map may move once to show all of the walk's pins.
- **At a stop (M5)** the map used to zoom out to this stop and the next. It keeps its zoom now and only makes room above the card.
- **Finish (M13).** Share and Done take a finger 350 ms after the page is there, so a double tap on Finish doesn't press them. Keys and screen readers don't wait.
- **Search.** Tapping the search field on a phone glides the page up to it. The approved text said nothing moves there, but the keyboard would have covered it.
- **"Search this area"** isn't offered while you walk: the map moves by itself there, and each tap on the button is billed.
- **A suggestion you save** is kept among your own walks, also after you've walked it. It stays until you take your heart back or delete it, and like your own walks it can teach the app a taste (Settings shows that, with "Forget this").

## 4. Faults found on the way

**This branch mends thirteen rows of the list of faults in the live app,** some with more than one fault in them: 10 and 12 to 21 of [PROGRESS.md](../../PROGRESS.md), and 3a and 3b from the branch it's built on. The ones that matter most:

1. **Suggested walks you save are gone after a reload** (row 12), since 29 November.
2. **"Add event" can't be tapped on a phone:** the tabs lie over it (row 13), since 6 December.
3. **A guest's deleted walk can stay on the server** while the app says it's deleted (row 17).
4. **The Feed's Back button is above the edge of the screen** in a walk opened by its comments (row 10), since 20 December.
5. **Google's name is covered on the map** (row 19). Their terms want it in sight.

**Five are my own, from phase 0 and 1,** and have been live since 22 December: swiping back from a walk on an iPhone shows bare ground for about half a second (row 18), filter chips answer in 48 to 88 ms instead of 32 to 56 (now 40 to 64), long scrolls sometimes cut (row 16), Google's name trails behind the sheet, and popular pins stand about 17 px off on our own fallback map.

## 5. Tests and reviews

| | On | Result |
|---|---|---|
| Unit tests | `a9eb5e0` | 1,076 of 1,076, and 7 of 7 for the team's guard rails |
| The whole browser suite | `a9eb5e0` | 1,245 passed, none failed, 1 skipped as on `main` |
| With item saving switched on | `6d22776` | 161 of 161, the five suites it touches |
| Production build | `a9eb5e0` | Builds and opens |
| Accessibility | in the suite | WCAG 2.1 A and AA with axe on every main screen, day and night: no fault. The layout at 320 px too |
| Safari in the iPhone simulator | `a9eb5e0` | Swiping back from a walk, the list is under the finger from the start (live: bare ground for about half a second). Forward after a closed card changes nothing |

A fault got a test first, one that failed until the mend, wherever a browser on this Mac can show it. The tests use made-up data, a stand-in for Google's map built after what the real one does, and a made-up server.

**Four independent reviews,** each by a reviewer who saw the request and the code, not my reasons. After phase 0: nothing critical, one high, all mended. Two over the whole: one critical (signed in, a suggested walk saved, dropped and saved again was lost), three high, five medium. All mended, except three small points in section 9. One over the newest mends: a high one that only happens on the development server, and small ones, of which I mended two. It gave 3 out of 4 on each of its five counts.

## 6. Speed

A production build on this Mac, processor slowed four times. Not a phone.

| Budget in the approved report | Result |
|---|---|
| Touch to a visible answer: 100 ms | **Met:** 32 to 96 ms over ten kinds of tap |
| Longest task after a tap: 50 ms | **Missed three times:** choosing a place, first and second, 64 to 72 ms (live 74 to 91), finishing 52 ms (live 78) |
| Missed frames in one movement: 2 at most | **Met,** except 3 in two rounds of five as the first place is chosen, before anything moves (live 3 to 5) |
| Things shifting after they've loaded: none | **Met** |
| Download: 3 kB more at most | **Missed:** 20 kB more on a first visit (+4.4%). On slow 4G the list is ready after 3.89 seconds, live 3.88 |
| Requests to Google per journey: no more than before | **Met,** counted by the suite |
| Battery: one point more on a 30-minute walk | **Not measured.** Needs a phone |

The download is mostly the walking card, the two maps and the conversations between friends. Loading Settings and "Log a walk" only when they're opened would give 13 kB back. I left that: both would then wait for the connection at the moment you tap. [All figures](../research/2026-12-21-motion/evidence/speed-after.txt).

## 7. Google

You asked for a cap before testing: 10 map loads in all, in the script before its first request (I told you the figure only after that first day's runs). **Used: 8,** on 22, 23 and 24 December, about $0.06 at list price, inside the free monthly amount. One was refused by Google because of the address. Places, photos, searches and directions let through: none. The app asked for 135 place details, 9 routes and 2 searches in those runs; all were stopped on this Mac. [Run by run](../research/2026-12-21-motion/evidence/live-map.txt). Two mends came after the last look and were checked only on the stand-in: a wide walk opened by its link is framed whole, and no pin is cut at the right edge.

No movement asks Google for anything. Tapping quickly from place to place asks only where you stop: five quick taps are one paid lookup.

## 8. What only a real phone can tell

An iPhone first, then an Android phone. Best outdoors.

1. Open a walk from the middle of the list and swipe back. Is the list under your finger from the start, on the same card?
2. The same from the Feed and from Me.
3. Open a walk, use other apps for a while so the phone drops the page, come back, go Back once.
4. Tap five pins in a row. Does the card stay, and is the next pin always free?
5. Pull the walking card up and down, slowly and with a flick. Does it stay under your finger?
6. Drag a stop to another place in the list.
7. "Pick a place" and the search, with the keyboard up. Then write a message, a comment, an event and a list's name.
8. Tap the list's handle and swipe on at once.
9. Walk two stops of a real walk: "I'm here" in sunlight, then "Walk to …", then Finish.
10. Switch on "Reduce motion" on the phone and do 1, 4 and 9 again.

## 9. Left as it is

- A stop's name runs off the map's right edge on 21 of 54 walks on a phone, as it does live: a name always stands to the right of its pin. Six of them are cut by 5 to 40 px more now, because no stop lies under the map's buttons any more.
- On phones the list and the editor cover the map while they're pulled up, so the thread plays when the map comes back into sight. That's a question of layout.
- "Search this area" on a walk's page and in the editor brings only park names and can cost up to four searches (about $0.13).
- At 200% text a walk's heart needs a short scroll on a phone, and on the smallest phones a long word breaks on the walking card. Both are the same live.
- After Safari's own Forward, a swipe back still goes over bare ground. Every other way back shows the page.
- A suggestion you save keeps its stops' names and addresses from Google, as your own walks do (row 4 of PROGRESS).
- A guest whose session the server won't renew is told a walk is deleted while its row stays there. Nothing can reach that row any more. That's on purpose, and older than this work.

## 10. What waits for you

1. **A release:** all of `feat/motion`, which also holds the other session's mends of Op 102 and 103, or the most urgent mends alone.
2. **The prototype of the neighborhood moment:** [the lab](../research/2026-12-21-motion/prototypes/index.html), "A neighborhood joins Your Boston" in its menu; my pick there is "Your walk draws itself". Built only after your yes.
3. **A real iPhone,** section 8.

**If it's released:** no database change, no new switch and no new library come with it. **Undo** is the release before it, as always ([how](../architecture/deploy-and-rollback.md)). A suggested walk saved in the meantime still shows and opens there (tried with the live code).
