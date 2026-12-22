# Project Convergence Report

22 December 2026 · branch `feat/convergence` · Op 88 to 93

## 1. Summary

Six streams of work that were built apart are now one app: the reliable foundation, your recommender, the motion language, item-by-item saving, walk photos that last, and the social features. It's a candidate for the closed beta. **It isn't live**, and it needs you before it can be.

| Claim | True for this candidate? |
|---|---|
| **Implemented** | Yes, except the later parts of motion (section 5) |
| **Automatically verified** | Yes, on made-up data in a desktop browser and test databases (section 13) |
| **Independently reviewed** | @@REVIEW_LINE@@ |
| **Deployed** | **No.** ontheway.one is still `1c0a154` |
| **Seen on a real phone** | **No.** You opened the live app on an iPhone once. No walk has been taken with it |
| **Useful to real people** | **Not known.** No outside tester has used it |

**What joining them taught us:** almost every serious fault was *between* two pieces that each passed their own tests. With item saving on, the app forgot a guest in the middle of a walk. With the recommender on, the walks it suggested were hidden under the tab bar. Neither could be seen in either piece alone.

**What stands between this and ten testers** isn't more building. It's a backup, a walk on a real phone, somebody who knows Boston reading the facts behind the suggestions, and a few yeses (section 16).

## 2. Where it started

The live app was sound for one person, one phone and a good signal. The rest was spread over branches that had never met:

- the recommender, finished as an engine, on its own branch and behind a switch;
- the motion research, approved, with nine faults to mend first;
- item saving, built and tested, waiting for a database change;
- photos taken on a walk, which live only in the browser that took them;
- a backup command in our own release guide that could never have worked.

## 3. Joining the branches

| Stream | Result |
|---|---|
| The recommender (`feat/recommend`) | Joined. Three small conflicts; its ranking kept, the foundation's hours and saving kept |
| Motion (`feat/motion`), phase 0 and most of phase 1 | Joined in five steps, as it landed. No conflict in the text; four in behavior, all mended |
| Item saving, usage data, limits on places | Were in the foundation, each behind its own switch or an unapplied database change |
| `compass`, `feat/lobbies` | Early versions of things that are live. Not joined, not touched |

One session still works on motion. What it finishes joins the same way: merge, whole test run, then into the candidate.

## 4. The recommender

**Your formula is unchanged**, and a test pins its weights. What's new is what goes in and what it's allowed to do:

| | |
|---|---|
| Ways to start | Nothing chosen, one place, two or more, or a walk of yours. Your places stay, in your order |
| What you like | Asked only after three walks are on screen. Skippable, changeable. Silence isn't a dislike |
| Today | Time, budget and walking are limits; company and mood only tilt. If nothing fits, it says which limit to loosen, and by how much |
| Hours | Judged at the minute you'd reach each stop. Unknown is said to be unknown |
| Three walks | They share at most one stop you didn't choose |
| Honesty | A reason for each walk, taken from what decided it. No score shown, no "best for you" |

**How good is the search?** On 800 made-up towns, and on Boston's own places up to 27,287 possible walks, it picked exactly what trying everything picks. For four-hour asks it looks at the 40 likeliest places: the first walk was still the best one from every start tested; the second and third are good, not proven best. [All measurements](2026-12-22-recommender-measurements.md).

**Implemented:** all of the above, switched off in production. **Still a trial:** whether anyone finds the walks good. **The weak spot is the facts:** how long to stay, what it costs and how lively it is were drafted by Claude for 117 of 130 places, and nobody has checked them against the places. The engine can't be better than they are.

## 5. Motion

| | Built | In the candidate |
|---|---|---|
| **Mending first:** nine faults, such as sheets that left the wrong way | Yes | Yes |
| **Answer:** every control answers a finger; a button that waits says so | Yes | Yes |
| **Carry:** sheets close the way they opened, tabs and filters move only what changed | Mostly | What's built. Shared pages, the Feed, the place card and both maps are being worked on |
| **Join:** the thread between a walk's stops | Designed. Not built | No |
| **Keep:** the finish, the replay | The short finish and the replay you start yourself were there already, and are calm | Yes. The one-time neighborhood moment needs you to see a prototype first |

The recommender's own screens use the same movements; there's no second motion system. With Less motion, travel becomes a fade. Motion adds no paid request: the calls of one whole outing were counted before and after, and are the same.

## 6. Saving, and the release that waits

**Built and tested:** each walk, heart, list and plan is its own record, numbered by the server. Old accounts are brought over the first time they open the app; a guest who makes an account is asked, and nothing is added twice; a deleted thing stays deleted on a phone that was away; one person's things never reach another's.

**The backup comes first.** One command now saves the whole database in one moment, restores it into a real Postgres 17 on this Mac and compares every row; a second one rehearses the release on that copy, including going back. Both work on made-up people. **Neither has run on the real data**, because only you can type the password. So today there's still no backup we know we can restore.

**Two sources of truth?** Never both writing: at the switch, the database stops taking the old kind of save. The old copies stay readable for 90 days, then go with a yes of their own. Steps, checks and the way back: [deploy-and-rollback.md](../architecture/deploy-and-rollback.md).

## 7. Photos and memories

A photo taken on a walk lives only in the browser that took it. Now it can be kept in the account: asked once, after the first walk with photos, and **nothing is sent before a yes**. The hidden place and time are never sent; the spot on the map is rounded away. Deleting the photo, the walk or the account deletes the file too.

