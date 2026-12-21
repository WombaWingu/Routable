import { test, expect, FAKE_SUPABASE_URL } from "./test.mjs";
import { fakeSupabase, fakeUser } from "./fake-supabase.mjs";
// T3 (QA 2026-12-19): the fake inserted a second profile_state row on every save, where Postgres updates the one row
// (user_id is its primary key); the next save then failed, so a test that saved twice saw a false "couldn't reach".

test("T3: saving the profile twice keeps one profile_state row, updated, as Postgres does", async ({ page }) => {
  const sb = await fakeSupabase(page, { account: fakeUser("acct-1") });
  await page.goto("/");
  const save = data => page.evaluate(async ([url, data]) => (await fetch(`${url}/rest/v1/profile_state`, { method: "POST",
    headers: { "content-type": "application/json", prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: "acct-1", data }) })).status,
    [FAKE_SUPABASE_URL, data]);
  expect(await save({ n: 1 })).toBe(201);
  expect(await save({ n: 2 })).toBe(201);
  expect(sb.db.profile_state.map(row => [row.user_id, row.data])).toEqual([["acct-1", { n: 2 }]]);
});
