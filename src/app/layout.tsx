import type { Metadata, Viewport } from "next";
import { Grenze, Saira_Condensed, Sofia_Sans, Sofia_Sans_Condensed } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const grenze = Grenze({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-grenze", display: "swap" });
const saira = Saira_Condensed({ subsets: ["latin"], weight: ["600", "800", "900"], variable: "--font-saira", display: "swap" });
const sofiaSans = Sofia_Sans({ subsets: ["latin"], variable: "--font-sofia-sans", display: "swap" });
const sofiaCondensed = Sofia_Sans_Condensed({ subsets: ["latin"], variable: "--font-sofia-condensed", display: "swap" });

const name = "Boots & Brotherhood Cup";

export const metadata: Metadata = {
  title: { default: name, template: `%s | ${name}` },
  description: "Live scores, table, fixtures and squads for the MB22 reunion football cup on 1 January 2027.",
  applicationName: name,
  // Pages fill in their own title and description. The picture is opengraph-image.jpg.
  openGraph: { type: "website", siteName: name, locale: "en_IN" },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/brand/icon-192.png", apple: "/brand/icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1E0305",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${grenze.variable} ${saira.variable} ${sofiaSans.variable} ${sofiaCondensed.variable}`}>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
