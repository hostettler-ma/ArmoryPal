import type { Metadata, Viewport } from "next";
import { Cinzel, Geist } from "next/font/google";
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

export const metadata: Metadata = {
  title: "ArmoryPal",
  description: "Coordinate card loans for your weekly Flesh and Blood Armory.",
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
    <html lang="en">
      {/* Each layout or page picks its width: <PageColumn> for the app, the landing layout for "/". */}
      <body className={`${geistSans.variable} ${cinzel.variable} antialiased`}>{children}</body>
    </html>
  );
}
