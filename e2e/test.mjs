// Every e2e test runs offline from the real Supabase project: no anonymous sign-ins, walk logs or rows created there.
// (npm run dev reads .env.local, which points at the live project.) Google is already the mock.
import { test as base, expect } from "@playwright/test";
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(/supabase\.co/, route => route.abort());
    await use(page);
  },
});
export { expect };
