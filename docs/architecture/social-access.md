# Who can see and change what

The app has no server of its own, so **the database decides**. What the page hides is only politeness: every rule below holds for someone calling Supabase by hand.

This table is printed by a test that tries each thing as each kind of person, against the real migrations:

```bash
MATRIX=1 node --test supabase/tests/access-matrix.test.mjs
```

| | owner | friend | stranger | blocked | moderator | held back | guest |
|---|---|---|---|---|---|---|---|
| Read someone's finished walks | yes | – | – | – | – | – | – |
| See or comment on a walk for friends | yes | yes | – | – | – | – | – |
| See a walk for everyone | yes | yes | yes | – | yes | yes | – |
| Comment on it | yes | yes | yes | – | yes | – | – |
| Change who sees it, take it down | yes | – | – | – | – | – | – |
| Read and decide reports | – | – | – | – | yes | – | – |
| Make yourself a moderator | – | – | – | – | – | – | – |

(Signed out: none of these. The walk planned together has its own table in the test: owner, may edit, may only suggest, invited, removed.)

## How it's built

- **Row rules (RLS) on every table a browser can reach.** Your own rows, or what `can_see_share`, `can_see_person` and `comment_shows` allow. Those three hold every rule about friends, blocks and held-back people, so a new screen reads through them and doesn't write its own.
- **Functions where a rule needs more than a row** (`security definer`). Each fixes its search path and checks who's asking first. Two work signed out, on purpose: is a username free, and open one walk by its link.
- **Moderators** are rows in a private table. Only the database's owner can add one. No function does. A moderator sees the reported thing and what was reported, not someone's private walks or conversations.
- **Limits** (`private.limit_writes`), per person: 40 shares a day, 40 friend requests, 100 comments (6 a minute), 300 reactions. New places: 200 a day, in the change that waits.
- **Files** are private. A photo opens only for someone who may see the walk it's on.
- **Switches:** Community is a row in `private.app_switches` (open, by the founder's choice).

## What a share holds

Title, words you wrote, named stops, rough minutes, the day, and a photo if you add one. **Never:** the time of day, who you were with, your location, or that you're out now. A photo loses its hidden place and time before it's sent.

## Keep it this way

1. New table: turn on row rules in the same migration, and add it to the matrix test.
2. New function: revoke it from `public` and `anon`, then grant to who needs it.
3. Never check permission only in the page.
4. After applying: `supabase/tests/rls-check.sql` (undoes itself) and Supabase's security advisor.

Known and accepted: 26 functions a signed-in person can call show as advisor warnings; each checks the caller. Leaked-password protection needs the paid plan.
