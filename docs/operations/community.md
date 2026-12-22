# Looking after Community

For the founder, or whoever you ask to do it. Written 21 December 2026.

**Status: built and tested here, not live yet.** The Reports page needs the app from `feat/hardening` and three database files, in exactly this order: the app, then `20261222020000_social_safety.sql`, `20261222030000_moderation_workflow.sql` and `20261222040000_feed_cost.sql`. Until then, use [the old way](#before-the-new-version-is-live).

SQL below goes in Supabase › SQL Editor. Each block is complete as it stands; change only what's in `<angle brackets>`.

## Set it up once

Make yourself a moderator. This can only be done here, never from the app:

```sql
insert into private.moderators (user_id) select id from public.profiles where username = '<your username>';
```

Reload the app. Settings now has **Looking after Community › Reports**. To take someone off: `delete from private.moderators where user_id = (select id from public.profiles where username = '<username>');`

## Every day Community is open

Nobody is notified when a report comes in, you included. Open Settings and look at **Reports**: it says how many are waiting. Two minutes a day is enough at today's size.

For each one you see what was reported, as it was when it was reported, every version if it was changed and reported again, plus what it says now; why, and by how many people; where it was said; and how many other things of theirs are hidden. You never see who reported it. From a conversation you see the reported message and nothing else.

If someone else decided while your page was open, your press is refused and the page shows how things stand now.

**Reports about you, or anyone else who looks after Community,** don't show to that person. Someone else has to decide them, so have two people on the list if you can. Once a week, and whenever you're the only one, look here:

```sql
select * from private.moderation_queue where reported_user in (select user_id from private.moderators);
```

| You want to | Press | What happens |
|---|---|---|
| Dismiss a report | Keep the walk / comment / message | It stays, or comes back if reports had hidden it. More reports on the same words can't hide it again; if it changes, they can |
| Take something down | Hide the walk / comment / message | Everyone else stops seeing it at once. Its author still sees it; a walk says it was reported. The same walk can't be shared again, but they could make a new one that says the same: if they do, hold them back |
| Stop a person | Hold them back | Their walks, comments, messages and picture stop showing to others, and nobody finds them by username. They can't share, comment, send messages, add or accept friends, or plan with others: no invitations, no joining by link, no changes to a walk planned together. Links they'd posted stop working. They can still walk on their own, and nothing else is deleted. **What stays:** their friends, and people already planning with them, still see their name; a request or invitation already sent stays; a friend can still invite them, and then they can read that walk and its conversation but not write; an "I'd walk this" from them still counts, with no name |
| Undo any of it | Decided › Put it back, or Let them post again | As it was. Someone you let back makes a new link if they want one |

Write a short note each time. It's kept with the decision, and it's how you stay consistent.

**What to hide:** someone's private details (address, phone, workplace, routine), threats, harassment, sexual content, hate, a photo of someone who didn't agree to it, spam. **What to keep:** a walk someone just didn't enjoy, or a disagreement. If someone may be in danger, take a copy first and call the police (911).

## What reports do by themselves

- Three people reporting the same thing hide it until you decide. A person's page is never hidden this way.
- These reach your list but don't count toward the three: accounts made in the last day, guests, and people whose reports you mostly dismiss (three or more dismissed, more than were right).
- The same person reporting the same words again adds nothing. Each account can send 20 reports a day.
- **Still possible:** three accounts older than a day, acting together, can hide someone's walk until you look. That's why the daily look matters. The other way round, one report never hides anything by itself, however serious.

## Someone writes to you about their privacy

1. Find what they mean. If you can see it in the app, report it from your own account and hide it. That leaves a record. If you can't, because it was shared with friends only, ask them to press **Report** on it.
2. If it's in a conversation you're not in, ask them to press **Report** under the message. Don't read conversations in the database: people are told they're private.
3. If a photo has to go for good, not just out of sight, ask the person who shared it to delete it. If they won't, find the file's name with the SQL below, then delete it in Supabase › Storage › `share-photos`.
4. Write down what you did and when, and reply to them. There's no support address in the app yet: set `NEXT_PUBLIC_SUPPORT_EMAIL`.
5. If other people's private data was exposed by a fault rather than by a person, close Community (below) and get the fault fixed first. You may also have a legal duty to tell people: ask your lawyer.

```sql
select about, snapshot ->> 'title' as walk, snapshot ->> 'photo' as file from public.reports where snapshot ->> 'photo' is not null order by created_at desc;
```

## Turn things off

| What | How | How fast | What people notice |
|---|---|---|---|
| **Community** | the SQL below | At once | Public walks show to the owner's friends only. The Community tab goes when the app is next opened or returned to. Nothing is deleted |
| One person or thing | Reports, as above | At once | |
| Shared photos | `NEXT_PUBLIC_SHARE_PHOTOS=off` ([where](#where-the-last-four-go)), then deploy | Minutes | Walks show their drawn route |
| Planning together | `NEXT_PUBLIC_LOBBIES=off`, then deploy | Minutes | "Edit with friends" and conversations go |
| Comments, people's pages, conversations | `NEXT_PUBLIC_SOCIAL=off`, then deploy | Minutes | Also removes **Delete my account** and Reports from Settings, so prefer the others |
| The whole Feed | `NEXT_PUBLIC_FEED=off`, then deploy | Minutes | Walks work as before |

### Where the last four go

- **You deploy by pushing to `main`** (the usual way): change the line in `.env.production`, commit and push. If the same switch is set in Cloudflare's build settings, that one wins, so change it there too.
- **You build and deploy from your Mac:** `.env.local` wins over `.env.production`, and yours already sets photos and planning together. Change it in `.env.local`, or nothing happens.

Then open the site and check that it's gone.

Only the first two are enforced by the database. The others hide the feature in the app; someone with the technical skill could still reach their own data through the API, under the same access rules.

```sql
update private.app_switches set is_on = false where name = 'community';  -- close
update private.app_switches set is_on = true  where name = 'community';  -- open again, everything as it was
```

## When you make a mistake

- **Hid the wrong thing, or held back the wrong person:** Reports › Decided › put it back. Nothing was deleted.
- **Kept something you should have hidden:** Decided › Hide.
- **See everything ever decided:** `select at, action, kind, note, content from private.moderation_log order by id desc;`
- **Put everything back at once:** `select private.settle(kind, id, false, 'put everything back', null, '-infinity') from private.hidden_content;` Reports nobody has decided stay on the list, and more of them can hide something again. (`private.moderate` would close them all as dismissed.)
- **Can't be undone:** a photo file deleted in Storage, or an account deleted by its owner. Deleting an account also deletes the reports and decisions about it.

## Before the new version is live

```sql
select * from private.moderation_queue;                                          -- what's waiting
select private.moderate('share', '<id>', true, 'why');                           -- hide: share, comment, message or person
select private.moderate('share', '<id>', false);                                 -- keep, or put back
```

This doesn't keep a record of who decided what, or bring dismissed cases back up.

## Community stays open

**Decided by the founder, 21 December 2026: "Keep it open".** The recommendation had been to close it until the new version was live, someone looked at reports every day, the app had a contact address, and the Community Guidelines were published. None of the four was true yet that day, so they're what to do next, in that order.

What keeping it open asks of you:

- **Until the new version is live:** run `select * from private.moderation_queue;` once a day. It's the only way to know that a report came in.
- **After that:** do the setup at the top of this page, then open Reports once a day.
- **Any stretch you can't look:** close it with the SQL under [Turn things off](#turn-things-off), and open it again when you're back. Nothing is lost either way.

On the day this was decided there were 8 accounts, 5 shared walks, none of them public, and no reports.
