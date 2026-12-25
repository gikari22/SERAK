import "@fontsource-variable/lexend";
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/jetbrains-mono";
import type { Metadata } from "next";
import { MotionProvider } from "@/shared/ui/motion-provider";
import "./globals.css";

export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "SERAK — Sistem E-Report All Karyawan",
  description: "Portal pendamping ERP untuk seluruh karyawan.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
