import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "WishHour · Birthday spotlights",
  description:
    "Book a birthday spotlight filled with photos, music and wishes from their favourite people.",
  referrer: "no-referrer",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
