export const dynamic = "force-static";

export default function manifest() {
  return {
    name: "ontheway Boston",
    short_name: "ontheway",
    start_url: "/",
    display: "standalone",
    background_color: "#f8f7f2",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }, // Android crops it to its own shape
      { src: "/icon-monochrome-512.png", sizes: "512x512", type: "image/png", purpose: "monochrome" }, // Android's themed icons
    ],
  };
}
