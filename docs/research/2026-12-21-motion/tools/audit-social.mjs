// The motion audit for Feed and shared walks: made-up people over the app's own in-memory database (e2e/social-db.mjs).
// Needs the mock app running (see README). Usage: node audit-social.mjs [base url] [out.json]
import { writeFileSync } from "node:fs";
import { launch, openPage, moved } from "./motion-recorder.mjs";
process.env.E2E_SUPABASE_URL ??= "https://e2e.supabase.invalid";
const { socialDb } = await import("../../../../e2e/social-db.mjs");
const { ids } = await import("../../../../supabase/tests/pglite.mjs");
const base = process.argv[2] ?? "http://localhost:3037", out = process.argv[3];
const { A: ANA, B: BEN } = ids, CY = "00000000-0000-4000-8000-00000000000c";
const place = (placeId, name, lat, lng) => ({ placeId, name, point: [lat, lng] });
const NORTH_END = [place("ChIJ-pastry", "Modern Pastry", 42.3632, -71.0546), place("ChIJ-church", "Old North Church", 42.3663, -71.0544), place("ChIJ-hill", "Copp’s Hill Terrace", 42.3676, -71.0561)];
const BACK_BAY = [place("ChIJ-library", "Boston Public Library", 42.3493, -71.0782), place("ChIJ-garden", "Public Garden", 42.3541, -71.0704)];

export async function town() {
  const sb = await socialDb();
  await sb.db.query("update public.profiles set display_name = 'Ana' where id = $1", [ANA]);
  await sb.db.query("update public.profiles set display_name = 'Ben' where id = $1", [BEN]);
  await sb.person(CY, "Cy", "cy_c");
  await sb.friends(ANA, BEN);
  await sb.share(ANA, { title: "Harbor and Hanover", area: "North End", stops: NORTH_END, caption: "Cannoli, then the hill at sunset." });
  await sb.share(ANA, { title: "Copley and Newbury", area: "Back Bay", stops: BACK_BAY, audience: "public" });
  await sb.share(CY, { title: "Library to the Garden", area: "Back Bay", stops: BACK_BAY, audience: "public" });
  const lobby = (await sb.as(ANA, "select (public.create_lobby($1, null, $2)).id", ["Saturday in the North End", JSON.stringify(NORTH_END.slice(0, 2))])).rows[0].id;
  await sb.as(ANA, "select public.invite_to_lobby($1, $2)", [lobby, BEN]);
  await sb.as(BEN, "select public.accept_lobby_invite($1)", [lobby]);
  return { sb, lobby };
}
export async function phone(browser, sb, id, options = {}) {
  const NOON = (() => { const d = new Date(); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() !== 6); d.setUTCHours(17, 0, 0, 0); return d; })();
  const made = await openPage(browser, { base, setup: async page => { await page.clock.setFixedTime(NOON); await sb.open(page, id); }, ...options });
  made.page.setDefaultTimeout(8000);
  return made;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const report = [], browser = await launch(), { sb } = await town();
  const { page: ben, refused } = await phone(browser, sb, BEN);
  const log = async (label, page, action, wait) => {
    let list = [], error = null;
    try { list = await moved(page, action, wait); } catch (failure) { error = failure.message.split("\n")[0]; }
    report.push({ label, list, error });
    console.log(`\n## ${label}${error ? `  !! ${error}` : ""}`);
    if (!list.length && !error) console.log("  (nothing moves)");
    for (const m of list) console.log(`  ${m.kind.padEnd(12)} ${m.on.slice(0, 54).padEnd(54)} ${String(m.what).slice(0, 34).padEnd(34)} ${m.ms ?? ""}${m.ms != null ? "ms" : ""}${m.delay ? ` +${m.delay}` : ""} ${m.ease ?? ""}${m.times > 1 ? ` ×${m.times}` : ""}`);
  };
  const nav = (page, name) => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name }).click();
  const feed = ben.getByRole("dialog", { name: "Feed", exact: true });
  await ben.goto("/"); await ben.waitForTimeout(2500);
  await log("Open Feed", ben, () => nav(ben, /^Feed/), 1200);
  await log("Switch to Community", ben, () => feed.getByRole("button", { name: "Community", exact: true }).click(), 1000);
  await log("Back to Friends", ben, () => feed.getByRole("button", { name: "Friends", exact: true }).click(), 1000);
  const card = ben.locator(".share-card").first();
  await log("I’d walk this", ben, () => card.locator(".share-react").click());
  await log("Take it back", ben, () => card.locator(".share-react").click());
  await log("Open the shared walk", ben, () => card.getByRole("button", { name: /^Open / }).click(), 1200);
  const shared = ben.locator("dialog.page-sheet[open]").last();
  await log("Save it", ben, () => shared.locator(".share-save").click());
  await log("Write and send a comment", ben, async () => { await shared.getByLabel("Add a comment").fill("Saturday?"); await shared.getByLabel("Add a comment").press("Enter"); }, 1200);
  await log("Close the walk (Back)", ben, () => ben.goBack(), 900);
  await nav(ben, "Map"); await ben.waitForTimeout(500);
  await log("Open a walk planned together", ben, () => ben.locator(".with-friends-open").first().click(), 1600);
  await log("Open its talk", ben, () => ben.locator(".talk-open").first().click(), 1200);
  const talk = ben.locator("dialog[open]").last();
  await log("Send a message", ben, async () => { await talk.getByLabel("Message").fill("Ten o’clock?"); await talk.getByLabel("Message").press("Enter"); }, 1200);
  await log("Open Suggest a place", ben, () => talk.getByRole("button", { name: "Suggest a place" }).click(), 1200);
  await log("Suggest one", ben, () => talk.locator(".editor-add-list button").first().click(), 1400);
  await log("Add it to the walk", ben, () => talk.getByRole("button", { name: "Add to the walk" }).first().click(), 1600);
  console.log(`\nRequests to Google: ${refused.length}`);
  if (out) writeFileSync(out, JSON.stringify({ base, google: refused.length, report }, null, 1));
  await browser.close();
  process.exit(0);
}
