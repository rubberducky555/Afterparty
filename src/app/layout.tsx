import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";

// latin-ext holds the ₹ sign. Neither font has ✓: use CheckIcon.
const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-figtree" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-bricolage" });

export const metadata: Metadata = {
  title: "AfterParty",
  description: "Every NYE plan ends at midnight. Ours ends when the last friend reaches home.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} ${bricolage.variable}`}>
      <body>{children}</body>
    </html>
  );
}
