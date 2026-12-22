# Usage data: the first-launch line, the switch, the tester code

**Date:** 2026-12-20 · **Role:** product design · **Status:** proposed, for the lead to read. Two questions for the founder are in section 1.
**Built on:** `fix/p0-integrity` at `113168a`, with the analytics client from `feat/p0-sync` at `0cb5e28`. Build it after `fix/p0-integrity` merges. That branch has since moved to `db318a7`, with three fixes to past walks; I read them, and nothing this spec leans on changed.
**Read with:** `docs/research/2026-12-19-mobbin-analytics-fix-ui-sparse.md` (R11), `docs/designs/2026-12-19-p0-analytics-foundation.md`, `docs/designs/2026-12-19-durability-experience.md` (§9.3 to 9.5).
**Method:** Design Arc and SVG Lab aren't installed, so I ran the Design Arc method by hand: objective, patterns, directions, converge, specify, check. I worked from the brief alone, with no interview.
**Pictures:** real renders of a scratch prototype, with a mock map and made-up walks. Nothing in them reached Google, Supabase or the live site. The prototype is evidence, not app code. Its changes are in `assets/2026-12-20-analytics-screens/prototype.patch`, against the two commits above, for reference.

---

## 1. On one page

The moment: someone opens Routable on the street to find a walk. The team needs to know what people use before the 31 January gate, and the person deserves to be told, once, without being stopped.

### What I recommend

1. **One line, the first row of the sheet, once per browser.** It sits on the walk list or on a walk opened from a link. The sheet rests higher by exactly the line's height, so nothing under the line moves and nothing is covered. The map gives up the room. People who already have walks see it once too.
2. **No switch inside the line.** It links to the switch. The sentence about the last note has to be read before the tap, and that doesn't fit in one line.
3. **No usage data leaves the phone until the line has been on screen for one second.** Until then it waits on the phone. So nobody's is sent before they've been told, and it's still on by default.
4. **If it's ignored, it isn't a nag.** It has no timer. Once seen, it goes when that screen does and never comes back.
5. **In Profile, one closed row right under Appearance, with or without walks:** "Usage data", On. Inside: On and Off, the sentence that fits the state, and what's sent.
6. **The tester code is a second, quieter row inside that one.** Testers get there with one sentence from the team. Nobody else has to think about it.

![The line on the list, on a shared walk, the open row in Profile, and the closed row](assets/2026-12-20-analytics-screens/01-recommended.jpg)

### The exact words

**The first-launch line**

| Part | Words |
|---|---|
| Sentence | Routable sends its team usage data, like which walks you finish. You can turn that off in Profile. |
| Left link, to the row in Profile | See what’s sent |
| Right link | Close |

**The "Usage data" row in Profile**

| State | On the closed row | Under the switch |
|---|---|---|
| On | On | Turning this off sends one last note with today’s date, so you aren’t counted as someone who left. After that, no usage data is sent. |
| Off | Off | No usage data is sent from this browser. Any other phone or browser has its own switch, and clearing this site’s data turns this back on. |
| Off, the last note still waiting | Off | The Off words, then: One last note, with the date you turned it off, is still waiting. It goes once Routable is open and can connect. |
| Nothing is sent: a European time zone | Not sent | No usage data is sent from this browser, because its time zone is in Europe. If that changes, your choice here applies. |
| Nothing is sent: any other reason | Not sent | No usage data is sent from this browser, whatever you choose here. |
| The choice couldn't be saved | unchanged | Couldn’t save that choice in this browser, so nothing changed. Try again. |

If someone has chosen Off where nothing is sent anyway, the row says Off with the Off words.

Below that, the same in every state:

> **What’s sent when this is on**
> - What you do in the app, with the date: walks you open, make, start and finish, how long they take, what you save, share or delete, and errors. It shows the team what works and what to fix.
> - An ID for this browser, and your account if you sign in, so it isn’t anonymous. From a walk you made, the team could work out its stops.
> - Never your name, your location, the time of day, or your photos and notes.
>
> Supabase, which runs Routable’s database, logs the time and IP address of every request the app makes to it, with this on or off.
>
> “Delete my walk history”, at the end of this page, deletes the usage data sent about you too. *(only while that button is there, and only on a build that sends usage data: the user's decision, 20 Dec; review W-5)*

**The "Tester code" row, inside it**

| State | Words |
|---|---|
| On the closed row | the code, or None |
| Help, always | For people the Routable team invited to test. It’s the ten letters in your personal link, and it tells the team which usage data is yours. |
| Field and button | Your code · Save code |
| Refused, nothing saved before | A tester code is ten letters, a to z, and this isn’t one. Nothing was saved. |
| Refused, a code already saved | A tester code is ten letters, a to z, and this isn’t one. Your saved code is still abcdefghij. |
| Saved | Saved: abcdefghij. Routable can’t check it, so compare it with your personal link. |
| The browser couldn't keep it | Couldn’t save the code in this browser. Try again. |
| A code is saved, but nothing is sent | No usage data is sent from this browser, so your code isn’t being used. |
| A code is saved and they're signed in | Signing out removes the code. |

**Delete my walk history.** Neither today's question nor the durability version (§9.4) mentions usage data, and deleting does erase it. Add one sentence right after what's deleted: today, before "It can’t be undone."; in the durability version, straight after the list.

> It also deletes the usage data sent about you so far.

**After the delete.** The line at the top of Activity in Profile, which says "Deleted Esplanade Sunset Loop." after one walk, now covers a full delete too. Today a full delete that works says nothing.

| | A guest | Signed in, today's delete |
|---|---|---|
| The walks are deleted | Your walk history is deleted from this browser. | Your walk history is deleted from your account and this browser. |
| The server hasn't confirmed deleting the usage data: add (only on a build that sends usage data; on one that doesn't, the erase is still asked and retried, without a word: QA N3) | Your usage data couldn’t be deleted just now, so Routable tries again whenever it’s open here. | Your usage data couldn’t be deleted just now, so Routable tries again whenever you’re signed in here. |

