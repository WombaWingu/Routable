// Every e2e test runs offline from the real Supabase project: no anonymous sign-ins, walk logs or rows created there.
// playwright.config.mjs points its own server at a fake project (e2e.supabase.invalid); requests to it, or to any
// supabase.co host, are aborted here unless a spec answers them (e2e/fake-supabase.mjs). Google is already the mock.
import { test as base, expect } from "@playwright/test";
export const SUPABASE = /supabase\.(co|invalid)/;
// the fake project playwright.config.mjs gives its server (E2E_SUPABASE_URL lets a run point at another fake)
export const FAKE_SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "https://e2e.supabase.invalid";
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(SUPABASE, route => route.abort());
    await page.routeWebSocket(SUPABASE, ws => ws.close());
    await use(page);
  },
});
export { expect };
// Evidence screenshots go to test-results/shots (ignored); UPDATE_SHOTS=1 npm run e2e refreshes the tracked ones in
// docs/reviews/shots, so a plain run never rewrites files under version control.
export const shotPath = name => `${process.env.UPDATE_SHOTS ? "docs/reviews/shots" : "test-results/shots"}/${name}`;
