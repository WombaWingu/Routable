import base from "./playwright.config.mjs";
// Opt-in checks against real Google (billed). Start `npm run dev:live` on :3000 first; nothing here starts a server.
export default { ...base, testDir: "e2e/live", testMatch: "*.live.mjs", webServer: undefined, use: { ...base.use, baseURL: "http://localhost:3000" } };
