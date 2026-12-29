import type { Metadata, Viewport } from "next";
import { Saira_Condensed, Sofia_Sans } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { OfflinePage } from "@/components/shell/offline-page";
import "./globals.css";

const saira = Saira_Condensed({ subsets: ["latin"], weight: ["600", "800", "900"], variable: "--font-saira", display: "swap" });
const sofiaSans = Sofia_Sans({ subsets: ["latin"], variable: "--font-sofia-sans", display: "swap" });

const name = "Boots & Brotherhood Cup";

export const metadata: Metadata = {
  title: { default: name, template: `%s | ${name}` },
  description: "Live scores, points table, matches and teams for the MB22 reunion football cup on 1 January 2027. An initiative of MB22 Batch, RKMV.",
  applicationName: name,
  // Pages fill in their own title and description. The picture is opengraph-image.jpg.
  openGraph: { type: "website", siteName: name, locale: "en_IN" },
  twitter: { card: "summary_large_image" },
  icons: {
    // The crest is a blur at tab size, so tabs get its crown, shield and ball. Home screens need a full square.
    icon: [{ url: "/brand/tab-icon.svg", type: "image/svg+xml", sizes: "any" }, { url: "/brand/tab-icon-48.png", sizes: "48x48" }, { url: "/brand/tab-icon-192.png", sizes: "192x192" }],
    apple: "/brand/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#06163A",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${saira.variable} ${sofiaSans.variable}`}>
      <body>
        <ToastProvider>{children}</ToastProvider>
        <OfflinePage />
      </body>
    </html>
  );
}
