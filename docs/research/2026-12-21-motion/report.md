# Motion Design Research and Implementation Report

ontheway, 22 December 2026. Research, prototypes and specifications. **No product code was changed.**

## The short version

**ontheway isn't slow. It's silent, and in nine places its movement is broken.** Mend those first, let every touch answer, and keep the drawn line for the moments when a walk really changes.

What we found:

1. **More than half of the controls don't answer a finger.** 28 of the 53 kinds we pressed do nothing, and that includes every walk card. Speed isn't the problem: even on a processor slowed four times, the next frame after a tap is painted within 32 to 88 ms.
2. **The most common path has the worst faults.** Open a walk from further down the list, and for a moment you see nothing but the map; then the page drops in from above. And All walks doesn't bring you back to where you were: open the 36th walk of 54, and you return to the first ones. A friend who opens your link has it worse: the walk's name is above the top of their screen. And tap Add to walk on a place, and the editor opens over almost the whole map.
3. **The live map is thrown away and redrawn for small things**: a heart, a filter, one edit. So the line of your walk, the best material we have, can't show what you just did.
4. **A keyboard loses its place** after 13 of 25 actions, opening a walk among them: nothing on the screen has the focus any more. A screen reader probably loses its place too; we didn't try one.
5. **The rare moments are already good.** The logo, the replay, the photos and the arrival note need nothing. The finish needs less.

**Mends for seven of the nine faults, and for half of an eighth, are written and tried.** They're ready as [a patch](tools/phase-0.patch) for the version that went live on 22 December. In a throwaway copy of that version the app's own tests pass, apart from six that fail there without the patch too. Nothing is applied: this phase changes no product code.

What we recommend is one motion language with four levels:

| | When | How long |
| --- | --- | --- |
| **Answer** | Every touch, in place | 100 to 160 ms |
| **Carry** | You go somewhere: the one thing you were looking at comes along | 200 to 340 |
| **Join** | Your walk changes: its line runs on, bends or pulls straight | 280 to 420 |
| **Keep** | A walk finished, a new neighborhood. Rare, and once | 900 |

A movement that is none of these four isn't built. The question we asked of each one wasn't "is it pretty the first time?" but "would you still like it on a cold corner in February?"

**Try it before you read on.** Open [prototypes/index.html](prototypes/index.html) in a browser. Each scene puts today's app beside the new version, and you can slow it down. Start with these four:

