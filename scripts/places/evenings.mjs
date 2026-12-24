// Leads, for a person, for somewhere to go after nine in the evening that isn't a bar: places on our list whose licence lets them
// stay open late, whose entertainment licence puts something on, or whose own page gives late hours. A licence's closing time
// is what the city allows, not what the place does: every one of these is a lead to check, never a fact to show.
//   node scripts/places/evenings.mjs <the build's --out folder> <raw folder>      (writes evenings.json beside the list)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readPlaces } from "../../lib/open-places.mjs";
import { fromStatePlane, grid } from "./geo.mjs";
import { sameOwner, words } from "./names.mjs";

const LATE_KINDS = new Set(["cafe", "bakery", "bagels", "donuts", "sweets", "chocolate", "bubble_tea", "bookshop", "records", "games", "bowling", "skating", "climbing", "cinema", "stage"]);
const SOMETHING_ON = new Set(["Board Game", "Table Games", "Ping Pong Table", "Lawn Games", "Trivia", "Karaoke", "Auto Amusement Device/Game", "Movie Picture Screen", "Theatre", "Stage Play", "Concert", "Floor Show", "Instrumental/Vocal", "Exhibition/Trade Show"]);
/** "12:00 AM" -> 24, "1:30 AM" -> 25.5, "11:00 PM" -> 23; null when it isn't a time. Small hours count as the evening before. */
export function lateHour(text) {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*([AP])M$/i.exec(String(text ?? "").trim());
  if (!m) return /24 HOURS/i.test(text ?? "") ? 48 : null;
  const h = (+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0) + (+m[2] || 0) / 60;
  return h < 6 ? h + 24 : h;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [out, raw] = process.argv.slice(2), list = readPlaces(JSON.parse(readFileSync(join(out, "boston.json"), "utf8")));
  const rows = name => JSON.parse(readFileSync(join(raw, name), "utf8")), located = r => ({ ...r, at: fromStatePlane(+r.gpsx, +r.gpsy), trade: r.dba_name || r.business_name });
  const board = grid(rows("licensing-board.json").filter(r => r.status === "Active").map(located).filter(r => r.at)), shows = grid(rows("entertainment.json").filter(r => r.status === "Active").map(located).filter(r => r.at));
  const leads = [];
  for (const p of list.places.filter(p => LATE_KINDS.has(p.kind) && ["confirmed", "checked"].includes(p.trust))) {
    const mine = g => g.near([p.lat, p.lng], 60).filter(l => l.trade && sameOwner(words(p.name), words(l.trade)));
    const closing = mine(board).map(l => [l, lateHour(l.closing)]).filter(([, h]) => h >= 22).sort((a, b) => b[1] - a[1])[0];
    const units = [...new Set(mine(shows).map(l => l.unit_type).filter(u => SOMETHING_ON.has(u)))];
    const own = p.hours?.periods?.some(({ close }) => close && (close.hour >= 22 || close.day !== p.hours.periods.find(q => q.close === close).open.day));
    const evidence = [closing && `the licensing board allows it until ${closing[0].closing} (${closing[0].license_type}): a limit, not its hours`, units.length && `its entertainment licence: ${units.join(", ")}`, own && "its own page gives hours past ten"].filter(Boolean);
    if (evidence.length && (closing || own || ["games", "bowling", "skating", "cinema", "stage"].includes(p.kind))) leads.push({ id: p.placeId, name: p.name, kind: p.say, area: p.area, trust: p.trust, evidence, needsEvent: p.needsEvent, late: closing?.[1] ?? (own ? 24 : 0) });
  }
  leads.sort((a, b) => Number(a.needsEvent) - Number(b.needsEvent) || b.evidence.length - a.evidence.length || b.late - a.late || (a.area < b.area ? -1 : 1) || (a.name < b.name ? -1 : 1));
  // thirty to look at first: Dorchester, Mattapan and Hyde Park before the rest, open latest first, no more than three a neighborhood
  const FIRST = ["Dorchester", "Mattapan", "Hyde Park"], per = {}, first = [...leads].filter(l => !l.needsEvent && l.late >= 22)
    .sort((a, b) => Number(FIRST.includes(b.area)) - Number(FIRST.includes(a.area)) || b.evidence.length - a.evidence.length || b.late - a.late || (a.name < b.name ? -1 : 1))
    .filter(l => (per[l.area] = (per[l.area] ?? 0) + 1) <= 3).slice(0, 30);
  writeFileSync(join(out, "evenings.json"), JSON.stringify({ about: "Leads for after nine that aren't a bar, for a person to check. Not facts: a licence's hours are a limit.", built: list.built, first: first.map(l => l.id), leads }, null, 1) + "\n");
  console.log(`${leads.length} leads (${leads.filter(l => !l.needsEvent).length} without an event to wait for); thirty first, in ${new Set(first.map(l => l.area)).size} neighborhoods:`);
  for (const l of first) console.log(`  ${l.name} · ${l.kind} · ${l.area} · ${l.evidence.join("; ")}`);
}
