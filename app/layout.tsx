import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Lead Qualification Tool",
  description: "Qualify inbound leads with AI",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
