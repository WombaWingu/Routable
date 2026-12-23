# Trying ontheway for real

Three parts: the founder's own walk (one afternoon), about ten outside testers, and what has to be true before each wider opening. Everything automated so far ran on made-up data in a desktop browser. **None of it shows how the app behaves in a pocket.**

## 1. The founder's test

**You need:** an iPhone with Safari, a Mac, your account, a second account (a friend's, or one you make), about 90 minutes, and a walk of 3 or more stops near you. Do it on ontheway.one, after the version you want to test is live. Start screen recording for steps 3 to 10, and bring a battery.

For each step: write *worked*, *odd* or *broke*, and one line. If it broke, take a screenshot before touching anything, and note the time.

| # | Do | You should see | It's a failure if | Keep |
|---|---|---|---|---|
| 1 | Open ontheway.one in Safari, on mobile data. Sign in | Welcome, then your walks within about 5 seconds | Blank for more than 5 s; someone else's walks; a walk you had is gone | How long it took |
| 2 | Share › Add to Home Screen. Open it from there | The icon, no Safari bars. It may ask you to sign in again: that's iPhone | It doesn't open, or loses walks after you sign in | Screenshot |
| 3 | Pick a walk, **Start walk**. Allow location | A map that follows you, the first stop's name, a way there | The dot is far off for over a minute; the wrong stop | Start time |
| 4 | Lock the phone. Walk 5 minutes. Unlock | The same walk, same stop, and the dot catches up | It's back at the list with no **Resume walk** | What you saw first |
| 5 | Open another app for 10 minutes, come back | The same | The same | – |
| 6 | At a stop tap **I'm here**, then **Walk to …**. Once, take a wrong turn on purpose for a block | After a little while, a calm line that you're off the route, with **New directions** | It says so while you're on the route; it never says so; new directions lead somewhere wrong | Screenshot, and where |
| 7 | Take a photo on the way (**Snap**) | "Saving…", then your photo | No photo; the app reloads and forgets the stop | – |
| 8 | Turn on Airplane Mode. Tap **I'm here** at the next stop, and take a photo | Both work. Lines about the map or directions are plain | A tap does nothing; it waits forever | Screenshot |
| 9 | Still offline: close the app fully. Turn the signal back on, open it | **Resume walk**, at the right stop, photo still there. (Offline it won't open at all: known) | Wrong stop, or the walk is gone | Screenshot |
| 10 | **Finish the walk** | The finish card: stops you reached, and about how long you were out | A stop you skipped is listed; the time is wrong by more than a few minutes | Screenshot, your own watch's time |
| 11 | **Replay your journey** | Your stops in order, your photos where you took them | Photos in the wrong place; it says you walked somewhere you didn't | Recording |
| 12 | Me › Your Boston | The neighborhoods you were in | One you weren't in | Screenshot |
| 13 | On the Mac, sign in to the same account | The walk is there. The photos aren't: they're on the phone, and the sign-out step says so | The walk is missing after a reload | Time it took |
| 14 | On the Mac heart a walk; on the phone, in Airplane Mode, heart another. Signal back on, open both again | Both hearts on both | One is missing | Which one |
| 15 | Share the walk with friends from the finish card or Me | It's in Feed. No time of day, nobody's location | It shows more than you chose | Screenshot |
| 16 | As the second account: be friends, open the shared walk, comment. Then block the first account | The comment arrives. After the block, neither finds the other | Anything still visible after the block | Screenshots of both |

**Stop and tell the team at once if** a walk or photo disappears, you see anything of someone else's, or a person you blocked can see you.

Steps 13 and 14 test today's way of saving. Repeat them after the sync release: they're the check that decides whether it stays.

### The second walk, on the closed-beta candidate

Steps 1 to 16 are for the app as a whole. These are for what the closed-beta candidate added. **17 to 22 are ready: live since 22 December.** 23 to 25 wait for their switch ([decisions](../memos/2026-12-22-founder-decisions.md) 3 and 14). Do each group on a real walk, in this order, never on the same day.

| # | Do | You should see | It's a failure if | Keep |
|---|---|---|---|---|
| | **How it moves** (ready: live since 22 December) | | | |
| 17 | Use it for ten minutes as you normally would: open walks, close sheets, swipe back, turn the list | Things go back where they came from. You stop noticing | You wait for something to finish moving; something jumps; a swipe back shows the same move twice | Recording, and any moment that annoyed you |
| 18 | Settings › Accessibility › Motion › Reduce Motion on, and open three walks | The same app, with fades instead of travel | Anything still flies across the screen | – |
| 19 | On a walk, two quick taps on **Start walk**, then on **I'm here** | One thing happens for each | It says you've reached a stop you haven't | – |
| | **Suggestions** (ready: you've read the facts for 38 places) | | | |
| 20 | Before you leave: **Near me**. Read all three, out loud, to someone who knows Boston | Three walks that differ, and a reason for each that's true | Two are nearly the same; a reason is wrong; you'd be embarrassed to send a friend on one | Screenshot, and what they said |
| 21 | Set 1 hour, then $0, then **What you like**: two things | The walks change, and keep to it | It says something fits that doesn't; it stops asking what you want and starts telling you | – |
| 22 | **Pick a place** you want to go to, add a second you know, take a third from the app. Walk it | Your two stay, in your order. Each stop is open when you arrive | One of yours is gone or moved; you stand before a closed door the app called open | The door |
| | **One record for each walk** (after the sync release) | | | |
| 23 | Steps 13 and 14 again. Then delete a walk on the Mac while the phone is in Airplane Mode; signal on | Gone from both, and it stays gone tomorrow | It comes back | Look again the next day |
| 24 | As a guest on another phone: take a short walk with a photo, then make an account | The app shows what it found and asks. The walk is there once | It's there twice, or not at all | – |
| | **Photos in the account** (a week later) | | | |
| 25 | Finish a walk with photos and say **Keep them**. Open it on the Mac. Delete one there | Both devices have them, then both have one less | A photo that's gone comes back; one you never said yes to is on the Mac | – |

Two people, once: plan a walk together (**With friends**), one adds a place, the other agrees, and take it. Write down each time one of you asked the other "did you get it?".

## 2. About ten outside testers

### Who

Live in or around Boston, have an iPhone or Android phone, and walk for pleasure at least monthly. Aim for: 3 or more who don't know the founder at all, 2 or more Android phones, 2 who usually walk with a partner or children, 1 who uses larger text or a screen reader. Not: the team, investors, or anyone who has seen the app. Say it's a test of the app, not of them. Pay or thank everyone the same, whatever they say.

### What they get first

Only this:

> Thanks for trying ontheway. It's an app for walks around Boston. Here's your link: [personal link]. Use it however you like over the next few weeks, and only if you feel like it. If something goes wrong, reply with a screenshot. Please don't use it while crossing the street.

No tour, and no mention of replay, Your Boston or sharing. **Whether they find those is one of the things we're learning.** Send the agreement below before the link.

### First session, 20 minutes, one person at a time

Watch, don't help. If they ask how something works: "What would you expect?" Write down what they did, not what you think of it.

1. Give them the link and nothing else. After one minute: "What is this for? Who is it for?"
2. "You have an hour free this afternoon. Show me what you'd do."
3. "You're out on that walk and it starts to rain." (Do they find End? What do they think is kept?)
4. "What does the app know about you, and who can see it?"
5. "Anything you expected to find, and didn't?"

**With the recommender on, in step 2:** don't point at the suggestions. Write down whether they touched "What do you like?" by themselves, and what they said when the walks changed. Then whether they used **Near me**, **Pick a place**, a walk from the list, or made their own, and what they changed. Then: "Tell me why it suggested this one." If they can't say, or say something untrue, that's *got stuck*.

Then leave them alone. A message about walking again counts as a prompt: write it down with the date (see the [go/no-go memo](../memos/go-no-go-measurement.md)).

### After their first walk

- Tell me about the walk. (Before any question about the app.)
- What did you do when you weren't sure where to go?
- Was anything the app told you wrong?
- What, if anything, did you look at afterwards?
- Would you have taken this walk without it?
- *If they built or changed a walk:* how did you put it together? Where did it do something you didn't expect?
- *If they took a suggested one:* which stop would you leave out?
- Was there a moment when it was slow, jumpy, or in your way?
- *Two weeks later:* have you looked at that walk again? What for? (Don't say where it is.)

Not: "Did you like the replay?", "Would you use it again?", or a score out of 10. People are kind, and say yes.

### What we want to know, and what counts as an answer

| Question | Counts | Doesn't count |
|---|---|---|
| Do they get what it's for? | Their own words, in the first minute, unhelped | Nodding when we explain it |
| Are the suggestions useful? | They walked one, and would leave out no stop, or say which | "Nice ideas" |
| Can they build a walk? | They did, without asking, and it was the walk they meant | "I think I could" |
| Do they trust the way it leads them? | They put the phone away between stops, or say where they stopped believing it | "The map looks good" |
| Does the movement help or annoy? | They never mention it, or name the moment it got in the way | "Smooth!" in the first minute |
| Do they value what's kept? | They opened an old walk or showed it to someone, unasked | "It's great that it saves them" |
| Would they come back? | **They took a second walk, with no message from us** | Any sentence that begins with "I would" |

Write the first kind down as *did*, the second as *said*. Only *did* goes into the go/no-go.

### Reporting a problem

```
What I was trying to do:
What happened instead:
Where I was (street or stop), and the time:
Signal: good / weak / none        Battery saver: on / off
Phone and browser, or home-screen icon:
Did anything disappear? What?
Screenshot:
Did it happen again when you tried?
```

### Problem, or preference?

| Kind | How to tell | What to do |
|---|---|---|
| **Broken** | It contradicts what the app says or promises | Fix. One report is enough. Lost data, wrong person's data or a safety problem stops the test |
| **Got stuck** | They wanted to do something and couldn't, or thought something untrue | Two people out of ten, unprompted: change it |
| **Would be nice** | "I'd like it to…" with no moment where it was needed | Ask when they last needed it. Write it down. Don't build it on one voice |
| **Taste** | Two people want opposite things | Leave it |

Someone other than the person who built it sorts the reports. Count people, not mentions.

### What they agree to

**Draft. A person qualified in privacy should read it before anyone signs.**

> You're trying an unfinished app. Taking part is your choice, and you can stop at any time, without a reason.
>
> **What the app keeps:** the walks you start and finish, by day; walks, words and photos you choose to save to an account or share. It doesn't record your route, and doesn't send your location to us. Google provides the map and sees the requests your phone makes to it.
>
> **What we write down:** what you tell us and what we see in a session you're in, under a code, not your name. The list of names and codes is kept apart, and deleted [date]. We record screen or voice only if you say yes that day.
>
> **[Only if usage data is on]** The app sends us usage data, like which walks you finish, with an ID for your browser and your code, so it isn't anonymous. You can turn that off in Settings.
>
> **To have it all deleted:** tell us, or use Delete account in Settings. Contact: [address].
>
> You're 18 or older. Watch the street, not the screen.

### Before the first tester

A contact address; the text above approved; the founder's test done without a *broke*; a second moderator (or Community closed), because their words can reach strangers; a budget alert in Google Cloud; the paid database plan, so there's a backup.

## 3. Before each opening

**Kinds:** T: a machine can check it. U: only real use shows it. F: the founder decides. X: someone outside decides.

| Opening | Must be true | Kind |
|---|---|---|
| **Internal** (founder, 2–3 people we know) | Every automated test passes on the exact commit that's live | T |
| | Rollback written, and the version to go back to is known | T |
| | No known way to lose a walk or see someone else's data in ordinary use | T, then U |
| **Closed beta** (about 10) | The 16 steps done on a real iPhone, none *broke*, and once on Android | U |
| | The sync release live, or testers told: one phone each, and photos on logged walks stay with the guest | F |
| | A restorable backup, and a restore tried once | T, F |
| | Agreement text approved; a contact address answered within a day | F, X |
| | Google budget alert and daily quotas set | F |
| | Reports read daily by a named person | F |
| **Wider public testing** (hundreds) | Of ten testers, ten finished a walk, and the memo's gate was read honestly, whichever way it came out | U |
| | No lost walk reported in four weeks; every *broken* report closed | U |
| | Most testers could say what the app is for within a minute, unhelped | U |
| | Privacy policy, terms and guidelines approved and published | X |
| | What we keep of Google's data settled ([R12](../architecture/google-cost.md)) | X, F |
| | CAPTCHA on guest sign-in; leaked-password protection on | F |
| | One real month's Google invoice compared with our estimate | T, F |
| **General release** | People come back on their own: the 30-day figure exists, with its denominator | U |
| | An accessibility check with people who use VoiceOver and large text | U, X |
| | A load test on a copy of the database at ten times the expected people | T |
| | Someone reachable every day for reports and outages, and a second person who can roll back | F |

**Where we are on 22 December 2026:** on the way to *Internal*. The automated part is there. The founder has opened the app on a phone; no walk has been taken with it. The candidate for the closed beta has been live since that evening, with the founder's algorithm picking the first screen. One record for each walk, and walk photos in the account, are still switched off.
