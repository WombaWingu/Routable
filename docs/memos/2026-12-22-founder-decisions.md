# What only you can decide

22 December 2026, for the closed beta. Everything here is ready on our side. **Done so far: 1, 2 and 11.** Each of the others needs your yes, because it touches the live app, real people or money.

**If you only read one part: the order.** Say yes to a line and it gets done and checked, then the next.

| When | Decision | Costs |
|---|---|---|
| **First, an afternoon** | [1. A backup](#1-a-backup-we-know-we-can-restore) · [13. Walk with it](#13-walk-with-the-app-that-is-live) · [6. An address people can write to](#6-an-address-people-can-write-to) | $0 |
| **Then the release** | [2. Publish the candidate](#2-publish-the-candidate) · [3. One record for each walk](#3-one-record-for-each-walk-the-sync-release) · [4. Limits on places and "Walked by"](#4-limits-on-places-and-walked-by) · [11. The new recommender](#11-the-new-recommender) | $0 |
| **Before the first outside tester** | [5. The paid database plan](#5-the-paid-database-plan) (with [7. leaked passwords](#7-leaked-password-protection)) · [8. The words people agree to](#8-the-words-people-agree-to) · [9. A second moderator](#9-a-second-moderator) · [12. Google's budget](#12-googles-budget-and-what-we-keep) · [16. The two old pictures](#16-the-two-old-pictures) | $25 a month |
| **After the first week** | [14. Keep walk photos](#14-keep-walk-photos-in-the-account) · [10. Usage data](#10-usage-data) · [15. A place for our own tests](#15-a-separate-place-for-tests) | $0 |

Commands, checks and ways back are in [deploy-and-rollback.md](../architecture/deploy-and-rollback.md). They aren't repeated here.

## 1. A backup we know we can restore

| | |
|---|---|
| Problem | People's walks exist once. The free plan has no backup |
| Why it matters | One bad database change, and they're gone. Everything below that touches the database waits for this |
| Change | You save everything to a file on your Mac. The tool restores it there and compares every row |
| Touches | Nothing on the server: it only reads. The file has walks, emails and password hashes in it |
| Costs | Nothing |
| Needs | The database password, which only you type. We never see it |
| Steps | "A backup we know we can restore" in the release guide. Once: install the tool and download Supabase's certificate. Then three commands: your password, `save`, `rehearse` |
| How we know | It says "every row the same". The rehearsal then says `ok` on every line |
| Going back | Delete the file |
| **Done** | **22 December.** 34 tables, 569 rows, every row the same; the rehearsal said `ok` on all 14 lines. Take a new one on the day of each database change (3, 4, 10 and 14) |

## 2. Publish the candidate

| | |
|---|---|
| Problem | Six branches of work are joined and tested, and none of it is live |
| Why it matters | Your walk and the testers should be on what we mean to keep |
| Change | `feat/convergence` becomes `main`. ontheway.one updates itself in about 90 seconds |
| Touches | Everyone who opens the app, and the public GitHub page: all the code and these notes become visible there |
| Costs | Nothing |
| Needs | Your yes to push |
| Steps | "The app" in the release guide |
| How we know | The full test run on that exact commit, then the five checks after publishing |
| Going back | One command, under a minute |
| **We recommend** | **Yes, with the new switches off at first.** Then what changes is movement and mending; the bigger switches follow one at a time |
| **Done** | **22 December, 19:52 in Boston.** Live as `241a23b`, checked on the real site as a guest |

## 3. One record for each walk (the sync release)

| | |
|---|---|
| Problem | An account is saved as one big piece, and the newest save wins |
| Why it matters | Two phones saving in the same moment can lose a change. A guest who makes an account can't open their old photos |
| Change | Each walk, heart and list becomes its own record. The first time someone opens the app, their old copy is brought over |
| Touches | A new table, and how every account saves. Today that's 8 accounts, one of them with anything saved |
| Costs | Nothing |
| Needs | Yes to one database change, one switch, and one line that stops the old way of saving |
| Steps | "The sync release" in the guide, after decision 1, in one sitting |
| How we know | The rehearsal on your own data; then a check that lists anything missing; then steps 13 and 14 of [your walk](../operations/beta.md), on two devices |
| Going back | Within hours. Later than that, walks saved the new way wouldn't show in the old version, so we'd mend forward. The old copies stay 90 days |
| **We recommend** | **Yes, before outside testers.** It gets harder with every account. The old way is retired after 90 days, with its own yes |

## 4. Limits on places and "Walked by"

| | |
|---|---|
| Problem | Anyone can add made-up places to our list, and one person can push up a walk's "Walked by" with new guest accounts |
| Why it matters | "Walked by 12" has to be true, or we shouldn't say it |
| Change | Places need a real-looking Google id and there's a limit for each person. Only accounts count in "Walked by" |
| Touches | Two tables. Six walks lose 13 between them, because guests stop counting |
| Costs | Nothing |
| Needs | Yes to one database change |
| Steps | "Catalogue limits" in the guide |
| How we know | One query, before and after. None of today's 120 places would be refused (checked 22 December) |
| Going back | Four lines. No row is lost either way |
| **We recommend** | **Yes.** It depends on nothing else |

## 5. The paid database plan

| | |
|---|---|
| Problem | The free plan keeps no backup, and pauses a quiet project after a week |
| Why it matters | Ten testers who walk at weekends are a quiet project. A paused one is an app that can't sign anyone in |
| Change | Supabase's Pro plan: a backup every day, kept 7 days, and no pausing |
| Touches | Billing. Nothing in the app |
| Costs | $25 a month. Its backups don't include photo files; no plan's do |
| Needs | You, with a card |
| Steps | Dashboard › Organization › Billing |
| How we know | A first backup shows under Database › Backups the next day |
| Going back | Cancel; the project stays |
| **We recommend** | **Yes, the week outside testers start.** Decision 1 is enough until then |

## 6. An address people can write to

| | |
|---|---|
| Problem | The app has nowhere to write. All three legal texts promise there is |
| Why it matters | Someone who lost a walk, or is being bothered, has no way to say so |
| Change | One address. **Contact** then shows in Settings: it's built, and hidden without an address |
| Touches | Settings only |
| Costs | $0 with a mailbox you have |
| Needs | The address, and who reads it each day. Not your private one: it will be public |
| Steps | Put `NEXT_PUBLIC_SUPPORT_EMAIL` in Cloudflare's build settings, then build again |
| How we know | Settings › Contact opens a message to it, and it arrives |
| Going back | Remove it and build again |
| **We recommend** | **Yes, now.** It's five minutes and three other things wait for it |

## 7. Leaked-password protection

| | |
|---|---|
| Problem | Someone can choose a password that's on a public list of stolen ones |
| Why it matters | Those are the first ones tried |
| Change | Supabase checks new passwords against that list |
| Touches | Sign-up and password changes. Today's passwords keep working |
| Costs | Part of decision 5, and not to be had without it |
| Needs | Decision 5 |
| Steps | Dashboard › Authentication › Email › Prevent use of leaked passwords |
| How we know | Supabase's security page stops listing it. It's the only thing there we don't mean to be so |
| Going back | The same switch |
| **We recommend** | **Yes, the same day as 5** |

## 8. The words people agree to

| | |
|---|---|
| Problem | Terms, privacy and guidelines are drafts, with gaps only you can fill |
| Why it matters | Ten people will give us walks and photos. They should know what happens to them |
| Change | Someone qualified reads the drafts. You fill in who runs ontheway, the lowest age, the address, and how long we keep a guest's records |
| Touches | Three pages, switched off, and the testers' agreement |
| Costs | A lawyer's hour or two. We have no quote |
| Needs | You, and someone qualified. We can't approve these |
| Steps | The checklist in [docs/legal](../legal/README.md) |
| How we know | No brackets are left, and each promise matches the app. We check that part |
| Going back | A corrected text, with its date |
| **We recommend** | **For ten testers, the one-page agreement read by someone qualified. For everyone, all three** |

## 9. A second moderator

| | |
|---|---|
| Problem | You're the only one who can decide a report, so nobody can decide one about you |
| Why it matters | Community is open. The first bad afternoon will come when you're busy |
| Change | One more person sees Reports in Settings |
| Touches | One row. They can hide a walk or a comment and hold a person back; they can't read private walks |
| Costs | Their two minutes a day |
| Needs | Someone you trust, with an account, who has said yes |
| Steps | One line in [community.md](../operations/community.md) |
| How we know | They see Reports, and a test report reaches them |
| Going back | One line |
| **We recommend** | **Yes, before the first outside tester.** Or close Community until there is one: a switch, at once |

## 10. Usage data

| | |
|---|---|
| Problem | We'll only know what testers tell us |
| Why it matters | People are kind. Whether they take a second walk is the question, and nobody has to remember it |
| Change | The app sends which walks are opened, started and finished. Never a name, a place or a time of day |
| Touches | New tables, the privacy text, and one line people see the first time |
| Costs | Nothing at this size |
| Needs | Yes to a database change, the privacy paragraph and the switch |
| Steps | [usage-data.md](../operations/usage-data.md), in that order |
| How we know | One day of our own walks, before the first tester's |
| Going back | One line stops it at once; the switch, for good |
| **We recommend** | **Not in the first week.** Starts and finishes are counted already, by day, and that answers the 31 January question. Decide after five conversations |

## 11. The new recommender

| | |
|---|---|
| Problem | The live app suggests walks a simpler way. Your formula is finished and switched off |
| Why it matters | "A walk that fits you, today" is the promise. It's also what testers will judge first |
| Change | One switch. Your formula and its four numbers (γ, λ, μ, α) are as you wrote them. Around it are choices we made, listed below: they need your yes or no too |
| Touches | Suggestions, Make a walk, and "What you like" in Settings |
| Costs | No new kind of Google request, and none to search. A whole made-up outing, with a friend planning along and a reload on the way, came to about 15 cents by our count |
| Needs | Your eye on the facts it works from, for 117 places: how much nature, food or history, how lively, what it costs, how long. **Claude wrote them. You've checked 38** |
| Steps | Read `lib/place-facts.mjs` for places you know, tell us what's wrong, then `NEXT_PUBLIC_RECOMMENDER=on` |
| How we know | The tests hold the formula to the best possible answer on small sets. Only a person can say if a walk is a good idea |
| Going back | The switch |
| **We recommend** | **Yes for the beta, once you've read the facts for twenty places you know** |
| **Since** | **22 December:** you asked for it to run the app, and for people to notice. It's built that way (Op 97), first screen included, and live since the same evening as `9b86b8c`. **You've read the facts for 38 places** (Op 99), about four in five of those the first screen shows, and put Harvard Bridge right; that's live too (Op 100). The other 79 are still our guesses |

What we chose around your formula. Say no to any of them and it's a small change:

| Our choice | Why |
|---|---|
| Two of the three walks may share one place at most | Your diversity score alone let near-copies through |
| About one stop for every 45 minutes, two to five in all | Your score adds up stops, so with room for five it fills two hours with ten-minute visits. Our own walks run at about 46 minutes a stop |
| Four more things to like: history, shopping, things to do, lively places | People ask for them, and your four don't cover them |
| When someone picks what they like, those count fully and the rest count half | Not picking something is silence, not a no |
| Who's coming nudges the start, up to your own strongest weight (0.9): a date leans to food and nature; friends to food, things to do and lively; family to culture, nature and things to do; alone to culture, nature and shops | So the first three walks differ by company before anyone sets anything |
| With family, bars are left out altogether | A lean would only make them rarer |
| Walking: 60 minutes in all, as you set, and 20 at one go. "Short" is 30 and 12, "long" is 90 and 40. A stop added at the end is at most 15 minutes away | Your 60 minutes alone allowed one walk of an hour between two stops |
| "Slow" stays a quarter longer at each stop, "quick" a quarter shorter | Your visit times are for the usual pace |
| Our own limits stretch around places you've already chosen: up to 75 minutes, $20 and 15 minutes of walking more. A limit you set never does | So what you chose stays, with room for one more |
| It looks at the 40 best-liked places in reach, and stops after 10,000 steps | A phone never waits. Up to three hours the answer is exact; at four hours the three walks score about 1% under a full search |
| A park with no listed hours counts as open until 9 pm | Otherwise it would suggest parks at midnight |
| Late in the evening it still offers whole walks: at 9:15 pm, two hours of them, if every stop is open | "Right now" stops at 9 pm, "Near me" doesn't. We left the difference for you to decide |

## 12. Google's budget, and what we keep

| | |
|---|---|
| Problem | Nothing on Google's side stops a bad day. And our list of walks stores opening hours and prices that came from Google, which their terms, as we read them, don't allow |
| Why it matters | The first is money. The second is their right to switch us off |
| Change | A budget alert and daily limits now. Later, our own facts in place of Google's |
| Touches | Google Cloud's settings, then `routes.json` |
| Costs | About 14 cents for a person who browses and takes a walk, after the free amount. Ten testers with two walks a week: under $15 a month, by our own count. No invoice has been compared |
| Needs | You, in Google Cloud. For the second part, someone qualified |
| Steps | Billing › Budgets: $20 a month, with alerts at 50, 90 and 100%. Quotas: 500 a day each for photos and directions, 100 a day each for place details and nearby search. An alert only tells you; a quota stops it. The worst possible day is then about $12 |
| How we know | Both show in the console. After a month, compare the invoice with [our estimate](../architecture/google-cost.md) |
| Going back | Raise them |
| **We recommend** | **Yes, before testers.** If you also want us to check the new version against the real Google once, allow $2 for it. We'd stop there |

## 13. Walk with the app that is live

| | |
|---|---|
| Problem | Every test ran on a computer, with made-up people. Nobody has taken a walk with it |
| Why it matters | A phone in a pocket loses signal, location and battery in ways no test of ours does |
| Change | You take one real walk, 16 steps, about 90 minutes |
| Touches | Your account, and one more for the parts with a friend |
| Costs | An afternoon, and cents |
| Needs | You, an iPhone, a Mac |
| Steps | [beta.md, part 1](../operations/beta.md) |
| How we know | You write *worked*, *odd* or *broke* on each |
| Going back | – |
| **We recommend** | **Yes, before anything else on this page if you can only do one thing** |

## 14. Keep walk photos in the account

| | |
|---|---|
| Problem | A photo taken on a walk lives in that one browser. A lost phone loses it |
| Why it matters | Looking back is half of what this app is for |
| Change | After the first walk with photos, the app asks once. Nothing is sent before a yes |
| Touches | Private photo files, for the first time. Their hidden place and time are removed first |
| Costs | Ten testers fit in the free gigabyte for over a year. At 10,000 people, about $13 to $27 a month on top of the plan |
| Needs | Decision 3 live and settled; yes to a database change, a privacy paragraph and a switch |
| Steps | "Keeping walk photos" in the guide |
| How we know | On two of your devices: keep one, see it on the other, delete it there, see it gone from both and from the count |
| Going back | The switch. Kept photos stay, unseen |
| **We recommend** | **Yes, a week after decision 3, never the same day** |

## 15. A separate place for tests

| | |
|---|---|
| Problem | There's one database, the real one. We can't try sign-in, email or photo storage for real without touching it |
| Why it matters | Those three are what our tests can't cover |
| Change | A second project with made-up people |
| Touches | Nothing live |
| Costs | $0 as a free project (Supabase allows two). It would have to be in another free organization if the first one moves to the paid plan |
| Needs | You make it, because it makes an account. Then two keys in our settings |
| Steps | New organization › new project, in the same region. We put the 31 database files in it |
| How we know | The access check passes there, and a sign-up email arrives |
| Going back | Delete it |
| **We recommend** | **Yes, when decision 3 is settled.** The backup rehearsal covers the release itself |

## 16. The two old pictures

| | |
|---|---|
| Problem | Four files are stored. Two of them, a walk photo and a profile picture from before 20 December, still have the name the phone gave them, and most likely the place and time hidden inside. The other two were cleaned when they were shared |
| Why it matters | We say a photo loses those before it's sent |
| Change | Clean both the way the app does now, or delete them |
| Touches | Two files. Only its owner can open the walk photo. **The profile picture can be opened by anyone signed in who can see that person**, so by testers too |
| Costs | Nothing |
| Needs | Yes, and the word of whoever they belong to: someone on the team, as far as we can tell |
| Steps | The owner deletes that logged walk and logs it again with the photo, and picks the profile picture again. The app cleans both on the way in |
| How we know | The file's new name is one the app gave it |
| Going back | None: keep the originals on your own phone |
| **We recommend** | **Yes, this way, before the first outside tester.** Nobody has to open somebody else's photo. If they'd rather not, delete the two files |
