import type { Metadata, Viewport } from "next";
import { Cinzel, Geist } from "next/font/google";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// The ArmoryPal wordmark (font-logo).
const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["700"],
});

const description = "Coordinate card loans for your weekly Flesh and Blood Armory.";

// The preview image comes from opengraph-image.tsx / twitter-image.tsx, which Next adds here.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "ArmoryPal",
  description,
  openGraph: { type: "website", siteName: "ArmoryPal", title: "ArmoryPal", description },
  twitter: { card: "summary_large_image", title: "ArmoryPal", description },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f5f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1316" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The font variables go on <html>: --font-sans (globals.css) is resolved on :root, so set
    // on <body> they were undefined there and every page fell back to the system font.
    <html lang="en" className={`${geistSans.variable} ${cinzel.variable}`}>
      {/* Each layout or page picks its width: <PageColumn> for the app, the landing layout for "/". */}
      <body className="antialiased">{children}</body>
    </html>
  );
}
