# Routable

Before building or changing UI, read DESIGN.md.

Google Maps calls are billed. `npm run dev` and `npm test` use mock data (lib/google-mock.mjs) and the app's own map: no key, no SDK, no Google requests. Use `npm run dev:live` only when a change needs real Google, after telling the user why and which calls; it stops each call type at a small per-tab cap (lib/api-budget.mjs). Don't reload live pages for screenshots. In dev, the "Google mock" pill under the Map key (app/api-monitor.jsx) shows calls, estimated cost and any leak to Google, and switches the mock to fail (slow, empty, 403, 429, offline). Emergency switches: NEXT_PUBLIC_GOOGLE_DISCOVERY=off, NEXT_PUBLIC_GOOGLE_PHOTOS=off.
