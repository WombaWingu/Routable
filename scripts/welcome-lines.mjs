// Writes public/welcome-lines.json from public/routes.json (runs before every build, so it never drifts).
import { readFile, writeFile } from "node:fs/promises";
import { normalizeRoutePayload } from "../lib/routes.mjs";
import { welcomeLines } from "../lib/welcome-lines.mjs";

const payload = JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8"));
const lines = welcomeLines(normalizeRoutePayload(payload, new Date(2026, 6, 1)).concat()); // a fixed day: seasonal walks don't make the file churn
await writeFile(new URL("../public/welcome-lines.json", import.meta.url), JSON.stringify(lines));
console.log(`welcome-lines.json: ${lines.length} walks`);
