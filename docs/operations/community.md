# Looking after Community

For the founder, or whoever you ask to do it. Written 21 December 2026.

**Status: built and tested here, not live yet.** The Reports page needs the app from `feat/hardening` and two database files, in this order: the app, then `20261222020000_social_safety.sql`, then `20261222030000_moderation_workflow.sql`. Until then, use [the old way](#before-the-new-version-is-live).

SQL below goes in Supabase › SQL Editor. Each block is complete as it stands; change only what's in `<angle brackets>`.

## Set it up once

Make yourself a moderator. This can only be done here, never from the app:

```sql
insert into private.moderators (user_id) select id from public.profiles where username = '<your username>';
```

Reload the app. Settings now has **Looking after Community › Reports**. To take someone off: `delete from private.moderators where user_id = (select id from public.profiles where username = '<username>');`

## Every day Community is open

Nobody is notified when a report comes in, you included. Open Settings and look at **Reports**: it says how many are waiting. Two minutes a day is enough at today's size.

For each one you see what was reported, as it was when it was reported, plus what it says now if it changed; why, and by how many people; where it was said; and how many other things of theirs you've hidden before. You never see who reported it. From a conversation you see the reported message and nothing else.

| You want to | Press | What happens |
|---|---|---|
| Dismiss a report | Keep the walk / comment / message | It stays, or comes back if reports had hidden it. More reports on the same words can't hide it again; if it changes, they can |
| Take something down | Hide the walk / comment / message | Everyone else stops seeing it at once. Its author still sees it; a walk says it was reported. The same walk can't be shared again |
| Stop a person | Hold them back | Nothing of theirs shows to others, and they can't share, comment, send messages, ask to be friends or invite anyone. A request or invitation they had already sent stays. They can still use walks, and nothing is deleted |
| Undo any of it | Decided › Put it back, or Let them post again | As it was |

Write a short note each time. It's kept with the decision, and it's how you stay consistent.

**What to hide:** someone's private details (address, phone, workplace, routine), threats, harassment, sexual content, hate, a photo of someone who didn't agree to it, spam. **What to keep:** a walk someone just didn't enjoy, or a disagreement. If someone may be in danger, take a copy first and call the police (911).

## What reports do by themselves

- Three people reporting the same thing hide it until you decide. A person's page is never hidden this way.
- These reach your list but don't count toward the three: accounts made in the last day, guests, and people whose reports you mostly dismiss (three or more dismissed, more than were right).
- The same person reporting the same words again adds nothing. Each account can send 20 reports a day.
- **Still possible:** three accounts older than a day, acting together, can hide someone's walk until you look. That's why the daily look matters. The other way round, one report never hides anything by itself, however serious.

## Someone writes to you about their privacy

1. Find what they mean. If it's a walk, comment or photo in the app, report it from your own account and hide it. That leaves a record.
2. If it's in a conversation you're not in, ask them to press **Report** under the message. Don't read conversations in the database: people are told they're private.
3. If a photo has to go for good, not just out of sight, ask the person who shared it to delete it. If they won't, delete the file in Supabase › Storage › `share-photos` (the reported copy names it).
4. Write down what you did and when, and reply to them. There's no support address in the app yet: set `NEXT_PUBLIC_SUPPORT_EMAIL`.
5. If other people's private data was exposed by a fault rather than by a person, close Community (below) and get the fault fixed first. You may also have a legal duty to tell people: ask your lawyer.

## Turn things off

| What | How | How fast | What people notice |
|---|---|---|---|
| **Community** | the SQL below | At once | Public walks show to the owner's friends only. The Community tab goes when the app is next opened or returned to. Nothing is deleted |
| One person or thing | Reports, as above | At once | |
| Shared photos | `NEXT_PUBLIC_SHARE_PHOTOS=off` in `.env.production`, then deploy | Minutes | Walks show their drawn route |
| Planning together | `NEXT_PUBLIC_LOBBIES=off`, deploy | Minutes | "Edit with friends" and conversations go |
| Comments, people's pages, conversations | `NEXT_PUBLIC_SOCIAL=off`, deploy | Minutes | Also removes **Delete my account** and Reports from Settings, so prefer the others |
| The whole Feed | `NEXT_PUBLIC_FEED=off`, deploy | Minutes | Walks work as before |

Only the first two are enforced by the database. The others hide the feature in the app; someone with the technical skill could still reach their own data through the API, under the same access rules.

```sql
update private.app_switches set is_on = false where name = 'community';  -- close
update private.app_switches set is_on = true  where name = 'community';  -- open again, everything as it was
```

## When you make a mistake

- **Hid the wrong thing, or held back the wrong person:** Reports › Decided › put it back. Nothing was deleted.
- **Kept something you should have hidden:** Decided › Hide.
- **See everything ever decided:** `select at, action, kind, note, content from private.moderation_log order by id desc;`
- **Put everything back:** `select private.moderate(kind, id, false, 'reset') from private.hidden_content;`
- **Can't be undone:** a photo file deleted in Storage, or an account deleted by its owner. Deleting an account also deletes the reports and decisions about it.

## Before the new version is live

```sql
select * from private.moderation_queue;                                          -- what's waiting
select private.moderate('share', '<id>', true, 'why');                           -- hide: share, comment, message or person
select private.moderate('share', '<id>', false);                                 -- keep, or put back
```

This doesn't keep a record of who decided what, or bring dismissed cases back up.

## Should Community be open now

**Recommendation: close it until four things are true.** The new version is live; someone looks at Reports every day; the app has a contact address; and the Community Guidelines are approved and published, so people know the rules they're held to.

Closing costs nothing today: on 21 December there were 8 accounts, 5 shared walks, none of them public, and no reports. Friends, planning together and links keep working. It's your decision, and nothing was changed.

If you keep it open instead: do the setup above first, look every day, and close it for any stretch you can't.
