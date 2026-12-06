# Design: Plan together (group lobby)

Status: DRAFT, 2026-12-06
Asked for by: a friend who saw the app ("invite people to a lobby where you make or change a route together").

## What it is
One walk that several friends can edit before they go. Everyone in the lobby sees the same stops on the map, in the
same order, and any change shows up on everyone's phone within a second. When the group is happy, each person taps
**Walk this** and walks it the way they already can.

It's for planning, not for the walk itself. Live positions during the walk stay in the separate "Group walk" item in
`TODOS.md`.

## What already exists (reuse, don't rebuild)
- Friends, blocks, `private.are_friends()` and `private.blocked_between()`:
  `supabase/migrations/20261203000000_friends_and_walk_shares.sql`.
- The share-safe stop shape `{ name, placeId, point }` and the rule "only named Google places leave the phone":
  `shareProjection` in `lib/social.mjs`.
- The editor: `app/plan-editor.jsx` (title, reorder, remove with undo, add from the map, 5-stop cap) driven by
  `draftPlaces` / `draftTitle` in `app/page.jsx`.
- Turning a list of stops into a walk with a route: `createWalk()` in `app/page.jsx`.
- Feature switches: `lib/features.mjs`.

## Data (one new migration)
```
lobbies
  id uuid pk, owner uuid -> profiles (on delete cascade)
  title text (1–60 chars)
  plan_date date null            -- "we're going Saturday"; the date picker can use it later
  stops jsonb                    -- [{ name, placeId, point }], 0–5 items, same shape as walk_shares.stops
  version int not null default 1 -- goes up by one on every edit
  updated_by uuid, updated_at timestamptz, created_at timestamptz

lobby_members
  lobby_id uuid -> lobbies (on delete cascade), user_id uuid -> profiles (on delete cascade)
  status text check in ('invited', 'joined')
  invited_by uuid, created_at timestamptz
  primary key (lobby_id, user_id)

lobby_links                       -- no row = link invites off; only the owner can read it
  lobby_id uuid pk -> lobbies, token text unique (64 random hex chars), expires_at timestamptz
```
- At most 8 members per lobby (checked in an insert trigger).
- `private.in_lobby(lobby, user)`: true when the user has `joined`. Security definer, like the existing helpers.

### Who can do what (row level security)
| Action | Allowed when |
|---|---|
| Create a lobby | signed in; the owner gets a `joined` member row in the same call (an `create_lobby` RPC) |
| Read a lobby | you're `joined` or `invited` (invited people see the title and who invited them, so they can decide) |
| Edit title, date, stops | you're `joined`; only through `edit_lobby(id, expected_version, title, plan_date, stops)` |
| Invite a friend | you're `joined` and `are_friends(you, them)`; the row starts as `invited` |
| Turn the link on, reset it, turn it off | owner only, through `set_lobby_link(id, on)`. Resetting makes a new token, so old links stop working |
| Preview a link | anyone signed in (anonymous guests too), through `lobby_preview(token)`: title, owner's name, member count. No stops until you join |
| Join by link | `join_lobby_by_link(token)`: token matches and hasn't expired, lobby has room, and you haven't blocked (or been blocked by) anyone already in it. You go straight to `joined` |
| Accept an invite | it's your row and it's `invited` → `joined` (status only, like accepting a friend) |
| Leave / decline | delete your own row. The owner leaving deletes the lobby |
| Remove someone | owner only |
| See members' names | `lobby_people(id)`: names and status only, for anyone in the lobby (joined or invited). No profile access |
| Start a lobby, invite friends | accounts only; guests can join by link and edit, nothing more |

The token lives in `lobby_links`, which only the owner can read and which isn't in the realtime feed, so a member
can't pull the link out and pass it on without the owner sharing it first. Clients can only read the lobby tables;
every write goes through a security definer function (`create_lobby`, `edit_lobby`, `invite_to_lobby`,
`accept_lobby_invite`, `leave_lobby`, `remove_from_lobby`, `set_lobby_link`, `lobby_preview`, `join_lobby_by_link`).

### Link invites: the trust rule
A link is for a group chat where not everyone is your friend on Routable (or on Routable at all). Anyone holding it
can join and edit, so:
- It's off until the owner turns it on, and the owner sees "Anyone with this link can join and change the plan."
- It expires after 7 days, and the owner can reset it (old link dead) or turn it off at any time.
- The owner can remove anyone, and a removed person can't rejoin with the same link (reset happens automatically
  on removal).
- People who join by link see the other members' names, nothing else about them (no profile, no shares, no friend
  list). Joining a lobby does not make you friends.
