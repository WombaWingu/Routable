# What we looked at, and what it taught us

The evidence behind [report.md](report.md), Part I. Three kinds, kept apart:

- **Seen moving.** Mobbin's own recordings, stepped through frame by frame. Times are ± 33 to 50 ms, because that is how far apart the frames are. "90% by 200 ms" means the change was almost over by then, which says more than its full length.
- **Stills.** Mobbin flows made of screenshots. They show states, never movement. Anything we say about movement there is marked *inference*.
- **Reading.** Research and platform documents, marked **read** (we read the page or paper) or **abstract** (we read a summary or an abstract only).

Nothing here is copied. We describe what a product does in words, take the principle, and draw our own answer from ontheway's material: a walk's real line on a real map. No frames are reproduced.

Recordings without a link of their own come from [Mobbin's iOS animations page](https://mobbin.com/discover/apps/ios/animations) under the title given.

## The ten that changed a decision

### 1. Google Maps: choosing a place

| | |
| --- | --- |
| Source | [Mobbin flow, recording](https://mobbin.com/flows/e21c1d3a-c0d0-4d9d-82bd-43f537c9ae5a?tab=video) (35 s) |
| Seen | By 100 ms the red pin stands and the old sheet's words are going. By 200 the search text has changed, by 300 the name, rating and buttons are there. Grey shapes hold the photos' space. The camera drifts until the pin is in the middle of the map you can *see*, and rests at about 800. Photos fill in and nothing shifts. While the sheet is dragged the map holds still and the location button rides on the sheet's edge |
| Purpose | Answer first, then explain where you are |
| Why it works | The order is fixed: pin, words, camera, pictures. The slowest things come last and never move the fast ones |
| For us | Yes. It is the order of [M2](specifications.md#m2-choosing-a-place), and the reason the map holds still under a dragged sheet in [M5](specifications.md#m5-the-sheet-can-be-caught) |
| Ours | The pin grows from its own number instead of a new pin dropping on it, and the map moves only if the card would cover it |
| Against | An 800 ms camera drift on every choice is a lot of movement in a day |

### 2. Apple Mail: moving a message

| | |
| --- | --- |
| Source | [Mobbin, "Moving a mail"](https://mobbin.com/screens/8cd0c3e3-3ab9-483a-9fc2-ad82faf632fc) |
| Seen | The list closes up and the counts change at once. A small copy of the message is still flying to its folder for about 550 ms |
| Purpose | Show where it went |
| Why it works | **The state is true first; the flight only explains it.** Nobody waits for the picture to land |
| For us | Yes, with one difference: on a shared walk the state isn't true until the server says so. [M10](specifications.md#m10-a-friends-idea-joins-the-walk) waits for the yes, then flies |
| Ours | The suggestion's own picture becomes the stop's number |
| Against | A flight people see forty times a day would be tiresome. Ours happens a few times a week |

### 3. Waymo: the passenger stepper

| | |
| --- | --- |
| Source | Mobbin animations, "Waymo" stepper |
| Seen | The pressed half darkens at once. About 230 ms later only the digit that changed crosses over. Nothing else moves |
| Purpose | Point at the change |
| Why it works | One thing moves, and it is the thing that changed |
| For us | Yes: the rule for every number in the app ([M6](specifications.md#m6-filters), [M8](specifications.md#m8-the-line-joins-bends-and-pulls-straight)) |
| Ours | The digit crosses at once, 7 px, 160 ms. We don't wait the 230 |
| Against | None at this size |

### 4. Airbnb: choosing a price on the map

| | |
| --- | --- |
| Source | Mobbin flows, stills: [1](https://mobbin.com/flows/dff79bde-66c5-40bb-90fa-8fa5da4dff20), [2](https://mobbin.com/flows/11dcbf0c-d2a0-4f3c-833b-cc0b0a50477d) |
| Seen | The chosen price turns dark and the others stay as they are. A card floats over the map, which can still be used. *Inference:* the next price swaps the card in place |
| Purpose | Compare many places quickly |
| Why it works | The map never goes away, so comparing is one tap each |
| For us | Yes. It is the reason our place card stops being a modal |
| Ours | The card stays while its words and picture change |
| Against | A card over a live map can be closed by accident, so Escape, Back and the X must all work |

### 5. Placify: a photo becomes a row

| | |
| --- | --- |
| Source | [Mobbin, "Placify"](https://mobbin.com/screens/cc2ac51e-9bce-4785-96e0-fbc451d3aa6e) |
| Seen | A photo tile shrinks into its row in a list in about 250 ms while the map settles, 90% there by 200 of its 450 ms |
| Purpose | Keep one object in sight across two layouts |
| For us | Yes: closing a friend's walk ([M1](specifications.md#a-friends-walk)) and the suggestion's picture (M10) |
| Ours | The picture goes home to its card, faster than it came |
| Against | Needs the card to still be on screen. When it isn't, we fade |

### 6. Apple Maps: adding a stop

| | |
| --- | --- |
| Source | Mobbin flows, stills: [1](https://mobbin.com/flows/ece8aac3-cbbc-4893-85e3-deff66a11220), [2](https://mobbin.com/flows/45df6b86-aa98-47b6-b160-59b2d8e22b92) |
| Seen | Stops are joined by short bars, and "Add Stop" is drawn as the last node of the same line. *Inference:* the route is worked out again and redrawn whole |
| Purpose | Show that the list is a journey |
| For us | The idea, yes: our list already has a dotted thread between stops |
| Ours | The *map's* line does the joining: it runs on from your last stop, or bends out to a stop on the way ([M8](specifications.md#m8-the-line-joins-bends-and-pulls-straight)) |
| Against | A line that bends is a straight-line sketch until Google has worked out the path, so it must look like a sketch: dashes |

### 7. Polarsteps: photos on a dashed line

| | |
| --- | --- |
| Source | Mobbin flows, stills: [1](https://mobbin.com/flows/581b40cf-8967-49ea-b67a-7088f6b4f004), [2](https://mobbin.com/flows/637c20ef-f458-482f-8649-bd960938ff51) |
| Seen | Numbered photo pins along a dashed line, a plus between two stops, and dashes for what is only suggested |
| Purpose | Tell planned from done |
| For us | Already true here: a suggested place has a dashed edge, an added one a solid edge |
| Ours | The dash turning solid is the moment an idea is accepted |
| Against | Dashes mean two things (suggested, and "path being worked out"). Both mean "not final yet", so we keep it |

### 8. Strava: activity saved

| | |
| --- | --- |
| Source | Mobbin animations, "Strava" activity saved |
| Seen | An orange wave covers the whole screen; about 2.5 s |
| Purpose | Reward |
| For us | **No, and it taught us a rule.** The wave is a brand ribbon. It has nothing to do with the run you just did |
| Ours | Our line may only ever be the walk's real shape in its real place. If it can't be true, it isn't drawn |
| Against | 2.5 s in the way of someone standing in the cold |

### 9. Things 3: opening a to-do

| | |
| --- | --- |
| Source | Mobbin flows, stills: [1](https://mobbin.com/flows/b1fa3cd6-e51a-4c76-9b52-747df82afefe), [2](https://mobbin.com/flows/759e30bf-a470-4c6b-9a36-415ccd28476d) |
| Seen | The row opens where it is and the rest steps back. *Inference:* the row grows in place |
| Purpose | Never lose your place in a list |
| For us | Yes for Back: the card you left stays tinted for a moment ([M1](specifications.md#m1-opening-a-walk-and-coming-back)) |
| Against | Opening in place hides the map, which is the point of a walk's page |

### 10. Beli: the first ranking

| | |
| --- | --- |
| Source | Mobbin flows, stills: [1](https://mobbin.com/flows/4be3f8ea-8599-4969-b76c-79b8ed17c618), [2](https://mobbin.com/flows/08b43844-b0d6-4238-87ef-7a6c9bf07bbb) |
| Seen | A celebration for the first ranking only. Later ones just take their place |
| Purpose | Teach once, then get out of the way |
| For us | Yes: the first save and the first neighborhood are kept moments; the fifth is ordinary |
| Against | Needs a memory of what each person has seen, kept with their profile |

## Seen moving: the rest

| Product, moment | Seen | What we took |
| --- | --- | --- |
| Google Maps, zoom buttons (same flow as 1) | Each step about 250 to 300 ms | Our camera's 420 ms is for longer moves; short ones may be quicker |
| Google Maps, gallery ([233](https://mobbin.com/screens/85bbf2bb-97b2-4e0b-89b6-d9f8d11812de)) | A slow, endless drift across photos | No: motion with no cause |
| Gentler Streak, choosing a colour ([177](https://mobbin.com/screens/7c22d27d-eba9-4186-8aa2-7cb846e2d00b)) | The Add button takes the chosen colour in 150 to 200 ms | Colour is enough to say "this one" |
| Journal, insights | A tile grows where it is, 90% by 350 to 400 | Our large movements end sooner |
| Mood sliders: Journal, Tiimo ([148](https://mobbin.com/screens/8d8d04c5-46a3-4aac-a6aa-e7d4871d8390)); Airbnb's month dial | The value follows the finger; the number swaps at once | A finger is never eased |
| Messages, long press and rows | The menu grows out of the bubble, 90% at 300; rows about 250 | Things grow from what you touched |
| Airbnb, a notice on a listing | Slides up 0.8 s after you arrive, over about 500 | No: late arrivals move the page under a finger |
| corner, saving | The pill shrinks to a round "saved" in about 250 while a card drops in 370 and leaves in 165 | The first-save keepsake, once instead of always |
| corner, search ([238](https://mobbin.com/screens/ce0f3ba8-a4e6-4749-aaee-5717f55b7301)) | The matching row slides up, about 270 | We keep results still: people are typing |
| Strava, a deck of cards | About 670 | Too slow for Level A |
| Pinterest, slider ([132](https://mobbin.com/screens/90d6d2d1-d874-4040-a22c-58a66997e0bd)) and press-and-hold ([133](https://mobbin.com/screens/ebf07fbf-40c0-4dca-88e1-2cb72e376425)) | The menu opens around the finger, about 250 | Not needed yet |
| Bump, favourite ([150](https://mobbin.com/screens/09651233-d6ae-4853-8045-b453703e0687)) | The heart simply fills | Our heart: fill, no burst |
| Bump, hearts ([235](https://mobbin.com/screens/fe14d699-c1c2-4a03-a001-1f1f2150d225)) | Hearts fall for 6.5 s | No |
| Whatnot, a category | 90% by 600 | Too slow for a choice |
| Netflix, a filter ([138](https://mobbin.com/screens/e9a36f8d-63f9-490c-88a8-e592df5af128)) | Cuts through black, back within 240 | No: a flash, and the list loses its place |
| Wolt, chips ([219](https://mobbin.com/screens/ef5f30ac-7e9c-48fd-a4a5-98e43c86203b)) | Chips pop in here and there for about 600 | No: the "pop" version of our filters is this, and it tires by the third tap |
| BlaBlaCar, filters ([118](https://mobbin.com/screens/d216daa1-f45b-4229-b73d-2c5e8b53cf78)) | The panel dims while results load | Say it in words instead |
| Shop: saved; cart ([199](https://mobbin.com/screens/fd725a82-0ad8-423a-8f10-9ee0cb5b5ee2)) | About 500; 90% by 200 | Short and early |
| Sheets: Craft ([170](https://mobbin.com/screens/8150a68c-7828-4f96-a864-1a69475d8bda)), Raycast ([179](https://mobbin.com/screens/12e2e555-efc4-488f-8347-83b59d827306)), Family ([224](https://mobbin.com/screens/3207083b-4a32-4990-bc79-a9cb7bf85bdf)) | 90% in 300 to 400; about 400; grows out of the plus, 90% in 150 | Our 340 sheet curve sits among them |
| Orb, sending ([190](https://mobbin.com/screens/4bd1f1d3-edc3-4f3c-be08-29585356bac0)) | The box empties at once; a card slides from under it, about 600 | The box empties at once; the bubble rises 8 px in 200 and says "Sending" |
| Perplexity ([209](https://mobbin.com/screens/67ff18d6-4a29-418d-9f55-b51010e0b462)) | Grey places are held, so nothing shifts when words arrive | The rule for anything that loads |
| Believe, a drawer | The old content leaves first: about 150 ms of nothing | The fault our own walk page has today |
| Luma, success | The button only appears after 2.6 s | No: it makes people wait for a drawing |
| Arc Search ([211](https://mobbin.com/screens/eab25767-7bce-4b7b-a338-5c2f459ae3cd)) | Folds and unfolds during a real wait, about 2.4 s | Only if a wait is real. Ours are short |
| komoot, loading ([153](https://mobbin.com/screens/95c3abc9-c927-4afd-92e0-d8ee508f0cd3)) | A calm mark and a sentence that changes with the work | Words that say what is happening |
| Opal, an award ([237](https://mobbin.com/screens/89ef0b57-28e9-48ee-a69c-af0387651d9e)) | 90% by 800, then text over about 2 s | A length to stay under |
| Lapse, counting up ([222](https://mobbin.com/screens/e2355f56-689c-446c-b7c3-31edd18805c5)) | Numbers roll like a slot machine | No |
| Duolingo, success ([161](https://mobbin.com/screens/16611890-89fa-4274-89c6-64706235c3fe)); DoorDash stickers; stoic cards | Characters, stickers, about 700 per card | No: rewards that have nothing to do with a walk |
| Not Boring Weather | A whole scene changes in about 800 | Admired. Not for a street corner |

Not measurable (below what the frames can show): Cosmos search, [Any Distance](https://mobbin.com/screens/2309ca76-f809-4621-a1fa-28cd6af04bdf), Citi Bike, Duolingo's table, Amie.

## Stills: states only

| Product | Seen | What we took |
| --- | --- | --- |
| AllTrails [1](https://mobbin.com/flows/d8c8b51c-1754-4604-881f-ae5766f21b55), [2](https://mobbin.com/flows/049bca30-7eda-4b38-8817-c24131c093be), [3](https://mobbin.com/flows/a10d50a1-c910-4727-b530-6613a2f3985f) | A chosen numbered marker turns green and its trail is drawn; a strip of cards replaces the sheet; scrubbing the height chart moves a dot on the trail | Marker, line and card always speak of the same thing |
| Citymapper [1](https://mobbin.com/flows/c95eb9a3-4770-4672-ac12-61ac3b1adf29), [2](https://mobbin.com/flows/424417ca-cba8-463a-ae5d-5271b38f2197) | Start and end stay put while the results under them change | What you asked stays still; only the answer changes ([M17](specifications.md#m17-new-suggestions-take-the-old-ones-place)) |
| Wanderlog [1](https://mobbin.com/flows/7fee33b5-751b-425f-9848-208f6abe56ed), [2](https://mobbin.com/flows/63c173f9-6a2a-4cff-9c77-311e5d419455), [3](https://mobbin.com/flows/88a3eab3-6cca-496f-a3cb-bca2011df206) | Days and places are put in order by handle, times between them | Our editor is already clearer. What it lacks is the map |
| Google Maps [immersive](https://mobbin.com/flows/0ccbedfd-b85d-4f5e-8124-c44758be2460), [street view](https://mobbin.com/flows/aab081fb-6b43-4e92-b5f2-820900c26986) | Previews of a place | Out of reach here, and billed |
| Airbnb, [home to place](https://mobbin.com/flows/03378cfb-a319-4bfe-871b-3f3e74abf00f) | A listing opens from its card | The picture comes along |
| Letterboxd [1](https://mobbin.com/flows/f5453300-4177-44b0-91f9-87f4b3e4b168), [2](https://mobbin.com/flows/40aea434-8790-4506-904a-dd6ee6933583) | The icon fills and the word changes from Like to Liked | A word beside every state, never colour alone |
| Spotify [1](https://mobbin.com/flows/923e0911-e684-4233-b444-606afd4b2f99), [2](https://mobbin.com/flows/325ffefb-2469-418d-8d79-9779506f9a28) | Saved is a green check in the same spot; a small note with the playlist's picture says where it went | The first-save note says where to look |
| Instagram [1](https://mobbin.com/flows/ad5d0923-dcde-4aad-83e6-616919c3ca64), [2](https://mobbin.com/flows/1ec393ad-c2a9-4d6a-80bc-817b44e6f869) | The bookmark fills in place; a note with the post's picture and "View" | The same |
| Linear [1](https://mobbin.com/flows/fe260c63-1b49-4bf2-8ea0-4d326b2dc75e), [2](https://mobbin.com/flows/9ad5a8c7-718d-4e17-be03-b7c8beaf8053) | After a choice only that chip's icon and word change; text and keyboard stay | Filters: change the chip and the digits, nothing else |
| Headspace [1](https://mobbin.com/flows/7763b37d-c5e6-4394-9471-f8f1823c9fc7), [2](https://mobbin.com/flows/a7d6a68b-d9af-4e4f-8871-c4fa5e2d6922) | The day hangs on a dashed line; done is a green check; after a session a quiet page | A calm ending is a respectable one |
| Partiful [1](https://mobbin.com/flows/4bf25b48-6147-4b82-860b-ccc2076bb634), [2](https://mobbin.com/flows/a35cf433-e4cb-487f-9f73-fba032b906e1) | A count goes from pending to invited; bubbles float over the page | The count yes, the bubbles no |
| Apple Music [1](https://mobbin.com/flows/7b8321fd-e964-41a4-875f-45a41bf1e79a) | The small player and the tab bar share one place | Our tab bar and a walk's buttons share one place too ([M7](specifications.md#m7-tabs-answer-on-touch)) |

**Not on Mobbin for iOS when we looked:** Mapstr, Flighty, Amo, Foursquare. For Flighty we read [Apple's own piece about it](https://developer.apple.com/news/?id=970ncww4). Arc was seen as Arc Search. We did not find a recording of Things 3, Letterboxd, Beli, Citymapper, AllTrails, Wanderlog, Spotify, Instagram, Linear or Headspace, so for those we claim nothing about movement.

## Outside software

The brief asked us to look past apps. These are ideas we took from the physical world. They are **ours to argue for, not findings.**

- **Beads on a string.** Change the order of beads and the string never lets go of the others. This became the rule for every edit: one stop comes off, one stop goes on, the line stays on the rest. It also gave us our worst bug: an earlier version of the prototype dropped the whole string and picked it up again, and for a third of a second showed a walk that doesn't exist.
- **Inking a city plan.** A map drawn by hand is pencilled first and inked where the surveyor has been. Your Boston can do the same: every main street is there, and the small ones are inked in where you've walked.
- **Wayfinding.** A good sign answers one question at the place where you ask it, and is still. While walking, only the instruction changes.
- **Editing film.** A cut is invisible when the eye already has something to follow across it. That is the whole of "one thing comes along".
- **Walking pace.** A brisk walk is about 115 steps a minute, so a step takes about 520 ms and half a step about 260. We tried spacing the few sequences we have on that beat. It felt right to us, but we have no evidence that anyone else feels it, and it needed lengths the app doesn't have. The prototypes ended up on the app's own 50 ms beat instead. *Hypothesis, set aside.*

## Reading

### What the research supports

| Finding | Source | How sure |
| --- | --- | --- |
| Animating a change of viewpoint helps people rebuild the space afterwards, without costing time | [Bederson and Boltman 1999](https://drum.lib.umd.edu/handle/1903/984); [Shanmugasundaram and Irani 2008](https://hci.cs.umanitoba.ca/publications/details/the-effect-of-animated-transitions-in-zooming-interfaces) | Abstracts. Lab tasks on zooming views, close to our map |
| Short animated scrolling reduces reading errors (300 ms, a few per cent faster, up to about half the errors) | Klein and Bederson 2005 ([doi](https://doi.org/10.1145/1056808.1057068)) | Abstract, figures second hand |
| Easing in and out is easier to follow than constant speed | [Dragicevic and others 2011](https://hal.archives-ouvertes.fr/inria-00556177v2) | Abstract |
| Staggering many moving points helps people track them hardly at all, and sometimes hurts | [Chevalier, Dragicevic and Franconeri 2014](https://hal.science/hal-01054408v1) | Abstract. Our reason for no staggered lists |
| Change the state at once and let an afterglow explain it | [Baudisch and others 2006, Phosphor](https://www.microsoft.com/en-us/research/?p=145436) | Abstract. Our reason for "state first, movement explains", and for the ring that lingers |
| Animated transitions between related charts help people keep track of what is what | [Heer and Robertson 2007](https://idl.uw.edu/papers/animated-transitions) | Abstract |
| About 0.1 s feels instant, 1 s keeps a thought unbroken, 10 s loses people | [Nielsen, after Miller and Card](https://www.nngroup.com/articles/website-response-times/) | Summary. Rules of thumb, widely used |
| People judge an experience by its peak and its end; its length hardly matters | Alaybek and others 2022 meta-analysis ([doi](https://doi.org/10.1016/j.obhdp.2022.104149)): r = 0.58 for peak and end | Abstract. Supports care for the finish, and a *short* one |
| Balance trouble is common: 35% of US adults over 40 in one national sample | [Agrawal and others 2009](https://pubmed.ncbi.nlm.nih.gov/19468085) | Abstract. A balance test, not a test of apps: it says how many could be affected, not how many are |
| Scaling, spinning, layers moving at different speeds and sideways movement beside text are the usual triggers of motion sickness; movement you cause with your own finger is mostly fine | [WebKit, Responsive design for motion](https://webkit.org/blog/7551/responsive-design-for-motion/) | **Read** |

### What argues against us

| Finding | Source | What we did about it |
| --- | --- | --- |
| Animation often teaches no better than a good still picture, because it goes by too fast and can't be studied | [Tversky and others 2002](https://hci.stanford.edu/courses/cs448b/papers/Tversky_AnimationFacilitate_IJHCS02.pdf) | Nothing essential is said by movement alone. Every end state is complete and readable by itself |
| How attractive something looks did not change how usable people thought it was; the other way round, being hard to use made it look worse (80 people) | [Tuch and others 2012](https://research.google/pubs/is-beautiful-really-usable-toward-understanding-the-relation-between-usability-aesthetics-and-affect-in-hci/) | Broken movement is mended before any is added |
| People sometimes value a wait more when they can see work being done | [Buell and Norton 2011](https://pubsonline.informs.org/doi/fpi/10.1287/mnsc.1110.1376) | Contradicts "never delay". We still refuse invented waiting, and use real waits to say what is happening |
| People value what they made themselves, but only if they finished it | [Norton, Mochon and Ariely 2012](https://dash.harvard.edu/handle/1/12136084) | Supports joining your own stops, not decorating them. It is about building things, not about movement |
| Touch may make people feel they own a thing more; a 2024 study did not clearly repeat it | Brasel and Gips 2014; [Mitsuda 2024](https://br.ci.ritsumei.ac.jp/HumanInterface2024mitsuda_postprint.pdf) | We don't claim it |
| Bolder, springier movement tested well for attention and appeal | [Google on Material 3 Expressive](https://design.google/library/expressive-material-design-google-research) | Vendor research, methods not fully published. We tried springy versions and rejected them for a map |
| Smooth transitions made waits feel shorter in small studies | [Huhtala and others 2010](https://cris.vtt.fi/en/publications/animated-ui-transitions-and-perception-of-time-a-user-study-on-an/), [2009](https://cris.vtt.fi/en/publications/animated-transitions-for-adaptive-small-size-mobile-menus/) | Abstracts. Doesn't apply much: our waits are already short |

**What we looked for and did not find:** a long study of whether repeated animation becomes irritating (H6). Everyone says so, us included; nobody we found has measured it over weeks. We did not confirm Merz 2016 or the exact latency figures of Jota 2013 and Deber 2015, so the report doesn't quote them.

### Platform guidance

| Source | What we use |
| --- | --- |
| [Apple, Motion](https://developer.apple.com/design/human-interface-guidelines/motion) (**read**) | Movement needs a purpose; it is never the only signal; it follows the gesture; keep it brief; add none to what people do constantly; let people cancel it; avoid slow swinging near 0.2 Hz |
| [Apple, Designing Fluid Interfaces](https://developer.apple.com/videos/play/wwdc2018/803/) (**read**, transcript) | Latency first. Everything can be caught and redirected. Start with springs that don't overshoot, and allow overshoot only when the gesture itself had speed |
| [Microsoft, animations](https://learn.microsoft.com/en-us/windows/win32/uxguide/vis-animations) (summary) | The same: short, with a purpose, never in the way. Material's own research is above, under "what argues against us" |
| [WCAG 2.3.3](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html) and 2.2.2 | Movement started by a tap can be turned off; nothing moves by itself for more than 5 s |
| [Chang and Ungar 1993](https://bibliography.selflanguage.org/_static/animation.pdf) (summary) | Cartoon ideas in an interface: solidity, exaggeration, reinforcement. We use the first only |

Disney's principles, for our size: **timing** and **slow in and slow out** apply everywhere; **follow-through** is the ring that stays on the place you just closed; **anticipation** is a control that answers under the finger before anything happens; **squash and stretch** and **exaggeration** belong to characters, and the "springy" and "table" versions in the lab show why.

### Technical sources

| Claim | Source |
| --- | --- |
| `panTo` and `panBy` glide only when the change is smaller than the map's width and height; `moveCamera` moves at once; `panToBounds` moves the least it can; the page says nothing about whether `fitBounds` glides; a map's `mapId` can't change after it is made | [Google Maps JavaScript reference](https://developers.google.com/maps/documentation/javascript/reference/map) (**read**) |
| Fractional zoom is on by default for vector maps and off for raster ones, and can be set | Same |
| Google bills a Dynamic Maps load, "a successful map load". Moving the camera is not one. Making a new map is | [SKU details](https://developers.google.com/maps/billing-and-pricing/sku-details/maps) (**read**) |
| Advanced markers need a map ID, which our map can't have (its colours come from `styles`) | [Advanced markers, start](https://developers.google.com/maps/documentation/javascript/advanced-markers/start) (summary); `app/google-boston-map.jsx` 159, 383 |
| An ordinary marker can be reached by keyboard and screen reader only with a click listener and `optimized: false`; its title is what is read out | [Marker accessibility](https://developers.google.com/maps/documentation/javascript/examples/marker-accessibility), [markers](https://developers.google.com/maps/documentation/javascript/markers) (summary). Our stops have the listener and the title, not the setting |
| Things taking part in a view transition can't be tapped while it runs | [CSS View Transitions](https://drafts.csswg.org/css-view-transitions-1/) (**read**) |
| A resting place of a scrolling page is worked out from the box as it is drawn, its `transform` included; `scroll-snap-align` can be part of an animation, in one step | [CSS Scroll Snap](https://www.w3.org/TR/css-scroll-snap-1/#scroll-snap-area) (**read**, these two passages). [We saw it happen](evidence/safari-by-hand.txt) |
| `linear()` in Safari 17.2, `@starting-style` 17.5, `allow-discrete` 17.4, view transitions 18.0 | Search summaries. iOS 27.3 has all of them ([our check](evidence/safari.txt)) |
| WebKit has no Vibration API and opposes it; a real switch input gives the system's tick on an iPhone | [Implementation report](https://w3c.github.io/vibration/reports/implementation.html), [web features](https://web-platform-dx.github.io/web-features-explorer/features/vibration). **Not checked on a phone** |
| By default Safari on iOS shows no `:active` state unless something listens for touches | MDN's compatibility data for [`:active`](https://github.com/mdn/browser-compat-data/blob/main/css/selectors/active.json). [We checked](evidence/safari.txt): in this app it does show |
| Motion for React is about 34 kB, about 5 kB to start with its lazy setup | [motion.dev](https://motion.dev/docs/react-reduce-bundle-size) (summary) |
| How to zoom and pan along one path | [van Wijk and Nuij 2003](https://typeset.io/pdf/smooth-and-efficient-zooming-and-panning-339ds7zmn1.pdf), [Reach and North 2018](https://arxiv.org/pdf/1801.09358) (abstracts) |
