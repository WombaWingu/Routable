// Nightly: Boston events for the next 30 days from Ticketmaster, plus the hand-picked seed/events.json, into
// public.events. Run by .github/workflows/import-events.yml. Needs TICKETMASTER_KEY, SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY (server-side only; never in the app). `--dry-run` prints what it would write, and needs only
// TICKETMASTER_KEY.

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { fromSeed, fromTicketmaster } from "../lib/event-import.mjs";

const DRY = process.argv.includes("--dry-run");
const MAX_PAGES = 10; // 200 a page; the API allows 5 calls a second and 5,000 a day
const env = name => process.env[name] || (console.error(`Missing ${name}`), process.exit(1));

async function ticketmasterRows(key) {
  const day = ms => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z"); // the API rejects milliseconds
  const rows = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL("https://app.ticketmaster.com/discovery/v2/events.json");
    Object.entries({ apikey: key, latlong: "42.3601,-71.0589", radius: "5", unit: "miles", size: "200", page: String(page),
      startDateTime: day(Date.now()), endDateTime: day(Date.now() + 30 * 86_400_000), sort: "date,asc" })
      .forEach(([name, value]) => url.searchParams.set(name, value));
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Ticketmaster answered ${response.status} on page ${page}`);
    const body = await response.json();
    rows.push(...(body._embedded?.events ?? []).map(fromTicketmaster).filter(Boolean));
    if (page + 1 >= (body.page?.totalPages ?? 0)) break;
    await new Promise(resolve => setTimeout(resolve, 250)); // stay under 5 calls a second
  }
  // one row per id: an event can repeat across pages when the list shifts mid-run
  return [...new Map(rows.map(row => [row.source_id, row])).values()];
}

const check = ({ error }, what) => { if (error) { console.error(`${what}: ${error.message}`); process.exit(1); } };

const fromTm = await ticketmasterRows(env("TICKETMASTER_KEY"));
const seed = JSON.parse(await readFile(new URL("../seed/events.json", import.meta.url), "utf8")).map(fromSeed);
const now = new Date().toISOString();
const rows = [...fromTm, ...seed].map(row => ({ ...row, updated_at: now }));

if (DRY) {
  console.log(`${fromTm.length} from Ticketmaster, ${seed.length} hand-picked`);
  console.log(JSON.stringify(rows.slice(0, 3), null, 2));
  process.exit(0);
}

const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
check(await db.from("events").upsert(rows, { onConflict: "source,source_id" }), "Saving events");

// Ticketmaster events not returned this run were cancelled or moved out of range. Skipped when the run found none,
// so an empty answer never wipes the list.
if (fromTm.length) {
  const kept = new Set(fromTm.map(row => row.source_id));
  const existing = await db.from("events").select("source_id").eq("source", "ticketmaster");
  check(existing, "Reading events");
  const gone = existing.data.map(row => row.source_id).filter(id => !kept.has(id));
  for (let i = 0; i < gone.length; i += 100) {
    check(await db.from("events").delete().eq("source", "ticketmaster").in("source_id", gone.slice(i, i + 100)), "Removing events");
  }
  console.log(`Saved ${rows.length} events, removed ${gone.length}`);
} else console.log(`Saved ${rows.length} events; Ticketmaster returned none, so nothing was removed`);
