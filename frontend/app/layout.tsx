import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";

import "@/app/globals.css";
import { PwaRegister } from "@/components/layout/pwa-register";

export const metadata: Metadata = {
  title: "Private Face Recognition",
  description: "Private mobile-friendly face recognition with secure enrollment and scan logs.",
  applicationName: "Private Face Recognition",
  appleWebApp: {
    capable: true,
    title: "Face Recognition",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#0d5f4a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
