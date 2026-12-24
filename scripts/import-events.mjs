// Nightly: Boston events for the next 30 days from Ticketmaster, plus the hand-picked seed/events.json, into
// public.events. Run by .github/workflows/import-events.yml. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// (server-side only; never in the app); TICKETMASTER_KEY for Ticketmaster's. Without that key it says so once and brings
// only the hand-picked ones, and removes nothing. `--dry-run` prints what it would write, and needs no key at all.

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { fromSeed, fromTicketmaster, importWindows, MAX_PAGES, PAGE_SIZE } from "../lib/event-import.mjs";

const DRY = process.argv.includes("--dry-run");
const env = name => process.env[name] || (console.error(`Missing ${name}`), process.exit(1));

/** Every event in the next 30 days, and whether any window had more than Ticketmaster lets us page through. */
async function ticketmasterRows(key) {
  const rows = [];
  let capped = false;
  for (const window of importWindows(Date.now())) {
    for (let page = 0; page < MAX_PAGES; page++) {
      const url = new URL("https://app.ticketmaster.com/discovery/v2/events.json");
      Object.entries({ apikey: key, latlong: "42.3601,-71.0589", radius: "5", unit: "miles", size: String(PAGE_SIZE), page: String(page),
        startDateTime: window.start, endDateTime: window.end, sort: "date,asc" })
        .forEach(([name, value]) => url.searchParams.set(name, value));
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Ticketmaster answered ${response.status} on page ${page}`);
      const body = await response.json();
      rows.push(...(body._embedded?.events ?? []).map(fromTicketmaster).filter(Boolean));
      await new Promise(resolve => setTimeout(resolve, 600)); // one of its pages allows five calls a second, another two
      const pages = body.page?.totalPages ?? 0;
      if (page + 1 >= pages) break;
      if (page + 1 === MAX_PAGES) capped = true; // more pages than the API serves: some events weren't seen
    }
  }
  // one row per id: an event can repeat across pages or windows
  return { rows: [...new Map(rows.map(row => [row.source_id, row])).values()], capped };
}

const check = ({ error }, what) => { if (error) { console.error(`${what}: ${error.message}`); process.exit(1); } };

// No key yet (Ticketmaster hasn't been applied to): one line, on GitHub a notice on the run, and no failing every night.
const key = process.env.TICKETMASTER_KEY?.trim();
if (!key) console.log(`${process.env.GITHUB_ACTIONS ? "::notice::" : ""}No TICKETMASTER_KEY: Ticketmaster's events skipped, only the hand-picked ones.`);
const { rows: fromTm, capped } = key ? await ticketmasterRows(key) : { rows: [], capped: false };
const seed = JSON.parse(await readFile(new URL("../seed/events.json", import.meta.url), "utf8")).map(fromSeed).filter(Boolean);
const now = new Date().toISOString();
const rows = [...fromTm, ...seed].map(row => ({ ...row, updated_at: now }));

if (DRY) {
  console.log(`${fromTm.length} from Ticketmaster, ${seed.length} hand-picked`);
  console.log(JSON.stringify(rows.slice(0, 3), null, 2));
  process.exit(0);
}

const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
check(await db.from("events").upsert(rows, { onConflict: "source,source_id" }), "Saving events");

// Ticketmaster events not returned this run were cancelled or moved out of range. Skipped when the run found none or
// couldn't see every event, so an empty or partial answer never wipes events that still exist.
if (fromTm.length && !capped) {
  const kept = new Set(fromTm.map(row => row.source_id));
  const existing = await db.from("events").select("source_id").eq("source", "ticketmaster");
  check(existing, "Reading events");
  const gone = existing.data.map(row => row.source_id).filter(id => !kept.has(id));
  for (let i = 0; i < gone.length; i += 100) {
    check(await db.from("events").delete().eq("source", "ticketmaster").in("source_id", gone.slice(i, i + 100)), "Removing events");
  }
  console.log(`Saved ${rows.length} events, removed ${gone.length}`);
} else console.log(`Saved ${rows.length} events; ${capped ? "some days had more events than Ticketmaster pages through" : "Ticketmaster returned none"}, so nothing was removed`);
