import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource/ibm-plex-mono/400.css";
import { themeScript } from "@/components/theme-toggle";
import "./globals.css";
import "./pressing.css";
import "./motion.css";
import { Preview } from "@/components/preview";
import { localPreview } from "@/lib/preview";

export const metadata: Metadata = {
  title: "Repertus",
  description:
    "Găsește-ți operele în listele de opere neidentificate ale UCMR-ADA.",
};
export const viewport: Viewport = {
  themeColor: "#f7f6f1",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ro" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh font-sans antialiased">
        {localPreview ? <Preview>{children}</Preview> : children}
      </body>
    </html>
  );
}
