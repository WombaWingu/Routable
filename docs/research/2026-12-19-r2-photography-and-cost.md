# R2 research: photography, cartography and Google cost for discovery

Researcher · 2026-12-19 · Requirements R2.1 and R2.2, with inputs to R2.3 (expenditure report), R4 (hours) and R12 (catalogue integrity). Research only: nothing in the app was changed.

**Evidence used:** e2e with mock Google (run today), a Playwright count script with mock Google (run today), code reading, Google's public pricing, SKU and terms pages (read today), Mobbin previews (partial), papers found through Consensus, vendor licence and pricing pages. **Not used:** live Google, the Cloud billing console, outside testers, a physical device, a real walk.

**Labels:** **evidence** (cited study, official document or data), **observation** (what I saw, where, when), **hypothesis** (ours, untested).

**Copyright note:** terms, policies and papers are paraphrased with their section numbers rather than reproduced. Open the linked page for the exact wording before acting on a clause. One short verbatim fragment is used and marked.

---

## 1. Summary

1. **The list's real Google cost is photo loads. Place Details costs nothing here.** Every "Details" call that a first browse counts asks only for `photos`. Google bills that field mask as Place Details Essentials (IDs Only), with no charge and no cap. Priced by SKU, the e2e browse costs **$0.084** once the free tier is spent, not $0.29. The gap analysis's "$0.02" for the open-walk journey is really $0.007.
2. **How far people scroll matters more than the e2e sample suggests.** Measured today with mock Google: **2** photo loads with no scroll, **12** at the e2e depth and **50** for a full scroll of the 54 cards. That is $0.014, $0.084 and $0.35 per browse once the free tier is spent.
3. **The free tier is shared, and it is small.** Google gives 1,000 free photo loads a month, shared by the list, the walk page, the place card and the arrival screen. That covers about 83 browses at the e2e depth, or 20 full browses. No Google subscription plan includes photos.
4. **The stored catalogue is a bigger compliance risk than the cost.** `public/routes.json` (generated 2026-11-20, served publicly) stores Places coordinates, hours, primary type and price level, plus Routes walking polylines. Google's terms let us keep place IDs indefinitely and coordinates for up to 30 days. Nothing else may be stored. That data drives the list's route sketches, the welcome scene, the fallback map and the catalogue hours. The fallback map draws it on OpenStreetMap or CARTO tiles, and the terms forbid showing Places and Routes content on a non-Google map. **Owned route geometry is a prerequisite for any "cartographic preview" or "route illustration".**
5. **What the evidence says photos do.** Photos make a list more appealing, make choosing feel easier and raise intention. They do not improve the objective quality of the decision, and they can add overload in large sets. A flattering image can backfire after the experience. On Airbnb, the cover image carries most of the visual effect on demand. So the image's job is atmosphere and recognition, and the decision is carried by words (area, duration, cost, open status, who it suits).
6. **Recommended system: images where intent is shown.** The list uses our own imagery: a walk-true photograph or a code-drawn route illustration. The walk page uses our own hero image. Google photos appear only when someone opens a stop, and on the arrival screen during a walk. For the place card, consider Google's Places UI Kit: $0.005 a card including photos, against about $0.067 for today's custom card. Result: **$0 in Google calls per browse**, and about **$0 a month at 1,000 visits** within the free caps, against about $96 today (§10).

### Decisions this supports (for the founder)

1. **Take Google photos off the list cards** (and the "Right now" row). The list then makes zero Google calls under every alternative below.
2. **Choose the cover source:** (a) the team walks and photographs each walk (§9, H2), (b) a commissioned Boston photographer, or (c) a code-drawn route illustration by default, with photos for the top walks. These can be combined.
3. **Replace the stored Google data** in `public/routes.json`. Re-derive walking lines and stop coordinates from OpenStreetMap or our own GPS traces. Replace Google hours, type and price with our own dated data. Keep the place IDs.
4. **Add a "Google Maps" attribution** wherever Google photos stay outside the Google map (walk page, place card, arrival screen). This adds a second exception to DESIGN.md's "no caption on a picture" rule.
5. **Trial Places UI Kit for the place card** (cheaper, and allowed on any map) against keeping the custom card (full design control).
6. **Approve one small, capped live session to reconcile with billing:** do the photo lookups bill as IDs Only ($0) and the images as Place Details Photos?
7. **Choose the daily photo quota:** Google's free-tier pace of 32 a day, or the memo's 300 a day (up to about $58 a month).

### Open questions only real users or testers can answer

- Do outside testers find a list with our own photos or illustrations as inviting as one with Google photos? Do they choose as quickly and as confidently?
- After real walks, did the walk look like its picture?
- Can the team's own photographs reach the "premium" bar, or does that need a professional?
- Does a walk you've done, shown with your own photo, make you more likely to plan the next one?

---

## 2. The question and the decision it informs

**Question.** Can the first browse of the walk list stop costing a dozen Google photo loads and still look premium? Which mix of imagery does that best, within Google's terms and our values?

**Decision it informs.** Which imagery each surface uses (list, "Right now", walk page, place card, arrival, finish, Profile), where paid Google content is allowed, what the e2e budget ceilings become, and what happens to the stored catalogue.