| Walkers | Photos in a year | A month |
|---|---|---|
| 100 | about 7 GB | Inside the $25 plan |
| 1,000 | about 69 GB | Inside the $25 plan |
| 10,000 | about 690 GB | about $13 on top, $27 at the most |

Off until the sync release and the privacy text. No backup covers photo files, on any Supabase plan. [photos.md](../architecture/photos.md).

## 8. Whole journeys

One test follows one person through the brief's 23 steps, with every beta switch on and the real database rules: a guest's likes, a suggested walk, a change, an account, a second device, a friend's place, a lost location, a photo without signal, a reload, a skipped stop, the finish, Your Boston, the replay, sharing, taking it back, and a delete that stays deleted. A second one does it all badly: double taps, reloads, late answers, a sign-up that fails.

**What a person would have met, and no longer does:**

| | Found by |
|---|---|
| Came by a link, started walking, reloaded: the app had forgotten them | The 23 steps |
| Double tap on Start walk also said "I'm here" (**this one is live today**) | The interrupted journey |
| Near me brought up the choices, and only the edge of the first walk | The old tests with the new switches on |
| Ended a walk early: the message with Resume was hidden under the page | The joined suite |
| A full browser: made room, tapped Try again, still not kept | The old tests with the new switches on |
| A link to a walk that isn't there, account out of reach: "Opening…" for good | The old tests with the new switches on |
| A walk planned with friends lost what we know about each stop | The 23 steps |

## 9. How it looks

@@VISUAL@@

## 10. Privacy and safety

- **Private by default, checked by a test at each step:** nothing leaves the browser for a guest; no photo before a yes; a share has no time of day and nobody's position; a blocked person finds nothing.
- **Production, looked at without changing anything:** 29 tables have exactly the shape our files make. Leaked-password protection is off. There's one moderator, so nobody can judge a report about them.
- **Two files from before 20 December** still have the name the phone gave them, and most likely the place and time inside.
- **Anyone can add junk places** and raise a walk's "Walked by". The limits are written and tested, not applied.
- **Google's hours, prices and positions are stored in our file.** As we read their terms, that isn't allowed. Someone qualified should confirm before many people use it.
- **The legal texts are drafts**, and there's no address to write to.

## 11. What it costs to run

| | |
|---|---|
| One whole outing, everything on | 16 photos, 6 directions, no nearby search, one map: about **15 cents** once Google's free allowance is gone |
| Ten testers, a few outings each | Inside the free allowance, except perhaps photos on the list (1,000 free a month) |
| Database and files | $0 today, **$25 a month** for a plan with backups |
| The account's server | 128 requests in the outing, a third of them the walk planned with a friend. Standing still: none |

Counted with the mock, priced from Google's list. **Not compared with an invoice, and no live Google call was made for this work.** [google-cost.md](../architecture/google-cost.md).

## 12. Speed

@@SPEED@@

## 13. Tests

@@TESTS@@

**Not tested by anything:** a real phone, a real walk, two real devices, a signed-in account on the real service, live Google, Supabase's own file storage.

## 14. The independent review

@@REVIEW@@

## 15. What's still wrong

@@DEFECTS@@

## 16. What only you can decide

Sixteen, each with why, what it touches, what it costs, how we'd know and the way back: **[what only you can decide](../memos/2026-12-22-founder-decisions.md)**. The first four:

1. **A backup** (free, one command, your password).
2. **Your walk with the live app** (free, 90 minutes). Nothing else tells us as much.
3. **Publishing the candidate, with its new switches off.** Pushing also makes the code and these notes public.
4. **The sync release**, in one sitting, after 1.

## 17. What has to happen in which order

```
backup that restores ──► sync release ──► walk photos (also: privacy text)
        │
        └──► limits on places

candidate live, switches off ──► the facts read ──► recommender on
        │
        └──► your walk, again

paid plan + second moderator + contact address + agreed words + Google's budget ──► first outside tester
```

One switch at a time, never two on one day: if something goes wrong, we know what it was. Usage data comes after the first week, with its own yes.

## 18. On a real phone

[Steps 1 to 25](../operations/beta.md): 1 to 16 for what's live, 17 to 25 for what the candidate adds, each group after its switch is on. Things we expect a phone to show that a desktop browser can't: movement at 60 frames a second, the dot between tall buildings, the battery over an hour, the screen in the sun, and whether iPhone keeps the page alive in a pocket.

## 19. Ready for a closed beta?

**Not yet, and the code isn't what's holding it.** Still needed: the backup; your 16 steps with no *broke*; the paid plan, a second moderator and an address; words that testers agree to.

**For you and two or three people you know:** yes, once the candidate is live and the backup has restored.

**For the public:** no. That needs ten people who used it for weeks, and answers we don't have.

## 20. After the testers

In this order, and only as far as what they did asks for it:

1. Whatever lost, hid or changed something of theirs.
2. Where two people got stuck, unprompted.
3. The facts behind the suggestions they rejected.
4. The rest of motion, if nobody was irritated by the first part.
5. A walk in progress that stays in reach while you browse.

**Not next:** a learning model (there's nothing to learn from yet), an iPhone app, more social features. The question the beta answers is whether someone takes a second walk without being asked.
