# How ontheway is built

Short, current notes for whoever works on it next. Written 22 December 2026 on `feat/foundation`. The code wins if they disagree; fix the note in the same commit.

| Note | Answers |
|---|---|
| [persistence.md](persistence.md) | What we keep about a person, where, who has the last word, and the rules that must never break |
| [sync.md](sync.md) | How two phones agree: today's whole-profile merge, and the per-item sync that replaces it |
| [auth-lifecycle.md](auth-lifecycle.md) | Guest, account, sign-in, sign-out, a session that ends by itself, and what each does to what's open |
| [offline.md](offline.md) | What works without a signal, and what doesn't |
| [photos.md](photos.md) | Every kind of picture: where it is, what's lost with a browser, keeping them in the account, deleting, and what storage costs |
| [journey-data.md](journey-data.md) | A walk from Start to replay: planned, walked, and what's an estimate |
| [temporal-data.md](temporal-data.md) | Opening hours and time: the contract for the walk page and the recommender |
| [recommendation-interfaces.md](recommendation-interfaces.md) | What a recommender gets and returns; what events and motion need later |
| [social-access.md](social-access.md) | Who can see and change what, and where that's enforced |
| [motion.md](motion.md) | How things move, what breaks when it's done differently, and how it's tested |
| [google-cost.md](google-cost.md) | What Google bills, what we count, and what we may keep |
| [deploy-and-rollback.md](deploy-and-rollback.md) | Going live, the database changes that wait, and undoing each |

**The shape of it.** One page (`app/page.jsx`, exported as static files by Next 16) on Cloudflare. No server code of ours: the browser talks to Supabase (Postgres, sign-in, files) and to Google Maps directly, so every rule about who may do what is in the database. Logic that can be wrong lives in `lib/*.mjs` without React, with a test beside it.

**Modes.**

| | Today, live | Prepared, switched off |
|---|---|---|
| Where your walks are kept | One profile, merged whole ("row mode") | One record per thing ("item mode"): `NEXT_PUBLIC_ITEM_SYNC=on` and migration `20261219190000_profile_items` |
| Photos taken on the way | Only in the browser that took them | In the account too, for whoever says yes: `NEXT_PUBLIC_KEEP_PHOTOS=on`, item mode, and migration `20261222130000_journey_photos` |
| Usage data | Only `walk_events`: a start and a finish, by day | `NEXT_PUBLIC_ANALYTICS=on` and migration `20261219190100_analytics_events` |
| Walks from here, and the first screen's three | `lib/suggest.mjs`, `lib/discover.mjs` | The founder's algorithm, on since Op 97: `NEXT_PUBLIC_RECOMMENDER=on` ([how](recommendation-interfaces.md)) |

Other files: `DESIGN.md` (how it looks and speaks), `PROGRESS.md` (where things stand), `DEVELOPMENT_LOG.md` (everything done, in order), `docs/operations/` (running it).
