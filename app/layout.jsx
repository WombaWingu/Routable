import "./styles.css";
import { THEME_COLOR, THEME_SCRIPT } from "../lib/theme.mjs";
import { googleEarlyScript, googleMapRenders } from "../lib/google-maps.mjs";

export const metadata = {
  metadataBase: new URL("https://routable.boston-routable.workers.dev"), // share tags need the live address, not localhost
  title: "Routable: walking routes around Boston",
  description: "Short walks around Boston with the stops in order, the route between them and the nearest T.",
  // a shared link shows the app's own picture and title (public/share.jpg, a still of the app)
  openGraph: {
    title: "Routable: walking routes around Boston",
    description: "Short walks around Boston with the stops in order, the route between them and the nearest T.",
    type: "website", images: [{ url: "/share.jpg", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", images: ["/share.jpg"] },
  appleWebApp: { capable: true, title: "Routable", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
  ],
  viewportFit: "cover",
};

export default function Layout({ children }) {
  // The theme script sets data-theme before first paint, so React sees an attribute the server didn't render.
  return <html lang="en" suppressHydrationWarning>
    <head>
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}/>
      {/* live Google: the SDK starts with the page, not after the app's JS (lib/google-maps.mjs › googleEarlyScript) */}
      {googleMapRenders && <>
        <link rel="preconnect" href="https://maps.gstatic.com" crossOrigin=""/>
        <script dangerouslySetInnerHTML={{ __html: googleEarlyScript() }}/>
      </>}
    </head>
    <body>{children}</body>
  </html>;
}
