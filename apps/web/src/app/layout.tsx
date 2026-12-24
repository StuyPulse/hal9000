import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./styles/overhaul.css";
import "./styles/home.css";
import "./styles/strategy.css";
import "./styles/picklist.css";
import "./styles/scouting.css";
import "./styles/admin.css";
import { AdaptivePageTitle } from "@/components/adaptive-page-title";
import { OfflineSupport } from "@/components/offline-support";
import { Analytics } from "@vercel/analytics/next";

const geist = Geist({ subsets: ["latin"], display: "swap", variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], display: "swap", variable: "--font-geist-mono" });

// Runs before paint so a chosen theme never flashes the other one first.
const themeScript = `try{var t=localStorage.getItem("hal9000:theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;if(localStorage.getItem("hal9000:sidebar-collapsed")==="1")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`;

export const metadata: Metadata = {
  title: "HAL9000 | StuyPulse Scouting",
  description: "Fast, reliable FRC competition scouting.",
  icons: { icon: "/694-logo.svg" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AdaptivePageTitle />
        <OfflineSupport />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
