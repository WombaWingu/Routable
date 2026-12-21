import "./styles.css";
import { MOTION_SCRIPT } from "../lib/motion-choice.mjs";
import { THEME_SCRIPT } from "../lib/theme.mjs";
import { googleEarlyScript, googleMapRenders } from "../lib/google-maps.mjs";

export const metadata = {
  metadataBase: new URL("https://ontheway.one"), // share tags need the live address, not localhost
  title: "ontheway: walking routes around Boston",
  description: "Short walks around Boston with the stops in order, the route between them and the nearest T.",
  // a shared link shows the app's own picture and title (public/share.jpg, a still of the app)
  openGraph: {
    title: "ontheway: walking routes around Boston",
    description: "Short walks around Boston with the stops in order, the route between them and the nearest T.",
    type: "website", images: [{ url: "/share.jpg", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", images: ["/share.jpg"] },
  appleWebApp: { capable: true, title: "ontheway", statusBarStyle: "default" },
  icons: { icon: [{ url: "/favicon.ico", sizes: "32x32" }, { url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/apple-touch-icon.png" }, // scripts/brand.mjs
};

// No themeColor here: THEME_SCRIPT writes the page's one theme-color, from the person's choice (lib/theme.mjs)
export const viewport = { viewportFit: "cover" };

export default function Layout({ children }) {
  // The theme script sets data-theme before first paint, so React sees an attribute the server didn't render.
  return <html lang="en" suppressHydrationWarning>
    <head>
      <script dangerouslySetInnerHTML={{ __html: `${THEME_SCRIPT};${MOTION_SCRIPT}` }}/>
      {/* live Google: the SDK starts with the page, not after the app's JS (lib/google-maps.mjs › googleEarlyScript) */}
      {googleMapRenders && <>
        <link rel="preconnect" href="https://maps.gstatic.com" crossOrigin=""/>
        <script dangerouslySetInnerHTML={{ __html: googleEarlyScript() }}/>
      </>}
    </head>
    <body><div className="status-edge" aria-hidden="true"/>{children}</body>
  </html>;
}
