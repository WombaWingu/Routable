# Group Lobby Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Friends edit one walk together before they go: start it from a walk, invite friends or share a link, see every change live, then each taps Walk this.

**Architecture:** The database part exists (`supabase/migrations/20261206000000_lobbies.sql`, checked, not applied). This plan adds `lib/lobby.mjs` (pure helpers plus thin Supabase calls), a lobby mode in the existing editor driven from `app/page.jsx`, and an invite/join sheet in `app/lobby-sheets.jsx`. Every edit saves straight away through `edit_lobby` with a version check; changes from others arrive by Supabase realtime.

**Tech Stack:** Next.js 16 static export, React 19, `@supabase/supabase-js` 2 (RPC + realtime `postgres_changes`), `node --test`.

**Spec:** `docs/designs/group-lobby.md`

## Global Constraints

- Feature switch: `NEXT_PUBLIC_LOBBIES=on` in `lib/features.mjs`, and only when `feedOn`. Off by default.
- UI follows `DESIGN.md`: tokens only, 13px floor, press scale 0.97 over 160ms `var(--ease-out)`, reduced-motion variants, `Icon` component (no emoji), no question labels, no exclamation marks.
- Copy never says plan, excursion or outing (`lib/design-rules.test.mjs`). The feature's button is **Edit with friends**; the list section is **With friends**.
- Only named Google places go into a lobby: `{ name, placeId, point }`, point rounded to 5 decimals, at most 5 stops, no repeated placeId (the database refuses anything else).
- At most 8 people. Starting a lobby and inviting friends need an account; guests can join by link and edit.
- Any joined member can invite friends; only the owner turns the link on, resets it, turns it off, or removes people. (Decided 2026-12-06.)
- The migration is applied to the live project only after Task 3's checks pass, as the founder asked.

## Review Focus

1. **Two people edit at the same moment:** the second save is refused by the version check; the app shows the other person's stops with "Maya just changed this walk." and never overwrites them. Test in Task 1 (`saveLobby` on `applied: false`).
2. **Your own save echoing back over realtime:** an update you made arrives on the channel; it must not reset your draft or the undo history. Test in Task 1 (`isNewer`).
3. **A stop without a Google place** (your location, a dropped pin): adding it in a lobby says why and adds nothing; starting a lobby from a walk drops such stops and says how many. Test in Task 1 (`lobbyStops`).
4. **Opening a link that's expired, reset, or for a full lobby:** the sheet says so and offers nothing else; it never joins without a tap. Test in Task 1 (`lobbyError`).
5. **Database messages reaching the screen:** messages from the lobby functions are shown as written, so none may say "plan". Test in Task 1 (every message in the migration passes the copy rule).

---

### Task 1: Lobby helpers and calls

**Files:**
- Modify: `supabase/migrations/20261206000000_lobbies.sql` (messages say "walk", never "plan"), `supabase/verify-lobbies.sql` if it matches on message text, `lib/features.mjs`
- Create: `lib/lobby.mjs`, `lib/lobby.test.mjs`

**Interfaces:**
- Produces, in `lib/lobby.mjs`:
  - `lobbiesOn` lives in `lib/features.mjs`: `export const lobbiesOn = feedOn && process.env.NEXT_PUBLIC_LOBBIES === "on";`
  - `lobbyStops(places) -> { stops: Stop[], dropped: number }` — editor places (`{ placeId, name, latitude, longitude }`) → `{ name (≤80), placeId, point: [lat, lng] rounded 1e5 }`, first 5, skipping places without `placeId` and repeats.
  - `placesFromLobby(lobby) -> Place[]` — the editor's place shape (`osm_id: "google:<placeId>"`, `latitude`, `longitude`, `address: ""`, `tags: { description: "" }`).
  - `memberLine(people, me) -> string` — joined people only: "Just you", "You and Maya", "You, Maya and Sam", "You, Maya and 3 others". Name = `display_name || username || "Guest"`.
  - `editedLine(lobby, people, me, now) -> string | null` — "Edited by you just now", "Edited by Maya 5 min ago", "Edited by Maya at 3:10 pm" (older than an hour, Boston time); null before any edit (`version === 1`).
  - `isNewer(incoming, current) -> boolean` — `incoming.version > current.version`.
  - `lobbyLink(origin, token) -> string` (`/?lobby=<token>`), `lobbyTokenFromSearch(search) -> string | null` (64 hex chars only).
  - `lobbyError(error) -> string` — the database's own message for `42501`/`23514` codes; "You’re offline. Try again when you’re back." when offline; otherwise "Couldn’t reach Routable. Try again."
  - Calls (each throws on error): `createLobby(client, { title, stops })`, `loadMyLobbies(client, me) -> { joined: Lobby[], invited: Lobby[] }`, `loadPeople(client, id)`, `saveLobby(client, lobby, { title, stops }) -> { applied, lobby }`, `inviteFriend(client, id, friendId)`, `acceptInvite(client, id)`, `leaveLobby(client, id)`, `removePerson(client, id, userId)`, `setLobbyLink(client, id, enabled) -> { token, expiresAt } | null`, `loadLobbyLink(client, id) -> { token, expiresAt } | null`, `previewLobby(client, token) -> { lobbyId, title, ownerName, people } | null`, `joinByLink(client, token) -> id`, `subscribeLobby(client, id, { onLobby, onPeople, onGone }) -> unsubscribe`.

