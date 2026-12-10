import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gestione Club",
  description: "Gestionale per club sportivi",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Gestione Club",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F5F7" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1013" },
  ],
  width: "device-width",
  initialScale: 1,
};

const SCRIPT_PREFERENZE = `try{var d=document.documentElement;var t=localStorage.getItem("myclub-tema");d.setAttribute("data-theme",t==="dark"?"dark":"light");var s=localStorage.getItem("myclub-sidebar");if(s==="compatta")d.setAttribute("data-sidebar","compatta");}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="it" data-theme="light" suppressHydrationWarning>
      <head>
        {/* Applica tema e sidebar salvati prima del primo paint (niente flash). */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_PREFERENZE }} />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}