- Guests without an account join as an anonymous user (the app already signs in anonymously to save walks). They
  show up as their display name, or "Guest 1", "Guest 2".
- Link format follows `lib/share-link.mjs`: `https://<site>/?lobby=<token>`. Opening it shows the preview and a Join
  button; nothing is joined without the tap.

Blocks: an invite fails if either side has blocked the other. If someone blocks a person they're already in a lobby
with, the blocker is removed from that lobby (a trigger, same pattern as `end_friendship_on_block`).

### Two people editing at once
Each edit sends the version it started from. `edit_lobby` updates only if the version still matches, and bumps it.
If it doesn't match, the call returns the current row and the app shows "Sam just changed the plan" with the fresh
stops; your change isn't silently lost and doesn't overwrite theirs. With 2–8 friends this is rare, so no merging.

### Live updates
Add `lobbies` and `lobby_members` to the `supabase_realtime` publication. The app subscribes to one lobby's row and its
member rows with `postgres_changes`; realtime respects the RLS above. This is the first realtime use in the app.

## App
New `lib/lobby.mjs` (pure parts tested with `node --test`, like `lib/social.mjs`):
- `lobbyStops(places)`: draft places → `{ name, placeId, point }`, dropping any stop without a `placeId`
  (reuse the rounding from `shareProjection`).
- `lobbyToPlaces(lobby)`: the reverse, for the editor.
- `memberLine(members, me)`: "You, Maya and Sam" / "You, Maya and 3 others".
- Supabase calls: `createLobby`, `loadMyLobbies`, `editLobby`, `invite`, `acceptInvite`, `leaveLobby`,
  `subscribeLobby(client, id, onChange)` (returns an unsubscribe function).

UI (read `DESIGN.md` first, and use the `impeccable` and `emil-design-eng` skills):
- **Start a lobby:** a "Plan together" action on any walk's detail sheet and in the editor. It creates the lobby from
  the current stops and opens the invite picker (accepted friends only, from `loadFriendships`).
- **The lobby view:** the existing `PlanEditor` with a lobby mode: member avatars and names above the stops, "Edited
  by Maya just now" under the title, an optional date, Invite and Leave buttons. Every edit saves straight away (no
  Save button); the map redraws as edits arrive.
- **Stops without a Google place** (your location, a dropped pin) can't be added in a lobby; the add button explains why.
- **Invites:** a card at the top of the Feed: "Maya invited you to plan *Saturday in the North End*" with Join / No thanks.
- **Invite by link (owner):** in the invite picker, below the friends list: "Share a link" turns it on and opens the
  share sheet (`shareWalk` in `lib/share-link.mjs`). Once on, the row shows "Link on · expires Sat" with Reset and
  Turn off.
- **Opening a link:** a sheet with the lobby title, "Maya and 2 others are planning this" and Join. Expired or reset
  links say so and offer nothing else.
- **Walk this:** turns the lobby stops into your own walk through `createWalk()`. The lobby stays, so the group can
  keep changing it.
- **Your lobbies:** listed in your walks under "Planning with friends".

Feature switch: `NEXT_PUBLIC_LOBBIES=on` in `lib/features.mjs`, and only when `feedOn`. Off by default until the RLS
checks pass against the live project.

## Build order
1. Migration + `supabase/verify-lobbies.sql` (signed in as two or three test users: an outsider can't read a lobby,
   a non-friend can't be invited, an invited person can't edit, a stale version is refused, blocking removes you,
   a member can't read the link, an expired or reset link is refused, a blocked person can't join by link,
   a removed person can't rejoin, a full lobby refuses a ninth person, an anonymous guest can join and edit).
2. `lib/lobby.mjs` with its tests.
3. Lobby mode in `PlanEditor` and the wiring in `app/page.jsx` (create, load, edit, live updates).
4. Invite picker, Feed invite cards, link sharing and the `?lobby=` join sheet.
5. Try it on two real phones on two accounts: add, reorder and remove at the same time; one goes offline and comes back.

Rough size: L. Steps 1–2 are about a day; the UI is the rest.

## Not in this version
- Chat, comments or voting on stops.
- Live locations during the walk (that's "Group walk" in `TODOS.md`).
- Joining a lobby by link doesn't send or suggest a friend request.
- Showing opening hours for the lobby's date (comes free once the date picker is built: pass `plan_date` to
  `walkAvailability`).

## Open questions
1. Decided 2026-12-06: both. Friends are invited directly; anyone else joins by a link the owner turns on.
2. Should non-owners be able to invite, or only the owner? The plan says any joined member.
