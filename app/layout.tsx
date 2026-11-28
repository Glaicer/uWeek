import type { Metadata } from "next";
import { Ubuntu_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "uWeek" };

const ubuntuSans = Ubuntu_Sans({
  subsets: ["latin", "cyrillic"],
  variable: "--font-ubuntu-sans",
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={ubuntuSans.variable}>
      <body>{children}</body>
    </html>
  );
}
