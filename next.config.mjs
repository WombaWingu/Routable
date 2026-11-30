import { fileURLToPath } from "node:url";

export default {
  output: "export",
  devIndicators: false,
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  // Lets a phone on the same Wi-Fi open the dev server by this Mac's address (dev only).
  allowedDevOrigins: ["10.239.79.100"],
};