- [Adding a stop](prototypes/index.html#add/today+thread): the line fetches it
- [Choosing a place](prototypes/index.html#pins/today+step): hop from pin to pin
- [Opening a walk](prototypes/index.html#open/today+carry): its page and its name come along
- [Finishing](prototypes/index.html#finish/today+short): one line, and you're free to go

**We need six decisions from you.** They're [at the end](#what-we-need-from-you). The first is whether to start by mending the faults.

## Where everything is

| | |
| --- | --- |
| This report | What we found, what we recommend, and why |
| [decisions.md](decisions.md) | 151 interactions, one line each: 70 move, 45 only answer, 35 stay still, and one is a buzz |
| [specifications.md](specifications.md) | Part III: how to build each of the 18 movements |
| [inventory.md](inventory.md) | How the app moves today, measured |
| [references.md](references.md) | Products and research, with links, and how sure we are of each |
| [prototypes/](prototypes/index.html) | 15 interactive scenes, 51 versions |
| [storyboards/](storyboards/) | The same scenes, frame by frame |
| [evidence/](evidence/), [tools/](tools/) | The measurements, the scripts that made them, and the mends we tried |

---

# Part I. Research

## How we worked

One researcher and designer, then one independent reviewer. We recorded the running app on made-up data, frame by frame; read its code; stepped through recordings of other products on Mobbin; read the research on animation; built five complete directions, chose one, and tested the result in Chromium and in Safari on an iPhone simulator. After the review we corrected the prototypes and [three headline facts](#independent-design-review), wrote mends for the faults and tried them on the running app.

We keep three things apart throughout: what we **measured**, what a **source** says, and what is only **our view**.

## How ontheway moves today

The [full audit](inventory.md) lists every movement with its time, curve and verdict. In short:

**Good, and staying as it is.** The logo that draws while the app loads and never makes you wait. The replay. Photos that open from their thumbnail and go home to it. The arrival note with its Undo. The ring that stays on a place you closed. Stops that make room while you drag. One set of lengths and curves, with a test that guards it.

**Broken.** Nine faults, not matters of taste:

| | What happens | Mended by |
| --- | --- | --- |
| 1 | Opening a walk from the list: for 47 of the 54 walks its name starts or flies off the screen ([all 54](evidence/opening-walks.txt)), and in 12 of the 13 we filmed there is nothing to read for 50 to 170 ms. From the 36th card the page starts 2,475 px too high and drops in over an empty map. The first four take about half a second to settle, not 280 ms | M1 |
| 2 | All walks loses your place in the list, in Chromium and in Safari: from the 36th walk you land at the first ones. On an iPhone the browser's Back and the swipe mostly do it too | M1, one line, together with M2 |
| 3 | The place card's way out never plays: it's gone after 58 to 72 ms. On an iPhone it couldn't play at all, the way it's written | M2 |
| 4 | Going from one place to the next takes two taps | M2 |
| 5 | A heart, a filter or an edit makes the live map throw away its lines and move. Going back throws away the view you had | M3 for the camera; M8 for the lines |
| 6 | The walking sheet ignores a finger that lands while it moves | M5 |
| 7 | Start walk: the card jumps most of the way up the screen, then falls to its strip. For a moment the live map has no height at all; our stand-in for Google's zoomed out until you could see the whole country, and back | M21, a few lines |
| 8 | On a walk's page, opening a leg's Options throws the whole page up or down, by up to 402 px, and slides it back. Cancel after an edit does it too: the card leaves the top of the screen and falls back in | M1, three lines |
| 9 | Eight more ways leave you in the wrong place. A friend's link opens too far down, with the walk's name above the top of the screen. A suggested walk, a reload in the middle of a walk and coming back from directions leave the page over the whole map. Add to walk opens the editor over almost all of it; Cancel then folds the list down to its bar, and so does deleting a walk. On a wide screen, choosing a stop throws the panel to its top | M1, M2 |

![Opening the 36th walk today, frame by frame](evidence/try-open-today.jpg)

![The same with our mend](evidence/try-open-carry.jpg)

![Add to walk on a place, then Cancel: today, and with our mend](evidence/try-editor.jpg)

All but 4 and half of 5 have a mend, tried alone and all together: on the running app in Chromium, its script changed on the way to the browser ([record](evidence/try-fixes.txt)), and by hand in Apple's iPhone simulator ([by hand](evidence/safari-by-hand.txt), [frame by frame](evidence/safari-fixes.txt)). Only 5 wasn't tried there, because it needs the live map. None has been on a real phone.

**And one you don't see.** After 13 of the 25 actions we tried with a keyboard, [nothing has the focus](evidence/focus.txt). A screen reader probably isn't told what has changed, or where it is, either; we didn't try one. The specifications say [where it should go](specifications.md#where-the-focus-goes) each time.

**And a small one.** Tap Map from deep in the list and, in Chromium, it stops 33 px too low ([73 times of 76](evidence/map-tab.txt)). Phase 0 doesn't change that. [The cure](specifications.md#m1-opening-a-walk-and-coming-back) is four more lines, and works only on top of it.

**Silent.** 28 kinds of control, [listed one by one](evidence/press-recipe.txt). The browser's own grey flash is switched off, so nothing at all says "I felt that".

**At odds with itself.** Closing a photo sends it home; closing a friend's walk forgets where it came from. The same line draws on three different curves. The Feed and Your Boston perform their arrival on every visit.

## What people do most

The brief asks for this before anything else, and it decided most of what follows. **These numbers are our estimates**, from walking through the journeys ourselves. ontheway does count larger moments, such as a walk opened, started or ended, but not touches like these. We didn't look at the live counts: that is people's data and needs your yes. "A visit" is a few minutes spent choosing a walk.

| | How often (estimate) | So |
| --- | --- | --- |
| **Level A: every visit** | | |
| Touching any control | 30 to 60 a visit | Answer within 100 ms. Nothing travels |
| Choosing a place on the map | 5 to 15 | The pin, 160. The map holds still |
| Opening a place's card | 3 to 10 | It rises once; after that only its words change |
| Opening a walk, and going back | 3 to 8 each | The most repaired journey: M1 |
| Moving a sheet | 5 to 15 | Your finger decides. No animation of ours |
| Changing tab | 3 to 8 | The tab answers on touch. The page doesn't move |
| Filters | 0 to 6 | Colour, and only the numbers that changed |
| Searching | 0 to 3, many letters each | Still |
| Going through the Feed | 0 to 20 cards | Still, until you open one |
| Saving a walk | 0 to 2 | Colour, on the heart and on the map |
| **Level B: a few times a walk** | | |
| Adding, removing or moving a stop | 0 to 8, in bursts | The line shows it. It must survive interruption |
| Taking a suggestion | 1 to 3 | It joins the line |
| Sending a message | 0 to 10, in bursts | 200 ms, and always the truth |
| Setting off | 1 | One look at the first stretch |
| Arriving | 3 to 5 | Green, once |
| Finishing a walk | 1 | Under a second |
| Sharing | 0 to 1 | A sheet that leaves the way it came |
| **Level C: a few times a year** | | |
| A new neighborhood | perhaps 10 or 15, ever | The walk that took you there, drawn once |
| Saving for the first time | once, ever | A keepsake that shows where it went |
| Replaying a memory | now and then | Leave it as it is |
| Something kind from a friend | now and then | Words. The feeling is theirs, not ours |

We moved two things. **Finishing a walk is Level B**, not C: the people we want do it weekly, so it must be short. **Messages come in bursts**, so sending one has to be as quiet as a Level A touch.

## What the best do

From the [fifty or so products and moments](references.md) we looked at, and what each changed here:

- **The order is fixed: what you touched, its words, the map, the pictures.** In Google Maps the slowest things come last and never push the fast ones ([recording](https://mobbin.com/flows/e21c1d3a-c0d0-4d9d-82bd-43f537c9ae5a?tab=video)). It's the order of M2.
- **True first, then explained.** Apple Mail files a message at once; the little copy that flies to its folder arrives half a second later ([recording](https://mobbin.com/screens/8cd0c3e3-3ab9-483a-9fc2-ad82faf632fc)). It's our rule for everything except a server's answer.
- **Only what changed moves.** Waymo crosses one digit. Linear changes one chip. Hence M6.
- **The map never goes away.** In Airbnb a card floats over a map you can still use ([stills](https://mobbin.com/flows/dff79bde-66c5-40bb-90fa-8fa5da4dff20)), so ten places take ten taps. By our sums ours take nineteen: one for the first, two for each one after it. Hence M2.
- **Teach once.** Beli celebrates the first ranking and no other ([stills](https://mobbin.com/flows/4be3f8ea-8599-4969-b76c-79b8ed17c618)). Hence the first-save keepsake.
- **It's shorter than you'd think.** Where we could measure, good sheets are 90% done within 300 to 400 ms, and small things within 150 to 250. Celebrations ran from 800 to 2,600.

And what we turned down: Strava's orange wave (2.5 s, and it has nothing to do with *your* run), slot-machine numbers, falling hearts, chips that pop, a button that appears only after the drawing has finished.

## Ten rules

Those marked ● rest on research or platform guidance ([sources](references.md#reading)). The rest are our view.

1. **Mend before you add.** ● Being hard to use made a product look worse; looking good didn't make it seem easier ([Tuch and others, 2012](https://research.google/pubs/is-beautiful-really-usable-toward-understanding-the-relation-between-usability-aesthetics-and-affect-in-hci/)).
2. **True first; movement explains it afterwards.** ● ([Phosphor, 2006](https://www.microsoft.com/en-us/research/?p=145436))
3. **Answer within a tenth of a second.** ● ([Nielsen](https://www.nngroup.com/articles/website-response-times/))
4. **The finger always wins.** ● Anything can be caught, turned round or left ([Apple](https://developer.apple.com/videos/play/wwdc2018/803/)).
5. **One thing comes along.** ● Continuity helps people keep their bearings ([Bederson and Boltman, 1999](https://drum.lib.umd.edu/handle/1903/984)). Two travelling things compete.
6. **The line is your walk's real shape in its real place, or it isn't drawn.**
7. **Often means quiet. Rare may be lovely.** ● Apple says to add none to what people do constantly ([guidance](https://developer.apple.com/design/human-interface-guidelines/motion)). How fast it wears off, nobody we found has measured.
8. **Never act out a result we don't have.** No tick before the server's yes, no waiting we made up.
9. **Nothing is said by movement alone.** ● Words and the end state carry it ([Tversky and others, 2002](https://hci.stanford.edu/courses/cs448b/papers/Tversky_AnimationFacilitate_IJHCS02.pdf); [WCAG](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html)).
10. **The way out is shorter than the way in.**

From outside software came one that shaped the whole thing: **beads on a string**. Change the order of the beads and the string never lets go of the others. Our first prototype dropped the whole line and picked it up again, and for a third of a second it showed a walk that doesn't exist.

## The seven hypotheses

We looked for evidence against each one. ontheway's own goal is a second walk within 30 days of the first. **We found nothing to show that movement helps with that, or with engagement, and we don't claim it.** How to test them is under [User testing](#user-testing).

**H1. Everyday craftsmanship.** *Small, repeated touches shape how well made a product feels more than rare, elaborate animations.*
For: arithmetic. There are 30 to 60 touches in a visit and one finish in a walk; and faults on a common path make the whole look worse (Tuch). Against: people judge an experience by its peak and its end far more than by its length ([2022 meta-analysis](https://doi.org/10.1016/j.obhdp.2022.104149), r = .58), which speaks for the rare moments. Nothing we found compares the two.
**Our reading: half right.** Everyday touches decide whether it feels *broken*; the finish decides what you *remember*. Do both, in that order.

**H2. Spatial continuity.** *Coordinating map, pin and card reduces disorientation.*
For: the best evidence of the seven. Animated changes of view help people rebuild a space without costing them time (Bederson and Boltman; [Shanmugasundaram and Irani, 2008](https://hci.cs.umanitoba.ca/publications/details/the-effect-of-animated-transitions-in-zooming-interfaces); [Heer and Robertson, 2007](https://idl.uw.edu/papers/animated-transitions)). Against: those are laboratory tasks on large screens; animation often teaches no better than a good picture (Tversky); and large moving surfaces are what makes people queasy ([WebKit](https://webkit.org/blog/7551/responsive-design-for-motion/)).
**Our reading: supported, with a twist.** Coordinating doesn't mean moving everything. Mostly the map should hold still.

**H3. Agency.** *Immediate, proportionate feedback makes the app feel responsive to your intentions.*
For: the tenth-of-a-second rule, and Apple's advice to fix latency first. In our own test a tab lit up 55 ms sooner with no change in real speed. Against: that is a measurement of screens, not of feelings, and an answer that comes before it's true misleads.
**Our reading: adopt it**, with rule 8 attached.

**H4. Journey construction.** *Animating how stops join makes planning feel like building an experience.*
For: people value what they've put together themselves, if they finish it ([Norton, Mochon and Ariely, 2012](https://dash.harvard.edu/handle/1/12136084)). Against: that is about building, not about movement. A quicker form might be loved just as much.
**Our reading: a bet.** What we do expect is useful: you see what your edit did to the walk.

**H5. Emotional ownership.** *Showing genuine progress in Your Boston strengthens the bond with your own city history.*
For: the same two findings, peaks and things you made. Against: a well-known claim that touching a thing makes you feel you own it [wasn't clearly repeated](https://br.ci.ritsumei.ac.jp/HumanInterface2024mitsuda_postprint.pdf) in 2024, and we found no study of personal maps.
**Our reading: a bet, kept small.** Once per neighborhood, and never claiming more than you walked.

**H6. Restraint.** *What impresses at first irritates when repeated.*
For: everybody says so, Apple included, and we felt it by the tenth pin. Against: **we found no study that follows people for weeks.** Google reports that bolder movement tested well ([Material 3 Expressive](https://design.google/library/expressive-material-design-google-research)), though that is a maker's own research, on first impressions.
**Our reading: assumed, not proven.** It's cheap to test and cheap to undo.

**H7. Brand recognition.** *A coherent language drawn from the City Thread makes ontheway more recognisable.*
For: the line is already in the logo, the opening, the finish and the replay. Against: lines that draw themselves are common, and we found no test of movement as a mark of identity.
**Our reading: plausible only if the line is *yours*.** Any app can draw a line. Only this one can draw the walk you just made.

---

# Part II. Creative development

## Four directions

We built each as a complete language and played the same three moments in all of them: touching a place, adding it to the walk, saving the walk. [Compare them live](prototypes/index.html#language).

**Thread.** *Everything joins.* A line runs to whatever you touch: from your last stop to the pin, from the pin to its card. When you save, the walk is re-drawn in rose from start to end. It tells the story of the product better than anything else we made, and it tells it every single time. By the tenth pin you are waiting for a line. This is the brief's City Thread, taken all the way.

**Quiet hand.** *Everything answers, nothing travels.* Colour and size, 100 to 160 ms, and you're there. Nothing to tire of and nothing to go wrong. Also nothing that says ontheway: put another logo on it and it's any good app. This is the brief's Quiet Precision.

**Cartographer's table.** *Everything has weight.* Our own alternative. Pins are lifted and pressed in, cards are dealt onto the map a little askew, the string twangs when a stop is added. It's the most charming, and the first people will show a friend. It's also slow to settle, and after a day the charm is what's in the way.

**Living city.** *The city notices you.* Streets light up around your touch. Beautiful at night. It makes the map harder to read exactly where you're looking, it can't be drawn cheaply on Google's map, and it never quite stops. We'd drop it. This is the brief's third idea.

![Adding a stop, in all five languages](storyboards/2-directions-add.jpg)

Also: [touching a place](storyboards/1-directions-select.jpg) and [saving the walk](storyboards/3-directions-keep.jpg).

| | Thread | Quiet hand | Cartographer's table | Living city | **Answer, carry, join, keep** |
| --- | --- | --- | --- | --- | --- |
| Is it ours? | Yes | No | Yes | Yes | Yes, where it matters |
| The tenth pin | You wait | Fine | You wait | Too much | Fine |
| Shows what an edit did | Very well | No | Well | Badly | Very well |
| Outdoors, one-handed | Fair | Best | Fair | Poor | Best |
| For people who avoid movement | Hard | Easy | Hard | Hardest | Easy |
| Battery | Fair | Best | Fair | Poor | Good |
| On Google's map | Possible | Easy | Possible | Not cheaply | Possible |

These are our judgements after playing with all five, not test results.

## The one we recommend

**Answer, carry, join, keep.** Quiet Hand for everything you do often, Thread for the moments when a walk really changes. So it is one consistent foundation with levels above it, not a different language on each screen.

What makes it recognisable without repeating itself is a single rule: **the line moves only when your walk does.** Touch a place and the line stays still. Add it and the line goes to fetch it. Because it doesn't happen on every tap, it means something when it does.

- *Choosing a place* is a pin growing from its own number, under your finger.
- *Adding a stop* is the line running on, or bending out to fetch it.
- *Changing the order* is a string that lets go of one bead.
- *Accepting a friend's idea* is their picture leaving the conversation and becoming a number on the walk.
- *Finishing* is the walk drawn as you walked it, in under a second.
- *A new neighborhood* is the walk that took you there, drawn once, with the neighborhood's picture set down beside it.

## Storyboards

Every scene, frame by frame, today's app above and the new version below, some with Less motion:

[Choosing a place](storyboards/pins.jpg) · [the next one](storyboards/pins-next.jpg) · [opening a walk](storyboards/open.jpg) · [going back](storyboards/open-back.jpg) · [filters](storyboards/filters.jpg) · [tabs](storyboards/tabs.jpg) · [pressing](storyboards/press.jpg) · [the sheet](storyboards/sheet.jpg) · [saving](storyboards/save.jpg) · [adding](storyboards/add.jpg) · [adding in between](storyboards/add-between.jpg) · [removing](storyboards/remove.jpg) · [reordering](storyboards/reorder.jpg) · [a friend's idea](storyboards/suggest.jpg) · [when it fails](storyboards/suggest-fails.jpg) · [arriving](storyboards/arrive.jpg) · [a friend's walk](storyboards/post.jpg) · [closing it](storyboards/post-close.jpg) · [finishing](storyboards/finish.jpg) · [a new neighborhood](storyboards/discover.jpg)

## The prototypes

[15 scenes](prototypes/index.html), each with today's behaviour, the recommended version and one to three alternatives. You can change speed, length and curve, scrub through a movement, switch to night or to Less motion, and touch most of it. It opens from the file, needs no network and asks Google for nothing.

They use ontheway's own data and drawings. Three things aren't real: drawings stand in for Google's photos and map; the camera zooms more smoothly than our map may be able to; and every phone is 390 px wide, however small it looks, so nothing here shows how a narrow phone would lay things out.

---

# Part III. Implementation specifications

**[specifications.md](specifications.md)** has the 18 movements, each with its screen, trigger, today's problem, timeline, curves, properties, interruption, build, Less motion, performance, files and a "Done when" list.

## The motion system

Against the brief's own ranges:

| Category | Brief | We say | Curve | Moves by | If interrupted | Less motion |
| --- | --- | --- | --- | --- | --- | --- |
| Immediate feedback | 70–120 | **100** on, 160 off | `ease` for colour, `--ease-out` for scale | Scale .97, .94, .985; 6% darker | Turns round | No scale; still darker |
| Micro-interactions | 120–220 | **100 to 160** | `--ease-out` | 7 or 8 px; small things from .6 to .86 | Starts from what's on screen | At once |
| Small state changes | – | **150 to 200** | `ease`, `--ease-out` | Opacity, 8 px | The same | 160 fade |
| Cards and sheets | 200–350 | **340** in, **200** out | `--ease-drawer` | Their own height | Caught, or turned round | 160 fade |
| Between screens | 250–450 | **340** there; back at once, or **200** for a picture going home; tabs **0** | `--ease-drawer` | One thing travels; the rest fades | Turned round | 160 fade |
| The line | – | **280 to 420** | `--ease-thread` | The walk's own shape | Starts from the shape on screen | At once |
| Kept moments | longer | **900** | `--ease-thread` | Drawing | Finishes behind you | At once |

The brief's ranges hold up, at their short end. Two we'd change: **tabs shouldn't animate at all**, because they're used all day, and **"longer" should mean 900 ms**, not two seconds.

**Springs:** one, for letting go of a sheet or a photo. It starts at your finger's speed, takes 200 to 420 ms depending on the distance, and doesn't swing past its mark.

**When people repeat, turn back, interrupt, leave or change their mind:** [what happens each time, and sixteen rules for whoever builds it](specifications.md#when-people-dont-wait). Each rule was broken at least once, in the lab or on the running app.

## Accessibility

| | |
| --- | --- |
| Removed with Less motion | Lines drawing, things travelling, scaling, rising, digits sliding, the camera's glide |
| Replaced with a 160 ms fade | Cards, sheets, pages, a new row |
| Kept | Colour, words, the finger leading what it drags, and waiting for a true answer |

- Nothing is said by movement or colour alone. Every state has its word: Saved, Sent, Friends, stop 3.
- Focus moves at once, never after an animation, and [never gets lost](specifications.md#where-the-focus-goes), as it does today. A key press never starts an animation.
- The map's stops become real buttons. Today a keyboard or VoiceOver probably can't reach them: [Google's guide](https://developers.google.com/maps/documentation/javascript/examples/marker-accessibility) asks for a setting that ours lack. There's a [one-word fix](specifications.md#the-map) if the rest has to wait.
- Joining, saving and arriving are said aloud, once.
- Nothing flashes. One existing cue comes close, and [M21](specifications.md#m21-setting-off-and-finding-your-way) calms it.
- Words stay readable while a control is pressed: 4.5 to 1 or better, by day and at night ([checked on 53 kinds](evidence/press-recipe.txt)). Our first recipe failed this; the review found it.
- Balance trouble isn't rare: 35% of US adults over 40 in [one national sample](https://pubmed.ncbi.nlm.nih.gov/19468085). So the calm version isn't an afterthought: every prototype has it, and it has its own checks.

## What would change in DESIGN.md

| Rule today | It would say |
| --- | --- |
| Presses scale to .97 over 160 ms | 100 on, 160 off: .97 for buttons, .94 for small things, .985 for cards, a tint for rows |
| Lengths come from the tokens | Three more: answer 100, map 420, moment 900 |
| The thread belongs to a walk when it's made, finished or retold | …and when it really changes: 280 to 340 |
| Rows slide over 280 | Over 200 |
| Opening a walk carries its title | …and the sheet, without leaving the screen. The card you left is tinted when you return |
| Shared walks rise 8 px after loading | Once, not on every switch |
| Active walking gets none of this | …except the stretch you've just walked, which turns green once |
| (new) | Answer, carry, join, keep. A movement that is none of these isn't built |

Everything else stands, including "no points, streaks or percentages" and "nothing people see many times a day draws itself".

---

# Part IV. Prioritisation

## The opportunity matrix

**How it's scored.** Ten questions from the brief, each from 1 to 5. Six count for a movement, and usability counts double; four count against. The scores are our judgements. To make them open to argument, they sit in [tools/matrix.mjs](tools/matrix.mjs): change one and run it again.

`often + answers + 2 × usable + feeling + ours + buildable − costs − complex − access − irritates`

| Question | 1 | 3 | 5 |
| --- | --- | --- | --- |
| Often | Once or twice a year | A few times a walk | Many times a visit |
| Answers: makes it feel quicker | Not at all | Somewhat | It's the whole point |
| Usable: helps you do or find something | Not at all | Clearly | Mends something broken |
| Feeling | None | Pleasant | You'd mention it |
| Ours | Any app has it | A touch of ontheway | Only ontheway could |
| Buildable today | Research needed | Known, with work | Known and easy |
| Costs: speed, battery | Nothing | Noticeable on an old phone | Constant work |
| Complex to build and keep | A few lines | One component | Several parts of the app |
| Access: risk for some people | None | Needs care | Hard to make safe |
| Irritates by the fortieth time | Never | Some people | Most people |

| | Spec | Often | Answers | Usable | Feeling | Ours | Buildable | Costs | Complex | Access | Irritates | Score | Place if the weights change |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Finish: one line performs | M13 | 2 | 3 | 4 | 5 | 5 | 5 | 1 | 1 | 1 | 1 | **24** | 1 |
| Saving: the walk is rose at once, the map holds still | M3 | 3 | 3 | 5 | 4 | 4 | 4 | 1 | 2 | 1 | 1 | **23** | 2 |
| Every control answers | M4 | 5 | 5 | 4 | 2 | 2 | 5 | 1 | 2 | 1 | 1 | **22** | 2 to 6 |
| Opening a walk and coming back | M1 | 5 | 4 | 5 | 3 | 3 | 4 | 2 | 3 | 2 | 1 | **21** | 4 to 6 |
| The line joins, bends, pulls straight, lets go of one stop | M8 | 3 | 3 | 5 | 4 | 5 | 3 | 2 | 4 | 1 | 1 | **20** | 3 to 10 |
| Choosing a place; the card stays | M2 | 5 | 4 | 5 | 2 | 3 | 3 | 1 | 4 | 2 | 1 | **19** | 6 to 14 |
| A friend’s idea travels into the walk | M10 | 2 | 3 | 4 | 5 | 4 | 4 | 1 | 3 | 2 | 1 | **19** | 4 to 10 |
| Setting off and arriving without the jump | M21 | 2 | 2 | 5 | 3 | 3 | 4 | 1 | 2 | 1 | 1 | **19** | 4 to 9 |
| Filters: colour, and only the numbers that changed | M6 | 5 | 4 | 3 | 1 | 1 | 5 | 1 | 1 | 1 | 1 | **18** | 4 to 17 |
| Your start becomes stop 1 | M16 | 3 | 2 | 4 | 3 | 4 | 3 | 1 | 2 | 1 | 1 | **18** | 6 to 9 |
| Your Boston is still on ordinary visits | M14 | 4 | 2 | 3 | 2 | 2 | 5 | 1 | 1 | 1 | 1 | **17** | 6 to 12 |
| New suggestions take the old ones’ place | M17 | 3 | 3 | 4 | 2 | 2 | 4 | 1 | 2 | 1 | 1 | **17** | 10 to 14 |
| Pictures arrive over their sketch, once | M18 | 5 | 3 | 2 | 2 | 2 | 5 | 1 | 1 | 1 | 1 | **17** | 5 to 12 |
| The sheet can be caught | M5 | 3 | 4 | 4 | 2 | 1 | 4 | 1 | 3 | 1 | 1 | **16** | 14 to 19 |
| Tabs answer on touch | M7 | 5 | 4 | 2 | 1 | 1 | 5 | 1 | 1 | 1 | 1 | **16** | 9 to 20 |
| A friend’s walk: there and back | M1 | 4 | 2 | 3 | 3 | 2 | 4 | 1 | 2 | 1 | 1 | **16** | 12 to 14 |
| First save: the keepsake | M3 | 1 | 1 | 3 | 4 | 5 | 4 | 1 | 2 | 1 | 1 | **16** | 7 to 14 |
| Arriving: the stretch turns green | M11 | 3 | 2 | 3 | 3 | 4 | 4 | 2 | 2 | 1 | 2 | **15** | 11 to 19 |
| Search: the place you pick lands on the map | M15 | 4 | 3 | 3 | 1 | 2 | 4 | 1 | 2 | 1 | 1 | **15** | 17 to 20 |
| A new neighborhood: your walk drawn once, its picture beside it | M14 | 1 | 1 | 2 | 4 | 4 | 4 | 1 | 2 | 1 | 1 | **13** | 12 to 20 |
| Sheets leave the way they came | M19 | 3 | 2 | 2 | 1 | 1 | 5 | 1 | 1 | 1 | 1 | **12** | 19 to 23 |
| A thread from the pin to its card | advised against | 5 | 2 | 2 | 3 | 4 | 3 | 2 | 3 | 1 | 4 | **11** | 20 to 24 |
| The small streets around a new walk, inked in | advised against | 1 | 1 | 2 | 5 | 5 | 2 | 2 | 4 | 1 | 1 | **10** | 17 to 23 |
| Photos follow the finger from one to the next | advised against | 2 | 3 | 3 | 2 | 1 | 3 | 2 | 3 | 2 | 1 | **9** | 24 to 25 |
| A mark that slides along the tab bar | advised against | 5 | 2 | 1 | 2 | 1 | 4 | 1 | 2 | 1 | 3 | **9** | 22 to 24 |
| Numbers that count up | advised against | 4 | 1 | 1 | 2 | 1 | 5 | 1 | 1 | 2 | 4 | **7** | 25 to 27 |
| Lists that arrive one after another | advised against | 5 | 1 | 1 | 2 | 1 | 5 | 2 | 1 | 2 | 5 | **6** | 27 to 28 |
| The replay plays by itself after every walk | advised against | 2 | 1 | 1 | 4 | 3 | 5 | 3 | 1 | 3 | 5 | **5** | 24 to 28 |
| Streets that light up as you go (Living city) | advised against | 5 | 2 | 1 | 4 | 4 | 1 | 5 | 5 | 4 | 4 | **0** | 29 |

**How sure is the order?** We ran it with four sets of weights: ours, all equal, feeling and identity doubled, costs doubled. Four are always among the first eight: **finishing, saving, every control answers, and opening a walk.** The middle of the table moves a lot, so don't read much into two or three points.

After the review we changed five scores in three rows, and scored the new neighborhood afresh, because what we propose there is different now. The [tool](tools/matrix.mjs) says why.

Three rules stand above the score:

- **Faults come first**, wherever the table puts them. They aren't opportunities.
- **What would irritate most people on an everyday touch is out**, whatever it scores. The thread from a pin to its card (11) is one point short of something we recommend, and it would play on every tap.
- **A signature moment may be raised if it's truly ours.** That is why a new neighborhood (13) stays: it's rare, and it draws the walk you took. The brief allows for exactly this.

## What to build, by kind

**The everyday touches that matter most:** every control answers (M4), opening a walk and coming back (M1), choosing a place (M2), saving (M3), filters (M6), tabs (M7), the sheet in your hand (M5).

**The signature:** the line joins, bends and pulls straight (M8); a finish drawn as you walked it (M13); a friend's idea becomes a stop (M10); a new neighborhood's walk, drawn once (M14); the first save, kept (M3).

**Quick wins.** Small, and each can go out alone:

- One line so that you come back to your place in the list (M1). It has to go out with the place card's way out (M2), which brings back the page under the card
- Three lines so that Options and Cancel stop throwing the page (M1)
- A few lines so that Start walk goes straight to its strip (M21)
- Tabs that light up on touch (M7)
- Pictures that fade in over their sketch (M18)
- Your Boston and the Feed stop performing on every visit (M14, M1). This is deleting code
- The finish loses its three layers of entrance and its blur (M13). Also mostly deleting
- The heart fills instead of bursting (M3)

**Ambitious:** a map layer that keeps its lines and stops (M2, M8). Most of the good ideas stand on it.

## What we turned down

Those with a link can be played in the lab.

| Idea | Why not |
| --- | --- |
| [The number flies from pin to card](prototypes/index.html#pins/step+number) | Clear once, busy by the tenth place |
| [A thread from the pin to its card](prototypes/index.html#pins/step+tether) | Pretty in a still. A second thing to look at on every tap |
| [The card grows into the page](prototypes/index.html#open/carry+grow) | Handsome with one card, heavy in a list of 54, and it hides the map |
| [Chips that pop](prototypes/index.html#filters/tint+pop) | Tiring by the third tap |
| [Pages that slide or fade between tabs](prototypes/index.html#tabs/touch+fade) | 200 ms of waiting on every visit, for ever |
| [A mark that travels along the tab bar](prototypes/index.html#tabs/touch+travel) | A second thing to watch while the whole page changes |
| [Springy sheets](prototypes/index.html#sheet/caught+bounce) | A map that wobbles |
| [The line follows every step of a drag](prototypes/index.html#reorder/thread+live) | Pulls your eye off your thumb |
| [A suggestion that joins before the server says yes](prototypes/index.html#suggest/travel+hopeful) | The day the server says no, it was a lie |
| [Cheering when you arrive](prototypes/index.html#arrive/green+cheer) | Nice at the first stop, in the way at the third |
| [A replay after every walk](prototypes/index.html#finish/short+auto) | You're outside, it's cold, and you can't get past it |
| [The small streets around your walk, inked in](prototypes/index.html#discover/line+ink) | The prettiest scene in the lab, and not true: it colours streets as far as 320 m from where you walked. The review caught it |
| [Filling in a whole neighborhood](prototypes/index.html#discover/line+outline) | Says you've done Back Bay when you've walked four of its streets |
| A saved line that fades from blue to rose | Half-way it is purple, which is none of our colours. It changes at once |
| Photos that follow your finger from one to the next | A lot of work for a viewer that already does its job |
| Numbers that count up | Can't be read while they spin |
| Lists that arrive one after another | Research says it hardly helps ([Chevalier and others, 2014](https://hal.science/hal-01054408v1)), and it slows every visit |
| Ripples, particles, confetti, shaking | Someone else's signature, or a scolding |

**On the replay**, the brief asked us to compare four ways:

| | How often it plays | What it does for you | For people who avoid movement | Who decides |
| --- | --- | --- | --- | --- |
| Full replay, by itself | Every walk | Strong once | Poor | We do |
| A short one, by itself | Every walk | Weaker, and still in the way | Poor | We do |
| Only if you ask | When you want it | Strong every time | Good | You do |
| **Your walk drawn in under a second, then the replay if you ask** | Every walk; the replay when you want it | A proper ending, then the story | Good | You do |

## Phases

| | What | Why now | Size |
| --- | --- | --- | --- |
| **0. Mend** | Opening a walk and coming back (M1); the place card's way out (M2); the map holds still for a heart, and keeps your view after Back (M3); a moving card can be caught (M5); setting off (M21) | Faults on the most used path. Nothing new should be built on top of them. It's [written and tried](tools/phase-0.patch), except for the location dot in M21 | One medium, four small |
| **1. Answer** | M4, M7, M6, M18, M15, M19; saving's heart and colour (M3); a friend's walk (M1); Me stands still (M14); the card that stays while you go from place to place (M2); pulling the card up from its strip (M5) | Felt in every visit, and nearly all of it can go out piece by piece. The card that stays waits for your answer to question 3 | One large, two medium, eight small |
| **2. Join** | M8, M16, M17, M10 | The signature. It needs a map that keeps its lines | One large, two medium, one small |
| **3. Keep** | M13, M11, a new neighborhood's moment (M14), the first save's keepsake (M3) | Rare moments, once the everyday ones are right | Two medium, two small |

"Large" means it touches several parts of the app and needs its own tests, not that it's risky. M13's deletions can go out with phase 1.

---

# Part V. Validation

## Independent design review

The reviewer was a second AI agent, not a person. It worked apart from us, from the brief and this folder: it played every scene, attacked the lab with 90 runs of random fast clicks, checked our claims against the evidence and read the app's code.

**Its verdict:** careful, mostly honest, and right on the main call, which is to mend first. But two movements in the lab weren't how the app works, the recipe for pressed buttons broke our own rules, and three headline facts were wrong or too strong.

| It found | What we did |
| --- | --- |
| **The press recipe wasn't proven.** The tab bar jumped instead of easing, and pressed words fell to about 2.5 to 1 | Rewrote it and looked at every kind of control by day, at night and with Less motion. No control is silent, none jumps, no words fall under 4.5 to 1 (M4) |
| **"Starting a walk re-frames the map seven times"** counted the page loading | Measured again: twice. Looking closer we found the real fault, the card that jumps up and falls (fault 7) |
| **Opening a walk in the lab** scrolled a list the way the app doesn't | Rebuilt the scene, wrote the mend and tried it on the app. Doing that showed the real cause, and led to fault 8 |
| **A saved line turned purple** on its way to rose | It changes at once (M3) |
| **The small streets of a new neighborhood** claimed more than you walked | Taken out. We measured it: up to 320 m either side (M14) |
| **Phase 0 mixed small mends with rebuilding** | Split. What's left in it is written and tried |
| **"A tap shows within 96 ms"** measured the next frame, not an answer | Reworded, here and in the audit |
| **The lab lost the keyboard's place**, and two specifications didn't say where it goes | The lab lost it 20 times, now never. We checked the app too: 13 of 25 |
| **Twenty-two specifications** were too many | Eighteen: three merged into others, one turned down |

**Where we did something else.** For fault 2 our own first version changed one setting for the whole app. The review kept it, with a warning about reloading (we checked: a reload loses nothing it doesn't lose today). It does bring the list back, but alone it loses the page under a stop's card and under the editor ([record](evidence/safari-fixes.txt)). So for a while ours touched one history entry only, until we saw the list jump after Cancel. Now it is one setting for the whole app again, and the app brings back those two pages itself. For opening a walk it would ship the smaller version first and the travelling card later. We have both, measured side by side. The travelling one costs about seven lines more, and it's the one we recommend.

**One more mistake of ours, found after the review.** We had tried the mends in Safari with taps made by a script, and all was well. Then we tapped by hand: in three openings of ten, our new way of opening a walk dragged the whole page up. We found the cause and repaired it, and then 14 of 14 were right. The same taps showed that fault 2 isn't only an iPhone's. So the specifications now ask for real taps.

**Its scores, 0 to 4, for the work as it then was:**

| Reliability and control | Accessibility and legibility | Visual excellence | Relevance and decisions | Feeling and agency | Privacy, cost, performance |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 3 | 2 | 3 | 3 | 3 | 2 |

**What it couldn't check:** real phones, Google's live map, screen readers, text at 200%, battery, and three claims from outside (the size of Motion, the study of peaks and ends, and Apple's view on vibration).

### A second look, after the mends

We gave it the same brief and the finished folder again, and asked three things. Is the result still what the brief asked for? *Mostly yes.* Does the report claim more than we saw? *In six sentences, though none was false.* Would a mend make the app worse? *No,* apart from two costs we name in the specifications: for 200 ms you can't tap the page behind a closing card, and once you've come back from a walk, the list's map isn't framed again when you turn the phone.

| It found | What we did |
| --- | --- |
| **The code for catching a card was only described in part**, and on its own it shows bare page under the card | Written out in full. It goes out together with M21, whose shadows it needs |
| **The map zooming out to the whole country** was seen on our stand-in, not on Google's map | Said so, everywhere |
| **"A screen reader is told nothing"**: we never tried one | Now "probably", and that we didn't try |
| **"Works on the running app", "with a finger in Safari"** said too much | Now says where and how each was tried |
| **Line numbers in M1 were off**, and it relies on a value set elsewhere | Corrected, and the source of that value named. Then a script checked every line number in the specifications |
| **"One recipe replaces 87 rules"** left out 64 more that change with it | Both numbers are given |
| **Four ways through the app hadn't been run**: opening from Me and the Feed, a link from its first frame, a place's card opened on the way, and the app's own Less motion | All run. The last showed a mistake in our test, not in the specification. We also found that a walk opened from inside a place's card left a keyboard without its place, today and mended. Now mended |
| **We'd credited the review with our own first idea** for fault 2 | Corrected above |

| | Reliability and control | Accessibility and legibility | Visual excellence | Relevance and decisions | Feeling and agency | Privacy, cost, performance |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| Then | 3 | 2 | 3 | 3 | 3 | 2 |
| Now | 3 | **3** | 3 | 3 | 3 | 2 |

The last score stays at 2 because battery, a real phone and the live map haven't been measured.

**And one mistake it missed.** Our note on the place card's styles told you to delete two rules that are the card's way *in*. We found that while checking the line numbers. After that only one test would do: build it from the page ([below](#technical-feasibility)).

### A third look, at the patch

Last, the reviewer read the finished patch beside the code it changes, without running it. We ran everything it suspected.

| It found | What we did |
| --- | --- |
| **Back twice, quickly, from a stop's card** leaves you on the walk. The patch's own fault | Corrected. It's the fifth mistake [below](#technical-feasibility) |
| **A suggestion, a friend's link and a reload** don't get the new way of opening a walk | True, and it was worse than it looked: it led us to the friend's link that opens without the walk's name, today. That became fault 9. All three, and coming back from directions, now open like any other walk |
| **On a wide screen, choosing a stop** throws the panel to its top | The same today. Mended too |
| **Start walk, tapped while the walk is still opening**, makes the card jump | Mended: the card goes on from where it is |
| **Directions takes the place card away at once** | The same today. The specification now says so |
| **The focus may go to Google's map**, not to the walk's name, after a walk is chosen in a place's card | It didn't on our stand-in for Google's map, and we can't tell without the real one. The specification says so |

We ran these corrections like everything before them, and then went through every way in and out once more. That gave fault 9 its part about the editor, and showed two more mistakes of ours ([below](#technical-feasibility)). Nobody has reviewed any of this again, so give the patch your usual review before it goes in.

## Technical feasibility

**Can someone build it from the specifications alone?** For phase 0, yes. We made a throwaway copy of the version that's live since 22 December (`1c0a154`), let a script put in the code from [specifications.md](specifications.md), word for word, and ran the app's own tests on the result. It was worth doing. Building it showed four mistakes in our own mends that neither our trials nor the first two reviews had caught, the review of the patch a fifth, and our last run through it two more:

| What our mends did wrong | How it showed | Now |
| --- | --- | --- |
| Cancel after an edit could leave the card lying over "Edits discarded · Undo" | Two of the app's own browser tests | A scroll no longer takes an earlier one's end for its own (M1) |
| A walk you had unfolded, ended and started again opened unfolded | Doing just that | Every new stretch opens folded, every stop unfolded (M21) |
| All walks could show the wrong part of the live map: a step too far out after a walk's link, the directions you had just looked at, or, when the list is empty, the walk you had just closed | Comparing the ways to the list, and reading why | What comes back is the view on which the map last came to rest with the list on it (M3) |
| A stop that has no card left its place on the page behind for the next card | Reading the code once more | The place is kept with the card (M2) |
| Back twice, quickly, from a stop's card left you on the walk. Today it brings you to the list | The reviewer, reading the patch. Then we ran it | A card on its way out is no longer something Back can close (M2) |
| After a friend's link or a reload the walk's name had a ring around it, as if someone had used the keyboard | Looking at the screens once more | The name takes the focus only once you've touched the page (M1) |
| After Cancel in the editor the list jumped up over the map for a third of a second | Real taps, and every painted frame | The app brings every page back itself, and the browser none (M1, M2) |

The specifications have the corrected code, and we built it from them again. The result does what our trials do in all 60 comparisons ([record](evidence/phase-0-newest.txt)). It passes all 874 of the app's unit tests and 590 of its 596 browser tests. The other six fail in the untouched copy as well: a copy without its git history has no commit number to send along with usage data, and they look for it. One browser test needed a line of its own, which is in the patch: it took a page at its top for a card at rest, and the card now arrives 340 ms later. That build is ready as [a patch](tools/phase-0.patch): 146 lines in, 64 out. It still needs tests of its own (the "Done when" lists say which) and a real phone. The other phases haven't been through this: their code is from the lab or from the source, and each specification says which.

| Technology | Verdict |
| --- | --- |
| CSS transitions, `@starting-style` | First choice. Everything with a fixed start and end |
| Web Animations, through a [2 kB helper](tools/motion-helper.mjs) | For what has to measure where it starts: carrying, catching, turning round. Written and tested |
| View Transitions | Only for the replay, as today. What takes part can't be tapped while it runs |
| React and Next | Nothing special needed. Measure and move before the browser paints (`useLayoutEffect`) |
| Motion (Framer Motion) | Not needed. About 34 kB, or about 5 at first and the rest later, for things our helper does in 2 |
| GSAP, three.js | Stay where they are: the sign-in scene |
| Google's map, as we use it | Lines can be reshaped every frame. Pins can be HTML and so be animated. **Zoom steps are whole**, so changing zoom may cut instead of glide. Advanced markers aren't available to our map |
| Safari on iPhone | `linear()`, `@starting-style`, view transitions, event timing and pressed states all work ([checked on iOS 27.3](evidence/safari.txt)). Going back with a swipe already slides the page, and Safari tells us so. **Two traps.** It never plays the way out of a `<dialog>` that the stylesheet describes, so every exit has to run before the dialog is closed. And where a page has resting places, it can follow a card that is still travelling: take that card out of them until it lands ([M1](specifications.md#the-code)) |
| Installed on the home screen | The same engine. No vibration there either |

What it costs:

| | |
| --- | --- |
| Download | +2 kB of script. In the stylesheet one recipe replaces 87 press rules, and a handful of keyframes go. 64 more rules change with it, the ones that give a control a transition of its own: 38 go, 26 get a few characters ([M4](specifications.md#m4-every-control-answers)) |
| Processor, main thread | Most of it is `transform` and `opacity`, which run beside the page. Two things don't: a line being reshaped (one at a time, 900 ms at most) and a finger dragging |
| Layout | One read and one write per movement. Heights and widths aren't animated |
| Memory | Fading copies live for 200 ms at most. No canvas, no video |
| Battery | No loops. Fewer map redraws than today. *Not measured* |
| Older phones | Less work than today at the finish, where a 14 px blur goes. *Not measured* |
| Poor network | Nothing waits for it except what must be true. Photos fade in over drawings that are already there |
| Google | **No new requests by design.** Moving the camera is free; loading a map isn't, and nothing here loads one. One thing to watch: easier hopping between places could ask for more place details, so we ask only once a card has rested for 300 ms (M2) |

Risky and avoided: animating height, large blurs, drawing over the live map, more than one line moving at once.

## Limitations

- **No real phone was used.** Safari ran in Apple's simulator, which is right about behaviour and says nothing about smoothness, heat or battery. No Android phone was checked, and there the press may show late ([why](evidence/press-when.txt)).
- **We haven't seen Google's live map move.** We counted what the app asks of it, against a stand-in, and read Google's documentation. Real map loads cost money and need your yes.
- **How often people do things is estimated.** So are the scores.
- **Nobody outside this work has used the prototypes.** Every "feels" in this report is ours.
- **M15 to M19 and M21 have no prototype.** M21 was tried on the running app instead; for the other five, treat every number as a starting point.
- **No screen reader was used.** We followed the focus with a keyboard, in Chromium.
- **Small phones are untested.** Every phone in the lab is 390 px wide. We haven't seen reordering at 320 px with a name on two lines, or a place's card on a phone 568 px tall.
- Most of the research we cite we know from its abstract; the [reference list](references.md#reading) says which. Mobbin's recordings are accurate to about 33 to 50 ms, and for products we saw only as stills we claim nothing about movement.
- Whether movement irritates over weeks (H6) is reasoned, not proven.
- **The app has moved on since we measured it** (`ca8a302`). So we ran the main checks once more on the version that's live now (`1c0a154`), here and not on the live site: the same nine faults ([record](evidence/phase-0-newest.txt)), the same 28 silent kinds of control, and the keyboard's place lost after the same 13 of 25 actions. The only movement it adds, the question before you end a walk, already fits this language.

## User testing

Measure what people *do* first, and ask what they *like* last. Pretty and useful are different answers, and people who are asked for a favourite will always give one.

**Before anyone is invited**, use what the app already counts: walks opened, started and finished, two weeks before phase 0 and two weeks after. It can't show that movement caused a change, but it will show if we broke something. Reading those counts needs your yes.

**Round 1: the lab, now.** 12 people on their own phones, 35 minutes each. Two or more who use Less motion or get motion sick, two or more over 55. Half see today first, half the new version. Don't say what changed.

| Tests | Do | Measure | It fails if |
| --- | --- | --- | --- |
| H2 | "Open three walks, then find the first one again" | Seconds, wrong taps | No faster than today |
| H2 | "Look at five places. Which is nearest to the start?" | Right or wrong, taps | More mistakes than today |
| H3 | Two phones, the same screen, one answering on touch and one on release: "Which is faster?" | Which one | Fewer than 10 of 12 pick the first |
| H4 | Build a walk of four stops, then move the last to second. "What did that change?" | Do they describe the walk or the list? | No difference |
| H6 | The same action forty times, in the recommended and in the liveliest version. "How pleasant?" after 1, 10 and 40 | Where the two lines cross | They don't cross: then we've been too strict |
| H7 | A week later, six silent clips of three seconds, two of them ours. "Which app is this?" | Right answers | No better than guessing |

With 12 people, 10 or more on the same side is unlikely to be chance (p = .04). Nine isn't enough (p = .15). Treat everything else as conversation.

**Round 2: the real app, after phase 1.** The same first three tasks, the old build against the new one, outdoors, one-handed. Add two people who use VoiceOver. H1: three builds (today, everyday answers only, better finish only), a few people each. "How well made does this feel?" before any explanation, and again a week later.

**Round 3: a diary, after phase 3.** 8 people, four weeks, at least one new neighborhood each. H5: "Show Your Boston to a friend while I listen." Do they talk about places or about the app? H6 again: "Is there anything you'd switch off?"

What would change our minds: people waiting for a movement to finish, anyone feeling unwell, the word "cute" about something they do ten times a day.

## Performance testing

Before and after each phase, with the same scripts:

| | Budget | How |
| --- | --- | --- |
| Touch to a visible answer | 100 ms, processor slowed four times | [tools/latency.mjs](tools/latency.mjs); on a phone, the browser's own event timing, which Safari has |
| Longest task after a tap | 50 ms | The browser's performance panel |
| Dropped frames in one movement | 2 at most | Gaps between frames, from [tools/motion-recorder.mjs](tools/motion-recorder.mjs); on a phone, Safari's timeline |
| Things shifting after they've loaded | None | The browser's layout-shift record |
| Download | 3 kB more at most, all phases together | The build |
| Camera moves per action | As in the [camera table](specifications.md#the-map) | [tools/audit-live-map.mjs](tools/audit-live-map.mjs), with the stand-in |
| Requests to Google per journey | No more than today | The app's own monitor, in mock mode |
| Battery on a 30-minute walk | At most one point more than today's build | The same phone, route and brightness, twice each |

**On which phones:** an iPhone from about 2020, a cheap Android with 4 GB of memory, and one current phone of each kind. Test on a slow network too: the mock has a switch for it.

## What we need from you

| | The question | We'd say | If not |
| --- | --- | --- | --- |
| 1 | Start with phase 0, the mends for the faults? | **Yes.** They're on the path everyone takes, and [the patch](tools/phase-0.patch) is written and tried. Two taps per place (4) waits for question 3; redrawing the map's lines (5) ends in phase 2 | We can still do phase 1, but it would polish around them |
| 2 | Is "Answer, carry, join, keep" ontheway's motion language? | **Yes.** Play the four scenes at the top first | Quiet Hand is the safe fallback: phases 0 and 1 stay the same |
| 3 | On phones, may a place's card stop dimming the map, so you can go from place to place? | **Yes** | Its exit gets mended; every place after the first still costs two taps |
| 4 | While walking, may the stretch you've just walked turn green, once? DESIGN.md says walking gets no movement | **Yes**, this one | It changes colour in one frame, as today |
| 5 | May a new neighborhood get its moment in Your Boston: the walk drawn once, and its picture beside the walks instead of on top of them? | **Yes, later.** Look at [the prototype](prototypes/index.html#discover/today+line) first | It stops replaying on every visit, and that's all |
| 6 | May we look at the live Google map for a few minutes, with your key? It costs a few map loads | **Yes, before phase 2.** Two things can only be seen there: how it glides, and whether it can zoom smoothly | We build with the simplest calls and find out in production |

Somebody also has to hold it: an hour with a real iPhone and a real Android phone, before phase 0 goes out.

## What we'd challenge in the brief

- **"Level A is the highest research priority."** Agreed, and the surprise is what it needs: repair and an answer, hardly any animation.
- **"Map movements should be coordinated with the interface."** Mostly by not moving. Of eleven camera moments, six are now "hold still".
- **"Routes could draw themselves from the start."** Once, when you've made the walk. On every opening it becomes a wait.
- **"Optional haptic feedback."** An iPhone can't do it from a website, and Apple's browser team has declined to add it. It's a reason for a native app one day, not something to work around.
- **"Longer durations for emotional moments."** Under a second. People finish a walk outdoors.

And what nobody had asked for, that we'd keep: the line that bends out to fetch a stop on the way; footsteps for "I'd walk this"; the first save as a keepsake; only the numbers that changed; dashes that mean "not final yet"; a map of your city that never claims more than you walked.