- [ ] **Step 1: Write the failing tests** in `lib/lobby.test.mjs`:
  - `lobbyStops`: a pin without placeId and a repeat are dropped (`dropped: 2`), 6 places → 5, point `[42.3644678, -71.0542321]` → `[42.36447, -71.05423]`.
  - `placesFromLobby(lobby)` round-trips through `lobbyStops` to the same stops.
  - `memberLine`: the four forms above; invited people aren't counted.
  - `editedLine`: version 1 → null; you, 30 s ago → "Edited by you just now"; Maya 5 min ago; Maya 2 h ago → "Edited by Maya at 3:10 pm".
  - `isNewer`: same version → false.
  - `lobbyTokenFromSearch("?lobby=" + "a".repeat(64))` → the token; a short or non-hex token → null.
  - `saveLobby` with a fake client whose `rpc` returns `{ applied: false, lobby: {...version: 4} }` → `{ applied: false, lobby }` with `lobby.version === 4`; it sends `expected_version` = the lobby's version.
  - `lobbyError({ code: "23514", message: "This walk is full (8 people)." })` → that message; `{ message: "Failed to fetch" }` → the reach-Routable line.
  - Copy rule: every `lobby_denied('…')` / `lobby_refused('…')` string in the migration fails `/\b(plans?|excursions?|outings?)\b/i`.
- [ ] **Step 2: Run** `node --test lib/lobby.test.mjs` — Expected: FAIL, module not found (and the copy test fails on today's messages).
- [ ] **Step 3: Implement** `lib/lobby.mjs`; reword the migration's messages ("Join to change this walk.", "This walk is full (8 people).", "Only the person who started this walk can …"), its comments may keep "plan". Re-run `supabase/verify-lobbies.sql` against the live project with the migration pasted in front and a final raise (rolled back): Expected: only the pass message.
- [ ] **Step 4: Run** `npm test` — Expected: all pass.
- [ ] **Step 5: Commit** — `feat: lobby helpers and calls`

### Task 2: Edit with friends (lobby mode)

**Files:**
- Create: `app/lobby-bar.jsx`
- Modify: `app/page.jsx`, `app/plan-editor.jsx`, `app/plan-detail.jsx`, `app/route-list.jsx`, `app/styles.css`

**Interfaces:**
- Consumes: Task 1.
- Produces: page state `lobby` (the row, or null) and `people`; `openLobby(row)`, `startLobby(walk)`; `PlanEditor` props `lobbySlot` (rendered under the title) and `lobbyMode` (bar shows **Close** and **Walk this** instead of Cancel and Save; Walk this calls the existing `createWalk()` and leaves the lobby as it is).
- `<LobbyBar lobby people me onInvite onLeave onRemove notice/>`: member names (`memberLine`), `editedLine`, Invite, Leave (owner: "End for everyone"), and a `notice` line.

- [ ] **Step 1: Start.** When `lobbiesOn` and signed in with an account, PlanDetail shows **Edit with friends**. It calls `createLobby` with `lobbyStops(walk.stops…)`, opens the editor in lobby mode, and opens the invite sheet (Task 3). Dropped stops: "1 stop isn’t a Google place, so it’s left out."
- [ ] **Step 2: Save on every change.** In lobby mode, each change to `draftPlaces` (and the title, 600 ms after typing stops) calls `saveLobby`. On `applied: false` the draft becomes the returned stops, undo history clears, and `notice` = "<name> just changed this walk." Adding a place without `placeId` sets the editor error "Only named places can go in a shared walk." and adds nothing.
- [ ] **Step 3: Live.** `subscribeLobby` while the lobby is open; `onLobby` applies a row only when `isNewer`; `onPeople` reloads `loadPeople`; `onGone` (deleted, or you were removed) closes the editor with "This walk was ended or you were removed."
- [ ] **Step 4: With friends.** RouteList shows a **With friends** block above the walks when there are any: joined lobbies (tap opens) and invites ("Maya invited you to *Saturday in the North End*", **Join** / **No thanks**).
- [ ] **Step 5: Verify** `npm test`; in the preview with `NEXT_PUBLIC_LOBBIES=on`, signed out: no Edit with friends and no With friends block; nothing else changed. Screenshot.
- [ ] **Step 6: Commit** — `feat: edit a walk with friends`

### Task 3: Invites and links

**Files:**
- Create: `app/lobby-sheets.jsx`
- Modify: `app/page.jsx`, `app/styles.css`

**Interfaces:**
- Consumes: Tasks 1–2, `useSocial(...).friendships`, `otherSide`, `shareWalk` from `lib/share-link.mjs`, `excursionSession` from `lib/log-excursion.mjs` (a guest's anonymous session).
- Produces: `<InviteSheet lobby people friends isOwner client onClose/>`, `<JoinSheet token client onJoined onClose/>`.

- [ ] **Step 1: InviteSheet.** Accepted friends not already in it, each with **Invite** (then "Invited"). Owner only, below: **Share a link** → `setLobbyLink(true)` then `shareWalk({ title, url: lobbyLink(...), text: "Help me pick the stops for <title> on Routable" })`, with the line "Anyone with this link can join and change the walk." Once on: "Link on · until Sat" with **New link** and **Turn off**. Owner also gets **Remove** beside each member in LobbyBar.
- [ ] **Step 2: JoinSheet.** On load, `?lobby=<token>` is taken off the URL and the sheet opens: title, "<owner> and N others are working on this", **Join**. Guests: Join first gets an anonymous session, then `joinByLink`. A null preview: "This link has expired or was turned off. Ask for a new one." and only **Close**.
- [ ] **Step 3: Apply the migration** to the live project (`apply_migration`), then `NEXT_PUBLIC_LOBBIES=on` in the preview: as a guest, open an expired link → the refused sheet; the founder's two-phone check (design step 5) stays theirs.
- [ ] **Step 4: Verify** `npm test`; screenshots of both sheets.
- [ ] **Step 5: Commit** — `feat: invite friends and share a link`
