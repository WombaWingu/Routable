import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const guard = fileURLToPath(new URL("./team-guard.sh", import.meta.url));
const exitCode = (command) =>
  spawnSync(guard, { input: JSON.stringify({ tool_input: { command } }) }).status;

test("team guard blocks deploys, pushes, production DB changes and live Google", () => {
  for (const command of [
    "npx wrangler deploy",
    "cd Routable && npx wrangler deploy --env production",
    "wrangler versions deploy",
    "git push origin feat/x",
    "git -C /x/Routable push",
    "npm run build && git push",
    "npx supabase db push",
    "supabase migration repair --status applied 2026",
    "npm run dev:live -- -p 3000",
    "npx playwright test --config playwright.live.mjs",
    "npx playwright test -c=playwright.live.mjs",
    "NEXT_PUBLIC_GOOGLE_MODE=live next dev",
  ]) assert.equal(exitCode(command), 2, command);
});

test("team guard lets ordinary work through", () => {
  for (const command of [
    "npm test",
    "npm run e2e",
    "npm run dev",
    "cat playwright.live.mjs",
    'grep -rn "dev:live" CLAUDE.md',
    "git log --oneline -5",
    "git status && git diff",
    "npx wrangler --version",
  ]) assert.equal(exitCode(command), 0, command);
});
