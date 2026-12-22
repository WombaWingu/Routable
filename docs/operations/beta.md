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

Then leave them alone. A message about walking again counts as a prompt: write it down with the date (see the [go/no-go memo](../memos/go-no-go-measurement.md)).

### After their first walk

- Tell me about the walk. (Before any question about the app.)
- What did you do when you weren't sure where to go?
- Was anything the app told you wrong?
- What, if anything, did you look at afterwards?
- Would you have taken this walk without it?

Not: "Did you like the replay?", "Would you use it again?", or a score out of 10. People are kind, and say yes.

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

**Where we are on 22 December 2026:** on the way to *Internal*. The automated part is there. The founder has opened the app on a phone; no walk has been taken with it.
