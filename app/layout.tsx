import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VYPR Gaming — Your Skill. Your Rival. Your Arena.",
  description: "Competitive gaming challenges, tournaments, and verified results.",
  icons: { icon: "/vypr-mark.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