**Built on:** `docs/memos/google-api-cost-strategy.md` (Dec 8 hybrid decision), `TODOS.md` (own covers; reviews on demand; clipped credit), `docs/reviews/2026-12-19-gap-analysis.md` (the $0.29 claim and the founder's two options), the Super Plan (licensed curated imagery that also works without images; "actual city photography"; compliance before caching), and the engagement report's photo-taking evidence (`../reports/Routable engagement and retention research.md`; not repeated here).

---

## 3. Current state (checked today)

### F1. The list's paid cost is the photo image, not the details lookup

- **Observed (code; e2e with mock Google, 2026-12-19).** `CardPhoto` (`app/route-list.jsx`) calls `fetchPlacePhoto` → `lookupFirstPhoto` (`lib/place-profile.mjs:102-114`), which calls `place.fetchFields({ fields: ["photos"] })` and then loads one image URI per card. `e2e/budget.spec.mjs` printed: discover `{"details":12,"photos":12}`, open a walk `{"details":1,"photos":1}`, start to finish `{"details":3,"photos":4,"routes":3}`, Feed and Profile `{}`. All 16 "details" in these journeys come from `lookupFirstPhoto`. Nothing on these paths calls `fetchPlaceProfile` or `fetchPlaceType`.
- **Evidence (Google, read 2026-12-19).** The Places data-fields table puts `photos` (with `id` and `attributions`) in **Place Details Essentials (IDs Only)**. The Maps JavaScript Place-class field table and the Places SKU-details page agree. The pricing page lists that SKU with an unlimited free cap and no price. Place Details Photos is an Enterprise SKU: **$7.00 per 1,000** after **1,000 free a month**. A request bills at the highest SKU among its fields.
- **Why it matters.** The $0.29 figure prices each lookup at $0.017 (the Pro rate in `lib/api-budget.mjs`). Priced by SKU, the three journeys cost **$0.084**, **$0.007** and **$0.043** (4 photos plus 3 Routes Essentials calls at $0.005) once the free tiers are spent.
- **What could go wrong.** The SKU mapping comes from documentation, not an invoice. The JavaScript `Place` class could be billed differently in practice.
- **How to validate.** Run one capped live session at the e2e depth (needs approval). In the Cloud console's SKU report, expect N × "Place Details Essentials (IDs Only)" at $0 and N × "Place Details Photos". **Disconfirming:** Pro or Enterprise lines for those lookups.

### F2. Cost depends on how far people scroll

- **Observed (count script with mock Google, iPhone 13 viewport, 2026-12-19,** `scratchpad/r2/scroll-count.cjs`**).** No scroll: 2 lookups and 2 photos. A 2,500 px scroll (the e2e path): 12 and 12. Scrolling the whole list: 50 and 50. The list has 54 cards. Cards load their photo when they come within 200 px of the screen (`IntersectionObserver`, `rootMargin: "200px"`).
- **Why it matters.** A browse costs between $0.014 and $0.35 once the free tier is spent. The more someone browses (often a sign of interest), the more it costs.
- **What could go wrong.** Real scroll depth is unknown. Analytics doesn't record browsing yet (R11), so no real distribution exists.
- **How to validate.** Once R11 privacy-safe analytics exists, record how many cards were visible per browse. Until then, quote the range, not one number.

### F3. The dev meter counts calls correctly but prices them wrongly, and misses map loads

- **Observed (code).** `lib/api-budget.mjs` prices every `fetchFields` call at $0.017 (Pro). But the place card's `RICH_FIELDS` include `reviews` and `editorialSummary`, which bill as Enterprise + Atmosphere ($25 per 1,000; 1,000 free). The photos-only lookups bill $0. The `BASIC_FIELDS` fallback and `fetchPlaceType` bill as Pro ($17 per 1,000; 5,000 free). `lib/google-maps.mjs` counts a photo when `getURI()` is called, not when the image loads. Map loads aren't counted at all, yet in live mode the Google map renders on Home and stays mounted under Feed and Profile, so that is one Dynamic Maps load per page load ($7 per 1,000; 10,000 free).
- **Evidence.** The Maps SKU page counts a Dynamic Maps load on each successful map load. The SKU tables are summarised in §4.
- **Why it matters.** The gap analysis records "mock counts mirror Google's billing" as Verified. The counts do; the prices don't. R2.3's expenditure report needs prices by SKU and a map-load line.
- **What could go wrong.** Counting by field mask adds a small table to maintain.
- **How to validate.** Unit-test the price table against the documented field-to-SKU mapping, then reconcile with the live session in F1.

### F4. Monthly free caps, and why a subscription doesn't help

- **Evidence.** Under pay-as-you-go, each SKU gets 10,000 free events a month if it is Essentials, 5,000 if Pro and 1,000 if Enterprise (Places usage and billing page). The subscription plans are Starter ($100, 50,000 calls), Essentials ($275, 100,000) and Pro ($1,200, 250,000). None includes an Enterprise SKU, so none includes Place Details Photos, and free caps stop applying to the SKUs a plan covers (subscriptions page). Budget alerts notify you; they don't stop spending. To stay within the free tier, Google suggests a daily quota of the monthly cap divided by 31, so 32 a day for photos.
- **How it applies.** At Routable's scale the free caps beat any plan. A daily quota of 32 photos keeps photos free. The memo's 300 a day allows up to about 9,300 a month, roughly $58 a month in photo charges.

---

## 4. Google Maps Platform pricing (read 2026-12-19; the pricing page shows no "last updated" date)

| SKU (category) | Free each month | First paid tier, per 1,000 | Routable's use |
|---|---|---|---|
| Place Details Essentials (IDs Only) | Unlimited | No charge | Photos-only lookups for list, walk page and arrival photos |
| Place Details Essentials | 10,000 | $5.00 | location, address fields |
| Place Details Pro | 5,000 | $17.00 | `displayName`, `primaryType`, `utcOffsetMinutes` (`BASIC_FIELDS`, `fetchPlaceType`) |
| Place Details Enterprise | 1,000 | $20.00 | rating, hours, phone, website, price level |
| Place Details Enterprise + Atmosphere | 1,000 | $25.00 | `reviews`, `editorialSummary` (the place card's `RICH_FIELDS`) |
| Place Details Photos (Enterprise) | 1,000 | $7.00 | each image load |
| Nearby Search Pro / Enterprise / + Atmosphere | 5,000 / 1,000 / 1,000 | $32 / $35 / $40 | "Search this area" |
| Text Search Essentials (IDs Only) | Unlimited | No charge | |
| Autocomplete Requests / Session Usage | 10,000 / unlimited | $2.83 / no charge | Pick a place |
| Compute Routes Essentials / Pro | 10,000 / 5,000 | $5 / $10 | Walking legs. Pro applies at 11 to 25 waypoints, optimised order, traffic-aware routing or location modifiers |
| Dynamic Maps (Maps JavaScript map load) | 10,000 | $7.00 | One per page load in live mode |
| Static Maps | 10,000 | $2.00 | Not used |
| Map Tiles API 2D | 100,000 | $0.60 | Not used |
| Places UI Kit Query / UI Kit Pro | 10,000 / 5,000 | $1.00 / $5.00 | Not used (see F8) |

Sources: [pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [Places SKU details](https://developers.google.com/maps/billing-and-pricing/sku-details/places), [Maps SKU details](https://developers.google.com/maps/billing-and-pricing/sku-details/maps), [Routes SKU details](https://developers.google.com/maps/billing-and-pricing/sku-details/routes), [Places data fields](https://developers.google.com/maps/documentation/places/web-service/data-fields), [Place class data fields](https://developers.google.com/maps/documentation/javascript/place-class-data-fields), [Places usage and billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing), [subscriptions](https://developers.google.com/maps/billing-and-pricing/subscriptions). These are global list prices; the account's own pricing (India, a contract, credits) could differ.

---

## 5. Google policy: storing, attributing and placing content

Sources: Google Maps Platform [Terms of Service](https://cloud.google.com/maps-platform/terms) (last modified 2026-08-26), [Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) (SST, last modified 2026-12-16), [Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies), [Place Photos (New)](https://developers.google.com/maps/documentation/places/web-service/place-photos), [Places UI Kit overview](https://developers.google.com/maps/documentation/javascript/places-ui-kit/overview). This is my reading of the terms, not legal advice.

| Topic | Rule (paraphrased) | Where |
|---|---|---|
| Storing in general | Don't store Google Maps Content unless the SST expressly allows it. Don't pre-fetch, index, store, re-share or rehost it outside the services. Don't copy and save business names, addresses or reviews | ToS §3.2.3(a)(i), (a)(iii), (b) |
| Place IDs | May be stored indefinitely | SST §3; Places policies (caching exceptions) |
| Coordinates | Places, Routes and Directions lat/lng may be kept for up to 30 consecutive calendar days, then must be deleted | SST §15.3, §20.3, §4.3 |
| Photos | Nothing permits storing them. A photo's resource name may not be cached and can expire | ToS §3.2.3(b); Place Photos page |
| Hours, type, price, ratings | Nothing permits storing them | ToS §3.2.3(b) |
| Using content without a map | Places and Routes content may appear with no Google map | SST §15.1, §20.1 |
| Using content with a non-Google map | Forbidden for Places and Routes content. The ToS example forbids you to "display or use Places content on a non-Google Map" (verbatim) | ToS §3.2.3(e); SST §15.2, §20.2 |
| Places UI Kit | May be used with any map, including a non-Google one (overrides the rule above) | SST §16.1 |
| Photo author credit | Always credit the author. On thumbnails or in a gallery it may be left out if the user can open a larger version that carries the full credit | Places policies (author attribution) |
| Source link | For each photo and review, users must be able to see the original on Google Maps (`googleMapsUri`) | Places policies (direct access to the source) |
| "Google Maps" attribution | Needed when showing Google content anywhere except on a Google map whose attribution is already visible. Use the logo where possible (16 to 19 dp tall, with clear space), or the plain text "Google Maps" when space is short: unchanged, on one line, untranslated (`translate="no"`), in white, #1F1F1F or #5E5E5E | Places policies (attribution) |
| Mixing with our content | Visually set Google content apart from other content (a border or background, say). Don't attach Google's attribution to other sources' content | Places policies (visual requirements) |
| Changing attribution | Show all attribution Google provides, and don't change, hide or delete it | ToS §3.2.2(b) |
| Prefetching | No pre-fetching or storing of Google content outside the services | ToS §3.2.3(a)(i); Places policies |

### F5. The public catalogue stores Google content the terms don't allow us to keep

- **Observed (code and data, 2026-12-19).** `seed-kit/scripts/enrich.ts` called Places Text Search with the field mask `id, displayName, location, formattedAddress, primaryType, priceLevel, regularOpeningHours`, and Routes `computeRoutes` for an encoded polyline. It wrote `location` (lat/lng), `primaryType`, `priceLevel`, `hours.periods` and a GeoJSON `route` into `public/routes.json` (header: generated 2026-11-20, 65 walks), which the live site serves. `lib/routes.mjs` turns `plan.route` into `walk.path`. That path feeds the list's `RouteSketch`, the walk hero's placeholder, the welcome scene (`app/welcome-scene.jsx`) and the fallback map. `supabase/seed-plans.sql` stores only Google place IDs, which is allowed.
- **Why it matters.** Under §5: hours, type and price may not be stored at all. Coordinates and route points are past or close to the 30-day limit (2026-12-20 if they were fetched on 2026-11-20, earlier if `enrich.ts` reused older cached responses). Serving the file publicly is the rehosting §3.2.3(a)(i) rules out.
- **How it applies.** The "free" route sketch is not free of Google: it draws Google Routes content. **Every cartographic preview or route illustration in R2.2 needs geometry we own**, from OpenStreetMap routing or our own GPS traces. Stop coordinates can come from OpenStreetMap, our own survey, or a refresh every 30 days. The fix also changes cost: if stored `primaryType` and hours were simply deleted, the live map would fetch types (Pro) and the list would need live hours (Enterprise). So replace them with first-party fields: our own category per stop, and hours we verified and dated from the venue.
- **What could go wrong.** OSM walking lines can differ from Google's, so each route needs a check, ideally on foot. First-party hours need upkeep. ODbL attribution has to be added (F12).
- **How to validate.** Diff the 65 re-derived lines against today's (length difference, maximum offset) and walk any that differ by more than about 10%. A grep test fails if `public/routes.json` contains `hours`, `primaryType` or `priceLevel` from Google.

### F6. The fallback map shows Google content on a non-Google map

- **Observed (code).** `app/boston-map.jsx` draws CARTO Voyager tiles, or `tile.openstreetmap.org` when no CARTO key is set. In live mode it replaces the Google map when the Google map fails (`mapFailed`), and it draws the stored Google route lines and stop points. The list's Google photos then sit next to that non-Google map.
- **Why it matters.** This conflicts with ToS §3.2.3(e), which covers use with or near a non-Google map, and with SST §15.2 and §20.2. OpenStreetMap's tile policy also warns commercial users that access may be withdrawn at any time, with no SLA ([OSM tile policy](https://operations.osmfoundation.org/policies/tiles/)).
- **How it applies.** A Google-free list and owned geometry make the fallback clean by design: the list and our own map show only our content, and Google content appears only on a Google map or in a delimited Google block. For production tiles, use a provider with commercial terms (F12), not the OSM volunteer servers.
- **How to validate.** A test that forces `mapFailed` and asserts the page has no Google-sourced photo, path or coordinate.

### F7. Off-map Google photos are missing the attribution the policy actually requires, while the credit the TODO worries about may legally be dropped

- **Observed (code; `grep`, 2026-12-19).** List cards show a clipped author chip (`.route-card-credit`, 72 px card). The walk hero and place card show `PhotoCredit`. No photo carries a "Google Maps" attribution or a link to the source photo on Google Maps. The place card has a place-level "Open in Google Maps" link.
- **Evidence.** Places policies, §5 table.
- **How it applies.** For list thumbnails, the author chip may be omitted, since the walk page shows the same photo larger with credit. But off the Google map, every Google photo needs a "Google Maps" attribution, a way to reach the source photo, and visual separation from our own content. The TODOS item ("credit cut off") therefore names a smaller gap than the real one. If Google photos leave the list, the remaining surfaces need the attribution and source link: walk hero, place card and arrival.
- **What could go wrong.** DESIGN.md allows only the author credit on a picture, so this needs the founder's decision.
- **How to validate.** A checklist per surface against the Places policies, reviewed by the critical reviewer.

### F8. Places UI Kit makes the on-demand photo much cheaper and is allowed with any map

- **Evidence.** Google bills UI Kit per component instance, whatever data it shows, with no extra cost for the underlying calls; its own example says photos don't add charges ([overview](https://developers.google.com/maps/documentation/javascript/places-ui-kit/overview)). UI Kit Pro costs $5 per 1,000 after 5,000 free. SST §16.1 allows UI Kit with or without any map.
- **How it applies.** Today a place card costs up to about $0.067 once free tiers are spent: Enterprise + Atmosphere ($0.025) plus up to 6 photos ($0.042). A UI Kit details element would cost about $0.005, and Google renders its own attribution.
- **What could go wrong.** It is Google-styled, which conflicts with DESIGN.md tokens and our voice, and it offers less layout control. I could not confirm on the overview page how far its styles can be customised. Google's statement that photos are included was shown for Nearby Search, so it still needs confirming for the details element.
- **How to validate.** The designer reviews a UI Kit place card in light and dark against DESIGN.md. Check its photo billing in the capped live session.

---

## 6. Alternatives for premium imagery at near-zero marginal cost

### F9. Free stock libraries (Unsplash, Pexels): permissive but not walk-true

- **Evidence.** The [Unsplash licence](https://unsplash.com/license) allows free commercial use with no attribution. It forbids selling unmodified images and compiling them to replicate a similar or competing service. Using the Unsplash *API* adds rules: hotlink Unsplash's URLs, credit the photographer and Unsplash with links, and trigger the download endpoint ([API guidelines](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines)). The [Pexels licence](https://www.pexels.com/license/) allows free commercial use with no attribution. It forbids showing identifiable people in a bad light, selling unaltered copies, implying endorsement, redistributing on stock sites and using images as a trademark. Neither page offers warranties or model and property releases.
- **Why it may work.** Zero cost, high polish, instant.
- **How it applies.** At most for non-walk surfaces (onboarding, empty states). For a walk's cover, a stock "Boston" image is not *this* walk. It sets the wrong expectation (F22), the same images appear in other products, and it contradicts the Super Plan's "actual city photography".
- **What could go wrong.** Mislabelled uploads, identifiable people without releases, and covers that don't match the walk.
- **How to validate.** Not worth a test for covers. Rejected for walk covers (§11).

### F10. Public archives: rich for history, unreliable rights for covers

- **Evidence or observation (2026-12-19).** [Wikimedia Commons](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia): every file has its own licence. Credit the creator, not the uploader. CC BY-SA adaptations must stay share-alike. Personality rights and trademarks can still apply. Boston Public Library's Leslie Jones Collection is in copyright (the family holds it) and needs permission from BPL Special Collections; Digital Commonwealth item records read "all rights reserved" (seen in search results; [BPL collection page](https://bpl.org/archival_post/jones-leslie-collection)). City of Boston Archives' Flickr items vary photo by photo: public domain, "Copyright City of Boston" or not evaluated ([City Archives](https://www.boston.gov/departments/archives-and-records-management/city-archives-digital-access-initiative)). The Library of Congress rights page for the Detroit Publishing collection **could not be opened** (403).
- **How it applies.** Historic images suit an optional "then and now" editorial moment on a walk page or finish card (Notice), not covers. Every image needs its own rights check and a credit.
- **What could go wrong.** Rights claims on mirrors can be wrong. A Commons category note about BPL images (pre-1929 and non-renewed works) is a user's statement, not BPL's.
- **How to validate.** A rights log (source URL, licence, credit, date checked) for any image used.

### F11. Our own photographs: team-shot or commissioned

- **Evidence.** In the US, a constructed building visible from a public place may be photographed and the pictures published and shown without infringing its architectural copyright ([17 U.S.C. §120(a)](https://www.law.cornell.edu/uscode/text/17/120)). The section covers buildings only, not murals or sculpture, which are separate works, so treat public art as needing permission or keep it out of frame. Massachusetts has a statute on using a person's name, portrait or picture for advertising or trade without written consent (G.L. c. 214 §3A; title seen in search results, but the [page](https://malegislature.gov/Laws/GeneralLaws/PartIII/TitleI/Chapter214/Section3A) timed out today). Commissioning costs: I couldn't open a primary rate survey (PetaPixel 403, NUJ blocked, Creative Boom 404). Aggregator figures put editorial day rates at roughly $300 to $1,200 and commercial from about $1,200 upward, with the usage licence charged separately (**low confidence**).
- **Why it may work.** We control each image: the frame, the season, the light and the consistency. It is honest because the photo shows the walk, and it costs nothing per view.
- **How it applies.** Covers: 54 to 65 walks, one cover each. The list card's image is **72 × 72 CSS px** (`.route-card-media`), so 216 px at 3× (tens of KB in AVIF or WebP). "Right now" cards are 208 px or more wide, and the walk hero is 210 px tall at full width. Hosting: static files with the app, or Cloudflare R2 ($0.0185 per GB-month, 10 GB, 1 million Class A and 10 million Class B operations free a month, free egress; [R2 pricing](https://developers.cloudflare.com/r2/pricing/)). Image resizing is optional: 5,000 unique transformations free a month, then $0.50 per 1,000 ([Images pricing](https://developers.cloudflare.com/images/pricing/)).
- **Cost (hypothesis).** Team-shot: $0 cash and roughly 1.5 hours per walk including travel, so about 80 to 100 hours. The same walk also yields a GPS trace (F5) and dated field notes (H2). Commissioned: a 6 to 8 day shoot implies roughly $2,000 to $10,000 plus a perpetual app-and-marketing licence. Get three quotes.
- **What could go wrong.** The quality may not reach "premium". Shooters may not be consistent with each other. Photos go stale (a closed shop, a new façade, winter against summer). Identifiable people need consent or must be avoided. Storefront logos must not imply endorsement.
- **How to validate.** Pilot five walks and test them against Google covers (H2).

### F12. Cartographic previews: who may draw what, and at what cost

| Option | Cost | Licence and limits | Fit |
|---|---|---|---|
| Our own SVG sketch from owned geometry (today's `RouteSketch` without Google data) | $0 | OSM-derived: thumbnails need no attribution ([OSMF guideline](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines): small thumbnails or icons, images under 100 features or under 10,000 m², and routing outputs that don't form a derivative database). Credit "OpenStreetMap" in an About or credits page | Best for 72 px. Already built |
| Build-time render from OSM vector tiles ([OpenFreeMap](https://openfreemap.org/): free including commercial use, no key, no view limit, no SLA; [Protomaps](https://docs.protomaps.com/basemaps/downloads): ODbL basemap with BSD code, self-host the PMTiles file) | $0 marginal; engineering effort M | Credit OpenStreetMap (and "OpenMapTiles" for OpenFreeMap) | Richer hero previews (water, parks, streets), stored as our files |
| [Stadia](https://stadiamaps.com/pricing/) cacheable static maps | Starter $20 a month (1 million credits; commercial use allowed). Cacheable static map 2,000 credits, so 65 walks = 130,000 credits | Caching rights last only while the paid plan does; the free plan is non-commercial | Fast to adopt, but $20 a month forever |
| [MapTiler](https://www.maptiler.com/cloud/pricing/) | Free plan is for testing and non-commercial use (shows the MapTiler logo); Flex $30 a month lists a static maps API | Commercial use needs Flex | Similar to Stadia |
| Google Static Maps with our own line | $0.002 each after 10,000 free a month; about $0.024 per 12-card browse | No caching permission, so every view is billed. It is a Google map, so Google photos could sit beside it | Works but recreates a per-view cost |
| CARTO basemap (today's fallback) | Commercial use free up to about 1 million tile requests a month with a key (search-result summary; [CARTO FAQ](https://docs.carto.com/faqs/carto-basemaps) not opened) | Attribution required | Fallback map only |

- **Why it may work.** A route's shape, length and setting (water, park, T stop) carry *decision* information that a 72 px photo of a storefront cannot.
- **What could go wrong.** Drawings persuade: route visuals can bias route choice (F23). Equal-size sketches hide length: today's sketch scales every walk to fill 72 px, so a 20-minute walk looks as big as a 2-hour one.
- **How to validate.** See H3 (a comprehension test).

### F13. Editorial illustration: commissioned or generated

- **Evidence.** In its January 2025 report on copyrightability, the US Copyright Office says prompts alone do not make AI output protectable. Human selection, arrangement or modification can be protected ([USCO](https://copyright.gov/newsnet/2025/1060.html)). So generated covers would be ours to use but not ours to protect. In three experiments, disclosing that an ad was made with AI lowered trust in the service ([Grigsby et al. 2025](https://consensus.app/papers/details/w:f488c0ee-e164-4f40-bc47-a8de840d37eb/?utm_source=claude_code)). AI-generated destination images were seen as less authentic than human-made ones, and *unlabelled* AI images were the more persuasive ([Bui et al. 2024](https://consensus.app/papers/details/w:5829b808-b691-4fe3-ab4d-387323cd788a/?utm_source=claude_code)). That is an incentive to hide them, which we reject.
- **Observed (Mobbin, Apple Maps Guides, 2026-12-19).** Apple's own guides use made covers: a cut-out collage of city landmarks for an Apple Podcasts "hidden histories" guide, and a portrait photo framed by line drawings for an Apple Maps food guide. Partner guides (Time Out, The Infatuation, a newspaper, Natural Atlas) use photographs.
- **How it applies.** A *commissioned* illustration system (one style; neighbourhood plates, not 65 one-offs) gives a premium editorial voice. A *procedural* illustration drawn by code from our own data (H3) gives the same voice at $0 marginal and is true to the route. Photoreal generated images of real places are rejected: they misrepresent the place.
- **What could go wrong.** Illustration can read as cold or "techy". Commissioned work needs a licence that covers app, web and marketing use, and dark-mode variants.
- **How to validate.** See H3. Rate surveys for illustration could not be opened, so get quotes.

### F14. User photos: consent, EXIF and moderation

- **Observed (code).** Walk-strip photos stay on the device and are never uploaded (`lib/stop-photos.mjs`). Share copies are redrawn without EXIF (`lib/social.mjs:87-113`). **But logged-walk uploads send the original file** (`lib/log-excursion.mjs:85-96`: `upload(path, file)`), so its EXIF goes too: GPS, time and device, unless the phone stripped them. The original filename also ends up in the storage path. The bucket is private, with signed URLs.
- **Evidence.** In two field and three lab studies, taking photos to share (rather than for yourself) lowered enjoyment through self-presentation concerns ([Barasch et al.](https://consensus.app/papers/details/w:4a5389ee-dc00-44e0-a374-eb01f17c2c41/?utm_source=claude_code)). Taking photos for yourself raised enjoyment when it increased engagement (Diehl et al. 2016, already in the engagement report).
- **How it applies.** Community covers made from users' photos are possible later (AllTrails and Komoot do it at scale, F15), but only with an explicit after-the-walk opt-in, a redrawn copy with no EXIF, a takedown path, and a review step for faces and private homes. Never ask during a walk. Your *own* photos as covers for *your own* walks need none of that, because they stay on the device (H4).
- **What could go wrong.** Moderation work, minors and bystanders, and copyright in other people's photos.
- **How to validate.** Before any public use: a test that an uploaded copy has no EXIF, and a written consent and takedown flow reviewed by the critical reviewer.

---

## 7. How others handle image-heavy discovery (Mobbin, iOS unless noted, viewed 2026-12-19; previews are partial and low resolution)

| App · flow | Screens seen | What I saw |
|---|---|---|
| AllTrails · [Browse trails in an area](https://mobbin.com/flows/61435636-1f67-422b-a253-e4071143a61d) | 3 of 7 | A large photo card for the area, then small square photo thumbnails in a numbered "popular trails" list, then a "photos by season" card |
| AllTrails · [List detail](https://mobbin.com/flows/34de7860-6af6-4f03-88c8-5367aba88270) | 3 of 4 | Saved-list cards: a large user photo with a small **route-map inset** in the corner, carousel dots, then rating, difficulty, length and estimated time |
| AllTrails · [Trail detail](https://mobbin.com/flows/b341bd84-4259-49d4-adc8-46f97a676117) | 5 of 17 | List card (photo plus map inset), then a detail hero carousel with "All photos", a stats grid, waypoints with coordinates, conditions and reviews |
| komoot · [View photos](https://mobbin.com/flows/b6a7d04e-ea68-4b7f-b2ef-5e12ecbb6763) | 3 of 3 | Hero with photo count and map inset. Photo grid filtered by "start to finish" and **"this time of year"**. Photo viewer with a mini map of where the photo was taken |
| komoot · [Activity detail](https://mobbin.com/flows/882feedd-8b4b-40de-8794-376707ca8589) | 3 of 4 | Photo cards with a map inset, then Map, Elevation and Photos tabs with a static route map |
| komoot · [Highlight detail](https://mobbin.com/flows/fd4a105c-4295-4c3e-86ee-260eab5b5e27) | 3 of 6 | A photo highlight card, then "Routes with this highlight" cards using a **map thumbnail instead of a photo**, a months-visited grid and an encyclopedia text block |
| Airbnb · [Searching homes](https://mobbin.com/flows/23fbdb7f-bac4-484e-92ae-0267491d21cd) | 5 of 17 | Photo-first rows, then where, when and who steps, then a map with price pins and a list sheet of large photo cards |
| Airbnb · [Searching stays](https://mobbin.com/flows/1f33df0a-7fd5-4b98-8e59-75918018433c) | 4 of 12 | The search suggestions use **icons, not photos**. Results are photo cards with carousel dots |
| Apple Maps · [Guides](https://mobbin.com/flows/5e2fd335-0312-4ec8-80bf-00c0835b4835) and [Guides detail (city)](https://mobbin.com/flows/982d3440-bd52-4f26-8f12-fc4bf9826508) | 3 of 6; 3 of 5 | Large editorial covers (partner photos; **Apple's own pieces illustrated**), then a "Latest" list with small thumbnails and publisher badges, then **publisher rows with logos only** |
| Google Maps · [Explore](https://mobbin.com/flows/7d97a344-a0a7-4230-b8b5-abac6a21db31) and [Photos](https://mobbin.com/flows/2ebeaae9-4e39-4f7d-ace4-4faa94f6b81a) | 4 of 10; 3 of 5 | Large photo cards with a quoted review, rating and open status. The place's photo tab has "Latest" and "Videos" filters, with **recency stamps on each photo** |
| Polarsteps · [Trip detail](https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff) and [Trip detail (Activity)](https://mobbin.com/flows/665521f0-49dc-4c22-8a57-627628942fd4) | 2 of 2; 3 of 3 | **The traveller's own photos are the trip covers.** Route on a map with photo pins at each step |
| Strava · [Choosing route](https://mobbin.com/flows/bbfb965c-b239-4d63-b5ec-038a4b5d1214) plus one ["Routes" list screen](https://mobbin.com/screens/ab8982a1-490b-48ef-9b10-eacd5c43ba18) | 3 of 4; 1 | Route detail is map-first. "Popular near you" uses small user-photo thumbnails with difficulty, distance and elevation |
| GetYourGuide · [Explore a place](https://mobbin.com/flows/d070551c-9d2f-43d4-a8c1-4ec15e72a1f5) (web) and Expedia · [Things to do](https://mobbin.com/flows/106e188f-eb3e-4f4e-aa53-0a29b062b812) (web) | 4 of 10; 3 of 3 | Stock-like destination tiles. GetYourGuide uses **one static map tile as the entry to the map**, not a map per item |

**Could not find:** Atlas Obscura (two searches returned Hypelist and others; it appears only as a publisher with 25 guides inside Apple Maps Guides) and Google Travel (returned GetYourGuide and Expedia). Hypelist (2 flows, all 4 screens seen) shows a city map crowded with photo pins, which the Super Plan already rejects.

### F15. Photo plus route inset: the outdoor-app card, and the assumption behind it

- **Observed.** AllTrails and komoot both pair a large photo (atmosphere) with a small route-map inset (shape) on list cards.
- **Why it may work.** Two cues for two questions: what it feels like, and how far and what shape.
- **How it applies.** The principle transfers. The asset base doesn't: both run on millions of user photos their terms license to them, so they pay nothing per view. We have neither the library nor the licence. Our version is our own cover plus our own route shape (H2 and H3), possibly in one image.
- **What could go wrong.** Carousels on every card multiply image loads and add choice overload (F20).
- **How to validate.** Include the paired card as one variant in the H2 and H3 test.

### F16. Images go at the top of the hierarchy; dense lists get small images or none

- **Observed.** Apple Guides: large covers for a few editorial picks, small thumbnails for "Latest", logos only for publishers. Airbnb: icons in search suggestions, photos only in results.
- **How it applies.** Routable's "Right now" (at most three picks) is the place for large imagery. The 54-card list can carry a small honest image (our photo or illustration) with words doing the work.
- **How to validate.** In the H2 and H3 test, measure how quickly people find a walk that suits a given situation in the full list.

### F17. Load images by intent, and don't mistake perceived speed for real speed

- **Evidence (engineering write-ups).** Airbnb's listing-carousel preloader waits until a listing is about half visible, waits one more second, and only then loads the next image. A swipe preloads the next three, 100 ms apart, and leaving the viewport cancels anything pending ([Airbnb Tech Blog](https://medium.com/airbnb-engineering/building-a-faster-web-experience-with-the-posttask-scheduler-276b83454e91); WebFetch returned 403, so it was read through one Firecrawl scrape). Facebook sent a roughly 200-byte preview of cover photos inside the first response and blurred it, reporting about 30% faster profile and page loads on slow connections ([Facebook Engineering, 2015](https://engineering.fb.com/2015/08/06/android/the-technology-behind-preview-photos/)). [ThumbHash](https://github.com/evanw/thumbhash) (MIT) encodes a placeholder with aspect ratio and alpha, and with more accurate colour than BlurHash. Chrome starts loading `loading="lazy"` images 1,250 px from the viewport on 4G and 2,500 px on 3G or slower, and since Chrome 121 horizontal carousels use the same distances ([web.dev](https://web.dev/articles/browser-level-image-lazy-loading)). Since Chrome 112, low-entropy images such as blur-up placeholders no longer count as Largest Contentful Paint, so a placeholder improves perceived loading but not LCP ([Chromium changelog](https://chromium.googlesource.com/chromium/src/+/main/docs/speed/metrics_changelog/2023_04_lcp.md); from a search summary, page not opened).
- **How it applies.** Our own images are free per view, so native lazy loading plus a ThumbHash stored in `routes.json` is enough. Any *paid* image that remains (walk-page stop photos, arrival) should load only on intent: an opened stop, or a dwell of about a second. That replaces today's 200 px look-ahead, which pays for cards that flick past.
- **What could go wrong.** Lazy-loading distances mean "loaded" covers more than "seen", and placeholders can hide a slow real image.
- **How to validate.** Report LCP and bytes separately from placeholder paint (R2.4), on slow 4G and a real phone.

### F18. Honest timing cues on imagery

- **Observed.** Google Maps stamps each photo with its age ("a day ago") and offers "Latest". komoot filters photos by "this time of year". AllTrails' area page has a "Photos by season" card that names the month.
- **How it applies.** Date our covers ("Photographed October 2026") in alt text or on the walk page, and keep seasonal alternates for the most-walked routes (H5).

### F19. Memory-first covers

- **Observed.** Polarsteps uses the traveller's own photos as trip covers.
- **How it applies.** H4: a walk you've done shows your photo (device-only).

---

## 8. Do photos improve choice in discovery lists, and when do they mislead?

### F20. Photos make choosing feel easier and more appealing, but don't make it better, and they can overload large sets

- **Evidence.**
  - People prefer seeing a set of options as images. Images raise perceived variety and speed up scanning, but the scanning is more haphazard. In *large* sets with unclear preferences, images raised complexity and choice overload compared with text (eye-tracking plus experiments; [Townsend & Kahn 2014, JCR](https://consensus.app/papers/details/w:cf1c4c54-4a5f-4307-a22d-1f30fa23e8bd/?utm_source=claude_code)).
  - A meta-analysis (99 observations, N = 7,202) found choice overload depends on set complexity, task difficulty, preference uncertainty and the decision goal ([Chernev et al.](https://consensus.app/papers/details/w:7dc60da1-d6aa-47bf-9195-013959390c46/?utm_source=claude_code)).
  - Across three decision tasks (health insurance, a credit card, a jacket), visual formats improved perceived time on task, attitude and purchase intention, but not *objective* decision quality. Confidence rose only for the jacket ([Eng 2025](https://consensus.app/papers/details/w:25d37092-bc10-43b3-adda-428bcf4b73e9/?utm_source=claude_code)).
  - In two web experiments, both visual and verbal information improved attitudes, but only verbal information raised purchase intention ([Kim & Lennon 2008](https://consensus.app/papers/details/w:e3283bf2-9b89-4c52-937e-d63b2cd27ab4/?utm_source=claude_code)).
  - Showing text first and then the image gave larger gains, especially for "experience products" (n = 86 students; small; [Hu et al. 2026](https://consensus.app/papers/details/w:b4c8592c-dc60-44cb-a316-faf47c6e1898/?utm_source=claude_code)). Those products were a sofa and a closet, not experiences, so this transfers weakly.
  - Thumbnails that combined image and text performed most consistently across search tasks, while plain thumbnails and plain text each won on different tasks ([Woodruff et al. 2001](https://consensus.app/papers/details/w:bfee77ae-cf41-43a8-9d50-4632f3ea1feb/?utm_source=claude_code)).
- **Why it may work this way.** Images are processed as a whole and quickly. They build desire but don't separate options on the attributes that matter.
- **How it applies.** On a 54-walk list the decision is about area, time, cost, open status and company, which are words. A small, honest image helps recognition and mood, and "Right now" can carry the larger imagery.
- **What could go wrong.** Most of this research is about retail purchases. A free walk is a low-risk hedonic experience, so the findings may transfer only weakly.
- **How to validate.** H2 and H3 measure choice time, confidence and expectation match on our own list.

### F21. The cover image is what moves demand

- **Evidence.** In a difference-in-differences study of 7,423 Airbnb properties over 16 months, properties with verified (professional) photos had 8.98% higher occupancy ([Zhang et al. 2021, Management Science](https://consensus.app/papers/details/w:16902a70-ddf8-4aca-91d4-16712ac14eeb/?utm_source=claude_code)). The cover image had a significantly larger effect than other photos, and an optimised photo layout implied 11% more bookings in a counterfactual analysis ([Li et al. 2022, Management Science](https://consensus.app/papers/details/w:1bdbd08a-3e39-4744-a4a1-731a3b226994/?utm_source=claude_code)).
- **How it applies.** If imagery matters, the single cover deserves the craft: one excellent, controlled image per walk beats many uncurated ones. Google's first photo is whatever Google ranks first (`photos[0]`, unchosen by us). That is an observation from the code; whether those photos look worse is a hypothesis.

### F22. When photos mislead

- **Evidence.**
  - A working paper (958 Manhattan listings, one year; not peer-reviewed) found high-quality images raise demand now but can disappoint guests when the property doesn't match, which hurts later demand. Images matched to the real quality did better for the platform ([Zhang et al. 2023, SSRN](https://consensus.app/papers/details/w:dcf69c93-775d-46be-9af6-1c8e04683c1c/?utm_source=claude_code)).
  - User-generated content shapes tourists' expectations through the trust placed in it ([Narangajavana et al. 2017](https://consensus.app/papers/details/w:e4da5ded-197f-4f60-8bc7-6e7992c25674/?utm_source=claude_code)).
  - Photo quality, a cue unrelated to the host, changed how trustworthy Airbnb hosts were judged ([Ert et al. 2019](https://consensus.app/papers/details/w:b33484ac-57fd-4729-82b7-161bfd36f813/?utm_source=claude_code)).
  - On AI imagery and disclosure, see F13.
- **How it applies.** Covers must show the walk as you'll find it: its season, its time of day, the real crowd at Mike's on a Saturday. Choose imagery for honesty first and beauty second. That serves the north star, because a disappointing first walk doesn't lead to a second.
- **How to validate.** Ask after the walk: "Did the walk look like its picture?" (1 to 5) on every pilot walk.

### F23. Route drawings persuade too

- **Evidence.** In a user study, six cartographic design variants (colour, distortion, length distortion, size, spacing and symbols) steered most participants toward a recommended longer but less congested route. Stronger modification steered more people, and symbols and length distortion worked at every intensity ([Fuest et al. 2021](https://consensus.app/papers/details/w:7c4dde2a-e68a-4b12-b928-262b968f222e/?utm_source=claude_code)). Simplifying a route's drawn shape shifted pedestrians' choices. The effect weakened as the real length difference grew, with about 1.3 times the distance as a possible limit ([Ti et al. 2023](https://consensus.app/papers/details/w:c1f48b4d-76c8-4f24-996b-51e2e8a7136a/?utm_source=claude_code)).
- **How it applies.** A route illustration is not neutral. Draw to a consistent scale so effort is honest, and don't smooth away the detours.

---

## 9. Challenges: where the brief, the plan, the code or earlier reports may be wrong

1. **The "$0.29 to $0.02" framing misprices the problem** (F1). The real e2e cost is $0.084, but a full scroll is $0.35, and the cost grows with browsing. The conclusion (no paid photos on the list) still stands; the reason is photo loads and how they scale.
2. **"Mock counts mirror Google's billing" is Partial, not Verified** (F3). The counts are right, but the prices aren't, and map loads are missing.
3. **The "free" route sketch isn't free of Google** (F5). It draws stored Google Routes content, and so do the welcome scene, the walk-hero placeholder and the fallback map.
4. **The Dec 8 judgement that photos look better compared Google photos with a 72 px abstract line**, not with our own photography or a rich illustration. The comparison set was too narrow to settle the look.
5. **The TODO about the clipped credit names a smaller gap than the real one** (F7). The author chip may be dropped on thumbnails, but the "Google Maps" attribution and the source link are missing everywhere off the map.
6. **The Dec 8 memo's 300-a-day photo cap is not a $0 cap** (F4). At the free-tier pace it would be 32 a day.
7. **Once list photos are gone, the next per-visit cost is the Google map load on Home:** $7 per 1,000 visits above 10,000 a month (F3). A list-first Home that loads the map on demand would remove it, but it changes the product's map-led identity. That is the designer's question, not a recommendation here.
8. **Logged-walk photo uploads keep EXIF** (F14). This needs fixing before any user photo leaves its owner's device.

---

## 10. Cost model per approach

**Prices:** first paid tier, after the monthly free caps (§4). **Per browse** is the list only, at the e2e depth of 12 cards (measured range 2 to 50).

**Per 1,000 visits uses placeholder funnel assumptions** until R11 analytics exists: every visit browses to the e2e depth; 50% open one walk; 30% open one place card (up to 6 photos plus Enterprise + Atmosphere details, about $0.067); 10% walk a walk (4 arrival photos plus 3 Routes Essentials calls, about $0.043); one Google map load per visit ($0.007).

**Columns:** *Marginal* assumes all free caps are already spent; *Month at 1,000 visits* applies this month's free caps.

| Approach | Per browse (list) | Per 1,000 visits, marginal | Month at 1,000 visits | One-off |
|---|---|---|---|---|
| **A. Today:** a Google cover on every card | **$0.084** (range $0.014 to $0.35) | $118.90 (list $84.00, walk pages $3.50, place cards $20.10, walks $4.30, map loads $7.00) | ≈ $96 (14,700 photo loads, 1,000 free) | none |
| A′. Google covers, loaded only after about 1 s of dwell (hypothesis: about 4 a browse) | ≈ $0.028 | ≈ $62.90 | ≈ $40 | S |
| B. Sketch on the list, Google photo on the walk page (gap-analysis option 1) | $0 | $34.90 | ≈ $12 | none (owned geometry still needed, F5) |
| C. Own covers on the list and the walk hero; place card as today | $0 | $31.40 | ≈ $8 | photos (F11) |
| **H. Recommended:** C plus Places UI Kit place card; Google photos only at an opened stop and on arrival | **$0** | **$12.80** (place cards $1.50, walks $4.30, map loads $7.00) | **$0** (all within free caps) | photos or illustration, plus a UI Kit trial (S to M) |
| D1. Our own SVG route sketch or procedural illustration (owned geometry) | $0 | as B, C or H, depending on the walk page | as B, C or H | engineering effort M |
| D2. Stadia cacheable static maps, stored | $0 | as B, C or H, plus $20 a month fixed | $20 plus the rest | S |
| D3. Build-time render from OpenFreeMap or Protomaps | $0 | as B, C or H | as B, C or H | M |
| D4. Google Static Maps on each card (our own line) | $0.024 | $58.90 | ≈ $16 (10,000 static maps free) | S |
| E. Commissioned illustration | $0 | as B, C or H | as B, C or H | quote needed |
| G. Opt-in user photos as community covers | $0 Google | as B, C or H, plus storage and egress | as B, C or H | moderation and consent flow (M to L) |

**What this means.**

- Every option except A, A′ and D4 brings the list to **$0**, so the choice between them is about design, authenticity and effort, not cost.
- The approaches differ mainly in what follows the list: the place card (UI Kit cuts it about 13×) and the map load.
- In month terms, H keeps a 1,000-visit month free. Spend begins when one of these is passed: about 250 walks a month (arrival photos), 5,000 place cards, or 10,000 visits (map loads).
- These are estimates from list prices and placeholder funnel rates. They are not invoices (R2.3 reconciles).

---

## 11. Original hypotheses for a Routable visual system (ranked by expected user value × confidence)

### H1. Images are spent where intent is shown (value high × confidence high on cost, medium on UX)

- **Idea.** Split Google content by the loop. *Discover:* zero paid content; our own images, names, categories and facts. *Open a walk:* our own hero; Google content only in one delimited "From Google Maps" block when you open a stop (UI Kit or the current card, with attribution). *Walk:* the arrival photo (paid), because this is where the walk's value happens. *Remember:* your own photos on your device. Measure cost per completed walk, not per visit.
- **Why it may work.** Cost then follows the north star. Google's terms on separation and attribution are met by design, because Google content never shares a frame with our own map or cards (F6, F7). Airbnb's dwell rule shows intent gating at scale (F17).
- **Cheapest honest validation.** Behind a flag, change the `e2e/budget.spec.mjs` ceilings: discover $0.00, open a walk $0.00 (own hero), walk ≤ $0.05. One capped live reconciliation (F1). With 8 to 10 outside testers on a paired prototype, compare how often people open a walk from the list. **Disconfirming:** the open rate falls by more than about a third without Google list photos (small n, so read it as a direction, not proof).

### H2. Walk-true covers: one walk, three assets (value high × confidence medium)

- **Idea.** Someone from the team walks each route once, at the time of day and season the walk is meant for. They record (1) a GPS trace (our own geometry, which fixes F5), (2) one cover framed from the walker's view at the walk's best moment, which may not be a storefront, and (3) dated field notes: hours seen, closures, step-free notes. Covers carry their date and are refreshed when a walk changes.
- **Why it may work.** An honest image sets the right expectations (F22). Controlled framing gives the craft the cover deserves (F21). It fits the "actual city photography" brand, costs $0 per view, and fixes compliance in the same trip.
- **What could go wrong.** Quality and consistency without a professional. About 1.5 hours per walk. Weather. Photos going stale.
- **Cheapest honest validation.** Pilot 5 walks in one weekend. With 8 to 10 outside people, compare them with the same walks' Google first photos: a 5-second preference, then "which would you do this Saturday, and why". On the December and January pilot walks, ask after the walk: "the walk matched its picture" (1 to 5). **Disconfirming:** at least 2:1 preference for the Google covers, or pilot photos judged clearly below the bar.

### H3. Draw the walk honestly (value medium-high × confidence medium-low)

- **Idea.** A procedural editorial illustration rendered by code from owned data. It shows the walk's line in route ultramarine, stops as navy dots, a T glyph where the walk starts at a station, OSM water in lagoon and parks in green, a **consistent scale** so length is honest, and light that matches the time of day (dusk for sunset walks). It is at home at 72 px and richer in the 210 px hero.
- **Why it may work.** The picture carries decision information: length, water, T access, loop or line. Image plus text beats either alone (F20). It is distinctive, free and always true to the route. Honest scale avoids the persuasion bias in F23.
- **What could go wrong.** It may feel diagrammatic rather than warm. Dark mode doubles the work. Alt text must describe the walk ("a loop along the Charles, 3 stops, starts at Charles/MGH").
- **Cheapest honest validation.** Render 8 walks three ways: today's sketch, the honest illustration and a photo. In a 10-second test, ask which is longest, which follows the water and which starts at a T stop, and also ask for a preference. **Disconfirming:** no gain in comprehension over today's sketch and lower preference than photos.

### H4. Your walks wear your photos (value medium × confidence medium)

- **Idea.** A walk you've finished shows one of *your* strip photos as its cover in your own list and in Profile. It stays on the device, is never uploaded and is visible only to you. Curated covers stay on walks you haven't done.
- **Why it may work.** It aids recognition and ownership, and it bridges Remember and Return (F19). Photos taken for yourself, not for sharing, keep their enjoyment benefit (F14).
- **What could go wrong.** People may dislike their own photos. The covers are lost on device change while photos are device-only (a known R1 limit).
- **Cheapest honest validation.** With 5 people who have walked, show their list with and without their own covers, then ask what they'd do next and what they remember. **Disconfirming:** no difference, or people prefer the curated cover.

### H5. Seasonal honesty (value medium × confidence low)

- **Idea.** The 10 most-walked walks get a winter cover and a summer cover. Each cover is dated.
- **Why it may work.** Boston changes sharply with the seasons, so a cover from the wrong season sets the wrong expectation (F18, F22).
- **Cheapest honest validation.** In January, ask testers whether a summer cover or a winter cover better predicted the walk they did.

---

## 12. Patterns rejected, and why

- **Generic stock covers** (Unsplash, Pexels): not the walk, and seen in other products (F9).
- **Photoreal AI images of real places:** misrepresentation; unlabelled ones persuade more, which is exactly the incentive to resist; not protectable (F13).
- **Caching or pre-fetching Google photos** to our CDN or for offline walks: not permitted (§5). Offline walk packs must use our own imagery.
- **Multi-photo carousels on every list card:** more paid loads and more overload in a 54-item list (F20).
- **Denominator social proof on imagery** (komoot-style "30 out of 30 hikers"), and "trending" or "favourite" badges without real data: they conflict with DESIGN.md and invent signals.
- **Public-by-default user photos:** this conflicts with our privacy stance, and the intention to share lowers enjoyment (F14).
- **A crowded photo-pin map** (Hypelist): already rejected in the Super Plan.

---

## 13. What I could not open or do

- Library of Congress rights page (403). Massachusetts G.L. c. 214 §3A (timed out). Photographer and illustrator rate surveys (PetaPixel 403, Creative Boom 404, NUJ bot wall). The Chromium LCP changelog and the CARTO basemap terms (read only through search summaries). The Airbnb post (WebFetch 403; read through one Firecrawl scrape, which spends the user's credits).
- No live Google call, no billing console, no Places UI Kit trial, no tester sessions, no physical device.
- Mobbin: Atlas Obscura and Google Travel were not found. Previews are partial; screens seen are listed in §7.
- Consensus returned at most 3 papers per search on this plan, so some lines of evidence rest on a few papers.

## 14. Commands run (all free; mock Google)

- `npx playwright test e2e/budget.spec.mjs --reporter=line`: 5 passed (25.8 s). Discover `{"details":12,"photos":12}`; open a walk `{"details":1,"photos":1}`; start to finish `{"details":3,"photos":4,"routes":3}`; Feed and Profile `{}`.
- `node scratchpad/r2/scroll-count.cjs` (Playwright, iPhone 13, mock server on :3000 confirmed as `next dev` with no live-mode variable): no scroll 2 and 2; 2,500 px 12 and 12; full list 50 and 50; 54 cards.
- Citation check: all 70 URLs in this file were found in earlier tool results, not only in my own writing. The Mobbin "screens seen" counts match the number of preview images each search returned. The Apple Maps and AllTrails previews and the paper abstracts were re-read, and four paper summaries were corrected (Eng, Kim & Lennon, Hu, Fuest).
