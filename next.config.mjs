import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// the version every usage event carries (lib/analytics.mjs): the package's, and the commit it was built from when git can say
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const commit = (() => { try { return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return ""; } })();

export default {
  output: "export",
  // a second dev server (e.g. live Google beside a mock one) needs its own build folder: Next allows one per folder
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  devIndicators: false,
  env: { NEXT_PUBLIC_APP_VERSION: commit ? `${pkg.version}-${commit}` : pkg.version },
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  // Lets a phone on the same Wi-Fi open the dev server by this Mac's address (dev only), and e2e/usage.mjs open it by the
  // live site's name, which its browser maps to this machine (dev only: an exported build has no dev resources).
  allowedDevOrigins: ["10.239.79.100", "ontheway.one"],
};
