import type { Metadata } from "next";
import "./globals.css";
import { DemoChrome } from "@/components/DemoChrome";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "Budget — Household P&L & Cash Flow",
  description: "Local-first household P&L, cash flow, and loans tracker.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-6 sm:px-6">
          <DemoChrome />
          <Nav />
          <main className="mt-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
