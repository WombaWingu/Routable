# Google: what's billed, what we count, what we may keep

Prices read from Google's list on 22 December 2026. **Everything below is an estimate from our own counting. Nobody has compared it with a Google invoice.**

| Call | Our name | Per 1,000 | Free each month | When we make it |
|---|---|---|---|---|
| Dynamic map | `maps` | $7 | 10,000 | The app opens; a late sign-in builds it again; Log a past walk, once opened |
| Place details with reviews | `details` | $25 | 1,000 | A place's card is opened. Going from place to place, only the one you stop at (300 ms), and none twice |
| Place details, id and photos only | `ids` | free | no limit | Before a photo |
| Photo | `photos` | $7 | 1,000 | List cards (12 at most per load), place pages |
| Nearby search | `nearby` | $32 | 5,000 | "Search this area", and "Build from here"; **8 at most per tap**: up to 4 new cells of the map's grid, two searches each (places to go, and parks with T stations; `lib/nearby-places.mjs`, `searchCell`). A cell asked once isn't asked again that session |
| Autocomplete | `autocomplete` | $2.83 | 10,000 | Typing in search |
| Directions | `routes` | $5 | 10,000 | A walk's legs, and New directions, once per tap. A leg that failed is asked for once more each time the signal comes back |

A details call is billed at the dearest field it asks for. Reviews make ours $25; without reviews and the summary it would be $20.

**What runs out first:** photos and details, with 1,000 free a month each. Twelve card photos per open means about 83 opens of the list a month before photos cost money.

## Per journey, counted with the mock (22 December)

Each also costs one map load, $0.007, which the mock doesn't draw. The live map's own tests draw it with a stand-in (`e2e/fake-google-map.js`), and nothing reaches Google. `e2e/budget.spec.mjs` fails if a journey goes over its ceiling.

| Journey | Paid calls | About | Ceiling |
|---|---|---|---|
| Open the app, scroll the whole list | 12 photos | $0.084 | $0.09 |
| Open a walk | 1 photo | $0.007 | $0.15 |
| Walk it, start to finish | 4 photos, 3 directions | $0.043 | $0.15 |
| "Build from here", or "Search this area", once | up to 8 nearby searches | up to $0.26 | not in `e2e/budget.spec.mjs` yet |
| Move or zoom the map; Feed; Me | none | $0 | $0 |

**One whole outing, everything switched on** (`e2e/whole-journey.items.spec.mjs`, 22 December): from the first look to the finish card, with a suggested walk, a change, a friend and an added stop, 16 photos and 6 directions, no nearby search, so about 15 cents with the map load. The motion work added none. The account's server got 128 requests, about a third for the walk planned with a friend; standing still for five seconds sends none, and the test holds it to that.

So one person who browses, opens a walk and walks it costs about 14 cents once the free allowance is gone. Six tenths of that is photos on the list. Place pages (details, $0.025 each) come on top.

`lib/api-budget.mjs` counts each call before it goes out. In development it also stops at a small number per tab. In production it only counts: **limits there are Google Cloud's quotas and budget alerts, which the founder sets.**

Switches, by redeploying: `NEXT_PUBLIC_GOOGLE_DISCOVERY=off` (no nearby search), `NEXT_PUBLIC_GOOGLE_PHOTOS=off` (route drawings in place of photos).

Corrected 24 December: this note said four nearby searches a tap. The code makes two per cell, so a tap that opens four new cells makes eight, about $0.26 at list price, more than the rest of a whole outing.

## Google's credit on our own surfaces (checked in the code, 24 December)

Google asks for its name beside its content wherever that content is shown without its map. Where it shows, and where it's missing:

| Surface | Google's content there | Credit |
|---|---|---|
| A place's card (`app/place-profile.jsx`) | Details, hours, reviews, photos | **There:** "Place info from Google", "Open in Google Maps", and each photo's author |
| Photos on walk cards and stops (`photo-credit.jsx`, `route-list.jsx`) | Google's photos | **There:** the photographer's name, as Google requires |
| The search list (`app/route-list.jsx`, from `lib/place-search.mjs`) | Autocomplete's suggestions, in a list of ours | **Missing:** no "Google" next to them |
| Adding a stop by name (`app/plan-editor.jsx`, `AddStop`) and Log a past walk (`app/log-page.jsx`) | The same suggestions | **Missing** |
| A walk made by "Build from here" | Google's places, their names and positions, as a walk | **Partial:** its line says "nearby places from Google", not Google's credit |
| Our walks' cards and pages | Names and hours that came from Google (`routes.json`) | **Missing** beside them; only in Settings › Credits |
| Our own map (`app/boston-map.jsx`), when Google's map fails in live mode | `placesForView` still asks Google and draws its places on a map that isn't Google's, credited to OpenStreetMap and CARTO | **Missing, and not allowed at all** by the rule in the last table below: the fallback map shouldn't ask for or show Google's places |

The fixes are in the screens, which aren't this note's: a small "Google" line under suggestion lists, and no Google places on the fallback map.

## Rules

- Nothing is asked while someone changes what they like: every new card, in the row and in the list, shows a drawing until they're done or scroll on.
- Nothing is asked on theme change, or on opening Feed or Me. Scrolling the list loads card photos, up to the 12. Off route never asks by itself: New directions is a tap.
- Moving or zooming the map never asks. "Search this area" does, once per spot.
- A new kind of call needs a price in `PRICE_USD`, a cap in `DEV_CAPS` and a line in the budget test. The usage-data tests check the prices match the database's.

## What we may keep: open question for the founder (R12)

Read from Google's terms and policies on 22 December. **This is an engineer's reading. Someone qualified should confirm it before a public launch.**

| Kept today | The rule, as we read it |
|---|---|
| Place ids | Fine, for as long as we like |
| Stops' positions (`routes.json`, finished walks) | 30 days at most, if they came from Google |
| Opening hours, price level, type (`routes.json`) | Not to be stored |
| The route's line | Not addressed directly; caching only where expressly allowed |
| Photos | Never stored by us. Good |
| Google's data on our own fallback map | Not to be used with a map that isn't Google's |
| "Google Maps" credit where Google's data shows without its map | Needed |

`public/routes.json` holds 65 walks whose stops carry positions, hours, price level and type. Three ways out:

1. **Our own facts.** Positions, hours and prices gathered by us or from open data (OpenStreetMap, the City), keeping Google's place id as the key. Slowest, and cleanest. It fits the `place_facts` table the recommender needs anyway. **Recommended.**
2. **Ask when it's opened.** Hours and price from Google each time. Accurate, about $0.02 a stop, and nothing works offline.
3. **Google's written permission**, or advice that this use is fine.

Until then: don't add new Google fields to stored data.

Sources: [pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [Places fields and tiers](https://developers.google.com/maps/billing-and-pricing/sku-details), [Places policies](https://developers.google.com/maps/documentation/places/web-service/policies), [service terms](https://cloud.google.com/maps-platform/terms/maps-service-terms).
