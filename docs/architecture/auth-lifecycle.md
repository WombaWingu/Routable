# Guests, accounts and what happens in between

`app/auth-gate.jsx` decides who's here. `app/page.jsx` (the planner) is made fresh for each person (its React key is the account id, or "guest"), so nothing in memory can cross from one to another. What should survive is handed over on purpose.

| Moment | What happens to what's open | What happens to what's kept |
|---|---|---|
| First visit | Welcome | Nothing is created |
| A walk link | Straight to the walk, as a guest | – |
| Guest's first Start, Save or Log | – | A random guest id is made for the rows on the server |
| App opens for someone with an account | The guest view shows at once; the account's takes over when the session answers | The account's walks are merged in |
| **…and the answer comes late** | **Carried over:** the walk you're on (stop, photos, start time), the finish card, a page such as Me or Settings, an edit you're making and its undo, search and filters. **Closes on purpose:** directions go back to their walk (the route was still loading, or is stale), small sheets close, a group edit is saved to the group | – |
| Guest signs in to an account | Lands on the walks | Row mode: the guest's walks are merged into the account. Item mode: they're shown first and the person chooses, unless the account is empty: then they're added and it says so |
| Guest makes an account | – | Item mode keeps the guest's id, so nothing moves. Row mode makes a new one (see the photo gap in [persistence.md](persistence.md)) |
| Sign out | Welcome | A walk that's on, in this tab or another, is kept as far as it went. Then a check: walks and changes that aren't in the account yet are named, a comment that never arrived too, and photos that exist only here are said. Then this account's things leave the browser, and another account's stay. With item saving, a guest's walks left here go too, and are named first |
| **Someone else signs in, or goes on as a guest, where an account's walks are still kept** | Theirs only | The other account's copy is set aside under its id before anything shows. It joins its account when that person signs in here again |
| The session ends by itself, or is refused after they went on without it | A walk in progress carries on. When it's over, sign-in is asked for | Kept in the browser, marked as that account's |
| Signed out in another tab | This tab goes to Welcome too | That account's edit is dropped here |
| Delete account | Welcome | Everything, files first |

**Has anyone been here?** Without a session, `hasStoredProfile()` says a guest has walks here, so they skip Welcome, and `hasAccountCopy()` says an account's walks are still here, so an ended session asks them to sign in again. Both look in both modes' storage (`lib/profile-store.mjs`): item mode once looked only at row mode's, and sent returning guests to Welcome.

**Whose is it?** Each browser copy carries its owner. A planner takes a handed-over view only if the owner matches, and the guest's own keys have no owner, so an account's edit can't open for a guest, or for the next account.

## What we decided, and why

- **Show the guest view at once, correct it later.** Waiting for the session on a weak signal meant a blank screen for up to 5 seconds. The price is the hand-over above, which Op 86 added and Op 87 finished (search, filters, edits and their undo).
- **Search and filters stay; directions don't.** Losing typed words feels like a fault. A half-loaded route shown as finished would be wrong.
- **A session ending never ends a walk.** The walk needs no account.
- **Known cost:** a late answer builds the main map again, which Google bills as a second map load ($0.007). Rare, and cheaper than keeping two people's state in one planner.

## Old guests on the server

A guest who clears their browser leaves rows nobody can reach: 11 guest ids on 22 December. They hold no name or email. A clean-up query is written (sync design §11, step 12) and needs the founder's yes, after the claim is live.

Tests: `e2e/accounts`, `guest-return`, `qa-p0-integrity`, `sync.items`, `durability`.
