# Legal drafts and data audit

**Drafts for the owner's legal review. None of this is published, and none of it is legal advice.** Written on 20 December 2026 from the code on `feat/experience`. Anything in [square brackets] is a fact only the owner can supply; nothing has been invented to fill a gap.

- [Terms of Service](terms.md)
- [Privacy Policy](privacy.md)
- [Community Guidelines](guidelines.md)

They describe the app **with the social features on**, which the live site has had since 21 December 2026: comments, walk conversations, people's pages and account deletion. Community, where walks are shared with everyone, opened the same day (Op 82).

## Before publishing

1. A lawyer reads all three. The questions at the end of this page need answers first.
2. Fill in every bracket, and set `NEXT_PUBLIC_SUPPORT_EMAIL` to the address the texts name.
3. Make the pages `/terms`, `/privacy` and `/guidelines` from the approved text, then set `NEXT_PUBLIC_LEGAL=on`: Settings shows the three rows only then. The pages don't exist yet.
4. Decide whether sign-up should link to the Terms and Privacy Policy. It doesn't today.

## What the app keeps, and where

| Data | Where | Who can read it | How it goes |
|---|---|---|---|
| Finished walks (stops, planned route, day and time finished, ratings), hearts, lists, plans, forgotten tastes, walks marked "Not for me"; what you deleted or took back, and when; when you last gave each heart, day, kept walk, forgotten taste and "Not for me" | This browser; for an account also `profile_state` | You | Delete my walk history; delete account |
| Walk starts and finishes: walk id, Boston day, where it was opened from. `created_at` keeps the exact time | `walk_events` | You; the operator | Both |
| Saved and logged walks: title, notes, stops, day, group size, price band | `activities`, `activity_stops` (a guest's too, under an anonymous session) | You; the operator | Both |
| Photos on a logged walk | `activity-photos` bucket, private. Redrawn first, so no location, time or camera data | You; the operator | Both |
| Photos taken on the way, with the place and time they were taken | This browser only | You | Delete my walk history; clearing site data |
| The same photos, for whoever chose to keep them (not live): the photo, its time and the stops around it, never the exact place | `activity-photos`, `profile_items` | You; the operator | The photo, its walk, Settings › Walk photos; both |
| Name, username, profile picture | `profiles`, `profile-avatars` | Accounts, as search and shares allow | Delete account |
| Email and password | Supabase Auth (the password is stored only as a hash) | The operator can see the email | Delete account |
| Friendships and blocks | `friendships`, `blocks` | The two people; only you see your blocks | Delete account; remove or unblock |
| A shared walk: title, words, named stops, rough minutes, day, one photo | `walk_shares`, `share-photos` | Whoever you chose: friends, link holders or every account | Stop sharing; both |
| Comments and "I'd walk this" | `share_comments`, `share_reactions` | Whoever can see that walk | You or the walk's owner; delete account |
| Walks planned with friends, and their conversation | `lobbies`, `lobby_members`, `lobby_messages`, `lobby_links` | People on that walk; the operator | Remove a message; end the walk; delete account |
| Reports, with a copy of the words reported | `reports` | The operator; moderators see everything but who reported it | With either person's account |
| What was decided about a report, by whom, with a note and that copy | `private.moderation_log`, `private.moderators` | The operator; moderators | With the account it's about |
| Who was taken off a walk being planned | `private.lobby_removed` | Nobody through the app | With the walk, or their account |
| Counts used for limits | `private.action_counts` | Nobody through the app | After two days, on your next counted action |
| Recent searches, who you walk with, theme, motion, buzz, walk in progress, last message read | This browser | You | Clearing site data |

**Not kept:** a GPS trace, live location, contacts, or any advertising identifier. There are no ads, no analytics service and no tracking cookies in the code.

## Who else receives something

| Service | What it receives | When |
|---|---|---|
| Google Maps Platform | IP address and browser details; the map area in view; searches; the places you open; your position when you ask for directions from where you are or for places near you | While the map, search, place pages or directions are used |
| Supabase | Everything in the tables above marked with a table or bucket | Accounts, saving, sharing |
| Cloudflare | IP address and browser details, as the site's host | Every visit |
| OpenStreetMap and CARTO | IP address and the map tiles in view | Only when Google's map can't load |

The T data ships with the app, so nothing goes to the MBTA. Links to Google Maps, Apple Maps and ticket sellers send you to those services.

## Found in this audit

- **Fixed here:** "Delete my walk history" left logged walks, their photo files and anything shared on the server, though its own confirmation said the photos were removed (R1.9). It now deletes them, files first, and says so if it can't finish.
- **Open:** "Download my walks" has the history, notes and ratings, lists, plans and the walk log, but not photos, shares, comments or messages, and says so. An access request would need them by hand.
- **Open:** a shared photo's file still carries its upload time in the storage service's response headers, so someone who can open the photo could learn when it was shared. The app itself shows only the day. Closing it needs the photo to be served through our own address.
- **Open:** a guest's logged walks sit under an anonymous session. If the guest clears the browser, nobody can reach or delete those rows from the app. A cleanup of old anonymous users would need the owner's decision.
- **Open:** a report is deleted with the account of the person it is about, so someone can delete their account to clear a report. Keeping reports longer needs a stated reason and a time limit.
- **Open, from earlier (R12):** the route catalogue stores Google route lines, coordinates and price levels for longer than Google's terms appear to allow. That needs its own review before a public launch.
- **Who reads reports:** the founder, since 21 December 2026 ([how it works](../operations/community.md)). There's no second moderator yet, for reports about the founder. Three separate reporters hide something automatically; nothing else happens until a person looks.

## Checked against the app again, 21 December 2026

Corrected in the drafts, which described something the app doesn't do:

- **Blocking.** They said two people on the same walk stop seeing each other's messages. In fact one of them leaves: the blocked person if you started the walk, you otherwise.
- **Who can report.** Guests can report a message, and nothing else.
- **Reported messages.** The policy didn't say that a moderator reads the reported message, or that decisions are kept.

True today, and worth your attention before publishing:

- [ ] **Usage data is built but off** (`NEXT_PUBLIC_ANALYTICS`). The Privacy Policy describes the app without it. Turning it on needs a new section first.
- [ ] **"We will tell you why when we can"** (Terms, If something goes wrong). The app tells the owner of a hidden walk that it was reported. It says nothing about a hidden comment or message, and gives no reason. Keep the promise by email, or drop it.
- [ ] **"Something that several people report is hidden".** Three, not counting accounts made that day, guests, or people whose reports are mostly dismissed. Decide whether to say so.
- [ ] **Deletion clears the record.** A person's reports and the decisions about them go with their account, so they can start again under a new one. Keeping them longer needs a stated reason and a time limit: your lawyer's call.
- [ ] **No age question** at sign-up, and no link to any of the three texts there.
- [ ] **No contact address** in the app, though all three texts rely on one.

## Questions for the owner and the lawyer

1. Who operates ontheway: a person or a company, with what name, address and contact?
2. The minimum age. The code asks for none.
3. Which law and courts apply, and where the service is offered. That decides which privacy laws apply.
4. Which region the Supabase project runs in, and whether data-processing terms are signed with Supabase, Cloudflare and Google.
5. How long backups and provider logs are kept.
6. Who reads reports, how quickly, and how someone appeals. The [operations page](../operations/community.md) assumes one person, once a day.
7. Whether a copyright (DMCA) agent is registered. Sharing photos publicly makes this matter.
8. The licence people give for walks shared with everyone. The draft asks for the narrowest that works.
