import { fileURLToPath } from "node:url";

export default {
  output: "export",
  // a second dev server (e.g. live Google beside a mock one) needs its own build folder: Next allows one per folder
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  devIndicators: false,
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  // Lets a phone on the same Wi-Fi open the dev server by this Mac's address (dev only).
  allowedDevOrigins: ["10.239.79.100"],
};
