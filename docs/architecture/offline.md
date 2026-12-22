# Without a signal

ontheway keeps working on a page that's already open. **It can't be opened from nothing without a signal:** there's no service worker, by choice for now, and we don't promise offline maps.

| Level | What | Notes |
|---|---|---|
| **Works offline**, page open | The walk you're on: stops, I'm here, skip, end, finish. Photos and finds on the way. The finish card, replay, Your Boston, Me. Hearts, days, lists, deletes from this browser. Saving a walk you made (kept here, said so) | Sent later if you're signed in |
| **Partly** | The map: streets already drawn stay, new ones don't load. Turn-by-turn: the legs already fetched stay; new directions need a signal, and the walk still names the next stop and points the way. Place photos already on screen | Never drawn as if fresh |
| **Needs a signal** | Search, place pages, directions, Near me's places, sign-in, Feed, sharing, conversations, logging a past walk with photos | Each says so and has Try again |
| **After a reload offline** | Nothing: the browser shows its own page. The walk in progress is safe and offers Resume at the next open | The most likely real case is a phone dropping the tab in a pocket |

## Rules

- **What you're doing never waits for the network.** A save to the account is cancelled after 8 s and tried three times, about 35 s in all; then it says it couldn't reach the account and offers Try again. The session is given 5 s. Directions show the next stop at once and fill in. A walk in progress is offered back without waiting for the walk list.
- The walk list itself has no limit of its own: on a signal that hangs, it says it's loading until the browser gives up.
- Something that failed can be tried again where it failed.
- A walk in progress is never replaced without asking, or without keeping what was walked.
- Words you typed (a comment, half a message, a change to a shared walk) stay in the browser until sent. After an hour they wait for you to press Send.
- An unreachable walk list says so and shows the two built-in walks. While it's still loading none are offered, because they'd vanish when the real ones arrive.

## Not built: opening the app offline

A service worker that keeps the app shell (about 700 KB) would let a dropped tab reopen without a signal. Worth doing if beta testers lose their walk screen outdoors. Not now, because a wrong one can serve an old version for days, and because it can't make Google's map work: their terms don't allow storing it. When built: shell only, no walk data in it, network first for the page.

Tests: `e2e/durability`, `off-route`, `save-delete`, `links`; `lib/unsent`.
