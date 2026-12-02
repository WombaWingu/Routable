import "./styles.css";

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

export const viewport = { themeColor: "#f8f7f2", viewportFit: "cover" };

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
