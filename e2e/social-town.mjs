import { test, expect, pinDate } from "./test.mjs";
import { socialDb } from "./social-db.mjs";
import { still } from "./frames.mjs";
import { ids } from "../supabase/tests/pglite.mjs";
export { test, expect };

// Three people on their own phones, over the real migrations (e2e/social-db.mjs): Ana and Ben are friends, Cy is a
// stranger to both. SHOTS=<folder> keeps pictures of what was tested.
export const { A: ANA, B: BEN } = ids, CY = "00000000-0000-4000-8000-00000000000c";
const place = (placeId, name, lat, lng) => ({ placeId, name, point: [lat, lng] });
export const NORTH_END = [place("ChIJ-pastry", "Modern Pastry", 42.3632, -71.0546), place("ChIJ-church", "Old North Church", 42.3663, -71.0544), place("ChIJ-hill", "Copp’s Hill Terrace", 42.3676, -71.0561)];
export const BACK_BAY = [place("ChIJ-library", "Boston Public Library", 42.3493, -71.0782), place("ChIJ-garden", "Public Garden", 42.3541, -71.0704)];

export const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(450); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
export const wake = page => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // coming back to the tab asks again
export const nav = (page, name) => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name });
export const dialog = (page, name) => page.getByRole("dialog", { name, exact: true });

let contexts = [];
test.afterEach(async () => { await Promise.all(contexts.map(context => context.close())); contexts = []; });
/** A phone of their own, signed in as `id`; or a guest's, who becomes `id` once they sign up. */
export async function phone(browser, sb, id, { guest = false, ...options } = {}) {
  const context = await browser.newContext({ ...test.info().project.use, ...options });
  contexts.push(context);
  const page = await context.newPage();
  await pinDate(page);
  await page.route(/^https:\/\/(tile\.openstreetmap\.org|basemaps\.cartocdn\.com)\//, route => route.abort());
  const net = await sb.open(page, id, { guest });
  await page.goto("/");
  if (!guest) await expect(nav(page, /^Feed/)).toBeVisible();
  return { page, ...net };
}
export async function town(options) {
  const sb = await socialDb(options);
  await sb.db.query("update public.profiles set display_name = 'Ana' where id = $1", [ANA]);
  await sb.db.query("update public.profiles set display_name = 'Ben' where id = $1", [BEN]);
  await sb.person(CY, "Cy", "cy_c");
  await sb.friends(ANA, BEN);
  return sb;
}
export const openFeed = async page => { await nav(page, /^Feed/).click(); await expect(dialog(page, "Feed")).toBeVisible(); };

/** Ana's walk with Ben in it; Ben may talk and suggest, not change. */
export async function planned(sb, { ownerOnly = true } = {}) {
  const id = (await sb.as(ANA, "select (public.create_lobby($1, null, $2)).id", ["Saturday in the North End", JSON.stringify(NORTH_END.slice(0, 2))])).rows[0].id;
  await sb.as(ANA, "select public.invite_to_lobby($1, $2)", [id, BEN]);
  await sb.as(BEN, "select public.accept_lobby_invite($1)", [id]);
  if (ownerOnly) await sb.as(ANA, "select public.set_lobby_editing($1, $2, false)", [id, BEN]);
  return id;
}
export async function seeWalks(page) {
  const start = page.getByRole("button", { name: "See the walks" });
  if (await start.isVisible()) await start.click();
}
export async function openTalk(page) {
  await seeWalks(page);
  await page.locator(".with-friends-open").first().click();
  await expect(page.locator(".talk-open")).toBeVisible();
  await still(page); // or Playwright's fourth try, at a button that's still moving, scrolls the walk to its end
  await page.locator(".talk-open").click();
  await expect(dialog(page, "Saturday in the North End")).toBeVisible();
  return dialog(page, "Saturday in the North End");
}