In the durability version the first sentence is the done line in §9.4, and only a guest can need the second one: an account's walks and usage data are deleted together, or not at all.

**The refusal line (`CLAIM_REFUSED`).** Change it. "On this phone" is the wrong storage word for a guest's walks (DESIGN.md; durability §9.5), and "add to your account" is what the button says.

| | Words |
|---|---|
| Today | We couldn’t bring your walks over. They’re still on this phone, so you can add them again. |
| Proposed | Couldn’t add your walks to your account. They’re still in this browser, so you can try again. |
| Its sibling in `addGuestWalks`, with the same wrong word | Couldn’t add your walks to your account. They’re still in this browser. Try again. |

### For the founder

1. **Is it enough that the sentence about server logs (time and IP address) sits next to the switch in Profile, one tap from the first-launch line?**
   I recommend yes. The analytics spec asks for it in the line itself (§6, and decision 1 in §9), which needs a longer line: "Routable sends its team usage data, like which walks you finish, and its server logs the time and your IP address. You can turn the usage data off in Profile." That's four lines instead of two on a 390 px phone, and at 320 px with 200% text it no longer fits above the Map, Feed and Profile tabs.
2. **Should people be able to delete only their usage data, and keep their walks?**
   I recommend yes, soon after launch, but it shouldn't hold the launch up. Today the only way is "Delete my walk history", and that button isn't there for someone who has only browsed. The server can already do it (`forget_my_analytics`), so it's one quiet button in this row.

---

## 2. The directions, compared

**Evidence** is a published source, or a measurement anyone can repeat. **Observation** is something seen, in Routable or in another app. **Hypothesis** is my judgement, untested.

### 2.1 What I relied on

