import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { ToastProvider } from "@/components/ui/Toast";
import { PwaRegister } from "@/components/pwa/pwa";
import { PrefsProvider, THEME_BOOT_SCRIPT } from "@/lib/audience/context";
import "./globals.css";

const inter = Outfit({ subsets: ["latin"], variable: "--font-inter", display: "swap", weight: ["300", "400", "500", "600", "700", "800"] });
const display = Outfit({ subsets: ["latin"], variable: "--font-display", display: "swap", weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: { default: "finVerse AI · Financial intelligence for everyone", template: "%s · finVerse AI" },
  description:
    "AI-powered financial planning in three views: plain-English guidance for everyone, full analytics for analysts and a one-page brief for executives. Built for India.",
  manifest: `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/manifest.webmanifest`,
  appleWebApp: { capable: true, title: "finVerse", statusBarStyle: "black-translucent" },
  icons: { icon: `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/favicon.svg`, apple: `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/apple-touch-icon.png` },
};

export const viewport: Viewport = { themeColor: "#080D1B", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-theme="dark" className={`${inter.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <PrefsProvider>
          <ToastProvider>
            <a href="#main" className="sr-only z-[200] rounded-md bg-fg px-3 py-2 text-canvas focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
            {children}
            <CommandPalette />
            <PwaRegister />
          </ToastProvider>
        </PrefsProvider>
      </body>
    </html>
  );
}
