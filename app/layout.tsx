import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { EMAIL, NAME } from "@/lib/links";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const SITE = "https://four-worlds.vercel.app"; // ← swap for your domain

export const metadata: Metadata = {
  title: NAME,
  description: `${NAME}: github, linkedin, instagram, x and email.`,
  metadataBase: new URL(SITE),
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    title: NAME,
    description: `${NAME}: github, linkedin, instagram, x and email.`,
    url: "/",
    siteName: NAME,
    type: "website",
  },
  twitter: { card: "summary_large_image", title: NAME },
  other: { "contact-email": EMAIL },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef0f3" },
    { media: "(prefers-color-scheme: dark)", color: "#04060e" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
