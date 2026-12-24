// Names in sources.json every place's own page the list was told something by (sites.json): whose, when it was read, and that only
// facts were taken from it (an address, hours, admission, closures), no text. The build refuses a page that isn't named.
//   node scripts/places/pages.mjs <raw folder> <sites.json>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [raw, file] = process.argv.slice(2), listing = join(raw, "sources.json"), sources = JSON.parse(readFileSync(listing, "utf8"));
const pages = Object.fromEntries(JSON.parse(readFileSync(file, "utf8")).rows.map(([, name, , url, read]) => [url, { kind: "page", who: `${name}, its own page`, read, licence: "facts read (address, hours, admission, closures); no text copied" }]));
const kept = Object.fromEntries(Object.entries(sources).filter(([, about]) => about.kind !== "page"));
writeFileSync(listing, JSON.stringify(Object.fromEntries(Object.entries({ ...kept, ...pages }).sort(([a], [b]) => a < b ? -1 : 1)), null, 1));
console.log(`${Object.keys(pages).length} pages named in sources.json`);