**Evidence**
- Apple's App Store privacy labels have a category called "Usage Data", for how someone uses an app ([Apple](https://developer.apple.com/app-store/app-privacy-details/)). So iPhone owners may have met the words.
- Advertising counts something as having had a chance to be seen once at least half of it has been on screen for one second without a break ([Media Rating Council, 2015, page 4](https://mediaratingcouncil.org/sites/default/files/Standards/081815%20Viewable%20Ad%20Impression%20Guideline_v2.0_Final.pdf)). I ask for the same second, and the whole sentence.
- A screen reader announces a change inside a live region that was already there, so the region has to exist before its words arrive ([MDN](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions)).
- The sizes below are measured on the prototype with headless Chromium.

**Observations in other apps** (Mobbin, through the R11 research; some flows were only partly visible)
- Brave's first-run card is on by default, with one line of purpose, where to change it later, and one button ([screen](https://mobbin.com/screens/c84d68aa-4a54-4452-a539-fbb6d8a26b19)). I took the idea and dropped the card and its toggle.
- Apple Watch keeps the long explanation behind a link ([flow](https://mobbin.com/flows/3d1bd4c2-4cae-4cd4-a083-963a05516f30)). I took that, not the full-screen question.
- Eight of the ten first-run results were full consent walls. Rejected: the decision is a line that doesn't block.
- The switch usually sits with the person's other data controls, as in [Pi](https://mobbin.com/flows/3dad1b5c-9e39-4c6b-82c8-9b44355233c4). Kitchen Stories puts it at the bottom of a legal page ([flow](https://mobbin.com/flows/d670b5db-f330-4417-8d16-04af024761dd)). Rejected: burying it.
- Rainbow and Mistral say what still happens, or what stops, when it's off ([Rainbow](https://mobbin.com/flows/bb21162e-2151-43b8-b503-d93626a23bb0), [Mistral](https://mobbin.com/screens/2a4510f6-8e14-4c0a-afbd-a6157293f528)). Only Realtor.com said anything after the switch, and its message contradicted its own toggles ([flow](https://mobbin.com/flows/5e9b90f1-db91-4420-8c42-9738db938200)).
- Entering a code is a quiet row in settings ([Apple Podcasts](https://mobbin.com/flows/72775750-58e2-4edb-90fc-5c2e095d224a)), and the error sits under the code, which is kept ([talabat](https://mobbin.com/flows/c3c4859e-112f-44c8-8af4-b0bb1aa8a298), [Afterpay](https://mobbin.com/flows/3bb2b3cb-e3ec-4105-a90f-6d9691a4cbdd)). Runna repeats the code on success ([screen](https://mobbin.com/screens/49c24d61-a870-4481-bbac-f56a0f90d537)); happn says it's correct ([screen](https://mobbin.com/screens/5f1b4d98-fad2-4ee3-95e3-ea66b6977b67)), which Routable can't know.
- **Gap:** the research found no app that sends a last note, shows one waiting, or uses a one-line notice that doesn't block. Those parts are mine, so watch them in the pilot.

**Observations in Routable**
- Profile's footer is 7.2 phone screens down with 12 walks, and isn't there with none. Appearance is on the first screen in both cases.
- The real client can get stuck on `"stopping"` with no note left to send (section 3.5, item 2).
- "Photos on the way" in Profile is already a closed row with a chevron. Appearance is already a set of joined buttons. I reuse both.

**Hypotheses**
- People who don't mind will leave the line alone, and people who do will reach the switch in one tap.
- "Usage data" is clearer than the alternatives. My first draft said "Routable counts what you do in the app". In a walking app that reads like a tally of your walks, and it hid that something is sent, and to whom. "Analytics" is jargon, and the Feed already uses "Report" for something else.
- One second is long enough to call it told. It isn't long enough to read it.

### 2.2 Where the line sits

![Five places for the line, at 390 px and at 320 px with 200% text](assets/2026-12-20-analytics-screens/02-notice-directions.jpg)

| Direction | Optimises | 390 × 844 | 320 × 568, 200% text | Verdict |
|---|---|---|---|---|
| **A. First row of the sheet, and the sheet rests higher** | Nothing is covered, and one place serves the list and a shared walk | 102 px. The map gives up that much for one visit | Whole, and clear of the tabs | **Chosen** |
| B. The toast slot, over the map | Leaves the sheet alone | 127 px over the map and the route | Covers "Find a walk" and "Walking with" | It also looks like a toast, which goes by itself |
| C. A card on the sheet's edge | Close to the thumb | Covers the map's legend. On the live map it would cover "You" and "T lines" too (from the code: the mock map doesn't draw them) | The first 99 to 133 px are cut off | The notice itself becomes unreadable |
| D. Above the tabs | The spot people know from cookie banners | Covers the walk's title | Covers the title, and Start on a walk | It hides what they came for |
| E. On the Welcome card | No new place, read before anything else | Fits | Below the first screen | Shared-link visitors, returning guests and accounts never see Welcome |

Without the higher resting place, A fails too: the walk's title ends up behind the Start bar, and at 200% text the line runs under the tabs.

### 2.3 Two smaller choices

**A switch inside the line?** No. (a) *A switch in the line* needs the last-note sentence beside it, so the line becomes a card, and the setting lives in two places. (b) *A "Turn off" link* acts before the person has read that a note goes. (c) *A link to the switch* costs one more tap and keeps one switch, next to its explanation. Chosen.

**When does the first data go?** (a) *As the app opens:* the notice would then describe something that has already happened. (b) *Once the line has been on screen for a second:* on by default, and nobody is counted before being told. Chosen. (c) *After a tap:* people who ignore the line would never be counted, which turns "on by default" into opt-in, and that was decided. The cost of (b) is in section 6.

### 2.4 Where the switch and the code live

![Four places for the row in Profile](assets/2026-12-20-analytics-screens/03-profile-directions.jpg)

| Direction | What it costs | Verdict |
|---|---|---|
| **P1. One closed row under Appearance** | 48 px on the first screen of Profile | **Chosen.** Always there, always in the same place, and it shows its state closed |
| P2. The same, always open | 674 to 753 px. With 12 walks, "Your Boston" moves from the first screen to the second | Too loud for a setting most people never touch |
| P3. In the footer, beside Download and Delete | The right neighbours, but 7.2 screens down with 12 walks, and 1.4 with none | Fails "reachable by someone with no walks" unless the footer is rebuilt |
| P4. A settings page of its own | A new page, a new back button and one more tap, for one switch | Worth it when Profile has more settings |

For the code: **inside the usage row** (chosen), because it only says whose usage data this is. *Its own row under Appearance* would put a testers-only control in front of everyone. *In the footer* fails the tester whose storage was wiped, who has no walks and so no footer. *The personal link alone* was ruled out by the founder's decision, but it stays the quickest way back.

---

## 3. Every state

**Reused:** the sheet and its handle, `.inline-link`, Appearance's joined buttons (`.theme-choice`, `.theme-segments`), the closed row of "Photos on the way" (`.your-boston-photos`), `.editor-error`, `.plan-secondary` and `ConfirmStep`.
**New:** one component, the line. Nothing existing fits: the app's toast sits over the map and goes by itself, and the list's status lines say what just happened.

### 3.1 The line

**It shows when all of this is true:**
1. This browser sends usage data: the production build and address, a person's browser, a time zone outside Europe, and storage that can be written.
2. The switch is on, and the line hasn't been seen in this browser.
3. The walk list or a walk's own page is on screen (`view` is "list" or "detail"), and no page is over it (Profile, the Feed, Log a past walk). So not on Welcome, in Edit, in directions, or on a past walk whose walk is gone.
4. No walk is in progress or just finished (`walkPhase` is null). Once the walking bar ships, the line also waits while that bar is up, on any screen.
5. On the list, no other status line is up ("Deleted …", "Opening your walk link…", a link or the walks that couldn't load). What just happened goes first. While the walks are still loading, the line does show.

**Where:** in `section#sheet`, right after the handle, before whatever the sheet is showing. One component serves both screens. It's a row, not a card: the sentence in `--ink` at 16px/1.4, the two links under it (`.inline-link`, 44px tall, left and right, wrapping when they must), then a 1px `--line`.

**How the sheet makes room (phones):** its resting height becomes `min(--peek + the line's height, 100svh − 64px)` in the three rules that use `--peek` today: the bottom of `.map-panel`, the top of `.sheet-peek-mark` and the height of `.sheet-spacer`. Measure the line with a `ResizeObserver`, so rotation and text size are covered. From 900px the sheet floats, so the map keeps its full height.

![Dark, 320 px with 200% text, landscape and desktop](assets/2026-12-20-analytics-screens/06-dark-large-landscape.jpg)

**"Seen"** means the whole sentence is in the window, above the tabs or the walk's bottom bar, in a browser tab that's in front, for one second without a break. Leaving that browser tab starts the second again. Then the client keeps that fact and sends what was waiting. Tapping either link, or On or Off in Profile, counts at once. A sheet opened on top (Map key, Pick a day, share) changes nothing: the line is still there when it closes.

**How it leaves**

| | |
|---|---|
| Close | It fades, then goes. In the same frame the page scrolls by exactly what moved, so nothing under the line shifts. Focus goes to the screen's heading, without scrolling |
| See what’s sent | Profile opens with the row open and at the top, and focus on it. At 320px with 200% text its label is partly scrolled off, so that the switch and the whole sentence fit above the tabs. Coming back, the line is gone and focus is on the heading |
| Ignored, after it's been seen | It stays while that screen does. Opening a walk, Profile or Feed, or starting a walk, takes it away for good |
| Ignored, not seen yet | It moves along to the next screen that can hold it |

**Situations**

| Situation | What happens |
|---|---|
| Someone with walks, on the first open after analytics ships | The same line, once |
| They leave within the second | Nothing is sent. The events wait here and the line is back next time |
| Reload, after it was seen | No line |
| Offline at first launch | The line shows as usual. Events go when the phone is back online, if that's within 7 days (the client's limit) |
| The server is slow or failing | Nothing to see. The client tries again |
| A walk link that can't open, or walks that can't load | That status line has the place. The usage line waits, and nothing is sent |
| A walk starts before the second is up | The line steps aside, the events wait, and it's back when the walk is over |
| They sign out | The line stays seen. It belongs to this browser, not to the account |
| A European time zone, switched off, or storage refuses | Never shown. Nothing is kept or sent |
| The browser's storage was wiped | It's a new browser to Routable: on again, and the line first |
| Another browser tab | Once it's been seen in one, the next opening doesn't show it |

**Screen readers.** The row is a region named "Usage data". The sentence sits in a `role="status"` element that's in the page, empty, before the sentence is put in, so it's read once, politely. Both links are real buttons. Order: Map key, the sheet's handle, See what’s sent, Close, then the list or the walk.

**Motion.** No entrance: it's there when the screen is. Close: opacity to 0 in 150ms `var(--ease-out)`, the same with reduced motion. From the keyboard it goes at once. If the screen changes during the fade, it's simply gone.

### 3.2 The "Usage data" row

![The row in every state](assets/2026-12-20-analytics-screens/04-usage-states.png)

**Anatomy.** A `<details>` under the Appearance control and as wide as it (up to 300px), built like "Photos on the way": a 48px summary with the label, the value and a chevron. Inside, in this order: On and Off (Appearance's joined buttons, two across), the sentence for the state, "What’s sent when this is on", the Supabase paragraph, the delete paragraph, the tester row. The switch comes first, so it never moves when the words under it change. When the row opens, the page scrolls just enough to bring the state sentence above the tabs, so it's read before anyone taps Off. It doesn't scroll if focus is already inside the row: `toggle` fires late, and the scroll would pull the page away from someone using a keyboard.

| State | Stored as | What happens |
|---|---|---|
| **On** | no `rt2:analytics` key | Off is described by the last-note sentence, which is already on screen before the tap |
| **Off, note waiting** | `"stopping"`, and a note in the queue | Off shows at the tap. The waiting sentence appears only if the note is still here 1.5 seconds later, so a normal switch-off doesn't flicker. After a reload it's there at once. It goes by itself when the note lands |
| **Off** | `"off"`, or `"stopping"` with no note left | Nothing is recorded or sent |
| **Not sent** | any | On and Off still work and are kept for later. Switching off sends no note |

- **Offline, slow or failing server:** the switch works the same and the note waits.
- **On again:** sending resumes, and the On sentence is back. Nothing says the earlier days are filled in, because they aren't. A note that was still waiting goes anyway.
- **Storage refuses:** the choice springs back and the error shows between the switch and the sentence.
- **Another browser tab** changes it: this one follows.
- **Reload:** every state above is the same after one.
- **Signing out** keeps the switch as it is, like Appearance. The durability spec (§9.2) clears "every Routable key" but the theme and the map key, so it has to spare `rt2:analytics` and `rt2:analytics:told` too. Otherwise someone's Off turns back on without a word.

**Screen readers.** The summary reads "Usage data, On", and open or closed. On and Off are buttons in a group named "Usage data", with `aria-pressed`, as in Appearance. The state sentence is a `role="status"`, so the new words are read after the tap. The error is `role="alert"`. "What’s sent when this is on" labels the list and isn't a heading.

**Motion.** The row opens without animation. The chevron turns over 160ms; with reduced motion it turns at once. The buttons press as Appearance's do.

**Layout fixes that come with it**
- `.profile-page` needs `scroll-padding: calc(var(--top-safe) + 12px) 0 var(--nav-clear)`. Without it, keyboard focus on "Save code" ends up behind the tabs. It helps every control in Profile and Feed.
- On desktop, `.profile-id` shouldn't stick while the row is open, because the row is then taller than the window.

### 3.3 The tester code

![The tester code in every state](assets/2026-12-20-analytics-screens/05-code-states.png)

| State | What happens |
|---|---|
| **Empty** | Value "None", an empty field and no placeholder, so nobody reads an example as a code |
| **Typing** | Nothing is judged until Save. Typing clears the last message |
| **Refused** | The text stays, the message says what a code looks like and what's still saved, and focus goes back to the field (`aria-invalid`) |
| **Saved** | Trimmed and lowercased, read back from storage, then shown in the field, the value and the message. Never "correct" or "verified" |
| **Already holding one** | The code is the row's value, and it's in the field. Saving a new one replaces it |
| **Holding one while nothing is sent** | The code stays, and one more sentence says it isn't being used |

- **Wiped storage:** the value is "None" again. Opening the personal link or typing the code both bring it back.
- **Reload:** the code stays, the message doesn't. **Offline:** saving works, and the event waits.
- **Field:** `autocapitalize="none"`, `autocorrect="off"`, `autocomplete="off"`, no spell check, Done on the keyboard, and Return saves. It's 46px high, with "Save code" beside it, or under it up to 420px wide. Help and message are its description. The message is a `role="status"`.
- **No remove button.** A wrong code is replaced by the right one.

What the team can tell testers (not a screen): "Open your personal link again, or go to Profile, Usage data, Tester code. If you keep Routable on your Home Screen, do it once from there too: it has its own storage."

### 3.4 Delete, and the refusal line

![The delete question with its new sentence](assets/2026-12-20-analytics-screens/07-delete.png)

The new sentence is the same for a guest and an account, today and in the durability version. It's only true if the erase really happens, so it depends on item 6 in section 3.5. The delete changes neither the switch nor whether the line has been seen.

**The walks are deleted, but the server hasn't confirmed deleting the usage data.** The phone is offline, the server failed, or a guest's session couldn't be read. The words are in section 1, and the rest is the same today and in the durability version:

- **Where:** the line at the top of Activity (`notice` in `ProfilePage`). The §9.4 mock draws its done line under the empty Activity, but it was made before this line was built. Use this one, so there's one place.
- **Look:** the first sentence alone looks as it does after one walk: green, with the check mark. With the second sentence there's no check mark, because not everything is done: `--ink` on `--surface`, at 16px/1.45. Either way it needs 12px above it. Today it touches "Log a past walk".
- **When:** as soon as the erase answers, or one second after the walks are deleted if it hasn't, because the client waits up to 15 seconds. If the answer is then no, the second sentence joins, as long as the line is still up. In the durability version `deleteHistory()` only answers after the erase, so the screen can't wait for that alone.
- **Screen readers:** one `role="status"` element, as now. Focus goes to it when it appears, because the button that had focus is gone, and that's what gets it read. If the second sentence joins later, the status reads it out and focus stays where it is.
- **How long:** as that line does today, until they close Profile or open a walk. No timer. It isn't back after a reload, even if the erase is still owed.
- **The retry gets through while it's up:** nothing changes, and nothing is announced. The words are about the moment of the delete, so they stay true. So the client doesn't have to report later tries. The cost: nobody is told when it's done. If testers ask, the "Usage data" row is the place to say it, and then the client does have to report it.
- **What they have to do:** nothing, or open Routable here again if they close it first. There's no button, because Routable already tries by itself.
- **The question's sentence stays as it is.** It says what the button does, and with a working connection it's true at once. A doubt there would worry everyone, and this line tells the people it happens to.
- **Where the retry can still fail:** the browser's storage is cleared first, or a guest signs in to an account and the page closes first (analytics spec, §3). The line doesn't go into that. The privacy page has to.

If the walks themselves can't be deleted, nothing is, and the error that's there today shows instead of this line.

I checked the look on a static page with the app's stylesheet, not in the app. It's four lines at 390px, with contrast of 15.8:1 in light and 14.1:1 in dark. At 320px with 200% text it's nine lines for a guest and eleven signed in, so people have to scroll to read it all.

The refusal line is words only. It stays where the sync work puts it.

### 3.5 What the analytics client has to add

| # | Need | Why |
|---|---|---|
| 1 | Remember that the line was seen, and **send nothing before that**. It takes two checks: in `run()`, where batches leave (this covers the send before a sign-in too), and in `linkOnce()`, which ties this browser's ID to an account | Recommendation 3. With the first check alone, I saw a signed-in person's browser ID still go to `analytics_installs` before they'd seen the line. I used the key `rt2:analytics:told` |
| 2 | Treat `"stopping"` as off when no `analytics_off` is left in the queue | I ran the real client: it stays on `"stopping"` for good if the note passes 7 days, if the walk history is deleted meanwhile, or if they sign out meanwhile. The row would say "still waiting" forever |
| 3 | Tell the screen whether this browser sends at all, and whether a European time zone is why. Include a test write to storage | The two "Not sent" states, and no line where nothing is sent |
| 4 | Tell the screen when the switch, the code or "seen" changes, in this browser tab and others | The waiting sentence goes by itself |
| 5 | Give the saved code back after a save. Today `enterTesterCode` answers true even when the browser refused to store it | "Saved" must be true |
| 6 | When walks were deleted but `forget_my_analytics` didn't answer, remember it and ask again at the next start or `online`, before anything else is sent | Otherwise a guest who deletes offline keeps their usage data on the server, and the new sentence is false. At `0cb5e28` the failure is reported as `analyticsForgotten: false` and nothing tries again. The delete people have today (`lib/profile-sync.mjs`) doesn't call it yet; the analytics spec (§3) already says it must |

**Events:** none new. The switch records `analytics_off`, and the code records `tester_code_entered` with `via: "profile"`. Don't count views or taps of the line: the database refuses unknown events, and nobody needs to know who read a privacy line.

---

## 4. Acceptance criteria

"Tried" says whether I ran the check on the prototype. "Without the line" means the same screen with `rt2:analytics:told` set. How to make a local build behave like production is at the end of this section.

**The line**

| # | Criterion | Tried |
|---|---|---|
| AC-1 | A new guest on the list sees the line as the first thing under the sheet's handle: whole, above the tabs, covering nothing. At 390×844, 320×568 at 200% text, 844×390 and 1280×800, light and dark | yes |
| AC-2 | The same from `/?walk=<id>`. The walk's title is where it is without the line (±1px) | yes |
| AC-3 | No request reaches `log_events` or `analytics_installs` until the sentence has been wholly on screen for 1 second, for a guest and for someone signed in. Then the waiting events go | guest yes; signed in, in the client only |
| AC-4 | Reload after 400ms: the line is back, and nothing was sent | yes |
| AC-5 | A browser tab in the background (`visibilityState` hidden) never counts. One second after it comes forward, it does | yes |
| AC-6 | Seen, then reloaded: no line | yes |
| AC-7 | Seen, then a walk or Profile is opened: the line is gone and doesn't return. Back on the list, the cards are where they'd be without it | yes |
| AC-8 | Not seen yet, then a walk is opened: the line is on the walk's page, and nothing was sent | yes |
| AC-9 | A walk started before the second is up: no line and no request while walking, events waiting in `rt2:analytics:q`, and the line back after End walk | yes |
| AC-10 | Close: content under the line moves 1px at most, the sheet's edge comes down by the line's height, every stop is still in view on the map, and focus is on `#what-now-title` or `#walk-title` | yes |
| AC-11 | See what’s sent: Profile opens, the row is open, focus is on its summary, and the whole state sentence is above the tabs (390, and 320 at 200%). Back on the map there's no line, and focus is on the heading | yes |
| AC-12 | Someone with 3 finished walks sees the line once too | yes |
| AC-13 | `/?walk=no-such-walk`: the status line shows, the usage line doesn't, and nothing is sent | yes |
| AC-14 | No line, and nothing queued or sent, with `Europe/Paris`, with the switch off, and with storage that refuses writes. In those cases, and before the line was seen, opening and starting a suggested walk keeps no new key in the browser (analytics spec §3; review V-3) | yes |
| AC-15 | The sentence is added to a `role="status"` element that was already in the page. One region is named "Usage data" and the sentence is there once | yes |
| AC-16 | Keyboard: See what’s sent, then Close, then the list, each with a visible ring. Enter on Close removes the line at once | yes |
| AC-17 | Reduced motion: only opacity changes on the line, and the chevron turns without a transition | yes |
| AC-18 | At 1280×800 the map still reaches the bottom of the window with the line up | yes |

**The row**

| # | Criterion | Tried |
|---|---|---|
| AC-19 | Profile has one closed "Usage data" row right after Appearance, with no walks and with 12, and it shows its value. By keyboard, On, Off, Tester code, Your code and Save code each stay above the tabs with a visible ring, even when the keys come fast | yes |
| AC-20 | While On, the Off button's accessible description is the last-note sentence | yes |
| AC-21 | Off, online: Off is pressed and the value reads Off at once, the switch doesn't move, exactly one event goes (`analytics_off`), and nothing more goes, even after a reload. 1.7 seconds later there's no waiting sentence | yes |
| AC-22 | Off, offline or with a 503: the waiting sentence appears. After a reload the row still reads Off, with the sentence. When the server answers, one `analytics_off` goes and the sentence leaves by itself | yes |
| AC-23 | `rt2:analytics` is `"stopping"` and the queue has no `analytics_off`: the row reads as plain Off | yes |
| AC-24 | Off, then On: only the last note went while it was off, and no words promise a fresh start | yes |
| AC-25 | `Europe/Paris`: the value is "Not sent" and the European sentence shows. Off is kept after a tap, and no note goes | yes |
| AC-26 | On localhost: "Not sent" and "whatever you choose here" in the row, no line, and no request | yes |
| AC-27 | Storage refuses: the choice springs back, and an alert says nothing changed | yes |
| AC-28 | Another browser tab switches it off: this one shows Off without a reload | yes |

**The code**

| # | Criterion | Tried |
|---|---|---|
| AC-29 | "pilot01" is refused with the exact words, the text stays, nothing is stored, and focus is on the field with `aria-invalid="true"` | yes |
| AC-30 | "  ABCDEFGHIJ " and Return store `abcdefghij`. The field, the value and the message show it. One `tester_code_entered` goes with `via: "profile"` and the code. No message says correct, verified or valid | yes |
| AC-31 | "abcdefghi" with a code saved: the code is unchanged, and the message names it | yes |
| AC-32 | The browser refuses to store the code: the error shows, the value is unchanged, and nothing says Saved | yes |
| AC-33 | Off, or a European time zone, with a code saved: the "isn’t being used" sentence shows and the code stays | yes |
| AC-34 | Signed in with a code: "Signing out removes the code." After signing out, the value is "None", and the switch and `rt2:analytics:told` are as they were | the words only |
| AC-35 | Storage cleared: the value is "None". Typing the code, or opening `?tester=<code>`, brings it back | yes |

**Delete, the refusal line, and everywhere**

| # | Criterion | Tried |
|---|---|---|
| AC-36 | On a build that sends usage data, the delete question has the new sentence for a guest and for an account, and the Usage row says the delete takes usage data too. On a build that sends none, neither mentions usage data, and a failed erase adds no line to the done note (the user's decision, 20 Dec: usage data is mentioned only when the build sends it; review W-5, QA N3) | yes: `e2e/analytics.spec.mjs` "W-5" and "N3" (a build that sends none), `e2e/analytics-review.spec.mjs` "W-5" (one that sends it) |
| AC-37 | A guest's walks are deleted and `forget_my_analytics` fails: it's asked again at the next `online` or start, before any usage data goes, and nothing from before the delete is ever sent | no, it needs the build |
| AC-38 | `CLAIM_REFUSED` and the line in `addGuestWalks` match section 1, and neither says "phone" | no |
| AC-39 | axe finds nothing in any state above, in light and dark. No sideways scroll at 320px with 200% text, every target at least 44px, no type under 13px | yes |
| AC-40 | The new words never claim "anonymous", and never say "this device", "verified" or "correct". No heading is a question. No exclamation marks (`lib/design-rules.test.mjs` is the place) | yes, by script |
| AC-41 | A guest deletes their walk history while `forget_my_analytics` is blocked: the walks go, and the line at the top of Activity holds both guest sentences from section 1, in one `role="status"` element, with no check mark and no button. Focus is on it and it's in view. AC-39 and AC-40 hold for it too | the look only, on a static page |
| AC-42 | The same when the server confirms, and in a browser that never sent anything: the first sentence alone, with the check mark, and focus on it | no |
| AC-43 | Signed in, today's delete: the walks go, then `forget_my_analytics` answers 503. The line holds both signed-in sentences | no |
| AC-44 | The server never answers: one second after the walks are deleted, the first sentence is up. When the request times out the second one joins, and focus doesn't move. If they've left Profile by then, no line comes back | no |
| AC-45 | The retry gets through while the line is up: no word changes, focus stays, and nothing is announced. Closing Profile, opening a walk or reloading removes the line, and it doesn't come back while the erase is still owed | no |
| AC-46 | The walks themselves can't be deleted: nothing is, the error that's there today shows, and this line doesn't | no |

### Only a phone or a person can judge

1. VoiceOver on an iPhone reads the line without being asked, once. If it doesn't, wait 100ms or so before putting the sentence in.
2. VoiceOver reads the row as "Usage data", with its value and whether it's open, and reads Off's description before the double tap.
3. The higher sheet feels settled under the thumb: dragging it, closing the line halfway through a drag, and Safari's toolbar sliding away.
4. The line can be read in sunlight, and it isn't in the way on the street.
5. People understand it. Ask five people outside the team: "What does this line tell you? Who gets the data? What happens if you turn it off?" This matters most, because the words are my judgement.
6. A tester whose storage was wiped gets their code back with only the team's message.
7. A lawyer should see the words before any public launch. The analytics spec already plans that for Europe.

### How to test it without production

`analyticsAllowed()` only says yes on the production address, so QA has to look like production without touching it. This worked:

1. `npm run dev` with `NEXT_PUBLIC_ANALYTICS=on`, mock Google, and a made-up Supabase address ending in `.invalid`.
2. Open `https://routable.boston-routable.workers.dev/…` in Playwright, and answer **every** request to that host from localhost with `page.route`. As a second lock, start Chromium with `--host-resolver-rules="MAP routable.boston-routable.workers.dev 127.0.0.1:9, MAP *.supabase.co 127.0.0.1:9"`, so a request that slips past goes nowhere.
3. Bridge Next's development websocket to localhost with `page.routeWebSocket`. Without it React never starts, and the page stays on "Checking your session…".
4. Before the page loads, make `navigator.webdriver` false, use an iPhone user agent, block service workers, and set `timezoneId` (Boston, or `Europe/Paris`).
5. Answer `/rest/v1/rpc/log_events` with `{"inserted":n,"ignored":0,"invalid":0,"capped":0,"needs_session":0}`, or abort it for offline, or send a 503. Abort everything else that isn't localhost. For someone signed in, use `e2e/fake-supabase.mjs` and register it before the page opens.
6. The bridged sockets keep Node running, so end the script with `process.exit`.

In development React runs effects twice, so `app_opened` can appear twice. That isn't the line.

---

## 5. Proposed DESIGN.md changes

I haven't edited DESIGN.md. Each of these needs the lead's yes.

1. **Walking, "Above the first walk card".** The rule allows the "Today" row and "Right now", and nothing else. Add a third exception: *"and, first in the sheet, one line at a time about what just happened (a deleted walk, a link that didn't open) or, once per browser, the usage data line. What just happened goes first."* The status lines on `fix/p0-integrity` already need this.
2. **Copy, new rule.** *"What the app sends its team is called 'usage data'. Say who gets it and where it's turned off, and never call it anonymous. Say 'saved', never 'correct' or 'verified', for something the app can't check."* Why: a walk you made can be traced to its stops, so "anonymous" would be false.

No rule change, but two rows miss one that exists: the chevrons on "Photos on the way" and "More from here" still turn over time with reduced motion. The same one-line fix covers them.

---

## 6. How this was checked, and what it costs

### What I ran

All of it ran on the scratch prototype: a copy of `113168a` with the analytics client from `0cb5e28`, mock Google, a fake Supabase and headless Chromium.

| Check | Result |
|---|---|
| Behaviour: the line, the switch, the code, the delete words, focus, reloads, two tabs, offline, 503, blocked storage | 60 checks, 0 failed |
| Rendered states in light and dark, at 320 (also with 200% text), 360, 390, landscape, 900 and 1280: axe, sideways scroll, 44px targets, 13px type | 54 states, 0 findings |
| The line is whole and counts as seen, on the list and on a walk, at eight sizes from 320 to 844 wide, four of them with 200% text | 16 of 16 |
| The client on its own: three ways to stay stuck on `"stopping"`, a code "accepted" while storage refuses it, and an account's link leaving before the line was seen | All reproduced (section 3.5, items 1, 2 and 5). With the second check from item 1, nothing leaves |
| Fast keyboard use in the row, 15 times | 0 of 15 end behind the tabs. It was 13 of 15 before I stopped the row scrolling under the keyboard |
| `impeccable`'s detector on four live screens | 0 findings in the new parts. On the whole screens it flags `cream-palette`, `ai-color-palette` and `cramped-padding`, all in parts that were there before |

### What I didn't

- A real phone, Safari or VoiceOver. Only Chromium is installed here.
- The live Google map under the higher sheet. The mock map refits. Check the real one the next time the lead approves a live run.
- Real Supabase, the sign-out that clears the code, and the retry after a failed erase (AC-34, AC-37).
- A walk's page with a lobby on it.
- The words on people who aren't us.

### Where the two skills changed a decision

| Skill | What changed |
|---|---|
| `impeccable` | The line is a row with a hairline, not a card or a dialog. The switch and the rows are Appearance's and "Photos on the way", not new controls. Its critique also found, and I fixed: keyboard focus hidden behind the tabs, "Got it" (which sounds like agreeing) instead of "Close", "counts" (which reads as a tally of walks), a "What's sent" heading that contradicted Off, a waiting sentence that promised too much, and 102 px of map lost on desktop for nothing |
| `emil-design-eng` | Nothing under the line moves when it goes. It has no entrance, its exit only fades, and the keyboard gets no animation. The switch never moves under the finger. The waiting sentence holds back 1.5 seconds so it doesn't flash. The chevron doesn't turn over time with reduced motion |

`impeccable`'s critique ran in its read-only form: `DEGRADED: single-context (delegated read-only run)`, questions skipped. I marked it about 30 of 40. That's my own marking, so it's a checklist, not evidence.

### What it costs

- The map is 102 px shorter on the first visit (at 390 px).
- An opening that ends within a second, or where a failed link holds the place, only counts if the person is back within 7 days. Someone who walks as a guest and then signs in to an account, all before the line has been seen, loses those events.
- Someone who shares a browser isn't told again, because the line is once per browser. The row in Profile is always there.
- Off lives in the browser. If Safari clears the site's data after a week away (the durability spec has the source), it's on again, but the line comes first, before anything is sent.
- Testers have to open two rows to reach the code.
- On desktop with no walks, opening the row from the line leaves most of the page empty, because Profile's other columns are short.

**Left out on purpose:** how long the data is kept. The analytics spec says 13 months, but the job that deletes it isn't scheduled, so the app shouldn't promise it yet.
