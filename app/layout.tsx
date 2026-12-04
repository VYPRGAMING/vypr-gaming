import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import ChatDock from "@/components/ChatDock";
import HolidayTheme from "@/components/HolidayTheme";
import ViperEntryTransition from "@/components/ViperEntryTransition";

export const metadata: Metadata = {
  title: "VYPR Gaming — Your Skill. Your Rival. Your Arena.",
  description: "Competitive gaming challenges, tournaments, and verified results.",
  icons: { icon: "/vypr-mark.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><HolidayTheme /><ViperEntryTransition />{children}<ChatDock />
    <footer className="site-footer">
      <span>© {new Date().getFullYear()} VYPR GAMING</span>
      <nav aria-label="Legal and support links">
        <Link href="/refund-policy">Refund &amp; Cancellation</Link>
        <Link href="/terms">Terms &amp; Conditions</Link>
        <Link href="/privacy">Privacy Policy</Link>
        <Link href="/support">Help &amp; Support</Link>
      </nav>
    </footer>
  </body></html>;
}
